/** 键盘、手柄、触控。一按一跳，按住不连跳。 */

export const KEY_DIRS = {
  KeyW: 'forward',
  KeyA: 'left',
  KeyS: 'back',
  KeyD: 'right',
  ArrowUp: 'forward',
  ArrowLeft: 'left',
  ArrowDown: 'back',
  ArrowRight: 'right',
};

const STICK_ON = 0.62;
const STICK_OFF = 0.32;

export function createPointer() {
  return {
    held: new Set(),
    queue: [],
    sticks: new Map(),
    buttons: new Map(),
    pause: false,
    confirm: false,
  };
}

export function enqueue(pointer, dir) {
  if (!dir || pointer.queue.length >= 1) return false;
  pointer.queue.push(dir);
  return true;
}

export function keyDown(pointer, code) {
  if (!code || pointer.held.has(code)) return null;
  pointer.held.add(code);
  if (code === 'Escape') {
    pointer.pause = true;
    return 'pause';
  }
  if (code === 'Enter' || code === 'Space') {
    pointer.confirm = true;
    return 'confirm';
  }
  const dir = KEY_DIRS[code];
  if (!dir) return null;
  enqueue(pointer, dir);
  return dir;
}

export function keyUp(pointer, code) {
  pointer.held.delete(code);
}

export function dirFromDelta(dx, dy) {
  if (Math.hypot(dx, dy) < 28) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'back' : 'forward';
}

/** 摇杆要回到中间，下一次轻推才算。 */
export function stickFlick(pointer, index, ax, ay) {
  const mag = Math.hypot(ax || 0, ay || 0);
  const armed = pointer.sticks.get(index) !== false;
  if (mag > STICK_ON) {
    pointer.sticks.set(index, false);
    if (!armed) return null;
    if (Math.abs(ax) > Math.abs(ay)) return ax > 0 ? 'right' : 'left';
    return ay > 0 ? 'back' : 'forward';
  }
  if (mag < STICK_OFF) pointer.sticks.set(index, true);
  return null;
}

export function buttonEdge(pointer, index, button, pressed, dir) {
  const key = `${index}:${button}`;
  const was = !!pointer.buttons.get(key);
  pointer.buttons.set(key, !!pressed);
  if (pressed && !was) {
    if (dir) enqueue(pointer, dir);
    return true;
  }
  return false;
}

export function consume(pointer) {
  const hops = pointer.queue.splice(0, pointer.queue.length);
  const pause = pointer.pause;
  const confirm = pointer.confirm;
  pointer.pause = false;
  pointer.confirm = false;
  return { hops, pause, confirm };
}

export function createInput({ canvas, getPlayerPoint, pointerEnabled }) {
  const pointer = createPointer();

  function onKeyDown(e) {
    if (e.repeat) return;
    const hit = KEY_DIRS[e.code] || e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space';
    if (!hit) return;
    e.preventDefault();
    keyDown(pointer, e.code);
  }

  function onKeyUp(e) {
    keyUp(pointer, e.code);
  }

  const points = new Map();

  function onPointerDown(e) {
    if (pointerEnabled && !pointerEnabled()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      /* 没有真实指针时忽略 */
    }
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function onPointerUp(e) {
    const start = points.get(e.pointerId);
    points.delete(e.pointerId);
    if (!start || (pointerEnabled && !pointerEnabled())) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    let dir = dirFromDelta(dx, dy);
    if (!dir) {
      const spot = getPlayerPoint?.();
      const rect = canvas.getBoundingClientRect();
      const originX = spot?.x ?? rect.left + rect.width * 0.5;
      const originY = spot?.y ?? rect.top + rect.height * 0.62;
      dir = dirFromDelta(e.clientX - originX, e.clientY - originY);
    }
    enqueue(pointer, dir);
  }

  function pollPads() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const id = gp.index;
      if (buttonEdge(pointer, id, 12, gp.buttons[12]?.pressed, 'forward')) continue;
      if (buttonEdge(pointer, id, 13, gp.buttons[13]?.pressed, 'back')) continue;
      if (buttonEdge(pointer, id, 14, gp.buttons[14]?.pressed, 'left')) continue;
      if (buttonEdge(pointer, id, 15, gp.buttons[15]?.pressed, 'right')) continue;
      enqueue(pointer, stickFlick(pointer, id, gp.axes?.[0] || 0, gp.axes?.[1] || 0));
      if (buttonEdge(pointer, id, 9, gp.buttons[9]?.pressed) || buttonEdge(pointer, id, 8, gp.buttons[8]?.pressed)) {
        pointer.pause = true;
      }
      if (buttonEdge(pointer, id, 0, gp.buttons[0]?.pressed)) pointer.confirm = true;
    }
  }

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', () => pointer.held.clear());
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', (e) => points.delete(e.pointerId));

  return {
    consume() {
      try {
        pollPads();
      } catch {
        /* 没有手柄 */
      }
      return consume(pointer);
    },
  };
}
