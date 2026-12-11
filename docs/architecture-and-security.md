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
them. The React workspaces now provide role-aware forms/actions for factory and
centre records, farmers, logistics, collections, processing, commercial
records, accounts and user scopes. These forms obtain writable fields from
DRF metadata; they do not grant permissions. The API independently enforces
authentication, role and object scope.

Derived summaries, map/dashboard results and audit history are read-only.
Hard deletion is disabled by default for scoped API resources. Where a
viewset defines deactivation, cancellation, voiding or resolution, DELETE
requires a non-empty reason and writes that reason and the resolved factory or
centre scope to the append-only audit trail. Audit rows themselves remain
read-only through the API. Resource-specific validation and lifecycle support
is not yet uniform. Farmer registrations now move from draft to submitted and
then active, rejected or returned-for-correction; only HQ can edit a
non-draft record directly, while factory managers and centre clerks must use
the registration workflow. Approval creates an audited current-centre
assignment when no active assignment exists. Changes to a farmer's centre
still require a future approved transfer workflow.

Buying-centre creation is HQ-only. Factory managers and centre clerks can
update the operational address and notes only; centre identity, coordinates,
county, factory assignment and verification metadata are protected pending a
change-request workflow. Driver records now carry an optional home-factory
assignment: new manager-created drivers inherit the manager's factory, and
existing drivers are assigned during migration only when their trip history
points to exactly one factory.

Collections can be submitted and verified, and vehicle trips can be
dispatched and completed through explicit actions. Receipt, production,
settled-payment and sales/export history has additional immutability rules.
Maker-checker financial corrections, master-data change requests, farmer
self-service requests and some transaction reversal workflows remain future
work. Do not treat generic create/edit forms as a substitute for those
workflows.

## Frontend status

The public landing page does not call protected APIs. After sign-in, a
role-aware navigation shell links to data within the signed-in user's scope.
Farmer and buying-centre directories/profiles, factory operations, logistics,
collections, processing, finance, user/scope management and audit screens are
integrated with the scoped APIs. Write controls are exposed only for the roles
configured by the corresponding workspace; the API remains authoritative.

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
