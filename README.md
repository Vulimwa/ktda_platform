# KTDA Spatial Supply Chain Intelligence Platform (KSSCIP)

> **Everything happens somewhere. KTDA already records much of what happens.
> KSSCIP connects what happens to where it happens, allowing the tea supply
> chain to be understood spatially.**

KSSCIP is a spatial intelligence platform concept for connecting farmers, tea
buying centres, collection activity, transport and factories through the places
and relationships that link them. It is designed to add geographic context to
operational records-not to replace the systems that create those records.

<p align="center">
  <img src="frontend/ktda_frontend/src/assets/images/optimized/landingpage.png" alt="KSSCIP landing page" width="32%">
  <img src="frontend/ktda_frontend/src/assets/images/optimized/about.png" alt="KSSCIP supply-chain overview" width="32%">
  <img src="frontend/ktda_frontend/src/assets/images/optimized/capabilities.png" alt="KSSCIP connected platform capabilities" width="32%">
</p>

## Inspiration behind the project

This project began with a personal experience, not with a map or a particular
technology. Growing up in a tea-farming family, I saw the supply chain from the
farmer's side: harvest the tea, carry it to a buying centre, and wait without
knowing when it would be collected. A farmer could arrive around midday and
wait for hours, sometimes into the night, only to hear that the collection
vehicle was not coming.

The uncertainty did not always end when the tea was handed over. Farmers could
struggle to see whether a delivery had been recorded, what happened to the tea
after collection, or when payment processing would begin. Those experiences
made visibility, time and trust the starting point for this project.

They are the motivation behind KSSCIP-not a claim that every farmer has the
same experience or that existing KTDA systems do not already address parts of
it.

## The problems KSSCIP aims to address

### Farmer visibility, time and trust

Farmers should not have to organise their day around uncertainty. The platform's
ambition is to make authorised, available information easier to follow:

- Which vehicle is assigned to the farmer's buying centre?
- Is collection scheduled, and has the vehicle departed or arrived, if that
  information is available?
- Was the delivery recorded, and has it reached the factory?
- What is the status of the associated payment?

The goal is greater visibility into the journey of tea and its associated
records. Live vehicle status and payment updates depend on integrations and
data that are not currently implemented.

### Operational intelligence, accountability and losses

Buying-centre staff, transport operators, factory managers and administrators
coordinate activity across geographically distributed locations. They need a
connected view to investigate questions such as:

- Which centres are delayed, and where are transport operations inefficient?
- How much green leaf was weighed, dispatched and received at each stage?
- Where do discrepancies occur between those separate measurements?
- Which vehicles or factories face bottlenecks or underused capacity?
- How do collection, processing, production and financial records relate?
- Where could better coordination improve the use of time and resources?

These are operational, accountability and financial-performance questions-not
just mapping questions. Any discrepancy or unusual pattern should prompt
evidence-based review; it must not be treated as automatic proof of wrongdoing.

## The bigger vision

> The more I thought about these experiences, the more I realised that the
> challenge extends beyond the farmer. Behind every buying centre is a network
> of farmers, collection activity, vehicles, routes, factories, administrators
> and financial transactions. These operations are geographically distributed,
> yet deeply interconnected.
>
> I began asking: what if we could see the supply chain, understand how its
> parts connect, know what is happening at each location, and identify where
> delays, inefficiencies and potential losses occur?
>
> That is the thinking behind the KTDA Spatial Supply Chain Intelligence
> Platform. GIS is used not merely to map locations, but to connect operations,
> improve visibility, strengthen accountability and support better decisions
> from the farmer to headquarters.

The people the project is intended to serve are:

| Beneficiary | Intended improvement |
| --- | --- |
| Farmers | Visibility, collection coordination, delivery traceability and payment transparency |
| Operational teams | Coordination, monitoring, accountability and efficiency |
| Management | Network-wide intelligence, evidence-based loss investigation, resource allocation and operational performance |

**GIS is the connecting technology. The map is not the end product; better
decisions and better outcomes for the people who depend on the tea supply
chain are the end product.**

## The solution

The KTDA Spatial Supply Chain Intelligence Platform (KSSCIP) is being built to
connect authorised operational records to the places and relationships that
give them context:

```text
Farmer -> Buying centre -> Collection and transport -> Factory
                                                        |
                                                        +-> Processing and sales
```

The platform aims to let authorised users move from a factory to its assigned
centres, from a centre to its registered farmers, and between collection and
transport records where reliable data exists. It adds a spatial intelligence
layer to existing operations rather than assuming it should replace them.

