import { useEffect, useLayoutEffect, useState } from 'react';

export type WorkspaceLayout = 'phone' | 'tablet' | 'desktop';
export const layoutForWidth = (width: number): WorkspaceLayout =>
  width < 700 ? 'phone' : width < 1200 ? 'tablet' : 'desktop';

export function useWorkspaceShell() {
  const [layout, setLayout] = useState(() => layoutForWidth(window.innerWidth));
  const [leftOpen, setLeft] = useState(() => window.innerWidth >= 700);
  const [rightOpen, setRight] = useState(() => window.innerWidth >= 1200);

  useEffect(() => {
    const update = () => setLayout(layoutForWidth(window.innerWidth));
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Reset shell defaults before the arrangement hook applies its preset, before paint.
  useLayoutEffect(() => {
    setLeft(layout !== 'phone');
    setRight(layout === 'desktop');
  }, [layout]);

  const setLeftOpen = (open: boolean) => {
    setLeft(open);
    if (open && layout !== 'desktop') setRight(false);
  };
  const setRightOpen = (open: boolean) => {
    setRight(open);
    if (open && layout !== 'desktop') setLeft(false);
  };

  useEffect(() => {
    if (layout !== 'phone' || (!leftOpen && !rightOpen)) return;
    const trigger = document.activeElement as HTMLElement | null;
    const panel = document.getElementById(leftOpen ? 'browser-panel' : 'inspector-panel');
    if (!panel) return;
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
    )).filter(el => el.getClientRects().length > 0);
    const frame = requestAnimationFrame(() => (panel.querySelector<HTMLElement>('[aria-label="Close browser"], [aria-label="Close inspector"]') || focusable()[0] || panel).focus());
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setLeft(false);
        setRight(false);
      }
      if (event.key === 'Tab') {
        const items = focusable();
        const first = items[0], last = items[items.length - 1];
        if (!first) { event.preventDefault(); panel.focus(); return; }
        if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
    };
    panel.addEventListener('keydown', keydown);
    return () => {
      cancelAnimationFrame(frame);
      panel.removeEventListener('keydown', keydown);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [layout, leftOpen, rightOpen]);

  return { layout, leftOpen, rightOpen, setLeftOpen, setRightOpen };
}
