import { loadingMotionPolicy } from '../dashboard/loading-presentation';

type LoadingSkeletonProps = {
  className: string;
  reducedMotion?: boolean;
  key?: string | number;
};

export function LoadingSkeleton({ className, reducedMotion = false }: LoadingSkeletonProps) {
  const animationClass = loadingMotionPolicy(reducedMotion).shimmer ? '' : 'ceruti-skeleton-static';
  return <span aria-hidden="true" className={`ceruti-skeleton ${animationClass} ${className}`} />;
}
