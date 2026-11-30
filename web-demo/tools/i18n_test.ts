// Languages: every string on screen has an entry or falls back to English, no entry is left over from text that is gone, and
// a translation keeps the key labels and numbers of its English ((E), (hold C), 2.5 s, 8 cm). The campaign's own words
// (spoken lines, goals, hints, Pip's notebook, level cards, boss phases) must all have a Hinglish entry; callouts may fall back.
import { readFileSync } from 'node:fs';
import { HINGLISH, HINGLISH_PATTERNS } from '../src/ui/lang/hinglish.ts';
import { t, has } from '../src/ui/i18n.ts';

let fails = 0;
const ok = (c: boolean, msg: string, extra?: unknown) => { if (!c) { fails++; console.log('FAIL', msg, extra ?? ''); } };
const src = (f: string) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const unq = (s: string) => s.slice(1, -1).replace(/\\'/g, "'");
const STR = String.raw`('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")`;

// the campaign's words
const camp = src('src/sim/campaign.ts');
const story: string[] = [];
for (const m of camp.matchAll(new RegExp(String.raw`L\('[^']*', '[a-z]+', ` + STR, 'g'))) story.push(unq(m[1]));
for (const m of camp.matchAll(new RegExp(String.raw`\b(?:hint|text|goal): ` + STR, 'g'))) story.push(unq(m[1]));
for (const m of camp.matchAll(/pip: \[([^\]]*)\]/g)) for (const q of m[1].matchAll(new RegExp(STR, 'g'))) story.push(unq(q[1]));
for (const m of camp.matchAll(new RegExp(String.raw`id: '[^']*', name: ` + STR, 'g'))) story.push(unq(m[1]));
for (const m of camp.matchAll(new RegExp(String.raw`\{ at: [\d.]+, name: ` + STR, 'g'))) story.push(unq(m[1]));
for (const m of camp.matchAll(new RegExp(String.raw`name: ` + STR + String.raw`, hint`, 'g'))) story.push(unq(m[1]));
const storyU = [...new Set(story.filter((s) => s.trim()))];
ok(storyU.length > 80, 'the campaign text was found', storyU.length);

// callouts, banners and panel labels
const ui: string[] = [];
for (const f of ['src/main.ts', 'src/view/powers_view.ts', 'src/view/story_view.ts', 'src/ui/hud.ts']) {
  const s = src(f);
  for (const m of s.matchAll(new RegExp(String.raw`\.say\(` + STR, 'g'))) ui.push(unq(m[1]));
  for (const m of s.matchAll(new RegExp(String.raw`banner\(` + STR + ', ' + STR, 'g'))) ui.push(unq(m[1]), unq(m[2]));
  for (const m of s.matchAll(new RegExp(String.raw`\btr?\(` + STR + String.raw`\)`, 'g'))) ui.push(unq(m[1]));
}
const main = src('src/main.ts');
const tog = main.slice(main.indexOf('const toggles = {'), main.indexOf('hud.buildPanel('));
for (const m of tog.matchAll(new RegExp('^  ' + STR + ':', 'gm'))) ui.push(unq(m[1]));
const uiU = [...new Set(ui.filter((s) => s.trim()))];

// 1. every string resolves in every language: its entry, or English
for (const s of [...storyU, ...uiU]) { ok(t(s, 'en') === s, 'English is the text itself', s); const h = t(s, 'hinglish'); ok(!!h && h.length > 0, 'Hinglish entry or fallback', s); }
// 2. the campaign's words all have a Hinglish entry
const missing = storyU.filter((s) => !has(s, 'hinglish'));
ok(missing.length === 0, `campaign text without a Hinglish entry (${missing.length})`, missing);
// 3. no entry left over: each key is still somewhere in the source
const all = ['src/main.ts', 'src/view/powers_view.ts', 'src/view/story_view.ts', 'src/ui/hud.ts', 'src/sim/campaign.ts', 'src/ui/cheat_menu.ts', 'index.html'].map(src).join('\n');
const esc = (s: string) => [s, s.replace(/'/g, "\\'")];
for (const k of Object.keys(HINGLISH)) ok(esc(k).some((v) => all.includes(v)) || storyU.includes(k), 'a Hinglish entry for text that no longer exists', k);
// 4. key labels and numbers survive the translation
const marks = (s: string) => [...s.matchAll(/\((?:hold )?[A-Z0-9](?:, [A-Z0-9])*\)|\d+(?:\.\d+)? ?(?:s|cm|m)\b|\b\d+\b/g)].map((m) => m[0].replace(/^\(hold /, '('));
for (const [k, v] of Object.entries(HINGLISH)) for (const mk of marks(k)) ok(marks(v).includes(mk), 'a key label or number lost in translation', `${mk} :: ${k} -> ${v}`);
// 5. patterns: the parts they capture come through
ok(t('DOWNPOUR x3', 'hinglish') === 'BAARISH x3', 'pattern with a count', t('DOWNPOUR x3', 'hinglish'));
ok(t('ORB EMPTY: hold R to harvest (needs 2)', 'hinglish').includes('(2 chahiye)'), 'pattern keeps the number');
ok(t('A STRING NOBODY TRANSLATED', 'hinglish') === 'A STRING NOBODY TRANSLATED', 'unknown text falls back to English');
for (const [re, out] of HINGLISH_PATTERNS) ok(out.length > 0 && re.source.length > 0, 'pattern is not empty', re);

const cov = uiU.filter((s) => has(s, 'hinglish')).length;
console.log(`i18n: ${storyU.length} campaign strings (all translated), ${uiU.length} UI strings (${cov} with an entry, the rest in English); ${fails ? fails + ' FAILED' : 'ok'}`);
if (fails) process.exit(1);
