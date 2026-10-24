// 撤销 / 重做：以 JSON 快照记录 state；滑块等连续操作先存 pending，松手（change）时提交为一步
import { $ } from './util.js';
import { app, hooks } from './store.js';

export const undoStack = [], redoStack = [];
let pending = null;
export const snapshot = () => JSON.stringify(app.state);
/** 开始一个连续操作（滑块拖动等）：只在第一次时记录快照 */
export function beginPending() { if (!pending) pending = snapshot(); }
/** v3.1：放弃当前连续操作的快照（手势结束时数值没变，不留空撤销） */
export function cancelPending() { pending = null; }
export function commitPending() { if (pending) { undoStack.push(pending); redoStack.length = 0; pending = null; updateHistoryButtons(); } }
export function record() { commitPending(); undoStack.push(snapshot()); if (undoStack.length > 150) undoStack.shift(); redoStack.length = 0; updateHistoryButtons(); }
/** 拖动结束：把拖动开始时的快照作为一步撤销 */
export function pushUndo(snap) { undoStack.push(snap); redoStack.length = 0; updateHistoryButtons(); }
function restore(json) {
  const st = JSON.parse(json);
  if (st.water == null) st.water = 0.6;
  app.state = st;
  app.nextId = Math.max(app.nextId, ...st.stems.map(s => s.id + 1), 1);
  if (!st.stems.find(s => s.id === app.selectedId)) app.selectedId = null;
  hooks.sync();
}
export function undo() { if (!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); updateHistoryButtons(); }
export function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); updateHistoryButtons(); }
export function updateHistoryButtons() {
  $('#btn-undo').disabled = !undoStack.length;
  $('#btn-redo').disabled = !redoStack.length;
  $('#btn-clear').disabled = !app.state.stems.length;
}
/** 把最近一步撤销重新打开为进行中的操作（连续滚轮在慢设备上被拆成多段时合并为一步） */
export function reopenLast(depth) { if (pending || undoStack.length !== depth || !depth) return false; pending = undoStack.pop(); return true; }
export const undoDepthNow = () => undoStack.length;
