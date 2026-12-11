import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEVELS } from '../js/levels.js';
import { DELIVER_MS, HOP_MS } from '../js/logic.js';
import { cellAt, createRun, restartAll, restartStage, step, tryHop } from '../js/sim.js';

function play(state, solution) {
  for (let i = 0; i < solution.length; i++) {
    const act = solution[i];
    if (typeof act === 'number') {
      step(state, act, []);
      if (state.phase === 'fail') {
        throw new Error(`第 ${state.levelId} 段等待第 ${i} 步失败：${state.failReason} @ ${state.player.c},${state.player.r} t=${state.time}`);
      }
      continue;
    }
    if (state.phase !== 'play') {
      throw new Error(`第 ${state.levelId} 段第 ${i} 步阶段是 ${state.phase}`);
    }
    step(state, HOP_MS, [act]);
    if (state.phase === 'fail') {
      throw new Error(`第 ${state.levelId} 段 ${act} #${i} 失败：${state.failReason} @ ${state.player.c},${state.player.r} t=${state.time}`);
    }
  }
}

describe('一按一格', () => {
  it('跳一下只移动一格，空中再按不会连跳', () => {
    const state = createRun({ stage: 0 });
    const startR = state.player.r;
    const startC = state.player.c;
    step(state, 16, ['forward']);
    assert.equal(state.player.r, startR + 1);
    assert.equal(state.player.c, startC);
    assert.ok(state.player.hop);
    step(state, 16, ['forward']);
    assert.equal(state.player.r, startR + 1);
    assert.equal(tryHop(state, 'forward').reason, 'busy');
    step(state, HOP_MS, []);
    assert.equal(state.player.hop, null);
    step(state, 16, ['right']);
    assert.equal(state.player.c, startC + 1);
    assert.equal(state.player.r, startR + 1);
  });

  it('第二跳要等这一跳结束', () => {
    const state = createRun({ stage: 0 });
    const startC = state.player.c;
    step(state, HOP_MS, ['forward']);
    assert.equal(state.player.hop, null);
    assert.equal(state.player.r, 1);
    step(state, HOP_MS, ['right']);
    assert.equal(state.player.c, startC + 1);
    assert.equal(state.player.r, 1);
  });
});

describe('障碍', () => {
  it('跳向烟囱留在原地', () => {
    const state = createRun({ stage: 2 });
    play(state, ['forward', 'forward', 'forward', 'forward', 'forward', 'forward']);
    assert.equal(cellAt(state).kind, 'roof');
    const c = state.player.c;
    const r = state.player.r;
    const res = tryHop(state, 'forward');
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'chimney');
    assert.equal(state.player.c, c);
    assert.equal(state.player.r, r);
    assert.equal(state.phase, 'play');
  });

  it('晾衣绳挡住时跳上去会掉，躲开就能过', () => {
    const state = createRun({ stage: 1 });
    play(state, ['forward', 'forward', 'forward', 'forward', 'forward', 'forward']);
    step(state, HOP_MS, ['forward']);
    assert.equal(state.phase, 'fail');
    assert.equal(state.failReason, 'line');

    const safe = createRun({ stage: 1 });
    play(safe, LEVELS[1].solution);
    assert.equal(safe.phase, 'deliver');
  });

  it('靠近鸽子会飞起来，撞上就掉；等它飞过去再走', () => {
    const rushed = createRun({ stage: 3 });
    play(rushed, ['forward', 'forward', 'forward']);
    step(rushed, HOP_MS, ['forward']);
    assert.equal(rushed.phase, 'fail');
    assert.equal(rushed.failReason, 'pigeon');

    const state = createRun({ stage: 3 });
    play(state, LEVELS[3].solution);
    assert.equal(state.phase, 'deliver');
  });

  it('松动瓦片站太久会滑下去，立刻离开就没事', () => {
    const state = createRun({ stage: 4 });
    play(state, ['forward', 'forward', 'forward', 'forward', 'forward']);
    assert.equal(cellAt(state).kind, 'loose');
    step(state, LEVELS[4].slipMs + 80, []);
    assert.equal(state.phase, 'fail');
    assert.equal(state.failReason, 'slip');

    const moving = createRun({ stage: 4 });
    play(moving, LEVELS[4].solution);
    assert.equal(moving.phase, 'deliver');
  });

  it('跳向空格或高度差太大都会掉下去', () => {
    const hole = createRun({ stage: 0 });
    step(hole, HOP_MS, ['back']);
    assert.equal(hole.phase, 'fail');
    assert.equal(hole.failReason, 'fall');

    const gap = createRun({ stage: 6 });
    play(gap, ['forward', 'right']);
    step(gap, HOP_MS, ['right']);
    assert.equal(gap.phase, 'fail');
    assert.equal(gap.failReason, 'gap');
  });
});

describe('段落', () => {
  it('送达后进入下一段', () => {
    const state = createRun({ stage: 0 });
    play(state, LEVELS[0].solution);
    assert.equal(state.phase, 'deliver');
    assert.equal(state.stage, 0);
    step(state, DELIVER_MS, []);
    assert.equal(state.phase, 'play');
    assert.equal(state.stage, 1);
    assert.equal(state.player.c, LEVELS[1].start.c);
    assert.equal(state.player.r, LEVELS[1].start.r);
  });

  it('掉下去从当前段重开', () => {
    const state = createRun({ stage: 4 });
    play(state, ['forward', 'forward', 'forward', 'forward', 'forward']);
    step(state, LEVELS[4].slipMs + 80, []);
    assert.equal(state.phase, 'fail');
    restartStage(state);
    assert.equal(state.phase, 'play');
    assert.equal(state.stage, 4);
    assert.equal(state.levelId, 5);
    assert.equal(state.player.c, LEVELS[4].start.c);
  });

  it('十段都能按路线走完', () => {
    const state = createRun({ stage: 0 });
    for (let i = 0; i < LEVELS.length; i++) {
      assert.equal(state.stage, i);
      assert.equal(state.phase, 'play');
      play(state, LEVELS[i].solution);
      assert.equal(state.phase, 'deliver', `第 ${i + 1} 段没有送到`);
      step(state, DELIVER_MS, []);
    }
    assert.equal(state.phase, 'done');
    restartAll(state);
    assert.equal(state.stage, 0);
    assert.equal(state.phase, 'play');
  });
});

describe('路线', () => {
  it('每段都有起点、终点和一条解', () => {
    assert.equal(LEVELS.length, 10);
    for (const level of LEVELS) {
      assert.ok(level.start);
      assert.ok(level.goal);
      assert.ok(level.solution.length > 0);
      assert.ok(level.byKey.get(`${level.start.c},${level.start.r}`));
      assert.equal(level.byKey.get(`${level.goal.c},${level.goal.r}`).kind, 'goal');
    }
    const first = new Set(LEVELS[0].cells.map((cell) => cell.kind));
    assert.equal(first.has('line'), false);
    assert.equal(first.has('pigeon'), false);
    assert.equal(first.has('loose'), false);
    assert.equal(LEVELS[0].solution.length, 4);
    assert.ok(LEVELS[1].cells.some((cell) => cell.kind === 'line'));
    assert.ok(LEVELS[1].cells.some((cell) => cell.kind === 'pigeon'));
    assert.ok(LEVELS[9].slipMs < LEVELS[8].slipMs);
    assert.ok(LEVELS[8].slipMs < LEVELS[4].slipMs);
  });
});
