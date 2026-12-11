import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';

type DashboardModalProps = {
  titleId: string;
  dialogId?: string;
  initialFocusId?: string;
  onClose(): void;
  children: ReactNode;
  variant?: 'default' | 'wide' | 'purchase' | 'event-details';
};

export function DashboardModal({ titleId, dialogId, initialFocusId, onClose, children, variant = 'default' }: DashboardModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFirst = () => {
      const preferred = initialFocusId ? document.getElementById(initialFocusId) : null;
      const field = dialogRef.current?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
      const first = field ?? dialogRef.current?.querySelector<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
      ((preferred && dialogRef.current?.contains(preferred) ? preferred : null) ?? first ?? dialogRef.current)?.focus();
    };
    const containTabFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const dialogFocusables = [...dialogRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      const toastCloseButtons = [...document.querySelectorAll<HTMLElement>('[data-dashboard-toast-close]:not([disabled])')];
      const focusable = [...dialogFocusables, ...toastCloseButtons];
      if (focusable.length === 0) { event.preventDefault(); dialogRef.current.focus(); return; }
      const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
      if (currentIndex < 0) return;
      event.preventDefault();
      const nextIndex = (currentIndex + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
      focusable[nextIndex]?.focus();
    };
    document.addEventListener('keydown', containTabFocus, true);
    const frame = requestAnimationFrame(focusFirst);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', containTabFocus, true);
      document.body.style.overflow = previousOverflow;
      openerRef.current?.focus();
    };
  }, [initialFocusId]);

  return createPortal(
      <motion.div className={`fixed inset-0 z-[var(--layer-modal)] flex items-center justify-center overflow-y-auto ${variant !== 'default' ? 'p-2 sm:p-4' : 'p-4'}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <button type="button" className="absolute inset-0 cursor-default bg-slate-950/45 backdrop-blur-sm" aria-label="Fechar modal" onClick={onClose} />
        <motion.div
          ref={dialogRef}
          id={dialogId}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
          }}
          initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.98, y: reduceMotion ? 0 : 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.99, y: 4 }}
          transition={{ duration: reduceMotion ? 0 : 0.16, ease: 'easeOut' }}
          className={`relative z-10 border border-slate-100 bg-white shadow-2xl outline-none ${variant === 'wide'
            ? 'h-[calc(100dvh-16px)] w-[calc(100vw-16px)] max-w-none overflow-hidden rounded-2xl p-0 sm:h-[calc(100dvh-32px)] sm:w-[calc(100vw-32px)] sm:rounded-3xl md:h-[90dvh] md:w-[92vw] md:rounded-3xl min-[1200px]:h-[84dvh] min-[1200px]:max-h-[860px] min-[1200px]:w-[78vw] min-[1200px]:max-w-[1280px]'
            : variant === 'purchase'
              ? 'h-[calc(100dvh-16px)] w-[calc(100vw-16px)] max-w-none overflow-hidden rounded-2xl p-0 sm:h-[calc(100dvh-32px)] sm:w-[calc(100vw-32px)] sm:rounded-3xl md:h-[90dvh] md:w-[94vw] md:max-w-[1200px] min-[1200px]:h-[84dvh] min-[1200px]:max-h-[860px]'
          : variant === 'event-details'
            ? 'max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[720px] overflow-y-auto rounded-3xl p-6 sm:p-8'
            : 'max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[480px] overflow-y-auto rounded-3xl p-6 sm:p-8'}`}
        >{children}</motion.div>
      </motion.div>,
    document.body,
  );
}
