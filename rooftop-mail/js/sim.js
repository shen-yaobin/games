/** 一趟的状态：跳、绳子、鸽子、松动瓦、送达。 */

import { LEVELS } from './levels.js';
import {
  ALERT_MS,
  DELIVER_MS,
  DIRS,
  FLY_STEP_MS,
  HOP_MS,
  keyOf,
  landingResult,
  lineBlocked,
  orthoDist,
  pigeonBlocks,
} from './logic.js';

const SLICE_MS = 50;

function freshPigeons(level) {
  return level.pigeons.map((bird) => ({
    ...bird,
    state: 'perch',
    timer: 0,
    fromC: bird.c,
    fromR: bird.r,
  }));
}

export function createRun({ stage = 0 } = {}) {
  const index = Math.max(0, Math.min(LEVELS.length - 1, stage | 0));
  return loadStage(index);
}

function loadStage(index) {
  const level = LEVELS[index];
  return {
    stage: index,
    stageCount: LEVELS.length,
    levelId: level.id,
    name: level.name,
    time: 0,
    phase: 'play',
    failReason: null,
    failAge: 0,
    deliverMs: 0,
    shake: 0,
    player: {
      c: level.start.c,
      r: level.start.r,
      alive: true,
      hop: null,
      facing: 'forward',
      slipMs: 0,
    },
    pigeons: freshPigeons(level),
    events: [],
  };
}

export function cellAt(state, c = state.player.c, r = state.player.r) {
  return LEVELS[state.stage].byKey.get(keyOf(c, r)) || null;
}

export function slipLimit(state) {
  return LEVELS[state.stage].slipMs;
}

function replace(state, next) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, next);
}

export function restartStage(state) {
  replace(state, loadStage(state.stage));
  return state;
}

export function restartAll(state) {
  replace(state, loadStage(0));
  return state;
}

function fail(state, reason) {
  if (state.phase !== 'play') return;
  state.phase = 'fail';
  state.failReason = reason;
  state.failAge = 0;
  state.player.alive = false;
  state.player.slipMs = 0;
  state.shake = 8;
  state.events.push({ type: 'fail', reason });
}

function commitHop(state, dir, toC, toR, outcome, reason) {
  const player = state.player;
  player.hop = {
    fromC: player.c,
    fromR: player.r,
    toC,
    toR,
    t: 0,
    dir,
  };
  player.c = toC;
  player.r = toR;
  player.facing = dir;
  player.slipMs = 0;
  if (outcome === 'fall') {
    fail(state, reason);
    return { ok: true, outcome: 'fall', reason };
  }
  if (outcome === 'deliver') {
    state.phase = 'deliver';
    state.deliverMs = 0;
    state.events.push({ type: 'deliver', stage: state.stage });
    return { ok: true, outcome: 'deliver' };
  }
  state.events.push({ type: 'hop' });
  return { ok: true, outcome: 'land' };
}

export function tryHop(state, dir) {
  if (!state || state.phase !== 'play') return { ok: false, reason: 'phase' };
  const player = state.player;
  if (!player.alive || player.hop) return { ok: false, reason: 'busy' };
  const d = DIRS[dir];
  if (!d) return { ok: false, reason: 'bad' };
  const toC = player.c + d.dc;
  const toR = player.r + d.dr;
  const fromCell = cellAt(state, player.c, player.r);
  const toCell = cellAt(state, toC, toR);
  const result = landingResult(fromCell, toCell, {
    time: state.time,
    pigeonAt: (c, r) => pigeonBlocks(state.pigeons, c, r),
  });
  if (!result.ok) return result;
  return commitHop(state, dir, toC, toR, result.outcome, result.reason);
}

function outside(level, c, r) {
  return c < level.minC - 1 || c > level.maxC + 1 || r < level.minR - 1 || r > level.maxR + 1;
}

