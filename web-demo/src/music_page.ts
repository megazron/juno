// The score's jukebox (music.html) and the offline renderer the measuring tools drive (tools/music/render.mjs).
import { Score, OUT_GAIN } from './audio/score/conductor.ts';
import { Bank, Mixer, Player, StemPlayer } from './audio/score/engine.ts';
import { PIECES, SPECS, STING_NAMES, sting } from './audio/score/pieces.ts';

let score: Score | null = null;
const ensure = () => { if (!score) { const ctx = new AudioContext(); score = new Score(ctx, ctx.destination); } score.ctx.resume(); return score; };
const list = document.getElementById('list')!, groups: [string, (id: string) => boolean][] = [
  ['Title', (id) => id === 'title'], ['Levels', (id) => /^l\d/.test(id)], ['Bosses', (id) => id.startsWith('boss')], ['Cutscene cues', (id) => id.startsWith('cue')], ['End credits', (id) => id === 'credits']];
for (const [name, f] of groups) {
  const h = document.createElement('h2'); h.textContent = name; list.appendChild(h);
  const g = document.createElement('div'); g.className = 'grid'; list.appendChild(g);
  for (const id of Object.keys(PIECES).filter(f)) {
    const b = document.createElement('button'); b.textContent = PIECES[id].title; b.dataset.id = id;
    b.onclick = () => { const s = ensure(); s.inCut = false; s.home = id; s.play(id, +(document.getElementById('int') as HTMLInputElement).value); document.querySelectorAll('#list button').forEach(x => x.classList.toggle('on', x === b)); document.getElementById('now')!.textContent = PIECES[id].title; };
    g.appendChild(b);
  }
}
const si = document.getElementById('stings')!;
for (const n of STING_NAMES) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => ensure().sting(n); si.appendChild(b); }
const iv = document.getElementById('int') as HTMLInputElement;
iv.oninput = () => { document.getElementById('iv')!.textContent = iv.value; score?.intensity(+iv.value, true); };
document.getElementById('stop')!.onclick = () => { if (score && score.cur) { score.cur.fadeOut(score.ctx.currentTime, 1); score.cur = null; score.curId = ''; } };

// ------------------------------------------------------------------ offline render, for loudness, spectrum and loop checks
interface Plan { id: string; secs: number; at?: [number, number][]; stings?: [number, string][]; from?: number; sr?: number; solo?: number; lite?: boolean }
async function render(plan: Plan) {
  const sr = plan.sr ?? 44100, oc = new OfflineAudioContext(2, Math.ceil(sr * plan.secs), sr);
  const mx = new Mixer(oc, oc.destination); mx.out.gain.value = OUT_GAIN;
  const bank = new Bank('audio/score/'); await bank.load(oc); Player.lite = !!plan.lite;
  if (plan.id) {
    const pl = new Player(mx, bank, PIECES[plan.id], 0.05, mx.sum); pl.gated = false; pl.bar = plan.from ?? 0;
    const at = plan.at ?? [[0, 0]];
    if (plan.solo != null) { pl.gatedAuto = true; pl.solo = plan.solo; pl.stems.forEach((g, i) => { g.gain.value = i === plan.solo ? 1 : 0; }); }   // one stem alone, for the phone stems
    else if (!PIECES[plan.id].auto) for (const [t, x] of at) pl.setIntensity(x, t, 0.6, 2.2);
    pl.pump(plan.secs, plan.secs);
  }
  for (const [t, n] of plan.stings ?? []) { const p = new Player(mx, bank, sting(n), t, mx.sum); p.gated = false; p.stems.forEach(g => { g.gain.value = 1; }); p.pump(plan.secs, plan.secs); }
  const buf = await oc.startRendering();
  const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, out = new Int16Array(n * 2);
  let peak = 0;
  for (let i = 0; i < n; i++) { const a = L[i], b = R[i]; peak = Math.max(peak, Math.abs(a), Math.abs(b)); out[2 * i] = Math.max(-32767, Math.min(32767, a * 32767)); out[2 * i + 1] = Math.max(-32767, Math.min(32767, b * 32767)); }
  const u8 = new Uint8Array(out.buffer); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return { pcm: btoa(s), sr, peak };
}
/** the audio thread's load while a piece plays live for `secs` at intensity x (Chrome's AudioRenderCapacity): the phone-cost measure */
async function measure(id: string, x: number, secs: number, lite: boolean, stems = false) {
  const ctx = new AudioContext(), mx = new Mixer(ctx, ctx.destination), bank = new Bank('audio/score/'); await bank.load(ctx); await ctx.resume(); Player.lite = lite;
  const rc = (ctx as any).renderCapacity, st = { n: 0, avg: 0, peak: 0, under: 0 }; if (!rc) return { err: 'no renderCapacity' };
  rc.addEventListener('update', (e: any) => { st.n++; st.avg += e.averageLoad; st.peak = Math.max(st.peak, e.peakLoad); st.under = Math.max(st.under, e.underrunRatio); }); rc.start({ updateInterval: 1 });
  const t0 = ctx.currentTime, pl = stems ? new StemPlayer(mx, PIECES[id], await bank.loadStems(id), t0 + 0.1, mx.direct) : new Player(mx, bank, PIECES[id], t0 + 0.1, mx.sum);
  pl.gated = false; pl.setIntensity(x, t0);
  const tm = setInterval(() => pl.pump(ctx.currentTime + 1, ctx.currentTime + 0.3), 60);
  await new Promise(r => setTimeout(r, secs * 1000)); clearInterval(tm); const adv = ctx.currentTime - t0; await ctx.close();
  return { id, x, lite, stems, secs, clock: +adv.toFixed(2), n: st.n, avg: +(st.avg / Math.max(1, st.n)).toFixed(4), peak: +st.peak.toFixed(4), under: +st.under.toFixed(4) };
}
/** seconds of one loop of a piece (bars x bar length) */
function loopSecs(id: string) { const p = PIECES[id]; let t = 0; for (let i = 0; i < p.loop; i++) t += p.bar(i).dur; return t; }
declare global { interface Window { __score: any } }
window.__score = { render, measure, loopSecs, ids: Object.keys(PIECES), specs: SPECS.map(s => s.id), ready: true };
