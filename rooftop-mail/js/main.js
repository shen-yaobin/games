import { LEVELS, TITLE_LEVEL } from './levels.js';
import { playDeliver, playFail, playHop, unlockAudio } from './audio.js';
import { createInput } from './input.js';
import { layoutOf, render2d } from './render.js';
import { createView3d, frameFor, viewProject } from './render3d.js';
import { createRun, restartAll, restartStage, step } from './sim.js';

const FAIL_TEXT = {
  fall: '脚下没有屋顶',
  gap: '高低差太多，没跳上去',
  line: '晾衣绳晃过来了',
  pigeon: '鸽子撞下来了',
  slip: '瓦片滑下去了',
};

const canvas = document.querySelector('#view');
const glNote = document.querySelector('#gl-note');
const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1' || params.has('stage');
const showBar = params.get('debug') === '1';

let view3d = null;
try {
  const probe = document.createElement('canvas');
  if (probe.getContext('webgl') || probe.getContext('experimental-webgl')) {
    view3d = createView3d(canvas);
  }
} catch {
  view3d = null;
}
const ctx2d = view3d ? null : canvas.getContext('2d');
if (!view3d && glNote) {
  glNote.hidden = false;
  glNote.textContent = '当前浏览器没有三维画面，已改用平面视图。';
}

const ui = {
  title: document.querySelector('#title'),
  hud: document.querySelector('#hud'),
  stageLabel: document.querySelector('#stage-label'),
  banner: document.querySelector('#banner'),
  pauseBtn: document.querySelector('#pause-btn'),
  paused: document.querySelector('#paused'),
  result: document.querySelector('#result'),
  resultTitle: document.querySelector('#result-title'),
  resultText: document.querySelector('#result-text'),
  again: document.querySelector('#again'),
  againAll: document.querySelector('#again-all'),
  debug: document.querySelector('#debug'),
};

let screen = 'title';
let round = null;
let titleTime = 0;
let layout = layoutOf(1, 1);
let last = performance.now();

const input = createInput({
  canvas,
  getPlayerPoint,
  pointerEnabled: () => screen === 'play',
});

function titleState(time) {
  return {
    stage: -1,
    phase: 'play',
    time,
    failAge: 0,
    shake: 0,
    player: {
      c: TITLE_LEVEL.start.c,
      r: TITLE_LEVEL.start.r,
      alive: true,
      hop: null,
      facing: 'back',
      slipMs: 0,
    },
    pigeons: TITLE_LEVEL.pigeons.map((bird) => ({
      ...bird,
      state: 'perch',
      timer: 0,
      fromC: bird.c,
      fromR: bird.r,
    })),
  };
}

