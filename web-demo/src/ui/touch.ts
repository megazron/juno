// Touch controls: a left virtual stick, drag on the right half for the camera, thumb-zone buttons and Spindle petals.
import { B } from '../sim/sim.ts';
import type { Input } from '../input/input.ts';

export function setupTouch(input: Input, superReady: () => boolean, powerNames: () => string[] = () => ['P1', 'P2', 'P3', 'P4']) {
  input.usingTouch = true;
  const root = document.createElement('div'); root.className = 'touch'; document.body.appendChild(root);
  const stick = document.createElement('div'); stick.className = 'stick'; const knob = document.createElement('i'); stick.appendChild(knob); root.appendChild(stick);
  let sid = -1, sx = 0, sy = 0, lid = -1, lx = 0, ly = 0;
  addEventListener('touchstart', (e) => {
    for (const t of Array.from(e.changedTouches)) {
      if ((t.target as HTMLElement).closest('.tb')) continue;
      if (t.clientX < innerWidth * 0.45 && sid < 0) { sid = t.identifier; sx = t.clientX; sy = t.clientY; stick.style.left = sx - 60 + 'px'; stick.style.top = sy - 60 + 'px'; stick.style.opacity = '1'; }
      else if (lid < 0) { lid = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === sid) { let dx = (t.clientX - sx) / 55, dy = (t.clientY - sy) / 55; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } input.touchMove.x = dx; input.touchMove.y = -dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`; }
      if (t.identifier === lid) { input.touchLook.x += (t.clientX - lx) * 0.006; input.touchLook.y += (t.clientY - ly) * 0.004; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  const end = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === sid) { sid = -1; input.touchMove.x = input.touchMove.y = 0; knob.style.transform = ''; stick.style.opacity = '0.35'; } if (t.identifier === lid) lid = -1; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  const btn = (label: string, bit: number, cls: string) => {
    const b = document.createElement('div'); b.className = 'tb ' + cls; b.textContent = label; root.appendChild(b);
    b.addEventListener('touchstart', (e) => { e.preventDefault(); input.touchHeld |= bit; b.classList.add('down'); });
    const up = (e: Event) => { e.preventDefault(); input.touchHeld &= ~bit; b.classList.remove('down'); };
    b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
    return b;
  };
  btn('L', B.L, 'bl'); btn('H', B.H, 'bh'); btn('JUMP', B.J, 'bj'); btn('DODGE', B.D, 'bd'); btn('GUARD', B.G, 'bg');
  // (powers) four power buttons in an arc over the attack buttons, labelled with this form's powers
  const pw = [btn('P1', B.S, 'bs pw0'), btn('P2', B.P2, 'bs pw1'), btn('P3', B.P3, 'bs pw2'), btn('P4', B.P4, 'bs pw3')];
  const st = document.createElement('style');
  st.textContent = '.touch .pw0,.touch .pw1,.touch .pw2,.touch .pw3{width:64px;height:64px;font-size:9px;line-height:1.05;text-align:center;padding:2px;box-sizing:border-box}' +
    '.touch .pw0{right:118px;bottom:150px}.touch .pw1{right:46px;bottom:168px}.touch .pw2{right:190px;bottom:184px}.touch .pw3{right:264px;bottom:150px}';
  document.head.appendChild(st);
  setInterval(() => { const n = powerNames(); pw.forEach((b, i) => { b.textContent = n[i]; }); }, 300);
  btn('1', B.T1, 'p1'); btn('2', B.T2, 'p2'); btn('3', B.T3, 'p3'); btn('J', B.T0, 'p4');
  btn('5', B.T4, 'p5'); btn('6', B.T5, 'p6'); btn('7', B.T6, 'p7'); btn('8', B.T7, 'p8');
  const st2 = document.createElement('style'); st2.textContent = '.touch .p5,.touch .p6,.touch .p7{width:40px;height:40px;font-size:13px}.touch .p5{right:160px;top:70px}.touch .p6{right:110px;top:70px}.touch .p7{right:60px;top:70px}.touch .p8{width:40px;height:40px;font-size:13px;right:10px;top:70px}'; document.head.appendChild(st2);
  const sup = btn('SUPER', B.SUP, 'bsup');
  setInterval(() => { sup.style.display = superReady() ? 'flex' : 'none'; }, 250);
}
