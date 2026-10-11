// v3.4：后处理 chunk 的懒加载入口（只下载一次；已加载时同步可用，重建展台不会再闪一帧无后处理）
let mod = null, pending = null;
export function loadPost() {
  if (mod) return Promise.resolve(mod);
  if (!pending) pending = import('./post.js').then(m => (mod = m)).catch(e => { pending = null; throw e; });
  return pending;
}
export const postModule = () => mod;
