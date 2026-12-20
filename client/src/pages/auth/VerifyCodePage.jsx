import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FieldError } from '@/components/ui/Field';
import { startPasswordReset, verifyResetCode } from '@/services/auth';
import { toast } from '@/store/toast';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';

export default function VerifyCodePage() {
  useDocumentTitle('Verify code');
  const { state } = useLocation();
  const navigate = useNavigate();
  const [digits, setDigits] = useState(Array(6).fill(''));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refs = useRef([]);
  const code = digits.join('');

  const set = (i, v) => {
    const clean = v.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = clean.slice(0, 6).split('');
      setDigits([...next, ...Array(6 - next.length).fill('')]);
      refs.current[Math.min(5, next.length)]?.focus();
      return;
    }
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < 5) refs.current[i + 1]?.focus();
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await verifyResetCode(code);
      navigate('/reset-password', { state: { verified: true } });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Link to="/forgot-password" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Change email
      </Link>
      <h1 className="mt-6 text-[32px] font-extrabold leading-tight">Check your inbox</h1>
      <p className="mt-2 text-[15px] text-ink-3">We sent a 6-digit code to {state?.destination ?? 'your school email'}.</p>
      <form onSubmit={submit} className="mt-8">
        <fieldset>
          <legend className="mb-3 text-sm font-semibold">Verification code</legend>
          <div className="flex gap-2 sm:gap-3">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => (refs.current[i] = el)}
                value={d}
                onChange={(e) => set(i, e.target.value)}
                onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && refs.current[i - 1]?.focus()}
                inputMode="numeric"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                aria-label={`Digit ${i + 1}`}
                aria-invalid={error ? true : undefined}
                className={cn('num h-14 w-full min-w-0 rounded-xl bg-white text-center font-display text-2xl font-bold ring-1 ring-inset ring-line-strong focus:outline-none focus:ring-2 focus:ring-cobalt-500', error && 'ring-danger')}
              />
            ))}
          </div>
          <FieldError>{error}</FieldError>
        </fieldset>
        <Button type="submit" size="lg" className="mt-6 w-full" disabled={code.length !== 6} loading={busy}>
          Verify
        </Button>
      </form>
      <button
        type="button"
        onClick={async () => {
          setError('');
          try {
            await startPasswordReset(state?.destination ?? '');
            toast.info('A new verification code has been sent.');
          } catch (err) {
            setError(err.message || 'Password recovery is temporarily unavailable. Please try again later.');
          }
        }}
        className="mt-5 w-full text-center text-sm font-semibold text-cobalt-600 hover:underline"
      >
        Didn’t get it? Resend code
      </button>
    </div>
  );
}
