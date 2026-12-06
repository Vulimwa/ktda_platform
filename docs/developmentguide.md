# Development guide

This guide is for contributors building KSSCIP feature by feature. Keep domain
rules in Django, use the existing authentication and scope helpers, and let the
React application present only the records the API allows.

## Before changing code

1. Read the [project overview](../README.md) and relevant
   [business requirements](business-requirements.md).
2. Inspect the owning Django models, serializers, viewsets and tests before
   relying on an endpoint's fields or write behavior.
3. Check how the frontend's API client, authentication context and role
   navigation handle the same workflow.
4. Follow existing patterns, make focused changes and preserve unrelated work
   already present in the checkout.

## Local environment

Install Python dependencies from `backend/ktda_platform/requirements.txt` and
JavaScript dependencies from `frontend/ktda_frontend/package.json`. PostgreSQL
must have PostGIS available, and GeoDjango requires compatible GDAL and GEOS
libraries.

The backend reads database, secret-key and host configuration from
`backend/ktda_platform/.env`. Start with `.env.example` and use local-only
values. Do not copy real credentials into source code, fixtures, Markdown or
issue reports. The frontend reads Vite settings from its own `.env`; the default
API proxy target is `http://127.0.0.1:8000`.

On Windows, the checked-in Django settings look for GIS libraries under an
OSGeo4W installation path. If your installation differs, configure the local
GDAL/GEOS paths for your machine rather than committing absolute paths or DLLs.

Start Django and Vite in separate PowerShell windows:

```powershell
Set-Location backend\ktda_platform
.\.venv\Scripts\Activate.ps1
python manage.py runserver
```

```powershell
Set-Location frontend\ktda_frontend
npm run dev
```

Use the [root README](../README.md) for initial setup and the
[backend guide](../backend/ktda_platform/README.md) for session and database
details.

## Backend conventions

- Keep each model and its business rules in the domain app that owns the data.
- Use Django/DRF serializers, viewsets, scope helpers and permission classes
  already used by neighboring endpoints.
- Treat user scope as server-side authorization. Browser-side filtering does
  not protect records.
- Validate cross-record relationships at the backend boundary and preserve
  history where a hard delete would erase an operational event.
- Add migrations for model changes and inspect generated operations before
  applying them to a database with valuable data.
- Add focused tests for new behavior, including scope boundaries when a change
  affects access.
- Keep dashboards and map summaries derived from domain records rather than
  creating a parallel copy of operational data.

## Frontend conventions

- Keep application components and logic in `.jsx` modules; Node tool
  configuration may use `.mjs`.
- Use the shared API client and session-auth context. Do not introduce JWT,
  localStorage credential storage or frontend-only permission enforcement.
- Follow the existing Calcite light theme and use Calcite components and icons
  for interface controls.
- Clean up ArcGIS event handlers and destroy the `MapView` when a map component
  unmounts.
- Show loading, empty and error states clearly. Do not turn failed or missing
  API values into plausible-looking zeros.
- Make filters, navigation, tables and map controls usable on mobile without
  page-level horizontal overflow.

## Spatial and data rules

- Use GeoJSON coordinate order `[longitude, latitude]`.
- Use coordinates only when a source record provides them. Farmer records
  currently do not have point geometry.
- Do not fabricate farmer points, county polygons, road routes, catchments or
  live GPS positions.
- Distinguish green leaf collected, dispatched, received and processed from
  made-tea production. These quantities are not interchangeable.
- Treat source and verification fields as meaningful. Demo assignments and
  synthetic transactions must not be presented as confirmed operations.
- An alert or statistical outlier is evidence for review, not proof of
  misconduct.

## Feature-by-feature development

The current frontend focuses on farmer workflows and their spatial context.
Continue from that foundation instead of replacing working authentication or
the workspace shell. A sensible sequence for further work is:

1. Complete buying-centre intelligence using the existing geography, farmer and
   collection APIs.
2. Add transport workflows with a clear distinction between static routes,
   recorded trips and any future telemetry.
3. Build factory views around verified receipts, processing and production
   records.
4. Expand network-wide intelligence only when the underlying APIs and data
   support the requested metric.
5. Consider integrations and predictive analytics after data provenance,
   authorization and operational ownership are established.

These are development priorities, not claims that the modules are complete.
See the [business requirements](business-requirements.md) and
[architecture notes](architecture-and-security.md) for the current boundary.

## Validate changes

From `backend/ktda_platform`:

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

From `frontend/ktda_frontend`:

```powershell
npm run lint
npm run build
```

Run the smallest checks that cover a change, then broaden validation if results
indicate wider impact. Tests use a separate Django test database, but manual
SQL imports and migration commands still target the database in the active
environment; verify that target before running them.
