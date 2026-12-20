import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { TriangleExclamationPoint } from 'lucide-react';
import { completeCognitoPkceCallback } from '@/services/auth';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function CognitoCallbackPage() {
  useDocumentTitle('Completing sign-in');
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    completeCognitoPkceCallback(window.location.search)
      .then(({ user, redirectTo }) => {
        if (!active) return;
        const dest =
          redirectTo && !(user.role === 'staff' && (redirectTo.startsWith('/app') || redirectTo.startsWith('/borrow'))) && !(user.role === 'student' && redirectTo.startsWith('/staff'))
            ? redirectTo
            : user.role === 'staff'
              ? '/staff'
              : '/app';
        navigate(dest, { replace: true });
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Sign-in could not be completed.');
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (error) {
    return (
      <div>
        <h1 className="text-[28px] font-extrabold leading-tight">Sign-in incomplete</h1>
        <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
          <TriangleExclamationPoint className="mt-px size-4 shrink-0" aria-hidden />
          {error}
        </div>
        <Link to="/sign-in" className="mt-6 inline-block text-sm font-semibold text-cobalt-600 hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[28px] font-extrabold leading-tight">Signing you in…</h1>
      <p className="mt-2 text-[15px] text-ink-3">Verifying your Cognito session and campus access.</p>
    </div>
  );
}
