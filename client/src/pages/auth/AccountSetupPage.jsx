import { useState } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Lock, UserRound, IdCard, Info, CircleCheck } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormField, Input, Select, Checkbox } from '@/components/ui/Field';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { passwordSchema, PasswordChecklist } from './ResetPasswordPage';
import { sleep } from '@/lib/utils';
import { Mascot } from '@/components/brand/Mascot';

const STUDENT_DOMAIN = '@student.demo.edu.sg';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name'),
    studentId: z.string().trim().regex(/^\d{7}[A-Z]$/i, 'Use the format 2401234F'),
    email: z
      .string()
      .trim()
      .email('Enter a valid email')
      .refine((e) => e.toLowerCase().endsWith(STUDENT_DOMAIN), `Use your student email ending in ${STUDENT_DOMAIN}`),
    course: z.string().min(1, 'Choose your diploma'),
    password: passwordSchema,
    terms: z.literal(true, { message: 'Please accept the borrowing terms' }),
  });

const COURSES = ['Diploma in Information Technology', 'Diploma in Cybersecurity & Networking', 'Diploma in Digital & Visual Effects', 'Diploma in Game Development', 'Diploma in Media & Communication', 'Diploma in Engineering (IoT)', 'Diploma in Event Management'];

/**
 * Student self-registration. Only student-domain emails are accepted — staff
 * accounts are never created here. In production this calls Cognito SignUp,
 * then ConfirmSignUp with the emailed code.
 */
export default function AccountSetupPage() {
  useDocumentTitle('Set up your account');
  const [done, setDone] = useState(null);
  const [terms, setTerms] = useState(false);
  const { register, handleSubmit, formState, watch, setValue } = useForm({ resolver: zodResolver(schema), defaultValues: { name: '', studentId: '', email: '', course: '', password: '', terms: false } });

  const onSubmit = async (v) => {
    await sleep(500);
    setDone(v);
  };

  if (done) {
    return (
      <div className="text-center">
        <Mascot size={110} mood="wink" pose="cheer" className="mx-auto" />
        <h1 className="mt-4 text-[28px] font-extrabold">Almost there, {done.name.split(' ')[0]}!</h1>
        <p className="mt-2 text-[15px] text-ink-2">In the live system we’d email a confirmation code to <strong>{done.email}</strong> through Amazon Cognito.</p>
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-mist px-4 py-3 text-left text-[13px] text-ink-3">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> Accounts aren’t created in demo mode and nothing you typed has been stored. Continue with the demo student to explore.
        </p>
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
          {(p) => <Input {...p} {...register('name')} autoComplete="name" icon={UserRound} />}
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Student ID" error={formState.errors.studentId?.message}>
            {(p) => <Input {...p} {...register('studentId', { setValueAs: (x) => x.toUpperCase() })} icon={IdCard} placeholder="2401234F" className="uppercase" />}
          </FormField>
          <FormField label="Diploma" error={formState.errors.course?.message}>
            {(p) => (
              <Select {...p} {...register('course')}>
                <option value="">Choose…</option>
                {COURSES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        <FormField label="Student email" error={formState.errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" icon={Mail} placeholder={`name${STUDENT_DOMAIN}`} />}
        </FormField>
        <FormField label="Create a password" error={formState.errors.password?.message}>
          {(p) => (
            <>
              <Input {...p} {...register('password')} type="password" autoComplete="new-password" icon={Lock} />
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
