# CLAUDE.md — standing rules for the ESIM Global mobile app

## Project summary
The React Native (Expo) mobile app for **ESIM.Global**, an eSIM store where
travellers buy mobile data plans for 190+ countries. Users browse destinations,
buy a plan, install the eSIM, and manage usage/top-ups. This is a **new, separate
repo** from the backend.

The backend already exists and is complete: `../esim-backend` (Node/Express,
Railway Postgres, Stripe, Yesim provisioning, Supabase JWT auth). It is deployed
to staging. **`../esim-backend` is READ-ONLY from this repo — never modify it.**
Its rules and API live in `../esim-backend/CLAUDE.md`.

## Stack
- **Expo SDK 57**, React Native 0.86, React 19, **TypeScript** (strict).
- **expo-router** (file-based routing, typed routes).
- **@tanstack/react-query** for server state.
- **@supabase/supabase-js** for auth only (identity provider; no business data).
  Session persisted via a large-value-safe **expo-secure-store** adapter.
- **i18next / react-i18next / expo-localization**. Ships **English (source +
  fallback), Russian, German and Spanish** — see "Translations" below.
- **expo-image**, **expo-font**, **@expo-google-fonts/inter**.
- Icons: **lucide-react-native** (the one icon set — use it everywhere).
- **Payments: `@stripe/stripe-react-native`** (native PaymentSheet) + Apple Pay /
  Google Pay. **`expo-clipboard`** for copyable activation details.
- Runs as a **development build** (`expo-dev-client`) built with **EAS**, **not
  Expo Go** — the Stripe SDK is native. Build once, then use `expo start
  --dev-client` for fast JS reloads (see "How to run"). Apple-sign-in and other
  native auth libraries are still later tasks.

## Folder structure
```
app/                      # expo-router routes
  _layout.tsx             # root: fonts, providers, config gate, splash
  (tabs)/                 # bottom tab bar + Home, My eSIMs, Explore, Profile
  destinations/           # list + [id] detail
  esim/[iccid].tsx        # eSIM detail
  checkout.tsx, order-success.tsx, install-guide.tsx, support.tsx, settings.tsx
  (auth)/                 # sign-in / sign-up
  dev/design.tsx          # DEV-ONLY design system preview (redirects in prod)
  +not-found.tsx
src/
  theme/                  # typed tokens (colors, typography, spacing, shadows) + useTheme()
  components/ui/          # reusable, accessible, theme-only UI kit
  components/             # app-level composites (PlaceholderScreen, ConfigError)
  hooks/                  # shared hooks (useReducedMotion)
  lib/                    # supabase, api client + types, queryClient, secure-store
  i18n/                   # i18next setup + en.json
  config.ts               # EXPO_PUBLIC_* config with fail-fast validation
assets/brand/             # TEMPORARY logo assets (see below)
design/                   # client reference.png + logo.png (DO NOT move/delete)
```

## Rules
1. **Theme tokens only.** No hardcoded colours, font sizes, spacing, radii, or
   shadows in components/screens. Use `useTheme()` and the tokens in `src/theme`.
2. **Translation keys only.** Every user-visible string comes from an i18n key
   (`src/i18n/en.json`) via `useTranslation()`. No literal UI strings.
3. **No secrets in the app.** Only `EXPO_PUBLIC_*` **publishable/anon** keys
   belong here (they ship in the bundle and are public). NEVER add a secret key:
   no `sb_secret_…`, no Stripe `sk_…`, no webhook secrets. Secrets live only in
   the backend.
4. **Accessible components.** Every interactive element has an
   `accessibilityRole` and label, a **minimum 44pt touch target**, and text that
   scales with the system font size without breaking layout. Respect reduced
   motion.
5. **`../esim-backend` is read-only.** Never edit it from this repo. Treat its
   route files as the API contract (see `src/lib/api-types.ts`).
6. **Every screen handles loading, empty, and error states.** Use `Skeleton`,
   `EmptyState`, and `ErrorState`. No screen should show a blank or a raw spinner
   with no recovery path.
