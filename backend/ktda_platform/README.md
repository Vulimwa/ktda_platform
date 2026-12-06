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

Session authentication is checked before Basic authentication. Unauthenticated
requests return a `Session` challenge, avoiding an unexpected browser Basic-auth
prompt; clients using HTTP Basic can continue to send an `Authorization` header.

### Browsing the API in a web browser

Opening an API URL directly in a fresh browser session does not send a username and
password, so a `401 Unauthorized` is expected. For the browsable API:

1. Set a password for the seeded HQ account using the command below.
2. Open `http://127.0.0.1:8000/api-auth/login/` and sign in. Successful login
   redirects to `/api/v1/accounts/me/`, which displays your account, role, and scope.
3. From there, open another API URL in the same browser to browse it.

The SQL seed gives every demo account an unusable password (the stored value starts
with `!`); it does not define a shared/default login password. From the project
directory, with `.env` configured for the database, set an HQ password interactively:

```powershell
python manage.py changepassword hq.demo@ktda.local
```

Use the password you just set when logging in. Do not paste the stored value from
the SQL file into the password field. If `/api/v1/accounts/me/` succeeds but an
endpoint responds `403 Forbidden`, you are authenticated but that role is not
authorized for that endpoint. `/api/v1/accounts/scopes/` is HQ-only.

## API endpoints

All collection endpoints are paginated (100 records per page; use `?page=2`):

- `/api/v1/geography/counties/`, `/factories/`, `/buying-centres/`
- `/api/v1/farmers/farmers/`, `/assignments/`
- `/api/v1/collections/records/`, `/centre-summaries/`, `/factory-receipts/`
- `/api/v1/logistics/drivers/`, `/vehicles/`, `/routes/`, `/route-stops/`, `/trips/`
- `/api/v1/processing/batches/`, `/production/`, `/tea-lots/`, `/allocations/`
- `/api/v1/finance/farmer-payments/`, `/tea-sales/`, `/export-shipments/`
- `/api/v1/intelligence/alerts/`, `/audit-logs/`

Summary, spatial, and dashboard endpoints:

- `GET /api/v1/farmers/farmers/summary/?period=30` returns farmer counts,
  represented centres, scoped collection activity, green-leaf weight, available
  factory/centre filters, and facility map aggregates. Supported periods are `7`,
  `30`, `90`, and `all`. Search, status, factory, and buying-centre filters also
  constrain the summary and map aggregates, matching the farmer directory.
- `GET /api/v1/intelligence/map/` returns GeoJSON factory and buying-centre features.
- `GET /api/v1/intelligence/dashboard/` returns network metrics available from the
  stored records.
- `GET /api/v1/intelligence/dashboard/factories/{factory_id}/` returns scoped
  factory metrics.

  The HQ farmer directory uses the summary endpoint for its map, KPIs, and attribute
  table. Factory and buying-centre points are based on stored facility coordinates;
  farmer coordinates and routes are not inferred or fabricated. API scope remains
  enforced by Django for every request.

Use `?search=...`, documented per-resource filters, and `?ordering=field` to filter
or order list responses. Geography APIs serialize geometries as GeoJSON.

## Access boundaries and data limitations

Every business-data endpoint requires authentication and applies the user's
`UserScope`. HQ administrators receive network access; factory managers, centre
clerks, and farmers are limited to their assigned scope. Payment details are
restricted to HQ administrators and the relevant farmer. Sales and export records
are HQ-only; audit logs are HQ-only.
Farmer contact placeholders are returned only to HQ administrators and the farmer
associated with that record.

### Accounts in the supplied SQL seed

These are usernames only; **the SQL seed does not contain usable passwords**. To
log in as one of them, run `manage.py changepassword <username>` first. The scope
assignments below are from `ktda_data.sql`:

| Username | Seeded role and scope | What the account can access |
| --- | --- | --- |
| `hq.demo@ktda.local` | `HQ_ADMIN`, network | Network-wide data; HQ account, role, scope, finance, and audit APIs. Use this account to browse `/api/v1/accounts/scopes/`. |
| `manager1@demo.local` | `FACTORY_MANAGER`, factory 1 (Mudete Tea Factory) | Its factory and descendant records, subject to each endpoint's role permissions. |
| `manager2@demo.local` | `FACTORY_MANAGER`, factory 2 (Chebut Tea Factory) | Its factory and descendant records, subject to each endpoint's role permissions. |
| `manager3@demo.local` | `FACTORY_MANAGER`, factory 3 (Kaptumo Tea Factory) | Its factory and descendant records, subject to each endpoint's role permissions. |
| `clerk1@demo.local` | `CENTRE_CLERK`, centre 1 (Kwashem Tea Buying Centre) | Its assigned centre and associated farmers; no HQ-only finance, user/scope administration, or audit access. |
| `clerk2@demo.local` | `CENTRE_CLERK`, centre 2 (Mudete Tea Collection Centre) | Its assigned centre and associated farmers; no HQ-only finance, user/scope administration, or audit access. |
| `clerk3@demo.local` | `CENTRE_CLERK`, centre 3 (Wasundi Tea Buying Centre) | Its assigned centre and associated farmers; no HQ-only finance, user/scope administration, or audit access. |
| `farmer.demo@demo.local` | `FARMER`, farmer record 1 | Own farmer-scoped records; eligible to view their payment details. |

Roles describe broad access, but endpoints can apply narrower read/write rules.
For example, `CENTRE_CLERK` cannot access the scopes list, and only HQ can access
audit logs. Check `/api/v1/accounts/me/` after login to see the account's actual
role and scope.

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
