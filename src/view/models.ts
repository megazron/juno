// Which model file each character uses, its glow channels (tag -> channel, matching tools/art/build.py) and colours,
// and its ink-line width. The view drives each channel from game state (glow is information, DESIGN section 12).
export interface ModelDef { file: string; pbr?: boolean; channels: Record<string, number>; colors: Record<number, string>; outlineW: number; spec?: number; rim?: string; aura?: string; ps?: number; inner?: string;
  /** (step 6 review) base colour multiplier for a PBR model whose baked albedo reads too light under the step-6 light */ albedo?: number }
/** (step 3 style) heroes get a cool back light; each form has its own energy aura colour */
export const HERO_RIM = '#9dffc8';
export const MODELS: Record<string, ModelDef> = {
  human: { file: 'human', pbr: true, channels: { spindle: 1, notch: 2, accent: 3, eye: 4 }, colors: { 1: '#39ff88', 2: '#b6ff3a', 3: '#39ff88', 4: '#9dffc8' }, outlineW: 0.009, aura: '#39ff88' },
  // (step 4) the sapient redesign: glows are greens on black (channel tags kept, so the game drives them as before)
  // (quality reset) the strata build (tools/art/real/brawn_strata.py): channel 1 is the thread vein at his right wrist, 4 his eyes' glint
  brawn: { file: 'brawn', pbr: true, channels: { window: 1, thread: 1, door: 2, chimney: 3, seam: 4 }, colors: { 1: '#7dffb0', 2: '#ffcf6a', 3: '#ff8a3a', 4: '#ffb070' }, outlineW: 0.02, aura: '#ff8a3a', ps: 1.6, albedo: 0.85 },
  onetwo: { file: 'onetwo', pbr: true, channels: { knuckle: 1, mood: 2, eye: 3, fan: 4 }, colors: { 1: '#eef4ff', 2: '#8fc4ff', 3: '#9dffc8', 4: '#8fc4ff' }, outlineW: 0.011, aura: '#8fc4ff', spec: 0.6 },
  rush: { file: 'rush', pbr: true, channels: { core: 1, stripe: 2, eye: 3 }, colors: { 1: '#ffd84a', 2: '#ffd84a', 3: '#c8ffd8' }, outlineW: 0.011, aura: '#ffd84a', inner: '#ffb43a' },
  uturn: { file: 'uturn', pbr: true, channels: { tank: 1, pipe: 2, eye: 3, jet: 4 }, colors: { 1: '#e8a070', 2: '#ffb878', 3: '#9dffc8', 4: '#f0ece6' }, outlineW: 0.011, aura: '#e8a070' },
  hangtime: { file: 'hangtime', pbr: true, channels: { spots: 1, glue: 2, eye: 3 }, colors: { 1: '#ffc85a', 2: '#ffb43a', 3: '#9dffc8' }, outlineW: 0.01, aura: '#ffb43a' },
  airmail: { file: 'airmail', pbr: true, channels: { edge: 1, spark: 2, eye: 3 }, colors: { 1: '#c8e4ff', 2: '#eef6ff', 3: '#d8ffe6' }, outlineW: 0.01, aura: '#c8e4ff' },
  pintsize: { file: 'pintsize', pbr: true, channels: { orb: 1, bead: 2, eye: 3, tip: 4 }, colors: { 1: '#7fe8d8', 2: '#b6fff0', 3: '#d8ffe6', 4: '#e8fff8' }, outlineW: 0.011, aura: '#7fe8d8' },
  hound: { file: 'hound', pbr: true, channels: { edge: 1, eye: 2 }, colors: { 1: '#d8a84a', 2: '#ffb347' }, outlineW: 0.014, spec: 0.9 },
  varnisher: { file: 'varnisher', pbr: true, channels: { edge: 1, eye: 2, tank: 3, nozzle: 4 }, colors: { 1: '#c9a14a', 2: '#ffd27a', 3: '#c0303a', 4: '#ff5a3a' }, outlineW: 0.013 },
  shell: { file: 'shell', pbr: true, channels: { eye: 1, shield: 2, seam: 3 }, colors: { 1: '#d8fff4', 2: '#bfe8e2', 3: '#9fd8d0' }, outlineW: 0.013 },
  // (campaign, region-1 polish) the story's people and bosses, each their own model (tools/art/real/people.py)
  hakka: { file: 'hakka', pbr: true, channels: { window: 1, door: 2, chimney: 3, seam: 4 }, colors: { 1: '#ffae3a', 2: '#ffcf6a', 3: '#ff8a3a', 4: '#ffae3a' }, outlineW: 0.02, ps: 1.6, albedo: 0.7 },
  ixa: { file: 'ixa', pbr: true, channels: { knuckle: 1, mood: 2, eye: 3, fan: 4 }, colors: { 1: '#ffe0a0', 2: '#ffd27a', 3: '#ffe8c0', 4: '#ffd27a' }, outlineW: 0.011, spec: 0.6 },
  oreth: { file: 'oreth', pbr: true, channels: { tank: 1, pipe: 2, eye: 3, jet: 4 }, colors: { 1: '#9aff5a', 2: '#c08040', 3: '#e8ffe6', 4: '#ffe0a0' }, outlineW: 0.011 },
  ennis: { file: 'ennis', pbr: true, channels: { edge: 1, spark: 2, eye: 3 }, colors: { 1: '#9dd8ff', 2: '#9dd8ff', 3: '#d8f0ff' }, outlineW: 0.01 },
  sevh: { file: 'sevh', pbr: true, channels: { edge: 1, eye: 2, tank: 3, nozzle: 4 }, colors: { 1: '#f0c060', 2: '#ffe2a0', 3: '#c0303a', 4: '#ff5a3a' }, outlineW: 0.012 },
  corr: { file: 'corr', pbr: true, channels: { edge: 1, eye: 2, tank: 3, nozzle: 4 }, colors: { 1: '#e0b25a', 2: '#ffd27a', 3: '#c0303a', 4: '#ff5a3a' }, outlineW: 0.013 },
  alpha: { file: 'alpha', pbr: true, channels: { edge: 1, eye: 2 }, colors: { 1: '#ffcf60', 2: '#ff4a1a' }, outlineW: 0.014, spec: 0.9 },
  brack: { file: 'brack', pbr: true, channels: { eye: 1, shield: 2, seam: 3 }, colors: { 1: '#ffe0a0', 2: '#ffb02a', 3: '#ffb02a' }, outlineW: 0.013 },
  kite: { file: 'kite', pbr: true, channels: { eye: 1 }, colors: { 1: '#7af0e8' }, outlineW: 0.01, spec: 0.8 },
  // (campaign) a lacquered person: Juno's model, tinted to lacquer by main.ts
  statue: { file: 'human', pbr: true, channels: {}, colors: {}, outlineW: 0.009 },
};
