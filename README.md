# Smart Earning connected preview (frontend + API)

## Run on your computer
- Install Node.js 20+
- Copy `.env.example` to `.env`; set two different random secrets (32+ chars)
- `npm install`
- `npm start`
- Open `http://localhost:3000`

The purple-gold frontend is served by the same Express server and calls `/api` directly.
Signup/login use mobile + password. Phone ownership is **not** verified until you configure an OTP/SMS provider. The UI keeps a short-lived JWT in browser localStorage for this prototype; before public production, consider secure HttpOnly cookies and CSRF protection.

## Connected functions
- signup/login -> `/api/auth/signup`, `/api/auth/login`
- profile -> `/api/me`
- daily bonus and mini-game points -> `/api/rewards/claim`
- wallet history -> `/api/wallet/history`
- admin overview -> `/api/admin/overview`

## First admin
Use `POST /api/admin/bootstrap` with `{ "setupKey":"...", "mobile":"...", "password":"..." }` while `ADMIN_SETUP_KEY` is configured. This route is for one-time setup only: disable/remove it after creating the first admin. The admin overview requires an admin token.

This is a local integration package, **not a deployed live service or installable APK**. It has no real-money wallet, deposits, betting, cash-out or cash prizes. Points are demo-only. Before public launch: configure verified OTP, HTTPS hosting, managed database/backups, admin MFA/audit logs, privacy/consumer terms, sponsor/ad provider approvals, abuse controls, and India-specific legal review of the exact reward model.
