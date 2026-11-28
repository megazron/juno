// DOM HUD: health, Warmth cord, Spark pips, quick threads, combo counter, prompts, sticker, training panel, frame data.
import { FORM_NAME, MOVES, STARTERS } from '../sim/moves.ts';
import { FORM_DEFS, perForm } from '../sim/formdefs.ts';
import type { FormId } from '../sim/moves.ts';
import type { Sim } from '../sim/sim.ts';
import { BUFFER, STRING_WINDOW } from '../sim/sim.ts';
import { KEY_HELP, POWER_KEYS } from '../input/input.ts';
import { t, getLang, setLang, LANGS, type Lang } from './i18n.ts';
import { CALM, CALM_CSS } from './look.ts';

/** (step 4) each form's signature green (its aura); the old brick red, magenta and orange are gone */
export const HERO: Record<FormId, string> = perForm((f) => FORM_DEFS[f].colour);
const el = (tag: string, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

export class Hud {
  root = el('div', 'hud');
  hp = el('div', 'bar hp'); hpF = el('i');
  warm = el('div', 'bar warm'); warmF = el('i'); warmT = el('span');
  pips = el('div', 'pips');
  wheel = el('div', 'wheel');
  combo = el('div', 'combo');
  sticker = el('div', 'sticker');
  banner = el('div', 'banner');
  prompts = el('div', 'prompts');
  frame = el('pre', 'framedata');
  panel = el('div', 'panel');
  flash = el('div', 'impact');
  vignette = el('div', 'vignette');
  lines = el('canvas', 'lines') as HTMLCanvasElement;
  disclaimer = el('div', 'foot', 'JUNO: Destroyer of the Universe. A free fan-of-the-genre game: original work, no affiliation with any rights holder, no money.');
  slots: Record<string, HTMLElement> = {};
  // (powers) the power bar, the form's own gauge, prop hints, the trial count
  powers = el('div', 'powers'); pslots: HTMLElement[] = []; pstat = el('div', 'pstat'); hint = el('div', 'phint'); trial = el('div', 'trial');
  padKeys = false;
  bannerT = 0; bannerS = 0; stickerT = 0; flashT = 0; vigT = 0; linesT = 0;
  showFrame = false;
  constructor() {
    document.body.appendChild(this.root);
    const top = el('div', 'topleft');
    this.hp.appendChild(this.hpF); this.warm.appendChild(this.warmF); this.warm.appendChild(this.warmT);
    top.append(el('div', 'lbl', 'HEALTH'), this.hp, el('div', 'lbl', 'WARMTH'), this.warm, el('div', 'lbl', 'SPARK'), this.pips);
    for (let i = 0; i < 5; i++) this.pips.appendChild(el('b'));
    for (const [k, f] of [['1', 'brawn'], ['2', 'onetwo'], ['3', 'rush'], ['5', 'uturn'], ['6', 'hangtime'], ['7', 'airmail'], ['4', 'human']] as [string, FormId][]) {
      const s = el('div', 'slot', `<b>${k}</b><span>${FORM_NAME[f]}</span><em></em>`); s.style.setProperty('--c', HERO[f]); this.slots[f] = s; this.wheel.appendChild(s);
    }
    this.lines.width = 512; this.lines.height = 288;
    for (let i = 0; i < 4; i++) { const d = el('div', 'pw', '<b></b><span></span><i></i><em></em>'); this.pslots.push(d); this.powers.appendChild(d); }
    this.powers.prepend(this.pstat);
    this.root.append(this.vignette, this.lines, top, this.wheel, this.combo, this.sticker, this.banner, this.prompts, this.frame, this.panel, this.flash, this.disclaimer, this.powers, this.hint, this.trial);
    const css = document.createElement('style');
    css.textContent = `.hud .powers{position:fixed;right:18px;bottom:64px;display:flex;flex-direction:column;gap:5px;align-items:flex-end;z-index:6;font-family:inherit}
.hud .pw{position:relative;display:flex;align-items:center;gap:8px;min-width:190px;padding:5px 10px 5px 6px;background:rgba(6,14,10,0.72);border:1px solid rgba(57,255,136,0.55);clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);overflow:hidden;color:#e8fff0;font-size:13px;letter-spacing:0.04em}
.hud .pw b{min-width:34px;text-align:center;font-size:11px;padding:2px 4px;background:rgba(57,255,136,0.18);border:1px solid rgba(57,255,136,0.6);color:#b6ffd0}
.hud .pw span{flex:1;font-weight:800;text-transform:uppercase}
.hud .pw i{position:absolute;left:0;top:0;bottom:0;background:rgba(0,0,0,0.62);pointer-events:none}
.hud .pw em{font-style:normal;font-size:11px;color:#9dffc8}
.hud .pw.cd span,.hud .pw.no span{opacity:0.45}.hud .pw.live{border-color:#d8ffe6;box-shadow:0 0 12px rgba(57,255,136,0.8)}
.hud .pstat{font-size:12px;color:#d8ffe6;background:rgba(6,14,10,0.6);padding:3px 8px;border-left:2px solid #39ff88;letter-spacing:0.05em}
.hud .pstat u{text-decoration:none;padding:0 5px;margin:0 2px;border:1px solid rgba(255,255,255,0.25)}.hud .pstat u.on{border-color:#d8ffe6;background:rgba(57,255,136,0.25);color:#fff}
.hud .phint{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);font-size:13px;color:#d8ffe6;background:rgba(6,14,10,0.7);padding:5px 12px;border:1px solid rgba(57,255,136,0.45);opacity:0;transition:opacity .2s;z-index:6;letter-spacing:0.04em}
.hud .trial{position:fixed;right:18px;top:14px;font-size:12px;color:#b6ffd0;background:rgba(6,14,10,0.6);padding:4px 10px;border:1px solid rgba(57,255,136,0.4);letter-spacing:0.06em;z-index:6}`;
    if (CALM) { css.textContent += CALM_CSS; this.root.classList.add('calm'); }
    document.head.appendChild(css);
    this.frame.style.display = 'none'; this.panel.style.display = 'none';
  }
  /** one callout at a time: a shorter (less important) one does not cut off a longer one still showing (boss fights flickered
   *  between four callouts a second) */
  say(text: string, color = '#f1e9da', secs = 0.8) { if (CALM) return; text = t(text); if (text !== this.banner.textContent && this.bannerT > 0.3 && secs < this.bannerS) return; this.bannerS = secs; this.banner.textContent = text; this.banner.style.color = color; this.bannerT = secs; this.banner.style.opacity = '1'; this.banner.style.transform = 'translate(-50%,0) scale(1.25)'; }
  stick(name: string, color: string) { if (CALM) return; this.sticker.textContent = name + '!'; this.sticker.style.setProperty('--c', color); this.stickerT = 1.1; this.sticker.style.opacity = '1'; this.sticker.style.transform = `translate(-50%,0) rotate(${(Math.random() * 8 - 4).toFixed(1)}deg) scale(1.3)`; }
  /** the impact frame: a warm burst centred on the hit (not a full-screen white), held `frames`, then faded over 6 f.
   *  Peak strength is kept low (the Phase 0 flash was too strong); "Reduce flashing" turns it off. */
  flashPeak = 0; flashHold = 0;
  impact(kind: 'invert' | 'white', frames: number, sx = innerWidth / 2, sy = innerHeight / 2) {
    if (CALM) return;
    this.flash.className = 'impact ' + kind;
    if (kind === 'white') this.flash.style.background = `radial-gradient(circle at ${sx}px ${sy}px, rgba(255,246,220,0.95) 0%, rgba(255,214,150,0.55) 18%, rgba(255,214,150,0) 55%)`;
    else this.flash.style.background = '';
    this.flashPeak = kind === 'white' ? 0.42 : 0.5; this.flashHold = frames / 60; this.flashT = frames / 60 + 0.1; this.flash.style.opacity = String(this.flashPeak);
  }
  hurt() { this.vigT = 0.35; }
  speedLines(secs: number) { if (!CALM) this.linesT = secs; }

  update(sim: Sim, dt: number, project: (x: number, y: number, z: number) => { x: number; y: number; vis: boolean }) {
    const p = sim.p;
    this.hpF.style.width = `${(100 * p.hp) / p.hpMax}%`;
    this.warmF.style.width = `${(100 * p.warmth) / p.warmthMax}%`;
    this.warmT.textContent = p.form === 'human' ? (p.lockout > 0 ? `unravelled ${Math.ceil(p.lockout / 60)} s` : 'refilling') : `${Math.ceil(p.warmth)} s`;
    this.warm.classList.toggle('low', p.form !== 'human' && p.warmth < 20);
    const pipEls = this.pips.children;
    for (let i = 0; i < 5; i++) { const f = Math.max(0, Math.min(1, p.spark - i)); (pipEls[i] as HTMLElement).style.setProperty('--f', String(f)); pipEls[i].classList.toggle('full', f >= 1); }
    this.pips.classList.toggle('super', p.spark >= p.sparkMax);
    this.updatePowers(sim, project);
    for (const f of ['brawn', 'onetwo', 'rush', 'uturn', 'hangtime', 'airmail', 'human'] as FormId[]) {
      const s = this.slots[f]; s.classList.toggle('on', p.form === f);
      s.style.display = sim.allowed && f !== 'human' && !sim.allowed.has(f) ? 'none' : ''; // (campaign) only the threads the story has given
      const lock = f === 'human' ? 0 : Math.max(p.frayed[f], p.lockout);
      s.classList.toggle('locked', lock > 0); (s.querySelector('em') as HTMLElement).textContent = lock > 0 ? `${Math.ceil(lock / 60)}s` : '';
    }
    this.combo.innerHTML = p.combo >= 2 ? `<b>${p.combo}</b> HITS` : '';
    this.combo.style.opacity = p.combo >= 2 ? String(Math.min(1, p.comboT / 30)) : '0';
    if (this.bannerT > 0) { this.bannerT -= dt; this.banner.style.transform = 'translate(-50%,0) scale(1)'; if (this.bannerT <= 0) this.banner.style.opacity = '0'; }
    if (this.stickerT > 0) { this.stickerT -= dt; if (this.stickerT < 0.9) this.sticker.style.transform = this.sticker.style.transform.replace('scale(1.3)', 'scale(1)'); if (this.stickerT <= 0) this.sticker.style.opacity = '0'; }
    if (this.flashT > 0) { this.flashT -= dt; const fade = this.flashT - 0.1 >= 0 ? 1 : Math.max(0, this.flashT / 0.1); this.flash.style.opacity = this.flashT <= 0 ? '0' : String(this.flashPeak * fade); }
    if (this.vigT > 0) { this.vigT -= dt; } this.vignette.style.opacity = String(Math.max(0, this.vigT / 0.35) * 0.9 + (p.form !== 'human' && p.warmth < 15 ? 0.25 : 0));
    this.drawLines(dt);
    // prompts over enemies: health and stagger bars, FINISHER and RETHREAD when an enemy is dizzy, RIPOSTE
    let html = '';
    for (const e of sim.enemies) {
      if (e.state === 'dead') continue;
      const s = project(e.b.x, e.b.y + e.b.h + 0.45, e.b.z); if (!s.vis) continue;
      const near = Math.hypot(e.b.x - p.b.x, e.b.z - p.b.z) < 3.5;
      html += `<div class="ebar" style="left:${s.x}px;top:${s.y}px"><i style="width:${Math.max(0, (100 * e.hp) / e.hpMax)}%"></i><u style="width:${(100 * e.stagger) / e.staggerMax}%" class="${e.dizzy > 0 ? 'dz' : ''}"></u>`;
      if (e.dizzy > 0 && p.form !== 'human' && e.state !== 'air') html += `<div class="fin ${near ? 'near' : ''}">FINISHER <small>Heavy, or Rethread 1-3</small></div>`;
      if (e.coat > 0) html += `<div class="tag">COATED</div>`;
      if (e.kind === 'shell' && !e.shield) html += `<div class="tag brk">GUARD DOWN</div>`;
      html += `</div>`;
    }
    if (p.riposte > 0) html += `<div class="riposte">RIPOSTE!</div>`;
    if (p.locked) { const t = sim.enemyById(p.target); if (t) { const s = project(t.b.x, t.b.y + t.b.h * 0.5, t.b.z); if (s.vis) html += `<div class="lock" style="left:${s.x}px;top:${s.y}px"></div>`; } }
    this.prompts.innerHTML = html;
    if (this.showFrame) this.frame.textContent = this.frameText(sim);
  }
  /** (powers) the bar: each power's key, name, cooldown (dark fill), cost; the form's gauge; hints near props */
  updatePowers(sim: Sim, project: (x: number, y: number, z: number) => { x: number; y: number; vis: boolean }) {
    const p = sim.p, ps = p.pw, ids = STARTERS[p.form].P, keys = this.padKeys ? POWER_KEYS.pad : POWER_KEYS.kb;
    ids.forEach((id, i) => {
      const m = MOVES[id], d = this.pslots[i], cd = m.cd ? ps.cd[i] / m.cd : 0;
      (d.children[0] as HTMLElement).textContent = keys[i]; (d.children[1] as HTMLElement).textContent = m.name;
      (d.children[2] as HTMLElement).style.width = `${Math.max(0, Math.min(1, cd)) * 100}%`;
      (d.children[3] as HTMLElement).textContent = ps.cd[i] > 0 ? `${(ps.cd[i] / 60).toFixed(1)}s` : m.cost ? `${m.cost} SPARK` : m.warm ? `${m.warm}s WARMTH` : '';
      d.classList.toggle('cd', ps.cd[i] > 0); d.classList.toggle('no', !!m.cost && p.spark < m.cost && !sim.settings.infiniteSpark);
      d.classList.toggle('live', p.move?.id === id || (!!p.move && p.move.id !== id && MOVES[p.move.id]?.form === p.form && p.move.kind === 'special' && i === 0 && p.move.id === 'b_LLP'));
    });
    let st = '';
    if (p.form === 'uturn') st = `REAGENT ${(['steam', 'foam', 'tar'] as const).map((a) => `<u class="${ps.ammo === a ? 'on' : ''}">${a.toUpperCase()}</u>`).join('')} &nbsp;HEAT ${'|'.repeat(ps.heat)}${'.'.repeat(Math.max(0, 5 - ps.heat))}${ps.vent > 0 ? ' VENTING' : ''}`;
    if (p.form === 'rush') st = `BODY <u class="${ps.glass ? '' : 'on'}">GOO</u><u class="${ps.glass ? 'on' : ''}">GLASS</u> &nbsp;SPEED ${Math.round(p.speed * 100)}%${sim.eSlow > 0 ? ` &nbsp;OVERCLOCK ${(sim.eSlow / 60).toFixed(1)}s` : ''}`;
    if (p.form === 'airmail') st = `${ps.flying ? 'FLYING (hold Jump to climb)' : 'Jump, then hold Jump: fly'}${ps.carry >= 0 ? ' &nbsp;CARRYING: Sky Carry again to drop' : ''}`;
    if (p.form === 'hangtime') st = `${p.state === 'swing' ? 'SWINGING: Jump lets go, Light kicks' : 'Jump twice: swing on a hook'}${ps.armourT > 0 ? ` &nbsp;GLUE ARMOUR ${(ps.armourT / 60).toFixed(1)}s` : ''}`;
    if (p.form === 'brawn') st = ps.fortressF > 0 ? `FORTRESS ${(ps.fortressF / 60).toFixed(1)}s${ps.fortressF >= 60 ? ': let go to burst' : ''}` : 'Fault Slam at a ledge builds a ramp';
    if (p.form === 'onetwo') st = `BUBBLES WAITING ${sim.bubbles.filter((u) => u.stick).length}${p.bank > 0 ? ` &nbsp;BANKED x${p.bank}` : ''}`;
    if (p.form === 'human') st = 'Thread Pull with no foe near: grapple to a hook';
    if (p.form === 'pintsize') st = `ORB ${'<u class="on">&#9679;</u>'.repeat(ps.orb)}${'<u>&#9675;</u>'.repeat(Math.max(0, 6 - ps.orb))}${ps.hidden > 0 ? ' &nbsp;UNSEEN' : ''}${ps.ride >= 0 ? ' &nbsp;RIDING: steer with the stick, V to hop off' : ' &nbsp;x3 on a foe winding up or from behind'}`;
    this.pstat.innerHTML = st;
    // the nearest puzzle prop that is not done yet
    let best = null as null | { hint: string; d: number };
    for (const pr of sim.props) { if (pr.on) continue; const d = Math.hypot(pr.x - p.b.x, pr.z - p.b.z); if (d < 7 && (!best || d < best.d)) best = { hint: pr.hint, d }; }
    this.hint.textContent = best ? best.hint : ''; this.hint.style.opacity = best ? '1' : '0';
    this.trial.style.display = sim.allowed ? 'none' : ''; const on = sim.props.filter((q) => q.on).length; this.trial.textContent = sim.trialDone ? 'YARD TRIAL COMPLETE' : `YARD TRIAL ${on}/${sim.props.length}`;
    void project;
  }
  frameText(sim: Sim) {
    const p = sim.p, m = p.move || MOVES[p.lastMove.replace('(rethread)', '')];
    const t = sim.enemyById(p.comboTarget);
    const lines = [`frame ${sim.frame}  form ${FORM_NAME[p.form]}  state ${p.state}${p.freeze ? '  HIT-STOP ' + p.freeze : ''}`];
    if (m) {
      const ae = m.startup + m.active;
      lines.push(`move ${m.id} "${m.name}"  startup ${m.startup}  active ${m.active}  recovery ${m.recovery}`);
      if (p.move) lines.push(`  at f${p.mf}  ${p.mf < m.startup ? 'STARTUP' : p.mf < ae ? 'ACTIVE' : 'RECOVERY'}${p.mf >= ae && p.mf <= ae + STRING_WINDOW && m.next ? '  [string window open]' : ''}${p.hitConfirmed ? '  [hit: special/rethread cancel open]' : ''}${p.mf >= ae && m.kind !== 'super' ? '  [dodge cancel]' : ''}`);
    }
    lines.push(`last hit-stop ${p.lastHitstop} f   combo ${p.combo}   max ${p.maxCombo}`);
    lines.push(`powers: ${STARTERS[p.form].P.map((id, i) => `P${i + 1} ${MOVES[id].name} ${MOVES[id].startup}/${MOVES[id].active}/${MOVES[id].recovery}${p.pw.cd[i] ? ' cd ' + p.pw.cd[i] : ''}`).join('  ')}`);
    lines.push(`buffer (${BUFFER} f): ${p.buf.filter((b) => p.clock - b.c <= BUFFER).map((b) => ({ 1: 'L', 2: 'H', 4: 'S', 8: 'J', 16: 'D', 32: 'G', 64: 'LOCK', 128: '1', 256: '2', 512: '3', 1024: '4', 2048: 'SUP', 4096: 'P2', 8192: 'P3', 16384: 'P4', 32768: '5', 65536: '6', 131072: '7' } as Record<number, string>)[b.b] + '@' + (p.clock - b.c)).join(' ') || '-'}`);
    if (t) lines.push(`target ${t.kind} ${t.state}  juggle ${t.combo.w}/12${t.combo.dropped ? ' DROPPED' : ''}  bounce g${t.combo.gb ? 1 : 0} w${t.combo.wb ? 1 : 0} otg${t.combo.otg ? 1 : 0}  stagger ${Math.round(t.stagger)}/${t.staggerMax}`);
    lines.push(`parry window ${sim.settings.parryWindow} f (perfect 3 f)  slow-mo ${sim.slowmo > 0 ? (sim.slowScale * 100).toFixed(0) + '%' : 'off'}`);
    return lines.join('\n');
  }
  drawLines(dt: number) {
    const c = this.lines.getContext('2d')!;
    c.clearRect(0, 0, 512, 288);
    if (this.linesT <= 0) { this.lines.style.opacity = '0'; return; }
    this.linesT -= dt; this.lines.style.opacity = '1';
    c.strokeStyle = 'rgba(255,245,225,0.75)';
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, r0 = 120 + Math.random() * 60; c.lineWidth = 1 + Math.random() * 2.5; c.beginPath(); c.moveTo(256 + Math.cos(a) * r0, 144 + Math.sin(a) * r0 * 0.6); c.lineTo(256 + Math.cos(a) * 400, 144 + Math.sin(a) * 240); c.stroke(); }
  }
  buildPanel(sim: Sim, actions: Record<string, () => void>, toggles: Record<string, { get: () => boolean; set: (v: boolean) => void }>) {
    this.panel.innerHTML = `<h3>${t('Training yard')}</h3>`;
    // the language of the words on screen (voices stay English); the panel is built again in the new language
    const lg = el('label', 'tg', t('Language') + ' '); const sel = document.createElement('select');
    for (const o of LANGS) { const op = document.createElement('option'); op.value = o.id; op.textContent = o.label; op.selected = o.id === getLang(); sel.appendChild(op); }
    sel.onchange = () => { setLang(sel.value as Lang); this.buildPanel(sim, actions, toggles); }; sel.onkeydown = (ev) => ev.stopPropagation(); lg.appendChild(sel); this.panel.appendChild(lg);
    const row = el('div', 'row');
    for (const [k, fn] of Object.entries(actions)) { const b = el('button', '', k); b.onclick = (ev) => { ev.stopPropagation(); fn(); }; row.appendChild(b); }
    this.panel.appendChild(row);
    for (const [k, tg] of Object.entries(toggles)) {
      const l = el('label', 'tg'); const i = document.createElement('input'); i.type = 'checkbox'; i.checked = tg.get(); i.onchange = () => tg.set(i.checked); l.append(i, document.createTextNode(' ' + t(k))); this.panel.appendChild(l);
    }
    const pw = el('label', 'tg', 'Parry window '); const r = document.createElement('input'); r.type = 'range'; r.min = '6'; r.max = '14'; r.value = String(sim.settings.parryWindow);
    const v = el('span', '', ` ${sim.settings.parryWindow} f`); r.oninput = () => { sim.settings.parryWindow = +r.value; v.textContent = ` ${r.value} f`; }; pw.append(r, v); this.panel.appendChild(pw);
    const help = el('table', 'help'); for (const [a, k] of KEY_HELP) help.appendChild(el('tr', '', `<td>${a}</td><td>${k}</td>`)); this.panel.appendChild(help);
    this.panel.appendChild(el('p', 'small', 'Gamepad: A jump, X light, Y heavy, B power 1, RT+X / RT+Y / RT+B powers 2 / 3 / 4, RB dodge, LB guard, R3 lock, D-pad threads (up BRAWNSTONE, right 1-2, left RUSH HOUR, down Juno; hold View: up U-TURN, right HANGTIME, left AIRMAIL), LT+RT super.'));
  }
}
