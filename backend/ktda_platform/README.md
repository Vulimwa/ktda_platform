# KTDA Spatial Supply Chain API

The Django backend exposes authenticated APIs over the existing PostGIS models.
Authorized users can create and update operational records; important transaction
history is retained using void, cancel, resolve, or deactivate actions instead of
hard deletion.

## Local setup

Use the Python environment that has Django, Django REST Framework, and the PostgreSQL
driver installed. From the project directory, create a local environment file from
the template, then edit `.env` to set your database password and a stable development
secret:

```powershell
Copy-Item .env.example .env
```

`.env` is ignored by Git. Never commit database credentials or production secrets.
In production, set `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, and the database
variables; production mode also enables secure session/CSRF cookies and HTTPS
redirects.

Run the API:

```powershell
python manage.py check
python manage.py runserver
```

The API uses the existing database and migrations. If the model/migration check
reports changes, review those changes before running any migration.

## Authentication

The API accepts Django session authentication and HTTP Basic authentication. For a
React app, the session flow is:

1. `GET /api/v1/accounts/csrf/` to obtain a CSRF cookie and token.
2. `POST /api/v1/accounts/login/` with JSON `{"username": "...", "password": "..."}`,
   the CSRF token in `X-CSRFToken`, and cookies enabled.
3. Use the same session cookies for API requests.
4. `GET /api/v1/accounts/me/` returns the signed-in user and assigned data scope.
5. `POST /api/v1/accounts/logout/` to end the session (also requires CSRF).

Use a same-origin frontend proxy during development, or configure the deployment
proxy to allow the frontend origin and credentials. Do not send Basic credentials
over an unencrypted connection.

## API endpoints

All collection endpoints are paginated (100 records per page; use `?page=2`):

- `/api/v1/geography/counties/`, `/factories/`, `/buying-centres/`
- `/api/v1/farmers/farmers/`, `/assignments/`
- `/api/v1/collections/records/`, `/centre-summaries/`, `/factory-receipts/`
- `/api/v1/logistics/drivers/`, `/vehicles/`, `/routes/`, `/route-stops/`, `/trips/`
- `/api/v1/processing/batches/`, `/production/`, `/tea-lots/`, `/allocations/`
- `/api/v1/finance/farmer-payments/`, `/tea-sales/`, `/export-shipments/`
- `/api/v1/intelligence/alerts/`, `/audit-logs/`

Spatial and dashboard endpoints:

- `GET /api/v1/intelligence/map/` returns GeoJSON factory and buying-centre features.
- `GET /api/v1/intelligence/dashboard/` returns network metrics available from the
  stored records.
- `GET /api/v1/intelligence/dashboard/factories/{factory_id}/` returns scoped
  factory metrics.

Use `?search=...`, documented per-resource filters, and `?ordering=field` to filter
or order list responses. Geography APIs serialize geometries as GeoJSON.

## Access boundaries and data limitations

Every business-data endpoint requires authentication and applies the user's
`UserScope`. HQ administrators receive network access; factory managers, centre
clerks, and farmers are limited to their assigned scope. Payment details are
restricted to HQ administrators and the relevant farmer. Sales and export records
are HQ-only; audit logs are HQ-only.

The geography, farmer, collection, logistics, processing, finance, alert, and HQ
account-management resources support writes according to their role policies.
Summary/derived endpoints, farmer assignments, the map, dashboard, and audit logs
are read-only. Finance and user/role/scope administration are restricted to HQ as
specified by the API permissions.

DELETE does not always mean permanent removal. Users, factories, buying centres,
farmers, drivers, vehicles, routes, trips, collections, and alerts are
deactivated, voided, cancelled, or resolved. Financial and processing history and
route stops reject hard deletion. Other protected records return a conflict if
referenced. Every successful API write creates an append-only audit entry.

Factory and buying-centre location fields accept GeoJSON, for example
`{"type":"Point","coordinates":[34.9,-0.3]}`, or Google Maps-style
`{"latitude":-0.3,"longitude":34.9}`. GeoJSON coordinate order is
`[longitude, latitude]`; values are validated as WGS84/SRID 4326 and stored on the
individual location record, not in `.env`.

Seeded accounts whose passwords were not imported must have passwords configured
before login. Use Django's `manage.py changepassword <username>` command. New
accounts can be created through the HQ-only user API; assign each account a matching
role and scope through `/api/v1/accounts/scopes/` before it can access the API. Do
not reuse the sample/test passwords.

## Tests

```powershell
python manage.py test
python manage.py makemigrations --check --dry-run
```

The test runner creates and removes a separate test database; it does not modify
the configured operational database.
