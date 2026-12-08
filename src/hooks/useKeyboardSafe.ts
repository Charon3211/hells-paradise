import { useEffect } from 'react';

/**
 * iOS keyboard stability: tracks the visual viewport and writes two facts:
 *  - `--kb-inset` on the shell (px) so floating UI (tab bar, rest timer,
 *    sheets) sits above the keyboard instead of under it;
 *  - `data-keyboard` on the shell so CSS can slide the tab bar away.
 * Layout (100dvh) itself never changes — no reflow, no jump.
 */
export function useKeyboardSafe(): void {
  useEffect(() => {
    const shell = document.documentElement;
    const vv = window.visualViewport;
    if (!vv) return;

    let raf = 0;
    const apply = (): void => {
      raf = 0;
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      shell.style.setProperty('--kb-inset', `${Math.round(inset)}px`);
      shell.dataset.keyboard = inset > 60 ? 'open' : 'closed';
    };
    const schedule = (): void => {
      if (raf == 0) raf = requestAnimationFrame(apply);
    };
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    apply();
    return () => {
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      if (raf != 0) cancelAnimationFrame(raf);
      shell.style.setProperty('--kb-inset', '0px');
      shell.dataset.keyboard = 'closed';
    };
  }, []);
}
