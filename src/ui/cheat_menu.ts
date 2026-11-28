// The cheat menu (for testing): jump to any level and checkpoint, any Kinship Trial, any cutscene, any form's first
// transformation cinematic; set the roster, Knots and mutations; god mode, one-hit kills, infinite Spark, game speed,
// free camera, no HUD, hitboxes. Opened by the word in src/sim/cheats.ts typed on the title or in pause, the pad
// sequence there, five taps in the top-left corner on touch, or `?cheat=<word>` in the URL. A cheat session is marked
// on screen and never writes the real save (Knots and the seen cinematics go to separate keys).
import { CALM } from './look.ts';
import { CHEAT_KEYS, CHEAT_PAD, allLevels, checkpoints, cutIndex, trialIndex, cheatQuery } from '../sim/cheats.ts';
import type { CheatOpts } from '../sim/cheats.ts';

export interface CheatHost {
  level: string | null;
  forms: { id: string; name: string }[];
  muts: string[];
  get: () => CheatOpts;
  /** what is in force now (the menu shows it; a field the tester does not touch is left to the game) */
  live: () => { roster: string[]; knots: number; muts: string[] };
  apply: (o: CheatOpts) => void;
  playCine: (form: string) => void;
  pause: (on: boolean) => void;
  /** sandbox only: the weather and time of the yard, applied by a reload */
  weather?: { options: string[]; current: string; set: (w: string) => void };
}

/** watches key codes for the word and the pad sequence; `prefix` says whether a code could be the start of one */
export class CodeWatcher {
  buf: string[] = []; private onMatch: () => void;
  constructor(onMatch: () => void) { this.onMatch = onMatch; }
  push(code: string): boolean {
    this.buf.push(code); if (this.buf.length > 12) this.buf.shift();
    for (const seq of [CHEAT_KEYS, CHEAT_PAD]) { const t = this.buf.slice(-seq.length); if (t.length === seq.length && t.every((c, i) => c === seq[i])) { this.buf = []; this.onMatch(); return true; } }
    return false;
  }
  /** is the buffer (ending in the last code) the start of a sequence? */
  prefix(): boolean {
    for (const seq of [CHEAT_KEYS, CHEAT_PAD]) for (let n = Math.min(seq.length - 1, this.buf.length); n >= 1; n--) { const t = this.buf.slice(-n); if (t.every((c, i) => c === seq[i])) return true; }
    return false;
  }
}

/** five taps within 3 s in the top-left corner (touch screens) */
export function cornerTaps(onMatch: () => void) {
  let taps: number[] = [];
  addEventListener('pointerdown', (e) => {
    if (e.clientX > innerWidth * 0.12 || e.clientY > innerHeight * 0.12) { taps = []; return; }
    const t = performance.now(); taps = taps.filter((x) => t - x < 3000); taps.push(t);
    if (taps.length >= 5) { taps = []; onMatch(); }
  }, true);
}

const CSS = `position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(940px,96vw);max-height:90vh;overflow:auto;z-index:95;
background:rgba(4,10,7,.97);border:1px solid #2dffb0;color:#d8ffe6;font:16px system-ui,sans-serif;padding:16px 20px;box-shadow:0 10px 40px #000;display:none`;

