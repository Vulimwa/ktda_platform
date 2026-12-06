# KTDA Spatial Supply Chain Intelligence

The React frontend provides the public introduction, Django session sign-in, and a
role-aware workspace shell. Operational records remain served by the Django API.
The public landing page does not make authentication requests. Session checks
begin only on the sign-in or protected workspace routes.

React application logic and components use `.jsx` modules. Authentication and
role-access modules live in `src/auth/`. Vite and ESLint use `.mjs` for their
Node-loaded configuration files.

## Run locally

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

By default, Vite proxies `/api/v1` to `http://127.0.0.1:8000`. Set
`VITE_API_PROXY_TARGET` if Django runs elsewhere. Keep `VITE_API_BASE_URL` blank
when using the proxy. For production, prefer a same-origin reverse proxy; set an
API base URL only when the deployment also enables credentialed CORS.

The backend must be running. In debug mode it trusts the default Vite development
origins on ports 5173 and 5174; for any other frontend origin, add that exact origin
to `DJANGO_CSRF_TRUSTED_ORIGINS`. Keep the frontend and API on a consistent hostname
during local testing so session cookies are sent to the same host.

## Sign-in

The sign-in and protected workspace routes check the session using
`/api/v1/accounts/me/`. Sign-in requests a CSRF token and posts credentials to
`/api/v1/accounts/login/`; the Django session cookie is the source of truth. The
React client does not use JWT or bearer tokens. Passwords and user records are not
stored in browser storage. Sign out uses `/api/v1/accounts/logout/`. The public
landing page does not check the session.

Seeded demo accounts have no usable passwords by default. Configure a password
using `python manage.py changepassword <username>` in the backend.

## Role-aware navigation

| Backend role | Frontend sections |
| --- | --- |
| `HQ_ADMIN` | Overview, factories, buying centres, farmers, collections, logistics, processing, finance, spatial intelligence, user management, audit logs |
| `FACTORY_MANAGER` | Factory overview, factories, buying centres, farmers, collections, logistics, processing, spatial intelligence |
| `CENTRE_CLERK` | Centre overview, buying centres, farmers, collections |
| `FARMER` | My deliveries, my profile, my payments |

Sections link to the corresponding existing API endpoints. Django remains the
authority for data scope and permissions: its `UserScope` controls network,
factory, buying-centre, and farmer data access. Frontend navigation only controls
visibility and is not a security boundary.

## Farmer intelligence

The farmer directory is available at `/workspace/farmers` to HQ administrators,
factory managers, and centre clerks. It uses server-side search, status and centre
filters, ordering, and pagination. HQ administrators get a map-first directory
with a floating attribute table. Search, status, factory, and centre filters are
shared by the map, KPIs, and table. Summary indicators and facility aggregates
come from the scoped `/api/v1/farmers/farmers/summary/` endpoint.

Selecting a record opens `/workspace/farmers/{farmer_id}`. Farmer accounts are
restricted to their own profile at `/workspace/profile`. Delivery history is
paginated; payment history is requested and shown only for HQ administrators and
the farmer account itself. The API omits contact placeholders for other roles.

The farmer model has no coordinates. Its spatial view uses only the assigned
buying-centre and factory GeoJSON points returned by Django, plotted with the
ArcGIS Maps SDK. The map uses Esri's public World Topographic tile service without
OAuth credentials. No farmer point, route, or other geometry is fabricated.

The landing page and supply-chain cards use the provided photos as optimized
WebP assets in `src/assets/images/optimized/`.

## Validate

```powershell
npm run lint
npm run build
```
