import * as THREE from 'three';
import { buildPomponDahliaPlant } from '../src/models3d/pomponDahlia.js';
// 花头局部球心 (0,2.5,0)；plant 中花头位于 y=L
const L = 40, scene = new THREE.Scene(); scene.background = new THREE.Color(0xd8d8d8);
const camera = new THREE.PerspectiveCamera(30, 1, .1, 200); const view = new URLSearchParams(location.search).get('view') || 'front';
const centre = new THREE.Vector3(0, L + 2.5, 0), radius = 2.5, dist = radius / Math.sin(THREE.MathUtils.degToRad(15)) * 1.15;
if (view === 'front') { camera.position.copy(centre).add(new THREE.Vector3(0, dist, .001)); camera.up.set(0, 0, 1); }
else if (view === 'stem') { camera.position.set(0, L * 0.55, 95); camera.up.set(0, 1, 0); }
else { camera.position.copy(centre).add(new THREE.Vector3(dist * .87, dist * .25, dist * .5)); camera.up.set(0, 1, 0); }
camera.lookAt(view === 'stem' ? new THREE.Vector3(0, L * 0.55, 0) : centre); if (view === 'stem') camera.fov = 30;
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(800, 800); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8088, 1.5)); const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(4, L + 9, 6); key.target.position.copy(centre); scene.add(key.target); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 }); key.shadow.bias = -0.0005; scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(5, L + 4, -5); scene.add(fill);
const plant = buildPomponDahliaPlant('pomponDahlia', L, 3, null, { tier: 'high' }); plant.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(plant); renderer.render(scene, camera);
requestAnimationFrame(() => { window.__pomponReady = true; });