7. **Prices are always EUR and come from the backend.** The app **never
   calculates prices, discounts, or totals** — it displays the server's
   `*_display` / `*_cents` values verbatim.
8. Prefer `npx expo install` for anything SDK-related so versions match.
9. Keep `npx tsc --noEmit` and `npx expo lint` green before committing.

## Design principles (from design/reference.png)
A calm, premium travel brand. Specifics:
- **Warm ivory backgrounds** (`#F4F1EC`) — **never pure white** full screens.
- **Deep navy-charcoal primary** (`#1C2430`): the one bold element per screen
  (primary pill button, active tab, headings).
- **White rounded cards** with **soft, low-contrast shadows** (subtle elevation).
- **Generous, calm spacing**; nothing cramped.
- **Rounded geometry**: pill buttons/chips, 14–20px card radii.
- **Warm travel photography** in banners and explore cards.
- Inter throughout; a wide-tracked uppercase **wordmark** ("ESIM GLOBAL", bold
  first word + light second word) matching the logo.
- Soft status accents: green for "Active", soft red for discounts, lavender for
  install-guide steps.

## Logo / brand assets
`assets/brand/` holds the **official client logo** files, derived from the
high-res source `design/logo-hires.png` (2048×2048; a pure-black logo whose shape
lives in its alpha channel, so the background was already transparent — only
split + tightly cropped; shapes unchanged; colour kept black). Variants:
`esim-logo-full.png`, `esim-logo-symbol.png`, `esim-logo-wordmark.png`. The symbol
also drives the splash, app icon, Android adaptive icon and notification icon on
the ivory background. Store copies: `store/assets/icon-1024.png` / `icon-512.png`.

> Changing the icon/splash/notification/adaptive-icon images requires a **new
> native build** to take effect. A vector **SVG** master would still be ideal
> later (crisper, smaller pipeline). Keep the same file names when swapping so
> `src/components/ui/Logo.tsx` and `app.json` need no code changes (if aspect
> ratios change, update the `ASPECT` map in `Logo.tsx`). Do **not** recolour the
> logo.

## Launch intro (animated opening)
A two-step opening so the wordmark can show without being clipped by Android 12+'s
circular splash mask (which only shows a centred icon):

1. **Native splash** (`app.json`: both the legacy `splash` block and the
   `expo-splash-screen` plugin) — the **symbol only**, centred on the chosen
   background, sized (`imageWidth: 160`) to sit comfortably inside the Android 12+
   safe circle. iOS uses the same image. The symbol images are opaque squares
   whose background equals the splash `backgroundColor`, so they blend seamlessly.
