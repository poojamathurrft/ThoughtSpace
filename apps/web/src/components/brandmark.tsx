import { cn } from '@/lib/utils';

/** Overlapping translucent discs echoing the Room for Thought "ROOM" logo (colours multiply where they overlap). */
export function BrandMark({ className, size = 14 }: { className?: string; size?: number }) {
  const hues = ['bg-coral', 'bg-lime', 'bg-leaf', 'bg-turq', 'bg-magenta'];
  return (
    <span aria-hidden className={cn('inline-flex items-center', className)}>
      {hues.map((h, i) => <span key={h} className={cn('rounded-full opacity-90 mix-blend-multiply', h)} style={{ width: size, height: size, marginLeft: i ? -size * 0.3 : 0 }} />)}
    </span>
  );
}
