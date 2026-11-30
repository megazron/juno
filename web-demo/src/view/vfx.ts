// (vfx) The attack-effects toolkit (every attack has its own effect: the feel of a heavy, spectacular
// action game: embers, debris, energy arcs, shockwaves, distortion, slow-mo and camera drama). Each move is a
// COMPOSITION of layers, written as a short recipe; tools/vfx_test.ts checks that no two moves share a recipe.
// Layers (name:args, separated by spaces):
//   spark:COLOR:N:SPEED      fast bright sparks          ember:COLOR:N           slow rising embers that glow
//   chunk:COLOR:N:SIZE       debris that falls           dust:COLOR:N:SIZE       a soft puff
//   ring:COLOR:R             a flat shockwave ring       wave:COLOR:R            a camera-facing ring
//   arc:COLOR:N:LEN          jagged energy arcs          decal:KIND:SIZE         a mark left on the ground (crack scorch frost goo glue splash)
//   streak:COLOR:N:LEN       straight speed streaks      ripple:K                a screen-space shockwave (distortion)
//   chroma:SECS              a chromatic split           zoom:K                  a radial zoom blur (supers)
//   shake:K                  camera trauma               flash:K                 an impact frame (white on black) for K frames
// Phone budget: on quality=mobile particle counts halve and distortion layers are skipped.
import { CALM } from '../ui/look.ts';
import * as THREE from 'three';
import type { FX } from './fx.ts';
import type { Post } from './post.ts';

