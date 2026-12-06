# KSSCIP web application

> **Everything happens somewhere.** The KSSCIP web application gives authorized
> users a place to explore how farmers, buying centres, collections, transport
> and factories connect across the tea supply chain.

This React application is the presentation and interaction layer for the
[KTDA Spatial Supply Chain Intelligence Platform](../../README.md). It provides
the public introduction, Django session sign-in and a role-aware workspace.
Operational records and permission decisions remain with the Django API.

## What is implemented

- A public landing page and protected workspace shell.
- Role-aware navigation for HQ administrators, factory managers, buying-centre
  clerks and farmer accounts.
- Farmer directory and profile workflows, with paginated delivery history and
  role-authorized payment history.
- Farmer-to-centre-to-factory relationship context.
- An HQ farmer workspace with shared search and filters, summary indicators, a
  floating farmer table, and mapped factory and buying-centre locations.
- Public Esri Topographic, Streets and Imagery basemaps with map zoom controls;
  no Esri OAuth credentials are required.

Most other workspace sections currently link to their scoped API resources.
They are not yet full operational dashboards. The app does not claim live
vehicle tracking, external-system integration or farmer coordinates.

## Authentication and access

The app uses Django sessions and CSRF protection. On protected routes it checks
`/api/v1/accounts/me/`; login obtains a CSRF token and submits credentials to
`/api/v1/accounts/login/`. Sign-out uses `/api/v1/accounts/logout/`.

The client does not use JWT or store passwords and access tokens in browser
storage. The public landing page remains separate from the authenticated
workspace. Navigation visibility is a usability feature, not a security
boundary: Django enforces each account's role and data scope on every request.
See the [access-control guide](../../docs/architecture-and-security.md).

## Spatial behavior

The HQ farmer map consumes the factory and buying-centre points returned by the
scoped farmer summary API. Selecting a facility exposes its supplied network
aggregates. Farmer records do not currently have point geometry; the map does
not infer farmer locations, route geometry or GPS positions.

The landing page and supply-chain sections use project image assets in
`src/assets/images/optimized/`. The public basemaps are Esri tile services and
display their provider attribution.

## Run locally

Start the Django backend first; the [root README](../../README.md) describes the
full setup. Then, in PowerShell:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

By default, Vite proxies `/api/v1` to `http://127.0.0.1:8000`. Set
`VITE_API_PROXY_TARGET` if Django runs elsewhere. Leave `VITE_API_BASE_URL`
blank when using the proxy. For production, prefer a same-origin reverse proxy;
if using a separate API origin, configure credentialed requests and Django's
CSRF/CORS policy for that exact origin.

Keep the frontend and backend on a consistent hostname during local testing so
session cookies are sent to the same host. Django's debug settings trust the
default Vite development origins on ports 5173 and 5174.

## Validate

```powershell
npm run lint
npm run build
```

React application components and logic use `.jsx` modules. Node-loaded Vite and
ESLint configuration files use `.mjs`.
