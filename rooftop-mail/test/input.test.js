import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buttonEdge,
  consume,
  createPointer,
  dirFromDelta,
  keyDown,
  keyUp,
  stickFlick,
} from '../js/input.js';

describe('按住不连跳', () => {
  it('按住同一个键只进队列一次，松开后才能再跳', () => {
    const pointer = createPointer();
    assert.equal(keyDown(pointer, 'KeyW'), 'forward');
    assert.equal(keyDown(pointer, 'KeyW'), null);
    assert.deepEqual(consume(pointer).hops, ['forward']);
    assert.equal(keyDown(pointer, 'KeyW'), null);
    assert.deepEqual(consume(pointer).hops, []);
    keyUp(pointer, 'KeyW');
    assert.equal(keyDown(pointer, 'KeyW'), 'forward');
    assert.deepEqual(consume(pointer).hops, ['forward']);
  });

  it('方向键同样只算一次', () => {
    const pointer = createPointer();
    keyDown(pointer, 'ArrowRight');
    keyDown(pointer, 'ArrowRight');
    assert.deepEqual(consume(pointer).hops, ['right']);
    assert.deepEqual(consume(pointer).hops, []);
  });

  it('队列里同时只留一跳', () => {
    const pointer = createPointer();
    keyDown(pointer, 'KeyW');
    keyDown(pointer, 'KeyD');
    assert.deepEqual(consume(pointer).hops, ['forward']);
  });

  it('摇杆要回到中间再推才算下一跳', () => {
    const pointer = createPointer();
    assert.equal(stickFlick(pointer, 0, 0, -0.9), 'forward');
    assert.equal(stickFlick(pointer, 0, 0, -0.95), null);
    assert.equal(stickFlick(pointer, 0, 0, -0.7), null);
    assert.equal(stickFlick(pointer, 0, 0.1, 0.1), null);
    assert.equal(stickFlick(pointer, 0, 0.9, 0.1), 'right');
  });

  it('十字键只在按下的那一下触发', () => {
    const pointer = createPointer();
    assert.equal(buttonEdge(pointer, 0, 12, true, 'forward'), true);
    assert.equal(buttonEdge(pointer, 0, 12, true, 'forward'), false);
    assert.deepEqual(consume(pointer).hops, ['forward']);
    assert.equal(buttonEdge(pointer, 0, 12, false, 'forward'), false);
    assert.equal(buttonEdge(pointer, 0, 12, true, 'forward'), true);
    assert.deepEqual(consume(pointer).hops, ['forward']);
  });
});

describe('触控方向', () => {
  it('往画面上方滑是前进', () => {
    assert.equal(dirFromDelta(0, -40), 'forward');
    assert.equal(dirFromDelta(0, 40), 'back');
    assert.equal(dirFromDelta(-40, 4), 'left');
    assert.equal(dirFromDelta(40, -3), 'right');
    assert.equal(dirFromDelta(8, -8), null);
  });
});
