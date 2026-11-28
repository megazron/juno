// His scene in this game: the cold open "Kept", which plays before the title on a first visit and ends on the title.
// The film is public/narrator/intro.mp4 and its subtitle timings are in cues.json, both cut from the GPU recording.
import type { NarratorFilm, Cue } from './megazron';
import CUES from './cues.json';

const C = CUES as Record<string, Cue[]>;
export const INTRO: NarratorFilm = { id: 'intro.v3', src: './narrator/intro.mp4', cues: C.intro ?? [] };
