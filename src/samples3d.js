// 3D 样品预览页（samples3d.html）：?type=rose3d|lily3d&state=bud|half|full&orient=front|side|nod&view=front|side&color=%23c8334a
// 只用于截图 / 查看，不进 app 主界面。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildSample3D, triCount, STATE_NAMES, ORIENT_NAMES, SAMPLES3D } from './models3d/index.js';

const q = new URLSearchParams(location.search);
const type = q.get('type') || 'rose3d', state = q.get('state') || 'half', orient = q.get('orient') || 'front', view = q.get('view') || 'front';
const W = +(q.get('w') || 800), H = +(q.get('h') || 800);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xefe9df);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a8070, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(30, 60, 40); scene.add(sun);
const g = buildSample3D(type, { state, orient, seed: 3, color: q.get('color') || undefined });
scene.add(g);
const head = g.userData.head, R = g.userData.headR;
const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 500);
const d = R * 3.2 + 9;
const off = view === 'side' ? new THREE.Vector3(d, d * 0.12, 0) : new THREE.Vector3(0, d * 0.12, d);
cam.position.copy(head).add(off); cam.lookAt(head);
renderer.render(scene, cam);
const tris = triCount(g);
document.getElementById('lab').textContent = `${SAMPLES3D[type].name} · ${STATE_NAMES[state]} · ${ORIENT_NAMES[orient]}朝向 · ${view === 'side' ? '侧视' : '正视'}镜头 · ${tris} 三角形`;
window.__sample = { tris, done: true };
