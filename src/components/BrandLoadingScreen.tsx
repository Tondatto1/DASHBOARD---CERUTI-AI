import { motion, useReducedMotion } from 'motion/react';
import { loadingMotionPolicy } from '../dashboard/loading-presentation';
import { Logo } from './Logo';

export function BrandLoadingScreen() {
  const reduceMotion = useReducedMotion();
  const motionPolicy = loadingMotionPolicy(!!reduceMotion);
  const duration = reduceMotion ? 0.12 : 0.22;
  const motionValues = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, scale: 0.985 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.995 } };

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-50/95 backdrop-blur-sm"
      initial={motionValues.initial}
      animate={motionValues.animate}
      exit={motionValues.exit}
      transition={{ duration, ease: 'easeOut' }}
    >
      <span className="sr-only">Carregando Dashboard</span>
      <div className={`brand-loader-mark${motionPolicy.shimmer ? ' brand-loader-halo' : ''}`} aria-hidden="true">
        <Logo className="h-16 w-16 border-emerald-100 shadow-md" />
      </div>
    </motion.div>
  );
}
