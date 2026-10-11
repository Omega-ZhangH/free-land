/**
 * 插点物理接口的唯一接入点。适配层和示例只从这里导入，换实现只改本文件最后一行。
 *
 * 当前实现：insphys/src/insertion-physics.js，是 Coding 于 10-11 00:18 提供的正式导出
 * （/workspace/cursor-insphys/src/ 的只读副本，含 API.md 和 test/）。与之前从对话记录回放的
 * vendor/ 版本逐字节相同（diff 无差异），vendor/ 仅作溯源保留。
 *
 * @typedef {{x: number, y: number, z: number}} Vec3
 * @typedef {{x: number, z: number, y?: number}} InsertPoint 瓶口平面上的插点（厘米），开窗时 y 可选
 * @typedef {'free'|'kenzan'|'window'|'ring'|{type: string, azimuth?: number, halfArc?: number}} Mechanic
 * @typedef {{kind: 'rim'|'wall'|'pin'|'window'|'ring'|'bottom', point: Vec3, normal?: Vec3}} Contact
 *
 * @typedef {object} ResolveArgs
 * @property {object} stem 花枝：type、length（总长）、tilt、rot（角度，0 = +Z，90 = +X）、headScale、stemR
 * @property {object} vessel 器皿：height、openR、bottomY、insertLen、baseR、mass、innerR(y)、kenzan…
 * @property {Mechanic} [mechanic]
 * @property {InsertPoint} [insertPoint]
 * @property {number} [depth] 入深（厘米）
 *
 * @typedef {object} ResolvedStem
 * @property {string|null} id
 * @property {string} mechanic
 * @property {{x: number, z: number}} insertPoint 物理吸附后的插点
 * @property {number} depth 物理截断后的入深
 * @property {number} visible 露出长度 = length − depth
 * @property {number} length
 * @property {Vec3} base
 * @property {Vec3} pivot
 * @property {Vec3|null} mouth
 * @property {Vec3} entry
 * @property {Vec3} tip
 * @property {Vec3} direction
 * @property {number} tilt 实际倾斜
 * @property {number} maxTilt
 * @property {number} requestedTilt
 * @property {number} rot
 * @property {Contact[]} contacts
 * @property {'pin'|'ring'|'window'|'wall'|'rim'|'rim-wall'|'bottom'|'none'} support
 * @property {{score: number, reason: string}} stability score 0–100，reason 如「插得太浅，容易倒」
 * @property {boolean} shallow
 * @property {boolean} comOut
 *
 * @typedef {{a: string, b: string, point: Vec3}} StemPair
 * @typedef {{stems: ResolvedStem[], crossings: StemPair[], collisions: StemPair[]}} Arrangement
 *
 * resolveStem(args: ResolveArgs): ResolvedStem
 * recomputeArrangement(stems: object[], vessel: object, mechanic?: Mechanic): Arrangement
 *   （每枝需带 insertPoint 和 depth）
 * snapWindow(insertPoint, vessel, mechanic, stemR?): {azimuth, rot, entry: Vec3, spec: {y0, y1, …}}
 */
export {
  resolveStem, recomputeArrangement, migrateStem,
  snapKenzan, snapRing, snapWindow, snapHex, MECHANICS,
} from './insertion-physics.js';
