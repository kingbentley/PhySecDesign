// Story 1.21, K26: the panel over the page. Replaces the mechanics the invite panel (InvitePanel.jsx)
// and My account (MyAccount.jsx) each wrote: the dialog stack layer, the key handler and the Tab
// trap. The page keeps its own `createPortal`, initial focus, focus on close and busy rules, and
// decides in `onRequestClose` whether Escape closes the panel; this part never closes itself.

import { useLayoutEffect, useRef } from 'react';
import { openLayer } from '../modalLayer.js';
import { FOCUSABLE } from './focusable.js';

export function PanelDialog({ className, panelClassName, labelledBy, onRequestClose, onResume, children }) {
  const panel = useRef(null);
  const layer = useRef(null);
  const status = useRef(null);
  // The latest values, so the key handler is registered once and never calls a stale function.
  const onRequestCloseNow = useRef(onRequestClose);
  onRequestCloseNow.current = onRequestClose;
  const onResumeNow = useRef(onResume);
  onResumeNow.current = onResume;

  // The dialog stack: the key handler below acts only while this panel is the top dialog, so a
  // dialog opened over it takes Tab and Escape. A layout effect, so Escape and the Tab trap work
  // from the moment the panel can be seen.
  useLayoutEffect(() => {
    layer.current = openLayer({ element: panel.current, status: status.current, onResume: () => { onResumeNow.current?.(); } });
    return () => {
      layer.current?.close();
      layer.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    function keydown(event) {
      if (layer.current && !layer.current.isTop()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onRequestCloseNow.current?.();
        return;
      }
      const dialog = panel.current;
      if (event.key !== 'Tab' || !dialog) return;
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = dialog.contains(active);
      // Focus on something that is not in the Tab order, such as the dialog's heading, which takes
      // focus on opening and comes before every item: Shift+Tab from before the first item, or Tab
      // from after the last, would leave the dialog.
      const outOfOrder = inside && !items.includes(active);
      const beforeFirst = outOfOrder && Boolean(first.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_PRECEDING);
      const afterLast = outOfOrder && Boolean(last.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (event.shiftKey && (active === first || !inside || beforeFirst)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !inside || afterLast)) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', keydown, true);
    return () => document.removeEventListener('keydown', keydown, true);
  }, []);

  return (
    <div className={`ui-dialog-backdrop ui-dialog-backdrop-dim ${className}`}>
      <div ref={panel} className={`ui-panel ui-panel-raised ${panelClassName}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
        {/* For the page's short messages (`statusPlace` in modalLayer.js), which are not heard from behind the dialog. */}
        <div ref={status} className="sr-only" aria-live="polite"/>
      </div>
    </div>
  );
}
