// The power book: every power of the 15 playable forms (21 each), one source for docs/POWERS.md
// (tools/gen_powers_md.ts writes it), the skill trees and the powers tests.
// Each line: slot | name | input | effect | frames startup/active/recovery | cost | cooldown | enemy reaction | traversal or puzzle use | VFX
// Slots: C1-C4 core powers on the four power buttons; V1-V4 charged or directional variants; A1-A2 aerial versions;
// E1-E2 combo enders and launchers; N1-N2 environmental interactions; K the counter; T the traversal skill;
// S1-S2 the two supers; M1-M3 mutations (skill-tree capstones that change a power).
// Inputs: P1..P4 = keyboard E R C V, pad B, RT+X, RT+Y, RT+B, four touch buttons. Guard = Q / LB. Trav = Ctrl / RT.
// Super = F / LT+RT at 5 Spark. "hold" = keep the button down; fwd/back/side = left stick relative to the target.

export type Slot = 'C1' | 'C2' | 'C3' | 'C4' | 'V1' | 'V2' | 'V3' | 'V4' | 'A1' | 'A2' | 'E1' | 'E2' | 'N1' | 'N2' | 'K' | 'T' | 'S1' | 'S2' | 'M1' | 'M2' | 'M3';
export const SLOTS: Slot[] = ['C1', 'C2', 'C3', 'C4', 'V1', 'V2', 'V3', 'V4', 'A1', 'A2', 'E1', 'E2', 'N1', 'N2', 'K', 'T', 'S1', 'S2', 'M1', 'M2', 'M3'];
export const SLOT_GROUP: Record<Slot, string> = {
  C1: 'core', C2: 'core', C3: 'core', C4: 'core', V1: 'variant', V2: 'variant', V3: 'variant', V4: 'variant',
  A1: 'aerial', A2: 'aerial', E1: 'ender', E2: 'ender', N1: 'environment', N2: 'environment', K: 'counter', T: 'traversal',
  S1: 'super', S2: 'super', M1: 'mutation', M2: 'mutation', M3: 'mutation',
};

/** Skill tree: three branches of four nodes per form, plus a capstone. Base kit (after the Kinship Trial): C1-C4, E1, K, T, S1. */
export interface Unlock { branch: 'base' | 'Might' | 'Reach' | 'Flow' | 'Capstone'; tier: number; knots: number }
const KNOTS = [0, 3, 5, 8, 12];
export const UNLOCK: Record<Slot, Unlock> = {
  C1: { branch: 'base', tier: 0, knots: 0 }, C2: { branch: 'base', tier: 0, knots: 0 }, C3: { branch: 'base', tier: 0, knots: 0 }, C4: { branch: 'base', tier: 0, knots: 0 },
  E1: { branch: 'base', tier: 0, knots: 0 }, K: { branch: 'base', tier: 0, knots: 0 }, T: { branch: 'base', tier: 0, knots: 0 }, S1: { branch: 'base', tier: 0, knots: 0 },
  V1: { branch: 'Might', tier: 1, knots: KNOTS[1] }, V4: { branch: 'Might', tier: 2, knots: KNOTS[2] }, E2: { branch: 'Might', tier: 3, knots: KNOTS[3] }, M1: { branch: 'Might', tier: 4, knots: KNOTS[4] },
  V2: { branch: 'Reach', tier: 1, knots: KNOTS[1] }, A1: { branch: 'Reach', tier: 2, knots: KNOTS[2] }, N1: { branch: 'Reach', tier: 3, knots: KNOTS[3] }, M2: { branch: 'Reach', tier: 4, knots: KNOTS[4] },
  V3: { branch: 'Flow', tier: 1, knots: KNOTS[1] }, A2: { branch: 'Flow', tier: 2, knots: KNOTS[2] }, N2: { branch: 'Flow', tier: 3, knots: KNOTS[3] }, M3: { branch: 'Flow', tier: 4, knots: KNOTS[4] },
  S2: { branch: 'Capstone', tier: 5, knots: 15 },
};

export interface Power {
  form: string; slot: Slot; name: string; input: string; effect: string;
  startup: number; active: number; recovery: number;
  /** active frames last while the button is held (active is 0 then) */
  hold: boolean;
  cost: string; cd: string; react: string; use: string; vfx: string;
}
export interface FormBook { id: string; name: string; fantasy: string; people: string; powers: Power[] }

const BOOK: FormBook[] = [];
function F(id: string, name: string, fantasy: string, people: string, text: string) {
  const powers: Power[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const p = line.split(' | ').map((s) => s.trim());
    if (p.length !== 10) throw new Error(`powerbook ${id}: ${p.length} fields in: ${line.slice(0, 60)}`);
    const [slot, pname, input, effect, frames, cost, cd, react, use, vfx] = p;
    const [s, a, r] = frames.split('/').map((x) => (x === 'hold' ? 0 : parseInt(x, 10)));
    if ([s, a, r].some((x) => Number.isNaN(x))) throw new Error(`powerbook ${id} ${slot}: bad frames ${frames}`);
    powers.push({ form: id, slot: slot as Slot, name: pname, input, effect, startup: s, active: a, recovery: r, hold: frames.includes('hold'), cost, cd, react, use, vfx });
  }
  BOOK.push({ id, name, fantasy, people, powers });
}

F('brawn', 'BRAWNSTONE', 'The brute: a walking fortress', 'Ttek mason (Hakka-Ru)', `
C1 | Fault Slam | P1 | both fists into the ground: an 8 m fault line launches what it passes and raises a stone wall at its end; aimed at a ledge it builds a ramp (12) | 16/4/24 | 1 Spark | 2.0 s | launched 3.2 m along the line | walls block lanes and wind; ramps reach ledges up to 4.2 m | a crack runs out lit green from below, the wall rises course by course
C2 | Masonry Hurl | P2 | tears a block out of the ground (or rips up its own wall: bigger) and throws it; it bursts on impact (16, wall block 24) | 20/2/18 | 0 | 2.5 s | heavy knock-back, wall-splat | knocks down hanging targets; a thrown block stays as a stepping block | torn-earth crater, tumbling block with a dust trail, a shatter burst
C3 | Fortress | hold P3 | plants as a wall: nothing from the front gets through, globs bounce back; held 1 s, release bursts (10 ring) | 8/30/14 | 0 | 1.0 s | shots reflected; burst pushes 3 m | holds pressure plates; stands against floodwater and gusts | stone plates lock over the front, mortar glow rises, a grit burst
C4 | Gate Charge | P4 | a shoulder-first charge with super armour: breaks rubble and walls, ploughs foes into the nearest wall (14) | 10/22/18 | 1 Spark | 2.5 s | ploughed, wall-splat | breaks rubble gates and cracked walls | a dust bow wave, flying brick chips
V1 | Deep Fault | hold P1 0.5 s | the fault runs 14 m and the wall stands 3 m tall; launches higher (16) | 26/4/26 | 1 Spark | 2.0 s | launched 4.5 m | a tall wall is a climbing block for Juno | a deeper, wider crack and a taller wall with lit arrow slits
V2 | Cornerstone | back+P2 | sets the torn block down as cover instead of throwing it; it lasts 20 s and staggers whatever runs into it | 14/2/14 | 0 | 2.5 s | stagger on contact | a movable block for plates and gaps (BRAWNSTONE can push it) | the block drops with a ground ring and a set-stone glow
V3 | Bulwark Step | fwd+hold P3 | Fortress that walks forward at 1.5 m/s and shoves everything ahead | 10/180/14 | 0 | 1.0 s | shoved, pinned to walls | pushes carts and crates along rails | front plates grind, sparks under the feet
V4 | Battering Ram | hold P4 0.6 s | a wound-up charge that breaks iron-banded gates and armour (22) | 36/24/22 | 2 Spark | 4.0 s | armour broken, wall-splat | breaks the banded gates that Gate Charge cannot | the bastions glow white-green, a shock cone at contact
A1 | Meteor Fist | air P1 | dives fist first; a crater and a ring of short fault cracks (14) | 10/6/24 | 1 Spark | 2.0 s | bounced, then knocked down | breaks floor hatches from above | a falling streak, a crater with spoked cracks
A2 | Drop Block | air P2 | throws a block down at 45 degrees; it bounces once (12, 8) | 12/2/16 | 0 | 2.5 s | ground bounce | drops a block onto a seesaw or plate from a height | a block with an ember trail, two dust rings
E1 | Fault Fan | L L P1 | three fault lines in a fan and three walls: a pen | 18/4/26 | 1 Spark | 2.0 s | three launches | pens a crowd for a Rethread | three cracks fanning, three walls rising in turn
E2 | Fresh-Brick Haymaker | P4 then H | after Gate Charge the arm swells with fresh brick: an armour-breaking haymaker (20) | 14/3/24 | 0 | none | armour broken, wall-splat | none | the forearm grows new courses of brick before the swing
N1 | Pillar Topple | P2 at a pillar or chimney stack | hugs it, rips it free and topples it: a bridge across a gap, or onto foes (26) | 30/8/30 | 0 | 6.0 s | crushed, knocked down | makes bridges from chimneys and pillars | the pillar's base cracks, a long fall and a dust plume
N2 | Rebuild | hold P3 on rubble or soil | sets rubble back into its body: 6% health a second; on a broken bridge it rebuilds the span | 6/hold/10 | 0 | 8.0 s | none | repairs broken bridges and stairs | Ttek apprentices carry glowing chunks and set them
K | Set in Stone | Guard within 8 f of a hit, then H | the hit lands on a raised stone palm; a palm strike buries the attacker to the knees (10) | 2/6/16 | 0 | none | set 1.5 s | none | a stone palm with a mortar flash, ground closing round the legs
T | Brick Stair | Trav on soil or rubble | three brick steps to 2.4 m; on a cliff, punched handholds | 8/6/8 | 0 | 1.0 s | none | stairs to ledges; handholds up cliffs | steps set in stop-motion courses
S1 | Demolition Day | Super | calls a tower down onto the foes ahead, then the Ttek set four walls round them (40) | 34/8/40 | 5 Spark | none | crushed, penned | clears a whole barricade | a tower falling out of the sky, four walls rising
S2 | Groundbreaking | hold Super | the arena floor rises in a stepped ziggurat with BRAWNSTONE on top; everything on the steps is launched and slides off; it drops back (34) | 30/40/40 | 5 Spark | none | launched, then slid off | none | the ground terraces upward in rings of brick, a final slam
M1 | Living Masonry | Might 4 (changes Fault Slam) | its walls are manned by Ttek apprentices who punch any foe next to them every 1 s (3) | 0/0/0 | none | none | small flinches | walls keep a lane clear | small figures in the wall's arrow slits
M2 | Mortar Shot | Reach 4 (changes Masonry Hurl) | the block splits into five fragments mid-air: a spread of bricks (5 x 6) | 0/0/0 | none | none | flinch on each | hits five switches at once | the block cracks open in the air into five glowing pieces
M3 | Crew Callback | Flow 4 (passive) | below 30% health the crew sets a stone shell that soaks the next 3 hits; once per 30 s | 0/0/0 | none | 30 s | none | none | apprentices pour out of the cracks and set a shell of blocks
`);

