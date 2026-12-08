---
name: saas-ui-flows
description: Battle-tested SaaS UI/UX flows for login/signup, onboarding, user pill, org switcher, and account/workspace settings modals. Use when building auth screens, app shells, user menus, or settings UI.
---

# SaaS UI Flows (Auth, Shell, User Pill, Settings & Multi-Tenant Orgs)

Reusable UX patterns distilled from production apps so every project starts with clean, cohesive flows instead of ad-hoc forms.

## 1. Auth Canvas & 3-Step Passwordless Flow (`/login`, `/login/check-email`, `/login/complete`, `/terms`, `/privacy`)

Honor the recipe's `auth_flow_mode`:
- **`unified_auto_create`** (default for passwordless B2C Email OTP + OAuth): single entry screen, no Sign in / Sign up tabs. Both Email 6-digit OTP and Google OAuth create a verified account on first login or sign into the existing account on return (auto-linking Google to a matching verified email when `google_auto_link` is enabled, or surfacing `account_not_linked` when disabled).
- **`separate_signin_signup`** (opt-in for B2B / invite-only): enforce strict `signin` vs `signup` intents; never auto-create accounts on `signin`.

### Exact 3-step passwordless flow (`unified_auto_create`)
- **Step 1 — Sign in / Continue (`max-w-[400px]` centered card):**
  - Full-viewport centered canvas (`grid place-items-center overflow-y-auto px-4 py-8`) with a rounded card (`rounded-xl border px-6 py-8 sm:px-8 sm:py-9`).
  - Centered brand lockup, concise display `h1` (`tabIndex={-1}` for focus management) + muted 1-line subtitle, Email input + full-width `Continue` button, `"or continue with"` divider, `Continue with Google` button (when enabled), and compact legal footer linking `/terms` and `/privacy` (opening in a new tab).
  - No Sign in / Sign up tabs and no password field when passwordless.
- **Step 2 — Check your email (OTP):**
  - Masked recipient email, **6 individual single-digit input slots** (`inputMode="numeric"`, `autoComplete="one-time-code"`, supporting paste-all, auto-advance, and backspace navigation), `Verify` button, **30-second resend countdown**, and `Change email` back action.
- **Step 3 — Finish setting up (first-time account onboarding):**
  - Triggered automatically whenever `session.user.onboardingComplete === false` (after both Email OTP and Google OAuth, persisted across page reloads until completed).
  - Prefills **Display name** from Google `profile` claims or the email local-part (left of `@`) — **never** a hardcoded generic placeholder like `"Learner"` or `"User"` — and optional **Username** (`@handle`, if enabled by the app), plus a required **"I agree to the Terms and Privacy Policy."** checkbox, `Continue` button, and a `Sign out` escape hatch.
  - Backed by `POST /api/auth/complete-onboarding`, which validates input, persists `name`, `onboarding_complete = 1`, `terms_accepted_at`, `terms_version`, and `privacy_version`, and refreshes the session cache immediately.
  - Always scaffold real `/terms` and `/privacy` routes so legal links never 404.
- **Session & redirect handling:**
  - Auto-redirect already-signed-in onboarded users away from `/login` to validated relative `?return_to=` or app home.
  - Preserve `?return_to=` across Step 1 → Step 2 → Step 3.
  - Password fields (when password auth is enabled) include an accessible show/hide toggle (`Eye`/`EyeOff`).
  - Rate-limit errors display exact remaining seconds (`Please wait Ns before trying again.`).
  - Any UI component displaying `user.name` must fall back to the email local-part if empty — never a hardcoded generic label.

## 2. App Shell & Account Popover (`UserMenu` / `OrgMenu`)

- **Default placement:**
  - **Sidebar nav**: Anchor the account/workspace trigger at the **bottom-left footer of the sidebar**: circular avatar (initial or chosen avatar), user's real display name (email local-part fallback), secondary line (email or active workspace), and chevron opening a popover menu.
  - **Top nav**: Anchor the same trigger at the **top-right of the header**.
- **Account popover menu:**
  - Portal-rendered, viewport-clamped popover with keyboard `Escape` + outside-click dismissal.
  - **Header**: user's real display name + email.
  - **Multi-tenant workspace section** (when orgs/workspaces exist): active workspace header, Workspace Settings (owner/admin only), Members & Invites, **Switch workspace** submenu (add search filter when >5 workspaces), and `+ Create workspace`.
  - **Account items**: **Settings** (opens Account Settings modal), compact inline `System` / `Light` / `Dark` theme toggle (when theme switching is enabled), and optional workspace/help/invitations items.
  - **Footer**: **Sign out** (destructive styling; clears session and redirects to `/login`).

