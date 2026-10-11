// 玻璃瓶与水盘共用的果冻水质。高画质走透射折射；低画质退回不透射的透明材质。
// 台面上的假焦散由展台在检测到 userData.isJelly 后铺一层便宜的叠加动画，不进这只材质。

import * as THREE from 'three';

/**
 * @param {'high'|'low'} quality
 * @param {{ role?: 'glass'|'water' }} [opts]
 * @returns {THREE.MeshPhysicalMaterial}
 */
export function makeJellyWaterMaterial(quality, opts = {}) {
  const role = opts.role === 'water' ? 'water' : 'glass';
  const low = quality === 'low';
  let mat;
  if (low) {
    mat = new THREE.MeshPhysicalMaterial({
      color: role === 'water' ? 0xc9e0d8 : 0xe7eef3,
      roughness: role === 'water' ? 0.06 : 0.04,
      metalness: 0,
      transmission: 0,
      transparent: true,
      opacity: role === 'water' ? 0.2 : 0.14,
      depthWrite: false,
      envMapIntensity: 0.4,
      specularIntensity: role === 'water' ? 0.55 : 0.95,
      side: THREE.DoubleSide,
    });
  } else if (role === 'water') {
    // 薄水面：几乎无色，只带一层很淡的青。别用大厚度，否则透射会糊成白盘。
    mat = new THREE.MeshPhysicalMaterial({
      color: 0xe9f7f3,
      roughness: 0.02,
      metalness: 0,
      transmission: 1,
      thickness: 1.35,
      ior: 1.333,
      attenuationColor: new THREE.Color(0xc5e4dc),
      attenuationDistance: 16,
      clearcoat: 0.3,
      clearcoatRoughness: 0.06,
      specularIntensity: 0.22,
      envMapIntensity: 0.2,
      side: THREE.FrontSide,
    });
  } else {
    // 无色玻璃，只剩一点点冷调。厚度给折射，衰减几乎是白的，避免染成橄榄色。
    mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0,
      metalness: 0,
      transmission: 1,
      thickness: 0.32,
      ior: 1.5,
      attenuationColor: new THREE.Color(0xffffff),
      attenuationDistance: 800,
      clearcoat: 1,
      clearcoatRoughness: 0,
      specularIntensity: 1,
      envMapIntensity: 0.16,
      side: THREE.FrontSide,
    });
  }
  mat.userData.isJelly = true;
  mat.userData.jellyRole = role;
  mat.userData.jellyQuality = low ? 'low' : 'high';
  mat.name = role === 'water' ? 'jelly-water' : 'jelly-glass';
  return mat;
}

const CAUSTIC_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CAUSTIC_FRAG = /* glsl */`
uniform float uTime;
uniform float uIntensity;
uniform vec3 uColor;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
float caustic(vec2 uv, float t) {
  vec2 p = uv * 3.4;
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i + 1);
    p += vec2(sin(p.y * 1.15 + t * 0.4), cos(p.x * 1.05 - t * 0.32)) * 0.46;
    c += abs(sin(p.x * fi + t * 0.18) * sin(p.y * fi - t * 0.12));
  }
  float n = vnoise(uv * 3.2 + t * 0.08);
  return pow(c * 0.48 + n * 0.16, 1.35);
}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p * vec2(1.0, 1.08));
  float mask = smoothstep(0.52, 0.02, r);
  float c = caustic(vUv, uTime);
  float alpha = c * mask * uIntensity;
  gl_FragColor = vec4(uColor * alpha * 1.15, alpha);
}
`;

/** 铺在台面上方的便宜假焦散。高、低画质同一条着色器，低画质只是不折射。 */
export function createCausticPatch() {
  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.0 },
    uColor: { value: new THREE.Color(0xfff4df) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: CAUSTIC_VERT,
    fragmentShader: CAUSTIC_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(5.2, 48), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.renderOrder = 2;
  mesh.name = 'plinth-caustics';
  mesh.frustumCulled = false;
  return {
    mesh,
    setTime(t) { uniforms.uTime.value = t; },
    setIntensity(v) { uniforms.uIntensity.value = v; },
    setTint(hex) { uniforms.uColor.value.set(hex); },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
    },
  };
}