export class CheatMenu {
  root: HTMLElement; open = false; badge: HTMLElement;
  private h: CheatHost;
  constructor(h: CheatHost) {
    this.h = h;
    this.root = document.createElement('div'); this.root.id = 'cheatmenu'; this.root.style.cssText = CSS; document.body.appendChild(this.root);
    this.badge = document.createElement('div');
    this.badge.style.cssText = 'position:fixed;right:1vw;top:1vh;z-index:94;font:700 11px system-ui;letter-spacing:.2em;color:#ffcf7a;background:rgba(0,0,0,.5);padding:3px 8px;pointer-events:none;display:none';
    this.badge.textContent = 'TEST SESSION: NOT SAVED'; document.body.appendChild(this.badge);
    if (CALM) this.badge.style.cssText += ';opacity:.35;font-size:10px;letter-spacing:.2em;background:none;border:0;color:#bdb6aa'; // (quality reset) quiet
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') { e.stopImmediatePropagation(); this.toggle(false); } }, true);
  }
  markSession() { this.badge.style.display = 'block'; }
  toggle(on = !this.open) {
    this.open = on; this.root.style.display = on ? 'block' : 'none'; this.h.pause(on);
    if (on) { this.markSession(); this.draw(); document.exitPointerLock?.(); }
  }
  private go(level: string, cp: string) { location.search = cheatQuery(level, { ...this.h.get(), at: cp }); }
  draw() {
    const h = this.h, o = h.get(), now = h.live(), lv = allLevels();
    const sel = (id: string, opts: [string, string][]) => `<select id="${id}" style="background:#0b1a12;color:#d8ffe6;border:1px solid #2dffb0;padding:3px;max-width:100%">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
    const btn = (id: string, l: string) => `<button id="${id}" style="background:#123824;color:#d8ffe6;border:1px solid #2dffb0;padding:4px 10px;margin:2px;cursor:pointer">${l}</button>`;
    const chk = (id: string, l: string, v: boolean) => `<label style="margin-right:14px;white-space:nowrap"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${l}</label>`;
    const H = (t: string) => `<div style="font:800 11px system-ui;letter-spacing:.25em;color:#39ff88;margin:12px 0 6px">${t}</div>`;
    const cur = h.level ?? lv[0].id;
    this.root.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><div style="font:900 18px system-ui;letter-spacing:.12em">TEST MENU</div>${btn('cm_close', 'Close (Esc)')}</div>
      <div style="color:#9fc9c2;font-size:12px">A test session: nothing here is saved to your real progress. Jumps reload the level and play it to the point with the autopilot.</div>
      ${H('JUMP')}
      ${sel('cm_lv', lv.map((l) => [l.id, `${l.id} ${l.name}`]))} ${sel('cm_cp', [])} ${btn('cm_go', 'Go')}
      <div style="margin-top:6px">${sel('cm_cut', cutIndex().map((c) => [`${c.level}|cut:${c.cut}`, `Cutscene: ${c.cut} (${c.level})`]))} ${btn('cm_gocut', 'Play cutscene')}</div>
      <div style="margin-top:6px">${sel('cm_tr', trialIndex().map((t) => [`${t.level}|${t.cp}`, `Kinship Trial: ${t.person} (${t.level})`]))} ${btn('cm_gotr', 'Go to trial')}</div>
      <div style="margin-top:6px">First transformation: ${h.forms.map((f) => btn('cm_cine_' + f.id, f.name)).join('')}</div>
      ${H('SESSION')}
      <div>Roster: ${h.forms.map((f) => chk('cm_r_' + f.id, f.name, (o.roster ?? now.roster).includes(f.id))).join('')}</div>
      <div style="margin-top:6px">Knots: <input id="cm_kn" type="number" min="0" step="50" value="${o.knots ?? now.knots}" style="width:90px;background:#0b1a12;color:#d8ffe6;border:1px solid #2dffb0"></div>
      <div style="margin-top:6px">Mutations: ${h.muts.length ? h.muts.map((m) => chk('cm_m_' + m.replace(':', '_'), m, (o.muts ?? now.muts).includes(m))).join('') : 'none built'}</div>
      ${H('TOGGLES')}
      <div>${chk('cm_god', 'God mode', !!o.god)}${chk('cm_one', 'One-hit kills', !!o.oneHit)}${chk('cm_loom', 'Infinite Spark', !!o.loom)}${chk('cm_free', 'Free camera (WASD, Q/E, mouse; Shift fast)', !!o.free)}</div>
      <div style="margin-top:6px">${chk('cm_hud', 'Hide HUD', o.hud === false)}${chk('cm_hit', 'Hitboxes', !!o.hit)}
        Speed <input id="cm_sp" type="range" min="0.25" max="2" step="0.25" value="${o.speed ?? 1}"> <span id="cm_spv">${o.speed ?? 1}x</span></div>
      ${H('WEATHER AND TIME')}
      <div>${h.weather ? sel('cm_w', h.weather.options.map((w) => [w, w])) + ' ' + btn('cm_wgo', 'Set') : '<span style="color:#9fc9c2">Story levels have their own fixed weather and hour (Storm Night). The training yard has a choice.</span>'}</div>`;
    const $ = <T extends HTMLElement>(id: string) => this.root.querySelector('#' + id) as T;
    const lvSel = $<HTMLSelectElement>('cm_lv'), cpSel = $<HTMLSelectElement>('cm_cp');
    const fillCp = () => { const l = lv.find((x) => x.id === lvSel.value)!; cpSel.innerHTML = checkpoints(l).map((c) => `<option value="${c.id}">${c.label}</option>`).join(''); };
    lvSel.value = cur; fillCp(); lvSel.onchange = fillCp;
    $('cm_close').onclick = () => this.toggle(false);
    $('cm_go').onclick = () => this.go(lvSel.value, cpSel.value);
    $('cm_gocut').onclick = () => { const [l, c] = $<HTMLSelectElement>('cm_cut').value.split('|'); this.go(l, c); };
    $('cm_gotr').onclick = () => { const [l, c] = $<HTMLSelectElement>('cm_tr').value.split('|'); this.go(l, c); };
    for (const f of h.forms) $('cm_cine_' + f.id).onclick = () => { this.toggle(false); h.playCine(f.id); };
    if (h.weather) { const w = $<HTMLSelectElement>('cm_w'); w.value = h.weather.current; $('cm_wgo').onclick = () => h.weather!.set(w.value); }
    const dirty = new Set<string>();
    const touched = (pre: string) => [...dirty].some((d) => d.startsWith(pre));
    const read = (): CheatOpts => ({
      roster: touched('cm_r_') ? h.forms.filter((f) => $<HTMLInputElement>('cm_r_' + f.id).checked).map((f) => f.id) : o.roster,
      knots: touched('cm_kn') ? Math.max(0, Number($<HTMLInputElement>('cm_kn').value) || 0) : o.knots,
      muts: touched('cm_m_') ? h.muts.filter((m) => $<HTMLInputElement>('cm_m_' + m.replace(':', '_')).checked) : o.muts,
      god: $<HTMLInputElement>('cm_god').checked, oneHit: $<HTMLInputElement>('cm_one').checked, loom: $<HTMLInputElement>('cm_loom').checked,
      free: $<HTMLInputElement>('cm_free').checked, hud: !$<HTMLInputElement>('cm_hud').checked, hit: $<HTMLInputElement>('cm_hit').checked,
      speed: Number($<HTMLInputElement>('cm_sp').value),
    });
    this.root.querySelectorAll('input').forEach((el) => { el.addEventListener('input', () => { dirty.add(el.id); $('cm_spv').textContent = $<HTMLInputElement>('cm_sp').value + 'x'; h.apply({ ...h.get(), ...read() }); }); });
  }
}