export const RECIPES: Record<string, string> = {
  // (GPU look: everything was green) green is Juno's thread and the device: his own moves keep it, each form's recipes
  // take that form's hue (BRAWNSTONE magma, 1-2 water, RUSH HOUR gold, U-TURN copper steam, HANGTIME resin, AIRMAIL sky)
  // ---- Juno
  h_L1: 'spark:#d8ffe6:6:4 streak:#39ff88:2:0.6', h_L2: 'spark:#d8ffe6:7:5 dust:#b8b2a8:3:0.2', h_L3: 'spark:#9dffc8:10:6 wave:#39ff88:0.9 streak:#39ff88:4:0.8',
  h_H: 'dust:#b8b2a8:8:0.4 chunk:#5a5048:5:0.06 shake:0.12', h_S: 'arc:#b6ff3a:3:2.4 spark:#b6ff3a:8:3', h_P2: 'wave:#39ff88:1.2 spark:#39ff88:14:3 arc:#9dffc8:4:0.8',
  h_P3: 'arc:#b6ff3a:2:1.6 dust:#9c9a96:10:0.3 decal:glue:0.7', h_P4: 'arc:#b6ff3a:4:2.6 spark:#d8ffe6:12:7 ripple:0.4', h_SUP: 'arc:#b6ff3a:12:3.5 wave:#39ff88:3 ember:#b6ff3a:30 zoom:0.8 shake:0.5 flash:2', h_AL1: 'spark:#d8ffe6:6:4 streak:#9dffc8:3:0.5',
  // ---- BRAWNSTONE: stone, mortar light, heat from the bastions
  b_L1: 'chunk:#4a443d:4:0.06 spark:#ffb070:5:3', b_L2: 'chunk:#4a443d:5:0.07 dust:#8a8076:3:0.3', b_L3: 'ring:#ff8a3a:1.6 chunk:#4a443d:10:0.09 dust:#8a8076:8:0.5 shake:0.18',
  b_LLH: 'chunk:#5a4a3a:16:0.12 dust:#9c857a:12:0.6 decal:crack:1.8 shake:0.25', b_H: 'chunk:#4a443d:12:0.1 ember:#ff8a3a:10 ripple:0.5 shake:0.3', b_H2: 'chunk:#7a4a3a:22:0.14 ember:#ff8a3a:22 ring:#ff8a3a:2.4 ripple:0.9 chroma:0.15 shake:0.5 flash:2',
  b_S: 'decal:crack:3.5 chunk:#4a443d:24:0.16 dust:#8a8076:20:0.8 ember:#ff8a3a:16 ripple:0.7 shake:0.4', b_LLP: 'decal:crack:4.5 chunk:#4a443d:30:0.16 dust:#8a8076:26:0.9 ring:#ff8a3a:3 ripple:0.8 shake:0.45',
  b_P2: 'chunk:#5c544b:30:0.2 dust:#a09486:18:0.8 spark:#ffd27a:12:6 ripple:0.6 shake:0.35', b_P3: 'wave:#ff8a3a:2.2 spark:#ff8a3a:18:2 dust:#8a8076:6:0.4',
  b_P4: 'dust:#a09486:24:0.9 chunk:#7a4a3a:18:0.12 streak:#ffe6c8:6:1.4 shake:0.4', b_AL1: 'chunk:#4a443d:5:0.07 spark:#ffb070:6:3 streak:#ff8a3a:2:0.4', b_AL2: 'chunk:#4a443d:6:0.08 ring:#ff8a3a:1.2',
  b_AH: 'decal:crack:2.4 chunk:#4a443d:20:0.14 dust:#8a8076:16:0.7 ripple:0.8 shake:0.45', b_FIN: 'decal:crack:4 chunk:#5a4a3a:40:0.2 dust:#9c857a:34:1.2 ember:#ff8a3a:20 ripple:1 chroma:0.2 shake:0.7 flash:3',
  b_SUP: 'decal:crack:6 chunk:#5a4a3a:60:0.24 dust:#9c857a:50:1.6 ember:#ff8a3a:40 ring:#ff8a3a:5 ripple:1.2 zoom:1 chroma:0.3 shake:0.9 flash:3', b_HAND: 'dust:#8a8076:6:0.4 chunk:#4a443d:4:0.06', b_ENT: 'decal:crack:2 chunk:#4a443d:14:0.12 ring:#ff8a3a:2 shake:0.3', b_ENTA: 'chunk:#4a443d:16:0.12 ring:#ff8a3a:2.2 dust:#8a8076:10:0.6 shake:0.35',
  // ---- 1-2: bone knuckles, cavitation bubbles, water shockwaves
  // (best-attacks reel on the GPU: every 1-2 move was the same glowing green orb) punches land warm white, the bubbles are
  // pale water blue: green stays with the device and the glows
  o_L1: 'spark:#fff3d6:5:5 wave:#9fd4ff:0.5', o_L2: 'spark:#fff3d6:6:5 wave:#9fd4ff:0.6', o_L3: 'wave:#9fd4ff:1.1 spark:#cfeaff:10:6 ripple:0.3', o_LLH: 'wave:#9fd4ff:1.3 streak:#fff3d6:5:1.1 spark:#cfeaff:12:7',
  o_H1: 'wave:#fff3d6:1.2 spark:#9fd4ff:12:7 ripple:0.4 shake:0.15', o_H2: 'wave:#fff3d6:1.4 spark:#9fd4ff:14:8 ripple:0.5 shake:0.2', o_H3: 'wave:#fff3d6:1.8 ring:#9fd4ff:2 spark:#9fd4ff:20:9 ripple:0.7 chroma:0.1 shake:0.3',
  o_S: 'wave:#9fd4ff:1 arc:#cfeaff:3:0.6', o_CTR: 'wave:#fff3d6:2 spark:#fff3d6:22:10 streak:#9fd4ff:6:1.3 ripple:0.8 chroma:0.15 shake:0.35 flash:2', o_P2: 'wave:#cfeaff:0.7 spark:#9fd4ff:6:3 streak:#cfeaff:3:1.6',
  o_P3: 'wave:#9fd4ff:2.4 ring:#cfeaff:2.6 spark:#fff3d6:26:7 ripple:0.9 shake:0.35', o_P4: 'wave:#9fd4ff:1 spark:#cfeaff:30:9 streak:#fff3d6:8:1 shake:0.25', o_AL1: 'spark:#fff3d6:5:5 wave:#9fd4ff:0.45', o_AL2: 'spark:#fff3d6:6:5 streak:#9fd4ff:2:0.6', o_AL3: 'wave:#9fd4ff:0.9 spark:#cfeaff:8:6',
  o_AH: 'wave:#fff3d6:1.6 decal:splash:1.6 spark:#9fd4ff:16:7 ripple:0.6 shake:0.3', o_FIN: 'wave:#fff3d6:3 ring:#9fd4ff:3.2 spark:#fff3d6:40:11 ripple:1.1 chroma:0.25 shake:0.6 flash:2',
  o_SUP: 'wave:#fff3d6:2.5 ring:#9fd4ff:4.5 spark:#cfeaff:34:12 arc:#fff3d6:8:2 ripple:1.2 zoom:0.9 chroma:0.3 shake:0.8 flash:2', o_HAND: 'spark:#fff3d6:6:5 wave:#9fd4ff:0.7', o_ENT: 'wave:#fff3d6:1.4 spark:#9fd4ff:14:8 ripple:0.5', o_ENTA: 'wave:#fff3d6:1.5 streak:#9fd4ff:4:1 ripple:0.5',
  // ---- RUSH HOUR: glass shards, goo droplets, gold afterimage streaks
  r_L1: 'streak:#ffd84a:3:0.7 spark:#fff2c0:4:4', r_L2: 'streak:#ffd84a:4:0.8 spark:#fff2c0:5:5', r_L3: 'streak:#ffd84a:5:0.9 spark:#fff2c0:6:5 chunk:#2a2016:3:0.04', r_L4: 'streak:#ffd84a:6:1 spark:#fff2c0:8:6 chunk:#2a2016:4:0.04',
  r_L5: 'streak:#fff2c0:8:1.3 spark:#ffd84a:14:8 wave:#ffd84a:1.2 ripple:0.5 shake:0.25', r_LLH: 'chunk:#3a2c18:10:0.06 spark:#fff2c0:16:8 streak:#ffd84a:6:1.2 ripple:0.5', r_H: 'decal:goo:2 chunk:#2a2016:14:0.08 dust:#5a4a2a:8:0.5 shake:0.3',
  r_S: 'streak:#ffd84a:12:2.4 spark:#fff2c0:10:6 ripple:0.4', r_P2: 'streak:#ffd84a:16:1.6 dust:#9c857a:20:0.8 wave:#ffd84a:3 shake:0.3', r_P3: 'wave:#fff2c0:4 ripple:1 chroma:0.4 zoom:0.5', r_P4: 'spark:#fff2c0:14:4 chunk:#2a2016:6:0.05',
  r_AL1: 'streak:#ffd84a:3:0.6 spark:#fff2c0:4:4 chunk:#2a2016:2:0.03', r_AL2: 'streak:#ffd84a:4:0.7 spark:#fff2c0:5:4', r_AL3: 'streak:#fff2c0:5:0.9 spark:#ffd84a:7:5', r_AH: 'decal:goo:1.6 streak:#ffd84a:6:1.4 chunk:#2a2016:10:0.07 ripple:0.6 shake:0.3',
  r_FIN: 'decal:goo:3.5 chunk:#3a2c18:30:0.1 spark:#fff2c0:30:9 wave:#ffd84a:3 ripple:1 chroma:0.2 shake:0.6 flash:3', r_SUP: 'decal:goo:6 streak:#ffd84a:30:3 wave:#fff2c0:5 chunk:#3a2c18:40:0.1 ripple:1.2 zoom:1 chroma:0.3 shake:0.8 flash:3',
  r_HAND: 'streak:#ffd84a:4:0.8 spark:#fff2c0:4:4 dust:#5a4a2a:2:0.2', r_ENT: 'streak:#fff2c0:8:1.8 spark:#ffd84a:10:7 ripple:0.4', r_ENTA: 'streak:#fff2c0:8:1.6 wave:#ffd84a:1.2 ripple:0.4',
  // ---- U-TURN: steam, foam, tar, copper heat
  u_L1: 'spark:#ffb070:5:4 dust:#e8f0ec:2:0.2', u_L2: 'spark:#ffb070:6:4 dust:#e8f0ec:3:0.25', u_L3: 'dust:#e8f0ec:10:0.6 wave:#ffb878:1 spark:#f0ece6:8:5', u_LLH: 'dust:#e8f0ec:16:0.9 streak:#f0ece6:5:1.2 ripple:0.4',
  u_H: 'dust:#e8f0ec:24:1.2 wave:#ffb878:2 ember:#ffb070:10 ripple:0.7 shake:0.35', u_AL1: 'spark:#ffb070:5:4 dust:#e8f0ec:3:0.2 streak:#ffb878:1:0.4', u_AL2: 'spark:#ffb070:6:4 dust:#e8f0ec:4:0.3 wave:#ffb878:0.5', u_AH: 'dust:#e8f0ec:22:1 decal:scorch:1.8 ripple:0.6 shake:0.3',
  u_FIN: 'dust:#e8f0ec:40:1.6 ember:#ffb070:24 wave:#ffb878:3.2 decal:scorch:3 ripple:1.1 chroma:0.2 shake:0.6 flash:3', u_SUP: 'dust:#e8f0ec:60:2 ember:#ffb070:40 ring:#ffb878:5 decal:scorch:5 ripple:1.2 zoom:1 chroma:0.3 shake:0.8 flash:3',
  u_HAND: 'dust:#e8f0ec:8:0.5 spark:#ffb070:4:3', u_ENT: 'dust:#e8f0ec:18:1 wave:#ffb878:1.6 ripple:0.5', u_ENTA: 'dust:#e8f0ec:18:1 streak:#f0ece6:4:1 ripple:0.5',
  u_S: 'dust:#e8f0ec:18:0.9 wave:#f0ece6:1.4 ember:#ffb070:8 ripple:0.5 shake:0.2', u_SC: 'dust:#e8f0ec:36:1.4 wave:#f0ece6:2.6 ember:#ffb070:18 streak:#f0ece6:6:2 ripple:0.9 chroma:0.15 shake:0.45',
  u_P2: 'decal:splash:2.4 dust:#e8f0ec:10:0.6 spark:#ffb878:10:4', u_P3: 'dust:#e8f0ec:14:0.8 streak:#f0ece6:5:1.4 decal:scorch:1.2', u_P4: 'spark:#ffb878:10:2 arc:#ffb878:2:0.5',
  // ---- HANGTIME: glue, glass beads, line snaps
  g_L1: 'spark:#e0b04a:4:3 decal:glue:0.4', g_L2: 'spark:#e0b04a:5:3 streak:#c8902a:2:0.7', g_L3: 'spark:#fff0d0:8:5 streak:#c8902a:3:1 wave:#ffb43a:0.8', g_LLH: 'arc:#e0b04a:2:2 spark:#fff0d0:10:6 streak:#c8902a:4:1.2',
  g_H: 'decal:glue:1.6 spark:#e0b04a:14:5 streak:#c8902a:6:1.6 shake:0.2', g_AL1: 'spark:#e0b04a:4:3 streak:#ffb43a:2:0.6', g_AL2: 'spark:#e0b04a:5:4 decal:glue:0.5', g_AH: 'streak:#fff0d0:5:1.4 spark:#e0b04a:12:6 ripple:0.5 shake:0.25',
  g_FIN: 'decal:glue:3 arc:#e0b04a:8:2.4 spark:#fff0d0:30:8 wave:#ffb43a:3 ripple:1 chroma:0.2 shake:0.55 flash:3', g_SUP: 'arc:#e0b04a:16:4 decal:glue:5 spark:#fff0d0:50:9 wave:#ffb43a:4.5 ripple:1.1 zoom:0.9 chroma:0.25 shake:0.75 flash:3',
  g_HAND: 'spark:#e0b04a:5:3 arc:#e0b04a:1:1', g_ENT: 'arc:#e0b04a:3:1.6 spark:#fff0d0:10:6 ripple:0.4', g_ENTA: 'arc:#e0b04a:3:1.8 streak:#c8902a:4:1 ripple:0.4',
  g_S: 'arc:#e0b04a:2:3 spark:#e0b04a:8:4', g_P2: 'arc:#e0b04a:4:3 decal:glue:1.4 chunk:#2a3a20:6:0.05 shake:0.3', g_P3: 'decal:glue:2.6 spark:#e0b04a:12:3', g_P4: 'wave:#e0b04a:1.8 spark:#fff0d0:16:2 ember:#e0b04a:10',
  // ---- AIRMAIL: wind streaks, sail-edge sparks, pressure
  a_L1: 'streak:#c8e4ff:3:1 dust:#cfd8d4:2:0.3', a_L2: 'streak:#c8e4ff:4:1.1 dust:#cfd8d4:3:0.3', a_L3: 'streak:#eef6ff:8:1.4 wave:#c8e4ff:1.4 dust:#cfd8d4:6:0.5', a_LH: 'streak:#eef6ff:6:1.8 wave:#c8e4ff:1.2 ripple:0.4',
  a_H: 'streak:#eef6ff:10:2 dust:#cfd8d4:12:0.8 ripple:0.6 shake:0.3', a_AL1: 'streak:#c8e4ff:3:0.9 spark:#eef6ff:3:3', a_AL2: 'streak:#c8e4ff:4:1 spark:#eef6ff:4:3', a_AL3: 'streak:#eef6ff:6:1.2 wave:#c8e4ff:0.9',
  a_AH: 'wave:#c8e4ff:2.6 dust:#cfd8d4:18:1 decal:splash:2 ripple:0.8 shake:0.35', a_FIN: 'wave:#eef6ff:3.4 streak:#c8e4ff:20:2.6 dust:#cfd8d4:30:1.4 ripple:1.1 chroma:0.2 shake:0.55 flash:3',
  a_SUP: 'streak:#eef6ff:40:3.5 dust:#cfd8d4:50:2 wave:#c8e4ff:5 ripple:1.2 zoom:1 chroma:0.25 shake:0.75 flash:3', a_HAND: 'streak:#c8e4ff:4:1.2 spark:#eef6ff:3:3', a_ENT: 'streak:#eef6ff:10:2 wave:#c8e4ff:1.8 ripple:0.5', a_ENTA: 'streak:#eef6ff:10:2.2 dust:#cfd8d4:8:0.6 ripple:0.5',
  a_S: 'streak:#c8e4ff:14:2.4 dust:#cfd8d4:14:0.9 wave:#c8e4ff:1.6', a_P2: 'wave:#eef6ff:3 dust:#cfd8d4:24:1.2 decal:crack:2 ripple:0.9 shake:0.45', a_P3: 'streak:#c8e4ff:6:1.4 spark:#eef6ff:8:3', a_P4: 'streak:#c8e4ff:10:2 wave:#eef6ff:1.4 ember:#c8e4ff:14',
  // ---- PINTSIZE: water needles, droplet crowns, mist; small marks from a small fighter, big ones from the orb
  p_L1: 'spark:#e4fffa:3:2', p_L2: 'spark:#e4fffa:4:2 wave:#bff7ee:0.12', p_L3: 'spark:#f2fffb:8:3 wave:#7fe8d8:0.3 decal:splash:0.3',
  p_LH: 'spark:#e4fffa:16:5 ember:#bff7ee:8 wave:#bff7ee:0.9 decal:splash:0.9', p_H: 'streak:#bff7ee:3:0.8 spark:#e4fffa:4:2',
  p_AL1: 'spark:#e4fffa:3:2 streak:#bff7ee:1:0.3', p_AH: 'streak:#e4fffa:6:1 ring:#bff7ee:1 decal:splash:1',
  p_FIN: 'streak:#f2fffb:24:2.4 ring:#bff7ee:2.6 dust:#d4ebe7:20:1 decal:splash:2.6 ripple:1 chroma:0.2 shake:0.55 flash:3', p_E2: 'ring:#bff7ee:1.6 dust:#d4ebe7:12:0.8 decal:splash:1.8 shake:0.3',
  p_SUP: 'ember:#e4fffa:24 wave:#f2fffb:1.2 ring:#7fe8d8:3 ripple:1.1 zoom:0.9 chroma:0.25 shake:0.6 flash:2', p_HAND: 'spark:#e4fffa:5:3 wave:#bff7ee:0.4', p_ENT: 'spark:#f2fffb:14:4 ring:#bff7ee:1.1 decal:splash:1',
  p_ENTA: 'spark:#f2fffb:10:4 wave:#bff7ee:0.8', p_S: 'streak:#f2fffb:4:1.2 wave:#bff7ee:0.2', p_SC: 'streak:#f2fffb:14:3 wave:#f2fffb:0.7 ripple:0.5 shake:0.25',
  p_V2: 'streak:#f2fffb:5:1.4 wave:#7fe8d8:0.25 spark:#e4fffa:3:2', p_V3: 'dust:#e8f6f3:8:0.3 ember:#f2fffb:5 wave:#e8f6f3:0.4', p_V4: 'spark:#fff2b0:12:5 arc:#9fd8ff:2 shake:0.2',
  p_A2: 'ring:#e4fffa:0.3 ember:#e4fffa:4', p_N1: 'spark:#ffe9a8:4:1.5 wave:#bff7ee:0.15', p_N2: 'streak:#bff7ee:3:0.5 ring:#7fe8d8:0.5 decal:splash:0.5',
  // (q3a on the GPU: the charged shot's 5 m white wave and the super's 4 m one washed PINTSIZE's frame white even at half size)
  p_S2: 'wave:#f2fffb:1.4 ring:#5fb8c4:3 dust:#e8f6f3:14:0.8 decal:splash:3 ripple:1.4 zoom:0.6 chroma:0.2 shake:0.7 flash:2',
  p_P2: 'ember:#bff7ee:6 wave:#7fe8d8:0.3', p_P3: 'dust:#d9ece8:24:1.2 wave:#d9ece8:1.5', p_P4: 'spark:#bff7ee:6:2 streak:#7fe8d8:2:0.4', p_K: 'spark:#f2fffb:10:4 wave:#f2fffb:0.5 chroma:0.1',
};

