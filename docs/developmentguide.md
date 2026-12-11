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

The farmer and buying-centre workspaces provide scoped directories, profiles
and map context. The centre profile also shows collection trends, factory
distribution, route stops and recorded trips. A route is associated with a
centre through its ordered stops; it is not a permanent vehicle-to-centre
assignment.

The Logistics workspace reads scoped vehicle, driver, route, stop and trip
records, summarizes actual trip states and drills into a trip's ordered stops,
linked collections and factory receipt. Trip search supports factory, route,
vehicle, driver, status and date-range filters. Planned trips are not ETAs.
The Factories workspace connects current centre assignments to transport,
receipts, processing batches, made-tea production, tea lots and allocations.
Overview and Spatial intelligence reuse dashboard and GeoJSON APIs rather than
storing a second copy of operational data. HQ users can compare factories,
review persisted open alerts and inspect read-only audit history. Collections,
processing and finance sections provide paginated record views, with backend
authorization remaining the authority for access.
Filtered logistics and domain record lists can export the currently loaded page
as CSV; do not describe that action as an all-record report or bypass the
paginated API scope.

The workspaces also provide role-aware create/edit/deactivation controls for
the operational resources whose API viewsets permit writes. Forms use the
authenticated session/CSRF client and DRF OPTIONS metadata, and refresh their
lists after successful writes. Consequential deactivation, cancellation and
void operations require a reason and are audited. This does not yet implement
all proposed approvals, correction requests, maker-checker financial actions,
or personal farmer self-service flows. Confirm each resource's serializer,
viewset permissions, lifecycle rules and tests before extending a form.

Continue from that foundation instead of replacing working authentication or
the workspace shell. Keep factory receipt and processing totals server-side so
they aggregate all scoped records rather than just the current table page.
Display collected, dispatched, received and processed green leaf separately
from made-tea output.

Transport views may show stored centre and factory points, trip status, assigned
vehicle and driver, and recorded departure or arrival times. They must not
present those records as live telemetry. Road geometry, GPS positions,
confirmed schedules, per-stop ETAs and official catchment boundaries remain
unavailable without authoritative sources. Factory comparison currently uses
all-time aggregates because a shared reporting-period filter is not exposed by
the dashboard API. Alert views show saved alert records only; they do not infer
or generate anomalies. See the [business requirements](business-requirements.md)
and [architecture notes](architecture-and-security.md) for the data boundary.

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