F('onetwo', '1-2', 'The boxer: every punch lands twice', "Stomat'ri duellist (Ixa Varr)", `
C1 | Counter Stance | P1 | a hit taken in the stance is banked and answered at once with a guard-breaking counter snap (12 + 6) | 3/50/10 | 1 Spark | 0.5 s | guard broken, staggered | stops a swinging hazard dead | a ring of hanging bubbles, the knuckles flash on the bank
C2 | Bubble Shot | P2 | a cavitation bubble flies 16 m, sticks to a foe or surface and waits (4); in the air it is a second jump | 6/2/12 | 0 | 0.5 s | flinch, bubble stuck | rings the gong; sticks to switches to set them off later | a glowing bubble with a refraction trail
C3 | Chain Pop | P3 | one clap: every waiting bubble bursts and sets off the bubbles near it (8 each) | 8/3/18 | 1 Spark | 2.0 s | popped up 0.6 m, ripple stagger | fires every bubbled switch at once (timed doors) | a ripple of rings jumping bubble to bubble
C4 | Bubble Barrage | P4 | 12 punches in a second, a bubble from every one, sprayed in a cone (2 + 1 per pop) | 8/36/20 | 1 Spark | 4.0 s | held in hitstun, pushed 4 m | shatters glass shutters | blurred fists, a cone of bubbles
V1 | Haymaker Bubble | hold P2 0.6 s | a person-sized bubble engulfs a foe, floats it 2 s, then pops (18) | 24/2/14 | 1 Spark | 2.0 s | floated helpless | floats a light crate up to a ledge | a big wobbling sphere with caustics
V2 | Skip Shot | fwd+P2 | the bubble skims the floor and bounces off up to 3 walls, popping on each foe it passes (6 each) | 8/2/12 | 0 | 1.0 s | tripped | reaches switches round corners | a skipping bubble with splash rings
V3 | Rope-a-Dope | back+P1 | steps back 2 m and leaves a decoy bubble that bursts when a foe steps in (10) | 4/10/10 | 0 | 2.0 s | lured, then popped up | lures a patrol off a door | a backstep blur and a pulsing bait bubble
V4 | Big Pop | hold P3 | holds the clap up to 1 s: each 0.25 s widens the bursts 25%; full charge stuns 1 s | 8/60/18 | 1 Spark | 2.0 s | stunned at full charge | bigger bursts cover wider switch groups | the bubbles swell and brighten before the clap
A1 | Hammerfall | air P4 | a downward cone of 8 punches; the bubbles rain onto the floor and pop (2 x 8 + pops) | 6/24/18 | 1 Spark | 4.0 s | pinned to the floor | none | a cone of falling bubbles, ripples on landing
A2 | Skypop | air P3 | pops every bubble; the shock lifts 1-2 2 m and spikes foes below it | 6/3/14 | 1 Spark | 2.0 s | spiked | reaches high ledges off its own shock | a ring of bursts under the feet
E1 | Rising Snap | L L P2 | a rising snap launches the foe with a bubble stuck on it (12, launcher) | 9/3/18 | 0 | 0.5 s | launched 3.2 m, bubble stuck | none | an upward club trail, a bubble rising with the foe
E2 | Title Bout | H H P3 | the third charged snap stuns and the clap pops all three hits' bubbles: a guard-breaking ender (24) | 12/4/26 | 1 Spark | 2.0 s | guard broken, launched | none | three bubbles in a row, the crest flares open
N1 | Glass Breaker | P2 at glass or a lacquer seal | the bubble's delayed pop shatters it from inside | 6/2/12 | 0 | 0.5 s | none | breaks lacquer seals and glass panels | the pane cracks from the inside out
N2 | Burrow Ambush | P1 on sand or mud | sinks in and comes up under the nearest foe with an uppercut snap (14) | 10/20/16 | 0 | 3.0 s | launched from below | crosses under fences on soft ground | a sand ripple travelling, a geyser of grit
K | Slip and Pop | Guard within 8 f of a hit | slips the hit sideways and leaves a bubble on the attacker's back that pops twice (6 + 6) | 2/8/12 | 0 | none | turned round, flinched twice | none | a sidestep blur, a bubble on the back
T | Wall Snap | Trav at a wall | punches the wall to launch off it: an extra wall-jump each wall | 4/4/8 | 0 | none | none | wall-jumps up shafts | a bubble burst on the wall, a ring of dust
S1 | Cavitation Storm | Super | a flurry that drags every foe near into a cloud of bubbles, then one clap pops them all (36) | 12/48/30 | 5 Spark | none | dragged in, launched | none | a dome of hanging bubbles, one white flash
S2 | Knockout Round | hold Super | a 10 m ring of bubbles closes round the strongest foe; 1-2 duels it alone for 4 s, every hit banks, the bell clap pays them all out (40+) | 16/240/30 | 5 Spark | none | locked in the ring, then launched | none | a ring of floating bubbles, a bell ring, rank tallies glowing
M1 | Twin Strike | Might 4 (changes every light) | every light leaves two bubbles, popping 10 f and 20 f later | 0/0/0 | none | none | extra flinch | none | two bubbles per punch, offset
M2 | Pressure Wave | Reach 4 (changes Chain Pop) | ripples jump 6 m between bubbles instead of 3 and carry stagger | 0/0/0 | none | none | stagger on every burst | links distant switches | longer arcs between bursts
M3 | Cool Head | Flow 4 (changes the overheat) | no overheat: the 6th Snap in a row turns the knuckles white-hot and the next hit burns | 0/0/0 | none | none | burning | none | white-hot knuckle plates
`);

F('rush', 'RUSH HOUR', 'The speedster: the faster it goes, the harder it gets', 'Rheolite relay runner (Kesh)', `
C1 | Blitz Dash | P1 | a dash straight through the foes; an afterimage stays behind each one and strikes it from behind (6 + 6) | 3/14/8 | 0 | 0.75 s | struck from behind (ignores front guards) | crosses a closing door | a glass streak, green afterimages
C2 | Cyclone | P2 | runs a ring so fast it becomes a twister: foes dragged in, lifted, thrown out (4 x 6) | 6/50/16 | 1 Spark | 4.0 s | lifted, thrown 6 m | spins up dust to reveal floor seams | a ring of afterimages, a funnel of grit
C3 | Overclock | P3 | for 4 s the world runs at 30% and RUSH HOUR does not | 4/2/10 | 1 Spark + 6 s Warmth | 10 s | slowed to 30% | beats timed gates and falling debris | the world desaturates, its heart shard burns white
C4 | Goo / Glass | P4 | glass: half damage, no flinch, armour-cracking hits, a little slower; goo: dodges pour through foes | 2/4/8 | 0 | 0.5 s | glass hits crack coats | goo pours through grates | the body sets into smoked glass or slumps to goo
V1 | Long Haul | hold P1 | a 24 m dash; each afterimage stays 2 s and strikes twice (6 x 3) | 6/24/10 | 1 Spark | 1.5 s | struck from behind twice | crosses long gaps on a run-up | a longer streak, afterimages that flicker twice
V2 | Back Lap | back+P1 | dashes back through the foe and out again; afterimages hit front and back (6 + 6 + 6) | 3/18/10 | 0 | 1.0 s | spun round | none | a looping streak round the foe
V3 | Riptide | back+P2 | the ring runs the other way: foes are flung outward 8 m into walls instead of lifted (10) | 6/40/16 | 1 Spark | 4.0 s | wall-splat | clears a crowd off a plate | an outward spiral of droplets
V4 | Setting Point | hold P4 | slumps into a goo pool 3 m wide that sets hard on release, sticking the foes in it (set 2 s) | 4/90/10 | 1 Spark | 5.0 s | set solid | sets a mud path across soft ground | goo spreading, then a crackle of glass setting
A1 | Air Blitz | air P1 | a diagonal dash down through foes; the landing splashes set mud (8 + trap) | 3/12/12 | 0 | 1.0 s | struck, then set in mud | none | a downward streak, a splash that hardens
A2 | Needle Spin | air P2 | spins in the air flinging 8 droplets that harden into needles (2 each) | 4/12/12 | 0 | 2.0 s | flinch per needle | pops balloons and cuts banners | a ring of droplets turning to glass needles
E1 | Flurry Blitz | L L P1 | Blitz Dash out of the string; Light after it continues the flurry | 3/14/8 | 0 | 0.75 s | struck from behind | none | the string's last fist leaves an afterimage
E2 | Relay Handoff | L L L L P3 | the 5th flurry hit hands the foe to an afterimage that runs a lap with it and slams it (22) | 6/40/20 | 1 Spark | 3.0 s | carried, slammed | none | a relay afterimage carrying the foe, a sash streaming
N1 | Seep | goo P4 at a grate or gap | pours through grates, under doors and through pipes | 4/30/6 | 0 | none | none | gets past grates and under doors | goo draining through bars, re-forming
N2 | Spin Turbine | P2 at a turbine or mill | runs rings round it until it spins: powers gates and lifts for 20 s | 6/90/16 | 0 | 4.0 s | none | powers mills, turbines and dynamo gates | sparks from the axle, afterimage ring
K | Set | Guard within 8 f of a hit | sets glass at once: the hit cracks off, the attacker staggers and its next 2 s of hits bounce | 1/6/10 | 0 | none | staggered, hits bounce | none | a crackle of glass across the body
T | Water Sprint | Trav at sprint | runs on water and up the run walls while at speed | 0/hold/0 | 0 | none | none | crosses channels and the bay; climbs run walls | a wake of hardening droplets
S1 | Gridlock | Super | rings the arena until the floor is its own fluid, stops dead, and everything sets (36) | 50/6/30 | 5 Spark | none | set solid 3 s | none | rings of afterimages, the floor turns glassy, one crack of setting
S2 | Rush Hour | hold Super | six afterimage runners lap and cross the arena for 4 s; every crossing strikes each foe (2 per crossing, about 40) | 12/240/30 | 5 Spark | none | struck from every side | none | six green streaks weaving, crossing flashes
M1 | Momentum Bank | Might 4 (passive) | damage rises with speed, up to +60% at full sprint | 0/0/0 | none | none | none | none | the heart shard flares in steps
M2 | Relay Chain | Reach 4 (changes Blitz Dash) | each afterimage runs on to the next nearest foe, up to 4 | 0/0/0 | none | none | struck from behind | none | afterimages that run off in chains
M3 | Never Stop | Flow 4 (passive) | above sprint speed, Warmth does not drain | 0/0/0 | none | none | none | none | the relay tokens glow while running
`);

