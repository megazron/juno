// Keyboard + mouse, gamepad and touch, merged into one InputFrame per sim step (DESIGN.md section 11).
import { B } from '../sim/sim.ts';
import type { InputFrame } from '../sim/sim.ts';

const KEYMAP: Record<string, number> = {
  KeyJ: B.L, KeyK: B.H, KeyE: B.S, KeyL: B.S, Space: B.J, ShiftLeft: B.D, ShiftRight: B.D, KeyQ: B.G, Tab: B.LOCK,
  Digit1: B.T1, Digit2: B.T2, Digit3: B.T3, Digit4: B.T0, KeyF: B.SUP,
  // (powers) four powers: E R C V (and the mouse side buttons for 3 and 4); 5 6 7 pull U-TURN, HANGTIME, AIRMAIL
  KeyR: B.P2, KeyC: B.P3, KeyV: B.P4, Digit5: B.T4, Digit6: B.T5, Digit7: B.T6, Digit8: B.T7,
};
/** the keys of the four power buttons, for the HUD */
export const POWER_KEYS = { kb: ['E', 'R', 'C', 'V'], pad: ['B', 'RT+X', 'RT+Y', 'RT+B'] };
export const KEY_HELP = [
  ['Move', 'WASD'], ['Camera', 'mouse (click to capture)'], ['Light / Heavy', 'LMB / RMB  or  J / K'], ['Powers 1-4', 'E  R  C  V  (mouse side buttons: 3, 4)'], ['Jump', 'Space'], ['Dodge (hold: sprint)', 'Shift'],
  ['Guard (tap: parry)', 'Q'], ['Lock-on', 'Tab'], ['Pull a thread / Rethread', '1 BRAWNSTONE  2 1-2  3 RUSH HOUR  5 U-TURN  6 HANGTIME  7 AIRMAIL  4 back to Juno'], ['Fly (AIRMAIL) / swing (HANGTIME)', 'hold Space in the air / Space again in the air'], ['Super (5 pips)', 'F'], ['Training panel', 'P'], ['Frame data', 'O'],
];

export class Input {
  keys = new Set<string>();
  mouse = 0;
  look = { x: 0, y: 0 };
  touchMove = { x: 0, y: 0 };
  touchHeld = 0;
  padIndex = -1;
  usingPad = false; usingTouch = false;
  onKey: (code: string) => void = () => {};
  /** scripted input for recordings and tests (same path as real input) */
  script: ((f: number) => InputFrame | null) | null = null;
  constructor(canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (!e.repeat) this.onKey(e.code);
      this.keys.add(e.code); this.usingPad = false;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse = 0; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas && !this.usingTouch) { canvas.requestPointerLock?.(); }
      this.mouse |= Input.mbit(e.button);
    });
    addEventListener('mouseup', (e) => { this.mouse &= ~Input.mbit(e.button); });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { this.look.x += e.movementX * 0.0032; this.look.y += e.movementY * 0.0026; } });
    addEventListener('gamepadconnected', (e) => { this.padIndex = (e as GamepadEvent).gamepad.index; });
  }

  static mbit(b: number) { return b === 0 ? B.L : b === 2 ? B.H : b === 1 ? B.LOCK : b === 3 ? B.P3 : b === 4 ? B.P4 : 0; }
  pad(): { held: number; mx: number; my: number; lx: number; ly: number } | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = (this.padIndex >= 0 ? pads[this.padIndex] : null) || Array.from(pads).find((x) => x) || null;
    if (!p) return null;
    const b = (i: number) => !!p.buttons[i]?.pressed;
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    let held = 0;
    // (powers) RT held turns X / Y / B into powers 2 / 3 / 4 (B alone is power 1); View held turns the D-pad into U-TURN, HANGTIME, AIRMAIL
    const rt = b(7) && !b(6), view = b(8);
    if (b(0)) held |= B.J; if (b(1)) held |= rt ? B.P4 : B.S; if (b(2)) held |= rt ? B.P2 : B.L; if (b(3)) held |= rt ? B.P3 : B.H;
    if (b(4)) held |= B.G; if (b(5)) held |= B.D; if (b(11)) held |= B.LOCK;
    if (b(6) && b(7)) held |= B.SUP;
    if (view) { if (b(12)) held |= B.T4; if (b(15)) held |= B.T5; if (b(14)) held |= B.T6; }
    else { if (b(12)) held |= B.T1; if (b(15)) held |= B.T2; if (b(14)) held |= B.T3; }
    if (b(13)) held |= B.T0;
    const r = { held, mx: dz(p.axes[0] || 0), my: dz(p.axes[1] || 0), lx: dz(p.axes[2] || 0), ly: dz(p.axes[3] || 0) };
    if (held || r.mx || r.my || r.lx || r.ly) this.usingPad = true;
    return r;
  }

  /** (cheat menu, pause) pad buttons as key codes on the frame they go down: Pad0..Pad15, and Start as PadStart too.
   *  Polled every drawn frame, so it works on the title and in pause, when the sim (and pad()) does not run. */
  private padPrev: boolean[] = [];
  pollPadKeys() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = (this.padIndex >= 0 ? pads[this.padIndex] : null) || Array.from(pads).find((x) => x) || null;
    if (!p) return;
    for (let i = 0; i < Math.min(16, p.buttons.length); i++) {
      const on = !!p.buttons[i]?.pressed;
      if (on && !this.padPrev[i]) { this.usingPad = true; this.onKey(i === 9 ? 'PadStart' : 'Pad' + i); }
      this.padPrev[i] = on;
    }
  }
  /** camera look since the last call (mouse, right stick); called once per rendered frame */
  takeLook(dt: number) {
    let x = this.look.x, y = this.look.y; this.look.x = 0; this.look.y = 0;
    if (this.padLook.x || this.padLook.y) { x += this.padLook.x * dt * 3.2; y += this.padLook.y * dt * 2.2; }
    x += this.touchLook.x; y += this.touchLook.y; this.touchLook.x = 0; this.touchLook.y = 0;
    return { x, y };
  }
  padLook = { x: 0, y: 0 };
  touchLook = { x: 0, y: 0 };

  /** this step's input in world space (movement is camera-relative) */
  frame(camYaw: number, f: number): InputFrame {
    if (this.script) { const s = this.script(f); if (s) return s; }
    let held = this.mouse | this.touchHeld;
    for (const k of this.keys) held |= KEYMAP[k] || 0;
    let ix = 0, iy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    const p = this.pad();
    this.padLook.x = p ? p.lx : 0; this.padLook.y = p ? p.ly : 0;
    if (p) { held |= p.held; if (p.mx || p.my) { ix = p.mx; iy = -p.my; } }
    if (this.touchMove.x || this.touchMove.y) { ix = this.touchMove.x; iy = this.touchMove.y; }
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
    // forward = (sin yaw, cos yaw); screen right = (-cos yaw, sin yaw)
    const s = Math.sin(camYaw), c = Math.cos(camYaw);
    return { held, mx: s * iy - c * ix, mz: c * iy + s * ix };
  }
}
