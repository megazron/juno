// The places of the cinematic: the room that falls away (the game frame cut into tiles that drop and unravel into green
// thread), the loom-space (warp and weft threads to the horizon in black, a woven floor, drifting motes) and the memory
// sets of each people (simple, dark set dressing lit from inside: a wall going up, a duelling ring, a relay road, a
// guild workshop, canopy lines, a sail raft).
import * as THREE from 'three';
import type { Culture } from './specs.ts';

const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

/** the room falls away: the frozen game frame as tiles in front of the camera, dropping and unravelling into thread */
export class Backdrop {
  mesh: THREE.InstancedMesh; u: Record<string, THREE.IUniform>;
  constructor(cols: number, rows: number) {
    const n = cols * rows, geo = new THREE.PlaneGeometry(1, 1);
    const cell = new Float32Array(n * 2); let k = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { cell[k++] = x; cell[k++] = y; }
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
    this.u = { uTex: { value: null }, uK: { value: 0 }, uGrid: { value: new THREE.Vector2(cols, rows) }, uSize: { value: new THREE.Vector2(1, 1) }, uEdge: { value: new THREE.Color('#39ff88') }, uFade: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        attribute vec2 aCell; uniform vec2 uGrid; uniform vec2 uSize; uniform float uK; varying vec2 vUv; varying vec2 vLocal; varying float vD;
        float h(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec2 c = aCell; vec2 ctr = (c + 0.5) / uGrid;
          // the frame comes apart from the centre (where Juno is) outward, with a shuffle
          float delay = length((ctr - 0.5) * vec2(1.6, 1.0)) * 0.55 + h(c) * 0.25;
          float k = clamp((uK - delay) / 0.45, 0.0, 1.0); vD = k;
          vec3 p = vec3(position.xy * (1.0 - k * 0.35), 0.0);
          float a = k * (h(c + 3.1) - 0.5) * 4.0; p.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xy;
          p.y *= 1.0 - k * 0.7;                        // the tile thins into a strand as it goes
          vec3 off = vec3((ctr - 0.5) * uSize, 0.0);
          off.y -= k * k * uSize.y * (0.9 + h(c + 7.0) * 0.8); off.z -= k * uSize.y * 0.6;
          off.x += k * (h(c + 1.7) - 0.5) * uSize.x * 0.3;
          vUv = (c + uv) / uGrid; vLocal = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p * vec3(uSize / uGrid, 1.0) + off, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex; uniform vec3 uEdge; uniform float uFade; varying vec2 vUv; varying vec2 vLocal; varying float vD;
        void main() {
          vec3 c = texture2D(uTex, vUv).rgb;
          float e = 1.0 - min(min(vLocal.x, 1.0 - vLocal.x), min(vLocal.y, 1.0 - vLocal.y)) * 2.0;
          float seam = smoothstep(0.75, 1.0, e) * smoothstep(0.0, 0.15, vD);
          // as it goes the picture drains to thread: darker, the seams hot green, then the threads fade
          c = mix(c, c * 0.25, vD) + uEdge * seam * 2.4 * (1.0 - vD * 0.6);
          c += uEdge * smoothstep(0.6, 1.0, abs(sin(vLocal.y * 40.0))) * vD * 0.8;
          gl_FragColor = vec4(c, (1.0 - smoothstep(0.55, 1.0, vD)) * uFade);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4(); for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
  /** fit the tiles to the camera view at distance d (as the camera's child) */
  fit(cam: THREE.PerspectiveCamera, d: number) {
    const h = 2 * d * Math.tan((cam.fov * Math.PI) / 360) * 1.02, w = h * cam.aspect;
    (this.u.uSize.value as THREE.Vector2).set(w, h); this.mesh.position.set(0, 0, -d);
  }
}

/** the loom-space: warp threads (vertical) and weft rings out to the horizon, a woven floor and motes, in one tint */
export class Loom {
  group = new THREE.Group(); lines: THREE.LineSegments; floor: THREE.LineSegments; motes: THREE.Points;
  mats: THREE.Material[] = []; spread = 0; private moteV: Float32Array;
  constructor(color: string, light: boolean) {
    const c = new THREE.Color(color);
    const nWarp = light ? 260 : 760, nWeft = light ? 18 : 46;
    const pos: number[] = [], col: number[] = [];
    for (let i = 0; i < nWarp; i++) {
      const a = rnd() * Math.PI * 2, r = 3.5 + Math.pow(rnd(), 0.7) * 38, y0 = -6 - rnd() * 10, y1 = 8 + rnd() * 30, b = (0.15 + rnd() * 0.85) * (r < 10 ? 1.4 : 0.8);
      // a warp thread with a slight lean, so the space reads as woven and not as bars
      const lean = (rnd() - 0.5) * 0.12;
      pos.push(Math.cos(a) * r, y0, Math.sin(a) * r, Math.cos(a + lean) * r, y1, Math.sin(a + lean) * r);
      col.push(c.r * b * 0.25, c.g * b * 0.25, c.b * b * 0.25, c.r * b, c.g * b, c.b * b);
    }
    for (let i = 0; i < nWeft; i++) {
      const r = 5 + rnd() * 34, y = -2 + rnd() * 26, seg = 64, b = 0.2 + rnd() * 0.5, a0 = rnd() * 6;
      for (let s = 0; s < seg; s++) {
        const a = a0 + (s / seg) * Math.PI * 2, a2 = a0 + ((s + 1) / seg) * Math.PI * 2, wob = Math.sin(a * 5) * 0.3;
        pos.push(Math.cos(a) * r, y + wob, Math.sin(a) * r, Math.cos(a2) * r, y + Math.sin(a2 * 5) * 0.3, Math.sin(a2) * r);
        const k = b * (0.4 + 0.6 * Math.abs(Math.sin(a * 3)));
        col.push(c.r * k, c.g * k, c.b * k, c.r * k, c.g * k, c.b * k);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const lm = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true, toneMapped: true });
    this.lines = new THREE.LineSegments(g, lm); this.lines.frustumCulled = false; this.group.add(this.lines); this.mats.push(lm);
    // the woven floor: a radial and ring grid that fades out
    const fp: number[] = [], fc: number[] = [];
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; fp.push(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, Math.cos(a) * 24, 0, Math.sin(a) * 24); fc.push(c.r * 0.7, c.g * 0.7, c.b * 0.7, 0, 0, 0); }
    for (let r = 1; r < 24; r *= 1.35) for (let s = 0; s < 72; s++) { const a = (s / 72) * Math.PI * 2, a2 = ((s + 1) / 72) * Math.PI * 2, k = 0.6 / (1 + r * 0.25); fp.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(a2) * r, 0, Math.sin(a2) * r); fc.push(c.r * k, c.g * k, c.b * k, c.r * k, c.g * k, c.b * k); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    const fm = lm.clone(); this.floor = new THREE.LineSegments(fg, fm); this.floor.position.y = 0.01; this.group.add(this.floor); this.mats.push(fm);
    // motes: thread lint drifting up through the space
    const nm = light ? 300 : 900, mp = new Float32Array(nm * 3); this.moteV = new Float32Array(nm);
    for (let i = 0; i < nm; i++) { const a = rnd() * Math.PI * 2, r = 0.8 + Math.pow(rnd(), 0.6) * 16; mp[i * 3] = Math.cos(a) * r; mp[i * 3 + 1] = rnd() * 12 - 1; mp[i * 3 + 2] = Math.sin(a) * r; this.moteV[i] = 0.2 + rnd() * 0.6; }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const pm = new THREE.PointsMaterial({ color: c.clone().multiplyScalar(1.6), size: 0.035, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    this.motes = new THREE.Points(mg, pm); this.motes.frustumCulled = false; this.group.add(this.motes); this.mats.push(pm);
  }
  /** k = how present the space is (0..1), burst = 0..1 the threads flung outward at the reveal */
  update(dt: number, k: number, burst: number, slow: number) {
    this.group.rotation.y += dt * 0.05 * slow;
    const s = 1 + burst * burst * 2.5; this.lines.scale.set(s, 1 + burst * 0.4, s);
    for (const m of this.mats) (m as THREE.LineBasicMaterial).opacity = k * (1 - burst * 0.85);
    const p = this.motes.geometry.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array;
    for (let i = 0; i < this.moteV.length; i++) { a[i * 3 + 1] += this.moteV[i] * dt * slow * (1 + burst * 8); if (a[i * 3 + 1] > 11) a[i * 3 + 1] = -1; }
    p.needsUpdate = true;
    this.group.visible = k > 0.001;
  }
}

/** a memory set: dark shapes with green-lit edges, round the person at the origin. Returns the group and a per-frame animator */
export function memorySet(culture: Culture, tint: string, light: boolean): { group: THREE.Group; tick: (t: number) => void } {
  const g = new THREE.Group(); const tc = new THREE.Color(tint);
  const dark = new THREE.MeshStandardMaterial({ color: '#16130f', roughness: 0.85, metalness: 0.05 });
  const stone = new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.9 });
  const glowM = (k = 2) => new THREE.MeshBasicMaterial({ color: tc.clone().multiplyScalar(k), toneMapped: true });
  const warm = (c: string, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: true });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
  const ticks: ((t: number) => void)[] = [];
  if (culture === 'wall') {
    // a Ttek wall going up in a storm: courses of blocks behind her, the top course still being set, mortar lit
    for (let row = 0; row < 6; row++) for (let i = -6; i <= 6; i++) {
      if (row === 5 && Math.abs(i) > 2) continue;
      const b = box(0.95, 0.5, 0.7, stone, i * 1.0 + (row % 2) * 0.5, 0.25 + row * 0.52, -2.6, (rnd() - 0.5) * 0.03);
      if (row === 5) { const y0 = b.position.y; ticks.push((t) => { b.position.y = y0 + Math.max(0, 1.2 - t * 1.3) * 2; }); }
    }
    box(13, 0.04, 0.02, glowM(1.5), 0, 0.51, -2.24); box(13, 0.04, 0.02, glowM(1.5), 0, 1.03, -2.24); box(13, 0.04, 0.02, glowM(1.2), 0, 1.55, -2.24);
    // rain
    const rp: number[] = []; for (let i = 0; i < (light ? 150 : 400); i++) { const x = (rnd() - 0.5) * 14, y = rnd() * 7, z = -2 + rnd() * 6; rp.push(x, y, z, x - 0.05, y - 0.5, z); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#7f9a90', transparent: true, opacity: 0.35 })); g.add(rain);
    ticks.push((t) => { rain.position.y = -((t * 9) % 3.5); });
  } else if (culture === 'ring') {
    // a Stomat'ri duelling ring on a tidal flat: posts, rope, one floating bubble she strikes
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; box(0.14, 1.4, 0.14, dark, Math.cos(a) * 3.4, 0.7, Math.sin(a) * 3.4 - 0.6); }
    const rope = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.025, 6, 80), glowM(1.2)); rope.rotation.x = Math.PI / 2; rope.position.set(0, 1.2, -0.6); g.add(rope);
    const water = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: '#0b1512', roughness: 0.08, metalness: 0.3 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.005; g.add(water);
    const bub = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: tc.clone().multiplyScalar(0.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(bub);
    ticks.push((t) => { bub.position.set(0.35, 1.45 + Math.sin(t * 2) * 0.05, 0.9); bub.scale.setScalar(1 + Math.sin(t * 6) * 0.03); });
  } else if (culture === 'relay') {
    // a Rheolite relay road: lamps to the horizon, and the next runner's token held out
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { box(0.06, 0.9, 0.06, dark, s * 1.6, 0.45, -1 - i * 2.2); const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), warm('#d8ffb0', 2.2)); l.position.set(s * 1.6, 0.95, -1 - i * 2.2); g.add(l); }
    const road = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 60), new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.4, metalness: 0.2 })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0.004, -28); g.add(road);
    const tok = new THREE.Mesh(new THREE.TorusKnotGeometry(0.07, 0.022, 48, 6), glowM(2.5)); g.add(tok); (g as any).token = tok;
  } else if (culture === 'workshop') {
    // a Brachin guild workshop: a bench of glowing reagent vials, the U of copper pipes overhead, a boiler's glow
    box(2.4, 0.9, 0.7, dark, 1.2, 0.45, -1.6);
    for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22 + rnd() * 0.12, 10), warm(['#3dffa0', '#b6ff3a', '#9dffc8'][i % 3], 1.8)); v.position.set(0.25 + i * 0.22, 1.02, -1.55 + (rnd() - 0.5) * 0.2); g.add(v); }
    const cu = new THREE.MeshStandardMaterial({ color: '#6a3a20', roughness: 0.35, metalness: 0.9 });
    for (const x of [-2.2, 2.6]) { const u = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 10, 32, Math.PI), cu); u.position.set(x, 2.6, -2.4); g.add(u); box(0.24, 2.6, 0.24, cu, x - 1.1, 1.3, -2.4); box(0.24, 2.6, 0.24, cu, x + 1.1, 1.3, -2.4); }
    const boiler = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24), warm('#ff9a3a', 1.6)); boiler.position.set(-1.6, 0.8, -2.9); g.add(boiler);
    ticks.push((t) => { (boiler.material as THREE.MeshBasicMaterial).color.setRGB(1.6 + 0.3 * Math.sin(t * 9), 0.9, 0.35); });
  } else if (culture === 'canopy') {
    // Peripatan canopy: glue lines strung between giant trunks far below the light, beads glowing along them
    const trunk = new THREE.MeshStandardMaterial({ color: '#1a1410', roughness: 0.95 });
    for (const [x, z] of [[-4, -3], [4.5, -4], [-1, -7], [6, 1], [-6, 2]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 22, 14), trunk); c.position.set(x, 4, z); g.add(c); }
    const lp: number[] = [];
    const lines: [number, number, number, number, number, number][] = [[-4, 3.2, -3, 4.5, 2.6, -4], [-4, 1.6, -3, 6, 2.2, 1], [-1, 4.5, -7, 6, 3.6, 1], [-6, 2.8, 2, -1, 3.0, -7], [-6, 0.6, 2, 4.5, 1.2, -4]];
    for (const [ax, ay, az, bx, by, bz] of lines) for (let s = 0; s < 24; s++) { const u = s / 24, v = (s + 1) / 24, sag = (q: number) => -Math.sin(q * Math.PI) * 0.8; lp.push(ax + (bx - ax) * u, ay + (by - ay) * u + sag(u), az + (bz - az) * u, ax + (bx - ax) * v, ay + (by - ay) * v + sag(v), az + (bz - az) * v); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: tc.clone().multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    const leaf = new THREE.MeshStandardMaterial({ color: '#0f1a12', roughness: 0.8, side: THREE.DoubleSide });
    for (let i = 0; i < (light ? 20 : 60); i++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.5 + rnd() * 0.8, 6), leaf); l.position.set((rnd() - 0.5) * 16, 5 + rnd() * 5, -2 - rnd() * 8); l.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); g.add(l); }
  } else if (culture === 'raft') {
    // a Velai sail raft in the wind belts: a deck, two great sails filling, streamers, cloud below
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.0, 0.25, 8), dark); deck.position.y = -0.12; g.add(deck);
    const sailM = new THREE.MeshStandardMaterial({ color: '#1d2a44', roughness: 0.7, side: THREE.DoubleSide, emissive: '#0a1a14' });
    const sails: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const sg = new THREE.PlaneGeometry(2.4, 4.6, 8, 12); const sp = sg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), x = sp.getX(i); sp.setX(i, x * (0.25 + 0.75 * (0.5 - y / 4.6))); }
      const m = new THREE.Mesh(sg, sailM); m.position.set(s * 1.9, 3.0, -1.4); m.rotation.y = s * 0.5; g.add(m); sails.push(m);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 4.6, 0.03), glowM(2)); edge.position.set(s * 1.9 + s * 0.3, 3.0, -1.3); edge.rotation.z = -s * 0.25; g.add(edge);
      box(0.08, 5.6, 0.08, dark, s * 1.9, 2.6, -1.6);
    }
    const base = sails.map((m) => (m.geometry.attributes.position.array as Float32Array).slice());
    ticks.push((t) => sails.forEach((m, k) => { const a = m.geometry.attributes.position as THREE.BufferAttribute, b0 = base[k]; for (let i = 0; i < a.count; i++) { const x = b0[i * 3], y = b0[i * 3 + 1]; a.setZ(i, Math.sin(t * 2.4 + y * 0.8 + k) * 0.12 + 0.5 * Math.cos((x / 1.2) * Math.PI * 0.5)); } a.needsUpdate = true; }));
    const cloud = new THREE.MeshBasicMaterial({ color: '#28323a', transparent: true, opacity: 0.5, depthWrite: false });
    for (let i = 0; i < (light ? 10 : 26); i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(1.5 + rnd() * 2.5, 10, 8), cloud); c.position.set((rnd() - 0.5) * 30, -3 - rnd() * 3, -4 - rnd() * 20); g.add(c); }
  }
  return { group: g, tick: (t) => { for (const f of ticks) f(t); } };
}
