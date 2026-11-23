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
