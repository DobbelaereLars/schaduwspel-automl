# Schaduwspel AutoML

Een spel met handschaduwen: maak een schaduwfiguur (hond, konijn, vogel, slak, vlinder, ...) tegen de muur en je smartphone herkent ze met een zelf getraind AutoML-model (Teachable Machine).

Opdracht: Campus Quest – train je eigen AI-checkpoint (Future Technologies, Howest), track D (eigen idee).

## Hoe starten

Vereist: Node.js 20 of nieuwer.

```bash
npm install
npm run dev          # http://localhost:5173 (camera werkt op localhost)
npm run dev:https    # HTTPS op je lokale netwerk, om op je gsm te testen
npm test             # unit tests
npm run build        # productieversie in dist/ (PWA met service worker)
```

Open de app met `?mock` in de URL (bv. `http://localhost:5173/?mock`) om altijd het nepmodel te gebruiken.

## Model

Zolang `public/model/` leeg is, draait een **nepmodel**. Dat geeft voorspellingen in hetzelfde formaat als Teachable Machine, en met de knoppen onder het camerabeeld doe je alsof je een figuur maakt. Zo kan de spellogica gebouwd en getest worden voor het model getraind is.

Het echte model gebruiken:

1. Train in [Teachable Machine](https://teachablemachine.withgoogle.com/) een **Image Project** met deze klassen (exact deze namen): `hond`, `konijn`, `vogel`, `slak`, `vlinder`, `lege-muur`, `geen-figuur`.
2. Export → TensorFlow.js → **Download**.
3. Zet `model.json`, `metadata.json` en `weights.bin` in `public/model/`.

De app herkent het model dan vanzelf. Het model draait volledig in de browser: camerabeelden verlaten het toestel nooit.

## Spel: levels en timer

Kies op het startscherm **Start spel** (de route met levels) of **Vrij oefenen** (elke figuur telt, geen timer; handig om je model te testen).

| Level | Figuur  | Tijd |
|-------|---------|------|
| 1     | hond    | 15 s |
| 2     | konijn  | 15 s |
| 3     | slak    | 12 s |
| 4     | vogel   | 12 s |
| 5     | vlinder | 10 s |

- Elk level begint met een korte intro (2 s) waarin de tijd nog niet loopt.
- Lukt de figuur op tijd: **100 punten + 10 per seconde die je over hebt**. Te laat: 0 punten, en je gaat door naar het volgende level.
- Alleen de gevraagde figuur telt; een andere figuur doet niets.
- Gaat de app naar de achtergrond (bv. een melding), dan staat de klok stil.
- Levels met een figuur die je model niet kent, vallen weg.
- Op het eindscherm zie je per level je tijd en punten.

De levels en punten staan in `src/game/levels.ts`, de spelregels in `src/game/game.ts`.

## Trigger: wanneer telt een figuur?

Een figuur telt pas als ze **de hoogste voorspelling** is, met **minstens 90% zekerheid**, gedurende **1,5 seconde aan één stuk**. Eén toevallig frame van 99% volstaat dus niet. De waarden staan in `src/trigger/index.ts` (`TRIGGER_CONFIG`).

- **Marge van 250 ms**: het model flikkert soms één frame. Een korte onderbreking zet de teller niet terug op nul, een langere wel.
- **Controleklassen** (`lege-muur`, `geen-figuur`) kunnen nooit triggeren.
- **Eén keer per figuur**: na een bevestiging moet de figuur eerst verdwijnen voor ze opnieuw kan tellen.
- **Beweging** (`SequenceTrigger`): optioneel kan een figuur een reeks standen vragen, bv. `vlinder` → `vlinder-dicht` → `vlinder` binnen 3 seconden. Een foto of een stilstaand scherm toont maar één stand en kan dat niet nadoen. Daarvoor train je elke stand als aparte klasse.

In de app zie je de drempel als streepje in elke balk, een voortgangsbalk onder het camerabeeld tijdens het vasthouden, en een groene bevestiging.

## Logo en iconen

Het logo is de schaduw van een vlinder in de lichtcirkel van een lamp, met de zoekerhoeken van de camera eromheen. Alle favicons en app-iconen worden uit één ontwerp gegenereerd:

```bash
npm run icons
```

Dat schrijft `public/favicon.ico`, `public/favicon.svg`, `public/icons/logo.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` en `maskable-512.png`. De iconen in de app zelf komen van [Lucide](https://lucide.dev/), behalve de vlinder: die bestaat niet in Lucide en is zelf getekend in dezelfde stijl (`src/icons.ts`).

## Branches

- `main`: stabiele, ingeleverde versie
- `develop`: integratiebranch
- `feature/*`: één branch per feature, vertakt van `develop`
