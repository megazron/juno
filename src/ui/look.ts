// (quality reset, docs/LOOK.md section 7) the calm screen is the default: the picture is the interface. A thin health
// bar and a thin Spark bar, low and quiet; no callouts, combo counter, move names, enemy bars or screen flashes; hints
// only when the player is stuck. ?ui=full brings the old arcade HUD back (debugging, training).
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const CALM = Q.get('ui') !== 'full';
/** (look test) `?look=paint`: the painterly look, a test beside the reset look (which stays the default until a look
 *  chooses). Lit like a painting: banded light with soft edges, a painted albedo, a thin bright rim, green haze and depth of
 *  field, characters animated on twos (`twos=0` turns that off), and an ink treatment kept for impact frames and finishers.
 *  The calm screen (CALM) stays on with it. */
export const PAINT = Q.get('look') === 'paint';
export const TWOS = PAINT && Q.get('twos') !== '0';

export const CALM_CSS = `
.hud.calm .combo,.hud.calm .sticker,.hud.calm .banner,.hud.calm .prompts,.hud.calm .wheel,.hud.calm .powers,.hud.calm .phint,
.hud.calm .trial,.hud.calm .impact,.hud.calm .lines,.hud.calm .foot{display:none!important}
.hud.calm .topleft{left:3.2vw;top:auto;bottom:4.2vh;width:15vw;min-width:150px;opacity:.82}
.hud.calm .lbl{display:none}
.hud.calm .bar{height:3px;border:0;border-radius:0;background:rgba(255,255,255,.16);margin-top:5px}
.hud.calm .hp i{background:#d9d2c4}
.hud.calm .warm{display:none}.hud.calm .warm.low{display:block;animation:none}.hud.calm .warm i{background:#b88a5a}.hud.calm .warm span{display:none}
.hud.calm .pips{gap:3px;margin-top:5px}
.hud.calm .pips b{flex:1;width:auto;height:2px;border:0;border-radius:0;box-shadow:none!important;animation:none!important;
  background:linear-gradient(90deg,#7dffb0 calc(var(--f)*100%),rgba(255,255,255,.12) 0)}
`;

/** a hint waits until the player has made no progress for a while, shows once for a few seconds, then waits again */
export class StuckHint {
  text = ''; t = 0;
  wait: number; show: number; again: number;
  constructor(wait = 18, show = 6, again = 30) { this.wait = wait; this.show = show; this.again = again; }
  /** returns the text to show now ('' = nothing) */
  update(hint: string, dt: number): string {
    if (hint !== this.text) { this.text = hint; this.t = 0; }
    if (!hint) return '';
    this.t += dt;
    const c = this.t < this.wait ? -1 : (this.t - this.wait) % (this.show + this.again);
    return c >= 0 && c < this.show ? hint : '';
  }
}
