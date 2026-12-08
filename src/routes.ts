export type TabKey = 'today' | 'plan' | 'progress' | 'prs' | 'settings';

export const TAB_ORDER: TabKey[] = ['today', 'plan', 'progress', 'prs', 'settings'];

export const TAB_PATHS: Record<TabKey, string> = {
  today: '/',
  plan: '/plan',
  progress: '/progress',
  prs: '/prs',
  settings: '/settings',
};

export function tabOfPath(pathname: string): TabKey {
  if (pathname.startsWith('/progress')) return 'progress';
  if (pathname.startsWith('/plan')) return 'plan';
  if (pathname.startsWith('/prs')) return 'prs';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'today';
}
