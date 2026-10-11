// 移植自 ikebana-codex/insert-point/tests/helpers/app-env.mjs：项目自己的 node_modules 有 three，不需要 /tmp/ikb-deps 钩子。
const ctx2d = { fillStyle: '', fillRect() {}, putImageData() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
export function loadAppVessels() { return import('./app-vessels.js'); }
