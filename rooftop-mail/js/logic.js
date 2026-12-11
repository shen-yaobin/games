/** 格子规则。不碰 DOM。 */

export const HOP_MS = 150;
export const DELIVER_MS = 900;
export const ALERT_MS = 420;
export const FLY_STEP_MS = 340;
export const MAX_STEP = 1;
export const LINE_PERIOD = 2400;
export const LINE_BLOCK_START = 0.34;
export const LINE_BLOCK_END = 0.66;
export const DEFAULT_SLIP_MS = 1000;

export const DIRS = {
  forward: { dc: 0, dr: 1 },
  back: { dc: 0, dr: -1 },
  left: { dc: -1, dr: 0 },
  right: { dc: 1, dr: 0 },
};

export function keyOf(c, r) {
  return `${c},${r}`;
}

export function linePhase(cell, timeMs) {
  const line = cell?.line;
  if (!line) return 0;
  const period = line.period || LINE_PERIOD;
  const shifted = timeMs + (line.offset || 0);
  const wrapped = ((shifted % period) + period) % period;
  return wrapped / period;
}

/** 晾衣绳扫到格子中央时不能落脚。u 从一侧摆到另一侧，中间一段挡住。 */
export function lineBlocked(cell, timeMs) {
  if (!cell || cell.kind !== 'line') return false;
  const u = linePhase(cell, timeMs);
  const start = cell.line?.blockStart ?? LINE_BLOCK_START;
  const end = cell.line?.blockEnd ?? LINE_BLOCK_END;
  return u >= start && u < end;
}

export function orthoDist(a, b) {
  return Math.abs(a.c - b.c) + Math.abs(a.r - b.r);
}

/** 飞行中的鸽子按插值位置占格，飞到半路才算进入下一格。 */
export function birdSpot(bird) {
  if (!bird || bird.state === 'gone') return null;
  if (bird.state !== 'fly' || bird.fromC == null) return { c: bird.c, r: bird.r };
  const u = Math.min(1, (bird.timer || 0) / FLY_STEP_MS);
  return {
    c: Math.round(bird.fromC + (bird.c - bird.fromC) * u),
    r: Math.round(bird.fromR + (bird.r - bird.fromR) * u),
  };
}

export function pigeonBlocks(pigeons, c, r) {
  return (pigeons || []).some((bird) => {
    const spot = birdSpot(bird);
    return !!spot && spot.c === c && spot.r === r;
  });
}

/**
 * 落点判定。
 * chimney：挡住，人留在原地。
 * 空格、高度差超过 1 层、绳子正扫过、鸽子占着：跳出去但掉下去。
 */
export function landingResult(fromCell, toCell, ctx = {}) {
  if (!fromCell) return { ok: false, reason: 'bad' };
  if (!toCell) return { ok: true, outcome: 'fall', reason: 'fall' };
  if (toCell.kind === 'chimney') return { ok: false, reason: 'chimney' };
  if (Math.abs(toCell.h - fromCell.h) > MAX_STEP) return { ok: true, outcome: 'fall', reason: 'gap' };
  if (toCell.kind === 'line' && lineBlocked(toCell, ctx.time || 0)) {
    return { ok: true, outcome: 'fall', reason: 'line' };
  }
  if (ctx.pigeonAt?.(toCell.c, toCell.r)) return { ok: true, outcome: 'fall', reason: 'pigeon' };
  if (toCell.kind === 'goal') return { ok: true, outcome: 'deliver' };
  return { ok: true, outcome: 'land' };
}

export function isLandable(cell) {
  return !!cell && cell.kind !== 'chimney';
}

export function visualOf(player) {
  if (!player?.hop) return { c: player.c, r: player.r, lift: 0, u: 1 };
  const u = Math.min(1, player.hop.t / HOP_MS);
  const e = u * u * (3 - 2 * u);
  return {
    c: player.hop.fromC + (player.hop.toC - player.hop.fromC) * e,
    r: player.hop.fromR + (player.hop.toR - player.hop.fromR) * e,
    lift: Math.sin(Math.min(1, u) * Math.PI),
    u,
  };
}
