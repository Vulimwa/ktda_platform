# Business requirements and project scope

## Purpose

Smallholder tea moves through a network of farmers, buying centres, vehicles,
factories and operational records. Each record describes part of that journey;
location and relationships can help people understand the network as a whole.

This capstone explores a spatial intelligence layer for that network. It is
intended to add geographic context to operational information, not replace
existing weighing, enterprise or farmer-service systems. Any real integration
would require discovery, authorization and data-governance agreements.

## Business problem

The central challenge is connecting geographically distributed records:

```text
Farmer -> Buying centre -> Collection and transport -> Factory -> Operations
```

With reliable data, an authorized user could follow a farmer's registered
centre, understand which factory is assigned to that centre, review collection
activity and explore supply networks at factory or head-office level. A map is
one way to explore these relationships; the relationships and trustworthy data
are the underlying value.

## Objectives

The proposed platform aims to:

1. Connect farmers to their registered buying centres and the centres to
   factories.
2. Show factory and buying-centre locations with clear source and verification
   context.
3. Give authorized users access to scoped farmer, collection, transport,
   processing and finance records.
4. Support traceability and operational review without mixing distinct
   quantities or business events.
5. Provide a foundation for wider spatial analysis if authoritative data and
   integrations become available.

## Users and access intent

| User | Intended view |
| --- | --- |
| Head-office administrator | Network-wide records and authorized administration |
| Factory manager | Assigned factory and records within that factory's scope |
| Buying-centre clerk | Assigned centre and permitted associated records |
| Farmer | Own farmer profile and permitted personal records |
| Driver or transport operator | Future role for assigned trips and routes; no separate driver login role is implemented today |

The implemented backend roles are `HQ_ADMIN`, `FACTORY_MANAGER`,
`CENTRE_CLERK` and `FARMER`. Backend authorization and assigned scope determine
what data can actually be read or changed. See the [access guide](architecture-and-security.md).

## Functional requirements

The broader proposal groups the work into these needs:

### Spatial foundation

- Display factories and buying centres using validated stored coordinates.
- Connect centres to assigned factories and farmers to registered centres.
- Allow users to explore those relationships from map features and records.
- Preserve coordinate provenance and do not invent missing geography.

### Farmer and centre operations

- Search, filter, order and paginate farmer records.
- Show the farmer-to-centre-to-factory relationship.
- Summarize collection activity only where the underlying records support it.
- Provide useful centre and factory views as those modules are implemented.

### Transport, processing and finance

- Represent vehicles, routes, route stops and trips.
- Relate collections and factory receipts to trips where appropriate.
- Represent processing batches, made-tea production, tea lots and sales.
- Restrict payments and other sensitive records to authorized users.

### Management and traceability

- Provide scoped dashboards and spatial views from existing domain records.
- Preserve auditability for changes and administrative activity.
- Treat unusual metrics as signals for review, not proof of misconduct.

## Non-functional requirements

The project should remain:

- **Secure:** use authenticated requests, role-aware backend enforcement and
  protected personal and financial information.
- **Accurate:** distinguish known values, missing data and synthetic examples.
- **Spatially sound:** store point locations in WGS84/SRID 4326 and follow
  GeoJSON's longitude-first coordinate order.
- **Maintainable:** keep domain records in their owning Django apps and keep
  analytics as derived views rather than duplicate data stores.
- **Usable across devices:** provide responsive navigation, filters, map
  controls and accessible interactions.
- **Auditable:** retain a history of sensitive changes and use lifecycle actions
  where permanent deletion would break operational history.

## Current implementation and planned work

The repository currently provides:

- Session-authenticated Django REST APIs for accounts, geography, farmers,
  collections, logistics, processing, finance and intelligence.
- Data scope enforcement for the four implemented user roles.
- A React public landing page and protected workspace navigation.
- Farmer directory and profile workflows, including a HQ map of stored factory
  and buying-centre points and filter-aware summary indicators.
- Demonstration records in `backend/ktda_platform/ktda_data.sql`.

The other workspace sections are currently API-resource entry points rather
than complete operational dashboards. The requirements below remain proposals
or future work unless the code and data sources are completed and verified:

- EWS or SAP integration and automated synchronization.
- Live GPS, vehicle ETA, driver workflows and offline mobile operation.
- Authoritative farmer/farm coordinates or official catchment boundaries.
- Route optimization, forecasting, AI, notifications and anomaly detection.
- National production deployment, service-level commitments and operational
  monitoring.

## Data and decision-making boundaries

- Do not equate green-leaf collected, green-leaf dispatched, factory-received
  leaf, processed leaf and made tea. They are separate measurements.
- An operational centre-to-factory assignment is not necessarily an official
  or permanent boundary.
- Do not present synthetic identities or transactions as real farmer or KTDA
  activity.
- An anomaly is a prompt for investigation, not an accusation.
- Do not display individual farmer locations unless those coordinates exist and
  the user is authorized to see them.

## Suggested delivery sequence

The proposal recommends starting with trustworthy spatial and relationship
data, then adding operational workflows progressively:

1. Accounts, scopes, counties, factories and buying centres.
2. Farmer profiles and farmer-to-centre assignments.
3. Collection records and factory receipts.
4. Logistics: vehicles, routes, stops and trips.
5. Processing and finance.
6. Cross-domain intelligence, dashboards and spatial analysis.
7. External integrations and advanced analytics only after data discovery.

This sequence is a planning guide, not a statement that every phase is
implemented. Current work should be judged by the application code and tests.
