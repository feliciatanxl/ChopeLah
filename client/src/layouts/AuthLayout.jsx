import { Link, Outlet, useLocation } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { DemoMenu } from '@/components/demo/DemoMenu';
import { Mascot } from '@/components/brand/Mascot';
import { artUrl } from '@/components/equipment/EquipmentImage';

const COPY = {
  '/sign-in': ['Welcome back.', 'Your camera, laptop or headset is a few taps away.'],
  '/account-setup': ['Your campus kit, sorted.', 'Set up once with your student email, then chope anything in the catalogue.'],
  default: ['No stress, we got you.', 'Reset your password and get back to borrowing.'],
};

export function AuthLayout() {
  const { pathname } = useLocation();
  const [title, sub] = COPY[pathname] ?? COPY.default;
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex min-w-0 flex-col px-5 py-6 sm:px-10 lg:px-16">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="ChopeLah home">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <DemoMenu />
            <Link to="/" className="flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden /> Home
            </Link>
          </div>
        </div>
        <main id="main" className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <Outlet />
        </main>
        <p className="text-center text-xs text-ink-4">Demonstration build · authentication will be provided by Amazon Cognito</p>
      </div>

      <aside className="relative hidden overflow-hidden bg-cobalt-500 lg:block" aria-hidden>
        <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_70%_30%,#4f6dff_0%,transparent_70%)]" />
        <svg className="absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden>
          <defs>
            <pattern id="auth-grid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M44 0H0v44" fill="none" stroke="#fff" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#auth-grid)" />
        </svg>
        <div className="relative flex h-full flex-col justify-center gap-14 p-14 xl:p-16">
          <div>
            <p className="font-display text-sm font-semibold uppercase tracking-[0.12em] text-butter-300">See it. Chope it. Borrow it.</p>
            <h2 className="mt-4 max-w-md text-[44px] font-extrabold leading-[1.05] text-white">{title}</h2>
            <p className="mt-4 max-w-sm text-lg text-white/80">{sub}</p>
          </div>
          <div className="relative mx-auto h-[380px] w-full max-w-[520px]">
            <img src={artUrl('laptop-macbook-air')} alt="" className="absolute left-0 top-6 w-[62%] drop-shadow-2xl" />
            <img src={artUrl('headphones-sony-xm5')} alt="" className="absolute right-0 top-0 w-[44%]" />
            <div className="absolute bottom-4 right-6 w-[260px] rotate-[3deg] rounded-[20px] bg-white p-4 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-ink-3">CL-7KQ2MX</span>
                <span className="rounded-md bg-success-soft px-2 py-0.5 text-[11px] font-bold text-success">Approved</span>
              </div>
              <p className="mt-2 font-display text-base font-bold text-ink">Sony Alpha A6400</p>
              <p className="text-xs text-ink-3">Collect at Media Loan Counter</p>
              <div className="perforation my-3 h-3 text-porcelain" />
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-4">Unit</p>
                  <p className="font-mono text-sm font-bold">CAM-002</p>
                </div>
                <div className="grid grid-cols-5 gap-0.5">
                  {Array.from({ length: 25 }, (_, i) => (
                    <span key={i} className={`size-1.5 ${[0, 1, 3, 5, 7, 9, 11, 12, 14, 16, 18, 20, 21, 23, 24].includes(i) ? 'bg-navy-900' : 'bg-transparent'}`} />
                  ))}
                </div>
              </div>
            </div>
            <Mascot size={150} mood="happy" pose="wave" className="absolute -bottom-2 left-6" blink />
          </div>
        </div>
      </aside>
    </div>
  );
}
