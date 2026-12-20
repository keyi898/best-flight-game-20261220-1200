// input.js — keyboard and mouse, translated into pilot intentions.
// Held keys are polled each frame; one-shot presses are queued as events.

export function createInput(canvas) {
  const held = new Set();
  const pressed = [];
  const mouse = { x: 0, y: 0, active: false, down: false };

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.push(key);
    held.add(key);
  });
  window.addEventListener("keyup", (event) => held.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => held.clear());

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener("pointerdown", () => { mouse.down = true; pressed.push("click"); });
  window.addEventListener("pointerup", () => { mouse.down = false; });
  canvas.addEventListener("pointerleave", () => { mouse.active = false; });

  return {
    mouse,
    held: (key) => held.has(key),
    anyHeld: (...keys) => keys.some((k) => held.has(k)),
    drainPressed() {
      const out = pressed.slice();
      pressed.length = 0;
      return out;
    },
    // Combined stick: arrows / A,D pitch-roll keys win, mouse steers gently.
    stick() {
      let roll = 0, pitch = 0;
      if (held.has("arrowleft") || held.has("a")) roll -= 1;
      if (held.has("arrowright") || held.has("d")) roll += 1;
      if (held.has("arrowup")) pitch += 1;      // pull back: nose up
      if (held.has("arrowdown")) pitch -= 1;
      if (roll === 0 && mouse.active && Math.abs(mouse.x) > 0.14) {
        roll = Math.max(-1, Math.min(1, mouse.x * 1.25));
      }
      if (pitch === 0 && mouse.active && Math.abs(mouse.y) > 0.16) {
        pitch = Math.max(-1, Math.min(1, -mouse.y * 1.1));
      }
      return { roll, pitch };
    },
    throttleDelta() {
      let d = 0;
      if (held.has("w") || held.has("shift")) d += 1;
      if (held.has("s") || held.has("control")) d -= 1;
      return d;
    },
  };
}
