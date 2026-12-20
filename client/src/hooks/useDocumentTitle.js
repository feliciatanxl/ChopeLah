import { useEffect } from 'react';

export function useDocumentTitle(title, { raw = false } = {}) {
  useEffect(() => {
    document.title = raw ? title : `${title} · ChopeLah`;
  }, [title, raw]);
}
