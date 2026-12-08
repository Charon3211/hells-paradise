import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { exportBackup, importBackup, markBackupNow, parseBackup } from '../logic/backup';
import { getLastBackupAt } from '../logic/settings';
import { isStoragePersisted, requestPersistentStorage, webglSupported } from '../effects/capabilities';
import { useAppStore } from '../state/useAppStore';
import { useSettingsStore } from '../state/useSettingsStore';
import { ConfirmDialog } from '../components/Sheet';
import { IconDownload, IconPlus, IconTrash, IconUpload } from '../components/icons';
import { db } from '../db/db';
import type { RecoveryItem } from '../logic/settings';

const APP_VERSION = '1.0.0';

export function SettingsScreen(): JSX.Element {
  const { settings, setUnit, setRestDefault, setRecoveryItems, setHero3d, setDeviceTilt, dismissA2hs } = useSettingsStore();
  const pushToast = useAppStore((s) => s.pushToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [backupAt, setBackupAt] = useState<number | null>(null);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [newItemLabel, setNewItemLabel] = useState('');

  const [standalone] = useState(
    () =>
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
  );

  useEffect(() => {
    setBackupAt(getLastBackupAt());
    void isStoragePersisted().then(setPersisted);
  }, []);

  const backupAge = useMemo(() => {
    if (backupAt == null) return null;
    return Math.floor((Date.now() - backupAt) / 86_400_000);
  }, [backupAt]);

  const onExport = async (): Promise<void> => {
    try {
      const backup = await exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hells-paradise-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      markBackupNow();
      setBackupAt(Date.now());
      pushToast('BACKUP EXPORTED', 'success');
    } catch (err) {
      pushToast('EXPORT FAILED // STORAGE ERROR', 'error');
      console.error('[export]', err);
    }
  };

  const onImportFile = async (file: File): Promise<void> => {
    try {
      const text = await file.text();
      const result = parseBackup(text);
      if (!result.ok || !result.backup) {
        pushToast(`IMPORT REJECTED // ${result.error ?? 'INVALID FILE'}`, 'error');
        return;
      }
      const counts = await importBackup(result.backup);
      pushToast(`IMPORT OK // ${counts.sessions} SESSIONS / ${counts.sets} SETS`, 'success');
    } catch (err) {
      pushToast('IMPORT FAILED // NOTHING WRITTEN', 'error');
      console.error('[import]', err);
    }
  };

  const onRequestPersist = async (): Promise<void> => {
    const ok = await requestPersistentStorage();
    setPersisted(ok);
    pushToast(ok ? 'STORAGE MARKED PERSISTENT' : 'PERSISTENCE NOT GRANTED', ok ? 'success' : 'info');
  };

  const onErase = async (): Promise<void> => {
    try {
      await db.transaction('rw', [db.sessions, db.sets, db.bodyweight, db.recovery, db.meta], async () => {
        await Promise.all([db.sessions.clear(), db.sets.clear(), db.bodyweight.clear(), db.recovery.clear(), db.meta.clear()]);
      });
      setEraseOpen(false);
      pushToast('ALL DATA ERASED', 'info');
    } catch (err) {
      pushToast('ERASE FAILED // STORAGE ERROR', 'error');
      console.error('[erase]', err);
    }
  };

  /* recovery items editor */
  const updateItem = (id: string, label: string): void => {
    setRecoveryItems(settings.recoveryItems.map((it) => (it.id === id ? { ...it, label } : it)));
  };
  const removeItem = (id: string): void => {
    if (settings.recoveryItems.length <= 1) return;
    setRecoveryItems(settings.recoveryItems.filter((it) => it.id !== id));
  };
  const addItem = (): void => {
    const label = newItemLabel.trim();
    if (!label || settings.recoveryItems.length >= 12) return;
    const item: RecoveryItem = { id: `custom-${Date.now().toString(36)}`, label: label.slice(0, 60) };
    setRecoveryItems([...settings.recoveryItems, item]);
    setNewItemLabel('');
  };
  const moveItem = (index: number, dir: -1 | 1): void => {
    const next = [...settings.recoveryItems];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setRecoveryItems(next);
  };

  const onDeviceTilt = async (on: boolean): Promise<void> => {
    if (!on) {
      setDeviceTilt(false);
      return;
    }
    const DOE = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }) | undefined;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          pushToast('MOTION PERMISSION DENIED', 'error');
          return;
        }
      } catch {
        pushToast('MOTION PERMISSION DENIED', 'error');
        return;
      }
    }
    setDeviceTilt(true);
  };

  return (
    <div className="page" data-split="RST">
      <header className="page-head">
        <div className="page-head__row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label label--hi">SYSTEM CONFIGURATION</span>
            <h1 className="title">SYSTEM</h1>
            <span className="label" style={{ color: 'var(--text-mid)' }}>{`V-TAPER TERMINAL v${APP_VERSION}`}</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="stack">
          {/* units */}
          <Setting title="UNITS // DISPLAY ONLY (STORED AS KG)">
            <div className="seg" role="radiogroup" aria-label="display unit">
              {(['kg', 'lb'] as const).map((u) => (
                <button key={u} role="radio" aria-checked={settings.unit === u} className={`seg__opt${settings.unit === u ? ' seg__opt--on' : ''}`} onClick={() => setUnit(u)}>
                  {u === 'kg' ? 'KG' : 'LB'}
                </button>
              ))}
            </div>
          </Setting>

          {/* rest default */}
          <Setting title="DEFAULT REST TIMER">
            <div className="seg" role="radiogroup" aria-label="default rest seconds">
              {[60, 90, 120, 180].map((s) => (
                <button key={s} role="radio" aria-checked={settings.restDefaultSeconds === s} className={`seg__opt${settings.restDefaultSeconds === s ? ' seg__opt--on' : ''}`} onClick={() => setRestDefault(s)}>
                  {s}S
                </button>
              ))}
            </div>
          </Setting>

          {/* recovery items */}
          <Setting title="RECOVERY CHECKLIST ITEMS">
            <div className="stack" style={{ gap: 6 }}>
              {settings.recoveryItems.map((it, i) => (
                <span key={it.id} className="hist-set">
                  <input
                    value={it.label}
                    aria-label={`recovery item ${i + 1}`}
                    onChange={(e) => updateItem(it.id, e.target.value)}
                    style={{ flex: 1, textAlign: 'left' }}
                    maxLength={60}
                  />
                  <button className="icon-btn" style={{ minHeight: 36, minWidth: 36 }} aria-label={`move item up`} onClick={() => moveItem(i, -1)} disabled={i === 0}>
                    ↑
                  </button>
                  <button className="icon-btn" style={{ minHeight: 36, minWidth: 36 }} aria-label={`move item down`} onClick={() => moveItem(i, 1)} disabled={i === settings.recoveryItems.length - 1}>
                    ↓
                  </button>
                  <button className="icon-btn" style={{ minHeight: 36, minWidth: 36, color: '#ff8f8f' }} aria-label={`delete item`} onClick={() => removeItem(it.id)} disabled={settings.recoveryItems.length <= 1}>
                    <IconTrash size={15} />
                  </button>
                </span>
              ))}
              <span className="hist-set">
                <input
                  value={newItemLabel}
                  placeholder="NEW ITEM…"
                  aria-label="new recovery item"
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addItem();
                  }}
                  style={{ flex: 1, textAlign: 'left' }}
                  maxLength={60}
                />
                <motion.button whileTap={{ scale: 0.9 }} className="icon-btn" style={{ border: '1px solid var(--hairline)', color: 'var(--day-hi, #C98BA4)' }} aria-label="add recovery item" onClick={addItem}>
                  <IconPlus size={18} />
                </motion.button>
              </span>
            </div>
          </Setting>

          {/* 3D + motion */}
          <Setting title="3D HERO // WEBGL SCENE">
            <Toggle on={settings.hero3d} disabled={!webglSupported()} label={webglSupported() ? 'RENDER 3D PROGRESS RING' : 'WEBGL UNAVAILABLE // 2D ONLY'} onChange={setHero3d} />
            <Toggle on={settings.deviceTilt} label="TILT FROM DEVICE MOTION (REQUIRES PERMISSION)" onChange={(v) => void onDeviceTilt(v)} />
          </Setting>

          {/* data safety */}
          <Setting title="DATA // BACKUP & PERSISTENCE">
            <div className="stack" style={{ gap: 8 }}>
              <span className="hist-set">
                <span className="hist-set__ex">LAST BACKUP</span>
                <span className="num" style={{ color: backupAge != null && backupAge >= 7 ? '#FF5CA0' : 'var(--text-mid)' }}>
                  {backupAt == null ? 'NEVER' : backupAge === 0 ? 'TODAY' : `${backupAge}D AGO`}
                </span>
              </span>
              <button className="btn btn--primary btn--full btn--lg" onClick={() => void onExport()}>
                <IconDownload size={18} />
                EXPORT JSON BACKUP
              </button>
              <button className="btn btn--ghost btn--full" onClick={() => fileRef.current?.click()}>
                <IconUpload size={18} />
                IMPORT BACKUP
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                aria-label="backup file input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onImportFile(f);
                  e.target.value = '';
                }}
              />
              <span className="hist-set">
                <span className="hist-set__ex">STORAGE PERSISTED</span>
                <span className="num" style={{ color: persisted ? '#FF5CA0' : 'var(--text-mid)' }}>
                  {persisted == null ? 'UNKNOWN' : persisted ? 'YES' : 'NO'}
                </span>
              </span>
              {persisted !== true && (
                <button className="btn btn--ghost btn--full" onClick={() => void onRequestPersist()}>
                  REQUEST PERSISTENT STORAGE
                </button>
              )}
            </div>
          </Setting>

          {/* A2HS hint */}
          {!standalone && !settings.a2hsDismissed && (
            <Setting title="INSTALL // ADD TO HOME SCREEN">
              <p className="body">
                In Safari: tap the <strong>Share</strong> button (square with arrow), scroll to <strong>Add to Home Screen</strong>, confirm. The terminal then runs fullscreen and offline.
              </p>
              <button className="btn btn--ghost btn--full" onClick={dismissA2hs}>
                GOT IT // DISMISS
              </button>
            </Setting>
          )}

          {/* danger */}
          <Setting title="DANGER ZONE">
            <button className="btn btn--danger btn--full" onClick={() => setEraseOpen(true)}>
              ERASE ALL DATA
            </button>
          </Setting>

          <span className="label" style={{ color: 'var(--text-low)', textAlign: 'center', padding: '8px 0' }}>
            HELL'S PARADISE // V-TAPER TERMINAL
          </span>
        </div>
      </div>

      <ConfirmDialog
        open={eraseOpen}
        title="ERASE ALL DATA"
        message="Every session, set, bodyweight entry and recovery day will be deleted. Export a backup first if you need one."
        confirmLabel="ERASE EVERYTHING"
        onConfirm={() => void onErase()}
        onCancel={() => setEraseOpen(false)}
      />
    </div>
  );
}

function Setting({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <motion.div className="glass glass--r28" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
      <span className="glow-layer" />
      <div className="setting">
        <span className="label label--pink">{title}</span>
        {children}
      </div>
    </motion.div>
  );
}

function Toggle({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }): JSX.Element {
  return (
    <button
      className="hist-set"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <span className="hist-set__ex" style={{ fontSize: 11 }}>{label}</span>
      <span
        className="seg"
        style={{ padding: 2, minWidth: 52, flex: '0 0 auto' }}
        aria-hidden="true"
      >
        <span className={`seg__opt${on ? ' seg__opt--on' : ''}`} style={{ minHeight: 26, minWidth: 46, pointerEvents: 'none' }}>
          {on ? 'ON' : 'OFF'}
        </span>
      </span>
    </button>
  );
}