F('uturn', 'U-TURN', 'The steam cannon that fights backwards', 'Brachin alchemist-gunner (Guildmaster Oreth)', `
C1 | Steam Cannon | P1 | turns its back and fires the loaded reagent: a heavy shot (14) | 10/2/16 | 0 | 0.67 s | knock-back 5 m plus the reagent | fires steam into valves | a bell-mouth flash, a reagent-coloured plume
C2 | Flask Lob | P2 | lobs a flask that bursts into a pool: foam freezes, tar slows, steam burns (6 + pool) | 12/1/14 | 1 Spark | 3.0 s | frozen, slowed or burning | foam on water floats as a raft | a spinning vial, a splash that sets into a pool
C3 | Back-Jet Dash | P3 | both barrels fire backwards: it shoots forward and scalds whatever is behind (8); in the air three jet hops | 3/12/10 | 0 | 0.83 s | scalded | crosses gaps | twin steam jets, smoke rings
C4 | Mix | P4 | cycles the reagent: steam (burns), foam (freezes, floats), tar (slows) | 2/3/6 | 0 | 0.2 s | none | picks the reagent a puzzle needs | the tanks swirl to a new colour
V1 | Overpressure | hold P1 1 s | a blast that pierces 3 foes and throws them 10 m; adds 3 heat (22) | 70/2/20 | 0 | 1.5 s | pierced, thrown 10 m | blows open stuck shutters | the U glows hot, a long white plume
V2 | Cluster Lob | fwd+P2 | three small flasks in a line, three pools (4 x 3 + pools) | 14/1/16 | 1 Spark | 3.0 s | as the reagent | lays a foam stepping line across water | three vials in an arc
V3 | Afterburner | hold P3 | a steady back-jet: flies forward low for 1.5 s leaving a scalding trail (2 per 0.1 s) | 3/90/12 | 0 | 2.0 s | scalded | long low jumps over water | a long steam trail and heat haze
V4 | Cocktail | hold P4 | mixes two reagents for the next shot: foam + tar = glue tar (holds 3 s), steam + foam = boiling froth (burns and freezes), steam + tar = smoke tar (blinds 2 s) | 6/20/8 | 1 Spark | 4.0 s | as the mix | mixes open recipe locks | the tanks swirl in two colours
A1 | Mortar Drop | air P1 | fires straight down: a steam pillar under it, a 0.5 s hover (12) | 6/30/16 | 0 | 1.5 s | ground bounce | lifts U-TURN to a higher ledge | a steam pillar, a hovering crouch
A2 | Ring Hops | air P3 | three hops, each leaving a steam ring that hits what passes through it (3 each) | 3/36/10 | 0 | 1.5 s | flinch | crosses wide gaps | smoke-ring halos hanging in the air
E1 | Turnabout | L L P1 | gauntlet jabs into a turn and a point-blank cannon shot (16) | 10/2/18 | 0 | 0.67 s | knock-back 6 m | none | the spin of the turn, a point-blank plume
E2 | Boil Over | L L H then P2 | the jet launcher lifts the foe and a foam flask freezes it in the air (14 + freeze) | 12/4/20 | 1 Spark | 3.0 s | frozen in the air | none | the foe hangs in a foam shell, the shell crackles
N1 | Valve Shot | P1 at a steam valve or pipe | pressurises machines: opens steam gates, lifts pistons for 15 s | 10/2/16 | 0 | 1.0 s | none | opens steam gates and lifts | the valve wheel spins, pipes rattle and vent
N2 | Foam Raft | foam P2 on water | the pool floats as a raft for 20 s that any form can ride | 12/1/14 | 1 Spark | 3.0 s | none | crosses channels and floods | a foam raft bobbing, a wake
K | Turn Back | Guard within 8 f of a hit | spins its boiler into the hit and vents a scald burst behind it (10) | 2/8/14 | 0 | none | scalded, pushed 3 m | none | the boiler takes the hit with a clang, a white vent
T | Jet Hop | Trav | a rocket hop 4 m up; three in the air | 3/10/8 | 0 | none | none | climbs ledges and crosses gaps | smoke rings
S1 | Full Boil | Super | spins like a steam sprinkler, rockets up and comes down tail first (36) | 10/70/30 | 5 Spark | none | scalded, launched | none | a spinning steam disc, a column, a scalding slam
S2 | Grand Reaction | hold Super | pours all three reagents in a 10 m pool and sets it off: foam rises, tar locks, a steam geyser launches everything (34) | 20/60/30 | 5 Spark | none | locked, then launched | none | a three-colour pool, a rising froth, a geyser
M1 | Red Heat | Might 4 (changes heat) | heat no longer vents the boiler; at 5 heat every shot is superheated (+50%) | 0/0/0 | none | none | burning on every shot | none | the U glows cherry-green
M2 | Long Barrels | Reach 4 (changes Steam Cannon, Flask Lob) | the cannon reaches 22 m and the flask bursts twice | 0/0/0 | none | none | none | longer shots for valves | longer plumes, a second splash
M3 | Self-Brew | Flow 4 (passive) | standing in a status pool loads that reagent and refunds 1 s Warmth | 0/0/0 | none | none | none | none | vapour drawn up into the tanks
`);

