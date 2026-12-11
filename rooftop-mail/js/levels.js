/** 十段手工路线。第一行是画面远处。 */

import { DEFAULT_SLIP_MS, LINE_BLOCK_END, LINE_BLOCK_START, LINE_PERIOD, keyOf } from './logic.js';

function decode(tok, c, r) {
  const m = /^(\d)([a-z]*)$/.exec(tok);
  if (!m) throw new Error(`bad cell ${tok}`);
  const h = Number(m[1]);
  const flags = m[2] || '';
  let kind = 'roof';
  if (flags.includes('c')) kind = 'chimney';
  else if (flags.includes('l')) kind = 'loose';
  else if (flags.includes('r')) kind = 'line';
  else if (flags.includes('p')) kind = 'pigeon';
  else if (flags.includes('g')) kind = 'goal';
  else if (flags.includes('s')) kind = 'start';
  let color = (c + r) % 2 === 0 ? 'orange' : 'blue';
  if (flags.includes('o')) color = 'orange';
  if (flags.includes('b')) color = 'blue';
  if (flags.includes('g')) color = 'orange';
  if (flags.includes('s')) color = 'blue';
  return {
    c,
    r,
    h,
    kind,
    color,
    start: flags.includes('s'),
    goal: flags.includes('g'),
  };
}

export function parseMap(text) {
  const lines = text
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = lines.length;
  const cells = [];
  let start = null;
  let goal = null;
  let lineIndex = 0;
  lines.forEach((line, i) => {
    const r = rows - 1 - i;
    line.split(/\s+/).forEach((tok, c) => {
      if (tok === '.' || tok === '') return;
      const cell = decode(tok, c, r);
      if (cell.kind === 'line') {
        cell.lineIndex = lineIndex;
        lineIndex += 1;
      }
      cells.push(cell);
      if (cell.start) start = { c, r };
      if (cell.goal) goal = { c, r };
    });
  });
  return { cells, start, goal };
}

function makeLevel(spec) {
  const parsed = parseMap(spec.map);
  const byKey = new Map(parsed.cells.map((cell) => [keyOf(cell.c, cell.r), cell]));
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const cell of parsed.cells) {
    if (cell.kind === 'line') {
      const custom = spec.lines?.[cell.lineIndex] || {};
      cell.line = {
        period: custom.period ?? spec.linePeriod ?? LINE_PERIOD,
        offset: custom.offset ?? cell.lineIndex * 800,
        blockStart: custom.blockStart ?? LINE_BLOCK_START,
        blockEnd: custom.blockEnd ?? LINE_BLOCK_END,
      };
    }
    minC = Math.min(minC, cell.c);
    maxC = Math.max(maxC, cell.c);
    minR = Math.min(minR, cell.r);
    maxR = Math.max(maxR, cell.r);
  }
  const pigeons = parsed.cells
    .filter((cell) => cell.kind === 'pigeon')
    .map((cell, i) => ({
      id: `${spec.id}:${i}`,
      c: cell.c,
      r: cell.r,
      homeC: cell.c,
      homeR: cell.r,
      dir: spec.dirs?.[i] || 'right',
    }));
  return {
    id: spec.id,
    name: spec.name,
    slipMs: spec.slipMs ?? DEFAULT_SLIP_MS,
    cells: parsed.cells,
    byKey,
    start: parsed.start,
    goal: parsed.goal,
    pigeons,
    minC,
    maxC,
    minR,
    maxR,
    solution: spec.solution,
  };
}

const F = 'forward';

