import * as THREE from 'three';
import { snapPoint, legalSpots } from './insert-point.js';
/** 创建位于容器口沿平面的三维插点标记，并支持射线拖拽。 */
export function createRimMarker({ scene, camera, domElement, rimY = 0, cfg, onChange, controls } = {}) {
  const group = new THREE.Group();
  // 赤陶色外环（半径约 0.45）+ 白色描边的圆点，置于口沿平面上方 0.05 cm，保持深度测试。
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.33, 0.47, 40),
    new THREE.MeshBasicMaterial({ color: 0xb65f4a, side: THREE.DoubleSide }),
  );
  const outline = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.15, 24),
    new THREE.MeshBasicMaterial({ color: 0xb65f4a, side: THREE.DoubleSide }),
  );
  ring.rotation.x = outline.rotation.x = dot.rotation.x = -Math.PI / 2;
  outline.position.y = 0.005;
  dot.position.y = 0.01;
  group.add(ring, outline, dot);
  let value = snapPoint(0, 0, cfg);
  let dragging = false;
  // 合法点叠加层固定在口沿平面（不随标记移动）；自由机制没有离散点，改画合法半径的边界线。
  const overlay = new THREE.Group();
  overlay.position.set(0, rimY + 0.02, 0);
  const spotGeo = new THREE.CircleGeometry(0.06, 10);
  const spotMat = new THREE.MeshBasicMaterial({
    color: 0x789678,
    transparent: true,
    opacity: 0.6,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x5f7f62 });
  function buildOverlay() {
    for (const child of [...overlay.children]) {
      overlay.remove(child);
      if (child.isLine) child.geometry.dispose();
    }
    for (const spot of legalSpots(cfg)) {
      const mesh = new THREE.Mesh(spotGeo, spotMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(spot.x, 0, spot.z);
      overlay.add(mesh);
    }
    const legalR = (cfg.rimR ?? cfg.r ?? 0) - (cfg.margin ?? 0);
    if (cfg.mode === 'free' && legalR > 0) {
      const pts = [];
      for (let i = 0; i <= 64; i += 1) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.sin(a) * legalR, 0, Math.cos(a) * legalR));
      }
      overlay.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), edgeMat));
    }
  }
  buildOverlay();
  scene?.add(overlay);
  scene?.add(group);
  function setValue(next) {
    value = snapPoint(next.x, next.z, cfg);
    group.position.set(value.x, rimY + 0.05, value.z);
    if (onChange) onChange(value);
  }
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -rimY);
  function move(event) {
    const rect = domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      (-(event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, hit)) setValue(hit);
  }
  domElement?.addEventListener('pointerdown', event => {
    dragging = true;
    domElement.setPointerCapture(event.pointerId);
    if (controls) controls.enabled = false;
    move(event);
  });
  domElement?.addEventListener('pointermove', event => {
    if (dragging) move(event);
  });
  domElement?.addEventListener('pointerup', () => {
    dragging = false;
    if (controls) controls.enabled = true;
  });
  setValue(value);
  return {
    group,
    setCfg(next) {
      cfg = next;
      buildOverlay();
      setValue(value);
    },
    setValue,
    dispose() {
      scene?.remove(group);
      scene?.remove(overlay);
      spotGeo.dispose();
      ring.geometry.dispose();
      outline.geometry.dispose();
      dot.geometry.dispose();
    },
  };
}
