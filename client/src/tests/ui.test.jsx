import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '@/routes/router';
import { useHttpSession } from '@/store/session';
import { registerHttpClient, useApiData } from '@/store/apiData';
import { filterCatalogue } from '@/domain/catalogue';
import { buildSeed } from '@/mocks/seed';
import { setNow } from '@/lib/dates';

setNow('2026-06-10T02:00:00.000Z');

let seed;
let activeUser = null;
let failCatalogue = false;

function createFixtureClient() {
  return {
    getReference: async () => ({
      campuses: seed.campuses,
      locations: seed.locations,
      categories: seed.categories,
      kits: seed.kits,
      projects: seed.projects,
      settings: seed.settings,
    }),
    getCatalogue: async (params = {}) => {
      if (failCatalogue) throw new Error('Service is temporarily unavailable.');
      const filters = {
        q: params.q || '',
        cats: params.cat ? params.cat.split(',').filter(Boolean) : [],
        locs: params.loc ? params.loc.split(',').filter(Boolean) : [],
        availableOnly: params.avail === '1',
        start: params.start || '',
        end: params.end || '',
        duration: params.dur || '',
        sort: params.sort || 'popular',
      };
      const rows = filterCatalogue(seed, filters);
      const baseCounts = filterCatalogue(seed, { ...filters, cats: [] }).reduce(
        (acc, r) => ({ ...acc, [r.e.category]: (acc[r.e.category] ?? 0) + 1 }),
        {},
      );
      const page = Number(params.page || 1);
      const pageSize = Number(params.pageSize || 12);
      const pages = Math.max(1, Math.ceil(rows.length / pageSize));
      return {
        items: rows.slice((page - 1) * pageSize, page * pageSize).map((r) => ({ ...r.e, avail: r.avail })),
        total: rows.length,
        page,
        pages,
        categoryCounts: baseCounts,
      };
    },
    getEquipment: async (id) => {
      const eq = seed.equipment.find((e) => e.id === id) ?? null;
      return { equipment: eq, availToday: { total: 1, serviceable: 1, free: 1, maintenance: 0 }, related: [] };
    },
    getAvailability: async () => ({ availability: {}, serviceable: 1 }),
    getMe: async () => ({
      user: activeUser,
      favourites: seed.favourites[activeUser?.id] ?? [],
      recent: seed.recent[activeUser?.id] ?? [],
      preferences: seed.preferences[activeUser?.id] ?? {},
      notifications: seed.notifications.filter((n) => n.audience === activeUser?.id),
    }),
    getMyLoans: async () => ({
      items: seed.loans.filter((l) => l.userId === activeUser?.id),
    }),
    recordView: async () => null,
  };
}

function signInFixture(userId) {
  activeUser = seed.users.find((u) => u.id === userId) ?? null;
  useHttpSession.getState().setSession({ user: activeUser, token: null, authSource: 'cognito-pkce' });
}

function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  localStorage.clear();
  seed = buildSeed();
  activeUser = null;
  failCatalogue = false;
  useHttpSession.getState().clear();
  useApiData.getState().clearPrivate();
  useApiData.setState({
    publicEquipment: [],
    cataloguePages: {},
    equipmentDetails: {},
    availability: {},
    loaded: {},
    status: {},
  });
  registerHttpClient(createFixtureClient());
});

describe('route protection & session isolation', () => {
  it('sends signed-out visitors from the staff portal to sign in', async () => {
    const router = renderAt('/staff');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
  });

  it('keeps students out of the staff portal', async () => {
    signInFixture('stu-felicia');
    const router = renderAt('/staff/inventory');
    await waitFor(() => expect(router.state.location.pathname).toBe('/app'));
  });

  it('ignores legacy browser demo sessions', async () => {
    localStorage.setItem('chopelah-demo-session', JSON.stringify({ state: { userId: 'stu-felicia' }, version: 0 }));
    const router = renderAt('/app');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
  });
});

describe('sign in & auth screens', () => {
  it('renders school account action without demonstration controls', async () => {
    renderAt('/sign-in');
    expect(await screen.findByRole('button', { name: /Continue with school account/i })).toBeInTheDocument();
    expect(screen.queryByText(/Demonstration access/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continue as Student/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Demo controls/i)).not.toBeInTheDocument();
  });

  it('validates the email/password form before calling auth', async () => {
    const user = userEvent.setup();
    renderAt('/sign-in');
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your school email')).toBeInTheDocument();
  });

  it('shows a graceful unavailable message when auth is not configured', async () => {
    const user = userEvent.setup();
    renderAt('/sign-in');
    await user.click(await screen.findByRole('button', { name: /Continue with school account/i }));
    expect(await screen.findByText(/Sign-in is temporarily unavailable/i)).toBeInTheDocument();
  });
});

describe('catalogue', () => {
  it('reads filters from the URL and reports the result count', async () => {
    renderAt('/browse?cat=xr');
    expect(await screen.findByRole('heading', { name: 'VR & AR', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText(/^3 models/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('link', { name: /Meta Quest 3,/ })).toBeInTheDocument());
  });

  it('shows an empty state with a clear action when nothing matches', async () => {
    renderAt('/browse?q=zzzznotathing');
    expect(await screen.findByText('Nothing matches those filters')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Clear all/ }).length).toBeGreaterThan(0);
  });

  it('shows an unavailable message with retry when the API fails', async () => {
    failCatalogue = true;
    renderAt('/browse');
    expect(await screen.findByText(/We couldn’t load the equipment catalogue/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });
});

describe('student portal', () => {
  it('My Requests lists the pending Meta Quest request with a cancel action', async () => {
    signInFixture('stu-felicia');
    renderAt('/app/requests');
    const card = (await screen.findByText('Meta Quest 3')).closest('div.space-y-0');
    expect(within(card).getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
  });
});
