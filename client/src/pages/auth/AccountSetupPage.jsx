import { useState } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, UserRound, IdCard, TriangleExclamationPoint, CircleCheck } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormField, Input, Select, Checkbox } from '@/components/ui/Field';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { registerAccount } from '@/services/auth';
import { config } from '@/services/config';
import { passwordSchema, PasswordChecklist } from './ResetPasswordPage';
import { Mascot } from '@/components/brand/Mascot';

const STUDENT_DOMAIN = config.studentEmailDomain;

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name'),
    studentId: z.string().trim().regex(/^\d{7}[A-Z]$/i, 'Enter a valid student ID'),
    email: z
      .string()
      .trim()
      .email('Enter a valid school email address')
      .refine((e) => !STUDENT_DOMAIN || e.toLowerCase().endsWith(STUDENT_DOMAIN.toLowerCase()), `Use your school email ending in ${STUDENT_DOMAIN}`),
    course: z.string().min(1, 'Select your diploma'),
    password: passwordSchema,
    terms: z.literal(true, { message: 'Please accept the borrowing terms' }),
  });

const COURSES = ['Diploma in Information Technology', 'Diploma in Cybersecurity & Networking', 'Diploma in Digital & Visual Effects', 'Diploma in Game Development', 'Diploma in Media & Communication', 'Diploma in Engineering (IoT)', 'Diploma in Event Management'];

/**
 * Student self-registration. Staff accounts require administrative provisioning.
 */
export default function AccountSetupPage() {
  useDocumentTitle('Set up your account');
  const [done, setDone] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [terms, setTerms] = useState(false);
  const { register, handleSubmit, formState, watch, setValue } = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', studentId: '', email: '', course: '', password: '', terms: false } });

  const onSubmit = async (values) => {
    setSubmitError('');
    try {
      const res = await registerAccount(values);
      setDone(res);
    } catch (e) {
      setSubmitError(e.message || 'Account registration is temporarily unavailable. Please try again later.');
    }
  };

  if (done) {
    return (
      <div className="text-center">
        <Mascot size={110} mood="wink" pose="cheer" className="mx-auto" />
        <h1 className="mt-4 text-[28px] font-extrabold">Check your inbox</h1>
        <p className="mt-2 text-[15px] text-ink-2">We sent a confirmation code to <strong>{done.email}</strong>. Follow the instructions in that email to activate your account.</p>
        <ButtonLink to="/sign-in" size="lg" className="mt-6 w-full">
          Continue to sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[32px] font-extrabold leading-tight">Set up your account</h1>
      <p className="mt-2 text-[15px] text-ink-3">For current students. Staff accounts are issued by the equipment office.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-4">
        <FormField label="Full name" error={formState.errors.name?.message}>
          {(p) => <Input {...p} {...register('name')} autoComplete="name" icon={UserRound} placeholder="Enter your full name" />}
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Student ID" error={formState.errors.studentId?.message}>
            {(p) => <Input {...p} {...register('studentId', { setValueAs: (x) => x.toUpperCase() })} icon={IdCard} placeholder="Enter your student ID" className="uppercase" />}
          </FormField>
          <FormField label="Diploma" error={formState.errors.course?.message}>
            {(p) => (
              <Select {...p} {...register('course')}>
                <option value="">Select your diploma</option>
                {COURSES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        <FormField label="Student email" error={formState.errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" icon={Mail} placeholder="Enter your school email address" />}
        </FormField>
        <FormField label="Create a password" error={formState.errors.password?.message}>
          {(p) => (
            <>
              <Input {...p} {...register('password')} type="password" autoComplete="new-password" icon={Lock} placeholder="Create a password" />
              <PasswordChecklist value={watch('password')} />
            </>
          )}
        </FormField>
        <div>
          <Checkbox
            checked={terms}
            onChange={(v) => {
              setTerms(v);
              setValue('terms', v, { shouldValidate: true });
            }}
            label="I agree to the borrowing terms"
            description="Return items on time, report damage honestly and don’t lend equipment to others."
          />
          {formState.errors.terms && <p role="alert" className="mt-1.5 text-[13px] font-medium text-danger">{formState.errors.terms.message}</p>}
        </div>
        {submitError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
            <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
            {submitError}
          </div>
        )}
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting} leftIcon={CircleCheck}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-3">
        Already set up?{' '}
        <Link to="/sign-in" className="font-semibold text-cobalt-600 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
