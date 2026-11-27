// Prints the cinematic specs (src/view/transform_cine/specs.ts) as JSON for the offline sound renderer and the shout tool.
import { CINES, templateSpec } from '../../src/view/transform_cine/specs.ts';
console.log(JSON.stringify({ ...CINES, __template: templateSpec('template', 'TEMPLATE') }));
