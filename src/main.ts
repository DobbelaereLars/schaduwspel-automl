import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { CameraError, startCamera, stopCamera } from './camera';
import { loadClassifier, MockClassifier, type Classifier, type Prediction } from './classifier';
import { describeClass, topPrediction } from './classes';
import { icon, icons, renderStaticIcons, type IconNode } from './icons';
import { PredictionLoop } from './loop';
import { HoldTrigger, TRIGGER_CONFIG, type TriggerState } from './trigger';
import { Game, type GameSnapshot } from './game/game';
import { levelsFor } from './game/levels';
import { checkPlayerName, toScoreEntry } from './scores/entry';
import { browserStorage, PendingScores, saveScore } from './scores/queue';
import { createBackend } from './scores/backend';
import { CachedLeaderboard, LeaderboardError, rankOf, type LeaderboardRow } from './scores/leaderboard';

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
  playButton: byId<HTMLButtonElement>('play-button'),
  practiceButton: byId<HTMLButtonElement>('practice-button'),
  busy: byId('busy'),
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
  viewport: document.querySelector<HTMLElement>('.viewport')!,
  holdFill: byId('hold-fill'),
  confirmed: byId('confirmed'),
  confirmedLabel: byId('confirmed-label'),
  triggerStatus: byId('trigger-status'),
  hud: byId('hud'),
  hudLevel: byId('hud-level'),
  hudScore: byId('hud-score'),
  hudIcon: byId('hud-icon'),
  hudFigure: byId('hud-figure'),
  hudTime: byId('hud-time'),
  timerFill: byId('timer-fill'),
  phaseOverlay: byId('phase-overlay'),
  phaseIcon: byId('phase-icon'),
  phaseTitle: byId('phase-title'),
  phaseSub: byId('phase-sub'),
  endScreen: byId('end-screen'),
  endScore: byId('end-score'),
  endSummary: byId('end-summary'),
  endResults: byId<HTMLOListElement>('end-results'),
  againButton: byId<HTMLButtonElement>('again-button'),
  homeButton: byId<HTMLButtonElement>('home-button'),
  saveForm: byId<HTMLFormElement>('save-form'),
  playerName: byId<HTMLInputElement>('player-name'),
  saveButton: byId<HTMLButtonElement>('save-button'),
  saveStatus: byId('save-status'),
  leaderboardButton: byId<HTMLButtonElement>('leaderboard-button'),
  endLeaderboardButton: byId<HTMLButtonElement>('end-leaderboard-button'),
  leaderboardScreen: byId('leaderboard-screen'),
  boardBack: byId<HTMLButtonElement>('board-back'),
  boardRefresh: byId<HTMLButtonElement>('board-refresh'),
  boardSubtitle: byId('board-subtitle'),
  boardStatus: byId('board-status'),
  boardList: byId<HTMLOListElement>('board-list'),
};

/** Fout die we letterlijk aan de speler tonen. */
class SetupError extends Error {}

/** `game`: de route met levels en timer. `practice`: vrij oefenen, elke figuur telt. */
type Mode = 'game' | 'practice';

// De drempel als CSS-variabele, voor het streepje op 90% in elke balk.
document.documentElement.style.setProperty('--threshold', String(TRIGGER_CONFIG.threshold));

// Controleklassen (lege muur, geen figuur) kunnen nooit triggeren.
const trigger = new HoldTrigger({ ...TRIGGER_CONFIG, isEligible: (name) => !describeClass(name).control });

// Het model laden we meteen, zodat het klaar is tegen dat de speler op Start tikt.
const params = new URLSearchParams(location.search);
const classifierReady = loadClassifier({
  modelBaseUrl: `${import.meta.env.BASE_URL}model/`,
  forceMock: params.has('mock'),
});

let stream: MediaStream | null = null;
let loop: PredictionLoop | null = null;
let mode: Mode = 'practice';
let game: Game | null = null;
let frameId = 0;
/** Het laatst uitgespeelde spel dat nog opgeslagen kan worden. */
let finishedGame: GameSnapshot | null = null;

// ── Scores opslaan (Supabase) ───────────────────────────────────────────────

const storage = browserStorage();
const pendingScores = new PendingScores(storage);
const backendReady = createBackend({
  url: import.meta.env.VITE_SUPABASE_URL,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
}).catch((error: unknown) => {
  console.error('Supabase starten mislukt', error);
  return null;
});
const scoreStoreReady = backendReady.then((backend) => backend?.store ?? null);
const leaderboardReady = backendReady.then((backend) =>
  backend ? new CachedLeaderboard(backend.leaderboard, storage) : null,
);
void backendReady.then((backend) => {
  ui.leaderboardButton.hidden = !backend;
});
const NAME_KEY = 'schaduwspel:player-name';