## Building KSSCIP feature by feature

KSSCIP is under active development as an Emobilis Web Development capstone.
Features are being implemented in stages rather than presented as a finished
national system.

The current foundation includes:

- A Django REST API with domain apps for accounts, geography, farmers,
  collections, logistics, processing, finance and intelligence.
- GeoDjango models using PostgreSQL/PostGIS for factory and buying-centre
  locations.
- A React application with a public landing page, Django session sign-in and
  role-aware workspace navigation.
- Farmer directory and profile workflows that connect farmers to their centres
  and factories.
- An HQ farmer workspace with shared filters and indicators, a floating farmer
  table, and a map of stored factories and buying centres.

The farmer workflow is the first operational frontend feature. Other workspace
sections currently link to their scoped API resources; they are not yet
complete operational dashboards.

## A concept with clear boundaries

KSSCIP is an Emobilis Web Development capstone and demonstration project. It is
not an official KTDA service and is not connected to KTDA production systems.
The business requirements describe a longer-term direction; capabilities such
as EWS/SAP integration, live vehicle tracking, route optimization, alerts and
forecasting are proposals, not features to assume are available.

The supplied seed contains synthetic farmer identities and operational
activity. Factory and buying-centre coordinates are available for map display,
but farmer coordinates are not part of the current model. The application does
not invent farmer positions, live GPS or route geometry. See the
[data-model guide](docs/data-model.md) for provenance and limitations.

## Technology

| Layer | Technologies |
| --- | --- |
| API and business rules | Python, Django, Django REST Framework |
| Spatial storage and queries | GeoDjango, PostgreSQL, PostGIS |
| Web application | React, Vite, JSX |
| Maps and interface | ArcGIS Maps SDK for JavaScript, Calcite Components |
| Authentication | Django sessions and CSRF protection |

Django is the authority for authentication, permissions and record scope. The
React application controls presentation and navigation; it does not grant data
access. The frontend uses session cookies and does not store credentials in
browser local storage.

## Run locally

### Requirements

- Python compatible with the Django version in
  `backend/ktda_platform/requirements.txt`.
- Node.js and npm compatible with the Vite version in
  `frontend/ktda_frontend/package.json`.
- PostgreSQL with PostGIS enabled.
- GeoDjango's GDAL and GEOS libraries. On Windows, OSGeo4W may be required.

### Start the backend

In PowerShell:

```powershell
Set-Location backend\ktda_platform
Copy-Item .env.example .env
```

Set local database values and a development-only `DJANGO_SECRET_KEY` in `.env`.
The file is ignored by Git; do not commit secrets.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py check
python manage.py migrate
python manage.py runserver
```

The API is served at `http://127.0.0.1:8000/api/v1/`.

### Start the frontend

In another PowerShell window:

```powershell
Set-Location frontend\ktda_frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Vite proxies `/api/v1` to `http://127.0.0.1:8000` by default. Change
`VITE_API_PROXY_TARGET` only when Django runs at another address. Open the URL
printed by Vite, normally `http://localhost:5173`.

### Sign in with a demo account

The SQL seed creates demo usernames and role/scope assignments, not usable
passwords. After the database is configured and the seed is loaded, set a local
password interactively:

```powershell
Set-Location backend\ktda_platform
python manage.py changepassword hq.demo@ktda.local
```

The backend guide lists the other seeded accounts. Do not use demo accounts or
passwords in a deployed environment.

> **Database caution:** load `ktda_data.sql` only into a suitable development. Ensure Postgis extension is created first if using postgres.
> database, after migrations and a backup. The file is a one-time demo import;
> it is not idempotent and must not be loaded into a populated or production
> database.

## Validate changes

From `backend\ktda_platform`:

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

From `frontend\ktda_frontend`:

```powershell
npm run lint
npm run build
```

The Django test runner uses a separate test database. Confirm the configured
database before manual imports or migration commands.

## Documentation

- [Business requirements and project scope](docs/business-requirements.md)
- [Data model and provenance](docs/data-model.md)
- [Architecture, API and access control](docs/architecture-and-security.md)
- [Development guide](docs/developmentguide.md)
- [Documentation index](docs/README.md)
- [Backend API guide](backend/ktda_platform/README.md)
- [Frontend guide](frontend/ktda_frontend/README.md)

## License

This project is distributed under the [MIT License](LICENSE). Third-party
packages, map services and image assets may have separate terms.
