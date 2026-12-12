# Thoughtspace design system
Identity: coquette + Korean stationery + pastel planner. Warm vanilla page, pink/lavender accents, chocolate text.
- Palette tokens in `apps/web/src/index.css` (`paper, powder, blush, lavender, butter, sage, plum, ink, muted`). **`rose` (#C88FA7) is decorative only (2.5:1).** Text: ink 8.9:1, muted 6.1:1; primary button plum/white 5.4:1.
- Type: Nunito Sans (UI, all data screens), Fraunces (page/section headings), Caveat (rare handwritten annotations via `<Hand>`; never carries data). Fonts self-hosted via @fontsource (no CDN).
- Shape: 14px cards, 10px inputs/nav, pill buttons/badges. One soft shadow (`shadow-soft`).
- Decor (`components/decor.tsx`, aria-hidden): Bow, Sparkle, Heart, Flower, Squiggle, Washi. Max one or two per screen; none on finance, points ledger, settings, permissions, reports, sensitive feedback.
- Icons: Lucide for function; no emoji as icons.
- Motion: Motion lib only, ≤200ms, `MotionConfig reducedMotion="user"`. No ambient/looping animation.
- Planned custom art (own SVG, no third-party assets yet): Growth Garden, Points Wallet, Ideas scrapbook, reward badges, planner calendar.
- Libraries: shadcn-style primitives hand-adapted on Radix. Magic UI / Aceternity / Motion Primitives not used yet; any adoption must be restyled to these tokens.

## Illustrations
Open Peeps (CC0, Pablo Stanley): 8 hand-picked SVGs in `apps/web/src/assets/peeps/`, recoloured to chocolate/cream and svgo-optimised (~13–23 kB each, loaded as separate files, not in the JS bundle). Use via `<Peep name=… />` (`components/peep.tsx`): decorative (`alt=""`) with a soft pastel blob behind. Used on: login, dashboard greeting, empty states only. Licence note: `assets/peeps/LICENSE.md`.
3dicons (CC0): 8 icons (trophy, gift, star, medal, heart, flag, coin, wallet) in `apps/web/src/assets/icons3d/`, exported from Figma (Front/Clay set), tinted to the pastel palette, 512px PNG with transparency. Use via `<Icon3D>` / `RewardBadge` (`components/icon3d.tsx`). Used only for achievements, the points wallet and the dashboard points card. The library has no crown/ribbon icon. Licence: `assets/icons3d/LICENSE.md`.
