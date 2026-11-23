// Maakt de dataset voor Teachable Machine uit HaSPeR (een publieke dataset met
// handschaduwen) plus gegenereerde lege muren.
//
// Gebruik:  npm run dataset                 (standaard naar ../dataset)
//           npm run dataset -- --out=pad    (andere map)
//
// Resultaat:
//   dataset/train/<klasse>/*.jpg   → uploaden in Teachable Machine (per klasse)
//   dataset/test/<klasse>/*.jpg    → apart houden om het model achteraf te testen
//
// Bron: HaSPeR, Raiyan, Amio & Ahmed (ICCV Workshops 2025),
// https://huggingface.co/datasets/Starscream-11813/HaSPeR, licentie CC BY-NC-SA 4.0.
// De dataset zelf komt NIET in de git-repo (te groot); dit script maakt ze opnieuw.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const HF = 'https://huggingface.co/datasets/Starscream-11813/HaSPeR';
const HF_API = 'https://huggingface.co/api/datasets/Starscream-11813/HaSPeR/tree/main/data';
const SIZE = 224; // Teachable Machine traint op 224×224
const SEED = 42;
const HEADERS = { 'User-Agent': 'schaduwspel-dataset-script' };

/** Spelklasse → HaSPeR-klasse. */
const FIGURES = { hond: 'dog', konijn: 'rabbit', vogel: 'bird', slak: 'snail', zwaan: 'swan' };
/** De andere HaSPeR-klassen vormen samen "geen-figuur": schaduwen die niet tellen. */
const OTHERS = ['chicken', 'cow', 'crab', 'deer', 'elephant', 'horse', 'llama', 'moose', 'panther', 'snake'];

const COUNTS = {
  figure: { train: 200, test: 100 },
  otherPerClass: { train: 20, test: 10 }, // 10 klassen → 200 / 100
  emptyWall: { train: 200, test: 100 },
};

const outArg = process.argv.find((a) => a.startsWith('--out='));
const OUT = path.resolve(outArg ? outArg.slice('--out='.length) : path.join(process.cwd(), '..', 'dataset'));

// ── Hulpfuncties ────────────────────────────────────────────────────────────

/** Voorspelbare random (mulberry32): elke keer dezelfde selectie. */
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function fetchWithRetry(url, tries = 4) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: HEADERS });
      if (!response.ok) throw new Error(`HTTP ${response.status} voor ${url}`);
      return response;
    } catch (error) {
      if (attempt >= tries) throw error;
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
}

/** Alle bestandsnamen van één HaSPeR-klasse in één split (train/val). */
async function listFiles(split, haspClass) {
  const files = [];
  let url = `${HF_API}/${split}/${haspClass}`;
  while (url) {
    const response = await fetchWithRetry(url);
    for (const entry of await response.json()) if (entry.type === 'file') files.push(path.basename(entry.path));
    const next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '');
    url = next ? next[1] : null;
  }
  return files.sort();
}

/** Middelste vierkant (zoals Teachable Machine en het spel), 224×224 JPEG. */
const toSquareJpeg = (input) =>
  sharp(input).resize(SIZE, SIZE, { fit: 'cover', position: 'centre' }).jpeg({ quality: 88 }).toBuffer();

async function runPool(tasks, concurrency, onProgress) {
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < tasks.length) {
      const task = tasks[next++];
      await task();
      onProgress(++done, tasks.length);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
}

async function existing(dir) {
  try {
    return new Set(await readdir(dir));
  } catch {
    return new Set();
  }
}

// ── HaSPeR-beelden ──────────────────────────────────────────────────────────

/** Bouwt de lijst van te downloaden beelden: { split, gameClass, haspClass, file }. */
async function planDownloads() {
  const random = seededRandom(SEED);
  const plan = [];
  const pick = async (gameClass, haspClass, counts) => {
    // HaSPeR-train → onze train, HaSPeR-val → onze test: geen overlap.
    const [train, val] = await Promise.all([listFiles('train', haspClass), listFiles('val', haspClass)]);
    for (const file of shuffle(train, random).slice(0, counts.train)) plan.push({ split: 'train', gameClass, haspClass, file, source: 'train' });
    for (const file of shuffle(val, random).slice(0, counts.test)) plan.push({ split: 'test', gameClass, haspClass, file, source: 'val' });
  };
  for (const [gameClass, haspClass] of Object.entries(FIGURES)) await pick(gameClass, haspClass, COUNTS.figure);
  for (const haspClass of OTHERS) await pick('geen-figuur', haspClass, COUNTS.otherPerClass);
  return plan;
}

async function downloadHasper() {
  console.log('Bestandslijsten ophalen…');
  const plan = await planDownloads();
  const tasks = [];
  for (const item of plan) {
    const dir = path.join(OUT, item.split, item.gameClass);
    const name = `${item.haspClass}_${path.parse(item.file).name}.jpg`;
    tasks.push(async () => {
      const have = await existing(dir);
      if (have.has(name)) return; // al gedownload: opnieuw starten kan zonder opnieuw te downloaden
      const url = `${HF}/resolve/main/data/${item.source}/${item.haspClass}/${encodeURIComponent(item.file)}`;
      const response = await fetchWithRetry(url);
      const jpeg = await toSquareJpeg(Buffer.from(await response.arrayBuffer()));
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), jpeg); // het grote origineel wordt nooit opgeslagen
    });
  }
  console.log(`${tasks.length} beelden uit HaSPeR…`);
  await runPool(tasks, 8, (done, total) => {
    if (done % 50 === 0 || done === total) console.log(`  ${done}/${total}`);
  });
}

