import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEVELS } from '../js/levels.js';
import { frameFor, viewProject } from '../js/render3d.js';

describe('斜俯视方向', () => {
  const cam = { row: 2, col: 2, lookY: 1, halfW: 8, halfH: 5.2 };

  it('画面上方是前进，画面右方是向右', () => {
    const feet = viewProject(2, 2, 0, cam, 1280, 720);
    const ahead = viewProject(3, 2, 0, cam, 1280, 720);
    const right = viewProject(2, 3, 0, cam, 1280, 720);
    const head = viewProject(2, 2, 1.1, cam, 1280, 720);
    assert.ok(feet && ahead && right && head);
    assert.ok(ahead.y < feet.y - 8);
    assert.ok(right.x > feet.x + 8);
    assert.ok(head.y < feet.y);
    assert.ok(Math.abs(ahead.x - feet.x) < Math.abs(right.x - feet.x));
    assert.ok(Math.abs(right.y - feet.y) < Math.abs(ahead.y - feet.y));
  });

  it('竖屏也能把一段路线框进画面', () => {
    const level = LEVELS[9];
    const wide = frameFor(level, 1280, 720);
    const tall = frameFor(level, 390, 780);
    const goal = level.goal;
    const start = level.start;
    for (const cam of [wide, tall]) {
      const a = viewProject(start.r, start.c, 0.4, cam, cam === wide ? 1280 : 390, cam === wide ? 720 : 780);
      const b = viewProject(goal.r, goal.c, 2, cam, cam === wide ? 1280 : 390, cam === wide ? 720 : 780);
      assert.ok(a && b);
      assert.ok(a.x > 8 && a.x < (cam === wide ? 1272 : 382));
      assert.ok(b.x > 8 && b.x < (cam === wide ? 1272 : 382));
      assert.ok(a.y > 8 && a.y < (cam === wide ? 712 : 772));
      assert.ok(b.y > 8 && b.y < (cam === wide ? 712 : 772));
      assert.ok(b.y < a.y);
    }
  });
});