2. **Animated intro overlay** (`src/components/LaunchIntro.tsx`, built-in
   `Animated` — react-native-reanimated is not installed) — mounted last at the
   app root. It starts **visually identical** to the native splash (same
   background, the same splash image at the same size/position), waits until the
   app is ready, then **crossfades the symbol-only splash look into the FULL brand
   logo** (symbol + "ESIM GLOBAL" wordmark as ONE image, `esim-logo-full{,-white}
   .png`), which settles with a slight scale before the overlay fades out to
   reveal the app. It also tints the status/navigation bars to match the
   background. **Reduced motion:** skips the movement, quick crossfade + fade only.
   **Cold start only:** a module-level flag plays it once per JS runtime, never on
   resume from background. The pure logic (style resolution, reduced-motion,
   cold-start/enabled decisions, the hard-timeout constant and the animation
   `introTimings`) is in `src/features/launch/style.ts` and unit-tested.

   **"Ready" = auth resolved AND the full-logo image decoded.** The reveal starts
   only once BOTH hold, so the wordmark is actually on screen — critical in a
   **dev-client** build, where image assets are fetched from Metro on demand and
   the full logo may not be decoded by the time a reveal would otherwise run
   (you'd see the symbol fade to nothing, then the app). The full logo loads
   (opacity 0) from mount and the crossfade waits for its `onLoad`. Two bounded
   fallbacks keep startup snappy and never trap the splash: auth → `AUTH_FALLBACK_MS`
   (1.2 s), image → `IMAGE_FALLBACK_MS` (0.6 s), both well under the hard timeout.
   In a production/standalone build the asset is bundled locally and loads
   instantly, so the reveal is immediate. In `__DEV__` the overlay `console.warn`s
   each stage (`intro: mounted / ready / animation start / animation end /
   unmounted (reason)` plus `enabled=… reducedMotion=… coldStart=…`) so a
   misbehaving launch is diagnosable from the Metro terminal.

   **Why the full logo, not a standalone wordmark image.** The standalone
   wordmark is an extreme-aspect-ratio bitmap (1802×194, ~9.3:1). On iOS,
   downscaling such a very wide image to a tiny size while animating its opacity
   with the native driver drops interior content — the wordmark rendered with
   only its first/last glyphs (the root cause of the TestFlight build-5 bug). The
   full logo is a moderate ~1.5:1 image (same shape family as the square symbol,
   which renders correctly), so it is reliable.

   **The intro can never trap the user on the opening screen.** (a) a HARD
   timeout `INTRO_HARD_TIMEOUT_MS` (3 s) started at mount always unmounts the
   overlay whatever happens to auth / images / animation callbacks; (b) any intro
   image `onError` skips the intro immediately; (c) animation-start errors are
   caught and the overlay is dismissed; (d) `pointerEvents` flips to `none` the
   moment the overlay starts fading; (e) `LAUNCH_INTRO_ENABLED` (config /
   `EXPO_PUBLIC_LAUNCH_INTRO_ENABLED`, default `true`) turns the whole overlay off
   in one line.

**Two styles, switched with ONE config value** — `LAUNCH_STYLE` in
`src/config.ts` (`'ivory' | 'navy'`, default `'ivory'`; also overridable with
`EXPO_PUBLIC_LAUNCH_STYLE=navy`):
- `ivory`: background `#F4F1EC`, **black** logo (the current assets).
- `navy`: background `#1C2430`, **white** logo (generated white variants).

To switch styles you MUST change **both** the JS value **and** the native splash,
because the native splash is baked into the build:
1. Set `LAUNCH_STYLE` in `src/config.ts` (the JS overlay reads this).
2. In `app.json`, set the splash `backgroundColor` in **both** places (the
   top-level `splash` block and the `expo-splash-screen` plugin) and swap the
   splash `image`:
   - ivory → `backgroundColor: "#F4F1EC"`, `image: "./assets/splash-icon.png"`
   - navy  → `backgroundColor: "#1C2430"`, `image: "./assets/splash-icon-navy.png"`
3. **Rebuild** — native splash changes only take effect in a new native build
   (EAS); a JS reload is not enough.

White logo assets were generated from the existing transparent black assets by
recolouring only the ink to white (alpha edges preserved, shapes unchanged):
`assets/brand/esim-logo-{symbol,wordmark,full}-white.png` and the native splash
`assets/splash-icon-navy.png`. See `assets/brand/README.md`.

## Hero images — TODO (need real licensed photos)
The Home hero, destination hero and Explore cards currently render tasteful warm
**brand-gradient placeholders** (no stock photos are shipped — see the copyright
rule in the shopping task). `src/components/HeroImage.tsx` reads a slot registry
at `src/features/catalog/images.ts`; every slot is `null` today. To drop in a
licensed photo with **no other code change**: add the file to `assets/images/`
and set the slot to its `require(...)`. Slots that need real photography:

| Slot key                    | Where it appears                     | Suggested asset         |
| --------------------------- | ------------------------------------ | ----------------------- |
| `home`                      | Home hero card                       | `hero-home.jpg`         |
| `destinationDefault`        | Destination detail hero (all)        | `hero-destination.jpg`  |
| `continent:Europe`          | Explore — Europe card                | `hero-europe.jpg`       |
| `continent:Asia`            | Explore — Asia card                  | `hero-asia.jpg`         |
| `continent:Americas`        | Explore — Americas card              | `hero-americas.jpg`     |
| `continent:Africa`          | Explore — Africa card                | `hero-africa.jpg`       |
| `continent:Middle East`     | Explore — Middle East card           | `hero-middle-east.jpg`  |
| `continent:Oceania`         | Explore — Oceania card               | `hero-oceania.jpg`      |

> Use warm, calm travel photography consistent with the brand. A dark scrim is
> applied automatically so white overlay text stays legible.

## Configuration
- Public config is read from `EXPO_PUBLIC_*` env vars in `.env` (see
  `.env.example`). `src/config.ts` validates them and the app shows a clear
  startup error screen if any required var is missing.
- Required vars: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`,
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
- `.env` currently has staging API + Supabase URL; the two publishable keys are
  left blank for the owner to fill in.

## Translations
The app is localised with i18next. Bundles live in `src/i18n/` (`en.json`,
`ru.json`, `de.json`, `es.json`) and are registered in **one** place,
`src/i18n/resources.ts`. The language catalogue (code + native name) is
`AVAILABLE_LANGUAGES` in `src/features/settings/language.ts`.

**Translation status** — English is the source of truth and fallback. The other
three are **machine-generated drafts that need native review**:

| Code | Language | Native name | Status |
| ---- | -------- | ----------- | ------ |
| `en` | English  | English     | source |
| `ru` | Russian  | Русский     | draft — needs native review |
| `de` | German   | Deutsch     | draft — needs native review |
| `es` | Spanish  | Español     | draft — needs native review |

See `translations/README.md` for the full note. `src/i18n/__tests__/translations.test.ts`
fails CI if any language is missing/adds a key, has mismatched `{{placeholders}}`,
or lacks a plural form it needs (Russian: one/few/many/other; German/Spanish:
one/other). Keep it green.

**Language selection.** The Language screen (`app/account/language.tsx`) is
**public** — guests can change language from the Profile signed-out card and from
About. Options: "Use device language" (default) then each language in its own
name, with a checkmark on the current one. The choice persists (SecureStore),
applies instantly (no restart) and is re-applied on startup. Device detection maps
regional variants (`es-MX → es`, `de-AT → de`, `ru-UA → ru`) to the base language
and falls back to English for anything unsupported (`resolveLanguage`).

**Localised data, not just UI strings.**
- Country names come from `i18n-iso-countries` (en/ru/de/es registered;
  `src/features/catalog/countryNames.ts`) — NOT `Intl.DisplayNames`, which is
  unreliable on Hermes/Android. The backend's English name is the fallback. The
  catalog transforms stay pure: screens inject a locale-bound resolver via
  `useCatalogL10n()`.
- Search matches in the selected language **and** English (plus a curated alias
  list), case- and accent-insensitive — "Germany", "Deutschland", "Alemania" and
  "Германия" all find Germany.
- Prices: one shared formatter, `formatPrice(cents, locale, fallback)` in
  `src/lib/price.ts`, formats the backend's `price_eur_cents` with
  `Intl.NumberFormat` as EUR ("€4.99" / "4,99 €"). **Formatting only, never
  calculation** (CLAUDE.md rule 7). `Intl.NumberFormat`/`DateTimeFormat` ARE
  available on Hermes in SDK 57 (full-ICU); every call is still guarded and falls
  back to the backend's `*_display` string if Intl ever fails.
- Dates (`src/lib/date.ts`) and data amounts (`formatDataSize`, catalog
  `formatData`) take the current locale — localised month names and decimal
  separator ("0,49 GB" in German); data sizes don't use thousands grouping.

**Fonts.** The bundled Inter (`@expo-google-fonts/inter`) covers Latin-Extended
and **Cyrillic** (verified: U+0410/0434/0413 present), so Russian needs no font
change.

**RTL (Arabic, Hebrew) is out of scope.** Adding it later would need: `I18nManager`
(`allowRTL`/`forceRTL`) driven by the selected language, a **full app restart** to
flip layout direction (RN only mirrors on reload), an audit of every
directional style (replace `left`/`right` with `start`/`end`, mirror icons/chevrons
and back-swipe), and RTL-aware test coverage. None of that exists today.

**Follow-ups (not translated now):** backend + Supabase auth emails (owned by
`../esim-backend`) stay English; website legal pages (Terms/Privacy/Refund) would
need translated versions there; region group names that aren't continents (e.g.
"Regional Asia") stay English until a backend region taxonomy exists.

## Auth routing (guard)
Auth state lives in `AuthProvider` (`useAuth()`): `user`/`displayName` are derived
live from the Supabase session (display only), so signing out drops them
everywhere with no reload. `signOut()` flips to signed-out and clears the React
Query cache **immediately** (it does not wait on Supabase's network revoke), and
the cache is also cleared on every `SIGNED_OUT` event (covers forced sign-outs
and account deletion).

Access is enforced by ONE central, layout-level guard — never per-screen checks.
The decision is the pure `guardDecision()` in `src/features/auth/guard.ts`
(`allow` / `redirect` / `wait`), applied in two places:
- **`app/(protected)/_layout.tsx`** — every route in the `(protected)` group
  requires sign-in. Signed-out → redirect to `/(auth)/sign-in` with a validated
  internal `redirect` back to the attempted screen; `loading` → a neutral spinner
  (no flash of protected content, no premature redirect).
- **`AuthGate` in `app/_layout.tsx`** — enforces `REQUIRE_SIGN_IN_TO_BROWSE` for
  public routes, and resets the stack to Home (`dismissAll`) on sign-out.

**Protected** (in `app/(protected)/`): `checkout`, `order-success`, eSIM detail
(`esim/[iccid]`), top-up, and the account screens `account/{edit,password,
notifications,delete-account}`. To protect a new screen, put it in the
`(protected)` group — the URL is unchanged (route groups are invisible).

**Public** (guests, no sign-in): Home, destinations list + detail, Explore,
Support, Install guide, **About** (`account/about`), **Language**
(`account/language` — guests can change language too; reachable from the Profile
signed-out card and from About), the `(auth)` screens, and the tabs (My eSIMs /
Profile show their own signed-out prompts). Tabs never render cached user content
because the cache is cleared on sign-out.

**`REQUIRE_SIGN_IN_TO_BROWSE`** (`src/config.ts`, default `false`; override with
`EXPO_PUBLIC_REQUIRE_SIGN_IN=true`): when `true`, `guardDecision` returns
`redirect` for every non-auth route while signed out, so the Sign-in screen (with
Create account) is shown before anything else and nothing is reachable until the
user signs in. When `false`, the guest browsing above applies.

## Social sign-in (Google / Apple)
Lives in `src/features/auth/social/` and mirrors the notifications feature:
pure, unit-tested decisions + thin native wrappers + a composed UI section. It
sits **above** the email form on `(auth)/sign-in` and `(auth)/sign-up` via
`<SocialAuthSection>` (provider buttons + an "or" divider).

**Flow.** Native ID-token flow with Supabase. The per-provider nonce rule is the
pure `idToken.ts` (`appleIdTokenExchange` / `googleIdTokenExchange`, unit-tested) —
getting it wrong is the "nonce" bug below.
- **Google** — `@react-native-google-signin/google-signin` → `idToken` →
  `AuthProvider.signInWithIdToken('google', idToken)` (a native-free primitive
  that calls `supabase.auth.signInWithIdToken` then the same `GET /api/me`
  post-auth as email). The installed library (**v16.1.5**) exposes **no nonce API**
  on any platform and its native flow puts **no nonce** in the id token, so we send
  **no nonce** to Supabase and the Supabase Google provider **MUST have "Skip nonce
  check" ON** — on **iOS and Android**. ⚠️ If that setting is OFF (or a nonce is
  sent), the grant fails with *"Passed nonce and nonce in id_token should either
  both exist or not"* (surfaced in-app as code `nonce_mismatch`). This is a
  dashboard setting, not code — keep it ON.
- **Apple** — `expo-apple-authentication` (iOS only) → `identityToken` +
  nonce. Nonce handling (verified against expo-crypto 57 + the Supabase Expo/Apple
  docs): a random **raw** nonce is generated, its **SHA-256 hash** is computed with
  `Crypto.digestStringAsync` whose **default encoding is HEX**, that **hex hash** is
  sent to Apple (`signInAsync({ nonce: hashed })`) so Apple embeds it in the
  identity token, and the **raw** nonce is sent to Supabase
  (`signInWithIdToken({ nonce: raw })`), which re-hashes it and matches. Both the
  token's nonce and the passed nonce therefore **exist and match**. The
  `apple.ts` → Supabase wiring is locked by `__tests__/appleNonce.test.ts`. Apple's
  name is only returned on the **first** sign-in → saved to
  `user_metadata.full_name` (display only) when present; never overwritten with
  blanks after. (Supabase's Apple provider "Skip nonce check" may be ON or OFF —
  the values match either way.)

**Config (all OPTIONAL `EXPO_PUBLIC_*`, never required, never crash):**
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (required for Google — hides the button if
blank), `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (iOS, later),
`EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED` (default `false`). Read in
`src/features/auth/social/config.ts`; placeholders are in `.env.example` and all
three `eas.json` profiles. The `@react-native-google-signin/google-signin` config
plugin is in `app.json` in its Firebase form (bare string) because
`google-services.json` already exists (project `esim-global-41bbf`, FCM). **iOS
TODO:** add `GoogleService-Info.plist` + `ios.googleServicesFile` (or an
`iosUrlScheme`) and the iOS client id before an iOS build.

**Provider visibility** (pure `socialProvidersVisible`, fully unit-tested):
Apple shows **iOS + enabled** only. Google shows on **Android** whenever
configured; on **iOS only when Apple is also enabled** — App Store rule: an iOS
app offering a third-party sign-in must also offer Sign in with Apple. Nothing on
web.

**Errors:** cancellation is silent; Play-services / in-progress / network /
Supabase errors map to friendly i18n keys (`classifySocialError` +
`auth.errors.googlePlayServices`). Under the friendly message the UI also shows a
short, **non-sensitive diagnostic code** (`socialErrorCode`, rendered via
`auth.social.errorCode` = "Code: {{code}}") so a TestFlight/production failure is
reportable from a screenshot without logs — e.g. `nonce_mismatch`, `audience`,
`provider_disabled`, `bad_id_token`, `network`, `rate_limited`, `play_services`,
`auth_failed`. The code is derived only from the error's `code`/`status`/`message`
shape — **never** from tokens, nonces, ids or payloads. **Sign-out** also signs the
Google SDK out (before-sign-out hook in `SocialSignOutRegistrar`, mounted at the
app root) so the next sign-in shows the account picker.

**Account linking:** we rely on **Supabase's default** behaviour (it auto-links a
provider identity to an existing account when the email is verified) — no custom
linking. Apple **"Hide my email"** relay addresses are allowed; past web orders
won't auto-link for them because the email doesn't match (expected).

