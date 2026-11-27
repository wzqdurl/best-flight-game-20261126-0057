// Ridge Runner — keyboard and mouse input. Arrows fly the plane, W/S work the
// throttle, and holding the mouse steers a little too. Every key the game
// uses is listed on the menu screen.
export function createInput() {
  const keys = new Set();
  const mouse = { down: false, dx: 0, dy: 0 };
  const pressed = new Set(); // keys pressed since the last poll

  function onKeyDown(ev) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(ev.key)) ev.preventDefault();
    if (!keys.has(ev.code)) pressed.add(ev.code);
    keys.add(ev.code);
  }
  function onKeyUp(ev) {
    keys.delete(ev.code);
  }
  function onMouseDown(ev) {
    if (ev.target.closest('button')) return;
    mouse.down = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }
  function onMouseMove(ev) {
    if (!mouse.down) return;
    mouse.dx += ev.movementX || 0;
    mouse.dy += ev.movementY || 0;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);

  return {
    /** Pitch -1..1 (up is positive), roll -1..1 (right is positive). */
    stick() {
      let pitch = 0;
      let roll = 0;
      if (keys.has('ArrowUp')) pitch += 1;
      if (keys.has('ArrowDown')) pitch -= 1;
      if (keys.has('ArrowLeft')) roll -= 1;
      if (keys.has('ArrowRight')) roll += 1;
      // Mouse steering: drag up to climb, sideways to bank.
      if (mouse.down) {
        pitch += Math.max(-1, Math.min(1, -mouse.dy / 120));
        roll += Math.max(-1, Math.min(1, mouse.dx / 120));
      }
      mouse.dx *= 0.8;
      mouse.dy *= 0.8;
      return { pitch, roll };
    },
    /** Throttle change per second: W/Shift up, S/Ctrl down. */
    throttleDelta() {
      let d = 0;
      if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) d += 1;
      if (keys.has('KeyS') || keys.has('ControlLeft')) d -= 1;
      return d;
    },
    /** True once for each fresh key press; callers poll it every frame. */
    wasPressed(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    endFrame() {
      pressed.clear();
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
    },
  };
}
