// Test jumps (the cheat menu): every checkpoint of a level, and the jump that reaches it. A jump never teleports: it starts
// the level fresh and plays it with the autopilot, through the same sim and story code as play, until the checkpoint is
// reached (cutscenes on the way are skipped the way a player skips them). So the state it lands in is one a player can
// reach. Pure and deterministic: the game (main.ts) and the headless test (tools/cheat_test.ts) step it the same way.
import type { Sim, InputFrame } from './sim.ts';
import { NO_INPUT } from './sim.ts';
import type { Runner, Level } from './campaign.ts';
import { LEVELS, TRIALS, BOSSES } from './campaign.ts';

/** the word that opens the menu (typed on the title or in pause; `?cheat=<word>` in a URL). Not in the README. */
export const CHEAT_WORD = 'WEAVER';
export const CHEAT_KEYS = [...CHEAT_WORD].map((c) => 'Key' + c);
/** the pad sequence: LB, RB, LB, RB, View */
export const CHEAT_PAD = ['Pad4', 'Pad5', 'Pad4', 'Pad5', 'Pad8'];

export interface Checkpoint { id: string; label: string; reached: (r: Runner) => boolean }

export const allLevels = (): Level[] => [...LEVELS, ...TRIALS];

/** the checkpoints of a level, in play order: start, each stage after the first, each cutscene (by id), wave, puzzle,
 *  reach, set piece and Kinship Trial, each boss and each of its phases, and the results card */
export function checkpoints(lv: Level): Checkpoint[] {
  const out: Checkpoint[] = [{ id: 'start', label: 'Start', reached: () => true }];
  const n: Record<string, number> = {};
  const count = (k: string) => (n[k] = (n[k] ?? 0) + 1);
  let stage = -1;
  lv.beats.forEach((b, i) => {
    const at = (r: Runner) => r.i >= i;
    switch (b.k) {
      case 'stage': stage++; if (stage > 0) out.push({ id: `stage${stage}`, label: `Stage ${stage + 1}`, reached: at }); break;
      case 'cut': out.push({ id: `cut:${b.id}`, label: `Cutscene ${b.id}`, reached: (r) => r.i > i || (r.i === i && r.cut?.id === b.id) }); break;
      case 'wave': { const k = count('wave'); out.push({ id: `wave${k}`, label: `Fight ${k}`, reached: at }); break; }
      case 'free': { const k = count('free'); out.push({ id: `free${k}`, label: `Free the lacquered ${k}`, reached: at }); break; }
      case 'puzzle': { const k = count('puzzle'); out.push({ id: `puzzle${k}`, label: `Puzzle ${k}: ${b.props.join(' + ')}`, reached: at }); break; }
      case 'reach': { const k = count('reach'); out.push({ id: `reach${k}`, label: `Go to ${k}`, reached: at }); break; }
      case 'set': out.push({ id: `set:${b.id}`, label: `Set piece ${b.id}`, reached: at }); break;
      case 'trial': out.push({ id: `trial:${b.id}`, label: `Kinship Trial: ${b.person}`, reached: at }); break;
      case 'boss': {
        const d = BOSSES[b.id];
        out.push({ id: `boss:${b.id}`, label: `Boss: ${d.name}`, reached: at });
        d.phases.forEach((ph, k) => { if (k > 0) out.push({ id: `boss:${b.id}:${k + 1}`, label: `Boss ${d.name}, phase ${k + 1} (${ph.name})`, reached: (r) => r.i > i || (r.i === i && r.bossPhase >= k) }); });
        break;
      }
    }
  });
  out.push({ id: 'results', label: 'Results', reached: (r) => r.done });
  return out;
}

