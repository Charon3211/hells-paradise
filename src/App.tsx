import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { HashRouter, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Boot } from './components/Boot';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FXLayer } from './components/FXLayer';
import { PRCelebration } from './components/PRCelebration';
import { RestTimer } from './components/RestTimer';
import { TabBar } from './components/TabBar';
import { ToastStack } from './components/ToastStack';
import { Monogram } from './components/icons';
import { openDatabase } from './db/db';
import { useKeyboardSafe } from './hooks/useKeyboardSafe';
import { usePWARegistration } from './hooks/usePWARegistration';
import { primeAudioOnGesture, setupWakeLockVisibilityHandling } from './effects/capabilities';
import { TAB_ORDER, tabOfPath, type TabKey } from './routes';
import { useAppStore } from './state/useAppStore';
import { TodayScreen } from './screens/Today';
import { PlanScreen } from './screens/Plan';
import { ProgressScreen } from './screens/Progress';
import { PRScreen } from './screens/PRs';
import { SettingsScreen } from './screens/Settings';

const ExerciseDetail = lazy(() => import('./screens/ExerciseDetail'));

const BOOT_KEY = 'hp.bootedOnce';

/** Tab page variants: directional slide + fade, 480ms spring. */
const pageVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 44 : -44, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -44 : 44, opacity: 0 }),
};

const pageTransition = { type: 'spring', stiffness: 300, damping: 32 } as const;

function renderTab(tab: TabKey): JSX.Element {
  switch (tab) {
    case 'plan':
      return <PlanScreen />;
    case 'progress':
      return <ProgressScreen />;
    case 'prs':
      return <PRScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <TodayScreen />;
  }
}

function Shell(): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const booted = useAppStore((s) => s.booted);
  const setBooted = useAppStore((s) => s.setBooted);
  const reduced = useReducedMotion();
  const [bootNeeded] = useState(() => {
    try {
      return sessionStorage.getItem(BOOT_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [dbError, setDbError] = useState<string | null>(null);

  const tab = tabOfPath(location.pathname);
  const isDetail = location.pathname.startsWith('/progress/exercise/');

  // directional transition derived from tab order
  const prevTab = useRef<TabKey>(tab);
  const [dir, setDir] = useState(1);
  useEffect(() => {
    if (prevTab.current !== tab) {
      setDir(TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(prevTab.current) ? 1 : -1);
      prevTab.current = tab;
    }
  }, [tab]);

  // DB open + gesture-gated audio + wake-lock visibility handling
  useEffect(() => {
    let alive = true;
    void openDatabase().catch((err: Error) => {
      if (alive) setDbError(err.message);
    });
    primeAudioOnGesture();
    const disposeWL = setupWakeLockVisibilityHandling();
    return () => {
      alive = false;
      disposeWL();
    };
  }, []);

  if (dbError) {
    return (
      <div className="boot" role="alert">
        <Monogram size={72} />
        <h1 className="title" style={{ color: '#FF5CA0' }}>STORAGE FAULT</h1>
        <p className="body" style={{ textAlign: 'center', maxWidth: 340 }}>{dbError}</p>
      </div>
    );
  }

  return (
    <div className="shell" data-keyboard="closed">
      <FXLayer />

      <AnimatePresence initial={false} custom={dir}>
        {!isDetail && (
          <motion.div
            key={tab}
            custom={dir}
            variants={pageVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={reduced ? { duration: 0.18, opacity: 1 } : pageTransition}
            className="page"
            style={{ position: 'absolute', inset: 0 }}
          >
            {renderTab(tab)}
          </motion.div>
        )}
      </AnimatePresence>

      {/* exercise detail layer: slide-in + swipe-back */}
      <AnimatePresence>
        {isDetail && (
          <motion.div
            key="detail"
            className="detail-layer"
            initial={reduced ? { opacity: 0 } : { x: '100%' }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            drag={reduced ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0, right: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 90 || info.velocity.x > 400) navigate('/progress');
            }}
          >
            <Suspense
              fallback={
                <div className="page" style={{ alignItems: 'center', justifyContent: 'center' }}>
                  <div className="skeleton" style={{ width: '70%', height: 220 }} />
                </div>
              }
            >
              <ExerciseDetail />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>

      <TabBar />
      <RestTimer />
      <ToastStack />
      <PRCelebration />

      <AnimatePresence>
        {bootNeeded && !booted && <Boot onDone={setBooted} />}
      </AnimatePresence>
    </div>
  );
}

export function App(): JSX.Element {
  useKeyboardSafe();
  usePWARegistration();
  return (
    <ErrorBoundary>
      <HashRouter>
        <Shell />
      </HashRouter>
    </ErrorBoundary>
  );
}