function levelOf(state) {
  if (!state || state.stage < 0) return TITLE_LEVEL;
  return LEVELS[state.stage];
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  layout = layoutOf(w, h);
  if (view3d) view3d.resize(w, h, dpr);
  else {
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function paint(state, level) {
  const cam = frameFor(level, layout.w, layout.h);
  if (view3d) view3d.draw(state, cam, level);
  else render2d(ctx2d, state, cam, layout, level);
}

function getPlayerPoint() {
  if (!round || screen !== 'play') return null;
  const level = levelOf(round);
  const cam = frameFor(level, layout.w, layout.h);
  const pt = viewProject(round.player.r, round.player.c, 1, cam, layout.w, layout.h);
  if (!pt) return null;
  const rect = canvas.getBoundingClientRect();
  return { x: rect.left + pt.x, y: rect.top + pt.y };
}

function setScreen(next) {
  screen = next;
  ui.title.hidden = next !== 'title';
  ui.hud.hidden = next === 'title';
  ui.paused.hidden = next !== 'pause';
  ui.result.hidden = next !== 'fail' && next !== 'done';
  ui.pauseBtn.hidden = next !== 'play';
  if (next === 'fail' && round) {
    ui.resultTitle.textContent = '掉下去了';
    ui.resultText.textContent = FAIL_TEXT[round.failReason] || '再送一次';
    ui.again.textContent = '再送这一段';
    ui.againAll.hidden = false;
  }
  if (next === 'done') {
    ui.resultTitle.textContent = '全部送完';
    ui.resultText.textContent = '十封信都送进了亮着的窗。';
    ui.again.textContent = '再来一趟';
    ui.againAll.hidden = true;
  }
}

function initialStage() {
  const n = Number(params.get('stage'));
  if (!n || n < 1) return 0;
  return Math.min(LEVELS.length - 1, n - 1);
}

function startGame(stageIndex) {
  round = createRun({ stage: stageIndex });
  setScreen('play');
}

function syncHud() {
  if (!round || screen === 'title') return;
  ui.stageLabel.textContent = `第 ${round.stage + 1} / ${round.stageCount} 段　${round.name}`;
  if (round.phase === 'deliver') ui.banner.textContent = '送到了';
  else if (round.player.slipMs > 280) ui.banner.textContent = '瓦片在滑';
  else ui.banner.textContent = '';
}

function onConfirm() {
  unlockAudio();
  if (screen === 'title') startGame(initialStage());
  else if (screen === 'pause') setScreen('play');
  else if (screen === 'fail') {
    restartStage(round);
    setScreen('play');
  } else if (screen === 'done') {
    restartAll(round);
    setScreen('play');
  }
}

function frame(now) {
  const dt = Math.min(50, Math.max(0, now - last));
  last = now;
  const pad = input.consume();
  if (pad.pause && (screen === 'play' || screen === 'pause')) {
    setScreen(screen === 'pause' ? 'play' : 'pause');
  }
  if (pad.confirm) onConfirm();

  if (screen === 'title') titleTime += dt;
  else if (screen === 'play' && round) {
    const before = round.phase;
    step(round, dt, pad.hops);
    if (round.events?.some((event) => event.type === 'hop')) playHop();
    if (before !== 'deliver' && round.phase === 'deliver') playDeliver();
    if (before === 'play' && round.phase === 'fail') {
      playFail();
      setScreen('fail');
    }
    if (round.phase === 'done') setScreen('done');
  } else if ((screen === 'fail' || screen === 'done') && round) {
    step(round, dt, []);
  }

  if (screen === 'title') paint(titleState(titleTime), TITLE_LEVEL);
  else if (round) paint(round, levelOf(round));
  syncHud();
  requestAnimationFrame(frame);
}

document.querySelector('#start').addEventListener('click', () => {
  unlockAudio();
  startGame(initialStage());
});
ui.again.addEventListener('click', () => {
  unlockAudio();
  if (screen === 'done') restartAll(round);
  else restartStage(round);
  setScreen('play');
});
ui.againAll.addEventListener('click', () => {
  unlockAudio();
  restartAll(round);
  setScreen('play');
});
document.querySelector('#resume').addEventListener('click', () => setScreen('play'));
document.querySelector('#back-title').addEventListener('click', () => {
  round = null;
  setScreen('title');
});
ui.pauseBtn.addEventListener('click', () => setScreen('pause'));

if (showBar) ui.debug.hidden = false;
ui.debug.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-jump]');
  if (!btn) return;
  unlockAudio();
  startGame(Number(btn.dataset.jump) - 1);
});

window.addEventListener('keydown', (event) => {
  if (!debug || event.repeat) return;
  if (event.code === 'Digit0') startGame(9);
  const n = Number(event.code.replace('Digit', ''));
  if (event.code.startsWith('Digit') && n >= 1 && n <= 9) startGame(n - 1);
});

window.addEventListener('resize', resize);
resize();

window.__roof = {
  start: startGame,
  hop(dir) {
    if (screen === 'title') startGame(initialStage());
    if (!round || screen !== 'play') return null;
    return step(round, 16, [dir]);
  },
  state: () =>
    round && {
      stage: round.stage + 1,
      phase: round.phase,
      failReason: round.failReason,
      c: round.player.c,
      r: round.player.r,
      screen,
      webgl: !!view3d,
      name: round.name,
    },
  screen: () => screen,
  webgl: () => !!view3d,
};

if (params.get('autostart') === '1') startGame(initialStage());
requestAnimationFrame(frame);
