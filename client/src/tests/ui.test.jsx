import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '@/routes/router';
import { useDB } from '@/store/db';
import { useSession } from '@/store/session';
import { setNow } from '@/lib/dates';

setNow('2026-06-10T02:00:00.000Z');

function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  localStorage.clear();
  useDB.getState().reset();
  useSession.getState().signOut();
});

describe('route protection (demo UI guard)', () => {
  it('sends signed-out visitors from the staff portal to sign in', async () => {
    const router = renderAt('/staff');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
  });

  it('keeps students out of the staff portal', async () => {
    useSession.getState().signIn('stu-felicia');
    const router = renderAt('/staff/inventory');
    await waitFor(() => expect(router.state.location.pathname).toBe('/app'));
  });
});

describe('sign in', () => {
  it('demo student access signs in and lands on the student home', async () => {
    const user = userEvent.setup();
    const router = renderAt('/sign-in');
    await user.click(await screen.findByRole('button', { name: /Continue as Student\s*Felicia/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/app'));
    expect(useSession.getState().userId).toBe('stu-felicia');
  });

  it('validates the email/password form before calling auth', async () => {
    const user = userEvent.setup();
    renderAt('/sign-in');
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your school email')).toBeInTheDocument();
  });
});

describe('catalogue', () => {
  it('reads filters from the URL and reports the result count', async () => {
    renderAt('/browse?cat=xr');
    expect(await screen.findByRole('heading', { name: 'VR & AR', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/^3 models/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('link', { name: /Meta Quest 3,/ })).toBeInTheDocument());
  });

  it('shows an empty state with a clear action when nothing matches', async () => {
    renderAt('/browse?q=zzzznotathing');
    expect(await screen.findByText('Nothing matches those filters')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Clear all/ }).length).toBeGreaterThan(0);
  });
});

describe('student portal', () => {
  it('My Requests lists the pending Meta Quest request with a cancel action', async () => {
    useSession.getState().signIn('stu-felicia');
    renderAt('/app/requests');
    const card = (await screen.findByText('Meta Quest 3')).closest('div.space-y-0');
    expect(within(card).getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
  });
});