F('hangtime', 'HANGTIME', 'The swinger: glue lines across the city', 'Peripatan line-dancer (Line-elder Siss)', `
C1 | Glue Line | P1 | a glue line to a foe 13 m away and a yank: it flies in and up, ready to juggle (6) | 7/2/14 | 0 | 0.83 s | pulled in and up | pulls levers and crates | a zig-zag line setting hard, beads running
C2 | Tie Together | P2 | glues the two nearest foes to each other and yanks: they crash together; one foe goes into the wall (10 + 10) | 10/2/16 | 1 Spark | 3.0 s | tied, crashed | ties a door shut on a patrol | two lines meeting, a sticky splat
C3 | Web Trap | P3 | lobs a net of glue on the floor: the next three foes to step in stick fast | 9/1/14 | 0 | 3.3 s | glued 2.5 s | holds a pressure plate down with a stuck foe | a net unfolding in the air, glistening
C4 | Glue Armour | P4 | a hardened glue coat for 5 s: half damage, and whoever hits it sticks | 6/2/10 | 1 Spark | 12 s | attackers glued | walks through a spray of lacquer unharmed | a glassy coat with trapped beads of light
V1 | Reel Slam | hold P1 | the line holds; release slams the foe into the floor (14, spike) | 7/60/18 | 0 | 1.0 s | spiked | drags a crate down from a shelf | a taut line, a ground ring
V2 | Zip | fwd+P1 with no foe | yanks itself to a surface 13 m away and clings | 6/12/8 | 0 | 0.5 s | none | crosses gaps, reaches walls | a line and a body pulled taut along it
V3 | Tripwire | back+P3 | strings a knee-high line between two points: it trips whatever crosses, 6 times | 10/2/12 | 0 | 4.0 s | tripped | holds a corridor | a line glinting at knee height
V4 | Bead Armour | hold P4 | glue armour set with glass beads: attackers also take 4 back per hit | 10/2/10 | 2 Spark | 12 s | glued, cut | none | a beaded glassy coat
A1 | Plumb Line | air P1 | fires a line straight down and reels hard into a slam ring (12) | 5/10/16 | 0 | 1.5 s | knocked down | drops fast to a floor | a line straight down, a ring on impact
A2 | Trapeze Toss | air P2 | lines a juggled foe and swings it round into the others (12, then 8 to each it hits) | 8/30/16 | 1 Spark | 3.0 s | swung, crashed | none | a foe on a line in a full circle
E1 | Yank Launcher | L L P1 | the string's line pulls the foe into a launching uppercut (10, launcher) | 7/2/18 | 0 | 0.83 s | launched 3.2 m | none | a line and an upward arc
E2 | Bola | L L L P2 | cocoons the foe and spins it like a bola into the nearest group (18 + 8 each) | 14/30/20 | 1 Spark | 3.0 s | cocooned, thrown | none | a cocoon spinning on a line
N1 | Lever Pull | P1 at a lever or crate | pulls switches, drags crates 13 m | 7/2/14 | 0 | 0.83 s | none | pulls far levers, drags crates onto plates | the line snaps on, the object slides
N2 | Line Bridge | P3 between two posts | a taut glue line across a gap that Juno and any form can walk for 20 s | 10/2/12 | 0 | 6.0 s | none | crosses gaps for the slower forms | a line pulled tight, beads strung along it
K | Sticky Parry | Guard within 8 f of a hit | glues the attacking limb to its bracer and throws the foe over its shoulder (10) | 2/10/14 | 0 | none | thrown, knocked down | none | a glue splat on the bracer, a throw arc
T | Swing | Trav or jump twice near hooks | swings from hooks and building edges | 0/hold/0 | 0 | none | none | swing lines across the city | a line, a trapeze flick off at the top
S1 | Hammock | Super | lines criss-cross the arena, catch every foe and reel them into one sticky ball (34) | 14/60/30 | 5 Spark | none | balled up | none | a lattice of lines, a ball forming
S2 | Canopy | hold Super | weaves a glue roof 6 m up; HANGTIME hangs from it and reels foes up one by one and drops them (12 each) | 16/240/30 | 5 Spark | none | reeled up, dropped | none | a glittering roof of lines, foes hanging
M1 | Setting Glue | Might 4 (changes glue) | glued foes take +30% from heavy hits, which shatter them free | 0/0/0 | none | none | shattered free | none | glue turns glassy and cracks
M2 | Long Gland | Reach 4 (changes Glue Line) | 20 m and it can catch 2 foes | 0/0/0 | none | none | none | longer pulls | a forked line
M3 | Line Dancer | Flow 4 (passive) | every swing release refunds 0.5 s Warmth and makes the next hit a launcher | 0/0/0 | none | none | launched | none | the beads light in a run on release
`);

F('airmail', 'AIRMAIL', 'The flyer: sails the wind', 'Velai sky courier (Saro)', `
C1 | Gust | P1 | a blast of wind in a cone: foes fly back into walls, globs blow back (4 + wall 8) | 8/6/14 | 0 | 0.67 s | blown back, wall-splat | spins wind vanes; clears smoke | wind streaks in a cone, dust lifted
C2 | Dive Bomb | P2 | climbs from the ground and dives onto the target: the impact launches everything near (14) | 12/30/16 | 0 | 2.5 s | launched | none | a climbing arc, a diving streak, a ring of air
C3 | Sky Carry | P3 | grabs a foe and flies off with it; press again to drop it from the height (falls hurt) | 6/4/10 | 0 | 3.0 s | carried, dropped | carries a crate to a high plate | sail edges filling, the foe dangling
C4 | Updraft | P4 | a column of rising wind: foes float helpless for 3 s; AIRMAIL rides it up | 10/2/12 | 1 Spark | 5.0 s | floating helpless | lifts AIRMAIL and light objects | a spiral column with leaves rising
V1 | Gale Push | hold P1 | a steady gust for 2 s along a 14 m lane: shoves foes and boxes | 8/120/14 | 0 | 2.0 s | shoved 14 m | pushes boats and crates along lanes | long streaks in a corridor
V2 | Crosswind | side+P1 | a sideways gust that knocks foes off ledges and into water (6) | 8/6/14 | 0 | 1.0 s | knocked sideways | knocks foes off plates | a side sweep of streaks
V3 | High Delivery | hold P3 | climbs to 8 m before the drop; the drop splats (16) | 6/90/10 | 0 | 4.0 s | carried, splat | carries things higher | a long climb, a vertical drop line
V4 | Wind Wall | hold P4 | the updraft as a wall: shots deflect upward and foes cannot pass for 4 s | 10/240/12 | 1 Spark | 6.0 s | blocked | holds back spray and smoke | a curtain of upward streaks
A1 | Tack | air P1 | a zig-zag dash into the wind, hitting what it passes (5) | 3/14/8 | 0 | 0.5 s | flinch | flies upwind | a zig-zag streak, sail flare
A2 | Downburst | air P3 | a column of air slams down from AIRMAIL, flattening everything under it (12) | 7/3/16 | 0 | 2.0 s | knocked down | presses floor plates from the air | a downward cone of streaks, a ground ring
E1 | Mantle Launcher | L H | flips the mantle into an updraft that launches (8, launcher) | 9/4/18 | 0 | none | launched 3.2 m | none | the mantle flaring up, a small updraft
E2 | Special Delivery | air L L P1 | wraps the juggled foe in wind and posts it to the nearest wall (18) | 8/20/18 | 1 Spark | 2.0 s | wall-splat | none | a wind parcel, a seal flash on impact
N1 | Wind Vane | P1 at a vane, sail or mill | powers it for 20 s: opens wind gates, turns mills | 8/6/14 | 0 | 0.67 s | none | powers vanes, clears fog and spores | the vane spins up, streaks wrap it
N2 | Thermal Ride | P4 over a chimney or vent | rides the heat 20 m up | 10/2/12 | 0 | 5.0 s | none | reaches rooftops and high ledges | heat shimmer, a spiral of streaks
K | Becalm | Guard within 8 f of a hit | steals the wind from the swing: the attacker stumbles in still air and a mantle slap follows (8) | 2/8/14 | 0 | none | stumbled, flinch | none | streaks sucked out of the swing, a still pocket
T | Flight | hold Jump | real flight; in still air it glides down | 0/hold/0 | 0 | none | none | long-distance travel, the wind lanes | sail edges filling, streamers
S1 | Tornado | Super | a tornado walks forward, swallows every foe near and flings them out (36) | 16/150/30 | 5 Spark | none | lifted, flung | none | a funnel of streaks and debris
S2 | Gale Lane | hold Super | a 40 m wind corridor: AIRMAIL and allies ride it at triple speed, foes are blown away (10 each) | 16/300/20 | 5 Spark | none | blown out of the lane | crosses a whole district fast | a corridor of streaks with route marks
M1 | Hard Wind | Might 4 (changes Gust) | wall-splats deal double and the gust carries debris that hits | 0/0/0 | none | none | wall-splat | none | grit and scraps in the cone
M2 | Long Route | Reach 4 (changes flight, Sky Carry) | unlimited flight in wind lanes; Sky Carry holds 2 foes | 0/0/0 | none | none | none | longer flights | brighter sail edges
M3 | Tailwind | Flow 4 (passive) | AIRMAIL and an ally in its wake move 20% faster; each wall-splat refunds 0.5 s Warmth | 0/0/0 | none | none | none | none | a wake of streaks behind it
`);

F('fortify', '4TIFY', 'The builder: a castle in one second', 'Lumm artisan (Tiv)', `
C1 | Grow Stair | P1 | grows an aimed stepped ramp or bridge up to 12 m; foes on its path are lifted and slid off (6) | 10/6/14 | 0 | 2.0 s | lifted, slid off | reaches ledges, bridges gaps | crystals stepping up in stop-motion with chimes
C2 | Rampart | P2 | a waist-high crystal wall 4 m wide (300 health) that blocks shots; shots split into prism sparks | 8/2/12 | 0 | 3.0 s | blocked, must go round | cover; blocks lacquer spray; dams a water channel | the wall snaps up along square-spiral seams
C3 | Cage | P3 | grows a crystal box round a foe for 3 s; a heavy hit shatters it for 1.5x | 12/2/16 | 1 Spark | 4.0 s | caged, helpless | a caged foe is a weight for plates | a box growing in steps, rainbow sheen
C4 | Shard Shed | P4 | throws three shell plates in a fan (5 each, cracks armour) | 9/3/14 | 0 | 1.0 s | flinch, coat cracked | cuts ropes and banners | spinning bismuth plates
V1 | Grand Stair | hold P1 | a 20 m bridge or a 6 m tower stair | 20/10/16 | 1 Spark | 4.0 s | lifted, slid off | crosses wide gaps, climbs walls | a long chain of crystal steps
V2 | Spike Rampart | fwd+P2 | the wall grows outward as a row of spikes that launch (10) | 10/4/14 | 0 | 3.0 s | launched | none | spikes racing out of the ground
V3 | Long Cage | hold P3 | one long box round up to 3 foes in a line | 16/2/18 | 2 Spark | 6.0 s | caged | weights three plates at once | a long box growing along the line
V4 | Shard Rain | hold P4 | the plates go up and fall in a 5 m circle (12 in all) | 16/20/14 | 0 | 2.0 s | flinch, knocked down | breaks a ring of seed pods | plates rising, then a glittering rain
A1 | Drop Tower | air P1 | grows a pillar under itself mid-air, launching what it rises under; 4TIFY perches on top (10) | 6/8/12 | 0 | 2.0 s | launched | a perch to reach high ledges | a pillar shooting up, a ring of shards
A2 | Plate Glide | air P4 | rides a shell plate down and forward like a board | 4/hold/8 | 0 | 1.0 s | none | glides across gaps | a glowing plate with a sparkle trail
E1 | Cage and Crack | L L P3 | cages the foe, then cracks the cage: a launcher (18) | 14/4/20 | 1 Spark | 4.0 s | launched 3.2 m | none | a box forming then bursting upward
E2 | Keystone | L L H then P1 | a stair arches over the foe and collapses on it (20) | 16/6/22 | 1 Spark | 3.0 s | crushed, knocked down | none | an arch growing over, then a cascade of crystal
N1 | Seed Socket | P1 at a crystal socket | grows a lift or a door-wedge from the socket for 30 s | 10/6/14 | 0 | 2.0 s | none | lifts and wedged doors | the socket blooms into a column
N2 | Prop Up | P2 under a sagging roof or falling slab | the rampart grows up as a pillar and holds it | 8/2/12 | 0 | 3.0 s | none | holds collapsing ceilings, props ramps | a crystal pillar climbing to meet the slab
K | Sheen | Guard within 8 f of a hit | ducks into the shell; a rainbow dazzle blinds the attacker 1.5 s | 1/10/10 | 0 | none | blinded | none | a rainbow flare off the shell
T | Builder's Step | Trav | a 3-step crystal stair on any surface; slides on its shell downhill | 6/6/8 | 0 | 1.0 s | none | stairs anywhere | small crystal steps, chimes
S1 | Hopper City | Super | a field of crystal towers grows in a second and launches every foe upward (34) | 20/30/30 | 5 Spark | none | launched | none | towers bursting up in a grid
S2 | Open House | hold Super | builds a refuge dome over Juno and allies: heals 30%, pushes foes out, then bursts outward as shards (24) | 20/240/30 | 5 Spark | none | pushed out, then shredded | shelters allies from a set piece hazard | a faceted dome, then a burst
M1 | Load-Bearing | Might 4 (changes structures) | stairs and walls hurt as they grow (8); a caged foe bursts for area damage when it breaks | 0/0/0 | none | none | knocked down | none | sharper crystal edges, a shard burst
M2 | Long Span | Reach 4 (changes Grow Stair) | 24 m, and it can fork into a Y | 0/0/0 | none | none | none | bridges two ledges at once | a forking bridge
M3 | Guest Gift | Flow 4 (passive) | an ally inside any 4TIFY structure regains Spark; structures last twice as long | 0/0/0 | none | none | none | longer bridges for co-op | a warm glow inside structures
`);

