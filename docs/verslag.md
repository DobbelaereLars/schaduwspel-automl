# Verslag Schaduwspel AutoML

Campus Quest – train je eigen AI-checkpoint · Future Technologies, Howest · **track D (eigen idee)**

- **Live**: <https://schaduwspel-automl.vercel.app> (werkt op een smartphone, HTTPS)
- **Hoe starten, dataset, techniek**: zie de [README](../README.md)

Je maakt met je handen een schaduwfiguur tegen de muur (hond, konijn, slak, vogel, zwaan). De achtercamera van je gsm kijkt naar de muur en een zelf getraind Teachable Machine-model beoordeelt de figuur. Elk level heeft een tijdslimiet; hoe sneller, hoe meer punten. De score komt in Supabase en in een klassement.

## 1. Minimumvereisten

| Vereiste | Hoe |
|---|---|
| Zelf getraind Teachable Machine-model, ≥ 2 klassen, ≥ 30 voorbeelden per klasse | 7 klassen, 200 trainingsbeelden per klasse (1.400 in totaal), getraind in Teachable Machine |
| Export naar TensorFlow.js + `@teachablemachine/image` | `public/model/`, geladen in `src/classifier/teachable.ts` |
| Draait op een smartphone via HTTPS | Vercel: <https://schaduwspel-automl.vercel.app>, als PWA te installeren |
| Puntensysteem met een drempel, bewaard in een backend | ≥ 90% zekerheid gedurende 1,5 s; punten per level; opgeslagen in Supabase (Postgres) |
| Geen personen, beelden blijven op het toestel | Enkel een schaduw op een muur; het model draait in de browser (zie [Privacy](#5-privacy-beelden-blijven-op-het-toestel)) |

**Uitbreidingen**: een route met 5 levels en een tijdslimiet per level, en een trigger die moeilijker te foppen is (vasthouden, controleklassen, enkel de gevraagde figuur telt).

## 2. Dataset

Het gebruik van een online dataset is afgesproken met de docent. De beelden komen uit **HaSPeR** (Raiyan, Amio & Ahmed, ICCV Workshops 2025, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)): foto's en videoframes van handschaduwen van veel verschillende mensen, muren en lampen.

| Klasse | Bron | train | test |
|---|---|---|---|
| `hond`, `konijn`, `vogel`, `slak`, `zwaan` | HaSPeR dog, rabbit, bird, snail, swan | 200 per klasse | 100 per klasse |
| `geen-figuur` | 10 andere HaSPeR-figuren (kip, koe, krab, hert, olifant, paard, lama, eland, panter, slang) | 200 | 100 |
| `lege-muur` | zelf gegenereerd (muurkleur, lichtvlek, vignet, ruis, onscherpte) | 200 | 100 |

- **Waarom deze klassen?** Zonder `lege-muur` kiest het model altijd een dier, ook als er niets is. Zonder `geen-figuur` telt elke vage schaduw als een figuur. Beide klassen kunnen nooit punten geven.
- **Waarom zwaan?** Het eerste plan was een vlinder (ook het logo), maar die zit niet in HaSPeR. De zwaan wel.
- **Train en test apart**: train komt uit HaSPeR-*train*, test uit HaSPeR-*val*, dus geen enkel beeld zit in beide. Het script `npm run dataset` maakt de selectie opnieuw met een vaste seed.

## 3. Model en testen

**Training** in Teachable Machine met de standaardinstellingen: 50 epochs, batch size 16, learning rate 0,001. Teachable Machine houdt zelf 15% van de trainingsbeelden apart om te valideren.

> **Screenshots "Under the hood"** (accuracy per klasse, confusion matrix, accuracy en loss per epoch): plaats ze in `docs/img/` en zet ze hier.

**Test op 700 beelden die het model nooit zag** (`npm run evaluate`, volledig rapport in [evaluatie-model-1.md](evaluatie-model-1.md)):

| Meting | Resultaat |
|---|---|
| Hoogste voorspelling juist | **83,3%** (583/700) |
| Figuur telt in het spel (juist én ≥ 90%) | 72,2% (361/500) |
| Onterechte punten (verkeerde figuur ≥ 90%) | 2,7% (19/700) |

| Klasse | Juist | Telt in het spel |
|---|---|---|
| zwaan | 99% | 98% |
| vogel | 88% | 73% |
| hond | 74% | 63% |
| konijn | 74% | 63% |
| slak | 69% | 64% |
| lege-muur | 100% | (controleklasse) |
| geen-figuur | 79% | (controleklasse) |

De grootste verwarringen: konijn → geen-figuur (18), slak → geen-figuur (17), hond → vogel (12), hond → geen-figuur (11).

## 4. Fouttabel: 3 situaties waarin het model faalde

### 1. Een andere figuur wordt een zwaan

![Slang wordt zwaan](img/fout-1-slang-wordt-zwaan.jpg)

| | |
|---|---|
| **Situatie** | Een slang: een rechtopstaande onderarm met de hand als kop. Die figuur zit in `geen-figuur`. |
| **Wat het model deed** | 3 van de 10 slangen → **zwaan**, twee daarvan met 99,9–100% zekerheid. Ook 5 slakken werden zwaan. |
| **Waarom** | Elke zwaan in de dataset is een rechtopstaande arm met een gebogen hand. Het model leerde "arm omhoog = zwaan" in plaats van de vorm van een zwaan (daarom ook 99% juist op echte zwanen). |
| **Wat ik aanpaste** | In het spel telt enkel de figuur van het huidige level, en ze moet 1,5 s boven 90% blijven. Een slang geeft dus enkel punten in het zwaanlevel. |
| **Volgende stap** | Meer slangen en losse armen in `geen-figuur`, en een zwaan pas laten tellen met de tweede hand als lijf erbij. |

### 2. Ander licht: een zachte, grijze schaduw

![Slak met zachte schaduw](img/fout-2-slak-zacht-licht.jpg)

| | |
|---|---|
| **Situatie** | Een slak met diffuus licht of een lamp ver van de handen: de schaduw is grijs en de randen zijn vaag. |
| **Wat het model deed** | 17 slakken → `geen-figuur`, tot 100% zeker. **16 daarvan** komen uit één reeks van 18 beelden (waarschijnlijk één video): bijna die hele opname faalt. |
| **Waarom** | Weinig contrast en vage randen; de meeste slakken in de training zijn scherpe, zwarte silhouetten. |
| **Wat ik aanpaste** | Het startscherm vraagt een lamp achter je handen, gericht op een lichte muur. De fout is "veilig": `geen-figuur` geeft nooit punten, de speler moet het gewoon opnieuw proberen. |
| **Volgende stap** | Meer zachte schaduwen in de training (of onscherpte en minder contrast als augmentatie), en een tip in de app: "handen dicht bij de lamp, dan is de schaduw groot en scherp". |

### 3. Een open hand wordt een vogel

![Hond wordt vogel](img/fout-3-hond-wordt-vogel.jpg)

| | |
|---|---|
| **Situatie** | Een hond als platte hand met opgestoken duim, zonder open bek, op een blauwe muur. |
| **Wat het model deed** | **Vogel met 99,9%**. In totaal werden 12 van de 100 honden een vogel. |
| **Waarom** | Gestrekte vingers en een opgestoken duim lijken op een vleugel. Mogelijk speelt ook de blauwe muur mee. |
| **Wat ik aanpaste** | In het hondlevel doet een vogel niets. De speler moet de hond duidelijker maken (pink omlaag als bek, duim als oor) tot `hond` 90% haalt. |
| **Volgende stap** | Meer honden met een gesloten bek en meer muurkleuren in de training. |

### Eigen tests op de gsm

> In te vullen na het testen met de echte app: ander licht (bureaulamp, gsm-zaklamp, daglicht), een andere persoon, een foto of video van een schaduw op een scherm, de hand zelf in beeld.

| Situatie | Wat het model deed | Wat ik aanpaste |
|---|---|---|
| | | |

## 5. Privacy: beelden blijven op het toestel

- Het model draait volledig **in de browser** (TensorFlow.js). Het camerabeeld gaat naar het model in het geheugen en wordt nergens opgeslagen of verstuurd.
- Naar Supabase gaan enkel een **zelfgekozen bijnaam** en **getallen** (score, punten en tijd per level). Nooit een beeld.
- De camera kijkt naar **een muur**: er komt geen persoon in beeld, enkel een schaduw.
- De `Permissions-Policy` van de site laat enkel de camera toe, geen microfoon of locatie.

## 6. Misbruik

- **Trigger**: één toevallig frame telt niet. Een figuur moet 1,5 s de hoogste voorspelling blijven met ≥ 90%, enkel de gevraagde figuur telt, en `lege-muur` en `geen-figuur` geven nooit punten.
- **Database**: Row Level Security laat enkel lezen en toevoegen toe. Een trigger in de database weigert onmogelijke scores (de score moet de som zijn van de punten per level, maximaal 250 per level).
- **Wat het niet tegenhoudt**: een foto of video van een schaduwfiguur op een scherm, en een geloofwaardige maar valse score die rechtstreeks naar Supabase gestuurd wordt. De server kan niet controleren of er echt gespeeld werd, omdat hij het beeld nooit ziet. Dat is een bewuste keuze voor privacy.

## 7. Reflectie

Mijn trigger is al moeilijker te foppen dan "één frame boven 90%": een figuur moet 1,5 seconde de hoogste voorspelling blijven, enkel de gevraagde figuur telt, en de controleklassen `lege-muur` en `geen-figuur` geven nooit punten. Toch telt een slang als zwaan, en een video van een schaduw op een scherm zou ook werken. Moeilijker foppen kan door een beweging te eisen, bijvoorbeeld de bek van de hond open en dicht (de `SequenceTrigger` zit al in de code), door de figuren in een willekeurige volgorde te vragen en door klassen "hand in beeld" en "scherm" toe te voegen. Valse scores rechtstreeks insturen blijft mogelijk, omdat het model op het toestel draait. Dat is de prijs voor privacy.

De dataset heeft duidelijke bias. Het zijn handen, muren en lampen van de makers van de dataset, niet van de spelers. Veel beelden zijn frames uit dezelfde video, waardoor één opname zwaar weegt: 16 van de 17 slakken die als `geen-figuur` gezien werden, komen uit één reeks. De lege muren zijn gegenereerd en daardoor te makkelijk (100%), wat op een echte muur kan tegenvallen. En elke zwaan is een rechtopstaande arm, dus het model leerde "arm omhoog" in plaats van "zwaan".

## 8. AI-verantwoording

### Welke tools

| Tool | Waarvoor |
|---|---|
| **Claude Code** (Anthropic, model Claude Opus 5.5, in de Claude-desktopapp) | Idee uitwerken, code van de webapp, tests, het datasetscript, het evaluatiescript, de databasemigraties, het logo en een eerste versie van deze documentatie |
| **Teachable Machine** (Google) | Het model trainen (AutoML). Dat heb ik zelf gedaan, stap voor stap |

Er is geen AI gebruikt om trainingsbeelden te maken. De figuren komen uit HaSPeR; de lege muren zijn met een script gegenereerd (geen generatieve AI).

### Wat ik zelf deed

- Het idee gekozen (schaduwspel) uit de voorstellen, en beslist om handgebaren te gebruiken in plaats van uitgeknipte vormen.
- De keuzes gemaakt, na advies van de AI: PWA in plaats van een native app, Supabase, Vercel, een privé-repo, de zwaan als vijfde figuur.
- Het model getraind in Teachable Machine (klassen aanmaken, beelden uploaden, trainen, exporteren) en het resultaat bekeken onder *Under the hood*.
- De app getest op mijn gsm, Supabase en Vercel ingesteld.
- Elke feature nagekeken voor ze gecommit en gemerged werd.

### Belangrijkste prompts

- *"Kan je al beginnen met een lege repo te maken in Repo map? Je zorgt voor een main branch (geen master), dan een develop branch die vertakt van main. Dan voor elke feature een feature branch die vertakt van develop."* (met de opdracht erbij)
- *"Ik moet deze opdracht uitwerken, heb jij misschien een idee dat ik kan doen?"* en daarna *"iets anders, neem iets wat origineler"* (in een eerder gesprek met Claude)
- *"Ja begin maar al met een feature, alleen doen we een pwa of native?"*
- *"Enkele opmerkingen, gebruik lucide icons. favicon en alles wat er bij hoort van icons, moet goed zijn en iets uniek van icoon/logo."*
- *"Oke, laten we het model trainen. Hoe gaan we dit aanpakken? Ik ga niet zelf foto's maken. Is er een dataset ergens?"*
- *"Kan jij mij stap voor stap helpen met het trainen?"*
- *"oke, eerst nog supabase, kan jij mij stap voor stap uitleg geven over hoe ik een supabase project kan aanmaken en juist"*

### Wat ik aanpaste aan wat de AI voorstelde

- **Repostructuur**: de git-repo stond eerst rechtstreeks in de map `Repo`; ik liet ze verplaatsen naar een submap.
- **Logo**: het eerste konijn leek te veel op het Playboy-logo. Daarna een vogel, dan een vlinder, en op mijn vraag een eenvoudigere vlinder.
- **Zwaanicoon**: het eerste eigen icoon paste niet bij de Lucide-iconen; ik liet het opnieuw tekenen tot het in dezelfde stijl was.
- **Klassen**: de vlinder als figuur vervangen door de zwaan, omdat de dataset geen vlinder heeft.
- **Dataset**: de AI ging uit van eigen foto's; ik koos voor een online dataset (na akkoord van de docent).
- **Opruimen**: dubbele bestanden (`package 2.json`, `package-lock 2.json`) laten verwijderen.

### Hoe ik de AI-output controleerde

- 101 automatische tests (spellogica, trigger, punten, opslaan, wachtrij offline, en het SQL-schema in een echte Postgres-database).
- Het model getest op 700 beelden die het nooit zag, met exact dezelfde voorbewerking als in de app.
- De beveiliging van Supabase getest: een valse score en verwijderen worden geweigerd.
- De app zelf gespeeld op mijn gsm.
