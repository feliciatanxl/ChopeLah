import { useCurrentUser } from '@/store/session';
import { PublicLayout } from './PublicLayout';
import { StudentLayout } from './StudentLayout';

/**
 * Catalogue, equipment and kit pages are public, but signed-in students see
 * them inside their portal so navigation stays consistent.
 */
export function ShellLayout() {
  const user = useCurrentUser();
  return user?.role === 'student' ? <StudentLayout /> : <PublicLayout />;
}