F('loophole', 'LOOPHOLE', 'Living lightning ring that goes through anything', 'Ohmn storm-singer (Vae)', `
C1 | Thread the Needle | P1 | a 12 m dash through foes, shocking each (8), and through bars, grates and gaps | 4/12/10 | 0 | 0.8 s | shocked, stunned 0.5 s | passes barred gates and cage bars | the ring stretches into a streak, ghost rings left behind
C2 | Pinch | P2 | collapses into a lightning spear thrust 6 m that pierces (16) | 10/3/16 | 0 | 1.5 s | pierced, knocked back | spears switches through slots | the ring pinches to a white line
C3 | Flux Rope | P3 | lashes a loop round a foe 8 m away and slams it (12) | 8/4/16 | 0 | 2.0 s | lassoed, slammed | hooks metal crates | a violet loop crackling
C4 | Heart Charge | P4 | charges the iron heart from metal near it: the next 3 hits chain to a second foe (6 s) | 6/2/10 | 1 Spark | 8.0 s | chain shocks | powers dead circuits for 10 s | the heart glows blue-hot, arcs to metal
V1 | Long Needle | hold P1 | a 24 m dash that ricochets once off metal (8 + 8) | 8/20/10 | 1 Spark | 1.5 s | shocked twice | reaches far switches round a metal corner | a streak with a bright bounce
V2 | Spear Volley | hold P2 | three spears in a fan (10 each) | 18/6/18 | 1 Spark | 2.0 s | pierced | hits three switches | three white lines
V3 | Loop Snare | back+P3 | leaves a ring on the floor that snaps shut on the next foe (stun 2 s) | 8/2/12 | 0 | 3.0 s | snared, stunned | holds a patrol off a door | a faint ring on the floor, a snap
V4 | Grounding Pulse | hold P4 | discharges in a 4 m ring (14); drones in the ring drop | 14/4/16 | 1 Spark | 6.0 s | shocked; drones fall | shorts a field of panels | a ring of arcs to the floor
A1 | Wheel Drop | air P1 | turns upright like a wheel and comes down rolling (14) | 6/8/16 | 0 | 1.5 s | knocked down | none | a vertical spinning ring, a spark trail
A2 | Arc Hop | air P2 | zaps to the nearest metal point within 8 m | 2/6/8 | 0 | 0.8 s | none | crosses gaps between metal posts | a bolt from ring to post
E1 | Reconnect | L L P3 | splits into two hoops that snap back together through the foe (20, launcher) | 12/6/20 | 0 | 1.5 s | launched 3.2 m | none | two rings crossing in a flash
E2 | Spear Lift | L L P2 | a rising pinch that launches (14, launcher) | 9/3/18 | 0 | 1.5 s | launched 3.5 m | none | an upward spear crack
N1 | Short Circuit | P4 at a Halcyon panel | overloads it: doors open, turrets off for 8 s | 6/2/10 | 0 | 4.0 s | turrets off | opens powered doors | the panel arcs and blows
N2 | Magnet Pull | P3 at a metal object | pulls metal plates and crates to it | 8/30/16 | 0 | 2.0 s | none | brings metal crates to plates | arcs pulling the object
K | Ground Out | Guard within 8 f of a hit | the hit passes through the hole in the ring; the attacker is shocked (stun 1 s, 6) | 1/8/10 | 0 | none | shocked | none | the attacker's arm through the ring, a crack
T | Rail Ride | Trav near rails or cables | rides rails and cables at speed; skims water (but loses power) | 0/hold/0 | 0 | none | none | rails, cables, gaps | sparks along the rail
S1 | Prominence | Super | stretches into a huge arc over the foes and snaps down (36) | 20/20/30 | 5 Spark | none | shocked, knocked down | none | a giant arc in the sky
S2 | Storm Song | hold Super | sings up a storm cell: 8 strikes on foes over 3 s; every metal object arcs (8 each) | 20/180/30 | 5 Spark | none | struck, stunned | powers every circuit in range | a storm cloud forming, forked bolts
M1 | Superconductor | Might 4 (changes chains) | chain shocks jump 3 times | 0/0/0 | none | none | chain shocks | none | longer forked arcs
M2 | Through and Through | Reach 4 (changes Thread the Needle) | the dash passes through walls up to 1 m | 0/0/0 | none | none | none | shortcuts through thin walls | a ring sliding through brick
M3 | Recharge | Flow 4 (passive) | each shock refunds 0.2 s Warmth; on metal it regains Spark slowly | 0/0/0 | none | none | none | none | small arcs from metal to heart
`);

F('hallpass', 'HALLPASS', 'The ghost: walks through walls', 'Veilen warden (Warden Pale)', `
C1 | Phase | P1 | the cloak flips inside out: intangible for 2 s, through walls up to 1.5 m; leaving a wall it strikes (10) | 2/120/10 | 0 | 3.0 s | loses track | walks through thin walls and doors | the cloak inverts, the wall ripples like water
C2 | Glow Cloud | P2 | a sticky luminous cloud 4 m wide: foes inside blinded and slowed 50% for 3 s | 10/2/14 | 1 Spark | 5.0 s | blinded, slowed | lights dark rooms, shows hidden paths | a cyan mist that clings
C3 | Filament Lash | P3 | a filament strike 8 m that pulls a foe through a wall to it (10) | 9/3/16 | 0 | 1.5 s | pulled through | grabs keys and items through bars | two trailing strands lash out
C4 | Fright | P4 | looms huge, eyes flaring: foes within 6 m flee for 2 s; robots shut down 1 s | 12/4/18 | 1 Spark | 8.0 s | fear: flee | clears guards off a door | the cloak balloons, the eyes flare, mood lights red
V1 | Long Phase | hold P1 | stays phased up to 4 s (costs 2 s Warmth a second past 2 s) | 2/240/10 | Warmth | 3.0 s | loses track | thick walls with a run-up | a deeper inversion, ripples spreading
V2 | Phase Strike | fwd+P1 | dashes through a foe phased; it takes a chill hit from inside that ignores armour (14) | 4/10/12 | 0 | 2.0 s | chilled, staggered | none | a dash through the body, frost on the foe
V3 | Cloud Trail | hold P2 | drifts leaving a trail of glow cloud for 2 s | 10/120/14 | 1 Spark | 6.0 s | blinded | marks a path | a cyan ribbon of mist
V4 | Lights Out | hold P4 | douses lights within 10 m for 6 s; in the dark HALLPASS hits double | 14/4/18 | 1 Spark | 10 s | lose sight | passes searchlights and cameras | lights flicker out, only its eyes and spots glow
A1 | Cloak Dive | air P1 | a spiralling cloak dive (14) | 8/10/16 | 0 | 1.5 s | knocked down | none | a spiral of cloak strands, a ripple on landing
A2 | Drift | air P2 | a slow fall, phased, carried on any breeze | 2/hold/6 | 0 | 1.0 s | none | crosses gaps slowly, drops through floors | the cloak spread like a bell
E1 | Cloak Billow | L L H | the cloak billows up: a launcher (10) | 10/4/18 | 0 | none | launched 3.2 m | none | the cloak flaring upward
E2 | Wrap and Glow | L L P3 | wraps the foe in the cloak and bursts light in it (18) | 12/12/20 | 1 Spark | 3.0 s | blinded, knocked down | none | a wrapped shape glowing from inside
N1 | Sense Through | P3 at a wall | shows foes and switches behind walls for 6 s | 6/2/8 | 0 | 4.0 s | none | finds hidden switches and routes | filaments touching the wall, outlines through it
N2 | Floor Sink | P1 on a floor | phases down one storey | 4/30/8 | 0 | 3.0 s | none | drops into locked rooms below | sinking through the floor, the floor rippling
K | Inside Out | Guard within 8 f of a hit | a phase parry: the hit passes through and HALLPASS is behind the attacker | 1/10/8 | 0 | none | whiffed, turned | none | the cloak flips, a ripple where it stood
T | Cloak Glide | Trav | glides and floats over gaps | 0/hold/0 | 0 | none | none | glides across gaps | the cloak spread, trailing strands
S1 | Deep End | Super | the area goes dark but for its lights; it strikes every foe from anywhere, through anything (34) | 20/120/30 | 5 Spark | none | struck from every side | none | darkness with cyan eyes in every wall
S2 | Hall Monitor | hold Super | every wall within 15 m grows HALLPASS arms that grab and slam the foes near them (16 each) | 20/180/30 | 5 Spark | none | grabbed, slammed | none | pale arms reaching out of brick
M1 | Cold Touch | Might 4 (changes phase strikes) | phase strikes lock the foe stiff for 1 s | 0/0/0 | none | none | set 1 s | none | frost across the foe
M2 | Wide Walls | Reach 4 (changes Phase) | passes walls up to 4 m | 0/0/0 | none | none | none | thick walls | longer ripples
M3 | Good Manners | Flow 4 (passive) | knocking first (Guard twice at a wall) gives 3 s unseen on the far side | 0/0/0 | none | none | unseen | stealth past rooms | a soft knock ring on the wall
`);

