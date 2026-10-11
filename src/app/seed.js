// 确定性随机数（纯函数，可在 Node 单元测试中使用）
/** mulberry32 PRNG：返回 [0,1) */
export function mulberry32(a) {
  a >>>= 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** FNV-1a 字符串哈希 → 1..1e9 的正整数种子（用于缺失 seed 的作品：按花材 + 序号确定） */
export function hashSeed(...parts) {
  let h = 0x811c9dc5;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 999999999) + 1;
}
