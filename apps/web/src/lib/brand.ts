/** Room for Thought logo hues. Class names are written out in full so Tailwind can see them. */
export const HUES = ['coral', 'lime', 'turq', 'leaf', 'magenta'] as const;
export type Hue = (typeof HUES)[number];
export const HUE_CLASS: Record<Hue, { chip: string; dot: string; bar: string; edge: string; ink: string; wash: string }> = {
  coral: { chip: 'bg-coral-soft text-coral-ink', dot: 'bg-coral', bar: 'bg-coral', edge: 'border-t-coral', ink: 'text-coral-ink', wash: 'bg-coral-wash' },
  lime: { chip: 'bg-lime-soft text-lime-ink', dot: 'bg-lime', bar: 'bg-lime', edge: 'border-t-lime', ink: 'text-lime-ink', wash: 'bg-lime-wash' },
  turq: { chip: 'bg-turq-soft text-turq-ink', dot: 'bg-turq', bar: 'bg-turq', edge: 'border-t-turq', ink: 'text-turq-ink', wash: 'bg-turq-wash' },
  leaf: { chip: 'bg-leaf-soft text-leaf-ink', dot: 'bg-leaf', bar: 'bg-leaf', edge: 'border-t-leaf', ink: 'text-leaf-ink', wash: 'bg-leaf-wash' },
  magenta: { chip: 'bg-magenta-soft text-magenta-ink', dot: 'bg-magenta', bar: 'bg-magenta', edge: 'border-t-magenta', ink: 'text-magenta-ink', wash: 'bg-magenta-wash' },
};
/** Stable hue for a name/id (categories, projects) so a thing keeps its colour everywhere. */
export const hueFor = (key: string): Hue => HUES[[...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