F('grounded', 'GROUNDED', 'The gravity one: pins you to the floor', 'Nautari astronomer (Quill)', `
C1 | Ground | P1 | marks a foe super-heavy for 5 s: it cannot jump, fly or dodge; flyers fall out of the sky (6) | 8/2/14 | 0 | 2.0 s | pinned in a crater | pulls drones down; makes a light crate heavy for a plate | a purple ring over the foe, a cracked crater
C2 | Pull | P2 | a gravity well 10 m away drags foes and loose objects together for 2 s (4 per 0.5 s) | 12/120/16 | 1 Spark | 6.0 s | dragged, clumped | gathers debris to fill a gap | a lensing swirl, gravel orbiting
C3 | Ballast | P3 | toggles heavy (no knock-back, slams, sinks in water) or light (floats, jumps 3x) | 3/2/6 | 0 | 0.5 s | none | sinks to walk river beds; floats up shafts | chambers lighting or dimming
C4 | Siphon Jet | P4 | a jet dash 8 m that rams (10) | 4/10/12 | 0 | 1.0 s | knocked aside | crosses gaps; fast in water | a water-and-air jet cone
V1 | Heavy Ground | hold P1 | grounds everything within 5 m of the target | 16/2/16 | 1 Spark | 4.0 s | all pinned | weighs a whole lift down | a wide crater, several rings
V2 | Repel | back+P2 | the well turned inside out: pushes everything out 10 m (6) | 10/4/14 | 1 Spark | 6.0 s | pushed away | clears debris off a door | an outward ripple of space
V3 | Weightless | hold P3 | lifts a foe 3 m and holds it floating 3 s, ready to juggle | 10/180/14 | 1 Spark | 5.0 s | floating helpless | floats a heavy block up to a ledge | a soft violet glow round the foe
V4 | Shell Ram | hold P4 | a charged jet and shell ram (18) | 20/12/18 | 0 | 2.0 s | rammed, wall-splat | breaks floating barriers | the spiral mantle leading, a pressure cone
A1 | Ballast Drop | air P1 | goes super heavy and plummets: a spike and a shockwave (16) | 4/8/20 | 0 | 1.5 s | spiked, nearby knocked down | breaks floors and sinks lifts | a straight fall, a ring of grounded dust
A2 | Orbit Shield | air P2 | debris orbits as a shield for 3 s, blocking shots | 6/180/8 | 0 | 5.0 s | shots blocked | carries debris as stepping blocks | stones and scrap in rings
E1 | Jet Launcher | L L H | a jet-up launcher (10) | 9/4/18 | 0 | none | launched 3.2 m | none | a short jet column
E2 | Pressure | L L P3 | grabs three foes, makes them heavy and spins them into the floor (24) | 14/20/24 | 1 Spark | 3.0 s | crushed, knocked down | none | three foes in a spiral, a crater
N1 | Counterweight | P1 at a hanging platform or lift | makes it heavy so it sinks and the other side rises | 8/2/14 | 0 | 2.0 s | none | seesaws, lifts and drawbridges | chains groaning, chamber light on the platform
N2 | Float Debris | P2 at rubble | lifts rubble chunks into floating steps for 10 s | 12/2/16 | 1 Spark | 6.0 s | none | stairs of floating rubble | chunks rising and turning
K | Dead Weight | Guard within 8 f of a hit | the attacking limb or weapon grows heavy and drops; the attacker crumples (stun 1.5 s) | 2/6/14 | 0 | none | crumpled, stunned | none | a purple pulse at the point of impact
T | Float Up | Trav | a light-ballast hop that floats up shafts; heavy, it walks underwater | 0/hold/0 | 0 | none | none | shafts, river beds | chambers dimming, gravel lifting
S1 | Deep Dive | Super | goes impossibly heavy and falls through the floor, a shockwave grounds everything, then it rockets back up (34) | 16/60/30 | 5 Spark | none | grounded, launched | none | the floor sagging into a well, a burst
S2 | Event Horizon | hold Super | a violet-black point drags everything into a 3 m sphere for 3 s, then flings them out in a ring (30) | 20/180/30 | 5 Spark | none | crushed together, flung | none | light bending round a dark point
M1 | Crush Depth | Might 4 (changes Ground) | grounded foes take 1 every 0.25 s and their armour cracks | 0/0/0 | none | none | armour cracked | none | the crater deepens
M2 | Long Orbit | Reach 4 (changes Pull) | the well is 6 m wide and reaches 18 m | 0/0/0 | none | none | none | pulls far objects | a bigger lensing swirl
M3 | Steady | Flow 4 (passive) | standing still fills one Spark every 3 s | 0/0/0 | none | none | none | none | chambers lighting one by one
`);

F('timelapse', 'TIMELAPSE', 'The time one: fast-forwards what it touches', 'Rennish time-keeper (Keeper Alder)', `
C1 | Fast-Forward | P1 | a touch ages what it hits: strips lacquer coats and metal armour for 8 s (12) | 10/4/18 | 0 | 1.5 s | coat crumbles, armour gone | rusts bolts, rots wooden doors | rust spreading in time-lapse
C2 | Bloom Patch | P2 | a 4 m patch grows years of moss in a second: foes slowed 40%, allies heal | 10/2/14 | 1 Spark | 6.0 s | slowed, tangled | softens falls; muffles footsteps for stealth | moss surging, flowers opening and closing
C3 | Age Up | P3 | ages a sapling into a climbable tree, or a foe's weapon to dust (disarmed 4 s) | 12/2/16 | 0 | 3.0 s | disarmed | climbing trees and log bridges | a sapling growing ring by ring
C4 | Rewind Step | P4 | steps back along its own path 1.5 s, restoring half the damage taken in that time | 2/6/8 | 1 Spark | 6.0 s | none | undoes a fall; retries a timed jump | a ghost trail running backward, leaves falling upward
V1 | Deep Age | hold P1 | ages a Lacquer construct hard: 24 and a full stagger | 30/4/20 | 1 Spark | 3.0 s | staggered full | ages a lacquer seal to powder | the coat greying, cracking, falling away
V2 | Seasons Wave | fwd+P2 | a 10 m line of seasons: frost, then summer heat: foes chilled then scorched (6 + 6) | 12/12/14 | 1 Spark | 4.0 s | chilled, then burning | thaws ice, dries mud paths | a racing line of frost turning to shimmer
V3 | Root Bind | hold P3 | roots grow round a foe's feet for 2.5 s | 14/2/14 | 0 | 4.0 s | rooted | roots hold a moving platform still | roots erupting, curling round ankles
V4 | Slow Season | hold P4 | a 5 m field where foes act at 50% for 4 s | 10/2/14 | 2 Spark | 10 s | slowed | slows a fan or a crusher | autumn leaves hanging in the air
A1 | Antler Drop | air P1 | an antler-first dive and a growth-ring shock (12) | 8/6/16 | 0 | 1.5 s | knocked down | none | rings pulsing out of the landing
A2 | Leaf Fall | air P2 | a slow spiral fall in a swirl of leaves, ageing what it lands on (4) | 4/hold/8 | 0 | 1.0 s | aged | long falls into hazards | a spiral of leaves
E1 | Antler Toss | L L H | hooks and tosses: a launcher (10) | 10/4/18 | 0 | none | launched 3.2 m | none | the antlers shedding rust sparks
E2 | Oxidise | L L P1 | a full fast-forward burst: an armoured foe crumbles to rust (22) | 14/6/24 | 1 Spark | 3.0 s | armour destroyed, knocked down | none | the foe rusting through, flakes blowing off
N1 | Rust Bolt | P1 at a bolted gate or hatch | rusts the bolts away: it falls open | 10/4/18 | 0 | 1.5 s | none | opens bolted gates and hatches | bolts reddening and crumbling
N2 | Reed Bridge | P2 at a reed bed or mudflat | grows a reed-mat bridge 10 m for 30 s | 10/2/14 | 1 Spark | 6.0 s | none | crosses mudflats and channels | reeds shooting up and weaving
K | Seasoned | Guard within 8 f of a hit | the blow ages mid-swing: the attacker's weapon weathers, it staggers, its coat strips (8) | 2/8/14 | 0 | none | staggered, coat stripped | none | the weapon greying in the air
T | Root Climb | Trav at metal or trees | roots in and climbs | 0/hold/0 | 0 | none | none | climbs metal frames and trees | roots gripping, moss trailing
S1 | Thousand Years | Super | everything metal in range ages to rust in 3 s (34) | 20/180/30 | 5 Spark | none | armour destroyed | rusts every gate in range | a wave of rust across the arena
S2 | Spring Again | hold Super | everything in 12 m blooms: allies heal 40%, foes wrapped in growth 3 s, lacquer seals in range burst (20) | 20/60/30 | 5 Spark | none | wrapped, then freed | bursts lacquer seals | a wave of green and blossom
M1 | Brittle | Might 4 (changes ageing) | aged foes take +40% from heavy hits | 0/0/0 | none | none | brittle | none | fine cracks over aged foes
M2 | Wide Seasons | Reach 4 (changes Bloom Patch) | 7 m and twice as long | 0/0/0 | none | none | none | bigger moss carpets | a wider bloom
M3 | Second Chance | Flow 4 (changes Rewind Step) | also restores the Warmth spent in the window | 0/0/0 | none | none | none | none | the cord glows in the ghost trail
`);

