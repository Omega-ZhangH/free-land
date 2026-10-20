// v3.4：展台后处理（懒加载 chunk）。原来在 stage/index.js 里静态导入，现在只有展台「高」档才下载。
// 管线与 v3.3 完全相同：Render → GTAO → Bokeh → SMAA → Output → 奶油调色；caps 可关掉 GTAO / Bokeh（手机降级）。
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * @param {{ renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number,
 *           grade: object, dofOn: boolean, caps: { gtao: boolean, dof: boolean, smaa: boolean, grade: boolean } }} o
 */
export function buildComposer({ renderer, scene, camera, width, height, grade, dofOn, caps }) {
  const pr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(width * pr)),
    Math.max(1, Math.floor(height * pr)),
    // 抗锯齿走后面的 SMAA。这里不再叠一层 MSAA，软件光栅下会把整帧拖死。
    { type: THREE.HalfFloatType, samples: 0 },
  );
  const composer = new EffectComposer(renderer, rt);
  const names = ['render'];
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null, bokeh = null, smaa = null;
  if (caps.gtao) {
    gtao = new GTAOPass(scene, camera, rt.width, rt.height, undefined, {
      radius: 9,
      distanceExponent: 2.2,
      thickness: 0.6,
      distanceFallOff: 0.35,
      scale: 0.7,
      samples: 8,
      screenSpaceRadius: false,
    }, {
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 5,
      rings: 2,
      samples: 8,
    });
    gtao.blendIntensity = 0.55;
    const gtaoSetSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    composer.addPass(gtao); names.push('gtao');
  }
  if (caps.dof) {
    bokeh = new BokehPass(scene, camera, { focus: 200, aperture: 0.00002, maxblur: 0.0006 });
    bokeh.enabled = !!dofOn;
    composer.addPass(bokeh); names.push('bokeh');
  }
  if (caps.smaa) { smaa = new SMAAPass(rt.width, rt.height); composer.addPass(smaa); names.push('smaa'); }
  composer.addPass(new OutputPass()); names.push('output');
  let gradePass = null;
  if (caps.grade) {
    gradePass = new ShaderPass(grade);
    composer.addPass(gradePass);
    names.push('grade');
  }
  return { composer, gtao, bokeh, smaa, gradePass, passes: names };
}
