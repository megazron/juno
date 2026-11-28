// Languages for the words on screen: the UI, callouts, hints, goals, Pip's notebook and the captions of spoken lines.
// Voices stay English. A string is looked up by its English text (so every call site keeps working as written); a string
// with no entry falls back to English. Dynamic strings (counts, names) go through PATTERNS.
// Pick a language in the pause panel, or with ?lang=hinglish / ?lang=en. The choice is kept in localStorage juno.lang.
import { HINGLISH, HINGLISH_PATTERNS } from './lang/hinglish.ts';

export type Lang = 'en' | 'hinglish';
export const LANGS: { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'hinglish', label: 'Hinglish' }];

const TABLES: Record<Lang, { words: Record<string, string>; patterns: [RegExp, string][] }> = {
  en: { words: {}, patterns: [] },
  hinglish: { words: HINGLISH, patterns: HINGLISH_PATTERNS },
};

function initial(): Lang {
  try {
    const q = new URLSearchParams(globalThis.location?.search ?? '').get('lang');
    if (q === 'en' || q === 'hinglish') return q;
    const s = globalThis.localStorage?.getItem('juno.lang');
    if (s === 'en' || s === 'hinglish') return s;
  } catch { /* no window (node tests) */ }
  return 'en';
}
let lang: Lang = initial();
const listeners: (() => void)[] = [];

export function getLang(): Lang { return lang; }
export function setLang(l: Lang) {
  lang = l; try { globalThis.localStorage?.setItem('juno.lang', l); } catch { /* private mode */ }
  for (const f of listeners) f();
}
export function onLang(f: () => void) { listeners.push(f); }

/** the text in the chosen language; English when there is no entry (the fallback) */
export function t(en: string, l: Lang = lang): string {
  if (l === 'en' || !en) return en;
  const tb = TABLES[l];
  const w = tb.words[en]; if (w) return w;
  for (const [re, out] of tb.patterns) { const m = en.match(re); if (m) return out.replace(/\$(\d)/g, (_, i) => m[+i] ?? ''); }
  return en;
}
/** true when the string has its own entry (a word or a pattern) in that language: for the coverage test */
export function has(en: string, l: Lang): boolean {
  if (l === 'en') return true;
  const tb = TABLES[l]; return en in tb.words || tb.patterns.some(([re]) => re.test(en));
}
