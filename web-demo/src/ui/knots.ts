// (campaign) the Knots screen: the Spindle tree where a form's powers are bought with Knots (docs/CAMPAIGN.md "Knots
// economy", src/sim/powerbook.ts UNLOCK). Per form: the base powers (owned), three branches of four tiers (Might, Reach,
// Flow; a tier needs the one under it), and the capstone (the second super) once a branch is full. Knots come from level
// results; the balance and what is bought are kept in localStorage (juno.knots, juno.tree). Open with T or Tab.
// Honest marks: a power the game already plays is marked IN GAME; the rest are designed (docs/POWERS.md), not built yet.
import { POWERBOOK, UNLOCK, SLOTS } from '../sim/powerbook.ts';
import type { Slot, Power } from '../sim/powerbook.ts';
import { MOVES } from '../sim/moves.ts';
import { CALM } from './look.ts';

const BRANCHES = ['Might', 'Reach', 'Flow'] as const;
const HUE: Record<string, string> = { Might: '#ff9a4a', Reach: '#4ad8ff', Flow: '#b6ff3a', Capstone: '#e0b25a', base: '#9dbfa9' };
import { BUILT_MUTS } from '../sim/powers.ts';
const built = new Set([...Object.values(MOVES).map((m) => m.name.toLowerCase()), ...BUILT_MUTS.map((n) => n.toLowerCase())]);

