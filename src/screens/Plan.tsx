import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { DAY_ACCENTS, SPLITS, getExercise, splitGroups } from '../data/exercises';
import { WEEK_ORDER, splitForDow, DOW_LABELS } from '../data/schedule';
import { dowOf, formatDateFull, todayStr } from '../logic/dates';

/**
 * Plan: the fixed weekly schedule. Any day can be browsed (tap to expand the
 * exact exercise list); today is highlighted. Logging happens on Today.
 */
export function PlanScreen(): JSX.Element {
  const today = todayStr();
  const todayDow = dowOf(today);
  const todaySplit = splitForDow(todayDow);
  const [openDay, setOpenDay] = useState<string | null>(WEEK_ORDER.find(([, sid]) => sid === todaySplit)?.[0] ?? null);

  const rows = useMemo(
    () =>
      WEEK_ORDER.map(([dow, sid]) => {
        const isToday = DOW_LABELS[todayDow] === dow;
        return { dow, sid, isToday, split: SPLITS[sid], groups: splitGroups(sid) };
      }),
    [todayDow],
  );

  return (
    <div className="page" data-split={todaySplit} style={{ '--day': DAY_ACCENTS[todaySplit].base, '--day-hi': DAY_ACCENTS[todaySplit].hi } as React.CSSProperties}>
      <header className="page-head">
        <div className="page-head__row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label label--hi">WEEKLY SPLIT PROTOCOL</span>
            <h1 className="title">PLAN</h1>
            <span className="label" style={{ color: 'var(--text-mid)' }}>{`TODAY // ${formatDateFull(today)}`}</span>
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <div className="stack">
          {rows.map((row, i) => {
            const open = openDay === row.dow;
            return (
              <motion.div
                key={row.dow}
                className="glass glass--r28"
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 30, delay: i * 0.05 }}
              >
                <span className="glow-layer" style={{ opacity: open ? 1 : 0 }} />
                <button
                  type="button"
                  className="ex-card__head"
                  style={{ padding: '14px 16px' }}
                  aria-expanded={open}
                  aria-label={`${row.dow}: ${row.split.name}`}
                  onClick={() => setOpenDay(open ? null : row.dow)}
                >
                  <span
                    className="rcl-item__box"
                    style={{ color: DAY_ACCENTS[row.sid].hi, border: `1px solid ${DAY_ACCENTS[row.sid].base}66`, borderRadius: 12, width: 44, height: 44 }}
                    aria-hidden="true"
                  >
                    <span className="num" style={{ fontSize: 13 }}>{row.sid}</span>
                  </span>
                  <span className="ex-card__name-wrap">
                    <span className="ex-card__name" style={{ color: row.isToday ? DAY_ACCENTS[row.sid].hi : undefined }}>
                      {`${row.dow} // ${row.split.name}`}
                    </span>
                    <span className="ex-card__meta">
                      {row.isToday && <span className="chip chip--pr">TODAY</span>}
                      <span className="label" style={{ fontSize: 9 }}>{row.split.subtitle}</span>
                    </span>
                  </span>
                </button>
                {open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 32 }}
                    style={{ overflow: 'hidden', padding: '0 16px 14px' }}
                  >
                    <div className="stack" style={{ gap: 6 }}>
                      {row.groups.length === 0 ? (
                        <span className="hist-set" style={{ minHeight: 40 }}>
                          RECOVERY CHECKLIST ONLY // NO LIFTS
                        </span>
                      ) : (
                        row.groups.map((g) => (
                          <span key={g.kind === 'single' ? g.entry.exerciseId : g.key} className="hist-set">
                            <span className="num" style={{ color: DAY_ACCENTS[row.sid].hi }}>{String(g.number).padStart(2, '0')}</span>
                            <span className="hist-set__ex">
                              {g.kind === 'single'
                                ? getExercise(g.entry.exerciseId).name
                                : `${getExercise(g.a.exerciseId).name} + ${getExercise(g.b.exerciseId).name}`}
                            </span>
                            {g.kind === 'superset' && <span className="chip">A/B</span>}
                          </span>
                        ))
                      )}
                      {row.sid === 'CC' && <span className="hist-set" style={{ minHeight: 40 }}>+ OPTIONAL CARDIO LOG // TYPE · MINUTES</span>}
                    </div>
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