/** Scores die offline gespeeld werden, alsnog versturen. */
async function flushPendingScores(): Promise<void> {
  const store = await scoreStoreReady;
  if (store && pendingScores.list().length > 0) await pendingScores.flush(store);
}
void flushPendingScores();
window.addEventListener('online', () => void flushPendingScores());

ui.saveForm.addEventListener('submit', (event) => {
  event.preventDefault();
  void submitScore();
});

ui.leaderboardButton.addEventListener('click', () => void openLeaderboard(ui.startScreen));
ui.endLeaderboardButton.addEventListener('click', () => void openLeaderboard(ui.endScreen));
ui.boardRefresh.addEventListener('click', () => void loadLeaderboard());
ui.boardBack.addEventListener('click', () => {
  ui.leaderboardScreen.hidden = true;
  boardReturnTo.hidden = false;
});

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

ui.playButton.addEventListener('click', () => void start('game'));
ui.practiceButton.addEventListener('click', () => void start('practice'));
ui.againButton.addEventListener('click', () => void start('game'));
ui.homeButton.addEventListener('click', showStartScreen);
ui.stopButton.addEventListener('click', () => {
  stopSession();
  showStartScreen();
});

// Naar de achtergrond (bv. een melding): de klok van het level staat stil.
document.addEventListener('visibilitychange', () => {
  const now = performance.now();
  if (document.hidden) game?.pause(now);
  else game?.resume(now);
});

async function start(nextMode: Mode): Promise<void> {
  setBusy(true);
  ui.error.hidden = true;
  try {
    const { classifier } = await classifierReady;
    let nextGame: Game | null = null;
    if (nextMode === 'game') {
      const levels = levelsFor(classifier.classes);
      if (levels.length === 0) {
        throw new SetupError('Je model kent geen enkele figuur uit de levels. Kijk de klassenamen na in Teachable Machine.');
      }
      nextGame = new Game(levels);
    }

    stream = await startCamera(ui.video);
    mode = nextMode;
    game = nextGame;
    loop = new PredictionLoop(classifier, ui.video);
    loop.subscribe(renderPredictions);
    loop.subscribe(onPredictions);
    trigger.setTarget(null);
    renderTrigger({ status: 'idle' });

    ui.hud.hidden = mode !== 'game';
    ui.phaseOverlay.hidden = true;
    ui.startScreen.hidden = true;
    ui.endScreen.hidden = true;
    ui.gameScreen.hidden = false;
    loop.start();

    if (game) {
      shownPhaseKey = '';
      game.start(performance.now());
      frameId = requestAnimationFrame(frame);
    }
  } catch (error) {
    stopSession();
    showStartScreen();
    ui.errorText.textContent =
      error instanceof CameraError || error instanceof SetupError ? error.message : 'Er ging iets mis bij het starten.';
    ui.error.hidden = false;
    if (!(error instanceof CameraError || error instanceof SetupError)) console.error(error);
  } finally {
    setBusy(false);
  }
}

function setBusy(busy: boolean): void {
  ui.playButton.disabled = busy;
  ui.practiceButton.disabled = busy;
  ui.againButton.disabled = busy;
  ui.busy.hidden = !busy;
}

/** Stopt camera, voorspellingen en spel, zonder van scherm te wisselen. */
function stopSession(): void {
  cancelAnimationFrame(frameId);
  game = null;
  loop?.stop();
  loop = null;
  trigger.reset();
  stopCamera(stream);
  stream = null;
  ui.video.srcObject = null;
}

function showStartScreen(): void {
  ui.gameScreen.hidden = true;
  ui.endScreen.hidden = true;
  ui.startScreen.hidden = false;
}

function onPredictions(predictions: Prediction[]): void {
  const now = performance.now();
  // In het spel telt de trigger enkel tijdens het spelen, niet tijdens de intro of het resultaat.
  if (mode === 'game' && game?.currentPhase !== 'playing') return;

  const { state, confirmed } = trigger.update(predictions, now);
  renderTrigger(state);
  if (!confirmed) return;
  if (mode === 'practice') {
    vibrate(80);
  } else if (game) {
    game.confirm(confirmed, now); // de overgang naar 'won' toont frame() meteen
  }
}

