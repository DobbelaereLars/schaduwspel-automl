// Test een Teachable Machine-model op de testbeelden (beelden die het model nooit zag).
//
// Gebruik:  npm run evaluate
//           npm run evaluate -- --model=pad/naar/model --data=../dataset/test --out=docs/evaluatie.md
//
// Meet niet alleen "juist of fout", maar ook wat telt in het spel: haalt de juiste
// figuur de drempel van 90%, en hoe vaak zou het model ten onrechte punten geven?
//
// Voorbewerking = exact zoals @teachablemachine/image: middelste vierkant,
// 224×224, pixels / 127 - 1.
import * as tf from '@tensorflow/tfjs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? fallback;
const MODEL_DIR = path.resolve(arg('model', 'public/model'));
const DATA_DIR = path.resolve(arg('data', path.join('..', 'dataset', 'test')));
const OUT = arg('out', null);
const THRESHOLD = Number(arg('threshold', '0.9'));
const CONTROL = new Set(['lege-muur', 'geen-figuur']);

async function loadModel(dir) {
  const modelJson = JSON.parse(await readFile(path.join(dir, 'model.json'), 'utf8'));
  const metadata = JSON.parse(await readFile(path.join(dir, 'metadata.json'), 'utf8'));
  const buffers = await Promise.all(
    modelJson.weightsManifest.flatMap((group) => group.paths).map((p) => readFile(path.join(dir, p))),
  );
  const weightData = Buffer.concat(buffers);
  const model = await tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: modelJson.modelTopology,
      weightSpecs: modelJson.weightsManifest.flatMap((group) => group.weights),
      weightData: weightData.buffer.slice(weightData.byteOffset, weightData.byteOffset + weightData.byteLength),
    }),
  );
  return { model, labels: metadata.labels, size: metadata.imageSize ?? 224 };
}

async function toInput(file, size) {
  const { data } = await sharp(file)
    .resize(size, size, { fit: 'cover', position: 'centre' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return tf.tidy(() => tf.tensor3d(new Uint8Array(data), [size, size, 3]).toFloat().div(127).sub(1).expandDims(0));
}

const pct = (n, d) => (d === 0 ? '–' : `${((100 * n) / d).toFixed(1)}%`);

async function main() {
  tf.enableProdMode();
  const { model, labels, size } = await loadModel(MODEL_DIR);
  const classes = (await readdir(DATA_DIR, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const unknown = classes.filter((c) => !labels.includes(c));
  if (unknown.length) throw new Error(`Testmappen zonder klasse in het model: ${unknown.join(', ')}`);

  const confusion = Object.fromEntries(labels.map((t) => [t, Object.fromEntries(labels.map((p) => [p, 0]))]));
  const stats = Object.fromEntries(labels.map((l) => [l, { total: 0, correct: 0, triggered: 0 }]));
  const mistakes = [];
  let falsePoints = 0;
  let controlTotal = 0;
  let done = 0;
  const totalFiles = (await Promise.all(classes.map((c) => readdir(path.join(DATA_DIR, c))))).flat().length;

  for (const truth of classes) {
    const files = (await readdir(path.join(DATA_DIR, truth))).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
    for (const file of files) {
      const input = await toInput(path.join(DATA_DIR, truth, file), size);
      const output = model.predict(input);
      const probs = Array.from(await output.data());
      tf.dispose([input, output]);

      const best = probs.indexOf(Math.max(...probs));
      const predicted = labels[best];
      const confidence = probs[best];
      confusion[truth][predicted]++;
      stats[truth].total++;
      if (predicted === truth) stats[truth].correct++;
      // Telt in het spel: juiste figuur, hoogste voorspelling, boven de drempel.
      if (predicted === truth && confidence >= THRESHOLD && !CONTROL.has(truth)) stats[truth].triggered++;
      // Onterechte punten: een (andere) figuur boven de drempel.
      if (predicted !== truth && !CONTROL.has(predicted) && confidence >= THRESHOLD) falsePoints++;
      if (CONTROL.has(truth)) controlTotal++;
      if (predicted !== truth) mistakes.push({ truth, predicted, confidence, file });

      if (++done % 50 === 0 || done === totalFiles) process.stderr.write(`  ${done}/${totalFiles}\n`);
    }
  }

  const total = labels.reduce((s, l) => s + stats[l].total, 0);
  const correct = labels.reduce((s, l) => s + stats[l].correct, 0);
  const figures = labels.filter((l) => !CONTROL.has(l));
  const figureTotal = figures.reduce((s, l) => s + stats[l].total, 0);
  const figureTriggered = figures.reduce((s, l) => s + stats[l].triggered, 0);

  const lines = [
    `# Evaluatie: ${path.relative(process.cwd(), MODEL_DIR)}`,
    '',
    `Testset: \`${path.relative(process.cwd(), DATA_DIR)}\` (${total} beelden die het model nooit zag), drempel ${Math.round(THRESHOLD * 100)}%.`,
    '',
    '| Meting | Resultaat |',
    '|---|---|',
    `| Nauwkeurigheid (hoogste voorspelling juist) | **${pct(correct, total)}** (${correct}/${total}) |`,
    `| Figuur telt in het spel (juist én ≥ ${Math.round(THRESHOLD * 100)}%) | ${pct(figureTriggered, figureTotal)} (${figureTriggered}/${figureTotal}) |`,
    `| Onterechte punten (verkeerde figuur ≥ ${Math.round(THRESHOLD * 100)}%) | ${falsePoints} van ${total} beelden (${pct(falsePoints, total)}) |`,
    '',
    '## Per klasse',
    '',
    '| Klasse | Juist | Telt in spel (≥ drempel) |',
    '|---|---|---|',
    ...labels.map(
      (l) => `| ${l} | ${pct(stats[l].correct, stats[l].total)} (${stats[l].correct}/${stats[l].total}) | ${CONTROL.has(l) ? 'n.v.t. (controleklasse)' : pct(stats[l].triggered, stats[l].total)} |`,
    ),
    '',
    '## Confusion matrix',
    '',
    'Rij = echte klasse, kolom = voorspelling.',
    '',
    `| echt ↓ / voorspeld → | ${labels.join(' | ')} |`,
    `|---|${labels.map(() => '---').join('|')}|`,
    ...labels.map((t) => `| **${t}** | ${labels.map((p) => (t === p ? `**${confusion[t][p]}**` : confusion[t][p] || '·')).join(' | ')} |`),
    '',
    '## Meest zekere fouten',
    '',
    'Kandidaten voor de fouttabel: het model was hier zeker, maar fout.',
    '',
    '| Beeld | Echt | Voorspeld | Zekerheid |',
    '|---|---|---|---|',
    ...mistakes
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 10)
      .map((m) => `| \`${m.truth}/${m.file}\` | ${m.truth} | ${m.predicted} | ${(m.confidence * 100).toFixed(1)}% |`),
    '',
  ];
  const report = lines.join('\n');
  console.log(report);
  if (OUT) {
    await mkdir(path.dirname(path.resolve(OUT)), { recursive: true });
    await writeFile(path.resolve(OUT), report);
    process.stderr.write(`Opgeslagen in ${OUT}\n`);
  }
  void controlTotal;
}

await main();
