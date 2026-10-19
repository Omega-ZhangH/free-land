// 扫描 GLB 压缩（KHR_mesh_quantization）后的两处坑：
// 1) 归一化整数顶点烤节点矩阵前必须先转 Float32（dequantizeGeometry）；
// 2) 花头节点自带反量化缩放、原点在包围盒中心，缩放花头要以花颈为支点、乘在原缩放上（scaleHeadAboutNeck）。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { dequantizeGeometry } from '../../src/scan/scanStems.js';
import { scaleHeadAboutNeck, setHeadScale } from '../../src/scan/loadScanStem.js';

const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('Int16 归一化顶点 → Float32，数值按归一化还原', () => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Int16Array([32767, -32767, 0, 16384, 0, -16384]), 3, true));
  dequantizeGeometry(geo);
  const p = geo.getAttribute('position');
  assert.ok(p.array instanceof Float32Array);
  assert.equal(p.normalized, false);
  close(p.getX(0), 1); close(p.getY(0), -1); close(p.getZ(0), 0);
  close(p.getX(1), 16384 / 32767); close(p.getZ(1), -16384 / 32767);
});

test('Uint8 归一化法线也转换；Float32 原样保留（同一个对象）', () => {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array([1, 2, 3]), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', new THREE.BufferAttribute(new Uint8Array([255, 0, 51]), 3, true));
  dequantizeGeometry(geo);
  assert.equal(geo.getAttribute('position'), pos);
  const n = geo.getAttribute('normal');
  assert.ok(n.array instanceof Float32Array);
  close(n.getX(0), 1); close(n.getY(0), 0); close(n.getZ(0), 0.2);
});

test('先反量化再 applyMatrix4：超过 1 的数值不被夹回 [-1, 1]', () => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Int16Array([32767, 32767, -32767]), 3, true));
  dequantizeGeometry(geo);
  geo.applyMatrix4(new THREE.Matrix4().makeScale(8.5, 8.5, 8.5).setPosition(1, 20, 3));
  const p = geo.getAttribute('position');
  close(p.getX(0), 9.5); close(p.getY(0), 28.5); close(p.getZ(0), -5.5);
});

function quantizedHead() {
  // 花头节点：反量化缩放 8、原点在包围盒中心（不是花颈）
  const head = new THREE.Group();
  head.scale.setScalar(8); head.position.set(-5, 24, 10);
  head.userData.ikebanaScanStem = { role: 'flower_head', index: 0, neck: [-5, 17, 2] };
  return head;
}

test('scaleHeadAboutNeck：s = 1 保持 GLB 原变换（不抹掉反量化缩放）', () => {
  const head = scaleHeadAboutNeck(quantizedHead(), 1);
  assert.deepEqual(head.scale.toArray(), [8, 8, 8]);
  assert.deepEqual(head.position.toArray(), [-5, 24, 10]);
});

test('scaleHeadAboutNeck：以花颈为支点缩放，花颈不动，多次调用不累积', () => {
  const head = quantizedHead();
  const neck = new THREE.Vector3(-5, 17, 2);
  // 花颈在花头局部坐标里的位置（缩放前）
  head.updateMatrix();
  const local = neck.clone().applyMatrix4(head.matrix.clone().invert());
  for (const s of [1.5, 0.5, 2]) {
    scaleHeadAboutNeck(head, s);
    head.updateMatrix();
    assert.deepEqual(head.scale.toArray(), [8 * s, 8 * s, 8 * s]);
    const w = local.clone().applyMatrix4(head.matrix);
    close(w.x, neck.x); close(w.y, neck.y); close(w.z, neck.z);
  }
  scaleHeadAboutNeck(head, 1);
  assert.deepEqual(head.position.toArray(), [-5, 24, 10]);
});

test('setHeadScale 走同一逻辑', () => {
  const head = quantizedHead();
  const stem = new THREE.Group(); stem.userData = { heads: [head] };
  setHeadScale(stem, 2);
  assert.equal(stem.userData.headScale, 2);
  assert.deepEqual(head.scale.toArray(), [16, 16, 16]);
  assert.deepEqual(head.position.toArray(), [-5, 31, 18]);
});
