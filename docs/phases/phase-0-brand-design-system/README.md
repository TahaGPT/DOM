# Phase 0: Brand & Design System

**Goal:** turn the DOM logo and the black/white/orange theme into production-ready brand assets, a design-token system that has been checked for contrast, and a reusable component library. Every later screen is built from these pieces.

**Why first:** Nielsen #4 and Shneiderman #1 (consistency) come almost for free when every screen uses the same tokens and components. Accessibility (contrast, target sizes, labels) is solved once inside the components instead of being fixed screen by screen.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F0.1](F0.1-brand-assets.md) | Brand assets (logo cleanup, icon, splash, wordmark) | Must | — (Part B: F1.1) | 🚧 Part A ✅ |
| [F0.2](F0.2-design-tokens-theme.md) | Design tokens & theme (colour, type, spacing, Sun mode, map style) | Must | F0.1 (Part B: F1.1) | 🚧 Part A ✅ |
| [F0.3](F0.3-component-library.md) | Component library + component gallery screen | Must | F0.2, F1.1 | ⬜ |

> F0.3 needs the Expo project from F1.1. Do F0.1 → F0.2 → F1.1 → F0.3.

## Exit criteria
- [ ] All brand exports are in `dom/assets/brand/` *(✅ done)* and wired into `app.config.ts` *(after F1.1)*
- [x] The token contrast test passes (no forbidden pairs) — 47 pairs × 2 themes, 0 failing (`packages/tokens`)
- [ ] The component gallery renders every component in every state, in dark and Sun mode
- [ ] RG-01 and RG-02 are green

## Phase test gate
`pnpm test` + `pnpm e2e:regression` (RG-01, RG-02) are green before Phase 1 screens start using the components.
