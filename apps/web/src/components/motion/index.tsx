import { animate, MotionConfig, useReducedMotion } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Honours the OS reduced-motion setting for every motion component. */
export const Motion = ({ children }: { children: ReactNode }) => <MotionConfig reducedMotion="user">{children}</MotionConfig>;

export function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null); const prev = useRef(0); const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !ref.current) { if (ref.current) ref.current.textContent = String(value); prev.current = value; return; }
    const c = animate(prev.current, value, { duration: 0.6, ease: 'easeOut', onUpdate: (v) => { if (ref.current) ref.current.textContent = String(Math.round(v)); } });
    prev.current = value; return () => c.stop();
  }, [value, reduce]);
  return <span ref={ref}>{value}</span>;
}
