import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X, TriangleExclamationPoint } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, IconButton } from './Button';

const FOCUSABLE = 'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Focus trap + Escape + scroll lock + focus restore. */
function useDialogBehaviour(open, onClose, ref) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const auto = el.querySelector('[data-autofocus]') ?? el.querySelector(FOCUSABLE);
      (auto ?? el).focus();
    }, 20);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
      if (e.key === 'Tab' && ref.current) {
        const nodes = [...ref.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (prev && prev.focus) prev.focus();
    };
  }, [open, onClose, ref]);
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md', className, hideClose }) {
  const ref = useRef(null);
  const titleId = useId();
  const descId = useId();
  useDialogBehaviour(open, onClose, ref);
  const widths = { sm: 'max-w-[420px]', md: 'max-w-[560px]', lg: 'max-w-[760px]', xl: 'max-w-[960px]' };
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-navy-950/45 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.985 }}
            transition={{ type: 'spring', damping: 30, stiffness: 380 }}
            className={cn('relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-white shadow-lg outline-none sm:rounded-[22px]', widths[size], className)}
          >
            {(title || !hideClose) && (
              <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
                <div className="min-w-0">
                  {title && (
                    <h2 id={titleId} className="text-lg font-bold">
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p id={descId} className="mt-1 text-sm text-ink-3">
                      {description}
                    </p>
                  )}
                </div>
                {!hideClose && <IconButton label="Close" icon={X} size="icon-sm" onClick={onClose} className="-mr-2 -mt-1" />}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">{children}</div>
            {footer && <div className="flex flex-col-reverse gap-2 border-t border-line bg-porcelain/60 px-6 py-4 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, description, children, footer, side = 'right', width = 'max-w-[480px]', className }) {
  const ref = useRef(null);
  const titleId = useId();
  useDialogBehaviour(open, onClose, ref);
  const from = side === 'right' ? { x: '100%' } : side === 'left' ? { x: '-100%' } : { y: '100%' };
  const pos = side === 'right' ? 'right-0 top-0 h-full' : side === 'left' ? 'left-0 top-0 h-full' : 'bottom-0 left-0 right-0 max-h-[88dvh] rounded-t-[24px]';
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div className="absolute inset-0 bg-navy-950/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.aside
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            initial={from}
            animate={{ x: 0, y: 0 }}
            exit={from}
            transition={{ type: 'spring', damping: 34, stiffness: 360 }}
            className={cn('absolute flex w-full flex-col bg-white shadow-lg outline-none', pos, side !== 'bottom' && width, className)}
          >
            {title !== undefined && (
              <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <h2 id={titleId} className="truncate text-lg font-bold">
                    {title}
                  </h2>
                  {description && <p className="mt-0.5 text-sm text-ink-3">{description}</p>}
                </div>
                <IconButton label="Close" icon={X} size="icon-sm" onClick={onClose} className="-mr-1.5" />
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
            {footer && <div className="flex gap-2 border-t border-line px-5 py-4 sm:px-6">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Confirmation for destructive / irreversible actions. */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', tone = 'danger', children, loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      hideClose
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Keep it
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-4 pt-3">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-cobalt-50 text-cobalt-600')}>
          <TriangleExclamationPoint className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold">{title}</h2>
          {description && <p className="mt-1 text-sm text-ink-2">{description}</p>}
          {children}
        </div>
      </div>
    </Modal>
  );
}

/** Small helper for "open state + payload" dialogs. */
export function useDisclosure(initial = null) {
  const [state, setState] = useState(initial);
  return { value: state, open: (v = true) => setState(v), close: () => setState(null), isOpen: state !== null && state !== false };
}
