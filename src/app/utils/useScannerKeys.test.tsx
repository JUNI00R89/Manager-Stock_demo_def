import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScannerKeys } from './useScannerKeys';

function Probe({ onCode }: { onCode: (code: string) => void }) {
  useScannerKeys(onCode);
  return (
    <div>
      <input aria-label="Cantidad" />
    </div>
  );
}

/** Teclea como el lector Bluetooth: una tecla cada 36 ms y Enter al final. */
function type(text: string, gap = 36, target: EventTarget = document.body) {
  for (const key of [...text, 'Enter']) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    vi.advanceTimersByTime(gap);
  }
}

describe('lecturas del lector cuando ningún campo tiene el cursor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('diez lecturas seguidas llegan completas y en orden', () => {
    const onCode = vi.fn();
    render(<Probe onCode={onCode} />);
    const codes = Array.from({ length: 10 }, (_, i) => `770000000${i}`);
    for (const code of codes) {
      type(code);
      vi.advanceTimersByTime(800);
    }
    expect(onCode.mock.calls.map(call => call[0])).toEqual(codes);
  });

  it('tolera un enlace Bluetooth más lento (teclas cada 80 ms)', () => {
    const onCode = vi.fn();
    render(<Probe onCode={onCode} />);
    type('7700000003', 80);
    expect(onCode).toHaveBeenCalledWith('7700000003');
  });

  it('la escritura lenta de una persona no cuenta como lectura', () => {
    const onCode = vi.fn();
    render(<Probe onCode={onCode} />);
    type('12345', 180);
    expect(onCode).not.toHaveBeenCalled();
  });

  it('respeta el cursor de otro campo', () => {
    const onCode = vi.fn();
    const { getByLabelText } = render(<Probe onCode={onCode} />);
    const field = getByLabelText('Cantidad');
    field.focus();
    type('7700000001', 36, field);
    expect(onCode).not.toHaveBeenCalled();
  });

  it('no lee mientras hay un diálogo abierto', () => {
    const onCode = vi.fn();
    render(<Probe onCode={onCode} />);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    type('7700000001');
    expect(onCode).not.toHaveBeenCalled();
  });

  it('una lectura cortada (pausa larga en medio) no se mezcla con la siguiente', () => {
    const onCode = vi.fn();
    render(<Probe onCode={onCode} />);
    for (const key of '7700') document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    vi.advanceTimersByTime(2000);
    type('7700000002');
    expect(onCode).toHaveBeenCalledTimes(1);
    expect(onCode).toHaveBeenCalledWith('7700000002');
  });
});
