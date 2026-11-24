# DOM Brand Sheet

> Every file in this folder is **generated** from `source/emblem-original.png` by `tools/brand/build.mjs`.
> **Do not edit or hand-export assets.** Change the pipeline or its `CONFIG` instead, then rebuild:
>
> ```bash
> cd tools/brand && npm install && npm run build && npm test
> ```
>
> Measured values (colours, bounding box, centring) are in [`brand.json`](brand.json). Review images are in [`previews/`](previews/).

---

## 1. The mark

| | |
|---|---|
| **Name** | DOM |
| **Emblem** | Stylised sport motorcycle: white body strokes, orange accents, rear wheel and swing-arm |
| **Wordmark** | "DOM" in **Michroma** Regular, tracking +8%, converted to outlines (no font needed at runtime) |
| **Lockup** | Emblem (2× cap height) + gap (0.45× cap height) + wordmark, vertically centred |

![Lockups on dark and light](previews/lockups.png)

## 2. Colours

| Role | Hex | Notes |
|---|---|---|
| **DOM Orange** | **`#FC6B05`** | Median of 10,224 orange pixels in the original logo. Use this exact value for the `brand` token (F0.2). |
| White | `#FFFFFF` | Emblem body on dark backgrounds |
| Black | `#000000` | Backgrounds; emblem body on light backgrounds |

**Contrast** (WCAG 2.x, measured by the build):

| Pair | Ratio | Rule |
|---|---|---|
| Black text on orange | **7.24 : 1** | ✅ Use this for every orange button and label |
| White text on orange | **2.90 : 1** | ⛔ **Forbidden.** Fails AA for normal and large text |
| Orange on black | 7.24 : 1 | ✅ Orange text and icons on black are fine |

## 3. Files and where they go

| File | Size | Use | Wire into (F1.1, `apps/mobile/app.config.ts`) |
|---|---|---|---|
| `emblem.svg` | vector, 1024 box | Master colour emblem (optically centred, 88% fit) | In-app `<Logo/>` component (via react-native-svg) |
| `emblem-tight.svg` | vector, tight box | Emblem cropped to its ink, for layouts and headers | Live-tracking page header, share cards |
| `emblem-mono.svg` | vector | White silhouette | Watermarks, overlays |
| `emblem-on-light.svg` / `emblem-on-light-1024.png` | vector / 1024 | Black body + orange, for **light backgrounds** (Sun mode, web) | Sun-mode header |
| `emblem-1024.png` | 1024², transparent | Raster master | — |
| `icon-ios-1024.png` | 1024², **no alpha**, black bg, 70% fit | App icon (iOS + default) | `icon`, `ios.icon` |
| `adaptive-foreground-1024.png` | 1024², transparent | Android adaptive icon foreground; all ink inside the 66 dp safe circle | `android.adaptiveIcon.foregroundImage` |
| `adaptive-background-1024.png` | 1024², black | Android adaptive background (or use `backgroundColor: '#000000'`) | `android.adaptiveIcon.backgroundColor` |
| `adaptive-monochrome-1024.png` | 1024², white silhouette | Android 13+ themed icon | `android.adaptiveIcon.monochromeImage` |
| `notification-icon-96.png` | 96², white silhouette | Android status-bar / notification icon | `expo-notifications` plugin `icon`, `color: '#FC6B05'` |
| `splash-icon-1024.png` | 1024², transparent | Splash image (Expo SDK 52+ splash) | `expo-splash-screen` plugin `image`, `imageWidth: 200`, `backgroundColor: '#000000'` |
| `splash-2048.png` | 2048², black | Full-bleed splash (legacy/web/marketing) | — |
| `favicon.svg`, `favicon-48.png` | vector / 48² | Browser tab (emblem on a black rounded tile) | `web.favicon`; `apps/live` |
| `icon-192.png`, `icon-512.png` | 192² / 512² | Web manifest icons | `apps/live` manifest |
| `wordmark-white.svg/png`, `wordmark-black.svg/png` | vector / 2048 w | Wordmark alone | Onboarding hero, About |
| `lockup-horizontal.svg/png` | vector / 2048 w | Emblem + wordmark (white) | Splash end-frame, share cards, live page |