F('pintsize', 'PINTSIZE', 'The tiny one: an 8 cm sniper', 'Mott marksman (Pim)', `
C1 | Dew Lance | P1 (hold to aim) | a pressurised water shot to 30 m; weak points take triple (8, weak point 24) | 14/1/16 | 1 orb charge | 0.8 s | flinch; weak point: stagger | snipes switches, ropes and lenses | a needle of water, a sparkling contrail
C2 | Harvest | hold P2 | pulls moisture into the orb: +1 charge every 0.5 s, max 6 | 4/hold/6 | 0 | none | none | dries a puddle to drain water | mist spiralling into the orb
C3 | Mist Screen | P3 | a 6 m fog bank for 6 s: foes lose track and PINTSIZE is unseen | 8/2/12 | 2 orb charges | 6.0 s | lose track | sneaks past patrols and cameras | a rolling fog bank
C4 | Ride Along | P4 | leaps onto a foe, crawls under its armour, jabs weak points (2 every 0.2 s) and steers it into others | 6/180/12 | 0 | 4.0 s | stumbles where it is steered | rides a robot through a scanner gate | a tiny leap trail, dew beads on the armour
V1 | Full Lance | hold P1 1.5 s | pierces everything in a line (30) | 90/1/20 | 3 orb charges | 2.0 s | pierced, staggered | breaks a line of switches | a thick beam of water, a long contrail
V2 | Bank Shot | fwd+P1 | the shot bounces off up to 2 walls (8 each) | 14/1/16 | 1 orb charge | 1.0 s | flinch | hits switches round corners | a contrail that kinks at walls
V3 | Mist Decoy | back+P3 | a PINTSIZE-shaped puff of mist that draws fire for 4 s | 8/2/12 | 1 orb charge | 6.0 s | attack the decoy | baits a turret | a glittering mist figure
V4 | Deep Ride | hold P4 | crawls deep into a robot's joints: it freezes 3 s, then falls | 10/180/12 | 0 | 6.0 s | frozen, then down | stalls a robot on a plate | sparks from the joints
A1 | Drop Shot | air P1 | a shot straight down that splashes 1 m (10) | 8/1/14 | 1 orb charge | 0.8 s | flinch, wet | none | a vertical contrail, a splash crown
A2 | Bubble Float | air P2 | blows the orb into a bubble and floats in it on the wind | 4/hold/8 | 0 | 1.0 s | none | crosses gaps on wind | PINTSIZE inside a floating bubble
E1 | Orb Pop | L H | bursts the orb upward: launches small foes and objects (6, launcher) | 8/3/16 | 1 orb charge | none | launched 2.5 m | pops light objects up to ledges | an upward burst of droplets
E2 | Downpour | L L P1 | drops the whole orb on one target at once (30) | 12/4/24 | all charges (6) | 3.0 s | soaked, staggered | none | the orb rising, then falling as a column
N1 | Keyhole | Trav at a keyhole or vent | crawls through; picks the lock from inside | 6/30/6 | 0 | none | none | keyholes, vents, gaps under doors | a crawl into the dark, the lock clicking
N2 | Fill Trough | P2 at a trough or basin | empties the orb into it: floats objects, tips water scales | 10/30/10 | all charges | 2.0 s | none | water scales and floating keys | a stream pouring from the orb
K | Too Small | Guard within 8 f of a hit | hops onto the swinging limb; the attacker loses it and PINTSIZE lances its weak point (12) | 1/10/12 | 0 | none | staggered | none | a tiny hop, a point-blank contrail
T | Wall Crawl | hold Trav | climbs any wall or ceiling | 0/hold/0 | 0 | none | none | walls, ceilings, pipes | dew beads glinting on the shell
S1 | Cloudburst | Super | bursts the orb into the sky; needle-drops rain on every foe (34) | 20/60/30 | 5 Spark | none | struck many times | fills every basin in range | the orb rising into a cloud, a rain of needles
S2 | Flash Flood | hold Super | the orb bursts into a 10 m wave that washes foes off ledges and steams hot ones (24) | 16/30/30 | 5 Spark | none | washed away | floods a channel to float a boat | a rolling wave with a white crest
M1 | Pin Point | Might 4 (changes Dew Lance) | weak points take x4 and stay marked for allies | 0/0/0 | none | none | marked | none | a glowing mark on the weak point
M2 | Fog Sense | Reach 4 (changes Mist Screen) | inside its fog every foe's weak point shows | 0/0/0 | none | none | none | finds hidden switches in fog | outlines in the fog
M3 | Morning Dew | Flow 4 (passive) | the orb fills by itself, 1 charge every 2 s | 0/0/0 | none | none | none | none | dew beading on the shell
`);

F('landmark', 'LANDMARK', 'The giant: tall as a building', 'Tall Folk elder (Elder Hollen)', `
C1 | Reach | P1 | a staff-arm sweep across 14 m (14) | 18/6/24 | 0 | 1.5 s | swept away 6 m | knocks down pylons; sweeps rooftops clear | a bark arm arc and a dust wave
C2 | Stride | P2 | steps over a building, up to 16 m; the landing cracks a ring (10) | 12/30/18 | 0 | 2.0 s | knocked down | crosses rivers and rooftops | a glowing footprint, a ring of cracks
C3 | Lift | P3 | picks up a car, boat, crate or foe; P2 throws it (20) | 14/2/16 | 0 | 2.0 s | carried, thrown | lifts ferries, sets bridges in place | lantern pods swinging, dust falling off the object
C4 | Stillness | hold P4 | stands still and vanishes into the skyline; after 2 s the next strike does double | 6/hold/8 | 0 | 4.0 s | lose track | hides from searchlights and flagship scans | ember cracks go dark, the outline turns to a dead tree
V1 | Long Reach | hold P1 | a 22 m sweep that hooks and launches (18) | 30/8/26 | 1 Spark | 2.5 s | launched | brings down a far pylon | a longer arc, a hooking flick
V2 | Stomp Stride | fwd+P2 | strides onto a chosen spot: a shockwave on landing (20) | 16/30/22 | 1 Spark | 3.0 s | knocked down in a wide ring | breaks a frozen pier | a big footprint and a shock ring
V3 | Handful | hold P3 | scoops up to 3 foes at once and crushes (18 each) | 18/30/20 | 1 Spark | 4.0 s | crushed | none | a closing hand, lantern light between fingers
V4 | Canopy Shade | back+hold P4 | stands still with arms spread like branches: allies under it are sheltered from sun, rain and spray | 8/hold/8 | 0 | 4.0 s | none | shelters the ferry from lacquer rain | arms spread, pods glowing over the allies
A1 | Pole Vault | air P1 | vaults on the staff-arm and stomps (22, wide) | 14/10/26 | 0 | 3.0 s | knocked down | clears a canal | a vault arc, a huge dust ring
A2 | Sky Swat | air P3 | swats a flyer out of the air during a vault and grabs it | 6/6/14 | 0 | 2.0 s | caught | catches kite drones and the flagship's skiffs | a swatting hand, a burst of feathers of light
E1 | Sweep and Hook | L L H | a sweep that hooks the foe up: a launcher (14) | 16/6/24 | 0 | none | launched 5 m | none | a hooking staff trail
E2 | Snap Branch | L L P1 | a whip-crack strike with both staff-arms (28) | 20/6/28 | 1 Spark | 3.0 s | knocked flat | none | two arms cracking like branches in wind
N1 | Hold It Up | P3 at a falling pylon or bridge | holds it up for allies to pass | 10/hold/16 | 0 | none | none | holds pylons, gantries and bridges | strain cracks glowing amber in the bark
N2 | Lantern Pod | P2 at a high point | hangs a glowing pod: it lights the way and heals allies under it | 10/2/14 | 1 Spark | 10 s | Hush moths flee | lights dark streets for other forms | a pod hung on a crane, a warm light pool
K | Feint | Guard within 8 f of a hit | it was a dead tree: the hit thuds into bark and a counter-sweep answers (20) | 2/10/20 | 0 | none | swept away | none | a bark thud, a sudden sweep
T | Wade | Trav in water | walks across the bay and steps onto rooftops | 0/hold/0 | 0 | none | none | the bay, the river, roofs | a wake round the legs
S1 | Forest of One | Super | freezes; the screen goes still; it strikes every foe that moves (36) | 20/120/30 | 5 Spark | none | struck on any move | none | the world desaturates, a strike from the stillness
S2 | Skyline | hold Super | plants itself like a tower; its lantern pods fall like meteors on every foe in 40 m (36) | 30/90/30 | 5 Spark | none | struck from above | none | the camera rising to the sky, pods falling as embers
M1 | Old Growth | Might 4 (passive) | every step hurts in a ring (4); takes 40% less damage | 0/0/0 | none | none | knocked down | none | deeper footprints
M2 | Long Shadow | Reach 4 (changes Stillness) | allies within 10 m are hidden too | 0/0/0 | none | none | lose track of allies | stealth for the whole team | a long shadow cast over allies
M3 | Patient | Flow 4 (passive) | Warmth drains at 1.4x instead of 2x | 0/0/0 | none | none | none | longer set pieces | lantern pods glowing steady
`);

