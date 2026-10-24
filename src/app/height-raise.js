// 「扶起」搜索（纯函数）：只改枝长够不到目标高度时，找出最小的倾斜减少量
// heightAt(tilt) 返回在该倾斜下（已按目标调好枝长）能达到的花尖高度，随倾斜减小而不降低。
export function searchTilt(heightAt, tilt0, target, tol = 0.5) {
  const t0 = Math.max(0, Math.round(tilt0));
  const h0 = heightAt(t0);
  if (h0 >= target - tol) return { tilt: t0, height: h0, reached: true, changed: false };
  const hv = heightAt(0);
  if (hv < target - tol) return { tilt: 0, height: hv, reached: false, changed: t0 > 0 };
  // 二分：lo 够得到，hi 够不到；找够得到的最大倾斜（尽量少改角度）
  let lo = 0, hi = t0, hLo = hv;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1, h = heightAt(m);
    if (h >= target - tol) { lo = m; hLo = h; } else hi = m;
  }
  return { tilt: lo, height: hLo, reached: true, changed: lo !== t0 };
}
