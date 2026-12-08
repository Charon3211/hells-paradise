import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const SHEET_SPRING = { type: 'spring', stiffness: 300, damping: 32 } as const;

/** Bottom sheet (thumb-zone actions). Drag down or tap the scrim to dismiss. */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}): JSX.Element {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={SHEET_SPRING}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 500) onClose();
            }}
          >
            <div className="sheet__grabber" />
            <h2 className="label label--pink" style={{ marginBottom: 12 }}>
              {title}
            </h2>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/** Destructive-action confirmation. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}): JSX.Element {
  return (
    <Sheet open={open} title={title} onClose={onCancel}>
      <p className="body" style={{ marginBottom: 16 }}>
        {message}
      </p>
      <div className="stack" style={{ gap: 8 }}>
        <button className="btn btn--danger btn--full btn--lg" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button className="btn btn--ghost btn--full" onClick={onCancel}>
          CANCEL
        </button>
      </div>
    </Sheet>
  );
}
