import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, ArrowLeft, TriangleExclamationPoint } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Field';
import { startPasswordReset } from '@/services/auth';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const schema = z.object({ email: z.string().trim().email('Enter your school email address') });

export default function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const navigate = useNavigate();
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const onSubmit = async ({ email }) => {
    setFormError('');
    try {
      const { destination } = await startPasswordReset(email);
      navigate('/verify', { state: { destination } });
    } catch (e) {
      setFormError(e.message || 'Password recovery is temporarily unavailable. Please try again later.');
    }
  };
  return (
    <div>
      <Link to="/sign-in" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Back to sign in
      </Link>
      <h1 className="mt-6 text-[32px] font-extrabold leading-tight">Forgot your password?</h1>
      <p className="mt-2 text-[15px] text-ink-3">Enter your school email and we’ll send a 6-digit verification code.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
        <FormField label="School email" error={formState.errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" icon={Mail} size="lg" placeholder="Enter your school email address" />}
        </FormField>
        {formError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
            <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
            {formError}
          </div>
        )}
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Send code
        </Button>
      </form>
    </div>
  );
}
