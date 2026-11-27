// (campaign, region 1) the storm night over the ferry for 1-1 Low Tide: a black overcast sky, driving rain in two
// layers (near streaks round the camera and far sheets), splashes on the deck, a big swell on the water with white
// caps, lightning (a sheet flash in the cloud, sometimes a forked bolt on the horizon, a cold key light spike, thunder
// after a delay that grows with the distance), and the ferry lit like a working ship at night (deck lamps, cabin
// windows, mast and side lights, a searchlight from the bridge). Everything here is drawn and lit by the level; the
// thunder is the game's own synthesized sound (World.onThunder, wired in main.ts).
import * as THREE from 'three';
import type { Ctx } from './common.ts';
import { glow, cylGeo } from './common.ts';

export interface Storm { flash: number; onThunder: ((dist: number, k: number) => void) | null; strike(): void }

export function storm(ctx: Ctx, o: { sun: THREE.DirectionalLight; rim: THREE.DirectionalLight; hemi: THREE.HemisphereLight; deckY?: number;
  /** (1-2, 1-3) the Kilnworks yard instead of the ship: 'yard' = the storm at its height over Kiln Row (sodium work lamps),
   *  'break' = the storm breaking over the chimneys before dawn (thinner rain, a red band under the cloud, Halcyon's cold floodlights) */
  site?: 'ship' | 'yard' | 'break' }): Storm {
  const site = o.site ?? 'ship', ship = site === 'ship', brk = site === 'break';
  const sc = ctx.scene, rich = ctx.rich;
  // ---- the night: a near-black blue overcast, fog that eats the harbour at 140 m
  const fogCol = new THREE.Color().setRGB(0.012, 0.016, 0.024, THREE.LinearSRGBColorSpace);
  sc.background = fogCol.clone(); sc.fog = new THREE.Fog(fogCol.clone(), 18, brk ? 230 : ship ? 150 : 130);
  sc.environmentIntensity = 0.12;
  const cloud = cloudDome(brk ? [0.1, 0.105, 0.14] : ship ? [0.05, 0.035, 0.02] : [0.09, 0.05, 0.02]); ctx.add(cloud.mesh);
  // the moon behind the cloud: a cold, low key light; the hemisphere is the city's sodium glow under the cloud
  o.sun.color.set('#8fa6c8'); o.sun.intensity = 0.55;
  o.rim.color.set('#6f8fbf'); o.rim.intensity = 0.7;
  o.hemi.color.set('#24324a'); o.hemi.groundColor.set('#1a1512'); o.hemi.intensity = 0.55;
  // (review of the 1-3 clip) the red band under the cloud turned the whole level pink, a sunset more than a storm breaking.
  // Now the hour before dawn: a cold steel-grey band low under the cloud, a bluer key, no red in the bounce
  if (brk) { o.sun.color.set('#8fa2c4'); o.sun.intensity = 0.75; o.hemi.color.set('#2a3348'); o.hemi.groundColor.set('#17181b'); o.hemi.intensity = 0.62; }
  const base = { sun: o.sun.intensity, rim: o.rim.intensity, hemi: o.hemi.intensity };

  // ---- the ship's lights: deck lamps on the bulwarks (pools of warm light), a searchlight, side and mast lights
  const lampM = glow(brk ? '#dfe8ff' : '#ffcf8a', ship ? 4 : 2.2), redM = glow('#ff3a2a', 5), greenM = glow('#3aff6a', 5), whiteM = glow('#f4f0e6', 6);
  const bulb = new THREE.SphereGeometry(0.11, 10, 8), cage = new THREE.MeshStandardMaterial({ color: '#202427', roughness: 0.5, metalness: 0.6 });
  const lamps: THREE.PointLight[] = [];
  const LAMP = 17; // (review of the 1-2 clip: the yard's work lamps burned white patches into the brick at 26)
  const posts: [number, number, number][] = [];
  if (ship) { for (const s of [-1, 1]) for (const z of [-14, -4, 6, 16]) posts.push([s * 18.2, 2.3, z]); for (const x of [-9, 9]) posts.push([x, 2.1, 18.5]); }
  // the yard: work lamps on tall poles round the walls (their poles are drawn here; the ship's hang on its bulwarks)
  else {
    for (const [x, z] of [[-18.6, -9], [-18.6, 9], [18.6, -9], [18.6, 9], [-9, 18.6], [9, 18.6], [-9, -18.6], [9, -18.6]]) posts.push([x, 5.2, z]);
    const poleG = cylGeo(0.07, 0.1, 5.2, 8);
    for (const [x, , z] of posts) { const pm = new THREE.Mesh(poleG, cage); pm.position.set(x, 2.6, z); ctx.add(pm); }
  }
  for (const [x, y, z] of posts) {
    const m = new THREE.Mesh(bulb, lampM); m.position.set(x, y, z); ctx.add(m);
    const c = new THREE.Mesh(cylGeo(0.14, 0.18, 0.28, 10), cage); c.position.set(x, y + 0.18, z); ctx.add(c);
    if (rich || lamps.length < 4) { const L = new THREE.PointLight(brk ? '#cfdcff' : '#ffc27a', ship ? 9 : LAMP, ship ? 13 : 22, 1.6); L.position.set(x * 0.97, y - 0.1, z); ctx.add(L); lamps.push(L); }
  }
  // navigation lights: red to port, green to starboard on the bridge wings, a white masthead light
  if (ship) for (const [m, x] of [[redM, -12.8], [greenM, 12.8]] as const) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), m); s.position.set(x, 9.9, -36.2); ctx.add(s); const L = new THREE.PointLight(m === redM ? '#ff3a2a' : '#3aff6a', 6, 10, 1.8); L.position.set(x, 9.6, -35.6); ctx.add(L); }
  if (ship) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), whiteM); s.position.set(0, 18.3, -38); ctx.add(s); }
  // the searchlight on the bridge: a slow sweep across the deck through the rain (a visible cone and a spot light)
  // (review of the 1-1 clip: the beam burned a hard white patch into the water and the deck at 260)
  const search = new THREE.SpotLight('#e8eef8', 110, 70, 0.16, 0.6, 1.4); search.position.set(ship ? 4 : -26, ship ? 11.2 : 19, ship ? -35.4 : -30); const sAim = ship ? [0, -35] : [0, 0]; ctx.add(search); ctx.add(search.target);
  search.castShadow = false;
  const beamG = new THREE.ConeGeometry(2.6, 40, 24, 1, true); beamG.translate(0, -20, 0); beamG.rotateX(-Math.PI / 2);
  const beamM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { k: { value: 0.025 } },
    vertexShader: 'varying float vZ; varying vec3 vN; varying vec3 vV; void main(){ vZ = -position.z / 40.0; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float k; varying float vZ; varying vec3 vN; varying vec3 vV; void main(){ float e = pow(abs(dot(vN, vV)), 1.6); gl_FragColor = vec4(vec3(0.85,0.9,1.0) * k * e * (1.0 - vZ) * smoothstep(0.0, 0.04, vZ), 1.0); }',
  });
  const beam = new THREE.Mesh(beamG, beamM); beam.position.copy(search.position); ctx.add(beam);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.5, 14), cage); head.position.copy(search.position); ctx.add(head);
  const headGlow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), whiteM); ctx.add(headGlow);

  // ---- rain: near streaks that follow the camera (fast, wind-slanted, lit by the lamps through fog), far sheets
  const N = Math.round((rich ? 5200 : 1400) * (brk ? 0.45 : ship ? 1 : 1.15)), R = 26, H = 22;
  const rp = new Float32Array(N * 6), rb = new Float32Array(N * 3), rs = new Float32Array(N);
  for (let i = 0; i < N; i++) { rb[i * 3] = Math.random() * 2 * R - R; rb[i * 3 + 1] = Math.random() * H; rb[i * 3 + 2] = Math.random() * 2 * R - R; rs[i] = 0.75 + Math.random() * 0.5; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rm = new THREE.LineBasicMaterial({ color: '#9fb0c6', transparent: true, opacity: 0.5, depthWrite: false, fog: true });
  const rl = new THREE.LineSegments(rg, rm); rl.frustumCulled = false; ctx.add(rl);
  const wind = [5.5, 2.2], fall = 22;
  // splashes: small rings that pop on the deck where drops land
  const SN = rich ? 160 : 40;
  const spG = new THREE.RingGeometry(0.047, 0.06, 22); spG.rotateX(-Math.PI / 2); // (a thin ripple: the fat ten-sided ring read as white washers lying all over the ground)
  const spM = new THREE.MeshBasicMaterial({ color: '#aab8c8', transparent: true, opacity: 0.3, depthWrite: false });
  const sp = new THREE.InstancedMesh(spG, spM, SN); sp.frustumCulled = false; ctx.add(sp);
  const spT = new Float32Array(SN).map(() => Math.random()), spX = new Float32Array(SN), spZ = new Float32Array(SN);
  const mt = new THREE.Matrix4(), qd = new THREE.Quaternion(), vs = new THREE.Vector3(), vp = new THREE.Vector3();
  // far rain: big translucent sheets moving across the harbour (cheap: a few scrolling planes)
  const sheetTex = rainSheetTex();
  const sheets: THREE.Mesh[] = [];
  for (let i = 0; i < (rich ? 7 : 3); i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), new THREE.MeshBasicMaterial({ map: sheetTex.clone(), transparent: true, opacity: 0.16, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    const a = (i / 7) * Math.PI * 2; m.position.set(Math.cos(a) * 60, 16, Math.sin(a) * 60 - 10); m.lookAt(0, 16, -10);
    (m.material as THREE.MeshBasicMaterial).map!.repeat.set(3, 1); (m.material as THREE.MeshBasicMaterial).map!.wrapS = (m.material as THREE.MeshBasicMaterial).map!.wrapT = THREE.RepeatWrapping;
    ctx.add(m); sheets.push(m);
  }

  // ---- lightning: a flash inside the cloud (the dome lights up round a point), a forked bolt now and then
  const boltM = new THREE.LineBasicMaterial({ color: '#eef3ff', transparent: true, opacity: 0, fog: false, toneMapped: false });
  const boltG = new THREE.BufferGeometry(); boltG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(240 * 3), 3));
  const bolt = new THREE.LineSegments(boltG, boltM); bolt.frustumCulled = false; ctx.add(bolt);
  const S: Storm = { flash: 0, onThunder: null, strike };
  let next = 4 + Math.random() * 5, fl = 0, flT = 0, boltT = 0;
  const flashDir = new THREE.Vector3();
  function strike() {
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 120;
    flashDir.set(Math.cos(a), 0.45 + Math.random() * 0.3, Math.sin(a)).normalize();
    fl = 0.7 + Math.random() * 0.6; flT = 0;
    if (Math.random() < 0.6) { makeBolt(Math.cos(a) * d, Math.sin(a) * d - 20); boltT = 0.32; }
    S.onThunder?.(d, fl);
  }
  function makeBolt(x: number, z: number) {
    const pos = boltG.attributes.position as THREE.BufferAttribute; let n = 0;
    const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => { if (n >= 238) return; pos.setXYZ(n++, ax, ay, az); pos.setXYZ(n++, bx, by, bz); };
    const walk = (x0: number, y0: number, z0: number, len: number, depth: number) => {
      let cx = x0, cy = y0, cz = z0;
      while (cy > len) {
        const nx = cx + (Math.random() - 0.5) * 9, ny = cy - 3 - Math.random() * 5, nz = cz + (Math.random() - 0.5) * 9;
        seg(cx, cy, cz, nx, ny, nz); cx = nx; cy = ny; cz = nz;
        if (depth < 2 && Math.random() < 0.18) walk(cx, cy, cz, cy - 14 - Math.random() * 10, depth + 1);
      }
    };
    walk(x, 95, z, -4, 0);
    for (let i = n; i < 240; i++) pos.setXYZ(i, 0, -999, 0);
    pos.needsUpdate = true;
  }

  // ---- the swell: water rolls and the deck lamps sway a little on their brackets
  const t0 = performance.now();
  ctx.updaters.push((dt, t, f) => {
    // rain
    for (let i = 0; i < N; i++) {
      let y = rb[i * 3 + 1] - dt * fall * rs[i]; if (y < 0) y += H; rb[i * 3 + 1] = y;
      rb[i * 3] += dt * wind[0]; rb[i * 3 + 2] += dt * wind[1];
      const x = f.x + (((rb[i * 3] + R) % (2 * R)) + 2 * R) % (2 * R) - R, z = f.z + (((rb[i * 3 + 2] + R) % (2 * R)) + 2 * R) % (2 * R) - R;
      rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z;
      rp[i * 6 + 3] = x - wind[0] * 0.035; rp[i * 6 + 4] = y + 0.7 * rs[i]; rp[i * 6 + 5] = z - wind[1] * 0.035;
    }
    rg.attributes.position.needsUpdate = true;
    for (let i = 0; i < SN; i++) {
      spT[i] += dt * 3.2;
      if (spT[i] >= 1) { spT[i] = 0; spX[i] = f.x + (Math.random() * 2 - 1) * 12; spZ[i] = f.z + (Math.random() * 2 - 1) * 12; }
      const k = spT[i], s = 0.4 + k * 2.2;
      vp.set(spX[i], (o.deckY ?? 0) + 0.02, spZ[i]); vs.set(s, 1, s); mt.compose(vp, qd, vs); sp.setMatrixAt(i, mt);
    }
    sp.instanceMatrix.needsUpdate = true; spM.opacity = 0.3;
    for (const [i, m] of sheets.entries()) { const mm = m.material as THREE.MeshBasicMaterial; mm.map!.offset.y = (t * (0.9 + i * 0.07)) % 1; mm.map!.offset.x = (t * 0.05 * (i % 2 ? 1 : -1)) % 1; }
    // the searchlight sweeps slowly over the deck, out to sea and back
    const sw = Math.sin(t * 0.23) * 0.9 + Math.sin(t * 0.07) * 0.3;
    search.target.position.set(sAim[0] + Math.sin(sw) * (ship ? 26 : 16), 0, sAim[1] + Math.cos(sw) * (ship ? 30 : 12)); search.target.updateMatrixWorld();
    beam.lookAt(search.target.position); head.lookAt(search.target.position);
    headGlow.position.copy(search.position).addScaledVector(vp.copy(search.target.position).sub(search.position).normalize(), 0.27); headGlow.lookAt(search.target.position);
    // lightning
    next -= dt; if (next <= 0) { strike(); next = (brk ? 4 : 6) + Math.random() * (brk ? 6 : 9); if (Math.random() < 0.25) next = 0.35; }
    flT += dt;
    // a real strike flickers: two or three pulses in the first 0.4 s, then dies
    const pulse = flT < 0.45 ? (Math.sin(flT * 55) * 0.5 + 0.5) * Math.exp(-flT * 5) + Math.exp(-flT * 9) * 0.6 : 0;
    S.flash = fl * pulse;
    o.sun.intensity = base.sun + S.flash * 3.5; o.rim.intensity = base.rim + S.flash * 3; o.hemi.intensity = base.hemi + S.flash * 2.2;
    o.sun.color.setRGB(0.56 + S.flash * 0.4, 0.65 + S.flash * 0.3, 0.78 + S.flash * 0.2);
    cloud.u.flash.value = S.flash; cloud.u.dir.value.copy(flashDir); cloud.u.t.value = t;
    (sc.fog as THREE.Fog).color.copy(fogCol).lerp(new THREE.Color('#41506a'), Math.min(1, S.flash * 0.5)); (sc.background as THREE.Color).copy((sc.fog as THREE.Fog).color);
    boltT -= dt; boltM.opacity = boltT > 0 ? Math.min(1, boltT * 6) * (0.6 + 0.4 * Math.sin(boltT * 90)) : 0;
    rm.opacity = 0.42 + S.flash * 0.5;
    // the deck lamps flicker in the wet now and then
    for (const [i, L] of lamps.entries()) L.intensity = (ship ? 9 : LAMP) * (0.92 + 0.08 * Math.sin(t * 13 + i * 2.1)) * (Math.sin(t * 0.9 + i) > 0.985 ? 0.4 : 1);
    void t0;
  });
  return S;
}

