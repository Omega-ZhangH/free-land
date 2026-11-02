// 选中指示：3D 里加粗高亮框（overlays.selBox）+ 画面上跟随花头的名称标签
import * as THREE from 'three';
import { PLANTS } from '../plants.js';
import { selected } from './store.js';
import { camera, canvas, beforeRender } from './renderer.js';
import { selBox } from './overlays.js';

const el = document.createElement('div');
el.id = 'sel-label'; el.className = 'sel-label hidden'; el.setAttribute('aria-hidden', 'true');
canvas.parentElement.appendChild(el);
const _v = new THREE.Vector3();
let lastName = '';
beforeRender.push(() => {
  const s = selected();
  if (!s || !selBox.visible) { el.classList.add('hidden'); return; }
  const b = selBox.box;
  _v.set((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2).project(camera);
  const name = PLANTS[s.type]?.name || s.type;
  if (name !== lastName) { el.textContent = name; lastName = name; }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const x = (_v.x + 1) / 2 * w + canvas.offsetLeft, y = (1 - _v.y) / 2 * h + canvas.offsetTop;
  const off = _v.z > 1 || x < 0 || x > w + canvas.offsetLeft;
  el.classList.toggle('hidden', off);
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(48, y - 10))}px) translate(-50%, -100%)`;
});
