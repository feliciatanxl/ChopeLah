import { Navigate, useLocation } from 'react-router';
import { useCurrentUser } from '@/store/session';

/**
 * Client-side navigation guards based on the signed-in user session.
 * All authorisation decisions are also enforced server-side on every request.
 */
export function RequireRole({ role, children }) {
  const user = useCurrentUser();
  const location = useLocation();
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />;
  if (role && user.role !== role) return <Navigate to={user.role === 'staff' ? '/staff' : '/app'} replace />;
  return children;
}

/** Signed-in users skip the auth screens. */
export function RedirectIfSignedIn({ children }) {
  const user = useCurrentUser();
  const location = useLocation();
  if (user) return <Navigate to={location.state?.from ?? (user.role === 'staff' ? '/staff' : '/app')} replace />;
  return children;
}