/** the overcast: a dark, slowly moving cloud deck on a dome; a lightning flash lights it from inside round a direction */
function cloudDome(glowCol: number[]) {
  const u = { glowCol: { value: new THREE.Vector3(...glowCol) }, t: { value: 0 }, flash: { value: 0 }, dir: { value: new THREE.Vector3(1, 0.5, 0).normalize() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      uniform float t; uniform float flash; uniform vec3 dir; uniform vec3 glowCol; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        float el = d.y;
        vec2 uv = d.xz / max(0.08, el + 0.18) * 1.6 + vec2(t * 0.03, t * 0.012);
        float c = fbm(uv), c2 = fbm(uv * 2.7 - t * 0.02);
        float dens = smoothstep(0.25, 0.8, c * 0.7 + c2 * 0.4);
        vec3 col = mix(vec3(0.018, 0.022, 0.032), vec3(0.05, 0.058, 0.075), dens);
        // the city glow under the cloud near the horizon
        col += glowCol * smoothstep(0.35, 0.0, el) * (0.6 + 0.4 * dens);
        // lightning inside the cloud: bright round the strike direction, through the thin parts
        float g = pow(max(0.0, dot(d, dir)), 6.0);
        col += vec3(0.6, 0.68, 0.85) * flash * (g * 1.6 + 0.08) * (0.4 + (1.0 - dens) * 1.2);
        col = mix(vec3(0.012, 0.016, 0.024), col, smoothstep(-0.05, 0.06, el));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(290, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -999;
  mesh.onBeforeRender = (_r, _s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return { mesh, u };
}

function rainSheetTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const x = Math.random() * 256, y = Math.random() * 256, l = 10 + Math.random() * 30; g.strokeStyle = `rgba(200,212,230,${0.15 + Math.random() * 0.35})`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.2, y + l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
