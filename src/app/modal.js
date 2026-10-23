const modalState = new WeakMap();
const modalStack = [];

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isFocusable(el) {
  if (!el || el.disabled || el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('.hidden')) return false;
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0 && el.offsetWidth === 0 && el.offsetHeight === 0) {
    return false;
  }
  return true;
}

function getFocusableElements(modalEl) {
  return Array.from(modalEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isFocusable);
}

function focusFirst(modalEl) {
  const focusable = getFocusableElements(modalEl);
  if (focusable.length > 0) {
    focusable[0].focus();
  } else {
    const card = modalEl.querySelector('.modal-card') || modalEl;
    if (!card.hasAttribute('tabindex')) {
      card.setAttribute('tabindex', '-1');
    }
    card.focus();
  }
}

function handleKeydown(e) {
  if (modalStack.length === 0) return;
  const currentModal = modalStack[modalStack.length - 1];

  if (e.key === 'Escape' || e.key === 'Esc') {
    e.preventDefault();
    closeModal(currentModal);
    return;
  }

  if (e.key === 'Tab') {
    const focusable = getFocusableElements(currentModal);
    if (focusable.length === 0) {
      e.preventDefault();
      const card = currentModal.querySelector('.modal-card') || currentModal;
      card.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (e.shiftKey) {
      if (active === first || !currentModal.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (active === last || !currentModal.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
  }
}

function resolveElement(el) {
  if (typeof el === 'string') return document.querySelector(el);
  return el;
}

export function openModal(modalEl, triggerEl, options) {
  modalEl = resolveElement(modalEl);
  if (!modalEl) return;

  let opts = options;
  let trigger = resolveElement(triggerEl);
  if (triggerEl && typeof triggerEl === 'object' && !(triggerEl instanceof Element) && !triggerEl.nodeType) {
    opts = triggerEl;
    trigger = null;
  }

  modalEl.classList.remove('hidden');

  let state = modalState.get(modalEl);
  if (state) {
    if (opts && typeof opts.onClose === 'function') {
      state.onClose = opts.onClose;
    }
    if (trigger && (!state.triggerEl || !state.triggerEl.isConnected)) {
      state.triggerEl = trigger;
    }
    const idx = modalStack.indexOf(modalEl);
    if (idx !== -1) modalStack.splice(idx, 1);
    modalStack.push(modalEl);
    focusFirst(modalEl);
    return;
  }

  const active = document.activeElement;
  const returnEl = trigger || (active && active !== document.body ? active : null);

  const handleClick = (e) => {
    if (e.target === modalEl) {
      closeModal(modalEl);
    }
  };

  state = {
    triggerEl: returnEl,
    onClose: opts?.onClose || null,
    handleClick,
  };

  modalState.set(modalEl, state);
  modalEl.addEventListener('click', handleClick);

  modalStack.push(modalEl);
  if (modalStack.length === 1) {
    document.addEventListener('keydown', handleKeydown);
  }

  focusFirst(modalEl);
}

export function closeModal(modalEl) {
  modalEl = resolveElement(modalEl);
  if (!modalEl) return;
  modalEl.classList.add('hidden');

  const state = modalState.get(modalEl);
  if (!state) return;

  modalState.delete(modalEl);
  modalEl.removeEventListener('click', state.handleClick);

  const idx = modalStack.indexOf(modalEl);
  if (idx !== -1) {
    modalStack.splice(idx, 1);
  }
  if (modalStack.length === 0) {
    document.removeEventListener('keydown', handleKeydown);
  }

  try {
    state.onClose?.();
  } catch (err) {
    console.error('Modal onClose callback error:', err);
  }

  if (state.triggerEl && typeof state.triggerEl.focus === 'function') {
    try {
      state.triggerEl.focus();
    } catch {}
  }
}
