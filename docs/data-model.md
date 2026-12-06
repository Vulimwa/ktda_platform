# Data model

## Design overview

The backend is one Django project containing domain-specific apps. The supplied
database-design proposal recommended this arrangement; the implemented app
names are shown below. PostgreSQL stores relational records, while PostGIS
stores and queries spatial fields through GeoDjango.

```text
accounts ── scopes ──> geography ──> farmers
                            │             │
                            ├── logistics ├── collections
                            │             │       │
                            ├── processing <─────┘
                            └── finance <─────────┘
                                      │
                              intelligence queries
```

The diagram is conceptual. The Django models and migrations are the source of
truth for exact constraints and foreign-key behavior.

## Domain apps

| Django app | Main records | Responsibility |
| --- | --- | --- |
| `accounts` | `User`, `Role`, `UserScope`, `AuditLog` | Identity, role/scope assignment and append-only audit entries |
| `geography` | `County`, `Factory`, `BuyingCentre`, `CentreAssignment` | Administrative and operational places and centre-to-factory assignment history |
| `farmers` | `Farmer`, `FarmerAssignment` | Farmer profiles and centre assignment history |
| `logistics` | `Driver`, `Vehicle`, `Route`, `RouteStop`, `VehicleTrip` | Fleet and planned or recorded trips |
| `leaf_collections` | `CollectionRecord`, `CentreCollection`, `FactoryReceipt` | Farmer deliveries, centre-by-trip totals and factory intake records |
| `processing` | `ProcessingBatch`, `ProductionRecord`, `TeaLot`, `TeaLotAllocation` | Factory processing, made-tea output, lots and allocations |
| `finance` | `FarmerPayment`, `TeaSale`, `ExportShipment` | Payment, sale and shipment records |
| `intelligence` | `Alert` | Stored alerts; dashboards and map results are derived from domain records |

GeoDjango and Django REST Framework are project technologies used by these apps,
not separate domain apps.

## Relationships that matter

- A county can have factories, buying centres and farmers.
- A buying centre belongs to a factory as its current assignment. The
  `CentreAssignment` history records changes over time.
- A farmer is currently linked to one buying centre. The farmer's factory is
  derived through that centre; there is no separate farmer factory field.
- A collection record relates a farmer, centre, factory and vehicle trip. Its
  centre and factory values are snapshots of the relationship at delivery time.
- A trip belongs to a route, vehicle, driver and factory. Route stops connect a
  route to buying centres in a defined sequence.
- A factory receipt is associated with a trip. Dispatched and received weights
  are stored separately and their variance is derived.
- Processing batches belong to a factory. Production records represent made
  tea, not green-leaf weight.
- A farmer payment is linked to a collection record. Tea sales relate to a
  factory and tea lot; export shipments refer to a sale rather than creating a
  second sale.
- Intelligence dashboards and spatial summaries query records owned by these
  domain apps; they do not duplicate them as a second source of truth.

## Spatial data and coordinates

`Factory.location` and `BuyingCentre.location` are GeoDjango `PointField`s
using SRID 4326. API representations use GeoJSON:

```json
{
  "type": "Point",
  "coordinates": [34.9, -0.3]
}
```

The array order is longitude, latitude. The geography API accepts GeoJSON and
the documented latitude/longitude object format; validation requires a WGS84
point.

The current `Farmer` model does not contain a point field, and county boundaries
are optional and not populated by the supplied design. The map must not infer
farmer positions, county polygons, road networks, routes or live GPS tracks.

## Data provenance and demonstration records

The seed file is `backend/ktda_platform/ktda_data.sql`. Its own header states
that factory and buying-centre names, county names and coordinates are supplied
reference data, while the other seed records are synthetic. Treat all assignment
assumptions as unverified until confirmed against an authoritative source.

Demo farmer identities and operational transactions are not real records.
Demo accounts have no usable password until a developer sets one locally.
Inspect and back up a target database before loading the SQL file; the seed is
not a repeatable migration or a production import.

## Integrity rules

The models and database constraints protect important relationships and
quantities. Examples include:

- A farmer and their assigned centre must be in the same county.
- A route stop must be at a centre assigned to the route's factory.
- A trip's route and vehicle must belong to its factory.
- Collection records must agree with the trip's factory and date.
- A payment's farmer must match its collection's farmer.
- Production output cannot exceed the processed leaf amount.
- Allocated or exported quantities cannot exceed their source lot or sale.

Follow model validation and migrations when changing these rules. Do not repair
or overwrite operational history with frontend-only calculations.
