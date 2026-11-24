# Schaduwspel AutoML

Een spel met handschaduwen: maak een schaduwfiguur (hond, konijn, vogel, slak, zwaan, ...) tegen de muur en je smartphone herkent ze met een zelf getraind AutoML-model (Teachable Machine).

Opdracht: Campus Quest – train je eigen AI-checkpoint (Future Technologies, Howest), track D (eigen idee).

- **Live (smartphone)**: <https://schaduwspel-automl.vercel.app>
- **Verslag**: [docs/verslag.md](docs/verslag.md), met de fouttabel, de reflectie, de AI-verantwoording, privacy en misbruik
- **Testrapport van het model**: [docs/evaluatie-model-1.md](docs/evaluatie-model-1.md)

## Hoe starten

Vereist: Node.js 20.19 of nieuwer (22 of 24 aanbevolen).

```bash
npm install
npm run dev          # http://localhost:5173 (camera werkt op localhost)
npm run dev:https    # HTTPS op je lokale netwerk, om op je gsm te testen
npm test             # unit tests + test van het database-schema
npm run build        # productieversie in dist/ (PWA met service worker)
npm run zip          # ../schaduwspel-automl.zip om in te leveren (enkel gecommitte bestanden, zonder node_modules en .env.local)
```

Open de app met `?mock` in de URL (bv. `http://localhost:5173/?mock`) om altijd het nepmodel te gebruiken.

## Dataset

