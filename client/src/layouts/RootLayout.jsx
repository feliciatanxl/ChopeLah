import { useEffect } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import { Toaster } from '@/components/ui/Misc';
import { AskAiWidget } from '@/features/assistant/AskAiWidget';

function useHashScroll() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [hash, pathname]);
}

/** Demo controls now live in each header (components/demo/DemoMenu.jsx) so they never cover content. */
export function RootLayout() {
  useHashScroll();
  return (
    <>
      <a href="#main" className="sr-only z-[100] rounded-lg bg-cobalt-500 px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <Outlet />
      <AskAiWidget />
      <Toaster />
      <ScrollRestoration getKey={(loc) => loc.pathname} />
    </>
  );
}
