// 赏花页的纯数据：不改作品、不创建画布。
import { LILY_REF_LEN } from './lily-open.js';
import { bloomSample } from '../models3d/bloom/registry.js';
import { plantOpeningOf } from './plant-opening.js';

export const APPRECIATE_HASH = '#appreciate';

export function appreciateRoute(hash, stem) {
  if (hash !== APPRECIATE_HASH) return null;
  return { type: stem?.type ?? 'lily', stem: stem ?? null };
}

/** 预览用的构建参数。不写回 stem。百合按样板参考枝长整枝展示，花瓶里的短枝保持原样。 */
export function appreciateSpec({ type, defLen, colors, stem }) {
  const fromStem = stem && stem.type === type && stem.color ? stem.color : null;
  const color = fromStem || (type === 'lily' ? '#f7f5f2' : (colors?.[0] || '#cccccc'));
  const opening = plantOpeningOf(stem?.type === type ? stem : { type });
  return {
    type,
    length: Number.isFinite(+defLen) && +defLen > 0 ? +defLen : LILY_REF_LEN,
    seed: stem && stem.type === type && stem.seed ? stem.seed : 1,
    color,
    opening,
    headScale: 1,
    bloom: opening != null,
  };
}

/**
 * 样板机位：花在画面右上方，茎向下。box 用厘米。
 * side 为真时绕到侧面。narrow 时目标回到正中，并把注视点下移、镜头拉远，
 * 让整枝落在标题和底部控制条之间，茎尖不被控制条挡住。
 */
export function appreciateCamera(box, { narrow = false, side = false } = {}) {
  const minY = Number.isFinite(+box?.minY) ? +box.minY : 0;
  const maxY = Number.isFinite(+box?.maxY) ? +box.maxY : minY + 48;
  const height = Math.max(12, maxY - minY);
  const focusY = minY + height * (narrow ? 0.18 : 0.46);
  const dist = height * (narrow ? 3.7 : 2.15);
  const az = ((side ? 118 : 32) * Math.PI) / 180;
  const el = ((narrow ? 4 : 10) * Math.PI) / 180;
  const target = [narrow ? 0 : -height * 0.16, focusY, 0];
  const horiz = Math.cos(el) * dist;
  return {
    pos: [target[0] + Math.sin(az) * horiz, target[1] + Math.sin(el) * dist, target[2] + Math.cos(az) * horiz],
    target,
    fov: 34,
    minDistance: dist * 0.38,
    maxDistance: dist * 3.2,
  };
}

export const APPRECIATE_COLORS = Object.freeze([
  Object.freeze({ id: 'white', label: '白色', hex: '#f7f5f2' }),
  Object.freeze({ id: 'pink', label: '粉色', hex: '#f4b6c8' }),
  Object.freeze({ id: 'yellow', label: '黄色', hex: '#f2c84a' }),
]);

export function appreciateColors(type) {
  return bloomSample(type)?.meta.colors ?? (type === 'lily' ? APPRECIATE_COLORS : []);
}
