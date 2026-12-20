import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ShellLayout } from '@/layouts/ShellLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { StudentLayout } from '@/layouts/StudentLayout';
import { FocusLayout } from '@/layouts/FocusLayout';
import { RootLayout } from '@/layouts/RootLayout';
import { RequireRole, RedirectIfSignedIn } from './guards';
import { PageFallback, RouteError } from './fallbacks';

import HomePage from '@/pages/public/HomePage';
import CataloguePage from '@/pages/public/CataloguePage';
import EquipmentPage from '@/pages/public/EquipmentPage';
import SignInPage from '@/pages/auth/SignInPage';

const L = (factory) => {
  const C = lazy(factory);
  return (
    <Suspense fallback={<PageFallback />}>
      <C />
    </Suspense>
  );
};

export const routes = [
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'help', element: L(() => import('@/pages/public/HelpPage')) },
          { path: 'terms', element: L(() => import('@/pages/public/LegalPage')) },
          { path: 'privacy', element: L(() => import('@/pages/public/LegalPage')) },
        ],
      },
      {
        element: <ShellLayout />,
        children: [
          { path: 'browse', element: <CataloguePage /> },
          { path: 'equipment/:id', element: <EquipmentPage /> },
          { path: 'kits', element: L(() => import('@/pages/public/KitsPage')) },
          { path: 'kits/:kitId', element: L(() => import('@/pages/public/KitDetailPage')) },
        ],
      },
      {
        element: <AuthLayout />,
        children: [{ path: 'auth/callback', element: L(() => import('@/pages/auth/CognitoCallbackPage')) }],
      },
      {
        element: (
          <RedirectIfSignedIn>
            <AuthLayout />
          </RedirectIfSignedIn>
        ),
        children: [
          { path: 'sign-in', element: <SignInPage /> },
          { path: 'forgot-password', element: L(() => import('@/pages/auth/ForgotPasswordPage')) },
          { path: 'verify', element: L(() => import('@/pages/auth/VerifyCodePage')) },
          { path: 'reset-password', element: L(() => import('@/pages/auth/ResetPasswordPage')) },
          { path: 'account-setup', element: L(() => import('@/pages/auth/AccountSetupPage')) },
        ],
      },
      {
        element: (
          <RequireRole role="student">
            <FocusLayout />
          </RequireRole>
        ),
        children: [
          { path: 'borrow/:id', element: L(() => import('@/pages/student/BorrowPage')) },
          { path: 'borrow/kit/:kitId', element: L(() => import('@/pages/student/BorrowKitPage')) },
        ],
      },
      {
        path: 'app',
        element: (
          <RequireRole role="student">
            <StudentLayout />
          </RequireRole>
        ),
        children: [
          { index: true, element: L(() => import('@/pages/student/StudentHomePage')) },
          { path: 'favourites', element: L(() => import('@/pages/student/FavouritesPage')) },
          { path: 'requests', element: L(() => import('@/pages/student/RequestsPage')) },
          { path: 'requests/:loanId', element: L(() => import('@/pages/student/LoanDetailPage')) },
          { path: 'loans', element: L(() => import('@/pages/student/LoansPage')) },
          { path: 'loans/:loanId', element: L(() => import('@/pages/student/LoanDetailPage')) },
          { path: 'history', element: L(() => import('@/pages/student/HistoryPage')) },
          { path: 'notifications', element: L(() => import('@/pages/shared/NotificationsPage')) },
          { path: 'profile', element: L(() => import('@/pages/student/ProfilePage')) },
          { path: 'preferences', element: L(() => import('@/pages/student/PreferencesPage')) },
        ],
      },
      {
        path: 'staff',
        lazy: async () => {
          const { StaffLayout } = await import('@/layouts/StaffLayout');
          return {
            element: (
              <RequireRole role="staff">
                <StaffLayout />
              </RequireRole>
            ),
          };
        },
        children: [
          { index: true, element: L(() => import('@/pages/staff/DashboardPage')) },
          { path: 'analytics', element: L(() => import('@/pages/staff/AnalyticsPage')) },
          { path: 'inventory', element: L(() => import('@/pages/staff/InventoryPage')) },
          { path: 'inventory/new', element: L(() => import('@/pages/staff/EquipmentFormPage')) },
          { path: 'inventory/:id', element: L(() => import('@/pages/staff/EquipmentAdminPage')) },
          { path: 'inventory/:id/edit', element: L(() => import('@/pages/staff/EquipmentFormPage')) },
          { path: 'categories', element: L(() => import('@/pages/staff/CategoriesPage')) },
          { path: 'maintenance', element: L(() => import('@/pages/staff/MaintenancePage')) },
          { path: 'approvals', element: L(() => import('@/pages/staff/ApprovalsPage')) },
          { path: 'loans', element: L(() => import('@/pages/staff/LoansBoardPage')) },
          { path: 'loans/:loanId', element: L(() => import('@/pages/staff/StaffLoanPage')) },
          { path: 'collections', element: L(() => import('@/pages/staff/LoansBoardPage')) },
          { path: 'returns', element: L(() => import('@/pages/staff/LoansBoardPage')) },
          { path: 'overdue', element: L(() => import('@/pages/staff/LoansBoardPage')) },
          { path: 'users', element: L(() => import('@/pages/staff/UsersPage')) },
          { path: 'notifications', element: L(() => import('@/pages/shared/NotificationsPage')) },
          { path: 'audit', element: L(() => import('@/pages/staff/AuditPage')) },
          { path: 'settings', element: L(() => import('@/pages/staff/SettingsPage')) },
        ],
      },
      { path: 'home', element: <Navigate to="/" replace /> },
      {
        element: <PublicLayout />,
        children: [{ path: '*', element: L(() => import('@/pages/public/NotFoundPage')) }],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
