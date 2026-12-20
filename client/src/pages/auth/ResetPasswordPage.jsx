import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock, Check, TriangleExclamationPoint } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Field';
import { completePasswordReset } from '@/services/auth';
import { toast } from '@/store/toast';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cn } from '@/lib/utils';

/** Password strength rules for account security. */
export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (s) => s.length >= 8 },
  { id: 'upper', label: 'An uppercase letter', test: (s) => /[A-Z]/.test(s) },
  { id: 'lower', label: 'A lowercase letter', test: (s) => /[a-z]/.test(s) },
  { id: 'num', label: 'A number', test: (s) => /\d/.test(s) },
  { id: 'sym', label: 'A symbol', test: (s) => /[^A-Za-z0-9]/.test(s) },
];
export const passwordSchema = z.string().refine((s) => PASSWORD_RULES.every((r) => r.test(s)), 'Your password doesn’t meet all the requirements');

export function PasswordChecklist({ value }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5" aria-label="Password requirements">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(value ?? '');
        return (
          <li key={r.id} className={cn('flex items-center gap-1.5 text-[12.5px]', ok ? 'font-medium text-success' : 'text-ink-3')}>
            <span className={cn('grid size-4 place-items-center rounded-full', ok ? 'bg-success text-white' : 'bg-mist')}>{ok && <Check className="size-3" strokeWidth={3} aria-hidden />}</span>
            {r.label}
            <span className="sr-only">{ok ? '(met)' : '(not met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'Passwords don’t match', path: ['confirm'] });

export default function ResetPasswordPage() {
  useDocumentTitle('Reset password');
  const { state } = useLocation();
  const navigate = useNavigate();
  const [show] = useState(false);
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, formState, watch } = useForm({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } });
  if (!state?.verified) return <Navigate to="/forgot-password" replace />;
  const onSubmit = async (values) => {
    setFormError('');
    try {
      await completePasswordReset(values.password);
      toast.success('Password updated', { description: 'You can now sign in with your new password.' });
      navigate('/sign-in');
    } catch (e) {
      setFormError(e.message || 'Password recovery is temporarily unavailable. Please try again later.');
    }
  };
  return (
    <div>
      <h1 className="text-[32px] font-extrabold leading-tight">Choose a new password</h1>
      <p className="mt-2 text-[15px] text-ink-3">Make it something you haven’t used before.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
        <FormField label="New password" error={formState.errors.password?.message}>
          {(p) => (
            <>
              <Input {...p} {...register('password')} type={show ? 'text' : 'password'} autoComplete="new-password" icon={Lock} size="lg" />
              <PasswordChecklist value={watch('password')} />
            </>
          )}
        </FormField>
        <FormField label="Confirm password" error={formState.errors.confirm?.message}>
          {(p) => <Input {...p} {...register('confirm')} type="password" autoComplete="new-password" icon={Lock} size="lg" />}
        </FormField>
        {formError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
            <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
            {formError}
          </div>
        )}
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </div>
  );
}