type Kind = 'crack' | 'scorch' | 'frost' | 'goo' | 'glue' | 'splash';
const DECAL_PAINT: Record<Kind, (c: CanvasRenderingContext2D) => void> = {
  crack: (c) => { c.strokeStyle = 'rgba(40,34,28,0.5)'; c.lineWidth = 2.5; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(128, 128); let x = 128, y = 128; const a = (i / 9) * Math.PI * 2; for (let k = 0; k < 6; k++) { x += Math.cos(a + (Math.random() - 0.5) * 0.9) * 18; y += Math.sin(a + (Math.random() - 0.5) * 0.9) * 18; c.lineTo(x, y); } c.stroke(); } c.strokeStyle = 'rgba(125,255,74,0.35)'; c.lineWidth = 1; c.stroke(); },
  scorch: (c) => { const g = c.createRadialGradient(128, 128, 10, 128, 128, 124); g.addColorStop(0, 'rgba(20,14,10,0.9)'); g.addColorStop(0.6, 'rgba(30,22,16,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); },
  frost: (c) => { const g = c.createRadialGradient(128, 128, 10, 128, 128, 124); g.addColorStop(0, 'rgba(230,250,255,0.8)'); g.addColorStop(1, 'rgba(230,250,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); },
  goo: (c) => { for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(40,30,14,${0.6 + Math.random() * 0.3})`; c.beginPath(); c.arc(128 + (Math.random() - 0.5) * 140, 128 + (Math.random() - 0.5) * 140, 10 + Math.random() * 28, 0, 7); c.fill(); } },
  glue: (c) => { c.strokeStyle = 'rgba(182,255,58,0.75)'; c.lineWidth = 3; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(Math.random() * 256, Math.random() * 256); c.quadraticCurveTo(128, 128, Math.random() * 256, Math.random() * 256); c.stroke(); } },
  splash: (c) => { c.strokeStyle = 'rgba(220,255,240,0.7)'; c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 90, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(128, 128, 60, 0, 7); c.stroke(); },
};

export class Vfx {
  fx: FX; post: Post; mobile: boolean; shake: (k: number) => void; flash: (n: number) => void; project: (x: number, y: number, z: number) => { x: number; y: number; vis: boolean };
  decals: { m: THREE.Mesh; life: number; t: number }[] = []; decalTex = new Map<Kind, THREE.CanvasTexture>();
  arcs: { l: THREE.Line; life: number; t: number }[] = []; root = new THREE.Group(); cam: THREE.Camera | null = null;
  constructor(scene: THREE.Scene, fx: FX, post: Post, mobile: boolean, shake: (k: number) => void, flash: (n: number) => void, project: (x: number, y: number, z: number) => { x: number; y: number; vis: boolean }) {
    this.fx = fx; this.post = post; this.mobile = mobile; this.shake = shake; this.flash = flash; this.project = project; scene.add(this.root);
    for (const k of Object.keys(DECAL_PAINT) as Kind[]) { const cv = document.createElement('canvas'); cv.width = cv.height = 256; DECAL_PAINT[k](cv.getContext('2d')!); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.decalTex.set(k, t); }
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 1; this.root.add(m); this.decals.push({ m, life: 0, t: 1 }); }
    for (let i = 0; i < 24; i++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); l.visible = false; this.root.add(l); this.arcs.push({ l, life: 0, t: 1 }); }
  }
  /** play a move's composition at a world point; dir = the hit direction (x, z) */
  play(id: string, x: number, y: number, z: number, dir: [number, number] = [0, 1], scale = 1) {
    const r = RECIPES[id]; if (!r) return false;
    const q = this.mobile ? 0.5 : 1;
    for (const layer of r.split(' ')) {
      const [name, a, b, c] = layer.split(':'); const n = (v: string | undefined, d: number) => (v === undefined ? d : Number(v));
      // (quality reset, LOOK.md) only what a real blow leaves: debris, dust, a crack, a little camera shake. No coloured
      // sparks, embers, rings, shock waves, screen ripples, colour fringes, zooms or flashes
      if (CALM && !(name === 'chunk' || name === 'dust' || name === 'decal' || name === 'shake')) continue;
      switch (name) {
        case 'spark': this.fx.spark(x, y, z, Math.ceil(n(b, 8) * q * scale), a, n(c, 5) * Math.min(1, scale * 1.5), { size: 0.035 * Math.min(1, scale), life: 0.35, dir: [dir[0], 0.3, dir[1]], spread: 0.9, stretch: 2 } as any); break;
        case 'ember': this.fx.spark(x, y, z, Math.ceil(n(b, 10) * q * scale), a, 1.6 * Math.min(1, scale * 1.5), { up: 2.4 * Math.min(1, scale * 1.5), size: 0.05 * Math.min(1, scale), life: 1.2, g: -1.5 }); break; // (embers were full size at PINTSIZE's 0.44 m lens: big soft lights)
        case 'chunk': this.fx.chunk(x, y, z, Math.ceil(n(b, 8) * q * scale), a, 5, n(c, 0.08), dir); break;
        case 'dust': this.fx.puff(x, Math.max(0.2, y - 0.5), z, Math.ceil(n(b, 8) * q * scale), a, n(c, 0.5) * scale, 1.4, 0.7, 0.5); break;
        case 'ring': this.fx.ring(x, 0.06, z, 0.2, n(a === undefined ? b : b, 2) * scale, a, 0.35, true); break;
        case 'wave': this.fx.ring(x, y, z, 0.1, n(b, 1) * scale, a, 0.25, false, this.cam ?? undefined); break;
        case 'arc': this.arc(x, y, z, a, Math.ceil(n(b, 3) * q), n(c, 1.5) * scale); break;
        case 'streak': this.fx.spark(x, y, z, Math.ceil(n(b, 4) * q), a, 14 * n(c, 1) * Math.min(1, scale * 1.5), { size: 0.02 * Math.min(1, scale), life: 0.16, dir: [dir[0], 0.05, dir[1]], spread: 0.15, stretch: 8 } as any); break;
        // (region-1 review) ground marks at about half their old size: they read as craters on the GPU
        case 'decal': this.decal(a as Kind, x, z, n(b, 1.5) * scale * (a === 'crack' ? 0.5 : 0.7)); break;
        case 'ripple': if (!this.mobile) { const p = this.project(x, y, z); if (p.vis) this.post.ripple(p.x / innerWidth, 1 - p.y / innerHeight, n(a, 0.6)); } break;
        case 'chroma': if (!this.mobile) this.post.chroma(n(a, 0.15)); break;
        case 'zoom': if (!this.mobile) { const p = this.project(x, y, z); this.post.zoom(0.45, n(a, 1), p.x / innerWidth, 1 - p.y / innerHeight); } break;
        case 'shake': this.shake(n(a, 0.2) * (CALM ? 0.6 : 1)); break;
        case 'flash': this.flash(n(a, 2)); break;
      }
    }
    return true;
  }
  decal(kind: Kind, x: number, z: number, size: number) {
    const d = this.decals.reduce((a, b) => (a.t / a.life > b.t / b.life || !a.m.visible ? a : b));
    const mat = d.m.material as THREE.MeshBasicMaterial; mat.map = this.decalTex.get(kind) ?? null; mat.needsUpdate = true;
    d.m.position.set(x, 0.025 + Math.random() * 0.01, z); d.m.scale.setScalar(size * 2); d.m.rotation.z = Math.random() * 6.28; d.m.visible = true; d.life = 6; d.t = 0;
  }
  arc(x: number, y: number, z: number, color: string, n: number, len: number) {
    for (let i = 0; i < n; i++) {
      const a = this.arcs.find((q) => !q.l.visible) ?? this.arcs[i % this.arcs.length];
      const pos = a.l.geometry.attributes.position as THREE.BufferAttribute; const th = Math.random() * 6.28, ph = (Math.random() - 0.3) * 1.2;
      const ex = Math.cos(th) * Math.cos(ph) * len, ey = Math.sin(ph) * len, ez = Math.sin(th) * Math.cos(ph) * len;
      for (let k = 0; k < 9; k++) { const t = k / 8, j = k === 0 || k === 8 ? 0 : 0.18 * len; pos.setXYZ(k, x + ex * t + (Math.random() - 0.5) * j, y + ey * t + (Math.random() - 0.5) * j, z + ez * t + (Math.random() - 0.5) * j); }
      pos.needsUpdate = true; (a.l.material as THREE.LineBasicMaterial).color.set(color).multiplyScalar(3); a.l.visible = true; a.life = 0.12 + Math.random() * 0.1; a.t = 0;
    }
  }
  update(dt: number) {
    for (const d of this.decals) if (d.m.visible) { d.t += dt; (d.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - Math.max(0, d.t - d.life * 0.6) / (d.life * 0.4)); if (d.t >= d.life) d.m.visible = false; }
    for (const a of this.arcs) if (a.l.visible) { a.t += dt; (a.l.material as THREE.LineBasicMaterial).opacity = 1 - a.t / a.life; if (a.t >= a.life) a.l.visible = false; }
  }
}
