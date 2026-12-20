import { useEffect, useId, useRef, useState, cloneElement } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

/**
 * Accessible dropdown menu (menu button pattern): arrow keys, Home/End,
 * Escape to close, focus returns to the trigger.
 */
export function Menu({ trigger, items, align = 'end', width = 'w-60', header, className }) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const listRef = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!listRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    requestAnimationFrame(() => listRef.current?.querySelector('[role="menuitem"]:not([aria-disabled="true"])')?.focus());
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };

  const onKeyDown = (e) => {
    const nodes = [...listRef.current.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
    const i = nodes.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      nodes[(i + 1) % nodes.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nodes[(i - 1 + nodes.length) % nodes.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      nodes[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      nodes[nodes.length - 1]?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      close(e.key === 'Escape');
    }
  };

  return (
    <div className={cn('relative', className)}>
      {cloneElement(trigger, {
        ref: btnRef,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? id : undefined,
        onClick: () => setOpen((o) => !o),
        onKeyDown: (e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        },
      })}
      <AnimatePresence>
        {open && (
          <motion.div
            ref={listRef}
            id={id}
            role="menu"
            onKeyDown={onKeyDown}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={cn('absolute z-50 mt-2 origin-top overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-line', align === 'end' ? 'right-0' : 'left-0', width)}
          >
            {header}
            {items.map((item, idx) => {
              if (item.type === 'separator') return <div key={`sep-${idx}`} role="separator" className="my-1.5 h-px bg-line" />;
              if (item.type === 'label') return <div key={`lbl-${idx}`} className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ink-4">{item.label}</div>;
              const Icon = item.icon;
              const cls = cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium outline-none transition-colors',
                item.danger ? 'text-danger focus:bg-danger-soft hover:bg-danger-soft' : 'text-ink-2 hover:bg-mist hover:text-ink focus:bg-mist focus:text-ink',
                item.active && 'bg-cobalt-50 text-cobalt-700',
              );
              const content = (
                <>
                  {Icon && <Icon className="size-[18px] shrink-0 opacity-80" aria-hidden />}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && <span className="text-xs text-ink-4">{item.hint}</span>}
                </>
              );
              return item.to ? (
                <Link key={item.label} to={item.to} role="menuitem" tabIndex={-1} className={cls} onClick={() => close(false)}>
                  {content}
                </Link>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className={cls}
                  onClick={() => {
                    close(false);
                    item.onSelect?.();
                  }}
                >
                  {content}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
