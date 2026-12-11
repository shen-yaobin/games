import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LINE_BLOCK_END,
  LINE_BLOCK_START,
  LINE_PERIOD,
  landingResult,
  lineBlocked,
  visualOf,
} from '../js/logic.js';

function roof(h, kind = 'roof', extra = {}) {
  return { c: 0, r: 0, h, kind, ...extra };
}

describe('落地', () => {
  it('高度差 0 或 1 可以落脚', () => {
    assert.equal(landingResult(roof(2), roof(2)).outcome, 'land');
    assert.equal(landingResult(roof(2), roof(3)).outcome, 'land');
    assert.equal(landingResult(roof(3), roof(2)).outcome, 'land');
  });

  it('空格掉下去', () => {
    const res = landingResult(roof(2), null);
    assert.equal(res.ok, true);
    assert.equal(res.reason, 'fall');
  });

  it('高度差超过一层掉下去', () => {
    const res = landingResult(roof(1), roof(3));
    assert.equal(res.reason, 'gap');
    assert.equal(landingResult(roof(4), roof(2)).reason, 'gap');
  });

  it('烟囱挡住，人不能落脚', () => {
    const res = landingResult(roof(2), roof(2, 'chimney'));
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'chimney');
  });

  it('晾衣绳扫过时不能落脚，避开后可以', () => {
    const cell = roof(2, 'line', {
      line: { period: LINE_PERIOD, offset: 0, blockStart: LINE_BLOCK_START, blockEnd: LINE_BLOCK_END },
    });
    assert.equal(lineBlocked(cell, 0), false);
    const blockedAt = LINE_PERIOD * ((LINE_BLOCK_START + LINE_BLOCK_END) / 2);
    assert.equal(lineBlocked(cell, blockedAt), true);
    assert.equal(landingResult(roof(2), cell, { time: blockedAt }).reason, 'line');
    assert.equal(landingResult(roof(2), cell, { time: 0 }).outcome, 'land');
  });

  it('鸽子占着的格子会掉下去', () => {
    const cell = roof(2, 'pigeon', { c: 3, r: 2 });
    const res = landingResult(roof(2), cell, { pigeonAt: (c, r) => c === 3 && r === 2 });
    assert.equal(res.reason, 'pigeon');
  });

  it('亮灯窗是送达', () => {
    assert.equal(landingResult(roof(2), roof(3, 'goal')).outcome, 'deliver');
  });
});

describe('跳跃弧线', () => {
  it('一跳只插值到相邻那一格', () => {
    const mid = visualOf({
      c: 1,
      r: 2,
      hop: { fromC: 1, fromR: 1, toC: 1, toR: 2, t: 75 },
    });
    assert.ok(mid.r > 1 && mid.r < 2);
    assert.equal(mid.c, 1);
    assert.ok(mid.lift > 0.5);
    const done = visualOf({ c: 1, r: 2, hop: null });
    assert.equal(done.r, 2);
  });
});