## 3. Dual-Pane Account & Workspace Settings Modal (Overlay + Deep-Linkable)

- Open Account (and optional Workspace) Settings in a **two-column dialog** (left vertical nav rail with icon, label, active indicator, and optional badge; right scrollable detail pane with section heading, `X` close button, and `Escape` dismissal) while also supporting direct URL navigation (`/account/*`, `/orgs/:slug/settings/*`).
- **Account tab (standard boilerplate for every app with auth):**
  - **Profile photo / avatar**: built-in deterministic geometric avatar picker modal (with `Shuffle` / `Cancel` / `Save`) and optional photo upload.
  - **Name** (editable) and **Email** (displayed; **Username** `@handle` edit sub-modal when usernames are enabled).
  - **Linked accounts**: displays connected OAuth providers (e.g., Google `Connected`) and connection state.
  - **Sign-in & security sub-view**: lists enabled sign-in methods (Email code, OAuth, optional password) and **Active sessions** showing device/user-agent, IP/timestamp, and per-session **Revoke** action backed by `GET /api/auth/sessions` and `DELETE /api/auth/sessions/:id` (plus `"Sign out other sessions"`).
  - **Preferences tab (`/account/preferences`)**:
    - **Theme switcher (`System` / `Light` / `Dark`)**: 3-card visual preview picker (`System` with split light/dark thumbnail, `Light` thumbnail, `Dark` thumbnail). Persist to `localStorage`, run a first-paint init script before hydration to set `document.documentElement.classList.toggle("dark", ...)` and `document.documentElement.style.colorScheme` with zero flash, and mount a reactive listener syncing `prefers-color-scheme` and cross-tab `storage` events. Also surface a compact quick-access switcher in the account popover (or header/auth corner when signed out) where it fits naturally.
  - Optional Invites and Danger zone (delete account) sections.
- **Workspace tabs** (multi-tenant): General (name, slug, avatar), Members & Invites (role select `owner`/`admin`/`member`, pending invites, revoke/resend, shareable `/invite/:id` link, Leave workspace), API Keys / Integrations (show secret once on create, list prefix/last-used, revoke), Danger zone (transfer ownership, delete workspace).
- **Owner & leaving guards in UI**:
  - If the current user is the sole `owner`, disable `"Leave workspace"` with an inline explanation (`"Transfer ownership or delete this workspace before leaving."`) and direct links to both actions.
  - On account deletion, if the API returns `409 owns_shared_orgs`, render the exact list of blocking workspaces with direct links to transfer ownership or delete each one.
  - On `/invite/:id`, if signed in as a different email, show a clear mismatch card with `"Sign out and sign in as <invitedEmail>"`.

## 4. Tiered Confirmation UX for High-Impact & Destructive Actions

Never use a weak one-click action or generic browser `window.confirm()` for destructive flows. Use an accessible modal `<dialog>` (focus trap, focus restored to trigger on close, `Escape` cancels, explicit verb on the confirm button like `"Revoke key"` — never `"OK"`/`"Yes"`):

- **Tier 1 — Reversible / Low-impact** (sign out another session, revoke pending invite, archive):
  - Standard `ConfirmDialog` naming the exact target (e.g. `"Chrome on macOS"`).
- **Tier 2 — Irreversible Resource Action** (revoke active API key, remove member, leave workspace):
  - `ConfirmDialog` showing **concrete impact** (key prefix + last-used, or member email + role) + a **3-second cooldown timer** on the destructive button (`"Revoke key (3s)"` → `"Revoke key"`) to block accidental Enter/muscle-memory clicks.
- **Tier 3 — Catastrophic / Irreversible** (delete workspace, transfer ownership, delete account):
  - **Impact preview**: fetch and display exact counts of members, active keys, and resources that will be permanently removed or transferred.
  - **Typed confirmation input**: keep confirm button disabled until the user types the exact workspace slug / email / `"DELETE"`, plus a 3–5s safety countdown on permanent deletion.
  - **Step-up re-auth**: prompt for password or fresh email code if the session is older than 15 minutes.
  - **Error & pending states**: keep the dialog open with an inline `role="alert"` error message on failure; disable buttons and show `"Working…"` while in flight.

## 5. Universal UI Polish

- Every data view handles **loading** (skeleton), **empty** (clear next action), **error** (actionable retry), and **success** states.
- Modular `ui/src/{pages,components,lib}` structure — never cram all screens into `main.tsx`.
- Visible keyboard focus rings, labeled controls, responsive desktop/mobile drawers, and accessible contrast in both light and dark themes.
