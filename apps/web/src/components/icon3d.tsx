import { cn } from '@/lib/utils';
import coin from '@/assets/icons3d/coin.png?url';
import flag from '@/assets/icons3d/flag.png?url';
import gift from '@/assets/icons3d/gift.png?url';
import heart from '@/assets/icons3d/heart.png?url';
import medal from '@/assets/icons3d/medal.png?url';
import star from '@/assets/icons3d/star.png?url';
import trophy from '@/assets/icons3d/trophy.png?url';
import wallet from '@/assets/icons3d/wallet.png?url';

/** 3dicons (CC0, realvjy) — "front / clay" set tinted to the Thoughtspace pastels. See assets/icons3d/LICENSE.md. */
const ICONS = { coin, flag, gift, heart, medal, star, trophy, wallet } as const;
export type Icon3DName = keyof typeof ICONS;
export const ACHIEVEMENT_ICONS: Icon3DName[] = ['trophy', 'medal', 'star', 'flag', 'heart', 'gift'];

/** Decorative by default (alt=""); pass `alt` when it carries meaning. Used sparingly: rewards, milestones, wallet. */
export function Icon3D({ name, size = 56, alt = '', className }: { name: Icon3DName; size?: number; alt?: string; className?: string }) {
  return <img src={ICONS[name]} alt={alt} width={size} height={size} loading="lazy" decoding="async" className={cn('select-none object-contain drop-shadow-[0_6px_8px_rgba(120,98,127,0.18)]', className)} />;
}
/** Stable icon choice per milestone name so a badge never changes between visits. */
export const iconFor = (key: string): Icon3DName => ACHIEVEMENT_ICONS[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % ACHIEVEMENT_ICONS.length];