function tickPigeons(state, dt) {
  const level = LEVELS[state.stage];
  const player = state.player;
  for (const bird of state.pigeons) {
    if (bird.state === 'gone') continue;
    if (bird.state === 'perch') {
      if (state.phase === 'play' && player.alive && orthoDist(player, bird) <= 2 && orthoDist(player, bird) > 0) {
        bird.state = 'alert';
        bird.timer = 0;
      }
      continue;
    }
    if (bird.state === 'alert') {
      bird.timer += dt;
      if (bird.timer >= ALERT_MS) {
        const d = DIRS[bird.dir];
        bird.fromC = bird.c;
        bird.fromR = bird.r;
        bird.c += d.dc;
        bird.r += d.dr;
        bird.timer = 0;
        bird.state = outside(level, bird.c, bird.r) ? 'gone' : 'fly';
      }
      continue;
    }
    bird.timer += dt;
    if (bird.timer >= FLY_STEP_MS) {
      const d = DIRS[bird.dir];
      bird.fromC = bird.c;
      bird.fromR = bird.r;
      bird.c += d.dc;
      bird.r += d.dr;
      bird.timer = 0;
      if (outside(level, bird.c, bird.r)) bird.state = 'gone';
    }
  }
}

function tickHop(player, dt) {
  if (!player.hop) return;
  player.hop.t += dt;
  if (player.hop.t >= HOP_MS) player.hop = null;
}

function standingHazards(state, dt) {
  if (state.phase !== 'play' || state.player.hop || !state.player.alive) return;
  const cell = cellAt(state);
  if (cell?.kind === 'line' && lineBlocked(cell, state.time)) {
    fail(state, 'line');
    return;
  }
  if (cell?.kind === 'loose') {
    state.player.slipMs += dt;
    if (state.player.slipMs >= slipLimit(state)) fail(state, 'slip');
    return;
  }
  state.player.slipMs = 0;
}

function overlapPigeon(state) {
  if (state.phase !== 'play' || !state.player.alive) return;
  if (pigeonBlocks(state.pigeons, state.player.c, state.player.r)) fail(state, 'pigeon');
}

function advance(state) {
  if (state.stage >= LEVELS.length - 1) {
    state.phase = 'done';
    state.events.push({ type: 'done' });
    return;
  }
  const next = loadStage(state.stage + 1);
  next.events = [{ type: 'next', stage: next.stage }];
  replace(state, next);
}

function slice(state, dt, dir) {
  state.events = state.events || [];
  if (state.phase === 'done') return;
  if (state.phase === 'fail') {
    state.failAge += dt;
    state.time += dt;
    tickHop(state.player, dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt / 20);
    return;
  }
  if (state.phase === 'deliver') {
    state.time += dt;
    state.deliverMs += dt;
    tickHop(state.player, dt);
    if (state.deliverMs >= DELIVER_MS) advance(state);
    return;
  }
  if (dir) tryHop(state, dir);
  state.time += dt;
  tickHop(state.player, dt);
  if (state.phase === 'play') tickPigeons(state, dt);
  if (state.phase === 'play') overlapPigeon(state);
  if (state.phase === 'play') standingHazards(state, dt);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt / 20);
}

export function step(state, dtMs, hops = []) {
  state.events = [];
  let left = Math.max(0, dtMs);
  let dir = hops[0] || null;
  if (left === 0) {
    slice(state, 0, dir);
    return state;
  }
  while (left > 0) {
    const stageBefore = state.stage;
    const dt = Math.min(SLICE_MS, left);
    slice(state, dt, dir);
    dir = null;
    left -= dt;
    if (state.phase === 'done' || state.stage !== stageBefore) break;
  }
  return state;
}

export function legalDirs(state) {
  if (!state || state.phase !== 'play' || state.player.hop) return [];
  const out = [];
  for (const dir of Object.keys(DIRS)) {
    const d = DIRS[dir];
    const to = cellAt(state, state.player.c + d.dc, state.player.r + d.dr);
    const from = cellAt(state);
    const result = landingResult(from, to, {
      time: state.time,
      pigeonAt: (c, r) => pigeonBlocks(state.pigeons, c, r),
    });
    if (result.ok && result.outcome !== 'fall') out.push(dir);
  }
  return out;
}
