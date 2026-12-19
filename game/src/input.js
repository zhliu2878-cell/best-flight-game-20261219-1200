// Keyboard and mouse, gathered into one small state the flight model reads.
// Mouse steering is gentle: where the pointer rests is where the nose wants to be.

export class PilotInput {
  constructor(canvas, onKey) {
    this.keys = new Set();
    this.mouseX = 0;      // -1 left .. 1 right, from screen centre
    this.mouseY = 0;      // -1 top .. 1 bottom
    this.mouseSeen = false;
    this.onKey = onKey;

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!e.repeat) this.onKey(k);
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());

    canvas.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouseSeen = true;
    });
    canvas.addEventListener("pointerleave", () => { this.mouseSeen = false; });
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }

  // -1..1 pilot intent for bank and pitch, keys winning over the mouse.
  bankIntent() {
    if (this.down("a", "arrowleft")) return -1;
    if (this.down("d", "arrowright")) return 1;
    if (this.mouseSeen && Math.abs(this.mouseX) > 0.14) return Math.max(-1, Math.min(1, this.mouseX * 1.5));
    return 0;
  }

  pitchIntent() {
    if (this.down("arrowup")) return 1;    // pull back, nose up
    if (this.down("arrowdown")) return -1; // push forward, nose down
    if (this.mouseSeen && Math.abs(this.mouseY) > 0.16) return Math.max(-1, Math.min(1, -this.mouseY * 1.4));
    return 0;
  }
}
