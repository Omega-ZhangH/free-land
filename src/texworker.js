import { GENS } from './texgen.js';
self.onmessage = e => {
  const { name } = e.data;
  const r = GENS[name]();
  self.postMessage({ name, color: r.color, normal: r.normal }, [r.color.buffer, r.normal.buffer]);
};
