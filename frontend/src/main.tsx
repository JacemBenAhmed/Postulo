import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { Toaster } from '@/components/ui/Toaster';
import { AppShell, FullScreenLoader } from '@/layout/AppShell';
import { AuthLayout } from '@/layout/AuthLayout';
import { queryClient } from '@/lib/queries';
import { useApplyTheme } from '@/lib/ui-store';
import Login from '@/pages/auth/Login';
import Register from '@/pages/auth/Register';
import Recover from '@/pages/auth/Recover';
import Brief from '@/pages/application/Brief';
import Insights from '@/pages/Insights';
import Offers from '@/pages/Offers';
import SharedCv from '@/pages/SharedCv';
import Agenda from '@/pages/Agenda';
import ApplicationDetail from '@/pages/ApplicationDetail';
import Dashboard from '@/pages/Dashboard';
import Emails from '@/pages/Emails';
import NewApplication from '@/pages/NewApplication';
import NotFound from '@/pages/NotFound';
import Profile from '@/pages/Profile';
import Research from '@/pages/Research';
import Account from '@/pages/settings/Account';
import ApiKeys from '@/pages/settings/ApiKeys';
import Appearance from '@/pages/settings/Appearance';
import Settings from '@/pages/settings/Settings';
import Templates from '@/pages/Templates';
import Tracker from '@/pages/Tracker';
import './styles/index.css';
import { useApplyLocale } from '@/lib/i18n';

// The CV editor bundles Monaco (a few MB): load it only when it's opened.
const EditorPage = lazy(() => import('@/pages/editor/EditorPage'));
const editor = (
  <Suspense fallback={<FullScreenLoader />}>
    <EditorPage />
  </Suspense>
);

const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <Login /> },
      { path: '/register', element: <Register /> },
      { path: '/recover', element: <Recover /> },
    ],
  },
  // Without the app shell: a shared CV (public), the printable interview brief.
  { path: '/s/:token', element: <SharedCv /> },
  { path: '/applications/:id/brief', element: <Brief /> },
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'new', element: <NewApplication /> },
      { path: 'research', element: <Research /> },
      { path: 'editor', element: editor },
      { path: 'editor/:id', element: editor },
      { path: 'workspace', element: <Navigate to="/editor" replace /> },
      { path: 'tracker', element: <Tracker /> },
      { path: 'agenda', element: <Agenda /> },
      { path: 'applications/:id', element: <ApplicationDetail /> },
      { path: 'emails', element: <Emails /> },
      { path: 'insights', element: <Insights /> },
      { path: 'offers', element: <Offers /> },
      { path: 'profile', element: <Profile /> },
      { path: 'templates', element: <Templates /> },
      {
        path: 'settings',
        element: <Settings />,
        children: [
          { index: true, element: <Account /> },
          { path: 'keys', element: <ApiKeys /> },
          { path: 'appearance', element: <Appearance /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

function Root() {
  useApplyTheme();
  useApplyLocale();
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
