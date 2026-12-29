/** The public page at the bare address, and the app everywhere else. */
import { lazy, Suspense, useLayoutEffect } from 'react';
import { Loading } from './pages/common/ui.tsx';
import { useRoute } from './router.ts';
import { launched } from './lib/device.ts';
import { publicScreen, type Screen } from './pages/platform/routes.ts';
import { App } from './shell/app.tsx';
import { ErrorBoundary } from './shell/error-boundary.tsx';

const Landing = lazy(() => import('./pages/landing.tsx'));
const FirstLaunch = lazy(() => import('./pages/settings/image-setup.tsx'));
export function Root() {
  const { page, id } = useRoute();
  const screen = publicScreen(page, id);
  // A bare launcher URL opens setup. Links to projects and public pages keep their destinations.
  if (page === 'landing' && !location.hash && launched()) {
    return <ErrorBoundary><Suspense fallback={<Loading />}><FirstLaunch /></Suspense></ErrorBoundary>;
  }
  return page === 'landing' || screen ? <Public key={screen ?? 'home'} screen={screen} /> : <App />;
}
function Public({ screen }: { screen?: Screen }) {
  // This page has one look. The app sets the chosen one again when it opens.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = 'light';
    scrollTo(0, 0);
  }, []);
  return (
    <ErrorBoundary>
      <Suspense fallback={<Loading />}>
        <Landing screen={screen} />
      </Suspense>
    </ErrorBoundary>
  );
}