// Trillen mag enkel na een echte tik van de speler; anders blokkeert de browser het.
function vibrate(pattern: number | number[]): void {
  if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern);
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

// ── Trigger: drempel + tijdsvenster ─────────────────────────────────────────

const seconds = (ms: number) => (ms / 1000).toLocaleString('nl-BE', { maximumFractionDigits: 1 });

function renderTrigger(state: TriggerState): void {
  ui.viewport.classList.toggle('is-holding', state.status === 'holding');
  ui.viewport.classList.toggle('is-confirmed', state.status === 'confirmed');
  ui.holdFill.style.transform = `scaleX(${state.status === 'holding' ? state.progress : state.status === 'confirmed' ? 1 : 0})`;
  // In het spel toont de fase-overlay het resultaat; de vrije bevestiging enkel bij oefenen.
  ui.confirmed.hidden = state.status !== 'confirmed' || mode === 'game';

  switch (state.status) {
    case 'idle': {
      const figure = game?.snapshot(performance.now()).level?.figure;
      const what = mode === 'game' && figure ? `een ${describeClass(figure).label.toLowerCase()}` : 'een figuur';
      ui.triggerStatus.textContent = `Maak ${what} en houd ze ${seconds(TRIGGER_CONFIG.holdMs)} s vast (zekerheid ≥ ${Math.round(TRIGGER_CONFIG.threshold * 100)}%).`;
      break;
    }
    case 'holding':
      ui.triggerStatus.textContent = `${describeClass(state.className).label}: vasthouden… ${seconds(state.progress * TRIGGER_CONFIG.holdMs)} / ${seconds(TRIGGER_CONFIG.holdMs)} s`;
      break;
    case 'confirmed': {
      const label = describeClass(state.className).label;
      ui.confirmedLabel.textContent = `${label}!`;
      ui.triggerStatus.textContent = `${label} herkend. Haal je handen weg om opnieuw te proberen.`;
      break;
    }
  }
}

// ── Spel: levels, timer en resultaat ────────────────────────────────────────

let shownPhaseKey = '';
let shownHudFigure: string | null = null;

function frame(): void {
  if (!game) return;
  const now = performance.now();
  game.tick(now);
  const snapshot = game.snapshot(now);
  renderHud(snapshot);

  const key = `${snapshot.phase}:${snapshot.levelIndex}`;
  if (key !== shownPhaseKey) {
    shownPhaseKey = key;
    onPhaseChange(snapshot);
  }
  if (snapshot.phase !== 'finished') frameId = requestAnimationFrame(frame);
}

const tenths = (ms: number) =>
  (Math.ceil(ms / 100) / 10).toLocaleString('nl-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function renderHud(s: GameSnapshot): void {
  if (!s.level) return;
  const info = describeClass(s.level.figure);
  ui.hudLevel.textContent = `Level ${s.levelIndex + 1}/${s.totalLevels}`;
  ui.hudScore.textContent = String(s.score);
  if (shownHudFigure !== s.level.figure) {
    ui.hudIcon.replaceChildren(icon(info.icon, 'icon icon-lg'));
    shownHudFigure = s.level.figure;
  }
  ui.hudFigure.textContent = info.label.toLowerCase();
  ui.hudTime.textContent = `${tenths(s.remainingMs)} s`;
  ui.timerFill.style.transform = `scaleX(${s.remainingMs / s.level.timeLimitMs})`;
  ui.hud.classList.toggle('is-urgent', s.phase === 'playing' && s.remainingMs <= 3000);
}

function onPhaseChange(s: GameSnapshot): void {
  const label = s.level ? describeClass(s.level.figure).label : '';
  switch (s.phase) {
    case 'intro':
      trigger.setTarget(null);
      renderTrigger({ status: 'idle' });
      showPhase(describeClass(s.level!.figure).icon, `Level ${s.levelIndex + 1}`, `Maak een ${label.toLowerCase()}`, 'intro');
      ui.triggerStatus.textContent = 'Maak je klaar…';
      break;
    case 'playing':
      ui.phaseOverlay.hidden = true;
      trigger.setTarget(s.level!.figure);
      renderTrigger({ status: 'idle' });
      break;
    case 'won': {
      const points = s.results.at(-1)?.points ?? 0;
      showPhase(icons.CircleCheck, `+${points}`, `${label} herkend!`, 'won');
      ui.triggerStatus.textContent = 'Goed zo! Volgende figuur komt eraan.';
      vibrate(80);
      break;
    }
    case 'lost':
      trigger.setTarget(null);
      renderTrigger({ status: 'idle' });
      showPhase(icons.CircleX, 'Te laat!', `De ${label.toLowerCase()} werd niet op tijd herkend.`, 'lost');
      ui.triggerStatus.textContent = 'Volgende figuur komt eraan.';
      vibrate([60, 60, 60]);
      break;
    case 'finished':
      showEndScreen(s);
      break;
  }
}

