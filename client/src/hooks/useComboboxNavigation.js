import { useState } from 'react';

/**
 * Keyboard model shared by the search comboboxes (ARIA 1.2 combobox + listbox):
 * ArrowDown / ArrowUp move the highlighted option (opening the list if needed),
 * Enter picks the highlighted option or submits the free-text search,
 * Escape closes the list and clears the highlight.
 */
export function useComboboxNavigation({ count, onPick, onSubmit }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (count ? Math.min(count - 1, a + 1) : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(-1, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setOpen(false);
      if (open && active >= 0 && active < count) onPick(active);
      else onSubmit();
    } else if (e.key === 'Escape') {
      if (open) e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  return {
    open,
    active,
    setActive,
    onKeyDown,
    show: () => setOpen(true),
    hide: () => {
      setOpen(false);
      setActive(-1);
    },
    onInput: () => {
      setOpen(true);
      setActive(-1);
    },
  };
}
