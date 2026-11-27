// Prints every story line (id, speaker, text) as JSON for tools/vo/make_vo.py.
import { CUTS } from '../../src/sim/campaign.ts';
const out: { id: string; who: string; text: string }[] = [];
for (const c of Object.values(CUTS)) for (const s of c.shots) if (s.line) out.push(s.line);
console.log(JSON.stringify(out));