function showPhase(node: IconNode, title: string, sub: string, kind: 'intro' | 'won' | 'lost'): void {
  ui.phaseIcon.replaceChildren(icon(node, 'icon'));
  ui.phaseTitle.textContent = title;
  ui.phaseSub.textContent = sub;
  ui.phaseOverlay.dataset.kind = kind;
  ui.phaseOverlay.hidden = false;
}

function showEndScreen(s: GameSnapshot): void {
  stopSession();
  finishedGame = s;
  void prepareSaveForm();
  const won = s.results.filter((r) => r.success).length;
  ui.endScore.textContent = String(s.score);
  ui.endSummary.textContent = `${won} van de ${s.totalLevels} figuren gelukt.`;
  ui.endResults.replaceChildren(
    ...s.results.map((result, i) => {
      const info = describeClass(result.figure);
      const item = document.createElement('li');
      item.className = result.success ? 'end-result is-won' : 'end-result is-lost';
      const name = document.createElement('span');
      name.className = 'end-result-name';
      name.textContent = `${i + 1}. ${info.label}`;
      const time = document.createElement('span');
      time.className = 'end-result-time';
      time.textContent = result.timeMs === null ? 'te laat' : `${tenths(result.timeMs)} s`;
      const points = document.createElement('span');
      points.className = 'end-result-points';
      points.textContent = `+${result.points}`;
      item.append(icon(info.icon), name, time, points, icon(result.success ? icons.CircleCheck : icons.CircleX, 'icon end-result-status'));
      return item;
    }),
  );
  ui.gameScreen.hidden = true;
  ui.endScreen.hidden = false;
}

// ── Score opslaan ───────────────────────────────────────────────────────────

async function prepareSaveForm(): Promise<void> {
  ui.saveStatus.hidden = true;
  const store = await scoreStoreReady;
  ui.endLeaderboardButton.hidden = !store;
  if (!store) {
    ui.saveForm.hidden = true;
    showSaveStatus('Scores opslaan staat uit: er is geen Supabase ingesteld (zie README).', 'muted');
    return;
  }
  ui.saveForm.hidden = false;
  ui.saveButton.disabled = false;
  ui.playerName.value = readStored(NAME_KEY) ?? '';
}

async function submitScore(): Promise<void> {
  const store = await scoreStoreReady;
  const { classifier } = await classifierReady;
  if (!store || !finishedGame) return;

  const name = checkPlayerName(ui.playerName.value);
  if (!name.ok) {
    showSaveStatus(name.message, 'error');
    ui.playerName.focus();
    return;
  }
  writeStored(NAME_KEY, name.name);

  ui.saveButton.disabled = true;
  showSaveStatus('Opslaan…', 'muted');
  const entry = toScoreEntry(finishedGame, name.name, classifier.kind);
  const outcome = await saveScore(store, pendingScores, entry);
  const mockNote = classifier.kind === 'mock' ? ' (nepmodel: enkel in het testklassement)' : '';

  switch (outcome) {
    case 'saved':
      finishedGame = null; // één keer opslaan per spel
      ui.saveForm.hidden = true;
      showSaveStatus(`Opgeslagen, ${name.name}!${mockNote}`, 'good', icons.CircleCheck);
      highlightName = name.name;
      void showRank(name.name, entry.score, `Opgeslagen, ${name.name}!${mockNote}`);
      break;
    case 'queued':
      finishedGame = null;
      ui.saveForm.hidden = true;
      showSaveStatus('Geen verbinding. Je score is bewaard en wordt verstuurd zodra je weer online bent.', 'muted', icons.CloudOff);
      break;
    case 'rejected':
      ui.saveButton.disabled = false;
      showSaveStatus('De server weigerde deze score. Probeer het later opnieuw.', 'error', icons.TriangleAlert);
      break;
  }
}

