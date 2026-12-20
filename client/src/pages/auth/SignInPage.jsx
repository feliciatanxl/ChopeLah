import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, TriangleExclamationPoint, ArrowRight, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Field';
import { passwordSignIn, startCognitoPkceSignIn } from '@/services/auth';
import { config } from '@/services';
import { useApiData } from '@/store/apiData';
import { toast } from '@/store/toast';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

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
  const [ssoBusy, setSsoBusy] = useState(false);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });
  const { errors, isSubmitting } = formState;

  const pkcePrimary = config.cognitoPkceConfigured && config.cognito.hasCustomApiScope;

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
      toast.success(`Welcome, ${u.firstName || u.name || 'back'}`);
      redirectAfterSignIn(u);
    } catch (e) {
      setFormError(e.message || 'Sign-in is temporarily unavailable. Please try again later.');
    }
  };

  const onSchoolSignIn = async () => {
    setFormError('');
    setSsoBusy(true);
    try {
      await startCognitoPkceSignIn(from);
    } catch (e) {
      setFormError(e.message || 'Sign-in is temporarily unavailable. Please try again later.');
      setSsoBusy(false);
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

      {pkcePrimary ? (
        <div className="mt-8 space-y-5">
          {formError && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
              <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
              {formError}
            </div>
          )}
          <Button type="button" size="lg" className="w-full" rightIcon={ArrowRight} loading={ssoBusy} onClick={onSchoolSignIn}>
            Continue with school account
          </Button>
          <div className="flex justify-center">
            <Link to="/forgot-password" className="text-sm font-semibold text-cobalt-600 hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-4">
          <FormField label="School email" error={errors.email?.message}>
            {(p) => <Input {...p} {...register('email')} type="email" autoComplete="username" icon={Mail} placeholder="Enter your school email address" size="lg" />}
          </FormField>
          <FormField label="Password" error={errors.password?.message}>
            {(p) => <Input {...p} {...register('password')} type="password" autoComplete="current-password" icon={Lock} placeholder="Enter your password" size="lg" />}
          </FormField>
          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-sm font-semibold text-cobalt-600 hover:underline">
              Forgot password?
            </Link>
          </div>
          {formError && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
              <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
              {formError}
            </div>
          )}
          <div className="space-y-3 pt-1">
            <Button type="button" size="lg" className="w-full" rightIcon={ArrowRight} loading={ssoBusy} disabled={isSubmitting} onClick={onSchoolSignIn}>
              Continue with school account
            </Button>
            <Button type="submit" variant="secondary" size="lg" className="w-full" loading={isSubmitting} disabled={ssoBusy}>
              Sign in
            </Button>
          </div>
        </form>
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
