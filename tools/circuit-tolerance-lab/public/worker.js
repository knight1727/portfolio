import { DESIGNS } from '../src/designs.js'; import { boards, plan } from '../src/tolerance.js';
onmessage = ({ data }) => { const d = DESIGNS[data.key]; postMessage({ id: data.id, ...plan(d, boards(d, 500, 11)) }); };
