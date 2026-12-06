# KSSCIP backend

The backend supplies the records, relationships and access controls behind the
KTDA Spatial Supply Chain Intelligence Platform (KSSCIP). Built with Django,
Django REST Framework and GeoDjango, it serves authenticated APIs backed by
PostgreSQL and PostGIS.

> **Development status:** KSSCIP is being built feature by feature. The backend
> provides the domain models and APIs that support the current farmer
> experience and the next stages of the platform; an available endpoint does
> not mean its frontend workflow is complete.

For the project story and setup from the repository root, see the
[root README](../../README.md). The [architecture guide](../../docs/architecture-and-security.md)
describes the request flow, role model and current product boundary.

## What the backend is for

The tea supply-chain records belong to distinct business areas: accounts,
geography, farmers, collections, logistics, processing, finance and
intelligence. Keeping them in one Django project with separate domain apps
allows the API to connect these records without making the map or frontend a
second source of truth.

GeoDjango models store factory and buying-centre points in PostGIS. The current
Farmer model has no point field; farmer coordinates must not be inferred from a
centre or factory.

## Start the API locally

Requirements include Python, PostgreSQL with PostGIS and the GDAL/GEOS
libraries used by GeoDjango. From PowerShell:

```powershell
Copy-Item .env.example .env
```

Set local database values and a development-only `DJANGO_SECRET_KEY` in `.env`.
The file is ignored by Git; never commit secrets.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py check
python manage.py migrate
python manage.py runserver
```

The API is available at `http://127.0.0.1:8000/api/v1/`. If migrations report
model changes, inspect them before applying them to a database with valuable
data.

## Authentication and a browser session

The React client uses Django sessions and CSRF protection:

1. `GET /api/v1/accounts/csrf/` obtains the CSRF cookie and token.
2. `POST /api/v1/accounts/login/` submits the username and password with the
   token in `X-CSRFToken`.
3. Keep the session cookie for subsequent requests.
4. `GET /api/v1/accounts/me/` reports the signed-in user and assigned scope.
5. `POST /api/v1/accounts/logout/` ends the session and requires CSRF.

The backend also accepts HTTP Basic authentication for API clients. Do not send
Basic credentials over an unencrypted connection. Session authentication is
checked first so a fresh browser request receives a normal `401` rather than an
unexpected browser password prompt.

To browse the API in a browser, sign in at
`http://127.0.0.1:8000/api-auth/login/` first. A protected endpoint opened in a
fresh browser session returns `401` because the browser has no authenticated
session. If `/api/v1/accounts/me/` works but a specific endpoint returns `403`,
the user is signed in but their role is not permitted to access that resource.

## API map

All routes begin with `/api/v1/`. List endpoints use page-number pagination,
with 100 records per page by default.

| Route prefix | Resources |
| --- | --- |
| `accounts/` | CSRF, login/logout, current user, users, roles and scopes |
| `geography/` | Counties, factories and buying centres |
| `farmers/` | Farmers, assignments and farmer summary |
| `collections/` | Delivery records, centre summaries and factory receipts |
| `logistics/` | Drivers, vehicles, routes, route stops and trips |
| `processing/` | Batches, production, tea lots and allocations |
| `finance/` | Farmer payments, tea sales and export shipments |
| `intelligence/` | Map, dashboards, alerts and audit logs |

Useful summary endpoints include:

- `GET /api/v1/farmers/farmers/summary/?period=30` returns scoped farmer and
  collection indicators, facility aggregates and available filters. Supported
  periods are `7`, `30`, `90` and `all`. Search, status, factory and
  buying-centre filters also constrain the summary.
- `GET /api/v1/intelligence/map/` returns GeoJSON facility features.
- `GET /api/v1/intelligence/dashboard/` and
  `GET /api/v1/intelligence/dashboard/factories/{factory_id}/` return scoped
  intelligence aggregates.

Resource-specific search, ordering, filtering, write and deletion behavior is
defined by the relevant viewset and permissions. Do not assume every endpoint
supports every HTTP method.

## Roles, scope and demo accounts

Every business-data request is authenticated and checked against the user's
`UserScope`. The backend—not the React menu—enforces these boundaries.

| Seed username | Role and assigned scope | Access in the demo |
| --- | --- | --- |
| `hq.demo@ktda.local` | `HQ_ADMIN`, network | Network-wide data and HQ-authorized administration |
| `manager1@demo.local` | `FACTORY_MANAGER`, factory 1 (Mudete) | Assigned factory and permitted descendant records |
| `manager2@demo.local` | `FACTORY_MANAGER`, factory 2 (Chebut) | Assigned factory and permitted descendant records |
| `manager3@demo.local` | `FACTORY_MANAGER`, factory 3 (Kaptumo) | Assigned factory and permitted descendant records |
| `clerk1@demo.local` | `CENTRE_CLERK`, centre 1 (Kwashem) | Assigned centre and permitted related records |
| `clerk2@demo.local` | `CENTRE_CLERK`, centre 2 (Mudete Collection Centre) | Assigned centre and permitted related records |
| `clerk3@demo.local` | `CENTRE_CLERK`, centre 3 (Wasundi) | Assigned centre and permitted related records |
| `farmer.demo@demo.local` | `FARMER`, farmer record 1 | Own farmer-scoped records |

The SQL file does not supply usable passwords. Set a local password
interactively after loading the seed:

```powershell
python manage.py changepassword hq.demo@ktda.local
```

Replace the username to configure another seeded account. `/api/v1/accounts/scopes/`
is HQ-only. Payment access is restricted to HQ and the relevant farmer; sales,
exports and audit access have narrower role rules. For the full access model,
see the [architecture and security guide](../../docs/architecture-and-security.md).

## Data integrity and lifecycle

The API validates spatial input as WGS84/SRID 4326. Point geometries can be
provided as GeoJSON:

```json
{"type":"Point","coordinates":[34.9,-0.3]}
```

GeoJSON coordinate order is `[longitude, latitude]`. The geography endpoints
also accept the documented `{"latitude":-0.3,"longitude":34.9}` form.

Write access depends on role and resource. Derived summaries, maps, dashboards
and audit logs are read-only. Where deleting a record would erase operational
history, the API may deactivate, void, cancel or resolve it instead; some
financial and processing records cannot be hard-deleted. Consult the model,
viewset and tests before relying on a particular lifecycle action.

The seed file's own notes identify farmer identities and most operational
activity as synthetic. Treat assignments as demo assumptions until verified.
`ktda_data.sql` is a one-time import for a migrated development database, is not
idempotent and must not be run against a populated or production database.

## Validate backend changes

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

The Django test runner uses a separate test database. Confirm the active
settings before manual imports or migrations.
