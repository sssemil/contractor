---
name: saas-ui-flows
description: Battle-tested SaaS UI/UX flows for login/signup, onboarding, user pill, org switcher, and account/workspace settings modals. Use when building auth screens, app shells, user menus, or settings UI.
---

# SaaS UI Flows (Auth, Shell, User Pill, Settings & Multi-Tenant Orgs)

Reusable UX patterns distilled from production apps so every project starts with clean, cohesive flows instead of ad-hoc forms.

## 1. Auth Canvas & Flows (`/login`, `/login/check-email`, `/login/complete`, `/password/*`)

- **Centered AuthPanel**: Full-viewport centered canvas (`grid place-items-center overflow-y-auto px-4 py-8`) with a single `max-w-[400px]` rounded card (`rounded-xl border px-6 py-8 sm:px-8 sm:py-9`).
- **Header**: Centered brand lockup above a display `h1` (`tabIndex={-1}` for focus management) and muted 1-line subtitle.
- **Form stack**: `flex-col gap-4`, clear `AuthDivider` (`or continue with`) between primary method and OAuth/alternate methods, and compact centered `AuthLegal` footer linking Terms & Privacy in a new tab.
- **Session & redirect handling**:
  - Auto-redirect already-signed-in users away from `/login` to validated relative `?return_to=` or app home.
  - Preserve `?return_to=` across `/login` → `/login/check-email` → `/login/complete` (onboarding).
  - Password fields always include an accessible show/hide toggle (`Eye`/`EyeOff`).
  - Rate-limit errors display exact remaining seconds (`Please wait Ns before trying again.`).
  - Distinct `signin` vs `signup` intent; never silently create accounts from signin.

## 2. App Shell & User/Org Pill Placement

- **Default placement**:
  - **Sidebar nav**: Anchor the user/workspace pill at the **bottom-left footer of the sidebar** (avatar + primary label + subtle secondary role/email + pending-invite badge).
  - **Top nav**: Anchor the user/workspace pill at the **top-right of the header**.
- **Popover menu (`OrgMenu`)**:
  - Portal-rendered, viewport-clamped popover with keyboard `Escape` + outside-click dismissal.
  - **Multi-tenant workspace section** (when orgs/workspaces exist): active workspace header, Workspace Settings (owner/admin only), Members & Invites, and a **Switch workspace** submenu (add search filter automatically when >5 workspaces) + `+ Create workspace`.
  - **Account section**: Account Settings, Invitations (with unread/pending count badge), Appearance/Theme toggle.
  - **Footer**: Sign out (clears session, redirects to `/login`).

## 3. Dual-Pane Settings Modal (Overlay + Deep-Linkable)

- Open Account and Workspace Settings in a **dual-pane dialog** (left vertical nav with icon, label, active indicator, and optional badge; right scrollable content pane with section heading, `X` close button, and `Escape` dismissal) while also supporting direct URL navigation (`/account/*`, `/orgs/:slug/settings/*`).
- **Account tabs**: Profile (avatar, name, email), Appearance (light/dark/system), Security (password, active sessions with device/OS label + IP + last-active + `"Sign out other sessions"`), Connections (OAuth), Invites, Danger zone (delete account).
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
