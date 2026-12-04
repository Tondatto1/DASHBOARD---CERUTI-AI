import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { easeIn, motion, useReducedMotion } from 'motion/react';

const CERUTI_C_PATH = 'M 178 69 C 163 56 146 49 128 49 C 83 49 51 83 51 128 C 51 173 83 207 128 207 C 146 207 163 200 178 187';
const LOADER_POINT_COUNT = 34;
const POINT_STAGGER = 0.024;
const POINT_REVEAL_DURATION = 0.18;
const DEFAULT_EXIT_DURATION = 3.15;
const C_VIEWBOX_SIZE = 256;
const TRAIL_CONFIG = [
  { delayMs: 210, maxOpacity: 0.30 },
  { delayMs: 420, maxOpacity: 0.16 },
] as const;
const TRAIL_FRAME_COUNT = 40;

interface LoaderPoint {
  x: number;
  y: number;
  index: number;
}

export function calculateLoaderExitScale(viewportWidth: number, viewportHeight: number, symbolWidth: number) {
  const width = Math.max(1, symbolWidth);
  const rightReach = width * ((178 - 128) / C_VIEWBOX_SIZE);
  const verticalReach = width * ((128 - 49) / C_VIEWBOX_SIZE);
  return Math.max(16, Math.ceil(Math.max(viewportWidth / (2 * rightReach), viewportHeight / (2 * verticalReach)) * 1.12));
}

function zoomScaleAt(progress: number, exitScale: number) {
  const times = [0, 0.25, 0.74, 1];
  const scales = [1, 1.2, exitScale, exitScale * 1.4];
  const position = Math.max(0, Math.min(1, progress));

  for (let index = 1; index < times.length; index++) {
    if (position <= times[index]) {
      const segmentProgress = (position - times[index - 1]) / (times[index] - times[index - 1]);
      return scales[index - 1] + (scales[index] - scales[index - 1]) * easeIn(segmentProgress);
    }
  }
  return scales[scales.length - 1];
}

function trailStrengthAt(progress: number) {
  if (progress <= 0.24 || progress >= 0.94) return 0;
  if (progress < 0.4) return (progress - 0.24) / 0.16;
  if (progress <= 0.68) return 1;
  return (0.94 - progress) / 0.26;
}

export function loaderExitMotion(reduceMotion: boolean, exitScale: number) {
  if (reduceMotion) {
    return {
      overlay: { opacity: 0, transition: { duration: 0.14, times: [0, 1], ease: 'easeOut' as const } },
      symbol: { scale: 1, transition: { duration: 0.14, times: [0, 1], ease: 'easeOut' as const } },
      trails: TRAIL_CONFIG.map(() => ({ opacity: 0, scale: 1, transition: { duration: 0.14, ease: 'easeOut' as const } })),
    };
  }

  const frames = Array.from({ length: TRAIL_FRAME_COUNT + 1 }, (_, index) => index / TRAIL_FRAME_COUNT);
  const duration = DEFAULT_EXIT_DURATION;

  return {
    overlay: {
      opacity: [1, 1, 1, 0],
      transition: { duration, times: [0, 0.64, 0.77, 1], ease: 'easeInOut' as const },
    },
    symbol: {
      scale: [1, 1.2, exitScale, exitScale * 1.4],
      transition: { duration, times: [0, 0.25, 0.74, 1], ease: 'easeIn' as const },
    },
    trails: TRAIL_CONFIG.map(({ delayMs, maxOpacity }) => ({
      opacity: frames.map((progress) => maxOpacity * trailStrengthAt(progress)),
      scale: frames.map((progress) => zoomScaleAt(progress - delayMs / (duration * 1000), exitScale)),
      transition: { duration, times: frames, ease: 'linear' as const },
    })),
  };
}

export function BrandLoadingScreen() {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const [points, setPoints] = useState<LoaderPoint[]>([]);
  const [showPoints, setShowPoints] = useState(false);
  const [exitScale, setExitScale] = useState(48);
  const reduceMotion = useReducedMotion();
  const exitMotion = loaderExitMotion(Boolean(reduceMotion), exitScale);

  useLayoutEffect(() => {
    const path = pathRef.current;
    const svg = svgRef.current;
    if (!path || !svg) return;

    const length = path.getTotalLength();
    setPoints(Array.from({ length: LOADER_POINT_COUNT }, (_, index) => {
      const point = path.getPointAtLength(length * ((index + 0.5) / LOADER_POINT_COUNT));
      return { x: point.x, y: point.y, index };
    }));

    const updateExitScale = () => {
      setExitScale(calculateLoaderExitScale(window.innerWidth, window.innerHeight, svg.getBoundingClientRect().width));
    };
    updateExitScale();
    window.addEventListener('resize', updateExitScale);
    return () => window.removeEventListener('resize', updateExitScale);
  }, []);

  useEffect(() => {
    if (points.length !== LOADER_POINT_COUNT || reduceMotion) return;
    const frame = requestAnimationFrame(() => setShowPoints(true));
    return () => cancelAnimationFrame(frame);
  }, [points.length, reduceMotion]);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Carregando Dashboard"
      className="ceruti-loader-overlay fixed inset-0 z-[var(--layer-global-overlay)] flex items-center justify-center overflow-hidden"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={exitMotion.overlay}
    >
      <div className="ceruti-loader-stage relative flex items-center justify-center">
        {exitMotion.trails.map((trail, trailIndex) => (
          <motion.svg
            key={trailIndex}
            className="ceruti-loader-symbol ceruti-loader-trail absolute inset-0"
            data-trail-index={trailIndex}
            viewBox="0 0 256 256"
            focusable="false"
            aria-hidden="true"
            initial={{ opacity: 0, scale: 1 }}
            animate={{ opacity: 0, scale: 1 }}
            exit={trail}
          >
            {points.map(({ x, y, index }) => (
              <circle key={index} className="ceruti-loader-point" cx={x} cy={y} r="4" />
            ))}
          </motion.svg>
        ))}
        <motion.svg
          ref={svgRef}
          className="ceruti-loader-symbol"
          viewBox="0 0 256 256"
          focusable="false"
          aria-hidden="true"
          initial={{ scale: 1 }}
          animate={{ scale: 1 }}
          exit={exitMotion.symbol}
        >
          <path ref={pathRef} className="ceruti-loader-guide" d={CERUTI_C_PATH} />
          {points.map(({ x, y, index }) => (
            <motion.circle
              key={index}
              className="ceruti-loader-point"
              cx={x}
              cy={y}
              r="4"
              initial={false}
              animate={{ opacity: reduceMotion || showPoints ? 1 : 0, scale: reduceMotion || showPoints ? 1 : 0.25 }}
              exit={{ opacity: 1, scale: 1, transition: { duration: reduceMotion ? 0 : 0.12 } }}
              transition={reduceMotion ? { duration: 0 } : { delay: index * POINT_STAGGER, duration: POINT_REVEAL_DURATION, ease: 'easeOut' }}
            />
          ))}
        </motion.svg>
      </div>
    </motion.div>
  );
}