function showSaveStatus(text: string, kind: 'good' | 'error' | 'muted', node?: IconNode): void {
  const label = document.createElement('span');
  label.textContent = text;
  ui.saveStatus.replaceChildren(...(node ? [icon(node)] : []), label);
  ui.saveStatus.dataset.kind = kind;
  ui.saveStatus.hidden = false;
}

// ── Klassement ──────────────────────────────────────────────────────────────

let boardReturnTo: HTMLElement = ui.startScreen;
/** Bijnaam die we in het klassement markeren (je laatst opgeslagen score). */
let highlightName: string | null = null;

async function openLeaderboard(from: HTMLElement): Promise<void> {
  boardReturnTo = from;
  from.hidden = true;
  ui.leaderboardScreen.hidden = false;
  await loadLeaderboard();
}

async function loadLeaderboard(): Promise<void> {
  const boards = await leaderboardReady;
  const { classifier } = await classifierReady;
  if (!boards) return;

  ui.boardSubtitle.textContent =
    classifier.kind === 'mock' ? 'Testklassement met het nepmodel' : 'Beste score per speler, top 10';
  ui.boardRefresh.disabled = true;
  setBoardStatus('Laden…', 'muted');
  try {
    const result = await boards.load(classifier.kind);
    renderBoard(result.rows);
    if (result.fromCache) {
      const when = new Date(result.fetchedAt).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short' });
      setBoardStatus(`Geen verbinding. Dit is het klassement van ${when}.`, 'muted', icons.WifiOff);
    } else if (result.rows.length === 0) {
      setBoardStatus('Nog geen scores. Speel als eerste!', 'muted');
    } else {
      ui.boardStatus.hidden = true;
    }
  } catch (error) {
    renderBoard([]);
    const offline = error instanceof LeaderboardError && error.offline;
    if (!offline) console.error('Klassement laden mislukt', error);
    setBoardStatus(
      offline ? 'Geen verbinding, en er is nog geen klassement bewaard op dit toestel.' : 'Het klassement kon niet geladen worden.',
      'error',
      offline ? icons.WifiOff : icons.TriangleAlert,
    );
  } finally {
    ui.boardRefresh.disabled = false;
  }
}

function renderBoard(rows: readonly LeaderboardRow[]): void {
  const me = highlightName ? rankOf(rows, highlightName) : null;
  ui.boardList.replaceChildren(
    ...rows.map((row, i) => {
      const rank = i + 1;
      const item = document.createElement('li');
      item.className = 'board-row';
      if (rank === me) item.classList.add('is-me');
      if (rank <= 3) item.dataset.medal = String(rank);

      const place = document.createElement('span');
      place.className = 'board-rank';
      if (rank <= 3) place.append(icon(icons.Medal));
      else place.textContent = String(rank);
      place.setAttribute('aria-label', `Plaats ${rank}`);

      const name = document.createElement('span');
      name.className = 'board-name';
      name.textContent = row.player_name; // textContent: een bijnaam kan nooit HTML worden

      const levels = document.createElement('span');
      levels.className = 'board-levels';
      levels.textContent = `${row.levels_won}/${row.levels_total}`;
      levels.title = 'Gelukte levels';

      const score = document.createElement('span');
      score.className = 'board-score';
      score.textContent = String(row.score);

      item.append(place, name, levels, score);
      return item;
    }),
  );
}

function setBoardStatus(text: string, kind: 'good' | 'error' | 'muted', node?: IconNode): void {
  const label = document.createElement('span');
  label.textContent = text;
  ui.boardStatus.replaceChildren(...(node ? [icon(node)] : []), label);
  ui.boardStatus.dataset.kind = kind;
  ui.boardStatus.hidden = false;
}

/** Na het opslaan: zeg op welke plaats je staat. */
async function showRank(playerName: string, score: number, savedText: string): Promise<void> {
  const boards = await leaderboardReady;
  const { classifier } = await classifierReady;
  if (!boards) return;
  try {
    const { rows } = await boards.load(classifier.kind);
    const rank = rankOf(rows, playerName);
    if (rank === null) return; // niet in de top 10
    // Het klassement toont je beste score; was deze ronde lager, zeg dat erbij.
    const best = rows[rank - 1].score;
    const note = score < best ? ` met je beste score van ${best}` : '';
    showSaveStatus(`${savedText} Je staat op plaats ${rank}${note}.`, 'good', icons.CircleCheck);
  } catch {
    // Geen klassement: de bevestiging van het opslaan blijft gewoon staan.
  }
}

function readStored(key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // Niet erg: dan vragen we de bijnaam volgende keer opnieuw.
  }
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
