import { Link, Outlet } from 'react-router';
import { X } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { DemoMenu } from '@/components/demo/DemoMenu';
import { buttonClasses } from '@/components/ui/Button';

/** Distraction-free shell for the borrowing flow. */
export function FocusLayout() {
  return (
    <div className="min-h-dvh bg-porcelain">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-5 sm:px-8">
          <Link to="/app" aria-label="ChopeLah home">
            <Logo size={30} />
          </Link>
          <div className="flex items-center gap-2">
            <DemoMenu />
            <Link to="/browse" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
              <X className="size-4" aria-hidden /> Exit
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[1120px] px-5 pb-28 pt-8 sm:px-8 sm:pt-10">
        <Outlet />
      </main>
    </div>
  );
}