> **Path note for F1.1:** Expo resolves asset paths relative to `apps/mobile/`, so reference these as `../../assets/brand/<file>`, or copy them at build time with a small prebuild step. Pick one and record it in F1.1.

### Suggested `app.config.ts` excerpt (for F1.1)
```ts
icon: '../../assets/brand/icon-ios-1024.png',
ios: { icon: '../../assets/brand/icon-ios-1024.png' },
android: {
  adaptiveIcon: {
    foregroundImage: '../../assets/brand/adaptive-foreground-1024.png',
    monochromeImage: '../../assets/brand/adaptive-monochrome-1024.png',
    backgroundColor: '#000000',
  },
},
web: { favicon: '../../assets/brand/favicon-48.png' },
plugins: [
  ['expo-splash-screen', { image: '../../assets/brand/splash-icon-1024.png', imageWidth: 200, resizeMode: 'contain', backgroundColor: '#000000' }],
  ['expo-notifications', { icon: '../../assets/brand/notification-icon-96.png', color: '#FC6B05' }],
],
```

## 4. Geometry decisions

- **Original problem:** in the source PNG the emblem sits off-centre (bbox x 640–1167, y 265–734 on a 1536×1024 canvas).
- **Optical centring:** the emblem's visual mass sits slightly right of and above its bounding-box centre, pulled by the rear wheel and the tail (mass centroid 913.5, 494.2 vs bbox centre 904, 500). Every asset is placed on the point halfway between the two (`opticalBlend: 0.5`), which looks centred to the eye rather than just mathematically.
- **Fit ratios:**

  | Asset | Fit |
  |---|---|
  | App icon | Longest side = 70% |
  | Master / splash icon | 88% |
  | Adaptive foreground | Farthest ink pixel at 30% of the canvas from the centre (Android safe zone is 30.6%) |
  | Notification | 92% |
  | Favicon tile | 80% |

- **Tracing:** the white and orange shapes are traced separately (potrace, 4× supersampled) from anti-aliased coverage maps. Their edges meet at the original anti-aliasing midline, so there are no gaps or overlaps between the colours.

![Adaptive icon under launcher masks — dashed circle = safe zone](previews/adaptive-masks.png)
![App icon at home-screen sizes](previews/icon-sizes.png)
![Notification icon at status-bar sizes on dark and light bars](previews/notification-sizes.png)

## 5. Usage rules

**Clear space:** keep empty space of at least **25% of the emblem's height** on every side. The lockup's built-in padding already respects this.

**Minimum sizes:**

| Mark | Minimum |
|---|---|
| Colour emblem | 32 dp / 32 px |
| Silhouette | 24 dp |
| Wordmark | 12 dp cap height |
| Lockup | 120 dp wide |

**Do**
- Use the colour emblem on black or very dark surfaces (`bg`, `surface`).
- Use `emblem-on-light` or the black tile (`favicon.svg` style) on light surfaces.
- Use the white silhouette wherever the platform tints icons (notifications, Android themed icons).

**Don't**
- Don't stretch, rotate, skew, or redraw parts of the emblem.
- Don't recolour the orange accents, and don't put the colour emblem on an orange or white background.
- Don't place white text on DOM Orange (2.9:1 fails contrast).
- Don't add effects (outer glow, drop shadow, gradient) to the mark itself. The orange "rim-light" glow is a *card* treatment (F0.2), not a logo treatment.
- Don't type the wordmark in a live font; always use the outlined SVG.

## 6. Licences and provenance

| Item | Licence / note |
|---|---|
| Emblem | Team-owned logo (`../../../Futuristic White and Orange Motorcycle Emblem (2).png`), copied unchanged to `source/` (sha256 in `brand.json`) |
| Michroma font | SIL Open Font License 1.1, in `assets/fonts/michroma/` (see `OFL.txt`). Embedding outlines in the logo is permitted. |
| Build tooling | `sharp`, `potrace` (JS port), `opentype.js`. `npm audit` reports a moderate advisory in `phin` (an HTTP client inside jimp, used by potrace). The pipeline only reads local files and never ships in the app, so it is accepted; re-check when upgrading. |

**Before store submission (F8.4):** run a trademark check on the name "DOM" and the emblem in Pakistan and target stores.