**TODO — Apple token revocation (App Store requirement).** On account deletion,
Apple requires revoking the user's Apple token server-side (needs Team ID,
Services/Client ID, Key ID and the `.p8` key — backend work, not in the app). The
app captures the Apple **`authorizationCode`** at sign-in;
`src/features/auth/social/revocation.ts` is a documented **no-op placeholder** —
it does NOT persist the code on the device. When the backend adds a revocation
endpoint (e.g. `POST /api/me/apple/authorization-code`), wire
`queueAppleAuthorizationCode` to it. The backend already notes this gap.

## How to run
The app needs a **development build** (the Stripe SDK is native — Expo Go can no
longer run it).
```
npm install
# fill in the two publishable keys in .env (Supabase + Stripe, both pk_*)

# One-time: log in and link the EAS project.
npx eas-cli login          # or: npx eas login
npx eas init               # creates the project + writes extra.eas.projectId

# Build the Android dev client (cloud build; installs as an APK on the phone).
npx eas build --profile development --platform android
#   → open the QR / URL it prints on the phone and install the APK.
# (iOS dev client needs a registered device: npx eas device:create, then
#  npx eas build --profile development --platform ios.)

# Day-to-day: start the JS dev server and open the installed dev build.
npx expo start --dev-client   # scan the QR with the dev build (not Expo Go)
```
The dev-only design system preview is at the route `/dev/design` (there's a link
on the Home screen in dev builds). It is not reachable in production builds.

