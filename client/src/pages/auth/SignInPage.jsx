import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, GraduationCap, BriefcaseBusiness, TriangleExclamationPoint, ArrowRight, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Field';
import { demoSignIn, listLocalTestAccounts, localTestSignIn, passwordSignIn, startCognitoPkceSignIn } from '@/services/auth';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { DEMO_ACCOUNTS } from '@/mocks/users';
import { toast } from '@/store/toast';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your school email').email('That doesn’t look like an email address'),
  password: z.string().min(1, 'Enter your password'),
});

export default function SignInPage() {
  useDocumentTitle('Sign in');
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(null);
  const [localAccounts, setLocalAccounts] = useState([]);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });
  const { errors, isSubmitting } = formState;

  useEffect(() => {
    if (!config.localTestAuth) return;
    listLocalTestAccounts().then(setLocalAccounts).catch(() => setLocalAccounts([]));
  }, []);

  const redirectAfterSignIn = (u) => {
    const dest =
      from && !(u.role === 'staff' && (from.startsWith('/app') || from.startsWith('/borrow'))) && !(u.role === 'student' && from.startsWith('/staff'))
        ? from
        : u.role === 'staff'
          ? '/staff'
          : '/app';
    navigate(dest, { replace: true });
  };

  const onSubmit = async (values) => {
    setFormError('');
    try {
      const u = await passwordSignIn(values);
      await useApiData.getState().refreshAfterMutation(['all']);
      toast.success(`Welcome, ${u.firstName}`);
      redirectAfterSignIn(u);
    } catch (e) {
      setFormError(e.message);
    }
  };

  const demo = async (userId) => {
    setBusy(userId);
    try {
      const u = await demoSignIn(userId);
      toast.success(`Welcome, ${u.firstName}`, { description: u.role === 'staff' ? 'Signed in to the staff portal (demo).' : 'Signed in as a demo student.' });
      redirectAfterSignIn(u);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const localTest = async (userId) => {
    setBusy(userId);
    try {
      const u = await localTestSignIn(userId);
      await useApiData.getState().refreshAfterMutation(['all']);
      toast.success(`Welcome, ${u.firstName}`, { description: u.role === 'staff' ? 'Signed in to staff portal (local test API).' : 'Signed in as student (local test API).' });
      redirectAfterSignIn(u);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <h1 className="text-[32px] font-extrabold leading-tight">Sign in</h1>
      <p className="mt-2 text-[15px] text-ink-3">Use your school account to borrow and manage equipment.</p>

      {from && (
        <p className="mt-5 flex items-center gap-2 rounded-xl bg-cobalt-50 px-3.5 py-2.5 text-[13px] font-medium text-cobalt-800">
          <Info className="size-4 shrink-0" aria-hidden /> Sign in to continue where you left off.
        </p>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-4">
        <FormField label="School email" error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="username" icon={Mail} placeholder="name@student.demo.edu.sg" size="lg" />}
        </FormField>
        <FormField label="Password" error={errors.password?.message}>
          {(p) => <Input {...p} {...register('password')} type="password" autoComplete="current-password" icon={Lock} placeholder="••••••••" size="lg" />}
        </FormField>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-semibold text-cobalt-600 hover:underline">
            Forgot password?
          </Link>
        </div>
        {config.apiMode === 'http' && !config.cognitoConfigured && !formError && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl bg-mist px-3.5 py-3 text-[13px] font-medium text-ink-2">
            <Info className="mt-px size-4 shrink-0 text-ink-3" aria-hidden />
            Amazon Cognito sign-in is disabled until `VITE_COGNITO_USER_POOL_ID` and `VITE_COGNITO_CLIENT_ID` are configured.
          </div>
        )}
        {config.apiMode === 'http' && config.cognitoConfigured && config.cognito.hasCustomApiScope && !config.cognitoPkceConfigured && !formError && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl bg-mist px-3.5 py-3 text-[13px] font-medium text-ink-2">
            <Info className="mt-px size-4 shrink-0 text-ink-3" aria-hidden />
            Set `VITE_COGNITO_DOMAIN` to enable Cognito Hosted UI (OAuth 2.0 PKCE) for custom scope `{config.cognito.scope}`.
          </div>
        )}
        {formError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
            <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
            {formError}
          </div>
        )}
        {config.apiMode === 'http' && config.cognitoPkceConfigured && (
          <Button type="button" size="lg" className="w-full" onClick={() => startCognitoPkceSignIn(from)} disabled={Boolean(busy)}>
            Sign in with Campus SSO (Cognito PKCE)
          </Button>
        )}
        {(!config.cognitoPkceConfigured || !config.cognito.hasCustomApiScope) && (
          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={isSubmitting}
            disabled={config.apiMode === 'http' && (!config.cognitoConfigured || (config.cognito.hasCustomApiScope && !config.cognitoPkceConfigured)) && !formError}
          >
            Sign in
          </Button>
        )}
      </form>

      {config.demoAuth && (
        <section aria-labelledby="demo-title" className="mt-9">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <h2 id="demo-title" className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-4">
              Demonstration access
            </h2>
            <span className="h-px flex-1 bg-line" />
          </div>
          <ul className="mt-4 space-y-2">
            {DEMO_ACCOUNTS.map((a) => {
              const Icon = a.userId.startsWith('staff') ? BriefcaseBusiness : GraduationCap;
              return (
                <li key={a.userId}>
                  <button
                    type="button"
                    onClick={() => demo(a.userId)}
                    disabled={Boolean(busy)}
                    className={cn('group flex w-full items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left ring-1 ring-line transition-[box-shadow,transform] hover:shadow-md disabled:opacity-60', busy === a.userId && 'ring-2 ring-cobalt-500')}
                  >
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', a.userId.startsWith('staff') ? 'bg-navy-900 text-butter-300' : 'bg-cobalt-50 text-cobalt-600')}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold text-ink">Continue as {a.label}</span>
                      <span className="block truncate text-[13px] text-ink-3">{a.hint}</span>
                    </span>
                    <ArrowRight className="size-4 text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-cobalt-600" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">Demo accounts use fictional data stored only in this browser. No passwords are used or stored.</p>
        </section>
      )}

      {config.localTestAuth && localAccounts.length > 0 && (
        <section aria-labelledby="local-test-title" className="mt-9">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <h2 id="local-test-title" className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-4">
              Local API test accounts
            </h2>
            <span className="h-px flex-1 bg-line" />
          </div>
          <ul className="mt-4 space-y-2">
            {localAccounts.map((a) => {
              const Icon = a.role === 'staff' ? BriefcaseBusiness : GraduationCap;
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => localTest(a.id)}
                    disabled={Boolean(busy)}
                    className={cn('group flex w-full items-center gap-3.5 rounded-2xl bg-white p-3.5 text-left ring-1 ring-line transition-[box-shadow,transform] hover:shadow-md disabled:opacity-60', busy === a.id && 'ring-2 ring-cobalt-500')}
                  >
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', a.role === 'staff' ? 'bg-navy-900 text-butter-300' : 'bg-cobalt-50 text-cobalt-600')}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold text-ink">Continue as {a.name}</span>
                      <span className="block truncate text-[13px] text-ink-3">{a.role} · {a.email}</span>
                    </span>
                    <ArrowRight className="size-4 text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-cobalt-600" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">Explicitly enabled local loopback test harness only. Excluded from AWS Lambda packages.</p>
        </section>
      )}

      <p className="mt-8 text-center text-sm text-ink-3">
        New to ChopeLah?{' '}
        <Link to="/account-setup" className="font-semibold text-cobalt-600 hover:underline">
          Set up your student account
        </Link>
      </p>
    </div>
  );
}
