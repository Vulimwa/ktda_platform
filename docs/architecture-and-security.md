# Architecture, APIs and access control

## Request path

```text
React + Calcite + ArcGIS Maps SDK
                |
       same-origin /api/v1
                |
       Django REST Framework
         |              |
 GeoDjango models   scope and role checks
         |
   PostgreSQL + PostGIS
```

The frontend presents workflows and map context. Django owns validation,
business rules, filtering, authentication and authorization. A hidden menu item
or protected React route is not a security control.

## API groups

All API routes are under `/api/v1/`.

| Prefix | Resources |
| --- | --- |
| `accounts/` | CSRF, session login/logout, current user, users, roles and scopes |
| `geography/` | Counties, factories, buying centres |
| `farmers/` | Farmers, assignments and farmer summary |
| `collections/` | Collection records, centre summaries and factory receipts |
| `logistics/` | Drivers, vehicles, routes, route stops and trips |
| `processing/` | Batches, production, tea lots and allocations |
| `finance/` | Farmer payments, tea sales and export shipments |
| `intelligence/` | Network map, dashboards, factory dashboard, alerts and audit logs |

List APIs use Django REST Framework page-number pagination (100 records per
page by default). Resource-specific filters and write operations are enforced
by their backend viewsets and permissions.

Useful read endpoints include:

- `GET /api/v1/accounts/csrf/`, `/accounts/me/`
- `GET /api/v1/farmers/farmers/summary/?period=30`
- `GET /api/v1/intelligence/map/`
- `GET /api/v1/intelligence/dashboard/`
- `GET /api/v1/intelligence/dashboard/factories/{factory_id}/`

The farmer summary accepts `7`, `30`, `90` or `all` for its activity period.
Search, status, factory and buying-centre filters scope its summary and map
aggregates alongside the farmer directory.

## Authentication

The React application uses Django session authentication:

1. Request a CSRF token from `/api/v1/accounts/csrf/`.
2. Submit credentials to `/api/v1/accounts/login/` with the CSRF token.
3. Send the session cookie on subsequent requests.
4. Check the signed-in user and assigned scope at `/api/v1/accounts/me/`.
5. Log out through `/api/v1/accounts/logout/` with CSRF protection.

The frontend does not use JWT or store passwords/tokens in browser local storage.
The backend also supports HTTP Basic authentication for API clients, but
credentials must only be sent over an encrypted connection. A fresh browser
request to a protected endpoint has no session and should receive `401`.

## Roles and data scope

Each user has one `UserScope`; the scope must match the role.

| Role | Required scope | Intended data boundary |
| --- | --- | --- |
| `HQ_ADMIN` | `NETWORK` | Network-wide, subject to resource-specific permissions |
| `FACTORY_MANAGER` | `FACTORY` | Assigned factory and authorized descendants |
| `CENTRE_CLERK` | `BUYING_CENTRE` | Assigned centre and permitted related records |
| `FARMER` | `FARMER` | Own farmer record and permitted own records |

Financial, account/scope administration and audit endpoints have narrower role
policies than basic operational reads. For example, scope listing and audit
access are HQ-only; farmer payments are restricted to HQ and the relevant
farmer. Always verify the endpoint's backend permission rather than inferring
access from the role table alone.

Seeded demo account usernames and their assigned scopes are listed in the
[backend README](../backend/ktda_platform/README.md). The SQL seed does not
contain login passwords.

## Writes and record lifecycle

Operational resources expose writes where their viewset and role policy allow
them. Derived summaries, map/dashboard results and audit history are read-only.
Deletion semantics are resource-specific: some records are deactivated,
cancelled, voided or resolved; records that must preserve financial or
processing history cannot be hard-deleted. API writes are recorded in the
append-only audit trail where supported. Check the owning viewset and tests
before relying on a particular mutation or deletion behavior.

## Frontend status

The public landing page does not call protected APIs. After sign-in, a
role-aware navigation shell links to data within the signed-in user's scope.
Farmer directory/profile screens are implemented. Most other sections currently
provide links to their API resources rather than complete domain-specific
dashboards.

The HQ farmer map uses factory and buying-centre points returned by the scoped
farmer summary. Its filters are shared with KPIs and the farmer table; map
selection shows facility aggregates. Basemaps use public Esri tile services and
do not require OAuth credentials. A missing farmer coordinate is not guessed.

## Security checklist

- Keep `.env` files and database credentials out of source control.
- Set a strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, explicit allowed hosts
  and trusted origins in deployment.
- Serve production traffic over HTTPS; production settings enable secure
  session/CSRF cookies and HTTPS redirection.
- Review Django's deployment checklist and configure the reverse proxy and
  cookie domain consistently.
- Never treat demo data or demo passwords as production credentials.
- Review access to personally identifiable, payment, account and audit data.
- Confirm lawful provenance and authorization before importing real data.
