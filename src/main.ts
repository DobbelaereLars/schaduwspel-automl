import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { CameraError, startCamera, stopCamera } from './camera';
import { loadClassifier, MockClassifier, type Classifier, type Prediction } from './classifier';
import { describeClass, topPrediction } from './classes';
import { icon, icons, renderStaticIcons } from './icons';
import { PredictionLoop } from './loop';

registerSW({ immediate: true });
renderStaticIcons();

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`#${id} ontbreekt in index.html`);
  return element as T;
}

const ui = {
  startScreen: byId('start-screen'),
  gameScreen: byId('game-screen'),
  startButton: byId<HTMLButtonElement>('start-button'),
  startLabel: byId('start-label'),
  stopButton: byId<HTMLButtonElement>('stop-button'),
  video: byId<HTMLVideoElement>('camera'),
  error: byId('error'),
  errorText: byId('error-text'),
  modelBadge: byId('model-badge'),
  modelNote: byId('model-note'),
  topIcon: byId('top-icon'),
  topLabel: byId('top-label'),
  topPercent: byId('top-percent'),
  predictions: byId<HTMLUListElement>('predictions'),
  mockControls: byId('mock-controls'),
  mockButtons: byId('mock-buttons'),
};

// Het model laden we meteen, zodat het klaar is tegen dat de speler op Start tikt.
const params = new URLSearchParams(location.search);
const classifierReady = loadClassifier({
  modelBaseUrl: `${import.meta.env.BASE_URL}model/`,
  forceMock: params.has('mock'),
});

let stream: MediaStream | null = null;
let loop: PredictionLoop | null = null;

void classifierReady.then(({ classifier, fallbackReason }) => {
  const isMock = classifier.kind === 'mock';
  const badgeText = document.createElement('span');
  badgeText.textContent = isMock ? 'Nepmodel' : 'Eigen model';
  ui.modelBadge.replaceChildren(icon(isMock ? icons.FlaskConical : icons.BrainCircuit), badgeText);
  ui.modelBadge.classList.toggle('badge-mock', isMock);
  ui.modelNote.textContent = fallbackReason ?? `Model met ${classifier.classes.length} klassen geladen.`;
  buildPredictionRows(classifier);
  if (classifier instanceof MockClassifier) buildMockControls(classifier);
});

ui.startButton.addEventListener('click', () => void start());
ui.stopButton.addEventListener('click', stop);

async function start(): Promise<void> {
  ui.startButton.disabled = true;
  ui.startLabel.textContent = 'Camera starten…';
  ui.error.hidden = true;
  try {
    stream = await startCamera(ui.video);
    const { classifier } = await classifierReady;
    loop = new PredictionLoop(classifier, ui.video);
    loop.subscribe(renderPredictions);
    loop.start();
    ui.startScreen.hidden = true;
    ui.gameScreen.hidden = false;
  } catch (error) {
    stopCamera(stream);
    stream = null;
    ui.errorText.textContent = error instanceof CameraError ? error.message : 'Er ging iets mis bij het starten.';
    ui.error.hidden = false;
    if (!(error instanceof CameraError)) console.error(error);
  } finally {
    ui.startButton.disabled = false;
    ui.startLabel.textContent = 'Start camera';
  }
}

function stop(): void {
  loop?.stop();
  loop = null;
  stopCamera(stream);
  stream = null;
  ui.video.srcObject = null;
  ui.gameScreen.hidden = true;
  ui.startScreen.hidden = false;
}

// ── Voorspellingen tonen ────────────────────────────────────────────────────

interface PredictionRow {
  item: HTMLLIElement;
  fill: HTMLElement;
  percent: HTMLElement;
}

const rows = new Map<string, PredictionRow>();
let shownTopClass: string | null = null;

function buildPredictionRows(classifier: Classifier): void {
  rows.clear();
  ui.predictions.replaceChildren(
    ...classifier.classes.map((className) => {
      const info = describeClass(className);
      const item = document.createElement('li');
      item.className = info.control ? 'prediction is-control' : 'prediction';
      item.innerHTML = `
        <span class="prediction-icon"></span>
        <span class="prediction-label"></span>
        <span class="prediction-bar"><span class="prediction-fill"></span></span>
        <span class="prediction-percent">0%</span>`;
      item.querySelector('.prediction-icon')!.append(icon(info.icon));
      item.querySelector('.prediction-label')!.textContent = info.label;
      rows.set(className, {
        item,
        fill: item.querySelector<HTMLElement>('.prediction-fill')!,
        percent: item.querySelector<HTMLElement>('.prediction-percent')!,
      });
      return item;
    }),
  );
}

function renderPredictions(predictions: Prediction[]): void {
  const top = topPrediction(predictions);
  for (const prediction of predictions) {
    const row = rows.get(prediction.className);
    if (!row) continue;
    row.fill.style.transform = `scaleX(${prediction.probability})`;
    row.percent.textContent = formatPercent(prediction.probability);
    row.item.classList.toggle('is-top', prediction === top);
  }
  if (top) {
    const info = describeClass(top.className);
    if (shownTopClass !== top.className) {
      ui.topIcon.replaceChildren(icon(info.icon, 'icon icon-lg'));
      shownTopClass = top.className;
    }
    ui.topLabel.textContent = info.label;
    ui.topPercent.textContent = formatPercent(top.probability);
  }
}

function formatPercent(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

// ── Nepmodel bedienen ───────────────────────────────────────────────────────

function buildMockControls(mock: MockClassifier): void {
  const options: (string | null)[] = [null, ...mock.classes];
  const buttons = options.map((className) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    const label = document.createElement('span');
    label.textContent = className === null ? 'Willekeurig' : describeClass(className).label;
    button.append(icon(className === null ? icons.Shuffle : describeClass(className).icon), label);
    button.setAttribute('aria-pressed', String(mock.currentTarget === className));
    button.addEventListener('click', () => {
      mock.setTarget(className);
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i] === className)));
    });
    return button;
  });
  ui.mockButtons.replaceChildren(...buttons);
  ui.mockControls.hidden = false;
}
