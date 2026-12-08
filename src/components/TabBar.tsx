import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { TabKey } from '../routes';
import { IconCalendar, IconChart, IconFlame, IconGear, IconTrophy } from './icons';

const TABS: { key: TabKey; path: string; label: string; Icon: typeof IconFlame }[] = [
  { key: 'today', path: '/', label: 'TODAY', Icon: IconFlame },
  { key: 'plan', path: '/plan', label: 'PLAN', Icon: IconCalendar },
  { key: 'progress', path: '/progress', label: 'PROGRESS', Icon: IconChart },
  { key: 'prs', path: '/prs', label: 'PRS', Icon: IconTrophy },
  { key: 'settings', path: '/settings', label: 'SYSTEM', Icon: IconGear },
];

export function TabBar(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const active = TABS.find((t) => t.path === location.pathname)?.key ?? (location.pathname.startsWith('/progress') ? 'progress' : 'today');

  const go = (tab: (typeof TABS)[number]): void => {
    if (tab.key === active) return;
    navigate(tab.path);
  };

  return (
    <motion.nav className="tabbar" aria-label="Primary">
      <div className="tabbar__track">
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          return (
            <button
              key={tab.key}
              className="tab"
              aria-current={isActive ? 'page' : undefined}
              aria-label={tab.label}
              onClick={() => go(tab)}
            >
              {isActive && (
                <motion.span
                  layoutId="tab-pill"
                  className="tab__pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <motion.span whileTap={{ scale: 0.92 }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                <tab.Icon size={20} />
                <span className="tab__label">{tab.label}</span>
              </motion.span>
            </button>
          );
        })}
      </div>
    </motion.nav>
  );
}