/** every cutscene and the level it is in (the menu's "cutscene by id" list) */
export function cutIndex(): { cut: string; level: string }[] {
  const o: { cut: string; level: string }[] = [];
  for (const lv of allLevels()) for (const b of lv.beats) if (b.k === 'cut') o.push({ cut: b.id, level: lv.id });
  return o;
}
/** every Kinship Trial: [level, checkpoint id, who] */
export function trialIndex(): { level: string; cp: string; person: string }[] {
  const o: { level: string; cp: string; person: string }[] = [];
  for (const lv of allLevels()) for (const b of lv.beats) if (b.k === 'trial') o.push({ level: lv.id, cp: `trial:${b.id}`, person: b.person });
  return o;
}

/** one frame exactly as the game steps it: the input source is asked every frame, and ignored during a cutscene */
export function ffStep(s: Sim, r: Runner, input: () => InputFrame) {
  const i = input(); s.step(r.cut ? NO_INPUT : i); r.step();
}

/** play from where the runner is until checkpoint `id` is reached; `step` runs one frame (ffStep plus whatever the caller
 *  does with the events). Cutscenes that are not the target are skipped like a player skips them. Returns the frames
 *  stepped, or -1 if the checkpoint was not reached within `max` frames. */
export function jumpTo(r: Runner, id: string, step: () => void, max = 60 * 60 * 12): number {
  const cp = checkpoints(r.lv).find((c) => c.id === id); if (!cp) throw new Error(`no checkpoint ${id} in ${r.lv.id}`);
  const wantCut = id.startsWith('cut:') ? id.slice(4) : null;
  for (let f = 0; f < max; f++) {
    if (cp.reached(r)) return f;
    if (r.done) return -1;
    if (r.cut && r.cut.id !== wantCut) r.skipCut();
    if (cp.reached(r)) return f;
    step();
  }
  return cp.reached(r) ? max : -1;
}

/** which story events still matter after a fast-forward (the stage dressing, who is on stage, the boss bar, the goal);
 *  captions, voices, banners, sounds and effects of the frames skipped over are dropped */
export const FF_KEEP = new Set(['stage', 'goal', 'npc', 'ennis', 'boss', 'bossdown', 'pickup', 'trial', 'chimneyland', 'chimneybreak', 'setpiece', 'shutter']);

/** the cheat session: what the URL asks for (all optional) */
export interface CheatOpts { at?: string; god?: boolean; oneHit?: boolean; loom?: boolean; speed?: number; hud?: boolean; hit?: boolean; free?: boolean; roster?: string[]; knots?: number; muts?: string[] }
export function parseCheat(q: URLSearchParams): CheatOpts | null {
  if ((q.get('cheat') ?? '').toUpperCase() !== CHEAT_WORD) return null;
  const b = (k: string) => q.get(k) === '1';
  const list = (k: string) => (q.get(k) ? q.get(k)!.split(',').filter(Boolean) : undefined);
  const sp = Number(q.get('speed')); const kn = q.get('knots');
  return { at: q.get('at') ?? undefined, god: b('god'), oneHit: b('onehit'), loom: b('loom'), speed: sp > 0 ? Math.max(0.25, Math.min(2, sp)) : 1,
    hud: q.get('hud') !== '0', hit: b('hitboxes'), free: b('freecam'), roster: list('roster'), knots: kn !== null && kn !== '' ? Number(kn) : undefined, muts: list('muts') };
}
export function cheatQuery(level: string | null, o: CheatOpts): string {
  const q = new URLSearchParams();
  if (level) q.set('story', level);
  q.set('cheat', CHEAT_WORD); if (o.at && level) q.set('at', o.at);
  if (o.god) q.set('god', '1'); if (o.oneHit) q.set('onehit', '1'); if (o.loom) q.set('loom', '1');
  if (o.speed && o.speed !== 1) q.set('speed', String(o.speed)); if (o.hud === false) q.set('hud', '0'); if (o.hit) q.set('hitboxes', '1');
  if (o.roster?.length) q.set('roster', o.roster.join(',')); if (o.knots !== undefined) q.set('knots', String(o.knots)); if (o.muts?.length) q.set('muts', o.muts.join(','));
  q.set('autostart', '1');
  return '?' + q.toString();
}