**EAS build profiles** (`eas.json`): `development` (dev client, internal, Android
APK), `preview` (internal APK, release JS), `production`. `development`/`preview`
point `EXPO_PUBLIC_API_URL` at staging; `production` has a placeholder to fill in
at launch. Cloud builds also need the two publishable keys — add them to each
profile's `env` (or as EAS env vars) before building, mirroring `.env`.

## Git & SSH
- Remote: `origin = git@github.com:AnnaAdams22/eSIM-mobile-app.git`. Day-to-day
  work is on `main`; feature work on `feat/*` branches.
- Git identity for this repo MUST be **`nomiich <naumanch456@gmail.com>`**. Check
  with `git config user.name` / `git config user.email` before committing; if
  either differs, set them **repo-locally** (`git config user.name "nomiich"`,
  `git config user.email "naumanch456@gmail.com"`). Never use another identity,
  and never change the global git config.
- For ANY git network command (push/pull/fetch), run it as ONE chained command
  so the right key is loaded:
  ```
  eval "$(ssh-agent -s)" && ssh-add ~/.ssh/id_ed25519_nomiich_2026 && git push ...
  ```
  If `ssh-add` asks for a passphrase or fails, STOP and ask the owner. Never
  change SSH config or remotes, and never switch to HTTPS.

