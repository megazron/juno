// (painterly look) a finisher's name, brush-lettered and slashed diagonally across the frame for under a second. Only
// finishers and supers get it. The lettering is drawn here: a heavy italic face, skewed, cut by dry-brush gaps, over a
// tapered ink slash, with a few flecks thrown off the stroke. Drawn once per call onto its own canvas, then wiped in
// along the slash, held, and pulled away.
export class BrushTitle {
  private cv: HTMLCanvasElement; private ctx: CanvasRenderingContext2D;
  private art: HTMLCanvasElement | null = null; private t = -1; private raf = 0;
  constructor() {
    this.cv = document.createElement('canvas');
    Object.assign(this.cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '40' });
    document.body.appendChild(this.cv);
    this.ctx = this.cv.getContext('2d')!;
  }
  show(text: string, colour = '#b6ff3a') {
    const w = (this.cv.width = innerWidth), h = (this.cv.height = innerHeight);
    const a = document.createElement('canvas'); a.width = w; a.height = h; const c = a.getContext('2d')!;
    let seed = 0; for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) % 100000;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed % 10000) / 10000; };
    const fs = Math.round(h * (text.length > 10 ? 0.12 : 0.16));
    c.translate(w * 0.5, h * 0.44); c.rotate(-0.3); c.transform(1, 0, -0.28, 1, 0, 0);
    c.font = `italic 900 ${fs}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const tw = Math.min(w * 0.9, c.measureText(text).width);
    // the slash: a tapered ink stroke under the letters, ragged at both ends
    c.fillStyle = '#050605';
    c.beginPath(); c.moveTo(-tw * 0.62, fs * 0.08);
    for (let i = 0; i <= 24; i++) { const x = -tw * 0.62 + (tw * 1.3 * i) / 24; c.lineTo(x, -fs * (0.34 * Math.sin((Math.PI * i) / 24) + 0.04) + (rnd() - 0.5) * fs * 0.06); }
    for (let i = 24; i >= 0; i--) { const x = -tw * 0.62 + (tw * 1.3 * i) / 24; c.lineTo(x, fs * (0.42 * Math.sin((Math.PI * i) / 24) + 0.06) + (rnd() - 0.5) * fs * 0.06); }
    c.closePath(); c.fill();
    // the letters: an ink edge, then the colour
    c.lineJoin = 'miter'; c.lineWidth = fs * 0.12; c.strokeStyle = '#050605'; c.strokeText(text, 0, 0, w * 0.9);
    c.fillStyle = colour; c.fillText(text, 0, 0, w * 0.9);
    // dry brush: thin gaps along the stroke direction cut through the colour
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) { const y = (rnd() - 0.5) * fs * 0.9, x = (rnd() - 0.5) * tw, l = tw * (0.08 + rnd() * 0.3); c.fillRect(x, y, l, Math.max(1, fs * (0.008 + rnd() * 0.02))); }
    c.globalCompositeOperation = 'source-over';
    // flecks thrown off the end of the stroke
    for (let i = 0; i < 40; i++) { const x = tw * (0.2 + rnd() * 0.5) * (rnd() < 0.7 ? 1 : -1), y = (rnd() - 0.5) * fs * 1.6, r = fs * (0.006 + rnd() * rnd() * 0.05); c.fillStyle = rnd() < 0.75 ? '#050605' : colour; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    this.art = a; this.t = 0;
    cancelAnimationFrame(this.raf);
    let last = performance.now();
    const step = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (this.draw(dt)) this.raf = requestAnimationFrame(step); };
    this.raf = requestAnimationFrame(step);
  }
  /** wipe in along the slash (0.09 s), hold, then slide on along it and fade (0.22 s); 0.95 s in all */
  private draw(dt: number): boolean {
    const c = this.ctx, w = this.cv.width, h = this.cv.height;
    c.clearRect(0, 0, w, h);
    if (!this.art || this.t < 0) return false;
    this.t += dt; const t = this.t;
    if (t > 0.95) { this.t = -1; return false; }
    const wipe = Math.min(1, t / 0.09), out = Math.max(0, (t - 0.73) / 0.22);
    c.save();
    c.globalAlpha = 1 - out * out;
    const dx = Math.cos(-0.3) * w * 0.08 * out, dy = Math.sin(-0.3) * w * 0.08 * out;
    c.beginPath(); c.rect(0, 0, w * (0.05 + 0.95 * wipe) + w * 0.1, h); c.clip();
    c.drawImage(this.art, dx, dy);
    c.restore();
    return true;
  }
}
