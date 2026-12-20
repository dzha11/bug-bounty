# CyberHunt KZ — frontend

Next.js + React + Tailwind CSS. Runs on http://localhost:3000 and talks to the backend API
at `NEXT_PUBLIC_API_URL` (default http://localhost:3001).

```bash
npm install
npm run dev        # dev server
npm run build      # production build
npm run lint
npm run api:types  # regenerate src/lib/api/schema.d.ts from the running backend's OpenAPI JSON
```

## Auth pages (T15)

| Page | What it does |
|---|---|
| `/register` | Researcher registration: full name, IIN, phone, e-mail, password (FR-01) |
| `/verify-email?token=…` | Confirms the e-mail address from the link in the e-mail |
| `/accept-invite?token=…` | Invited staff member sets a password |
| `/login` | Two-step sign-in: password, then TOTP or a recovery code. On the first sign-in: QR code setup and 10 recovery codes (FR-02) |
| `/me` | Profile, roles and permissions of the signed-in user |

In local development every e-mail (confirmation link, staff invitation) lands in Mailpit, a
local inbox at http://localhost:8025 that starts with `docker compose up`.

## Session handling

- The access token is kept in memory only (`src/lib/auth/auth-provider.tsx`).
- The refresh token is an HttpOnly cookie set by the API (path `/api/auth`, SameSite=Strict).
  After a reload the app calls `POST /api/auth/refresh` to get a new access token, so the
  401 from that call in the browser console simply means "not signed in".
- The backend rotates the refresh token on every use and revokes the session when an old one is
  reused, so refresh calls are serialised: one shared promise per tab and a Web Lock across tabs.

## Languages

Kazakh, Russian and English (NFR-09). Texts live in `src/lib/i18n/messages/`; `ru.ts` and
`kk.ts` must have the same keys as `en.ts`, which TypeScript checks. The choice is saved in
`localStorage`.