## Status
**Task 1 complete** — project scaffolded (Expo SDK 57 + TS + expo-router),
approved dependencies installed, branding assets generated, full design system
(`src/theme`) and accessible UI kit (`src/components/ui`), navigation skeleton
(tabs + stack placeholders), typed API client + Supabase + React Query + i18n
wired, config with fail-fast validation, and a dev-only design preview.

**Task 2 complete** — the shopping screens (public catalog, no login):
- Data layer: `usePlans()` (React Query, 10-min stale time) + a pure,
  unit-tested catalog module at `src/features/catalog/` (grouping into
  destinations/regions, sorting, lowest-price, display formatting, a static
  ISO2→continent map with an "Other" fallback, and accent-insensitive search
  with aliases). Prices are always the backend's `*_display`/`*_cents` verbatim.
- Screens: Home, Destinations list (optimised `FlatList`), Destination detail
  (selectable plans + sticky Buy now → checkout placeholder), Explore. Each has
  loading / error / empty states, i18n keys only, theme tokens only, and a11y
  labels.
- Tests: `jest-expo` wired (`npm test`); unit tests cover grouping, sorting,
  lowest price, formatting, continent fallback and search.

**Task 3 complete** — native Stripe checkout + order success, and the move to a
development build:
- Dev build: `expo-dev-client` + `@stripe/stripe-react-native` (Stripe config
  plugin in `app.json`, merchant id `merchant.net.esimglobal.app`, Google Pay
  on), `eas.json` with development/preview/production profiles, and `.npmrc`
  (`legacy-peer-deps`) for cloud installs. `StripeProvider` wraps the app root
  (publishable key + `esimglobal://` url scheme).
