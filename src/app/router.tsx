import { Suspense, lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { HomePage } from '@/features/home/HomePage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { AddActivityPage } from '@/features/record/AddActivityPage';
import { ActivityDetailPage } from '@/features/activity/ActivityDetailPage';
import { RaceDetailPage } from '@/features/race/RaceDetailPage';
import { PlansPage } from '@/features/plans/PlansPage';
import { PlanEditorPage } from '@/features/plans/PlanEditorPage';
import { PlanDetailPage } from '@/features/plans/PlanDetailPage';
import { ChatPage } from '@/features/chat/ChatPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';

const ChartsPage = lazy(() =>
  import('@/features/charts/ChartsPage').then((m) => ({ default: m.ChartsPage })),
);

function ChartFallback() {
  return (
    <div aria-busy="true" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="panel h-56 bg-surface-2/40" />
      ))}
    </div>
  );
}

export const router = createBrowserRouter([
  {
    path: '/onboarding',
    element: <OnboardingPage />,
  },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'history', element: <HistoryPage /> },
      { path: 'add', element: <AddActivityPage /> },
      { path: 'add/:sport', element: <AddActivityPage /> },
      { path: 'activity/:id', element: <ActivityDetailPage /> },
      { path: 'activity/:id/edit', element: <AddActivityPage /> },
      { path: 'race/:id', element: <RaceDetailPage /> },
      {
        path: 'charts',
        element: (
          <Suspense fallback={<ChartFallback />}>
            <ChartsPage />
          </Suspense>
        ),
      },
      { path: 'plans', element: <PlansPage /> },
      { path: 'plans/new', element: <PlanEditorPage /> },
      { path: 'plans/:id', element: <PlanDetailPage /> },
      { path: 'chat', element: <ChatPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'settings/:section', element: <SettingsPage /> },
      { path: '*', element: <HomePage /> },
    ],
  },
]);