F('hotfix', 'HOTFIX', 'The tech one: hacks any machine', 'Ventari tech-shaman (Shaman Ode)', `
C1 | Jack | P1 | hijacks one Halcyon robot or turret within 12 m for 10 s; it fights for Juno (Lacquer constructs are not machines) | 16/2/14 | 1 Spark | 10 s | turned ally | drives cranes, walks robots onto plates | a red plume halo over the machine, a signal arc
C2 | Anchor | P2 | plants itself: immovable, 360 degree plume lashes (4); allies within 10 m regain Spark faster | 6/hold/10 | 0 | 1.0 s | lashed | holds against wind and current; relays power | a signal ring on the ground
C3 | Patch | hold P3 | repairs bridges, lifts and doors; on an ally, heals 10% a second | 8/180/10 | 0 | 2.0 s | none | fixes broken machines | data-light knitting sparks
C4 | Vent | P4 | a hot geyser under a foe 8 m away: a launcher (12, burns) | 14/6/14 | 0 | 2.0 s | launched, burning | lifts floating objects; spins turbines | a mineral plume, a steam column
V1 | Deep Jack | hold P1 | jacks two machines, or one for 20 s | 30/2/16 | 2 Spark | 12 s | turned ally | runs two machines in a puzzle | two halos, two arcs
V2 | Pop | fwd+P2 | shoots 4 m out of the tube in a lunge (12) | 6/4/14 | 0 | 1.0 s | knocked back | none | a crown-first lunge, dust ring
V3 | Firewall | back+P3 | a ring of signal noise: drones and turrets lose lock for 4 s | 10/2/12 | 1 Spark | 8.0 s | lock lost | slips past cameras | a crackling static ring
V4 | Pressure Line | hold P4 | four vents go off in a line (10 each) | 20/24/16 | 1 Spark | 4.0 s | launched in turn | lifts a row of floats | four plumes in sequence
A1 | Antenna Spike | air P1 | dives and plants: a signal shock ring (12) | 8/4/16 | 0 | 1.5 s | stunned 0.5 s | none | a crown-first drop, a ring of static
A2 | Tube Pogo | air P2 | bounces off its tube: two extra jumps | 3/6/6 | 0 | none | none | climbs between ledges | a coil compress, a spring ring
E1 | Vent Launcher | L H | a geyser out of the string: launcher (10) | 12/4/18 | 0 | none | launched 3.2 m | none | a geyser under the foe
E2 | Black Smoker | L L P4 | plants and blasts a mineral plume column (24) | 16/12/24 | 1 Spark | 3.0 s | launched, burning | none | a black-and-green mineral column
N1 | Terminal | P1 at a terminal | rewrites a door, lift or bridge schedule | 10/30/10 | 0 | none | none | opens Halcyon doors, calls lifts | code-light running up the plumes
N2 | Manhole Network | Trav at a manhole or vent | dives in and pops out of another within 60 m | 6/30/10 | 0 | 2.0 s | none | a short network across a district | a pop of steam out of the far manhole
K | Retract | Guard within 8 f of a hit | ducks into its tube (invulnerable) and answers with a Pop lunge (14) | 1/12/10 | 0 | none | knocked back | none | the crown folding down, a fast pop
T | Pogo | Trav | pogo jumps on its tube | 0/hold/0 | 0 | none | none | ledges, gaps | spring rings
S1 | Reboot | Super | shuts down every machine in the arena for 4 s, then reboots them on Juno's side for 6 s | 20/20/30 | 5 Spark | none | machines turned ally | every Halcyon door in range opens | the crown flaring, a blackout, then red halos
S2 | Signal Fire | hold Super | the crown broadcasts: Halcyon machines on screen drop and every light and gate flips open for 8 s; foes within 15 m take a heat pulse (20) | 20/30/30 | 5 Spark | none | machines down, heat | opens every gate in range | a column of signal light into the sky
M1 | Root Access | Might 4 (changes Jack) | jacked machines do double damage and blow up when the hack ends (20 area) | 0/0/0 | none | none | blast | none | a red countdown on the halo
M2 | Long Range | Reach 4 (changes Jack) | reaches 24 m | 0/0/0 | none | none | none | far machines | a longer signal arc
M3 | Mend First | Flow 4 (changes Patch) | heals allies twice as fast and refunds Spark | 0/0/0 | none | none | none | none | green knitting sparks
`);

F('spotlight', 'SPOTLIGHT', 'The beam: a walking lighthouse', 'Pharo lamp-keeper (Keeper Morrow)', `
C1 | Focus | hold P1 | a beam whose power scales with the light around it (8 every 0.25 s, up to double in daylight) | 12/120/16 | 0 | 2.0 s | burned, pushed | melts lacquer seals, lights crystal receivers | the lamp turning, lens plates sliding into focus, a white-gold beam
C2 | Mirage | P2 | a refraction double draws foes for 5 s; press again to swap places with it | 8/2/12 | 1 Spark | 6.0 s | attack the double | stands on a second plate; baits turrets | a shimmering heat-haze copy
C3 | Flash | P3 | a 4 m stun burst (4, stun 1 s) | 6/2/14 | 0 | 3.0 s | stunned | reveals sun-printed routes | a radial flash, caustics on the floor
C4 | Glass Wall | hold P4 | a lens wall that redirects shots and bends Focus 90 degrees | 8/240/10 | 0 | 2.0 s | shots bounced | bends beams round corners onto receivers | a refracting pane with a rainbow edge
V1 | Searchbeam | fwd+P1 | a narrow 30 m beam that marks foes: marked foes take +25% for 6 s (2) | 10/30/12 | 0 | 2.0 s | marked | finds hidden doors | a thin bright line and a mark ring
V2 | Mirage Line | hold P2 | three doubles in a line | 14/2/14 | 2 Spark | 8.0 s | split attention | holds three plates at once | three haze copies
V3 | Blind Flare | hold P3 | an 8 m flash that blinds for 3 s (6) | 20/2/16 | 1 Spark | 6.0 s | blinded | none | a wide white bloom
V4 | Lens Dome | back+hold P4 | a 3 m glass dome round it that reflects every shot outward | 10/180/12 | 1 Spark | 8.0 s | shots returned | shelters allies under spray | a faceted dome, light dancing
A1 | Light Pillar | air P1 | a pillar of light straight down (16) | 8/10/16 | 0 | 1.5 s | burned, knocked down | lights a floor receiver from above | a vertical white pillar
A2 | Beacon Glide | air P3 | glides with the lamp on, a flash below every 0.5 s (2) | 4/hold/8 | 0 | 1.0 s | dazzled | crosses dark gaps | a moving cone of light
E1 | Rising Pillar | L L H | a pillar of light out of the floor: launcher (10) | 10/4/18 | 0 | none | launched 3.2 m | none | a rising pillar
E2 | Lighthouse | L L P1 | the lamp spins and sweeps a beam 360 degrees (22) | 14/30/24 | 1 Spark | 3.0 s | burned, pushed out | lights every receiver in a ring | a turning beam over the arena
N1 | Sun Mirror | P1 at a mirror or lens | angles it to throw a beam | 8/30/10 | 0 | none | none | mirror puzzles | sunlight bending across the room
N2 | Lamp On | P3 in a dark zone | lights it for 20 s; Hush moths and shades flee | 10/2/12 | 0 | 6.0 s | Hush things flee | safe paths through dark zones | a warm pool of light spreading
K | Glare | Guard within 8 f of a hit | a lens flash in the attacker's face, then a short counter beam (12) | 1/8/12 | 0 | none | blinded 1 s, pushed | none | a lens glint, a short beam
T | Mirage Swap | Trav | drops a double, then swaps to it: a short 10 m teleport | 4/2/8 | 0 | 1.0 s | none | crosses gaps, gets past bars | a haze copy and a light swap
S1 | High Noon | Super | gathers all the light in the area (the screen dims) and fires one white pillar (40) | 40/20/30 | 5 Spark | none | burned, launched | none | the world dims, one pillar
S2 | Night Watch | hold Super | the lamp-crown turns: a searchlight sweeps the arena three times; foes caught are pinned and burned (8 per pass), allies under it heal | 20/180/30 | 5 Spark | none | pinned, burned | lights every receiver in range | a turning searchlight, long shadows
M1 | Burning Glass | Might 4 (changes Focus) | Focus sets foes burning | 0/0/0 | none | none | burning | none | a hotter beam with embers
M2 | Prism | Reach 4 (changes Focus with Glass Wall) | a beam through the wall splits into three | 0/0/0 | none | none | burned | three receivers at once | three coloured beams
M3 | Keeper's Lamp | Flow 4 (passive) | no damage loss at night: the lamp makes its own daylight 6 m round it | 0/0/0 | none | none | none | none | a soft daylight halo
`);

export const POWERBOOK: FormBook[] = BOOK;
export const powerById = (form: string, slot: Slot) => BOOK.find((f) => f.id === form)?.powers.find((p) => p.slot === slot);
