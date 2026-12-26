import { scenario, simulate, rng, N } from '../src/motor.js';
import { features } from '../src/analysis.js';
import { predict, decide } from '../src/classifier.js';
const net = await (await fetch('../src/model.json')).json();
onmessage = ({ data }) => {
  const s = data.current ? { current: data.current.slice(0, N), rpm: data.rpm } : simulate(scenario(rng(data.seed), data.options));
  const f = features(s.current, s.rpm);
  postMessage({ id: data.id, probs: predict(net, f.x), pick: decide(net, f.x), db: Array.from(f.spectrum.db.slice(0, Math.ceil(152 / f.spectrum.df))), df: f.spectrum.df, markers: f.markers, rpm: s.rpm });
};
postMessage({ ready: true });