// ── Lege muren (gegenereerd) ────────────────────────────────────────────────

/** Muurkleuren zoals in HaSPeR: oranje, grijs, bruin, beige, wit en een donkere kamer. */
const WALLS = ['#e9a23b', '#dd8f2c', '#f0b04a', '#c9ced3', '#b9bec4', '#8a4b30', '#6e3b27', '#a0603d', '#e6d3b3', '#f1ede6', '#3b2a20', '#2a2320'];

function wallSvg(random) {
  const base = WALLS[Math.floor(random() * WALLS.length)];
  const cx = 20 + random() * 60;
  const cy = 20 + random() * 60;
  const r = 40 + random() * 60;
  const glow = 0.15 + random() * 0.5;
  const hotspot = random() < 0.25; // soms zit de lamp zelf in beeld, zoals in sommige HaSPeR-clips
  const vignette = 0.1 + random() * 0.45;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="448" height="336">
  <defs>
    <radialGradient id="light" cx="${cx}%" cy="${cy}%" r="${r}%">
      <stop offset="0" stop-color="#fff6dc" stop-opacity="${glow}"/>
      <stop offset="1" stop-color="#fff6dc" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dark" cx="50%" cy="50%" r="75%">
      <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="${vignette}"/>
    </radialGradient>
  </defs>
  <rect width="448" height="336" fill="${base}"/>
  <rect width="448" height="336" fill="url(#light)"/>
  ${hotspot ? `<circle cx="${(cx / 100) * 448}" cy="${(cy / 100) * 336}" r="${10 + random() * 18}" fill="#fff9e8" opacity="0.85"/>` : ''}
  <rect width="448" height="336" fill="url(#dark)"/>
</svg>`;
}

/** Ruis zoals bij een gsm-camera in weinig licht. */
function noise(random, width, height, strength) {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.round(128 + (random() - 0.5) * 2 * strength);
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

async function generateEmptyWalls() {
  const random = seededRandom(SEED + 1);
  for (const [split, count] of Object.entries(COUNTS.emptyWall)) {
    const dir = path.join(OUT, split, 'lege-muur');
    await mkdir(dir, { recursive: true });
    for (let i = 0; i < count; i++) {
      const svg = wallSvg(random);
      const grain = await noise(random, 448, 336, 6 + random() * 18);
      const blur = 0.3 + random() * 2.5;
      const image = await sharp(Buffer.from(svg))
        .composite([{ input: grain, blend: 'overlay' }])
        .blur(blur)
        .modulate({ brightness: 0.75 + random() * 0.5 })
        .png()
        .toBuffer();
      await writeFile(path.join(dir, `muur_${split}_${String(i).padStart(3, '0')}.jpg`), await toSquareJpeg(image));
    }
    console.log(`  lege-muur/${split}: ${count}`);
  }
}

// ── Bronvermelding ──────────────────────────────────────────────────────────

async function writeCredits() {
  const lines = [
    '# Dataset Schaduwspel AutoML',
    '',
    'Gemaakt met `npm run dataset` (scripts/prepare-dataset.mjs), seed ' + SEED + '.',
    '',
    '## Bron',
    '',
    'Figuren en "geen-figuur": **HaSPeR: An Image Repository for Hand Shadow Puppet Recognition**,',
    'S. R. Raiyan, Z. Z. Amio, S. Ahmed, ICCV Workshops 2025.',
    `${HF}`,
    'Licentie: CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/).',
    'Aanpassingen: willekeurige selectie, bijgesneden tot het middelste vierkant en verkleind tot 224×224 JPEG.',
    '',
    '"lege-muur": zelf gegenereerd (muurkleur, lichtvlek van een lamp, vignet, ruis, onscherpte).',
    '',
    '## Klassen',
    '',
    '| Klasse | HaSPeR | train | test |',
    '|---|---|---|---|',
    ...Object.entries(FIGURES).map(([g, h]) => `| ${g} | ${h} | ${COUNTS.figure.train} | ${COUNTS.figure.test} |`),
    `| geen-figuur | ${OTHERS.join(', ')} | ${COUNTS.otherPerClass.train * OTHERS.length} | ${COUNTS.otherPerClass.test * OTHERS.length} |`,
    `| lege-muur | (gegenereerd) | ${COUNTS.emptyWall.train} | ${COUNTS.emptyWall.test} |`,
    '',
    'train komt uit HaSPeR-train, test uit HaSPeR-val: geen enkel beeld zit in beide.',
    '',
  ];
  await writeFile(path.join(OUT, 'LEESMIJ.md'), lines.join('\n'));
}

const only = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
console.log(`Dataset → ${OUT}`);
await mkdir(OUT, { recursive: true });
if (!only || only === 'hasper') await downloadHasper();
if (!only || only === 'lege-muur') {
  console.log('Lege muren genereren…');
  await generateEmptyWalls();
}
await writeCredits();
console.log('Klaar.');