- Checkout (`app/checkout.tsx`): plan summary, "Receipt sent to {email}", a
  collapsible promo code (POST `/api/me/promo/validate`, friendly error mapping,
  removable), a server-sourced order summary, and a navy "Pay now · €X.XX"
  button driving `initPaymentSheet`/`presentPaymentSheet` (CustomerSession via
  `customerId` + `customerSessionClientSecret`, themed appearance, Apple/Google
  Pay, return URL). One `client_request_id` (UUID) per attempt, reused on retry.
- Order success (`app/order-success.tsx`): polls
  `/api/me/orders/by-payment-intent/:id` every 2s (404 = processing); calm
  processing state, then QR on a white card, iOS one-tap install, manual SM-DP+ /
  activation details (copy + haptic), 60s timeout and failed/refund states.
  Reached via `router.replace` so "back" can't re-enter the paid checkout.
- Pure, unit-tested modules in `src/features/checkout/`: LPA parser, promo error
  mapping, the polling state machine, and the request-id-reuse holder (plus
  `src/lib/money.ts` EUR formatter mirroring the backend).

**Task 4 complete** — My eSIMs tab, eSIM detail with live usage, and in-app
top-up (branch `feat/my-esims`):
- My eSIMs tab (`app/(tabs)/esims.tsx`): Active/Past segmented list, one
  `EsimCard` per eSIM (flag, destination, plan, status badge, signal icon,
  shortened copyable ICCID, active-until/activation line), quick actions (Add
  eSIM / Top up / Support), empty + error + loading states, pull-to-refresh.
  Active vs Past is decided from LIVE usage, fetched per-ICCID (60s stale to
  match the backend cache); an eSIM is Past only when expired/failed/refunded,
  and stays Active (with a date skeleton) until its usage loads.
