import { useEffect, useRef, useState } from 'react';

// El lector Bluetooth teclea una tecla cada ~36 ms, pero el enlace puede retrasar algunas (medido hasta ~65 ms).
// Una persona que escribe con calma pasa de 100 ms entre teclas.
const MAX_GAP_MS = 100;
const MIN_LENGTH = 4;

function isEditable(element: Element | null) {
  if (!(element instanceof HTMLElement)) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable;
}

const dialogOpen = () => !!document.querySelector('[role="dialog"], [role="alertdialog"]');

/**
 * Recibe las lecturas de un lector que funciona como teclado cuando ningún campo tiene el cursor
 * y no hay un diálogo abierto: teclas muy seguidas que terminan en Enter. Si el cursor está en un campo, lo respeta.
 */
export function useScannerKeys(onCode: (code: string) => void, enabled = true) {
  const latest = useRef(onCode);
  latest.current = onCode;

  useEffect(() => {
    if (!enabled) return;
    let buffer = '';
    let last = 0;
    const onKey = (event: KeyboardEvent) => {
      if (isEditable(event.target as Element) || dialogOpen()) {
        buffer = '';
        return;
      }
      const now = Date.now();
      const fast = now - last <= MAX_GAP_MS;
      last = now;
      if (event.key === 'Enter') {
        const code = buffer;
        buffer = '';
        if (fast && code.length >= MIN_LENGTH) {
          event.preventDefault();
          latest.current(code);
        }
        return;
      }
      if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) {
        buffer = '';
        return;
      }
      buffer = fast ? buffer + event.key : event.key;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/**
 * Dónde caerá la próxima lectura: en el buscador, en la página (sin cursor en ningún campo)
 * o en otro campo o diálogo, donde no se lee.
 */
export function useScannerTarget(searchId: string): 'search' | 'page' | 'paused' {
  const [target, setTarget] = useState<'search' | 'page' | 'paused'>('page');
  useEffect(() => {
    const update = () => {
      const active = document.activeElement;
      if (active?.id === searchId) setTarget('search');
      else setTarget(isEditable(active) || dialogOpen() ? 'paused' : 'page');
    };
    // focusout ocurre antes de que el foco llegue al siguiente elemento: se mide en el siguiente ciclo.
    const later = () => window.setTimeout(update, 0);
    update();
    document.addEventListener('focusin', later);
    document.addEventListener('focusout', later);
    const observer = new MutationObserver(later);
    observer.observe(document.body, { childList: true });
    return () => {
      document.removeEventListener('focusin', later);
      document.removeEventListener('focusout', later);
      observer.disconnect();
    };
  }, [searchId]);
  return target;
}
