// 通用 Toast 组件：支持普通文本提示与带操作按钮（如撤销）的无障碍播报
import { $ } from './util.js';

let toastTimer = 0;

export function hideToast() {
  clearTimeout(toastTimer);
  const t = $('#toast');
  if (t) t.classList.add('hidden');
}

export function toast(msg, ms = 1800, action = null) {
  let duration = 1800;
  let act = null;

  if (typeof ms === 'number') {
    duration = ms;
    act = action;
  } else if (ms && typeof ms === 'object') {
    duration = typeof ms.ms === 'number' ? ms.ms : (typeof ms.duration === 'number' ? ms.duration : 1800);
    act = ms.action || (ms.actionText ? { text: ms.actionText, onClick: ms.onAction || ms.onClick } : (ms.text ? ms : null));
  }

  let t = $('#toast');
  if (!t) {
    if (typeof document === 'undefined') return;
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast hidden';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    t.setAttribute('aria-atomic', 'true');
    const stage = $('.stage') || document.body;
    stage.appendChild(t);
  }

  clearTimeout(toastTimer);
  t.innerHTML = '';

  if (act && act.text && (typeof act.onClick === 'function' || typeof act.onAction === 'function')) {
    const handler = act.onClick || act.onAction;
    const textSpan = document.createElement('span');
    textSpan.textContent = msg;
    t.appendChild(textSpan);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = act.text;
    btn.onclick = (e) => {
      e.stopPropagation();
      try {
        handler();
      } finally {
        hideToast();
      }
    };
    t.appendChild(btn);
  } else {
    t.textContent = msg;
  }

  t.classList.remove('hidden');
  const live = $('#sr-live');
  if (live) live.textContent = t.textContent;

  if (duration > 0) {
    toastTimer = setTimeout(() => {
      t.classList.add('hidden');
    }, duration);
  }
}