- eSIM detail (`app/esim/[iccid]/index.tsx`): usage card with an accessible
  `UsageMeter`, "{x} left of {y}", activated/expires dates and a relative "last
  updated" + refresh; the shared install section before activation; order
  history; a sticky Top up.
- Top-up (`app/esim/[iccid]/topup.tsx`): options with the same-plan
  "accumulates" option first, replace-confirmation before paying; reuses
  `app/checkout.tsx` in a **topup mode** (`iccid` + `acceptReplace`) which handles
  the backend's 409 `replace_confirmation_required` (confirm → retry with a NEW
  `client_request_id`); `app/order-success.tsx` reused for a no-QR "Top-up added"
  state that refetches usage and invalidates the eSIM queries.
- Shared/pure: install UI extracted to `src/components/esim/InstallSection.tsx`
  (QR, iOS one-tap, manual SM-DP+/activation copy) so checkout-success and detail
  share it; `resolveGeoDisplay` in `src/features/catalog`; pure, unit-tested
  `src/features/esims/` (Active/Past classification, MB/GB formatting, the
  replace-confirm decision, and the 409→confirm→retry flow). `ApiError` split to
  `src/lib/api-error.ts` so pure code imports it without Supabase.

`tsc --noEmit`, `expo lint` and `npm test` (146 tests) all pass; the app bundles
for iOS (`expo export`). Auth polish and install-guide deep links are still later
tasks.

**Social sign-in complete** (branch `feat/social-sign-in`) — Sign in with Google
(Android now, iOS-ready) and Sign in with Apple (fully coded, disabled by config
until the Apple account is active). See "## Social sign-in (Google / Apple)"
above for the architecture, config flags, provider-visibility rules, nonce
handling, Supabase provider setup ("Skip nonce check" for Google), account
linking and the Apple-revocation TODO. Native code was added
(`@react-native-google-signin/google-signin`, `expo-apple-authentication`,
`expo-crypto`) → a **new dev build is required** before on-device testing. Pure
logic (visibility, nonce, error mapping, post-sign-in flow) is unit-tested;
`tsc`, `expo lint`, `jest` (308 tests) and an Android `expo export` all pass.

**Launch intro + EmptyState fix complete** (branch `main`) — the animated opening
sequence (native symbol splash → JS overlay that rises the symbol, reveals the
"ESIM GLOBAL" wordmark and fades out, ~860 ms) with two styles switchable via one
config value (`LAUNCH_STYLE` ivory/navy). See "## Launch intro (animated
opening)" above for the full step-by-step, the generated white logo assets and
exactly how to switch styles (JS value + app.json splash + rebuild). Reduced
motion → quick fade; cold-start only; status/nav bars tinted to the background.
Pure logic unit-tested (`src/features/launch/style.ts`). Also fixed the
left-aligned action button in the shared `EmptyState`/`ErrorState` (now centred,
natural width) — covers My eSIMs empty/signed-out/error, Explore and Destinations.
New assets were added → a **new native build is required** for the splash change
to take effect. `tsc`, `expo lint`, `jest` (405 tests) and iOS + Android
`expo export` all pass.