De figuren komen uit **[HaSPeR](https://huggingface.co/datasets/Starscream-11813/HaSPeR)** (*An Image Repository for Hand Shadow Puppet Recognition*, Raiyan, Amio & Ahmed, ICCV Workshops 2025), een publieke dataset met 15.000 beelden van handschaduwen in 15 klassen, onder licentie [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Het gebruik van een online dataset is afgesproken met de docent.

```bash
npm run dataset      # maakt ../dataset (naast de repo, niet in git)
```

Het script [`scripts/prepare-dataset.mjs`](scripts/prepare-dataset.mjs) kiest met een vaste seed een willekeurige selectie, snijdt elk beeld bij tot het middelste vierkant (wat Teachable Machine en de camera in het spel ook doen) en verkleint naar 224×224 JPEG. De grote originelen worden nooit opgeslagen.

| Klasse | Bron | train | test |
|---|---|---|---|
| `hond` | HaSPeR dog | 200 | 100 |
| `konijn` | HaSPeR rabbit | 200 | 100 |
| `vogel` | HaSPeR bird | 200 | 100 |
| `slak` | HaSPeR snail | 200 | 100 |
| `zwaan` | HaSPeR swan | 200 | 100 |
| `geen-figuur` | de 10 andere HaSPeR-klassen (kip, koe, krab, hert, olifant, paard, lama, eland, panter, slang), 20 + 10 per klasse | 200 | 100 |
| `lege-muur` | zelf gegenereerd: muurkleur, lichtvlek van een lamp, vignet, ruis | 200 | 100 |

- **train** komt uit HaSPeR-*train*, **test** uit HaSPeR-*val*: geen enkel beeld zit in beide. De testbeelden gebruik je niet om te trainen, maar om je model achteraf te testen.
- **`geen-figuur`** bestaat uit échte schaduwfiguren die niet in het spel zitten. Zo leert het model dat niet elke schaduw een hond is.
- **`lege-muur`** zit niet in HaSPeR en is daarom gegenereerd in dezelfde muurkleuren als HaSPeR (oranje, grijs, bruin, beige, wit, donker).

## Model

### Trainen in Teachable Machine

1. Ga naar [teachablemachine.withgoogle.com](https://teachablemachine.withgoogle.com/) → **Get Started** → **Image Project** → **Standard image model**.
2. Maak 7 klassen met exact deze namen: `hond`, `konijn`, `vogel`, `slak`, `zwaan`, `lege-muur`, `geen-figuur`.
3. Per klasse: **Upload** → kies alle beelden uit `dataset/train/<klasse>/`.
4. **Train Model**. Onder *Advanced → Under the hood* zie je de nauwkeurigheid per klasse en een confusion matrix (Teachable Machine houdt zelf 15% van de beelden apart om te testen).
5. **Export Model** → *Tensorflow.js* → **Download my model** en pak de zip uit in `public/model/` (`model.json`, `metadata.json`, `weights.bin`).
6. `npm run dev`: de badge rechtsboven toont nu **Eigen model** in plaats van *Nepmodel*.

Teachable Machine traint in de browser: de beelden worden niet naar een server gestuurd.

### Het model testen

```bash
npm run evaluate                                   # test public/model op ../dataset/test
npm run evaluate -- --model=pad --out=docs/x.md    # ander model, rapport bewaren
```

Het script [`scripts/evaluate-model.mjs`](scripts/evaluate-model.mjs) laat het model los op de testbeelden (die het nooit zag) met exact dezelfde voorbewerking als `@teachablemachine/image`. Het meet de nauwkeurigheid per klasse, een confusion matrix, hoe vaak een figuur de drempel van 90% haalt (= telt in het spel), hoe vaak een verkeerde figuur ten onrechte punten zou geven, en de meest zekere fouten.

Resultaat van het eerste model: [`docs/evaluatie-model-1.md`](docs/evaluatie-model-1.md), **83,3%** juist op 700 testbeelden.

Het model in `public/model/` is getraind op HaSPeR-beelden en valt daarom ook onder [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (niet-commercieel, naamsvermelding, gelijk delen).

### Nepmodel

Zolang `public/model/` leeg is, draait een **nepmodel**. Dat geeft voorspellingen in hetzelfde formaat als Teachable Machine, en met de knoppen onder het camerabeeld doe je alsof je een figuur maakt. Zo kan de spellogica gebouwd en getest worden voor het model getraind is. Met `?mock` in de URL gebruik je het nepmodel ook als er een echt model is.

Het echte model draait volledig in de browser: camerabeelden verlaten het toestel nooit.

## Spel: levels en timer

Kies op het startscherm **Start spel** (de route met levels) of **Vrij oefenen** (elke figuur telt, geen timer; handig om je model te testen).

| Level | Figuur  | Tijd |
|-------|---------|------|
| 1     | hond    | 15 s |
| 2     | konijn  | 15 s |
| 3     | slak    | 12 s |
| 4     | vogel   | 12 s |
| 5     | zwaan   | 10 s |

- Elk level begint met een korte intro (2 s) waarin de tijd nog niet loopt.
- Lukt de figuur op tijd: **100 punten + 10 per seconde die je over hebt**. Te laat: 0 punten, en je gaat door naar het volgende level.
- Alleen de gevraagde figuur telt; een andere figuur doet niets.
- Gaat de app naar de achtergrond (bv. een melding), dan staat de klok stil.
- Levels met een figuur die je model niet kent, vallen weg.
- Op het eindscherm zie je per level je tijd en punten.

De levels en punten staan in `src/game/levels.ts`, de spelregels in `src/game/game.ts`.

## Scores opslaan (Supabase)

Na een ronde kan je je score opslaan met een zelfgekozen bijnaam. Dat gebeurt in [Supabase](https://supabase.com/), een BaaS met een Postgres-database.

### Instellen

1. Maak een gratis project aan op supabase.com.
2. Open de **SQL Editor** en voer de migraties in [`supabase/migrations/`](supabase/migrations/) uit, in volgorde van naam: eerst `…_scores.sql`, dan `…_leaderboard.sql`. (Met de Supabase CLI kan het ook: `supabase db push`.)
3. Kopieer `.env.example` naar `.env.local` en vul de **Project URL** en de **anon/publishable key** in (Project Settings → API).
4. Herstart `npm run dev`. Bij het hosten (Vercel/Netlify) zet je dezelfde twee variabelen in de instellingen van je project.

Zonder `.env.local` werkt het spel gewoon, alleen zonder opslaan. De anon key mag publiek zijn: de beveiliging zit in Row Level Security.

### Wat wordt er opgeslagen?

Enkel `player_name` (bijnaam), `score`, het aantal gewonnen levels, per level `{figuur, gelukt, punten, tijd}` en of je met het echte model of het nepmodel speelde. **Nooit een beeld**: het model draait in de browser en de camerabeelden verlaten het toestel niet.

### Beveiliging en misbruik

- **Row Level Security**: iedereen mag scores lezen en toevoegen, niemand mag ze aanpassen of verwijderen.
- **Controle in de database** (trigger `validate_score`): de score moet de som zijn van de punten per level, maximaal 250 per level, 0 punten voor een mislukt level, en het tijdstip zet de server zelf. Een verzonnen score zoals `999999` wordt dus geweigerd.
- **Wat het niet tegenhoudt**: wie de code leest, kan een geloofwaardige maar valse ronde insturen (bv. 5 × 250 punten), want het oordeel van het model gebeurt op het toestel. Echt sluitend wordt dat pas als de server zelf het beeld beoordeelt, en dat botst met de privacykeuze om geen beelden te versturen. Dit is een bewuste afweging.
- Scores met het nepmodel krijgen `model_kind = 'mock'` en komen enkel in een apart testklassement.

### Klassement

Via **Klassement** (op het startscherm en na een ronde) zie je de top 10: **de beste score per speler**, apart voor het echte model en het nepmodel. Na het opslaan zegt de app op welke plaats je staat en wordt je rij gemarkeerd.

Het klassement is de view `leaderboard` (migratie `…_leaderboard.sql`). Die gebruikt `security_invoker`, zodat de Row Level Security van `scores` ook voor de view geldt. Dezelfde bijnaam met andere hoofdletters telt als één speler; bij een gelijke score staat wie ze het eerst haalde hoger.

Zonder verbinding toont de app het laatst geladen klassement, met het tijdstip erbij.

### Offline

De app is een PWA. Speel je zonder verbinding, dan komt je score in een wachtrij op het toestel en wordt ze verstuurd zodra je weer online bent.

### Testen

`npm test` test ook het SQL-schema zelf, in een Postgres-database in het geheugen ([PGlite](https://pglite.dev/)): valse scores, te veel punten, rechten van een anonieme gebruiker, ...

## Trigger: wanneer telt een figuur?

Een figuur telt pas als ze **de hoogste voorspelling** is, met **minstens 90% zekerheid**, gedurende **1,5 seconde aan één stuk**. Eén toevallig frame van 99% volstaat dus niet. De waarden staan in `src/trigger/index.ts` (`TRIGGER_CONFIG`).

- **Marge van 250 ms**: het model flikkert soms één frame. Een korte onderbreking zet de teller niet terug op nul, een langere wel.
- **Controleklassen** (`lege-muur`, `geen-figuur`) kunnen nooit triggeren.
- **Eén keer per figuur**: na een bevestiging moet de figuur eerst verdwijnen voor ze opnieuw kan tellen.
- **Beweging** (`SequenceTrigger`): optioneel kan een figuur een reeks standen vragen, bv. `hond` → `hond-bek-open` → `hond` binnen 3 seconden. Een foto of een stilstaand scherm toont maar één stand en kan dat niet nadoen. Daarvoor train je elke stand als aparte klasse.

In de app zie je de drempel als streepje in elke balk, een voortgangsbalk onder het camerabeeld tijdens het vasthouden, en een groene bevestiging.

## Logo en iconen

Het logo is de schaduw van een vlinder in de lichtcirkel van een lamp, met de zoekerhoeken van de camera eromheen. Alle favicons en app-iconen worden uit één ontwerp gegenereerd:

```bash
npm run icons
```

Dat schrijft `public/favicon.ico`, `public/favicon.svg`, `public/icons/logo.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` en `maskable-512.png`. De iconen in de app zelf komen van [Lucide](https://lucide.dev/), behalve de zwaan: die bestaat niet in Lucide en is zelf getekend in dezelfde stijl (`src/icons.ts`).

## Online zetten (Vercel)

De camera werkt enkel via HTTPS, dus om op je gsm te spelen staat de app op [Vercel](https://vercel.com/). De instellingen staan in [`vercel.json`](vercel.json): bouwen met `npm ci` en `npm run build`, publiceren uit `dist/`.

1. Log in op vercel.com met je GitHub-account en kies **Add New → Project**.
2. Geef Vercel toegang tot de (privé) repo `schaduwspel-automl` en importeer ze. De instellingen worden uit `vercel.json` gelezen.
3. Zet onder **Environment Variables** `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` (zie [Scores opslaan](#scores-opslaan-supabase)). Zonder die twee werkt het spel, maar zonder opslaan.
4. **Deploy**. Elke push naar `main` zet een nieuwe productieversie online; andere branches krijgen een previewlink.

`vercel.json` zorgt er ook voor dat de service worker (`sw.js`) en het model nooit lang in de browsercache blijven hangen: na een nieuwe deploy krijg je meteen de nieuwe versie (en een nieuw model). De `Permissions-Policy` laat enkel de camera toe, geen microfoon of locatie.

Previewlinks zijn standaard afgeschermd met Vercel-login; test op je gsm dus met de productielink.

## Branches

- `main`: stabiele, ingeleverde versie
- `develop`: integratiebranch
- `feature/*`: één branch per feature, vertakt van `develop`
