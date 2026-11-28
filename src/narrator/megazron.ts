// MegaZroN, the host who opens every MegaZroN game. His scenes are films rendered on the real GPU from the same scene,
// model and voice as his room in Beyond Sagittarius (that game's engine draws him; this game plays the result), so he is
// the same character in every game. Here: a full-screen player with subtitles, a Skip, a fade in and out, the record of
// which scenes this player has already seen, and a hold on the last frame for the film that becomes the title.

export interface Cue { t0: number; t1: number; text: string }
export interface NarratorFilm { id: string; src: string; cues: Cue[] }

const SEEN = 'megazron.seen';
export function seen(id: string): boolean { try { return (JSON.parse(localStorage.getItem(SEEN) || '[]') as string[]).includes(id); } catch { return false; } }
function markSeen(id: string) { try { const s = new Set(JSON.parse(localStorage.getItem(SEEN) || '[]') as string[]); s.add(id); localStorage.setItem(SEEN, JSON.stringify([...s])); } catch { /* private mode */ } }

const CSS = `
.mz-film { position: fixed; inset: 0; z-index: 90; background: #000; opacity: 0; transition: opacity 0.6s; }
.mz-film.on { opacity: 1; }
.mz-film video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #000; }
.mz-film .mz-sub { position: absolute; left: 50%; bottom: 7%; transform: translateX(-50%); max-width: min(86vw, 900px); text-align: center;
  font: 500 clamp(15px, 2.3vw, 24px)/1.35 system-ui, sans-serif; color: #f4f1ea; text-shadow: 0 2px 6px #000, 0 0 2px #000; opacity: 0; transition: opacity 0.25s; }
.mz-film .mz-sub b { color: #e8c27a; font-weight: 600; margin-right: 0.5em; }
.mz-film .mz-sub.on { opacity: 1; }
.mz-film .mz-skip { position: absolute; right: 18px; bottom: 18px; padding: 8px 14px; background: rgba(0,0,0,0.45); color: #ddd; border: 1px solid rgba(255,255,255,0.35);
  font: 13px system-ui, sans-serif; letter-spacing: 0.08em; cursor: pointer; }
.mz-film .mz-tap { position: absolute; inset: 0; display: none; place-items: center; color: #ddd; font: 16px system-ui, sans-serif; }
`;

/** A film that ended on its last frame and is held under the title (see `hold`); releaseHeld() fades it out. */
let held: HTMLElement | null = null;
export function releaseHeld() { const r = held; held = null; if (!r) return; r.classList.remove('on'); setTimeout(() => r.remove(), 600); }

/**
 * Plays one of his scenes over the game and resolves when it ends or is skipped. Skip: the button, Enter, Escape or
 * Space (after the first half second, so the key that started the game does not skip him too).
 * `hold`: the film ends on its last frame and stays on screen (the cold open's last frame is the title; the title page
 * then lies over it, so the film leads into the start screen). A skip jumps to that frame.
 */
export function playNarrator(film: NarratorFilm, o: { skip?: string; name?: string; tapToPlay?: string; hold?: boolean } = {}): Promise<void> {
  if (!document.getElementById('mz-css')) { const st = document.createElement('style'); st.id = 'mz-css'; st.textContent = CSS; document.head.append(st); }
  return new Promise((resolve) => {
    const root = document.createElement('div'); root.className = 'mz-film';
    const v = document.createElement('video'); v.src = film.src; v.playsInline = true; v.preload = 'auto';
    const sub = document.createElement('div'); sub.className = 'mz-sub';
    const skip = document.createElement('button'); skip.className = 'mz-skip'; skip.textContent = o.skip ?? 'Skip';
    const tap = document.createElement('div'); tap.className = 'mz-tap'; tap.textContent = o.tapToPlay ?? 'Tap to play';
    root.append(v, sub, skip, tap); document.body.append(root);
    const t0 = performance.now();
    let done = false, shown = -1;
    const end = () => {
      if (done) return; done = true; markSeen(film.id);
      removeEventListener('keydown', key, true);
      sub.classList.remove('on'); skip.remove(); tap.remove();
      // he is done talking: the score comes back up (src/audio/score/conductor.ts listens for juno:narrator)
      dispatchEvent(new CustomEvent('juno:narrator', { detail: { on: false } }));
      if (o.hold && isFinite(v.duration)) {
        held = root; root.classList.add('held');
        const last = Math.max(0, v.duration - 0.05);
        if (v.currentTime < last - 0.1) v.currentTime = last;
        v.pause(); resolve(); return;
      }
      root.classList.remove('on');
      v.pause();
      setTimeout(() => { root.remove(); resolve(); }, 600);
    };
    const key = (e: KeyboardEvent) => {
      if (!['Enter', 'Escape', 'Space'].includes(e.code)) return;
      e.preventDefault(); e.stopPropagation();
      if (performance.now() - t0 > 500) end();
    };
    addEventListener('keydown', key, true);
    skip.addEventListener('click', (e) => { e.stopPropagation(); end(); });
    v.addEventListener('ended', end);
    if (o.hold) v.addEventListener('timeupdate', () => { if (isFinite(v.duration) && v.currentTime > v.duration - 0.08) end(); });
    v.addEventListener('error', end); // a missing or undecodable film never blocks the game
    v.addEventListener('timeupdate', () => {
      const i = film.cues.findIndex((c) => v.currentTime >= c.t0 && v.currentTime < c.t1);
      if (i === shown) return;
      shown = i;
      if (i < 0) { sub.classList.remove('on'); return; }
      sub.innerHTML = ''; const b = document.createElement('b'); b.textContent = o.name ?? 'MegaZroN'; sub.append(b, film.cues[i].text); sub.classList.add('on');
    });
    requestAnimationFrame(() => root.classList.add('on'));
    dispatchEvent(new CustomEvent('juno:narrator', { detail: { on: true } }));
    v.play().catch(() => {
      // autoplay refused (no gesture yet): one tap starts it
      tap.style.display = 'grid';
      root.addEventListener('pointerdown', () => { tap.style.display = 'none'; void v.play().catch(end); }, { once: true });
    });
  });
}