export const LEVELS = [
  makeLevel({
    id: 1,
    name: '起步',
    map: `
      . . 3go .
      . . 2b .
      . . 2o 2c
      . . 2b 2o
      . . 2sb .
    `,
    solution: [F, F, F, F],
  }),
  makeLevel({
    id: 2,
    name: '窄巷',
    dirs: ['right'],
    map: `
      . . 3go .
      . . 2b .
      . . 2p .
      . . 2b .
      . . 2r .
      . . 2o .
      . . 2b .
      . . 2o .
      . . 2b .
      . 2o 2b 2o
      . 2b 2o 2b
      . . 2sb .
    `,
    solution: [F, F, F, F, F, F, 800, F, F, 700, F, F, F],
  }),
  makeLevel({
    id: 3,
    name: '绳与烟囱',
    map: `
      . . 4go .
      . . 3b .
      . . 3o .
      . . 3b 3o
      . . 4c 3r
      . . 2b 2o
      . . 2o .
      . . 2b .
      . . 2o .
      . 2b 2o 2b
      . 2o 2b 2o
      . . 2sb .
    `,
    solution: [F, F, F, F, F, F, 'right', 550, F, F, 'left', F, F, F],
  }),
  makeLevel({
    id: 4,
    name: '鸽子过路',
    dirs: ['right', 'right'],
    map: `
      . . 3go .
      . . 2b .
      . . 2o .
      . . 2p .
      . . 2b .
      . . 2o .
      . . 2p .
      . . 2b .
      . . 2o .
      . . 2b .
      . . 2sb .
    `,
    solution: [F, F, F, 500, F, F, F, 700, F, F, F, F],
  }),
  makeLevel({
    id: 5,
    name: '松瓦窄路',
    lines: [{ offset: 0, blockStart: 0.18, blockEnd: 0.82 }],
    map: `
      . . 3go .
      . . 2b .
      . . 2r .
      . . 2l .
      . . 2l .
      . . 2b .
      . . 2o .
      . . 2b .
      . 2o 2b 2o
      . . 2sb .
    `,
    solution: [F, F, F, F, 1300, F, F, F, F, F],
  }),
  makeLevel({
    id: 6,
    name: '两道绳',
    lines: [
      { offset: 720, blockStart: 0.05, blockEnd: 0.72 },
      { offset: 0 },
    ],
    map: `
      . . 3go .
      . . 2b .
      . . 2o .
      . . 2r .
      . . 2b .
      . . 2r .
      . . 2o .
      . . 2b .
      . . 2o .
      . . 2b .
      . 2o 2b 2o
      . 2b 2o 2b
      . . 2sb .
    `,
    solution: [F, F, F, F, F, F, 700, F, F, 1700, F, F, F, F],
  }),
  makeLevel({
    id: 7,
    name: '高低屋顶',
    map: `
      . . 6go
      . . 5b
      . . 5o
      . . 4b
      . 3o 4b
      . 3b 5o
      . 2o 4b
      . 2b 4o
      1o 1b 3o
      1sb . .
    `,
    solution: [F, 'right', F, F, F, F, 'right', F, F, F, F],
  }),
  makeLevel({
    id: 8,
    name: '绳与鸽子',
    dirs: ['left'],
    map: `
      . . 3go .
      . . 2b .
      . . 2o 2p
      . . 2r 2b
      . . . 2o
      . . 2b 2o
      . . 2o .
      . . 2b .
      . . 2o .
      . 2b 2o 2b
      . . 2sb .
    `,
    solution: [F, F, F, F, F, 'right', F, F, 900, 'left', F, F, F],
  }),
  makeLevel({
    id: 9,
    name: '松瓦与鸽子',
    slipMs: 420,
    dirs: ['right'],
    map: `
      . . 3go .
      . . 2b .
      . . 2o .
      . . 2p .
      . . 2l 2b
      . . 2o 2b
      . . 2b .
      . . 2o .
      . . 2b .
      . 2o 2b 2o
      . . 2sb .
    `,
    solution: [F, F, F, F, F, 'right', F, 500, 'left', F, F, F, F],
  }),
  makeLevel({
    id: 10,
    name: '夜路',
    slipMs: 300,
    dirs: ['right'],
    map: `
      . . 4go .
      . . 3b .
      . . 3o .
      . . 3l .
      . . 3l .
      . . 3b .
      . . 3p .
      . . 3o .
      . . 3r .
      . . 2b .
      . . 2o .
      . . 2b .
      . . 2o .
      . . 2b .
      . 2o 2b 2o
      . 2b 2o 2b
      . . 2sb .
    `,
    solution: [F, F, F, F, F, F, F, 600, F, F, 700, F, F, F, F, F, F, F],
  }),
];

export function levelByIndex(index) {
  return LEVELS[index] || null;
}

export function hash01(a, b, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 路线外圈的房子和树，不在落脚格子上。 */
export function decorFor(level) {
  const props = [];
  const pad = 3;
  for (let r = level.minR - pad; r <= level.maxR + pad; r++) {
    for (let c = level.minC - pad; c <= level.maxC + pad; c++) {
      if (level.byKey.has(keyOf(c, r))) continue;
      const outer = c < level.minC - 1 || c > level.maxC + 1 || r < level.minR - 1 || r > level.maxR + 1;
      if (!outer) continue;
      const n = hash01(level.id, c, r);
      if (n < 0.42) continue;
      props.push({
        c,
        r,
        h: 1 + Math.floor(n * 3.2),
        color: n > 0.72 ? 'blue' : 'orange',
        tree: n > 0.86,
        chimney: n > 0.58 && n <= 0.86,
        n,
      });
    }
  }
  return props;
}

export const TITLE_LEVEL = makeLevel({
  id: 0,
  name: '标题',
  map: `
    . 3o 4b 3o 2b .
    2b 3o 4go 3b 3o 2b
    3o 2b 3o 2c 2b 3o
    2b 3o 2r 2b 3o .
    . 2o 2pb 3o 2b 2p
    2b . 1sb 2o . 3b
  `,
  dirs: ['right', 'left'],
  solution: [],
});