export class KnotsScreen {
  /** (test cheats) a test session keeps its Knots under other keys: the real save is never written */
  static prefix = 'juno.';
  root: HTMLElement; open = false; form: string; forms: string[];
  knots = 0; tree: Record<string, string[]> = {};
  onBuy: ((form: string, slot: Slot) => void) | null = null;
  constructor(forms: string[]) {
    this.forms = forms; this.form = forms[0] ?? 'brawn';
    this.load();
    this.root = document.createElement('div');
    this.root.style.cssText = 'position:fixed;inset:0;z-index:70;display:none;background:radial-gradient(ellipse at 50% 30%,rgba(8,20,13,.96),rgba(2,4,3,.98));color:#d8ffe6;font-family:system-ui,sans-serif;overflow:auto';
    document.body.appendChild(this.root);
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyT' || (e.code === 'Tab' && !e.repeat)) { e.preventDefault(); this.toggle(); }
      else if (this.open && (e.code === 'Escape')) this.toggle(false);
      else if (this.open && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) { const i = this.forms.indexOf(this.form) + (e.code === 'ArrowRight' ? 1 : -1); this.form = this.forms[(i + this.forms.length) % this.forms.length]; this.draw(); }
    });
  }
  load() { try { this.knots = Number(localStorage.getItem(KnotsScreen.prefix + 'knots') ?? 0) || 0; this.tree = JSON.parse(localStorage.getItem(KnotsScreen.prefix + 'tree') ?? '{}'); } catch { this.knots = 0; this.tree = {}; } }
  save() { try { localStorage.setItem(KnotsScreen.prefix + 'knots', String(this.knots)); localStorage.setItem(KnotsScreen.prefix + 'tree', JSON.stringify(this.tree)); } catch { /* private mode */ } }
  earn(n: number) { this.knots += n; this.save(); if (this.open) this.draw(); }
  setForms(forms: string[]) { this.forms = forms.filter((f) => POWERBOOK.some((b) => b.id === f)); if (!this.forms.includes(this.form)) this.form = this.forms[0]; if (this.open) this.draw(); }
  toggle(on = !this.open) { this.open = on; this.root.style.display = on ? 'block' : 'none'; if (on) this.draw(); }
  owned(form: string, slot: Slot) { return UNLOCK[slot].branch === 'base' || (this.tree[form] ?? []).includes(slot); }
  /** can be bought now: the tier under it in its branch is owned (the capstone needs one full branch) */
  open1(form: string, slot: Slot) {
    const u = UNLOCK[slot]; if (u.branch === 'base' || this.owned(form, slot)) return false;
    if (u.branch === 'Capstone') return BRANCHES.some((br) => SLOTS.filter((s) => UNLOCK[s].branch === br).every((s) => this.owned(form, s)));
    return SLOTS.filter((s) => UNLOCK[s].branch === u.branch && UNLOCK[s].tier < u.tier).every((s) => this.owned(form, s));
  }
  buy(form: string, slot: Slot) {
    const u = UNLOCK[slot]; if (!this.open1(form, slot) || this.knots < u.knots) return false;
    this.knots -= u.knots; (this.tree[form] ??= []).push(slot); this.save(); this.onBuy?.(form, slot); this.draw(); return true;
  }
  /** (recordings) the autopilot spends: the cheapest open node of the shown form */
  autoBuy() { const open = SLOTS.filter((s) => this.open1(this.form, s)).sort((a, b) => UNLOCK[a].knots - UNLOCK[b].knots); return open.length ? this.buy(this.form, open[0]) : false; }
  node(p: Power, form: string) {
    const u = UNLOCK[p.slot], own = this.owned(form, p.slot), can = this.open1(form, p.slot), afford = can && this.knots >= u.knots;
    const col = HUE[u.branch], inGame = built.has(p.name.toLowerCase());
    const st = own ? `border:1px solid ${col};background:rgba(20,40,28,.85)` : can ? `border:1px dashed ${col};background:rgba(10,16,12,.8)` : 'border:1px solid #1d2b22;background:rgba(6,9,7,.7);opacity:.55';
    return `<div data-slot="${p.slot}" style="${st};padding:.9vh .7vw;margin:.5vh 0;cursor:${afford ? 'pointer' : 'default'};clip-path:polygon(4% 0,100% 0,96% 100%,0 100%);min-height:7.4vh">
      <div style="display:flex;justify-content:space-between;font:800 1.35vh system-ui;letter-spacing:.08em;color:${col}"><span>${p.slot} &middot; ${p.name.toUpperCase()}</span><span>${own ? 'OWNED' : u.knots + ' KNOTS'}</span></div>
      <div style="font:500 1.25vh/1.35 system-ui;color:#c9d8cf;margin-top:.3vh">${p.effect.length > 120 ? p.effect.slice(0, 117) + '...' : p.effect}</div>
      <div style="font:700 1.05vh system-ui;letter-spacing:.14em;margin-top:.3vh;color:${inGame ? '#39ff88' : '#6f7f75'}">${inGame ? 'IN GAME' : 'DESIGNED, NOT BUILT YET'}${afford ? ' &middot; <span style="color:#fff">CLICK TO BUY</span>' : ''}</div></div>`;
  }
  draw() {
    const book = POWERBOOK.find((b) => b.id === this.form); if (!book) return;
    const by = (s: Slot) => book.powers.find((p) => p.slot === s)!;
    const base = SLOTS.filter((s) => UNLOCK[s].branch === 'base');
    const col = (br: string) => SLOTS.filter((s) => UNLOCK[s].branch === br).sort((a, b) => UNLOCK[b].tier - UNLOCK[a].tier).map((s) => this.node(by(s), this.form)).join('');
    const tabs = this.forms.map((f) => { const b = POWERBOOK.find((x) => x.id === f)!; return `<span data-form="${f}" style="cursor:pointer;padding:.6vh 1vw;margin-right:.4vw;font:800 1.5vh system-ui;letter-spacing:.14em;${f === this.form ? 'color:#05140c;background:#39ff88' : 'color:#9dffc8;border:1px solid #1f4a30'}">${b.name}</span>`; }).join('');
    this.root.innerHTML = `<div style="max-width:1500px;margin:0 auto;padding:3vh 3vw">
      <div style="display:flex;justify-content:space-between;align-items:flex-end">
        <div><div style="font:700 1.4vh system-ui;letter-spacing:.4em;color:#39ff88">THE SPINDLE</div><div style="font:900 4.6vh system-ui;letter-spacing:.06em">KNOTS</div></div>
        <div style="text-align:right"><div style="font:900 4.2vh system-ui;color:#b6ff3a">${this.knots}</div><div style="font:700 1.2vh system-ui;letter-spacing:.2em;color:#9dbfa9">KNOTS TO SPEND &middot; T or ESC to close &middot; &larr; &rarr; forms</div></div>
      </div>
      <div style="margin:2vh 0 1.4vh">${tabs}</div>
      <div style="font:500 1.5vh system-ui;color:#c9d8cf;margin-bottom:1.6vh"><b style="color:#d8ffe6">${book.name}</b> &middot; ${book.fantasy}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1.4vw">
        ${BRANCHES.map((br) => `<div><div style="font:900 1.8vh system-ui;letter-spacing:.3em;color:${HUE[br]};margin-bottom:.6vh">${br.toUpperCase()}</div>${col(br)}</div>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.4vw;margin-top:1.4vh">
        <div><div style="font:900 1.6vh system-ui;letter-spacing:.3em;color:${HUE.Capstone};margin-bottom:.6vh">CAPSTONE</div>${this.node(by('S2'), this.form)}</div>
        <div><div style="font:900 1.6vh system-ui;letter-spacing:.3em;color:${HUE.base};margin-bottom:.6vh">THE THREAD (OWNED)</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:.6vw">${base.map((s) => `<div style="font:700 1.2vh system-ui;letter-spacing:.06em;color:#9dbfa9;padding:.4vh .4vw;border-left:2px solid #2a5a3a">${s} ${by(s).name.toUpperCase()}</div>`).join('')}</div></div>
      </div></div>`;
    if (CALM) {
      // (quality reset, LOOK.md: green is only the thread light) the tree in the calm look: dark glass, warm greys, no
      // neon greens or slanted arcade plates. Same layout and data.
      const map: [RegExp, string][] = [[/#39ff88|#b6ff3a|#7dff4a/gi, '#d9d2c4'], [/#d8ffe6|#c9d8cf/gi, '#c8c5be'], [/#9dbfa9|#6f7f75/gi, '#8f979c'], [/#ff9a4a/gi, '#c79a6a'], [/#4ad8ff/gi, '#8fa9b8'], [/#e0b25a/gi, '#bfa57a'],
        [/rgba\(20,40,28,\.85\)/g, 'rgba(40,44,48,.85)'], [/rgba\(10,16,12,\.8\)/g, 'rgba(22,25,28,.8)'], [/rgba\(6,9,7,\.7\)/g, 'rgba(14,16,18,.7)'], [/#1d2b22/g, '#2a2e32'], [/clip-path:polygon\([^;"]*\)/g, ''], [/font:900/g, 'font:500'], [/font:800/g, 'font:600']];
      let h = this.root.innerHTML; for (const [a, b] of map) h = h.replace(a, b); this.root.innerHTML = h;
      this.root.style.background = 'rgba(8,10,12,.94)'; this.root.style.color = '#e4e1da';
    }
    this.root.querySelectorAll('[data-slot]').forEach((el) => el.addEventListener('click', () => this.buy(this.form, (el as HTMLElement).dataset.slot as Slot)));
    this.root.querySelectorAll('[data-form]').forEach((el) => el.addEventListener('click', () => { this.form = (el as HTMLElement).dataset.form!; this.draw(); }));
  }
}
