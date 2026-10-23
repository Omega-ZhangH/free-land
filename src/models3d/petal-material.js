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
  material.userData.backlightStrength = strength;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBacklight = { value: material.userData.backlightStrength ?? strength };
    material.userData.backlightUniform = shader.uniforms.uBacklight;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBacklight;')
      .replace(
        '#include <lights_fragment_end>',
        `#if NUM_DIR_LIGHTS > 0\n  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * uBacklight * saturate(-dot(normal, directionalLights[0].direction));\n#endif\n#include <lights_fragment_end>`,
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

/**
 * 顶点色「提白」：顶点色各分量 ≤ 1 时照旧相乘（压暗）；最大分量超出 1 的部分（夹到 0–1）
 * 把乘完的颜色向白色混合。这样顶点色可以表达浅色瓣缘 / 浅色花喉，换色（material.color）仍然有效。
 * 与已有的 onBeforeCompile（背光透射）串联，program 缓存键同时包含两者。
 */
export function addPaleMix(material) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    if (previous) previous.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#if defined( USE_COLOR )
  float paleAmount = clamp(max(max(vColor.r, vColor.g), vColor.b) - 1.0, 0.0, 1.0);
  diffuseColor.rgb *= min(vColor.rgb, vec3(1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), paleAmount);
#endif`,
    );
  };
  material.customProgramCacheKey = () => `${previousKey ? previousKey.call(material) : ''}|pale-mix`;
  return material;
}

/** 把「压暗系数 c（各分量 ≤ 1）+ 提白量 p（0–1）」编码成一个顶点色（供 addPaleMix 解码） */
export function paleColor(c, p) {
  const m = c.map(x => Math.min(1, x));
  if (p > 0) m[0] = 1 + Math.min(1, p);
  return m;
}
