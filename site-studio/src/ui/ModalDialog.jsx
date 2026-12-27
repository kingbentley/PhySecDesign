// Story 1.21, K26: the native modal that isolates the page. Replaces the mechanics `AccountModal`
// (TwoStepRequiredDialog.jsx) and the session-ended dialog (main.jsx) each wrote: the dialog stack
// layer, `showModal()` and its fallback, reopening when the browser closes it, the key handler and
// the Tab trap. It never closes itself and never moves focus on close: the page does, in
// `onClosed`, and passes its content, names and the element focused on open (`headingRef`).

import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { openLayer } from '../modalLayer.js';
import { FOCUSABLE } from './focusable.js';

export function ModalDialog({ className, cardClassName, testId, labelledBy, label, headingRef, resumeOnClose, onClosed, children }) {
  const element = useRef(null);
  const layer = useRef(null);
  const status = useRef(null);
  const live = useRef(true);
  // The latest values, so the shell never calls a stale function when it closes.
  const resumeOnCloseNow = useRef(resumeOnClose);
  resumeOnCloseNow.current = resumeOnClose;
  const onClosedNow = useRef(onClosed);
  onClosedNow.current = onClosed;

  useLayoutEffect(() => {
    live.current = true;
    const previous = document.activeElement;
    const dialog = element.current;
    layer.current = openLayer({ element: dialog, isolate: true, status: status.current });
    // Opened as a modal; should that fail, it is shown as an ordinary fixed overlay over the inert
    // page (its style's z-index), so its content is never hidden.
    const open = () => {
      try { dialog?.showModal(); } catch { dialog?.setAttribute('open', ''); }
    };
    open();
    // Should the browser close it anyway (a close request it lets through), it is opened again at
    // once, with focus on its heading.
    const reopen = () => {
      if (!live.current || !dialog?.isConnected || dialog.open) return;
      open();
      headingRef.current?.focus();
    };
    dialog?.addEventListener('close', reopen);
    headingRef.current?.focus();
    return () => {
      live.current = false;
      dialog?.removeEventListener('close', reopen);
      if (dialog?.open) dialog.close();
      layer.current?.close({ resume: resumeOnCloseNow.current?.() === true });
      layer.current = null;
      onClosedNow.current?.({ previous });
    };
    // Opened once; the heading is the same element for the dialog's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function keydown(event) {
      if (!layer.current?.isTop()) return;
      const dialog = element.current;
      // A key whose target is outside the dialog (focus fell to the page's body as the dialog's
      // content changed) goes no further either: nothing behind the dialog acts on it.
      if (dialog && !dialog.contains(event.target)) event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent !== null || item === document.activeElement);
      if (items.length === 0) { event.preventDefault(); headingRef.current?.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = dialog.contains(active);
      const outOfOrder = inside && !items.includes(active);
      const beforeFirst = outOfOrder && Boolean(first.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_PRECEDING);
      const afterLast = outOfOrder && Boolean(last.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (event.shiftKey && (active === first || !inside || beforeFirst)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !inside || afterLast)) { event.preventDefault(); first.focus(); }
    }
    // Keys pressed in the dialog stop here, so the page's own shortcuts never act behind it.
    const dialog = element.current;
    const contain = (event) => event.stopPropagation();
    document.addEventListener('keydown', keydown, true);
    dialog?.addEventListener('keydown', contain);
    return () => {
      document.removeEventListener('keydown', keydown, true);
      dialog?.removeEventListener('keydown', contain);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <dialog
      ref={element} className={`ui-dialog-backdrop ui-dialog-backdrop-solid ${className}`} data-testid={testId} aria-modal="true" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label}
      closedby="none" onCancel={(event) => event.preventDefault()}
    >
      <div className={`ui-dialog ${cardClassName}`}>{children}</div>
      {/* For the page's short messages (`statusPlace` in modalLayer.js), which are not heard from behind the dialog. */}
      <div ref={status} className="sr-only" aria-live="polite"/>
    </dialog>,
    document.body,
  );
}
