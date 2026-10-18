// P1-2 花瓣写实：新模型复用 textures.js 的花瓣 / 叶片程序贴图，并给花瓣加低成本背光透射。
// 不用 transmission（手机扛不住）；node 单测没有 DOM，此时不挂贴图，几何与材质参数不变。
import { petalTextures, leafTextures } from '../textures.js';

let cachedTextures;
/** { petal, leaf }，各含 map / normal；无 DOM 时返回 null */
export function organTextures() {
  if (typeof document === 'undefined') return null;
  if (!cachedTextures) cachedTextures = { petal: petalTextures(), leaf: leafTextures() };
  return cachedTextures;
}

/**
 * 背光透射：光从花瓣背面照来时（法线背向第一盏平行光），按花瓣本色补一份漫反射。
 * 不考虑遮挡，所以强度保持在 0.3 左右。
 */
export function addBacklight(material, strength) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#if NUM_DIR_LIGHTS > 0\n  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * ${strength} * saturate(-dot(normal, directionalLights[0].direction));\n#endif\n#include <lights_fragment_end>`,
    );
  };
  material.customProgramCacheKey = () => `petal-backlight-${strength}`;
  return material;
}

/** 给材质挂上花瓣 / 叶片贴图（color map + normal map）；无 DOM 时什么也不做 */
export function applyOrganMaps(material, kind, normalScale) {
  const tex = organTextures();
  const entry = tex && tex[kind];
  if (entry) {
    material.map = entry.map;
    material.normalMap = entry.normal;
    material.normalScale.set(normalScale, normalScale);
    material.needsUpdate = true;
  }
  return material;
}
