# Sonderly: Website Design Brief

> **For the Claude working on the website repo:** this is the visual and verbal design system of the Sonderly mobile app (Expo / React Native). Build the marketing site so it looks like it belongs to the app. Every value here comes straight from the app's source (`src/constants/*.ts` and its components). Where the app has no web equivalent, there's a translation rule. If something isn't covered, follow the **spirit** section at the end and don't invent new colors or fonts.

---

## 1. What the app is (for copy and imagery)

**Sonderly** is an app for sharing and listening to short **voice stories** about culture and identity. The name comes from *sonder*: realizing that every stranger has a life as full as your own.

- **Tagline (used on the app's welcome screen):** "Wander into other people's stories."
- **Core metaphor: the night sky.**
  - Each **story is a star** ⭐.
  - Each **person is a galaxy** 🌌. People who've shared more stories have bigger galaxies.
  - Your stories make up **your sky**. Stories on the same topic join into a **constellation** (thin white lines between stars).
- **Topics (always in this order):** Food, Music, Beliefs, Dance, Fashion, Heritage (plus "Other" for prompts people write themselves).
- **Main flows:**
  1. **Share:** pick a topic → get a prompt (e.g. "What food reminds you of home?") or write your own → record your answer by voice → add photos (optional) → share.
  2. **Explore:** drag around a big space full of galaxies, filter by topic, search by name or @username, tap a galaxy to see that person's sky.
  3. **Listen:** open a star → hit the big pink Play → read along with a lyrics-style transcript → comment, reply with your own voice, save it, or "Answer this prompt" with your own story.
- **Tabs in the app:** Home ("Your Stories"), Add (Share), Explore. Notifications live behind a bell on Home, and Saved Stories behind a bookmark.
- **Safety:** stories are reviewed before others can see them, and you can report stories and people.

Good section ideas for the site: Hero → "Every story is a star" → Share / Explore / Listen (3 steps) → Topics → Team / Download.

---

## 2. Color tokens

Use these as CSS custom properties. **Don't add new hues.** For anything in between, use opacity versions of these.

```css
:root {
  /* Primary */
  --daffodil: #FFD43B;   /* stars, highlights, the active tab, primary buttons */
  --plum:     #2D1628;   /* the base background everywhere (the night sky) */
  --blush:    #FA8B99;   /* the main action: Play/Record circle, "Create account", logo, saved state */
  --dusk:     #75506F;   /* glows in the sky, dialogs, search icon tint */

  /* Neutral */
  --white:      #FFFFFF;
  --space-gray: #1D1C1C; /* text on white inputs */

  /* Functional */
  --red: #FF3B30;        /* notification badges and errors only */

  /* Derived (used exactly like this in the app) */
  --muted-text: rgba(255, 255, 255, 0.70); /* subtitles, hints */
  --caption:    rgba(255, 255, 255, 0.75); /* caption text */
  --card:       rgba(117, 80, 111, 0.75);  /* translucent dusk: cards, chips, secondary buttons */
  --navy-glow:  #171431;                   /* only used in the sky background glows */
  --scrim:      rgba(12, 6, 12, 0.66);     /* modal backdrop */
  --track:      rgba(255, 255, 255, 0.25); /* progress bar track */
}
```

**How the colors are used**
- The site is **dark only**: there's no light mode, because the app has none. The page background is always `--plum` with the sky glows (§4) on top.
- Text is **white** on plum. Secondary text is `--muted-text`.
- **Daffodil = stars and "active".** Use it for star icons, highlights, and a primary CTA with **plum text**.
- **Blush = "do the main thing".** In the app it's the big round Play/Record button and the "Create account" button. Use it for the main CTA on the site (e.g. "Get the app") with **plum text**.
- **Card (`--card`)** is the one surface color. It's translucent, so the sky shows through. Use it for cards, chips, and secondary buttons (white text).
- Selected/toggled state = **inverted**: white background with plum text (filter chips, Transcript pill).

---

## 3. Typography

**One typeface: Montserrat** (Google Fonts), weights **400, 500, 600 only**. No bold 700, no serifs, no second font.

```html
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&display=swap" rel="stylesheet">
```

Every text style uses **letter-spacing −2.2%** (`letter-spacing: -0.022em`).

| Token | Weight | Size / line height | Color | App use |
|---|---|---|---|---|
| `header` | 500 Medium | 32 / 40 | white | Screen titles ("Your Stories", "Explore") |
| `body` | 400 Regular | 20 / 28 | white | Prompts, main reading text |
| `title` | 600 SemiBold | 20 / 26 | white | Card / dialog titles |
| `bodySmall` | 400 Regular | 16 / 24 | white | Longer text, chips, inputs |
| `caption` | 400 Regular | 14 / 20 | rgba(255,255,255,.75) | Hints, "Prompt by @user" |
| `button` | 600 SemiBold | 16 / 20 | set to contrast | All button labels |
| tab label | 500 Medium | 12 | | Bottom tab labels |
| star label | 600 SemiBold | 12 / 16, 85% opacity, text-shadow `0 0 4px rgba(0,0,0,.6)` | white | Topic/date under each star |

**Scaling for the web:** the app's biggest size is 32px. For a landing-page hero you can go bigger (e.g. `clamp(40px, 6vw, 72px)`), but **keep it Montserrat 500 with −2.2% tracking**. Don't jump to a heavier weight to look bolder. Body text stays 16 to 20px.

Copy is **sentence case** everywhere ("Create account", "I already have an account", "Answer this prompt"). No ALL CAPS, no Title Case on buttons.

---

## 4. The sky background (the signature look)

Every screen in the app sits on the same background: **plum, plus four big, very blurry radial glows** (dusk top-left, blush bottom-right, a faint navy in the other two corners). Recreate it exactly like this. Radii are fractions of the viewport's **shorter side** so the glows stay round.

```css
.sky {
  background-color: var(--plum);
  background-image:
    /* drawn bottom to top: the last one listed is at the bottom */
    radial-gradient(circle calc(150vmin) at 95% 88%,
      rgba(250,139,153,.38) 0%, rgba(250,139,153,.304) 25%, rgba(250,139,153,.171) 50%, rgba(250,139,153,.057) 75%, transparent 100%), /* blush, bottom right */
    radial-gradient(circle calc(120vmin) at 5% 12%,
      rgba(117,80,111,.60) 0%, rgba(117,80,111,.48) 25%, rgba(117,80,111,.27) 50%, rgba(117,80,111,.09) 75%, transparent 100%),   /* dusk, top left */
    radial-gradient(circle calc(70vmin) at 5% 90%,
      rgba(23,20,49,.30) 0%, rgba(23,20,49,.21) 15%, rgba(23,20,49,.114) 40%, rgba(23,20,49,.036) 70%, transparent 100%),          /* navy, bottom left */
    radial-gradient(circle calc(70vmin) at 95% 10%,
      rgba(23,20,49,.30) 0%, rgba(23,20,49,.21) 15%, rgba(23,20,49,.114) 40%, rgba(23,20,49,.036) 70%, transparent 100%);         /* navy, top right */
  background-attachment: fixed; /* or apply per full-height section */
}
```

(Layer order in the app, bottom to top: navy top-right, navy bottom-left, dusk top-left, blush bottom-right. CSS lists the topmost layer first, as above.)

**Starfield on top (optional, from the app's sky screens):** small white dots (radius 0.5–1.5px) scattered across the sky at mixed opacities, **twinkling** slowly between full and 25% opacity. **Constellations** are 1px white lines with round caps at about 30% opacity that **draw themselves in** over about 1.4s (stroke-dashoffset animation).

The background has **no hard edges, no visible gradients, and no textures.** It should just feel like a soft, warm night.

---

## 5. Iconography and brand assets

Copy these files from the app repo (`assets/`) into the site:

| File | What it is | Use on site |
|---|---|---|
| `assets/logo.png` | Two overlapping blush globes with a small white star where they overlap | Nav logo, favicon, hero. Shown at 128px on the welcome screen |
| `assets/icon.png` | App icon | App store badges, favicon fallback |
| `assets/star.svg` | The star (rounded, soft points) | The site's main decoration |
| `assets/galaxy.png` | Hand-drawn spiral galaxy: dark purple arms, blush middle ring, daffodil core, white highlights | "Each galaxy is a person" illustrations |

**The star.** Daffodil fill, with an optional **glow halo** (the same star shape behind it with a Gaussian blur, stdDeviation 5.5 in its 111×112 viewBox). Inline SVG:

```html
<svg viewBox="0 0.7 111 111" width="160" height="160" aria-hidden="true">
  <defs><filter id="glow" x="-11" y="-11" width="133" height="134" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="5.5"/></filter></defs>
  <defs><path id="star" d="M47.6713 33.6929C50.6409 26.2231 52.1257 22.4881 54.538 21.9705C55.1723 21.8344 55.8278 21.8344 56.4621 21.9705C58.8744 22.4881 60.3592 26.2231 63.3288 33.6929C65.0176 37.9409 65.8619 40.0649 67.4419 41.5095C67.8851 41.9148 68.3661 42.2756 68.8783 42.5871C70.7045 43.6977 72.9841 43.9037 77.5433 44.3157C85.2614 45.0131 89.1204 45.3618 90.2988 47.582C90.5429 48.0418 90.7088 48.5396 90.7897 49.0548C91.1804 51.5423 88.3435 54.1465 82.6696 59.3551L81.094 60.8015C78.4413 63.2366 77.115 64.4541 76.3478 65.9736C75.8877 66.8851 75.5791 67.8667 75.4345 68.8792C75.1935 70.5671 75.5819 72.3334 76.3587 75.866L76.6362 77.1281C78.0292 83.4633 78.7257 86.6309 77.8563 88.1878C77.0753 89.5864 75.6367 90.4817 74.0475 90.5583C72.2784 90.6436 69.7856 88.594 64.7999 84.4948C61.5152 81.7941 59.8729 80.4438 58.0496 79.9163C56.3835 79.4342 54.6166 79.4342 52.9505 79.9163C51.1273 80.4438 49.4849 81.7941 46.2002 84.4948C41.2145 88.594 38.7217 90.6436 36.9526 90.5583C35.3634 90.4817 33.9248 89.5864 33.1438 88.1878C32.2744 86.6309 32.9709 83.4633 34.3639 77.1281L34.6414 75.866C35.4182 72.3334 35.8066 70.5671 35.5656 68.8792C35.421 67.8667 35.1125 66.8851 34.6523 65.9736C33.8851 64.4541 32.5588 63.2366 29.9061 60.8015L28.3305 59.3551C22.6566 54.1465 19.8197 51.5423 20.2104 49.0548C20.2913 48.5396 20.4572 48.0418 20.7013 47.582C21.8797 45.3618 25.7387 45.0131 33.4568 44.3157C38.016 43.9037 40.2956 43.6977 42.1218 42.5871C42.634 42.2756 43.115 41.9148 43.5582 41.5095C45.1382 40.0649 45.9825 37.9409 47.6713 33.6929Z"/></defs>
  <use href="#star" fill="#FFD43B" filter="url(#glow)"/>
  <use href="#star" fill="#FFD43B"/>
</svg>
```

**UI icons:** the app uses **Lucide** (lucide.dev) outline icons, white, at 20/24/32px with the default 2px stroke. Use Lucide on the site too (`lucide` / `lucide-react`). The app's mapping, so the site uses the same icon for the same idea:

House = home · Plus = share/add · Compass = explore · Mic = record · Play / Pause · RotateCcw / RotateCw = skip ±10s · MessageSquare = comments · FileText = transcript · Bookmark = save · Bell = notifications · ImagePlus = photos · Reply · Send · Search · Flag = report · Lock = private · ChevronLeft / ChevronRight. For a "filled" state (e.g. saved), fill the icon with its color.

---

## 6. Spacing, radius, and sizing

A **4-point scale**. Use these as the site's spacing scale.

```css
:root {
  --space-xxs: 4px;  --space-xs: 8px;  --space-sm: 12px;  --space-md: 16px;
  --space-lg: 24px;  --space-xl: 32px; --space-xxl: 48px;
  --radius-sm: 8px;    /* inputs, small chips */
  --radius-md: 12px;   /* cards, dialogs */
  --radius-full: 999px;/* buttons, chips, avatars: almost every control is a pill or circle */
}
```

- Default side margin and card padding: **16px** (on desktop, center the content in a max-width container and use bigger section spacing, at least `--space-xxl` and up to 96 to 128px between sections).
- **Min touch target 44px.** Primary buttons are **48px** tall.
- Use `gap` rather than margins between items.

---

## 7. Components (web equivalents)

**Primary button:** pill (`radius-full`), min-height 48px, padding 0 24px, Montserrat 600 16px, centered.
- Main CTA: `--blush` background, `--plum` text (like "Create account").
- Alternative: `--daffodil` background, `--plum` text.
- Secondary: `--card` background, white text (like "I already have an account").
- Hover/pressed: opacity 0.8. Disabled: opacity 0.5. **No shadows, borders, or gradients on buttons.**

**Main action circle:** 64px blush circle with a 28px white Lucide Play/Mic icon. It's the most recognizable control in the app. Great as a hero or demo element.

**Round icon button:** 52px circle, `--card` background, 24px white icon. **Pill action:** 52px tall, `--card`, icon + label, padding 0 24px; selected = white background, plum text and icon.

**Card:** `--card` background, `radius-md` (12px), padding 24px top/bottom and 16px sides, white `body` text. No border, no shadow. The prompt card on the story screen is the canonical example: a translucent dusk box holding the prompt question in 20px Montserrat, with an optional caption below ("Prompt by @mina") and a right-aligned small "🎤 Answer this prompt" link.

**Filter chip:** 34px tall pill, padding 0 12px, `--card` background, `bodySmall` white text. Selected = white background, plum text. Optional count: "Food · 3". Topic chips are a great way to list the 6 topics on the site.

**Text input:** white background, `radius-sm`, `--space-gray` text. Search fields: 36px tall, radius 10px, dusk-colored search icon and placeholder.

**Dialog / modal:** `--scrim` backdrop, `--dusk` panel, radius 12px, title in `title` style, pill buttons.

**Progress bar:** 4px track at `--track`, white fill, 14px white thumb. Elapsed and remaining times below.

**Notification badge:** red circle, min 22px, 2px plum border, 11px SemiBold white number.

**Phone mockups:** when showing the app, frame screenshots in a plain dark rounded rectangle (or a minimal device frame) sitting on the sky background. Don't put them on white.

---

## 8. Motion

The app moves **slowly and gently**. Nothing bounces or snaps.
- Story stars **breathe** (a slow scale pulse). Background stars **twinkle** (opacity 1 → 0.25, staggered).
- Constellation lines **draw in** over 1.4s on load.
- On the story screen, photos **orbit** the star while it plays.
- Screens **fade** in.
- **Respect `prefers-reduced-motion`.** The app turns off all of the above when Reduce Motion is on. Do the same: show everything still.

---

## 9. Voice and copy

Warm, plain, short, second person. Like a friend explaining something. Real examples from the app:

- "Wander into other people's stories."
- "Every story you share becomes a star here."
- "Each galaxy is a person. Their stories live inside."
- "Each star is a story. Tap a star to open it."
- "Hear their story in their own voice."
- "Answer it in your own words."
- "Congratulations, you're all set!"

Rules: sentence case; short sentences; no jargon ("post", "content", "users", "engagement"). Say **story, star, sky, galaxy, prompt, share, listen**. Usernames are written as **@username**. Use one middle dot as a separator: "Food · 3", "Food · In review".

---

## 10. Do / Don't

**Do**
- Dark plum sky background on every section, with the soft glows.
- Translucent dusk cards, pill buttons, lots of breathing room.
- Daffodil stars as the main decoration. A glowing star is the hero image.
- Montserrat 400/500/600 with tight −2.2% tracking.
- Blush for the single most important action on each view.

**Don't**
- Use white or light backgrounds, or a light mode.
- Add colors outside the palette (no blues, greens, or purple gradients beyond the sky glows).
- Use a serif or a second font. (The early mockup `docs/hear-story-mock.png` used a serif heading, but the shipped app uses Montserrat. **Follow the app.**)
- Use drop shadows, borders on cards, glassmorphism blur, or neon effects. The only glow in the system is the star halo.
- Use bold 700+ or ALL-CAPS headings.
- Use fast, springy, or parallax-heavy animation.

---

## 11. Source of truth (in the app repo)

If anything here seems ambiguous, these files have the final say:
- `src/constants/colors.ts`, `typography.ts`, `spacing.ts`, `themes.ts`: tokens
- `src/components/SkyBackground.tsx`: the background glows
- `src/components/StarIcon.tsx`, `StorySky.tsx`: the star, sky, and constellations
- `src/components/PrimaryButton.tsx`, `ControlButtons.tsx`, `FilterChips.tsx`: controls
- `src/app/(auth)/welcome.tsx`: the closest thing to a landing page in the app (logo, "Welcome to Sonderly", tagline, two pill buttons on the sky)
- `src/lib/tour.tsx`: onboarding copy (the best source for voice)
