/** 没有 WebGL 时的斜俯视平面。格子和高度还在。 */

import { decorFor } from './levels.js';
import { visualOf } from './logic.js';
import { COLOR, STORY } from './theme.js';
import { viewProject } from './render3d.js';

function rgb(c, k = 1) {
  return `rgb(${Math.round(c[0] * k * 255)}, ${Math.round(c[1] * k * 255)}, ${Math.round(c[2] * k * 255)})`;
}

function project(cam, layout, x, y, z) {
  return viewProject(-z, x, y, cam, layout.w, layout.h);
}

function face(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function box(ctx, cam, layout, x, y, z, sx, sy, sz, color) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const p = (dx, dy, dz) => project(cam, layout, x + dx, y + dy, z + dz);
  const top = [p(-hx, hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), p(-hx, hy, hz)];
  const front = [p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz)];
  const side = [p(hx, -hy, -hz), p(hx, -hy, hz), p(hx, hy, hz), p(hx, hy, -hz)];
  face(ctx, side, rgb(color, 0.78));
  face(ctx, front, rgb(color, 0.9));
  face(ctx, top, rgb(color, 1.05));
}

function paintSky(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#243246');
  sky.addColorStop(0.45, '#6d584c');
  sky.addColorStop(0.72, '#e39a58');
  sky.addColorStop(1, '#6d7a48');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
}

export function render2d(ctx, state, cam, layout, level) {
  const { w, h } = layout;
  paintSky(ctx, w, h);
  const cx = (level.minC + level.maxC) / 2;
  const cz = -((level.minR + level.maxR) / 2);
  box(ctx, cam, layout, cx, -0.4, cz, level.maxC - level.minC + 8, 0.6, level.maxR - level.minR + 8, COLOR.grass);

  const props = decorFor(level).map((prop) => ({ ...prop, kind: prop.tree ? 'tree' : 'deco', sort: prop.r }));
  const cells = level.cells.map((cell) => ({ ...cell, sort: cell.r }));
  const drawables = [...props, ...cells].sort((a, b) => b.sort - a.sort);
  for (const item of drawables) {
    if (item.kind === 'tree') {
      box(ctx, cam, layout, item.c, 0.28, -item.r, 0.12, 0.56, 0.12, COLOR.tree);
      box(ctx, cam, layout, item.c, 0.78, -item.r, 0.46, 0.36, 0.46, COLOR.leaf);
      continue;
    }
    const cell = item;
    const top = cell.h * STORY;
    const colors = cell.color === 'blue' ? COLOR.blue : COLOR.orange;
    box(ctx, cam, layout, cell.c, top / 2, -cell.r, 0.7, top, 0.7, COLOR.wall);
    box(ctx, cam, layout, cell.c, top + 0.06, -cell.r, 0.9, 0.1, 0.9, colors);
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.55)';
    ctx.lineWidth = 2;
    const p = project(cam, layout, cell.c, top + 0.12, cell.r);
    if (p) {
      ctx.strokeRect(p.x - 18, p.y - 10, 36, 20);
    }
    if (cell.kind === 'chimney' || cell.chimney) {
      box(ctx, cam, layout, cell.c + 0.12, top + 0.4, -cell.r + 0.08, 0.2, 0.5, 0.2, COLOR.chimney);
    }
    if (cell.kind === 'goal') {
      box(ctx, cam, layout, cell.c, top * 0.55, -cell.r + 0.36, 0.18, 0.18, 0.05, COLOR.lit);
    }
  }

  const player = state.player;
  const vis = visualOf(player);
  const from = level.byKey.get(`${player.hop?.fromC ?? player.c},${player.hop?.fromR ?? player.r}`);
  const to = level.byKey.get(`${player.hop?.toC ?? player.c},${player.hop?.toR ?? player.r}`);
  const h0 = from?.h ?? 1;
  const h1 = to?.h ?? h0;
  let y = (h0 + (h1 - h0) * (player.hop ? vis.u : 1)) * STORY + vis.lift * 0.55;
  if (!player.alive) y -= Math.min(3, (state.failAge || 0) / 220);
  box(ctx, cam, layout, vis.c, y + 0.28, -vis.r, 0.36, 0.32, 0.28, [0.38, 0.5, 0.58]);
  box(ctx, cam, layout, vis.c, y + 0.58, -vis.r, 0.32, 0.26, 0.28, [0.95, 0.78, 0.62]);
  box(ctx, cam, layout, vis.c, y + 0.78, -vis.r, 0.36, 0.12, 0.32, [0.1, 0.16, 0.3]);
  box(ctx, cam, layout, vis.c - 0.2, y + 0.24, -vis.r, 0.16, 0.14, 0.16, [0.74, 0.46, 0.26]);
}

export function layoutOf(w, h) {
  return { w, h };
}
