// The cold open leads into the title. The first time, the title page is only a gate (one key or tap lets the film play
// with sound); the film plays and holds its last frame, which is the title itself; the title page then lies over it
// without its own heading, and the next key starts the game. Once seen, the title is as before.
// ?narrator=0 leaves him out, ?narrator=1 plays him again; automated runs (?autostart=1) never see him.
import { playNarrator, seen, releaseHeld } from './megazron';
import { INTRO } from './films';

/** Returns `consume`: call it on every attempt to start the game; true means the attempt went to the film. */
export function narratorGate(title: HTMLElement, q: URLSearchParams): () => boolean {
  let first = q.get('narrator') === '1' || (q.get('narrator') !== '0' && q.get('autostart') !== '1' && !seen(INTRO.id));
  let hosting = false;
  if (first) title.classList.add('mz-gate');
  (window as unknown as Record<string, unknown>).__mz = { play: () => playNarrator(INTRO), seen: () => seen(INTRO.id) };
  return () => {
    if (hosting) return true;
    if (first) {
      first = false; hosting = true;
      title.classList.remove('mz-gate'); title.style.visibility = 'hidden';
      void playNarrator(INTRO, { hold: true }).then(() => { hosting = false; title.style.visibility = ''; title.classList.add('mz-over'); });
      return true;
    }
    releaseHeld();
    return false;
  };
}
