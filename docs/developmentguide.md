# PROJECT: KTDA SPATIAL SUPPLY CHAIN INTELLIGENCE PLATFORM
## Implementation Phase: Bottom-Up Operational Intelligence

Act as a senior React engineer, GIS application architect, enterprise UI/UX designer and geospatial systems developer.

We are developing a spatial intelligence platform for the tea supply chain.

The frontend is already established. Authentication is implemented and tested. The public landing page and authenticated application shell for HQ have already been created.

Your task is to progressively implement the actual operational modules, starting with the FARMER experience, followed by BUYING CENTRES, TRANSPORT, FACTORIES and finally the complete HQ intelligence experience.

This is an implementation task, not a request for a conceptual proposal.

Inspect the existing codebase, understand the backend APIs, then implement the modules directly.

Do not rebuild what already works.

# 1. CORE PRODUCT VISION

The central idea behind this platform is:

"Everything happens somewhere."

Every farmer, buying centre, collection, vehicle, route and factory is geographically connected.

KTDA already has operational systems and records. This platform is intended to provide a spatial intelligence layer that connects geographically distributed operational information and makes the relationships visible.

The platform should allow authorised users to understand:

- Where farmers are located and which centres serve them.
- How farmers connect to buying centres.
- How buying centres connect to factories.
- How tea moves through collection and transport networks.
- What each factory receives and processes.
- How the entire supply chain performs across the network.

Do not build this as a generic CRUD application.

The objective is to make operational data understandable through geography, relationships, spatial analysis and interactive exploration.

# 2. EXISTING TECHNOLOGY STACK

Frontend:
- React.
- Existing routing and state architecture.
- ArcGIS Maps SDK for JavaScript using @arcgis/core.
- ArcGIS Map Components using @arcgis/map-components.
- Calcite Components using @esri/calcite-components.
- Existing CSS architecture.

Backend:
- Django.
- Django REST Framework.
- GeoDjango.
- PostgreSQL.
- PostGIS.

Use React for application logic, state, workflows and reusable components.

Use Calcite for the interface and design system.

Use ArcGIS Maps SDK for mapping, spatial queries, layer management, map interactions and geographic analysis.

Use Django APIs for business data and backend operations.

Do not move business logic into the frontend when it belongs in Django.

# 3. STRICT DESIGN SYSTEM

The application must use the default Calcite light theme.

Visual direction:
- White background.
- Clean enterprise GIS interface.
- Professional Esri-inspired experience.
- Restrained green accents reflecting the tea industry.
- Subtle borders and neutral surfaces.
- Clear typography and spacing.
- Responsive layouts.
- Consistent page hierarchy.
- Proper visual distinction between data, controls and geographic context.

Use Calcite components for:
- Buttons.
- Navigation.
- Inputs.
- Selects.
- Dialogs.
- Panels.
- Tables where suitable.
- Alerts.
- Dropdowns.
- Tabs.
- Loading indicators.
- Tooltips.
- Breadcrumbs.
- Pagination.

Use Calcite icons for all application icons.

Do not introduce Lucide or Font Awesome.

Do not use gradients, dark themes or excessive animations.

Bootstrap may be used selectively if it is already installed or needed for a specific responsive layout utility. However, Calcite must remain the primary design system. Avoid mixing Bootstrap component styling with Calcite.

Do not use generic SaaS dashboard templates.

Do not create fake map screenshots.

# 4. FIRST ACTION: AUDIT THE EXISTING CODEBASE

Before implementation, inspect:

- Existing React directory structure.
- Existing routing.
- HQ application shell.
- Authentication context.
- API client.
- Existing Calcite configuration.
- Existing ArcGIS MapView or map components.
- Existing global styles.
- Existing frontend dependencies.
- Existing backend API documentation and actual API response structures.

The HQ workspace already has these navigation routes:

/workspace/overview
/workspace/factories
/workspace/centres
/workspace/farmers
/workspace/collections
/workspace/logistics
/workspace/processing
/workspace/finance
/workspace/spatial
/workspace/users
/workspace/audit

Preserve these paths.

Do not remove, rename or break existing routes.

Preserve the existing HQ shell and authentication.

Use the existing application layout for all operational modules.

The current authenticated HQ user has network-wide access.

# 5. DEVELOPMENT STRATEGY

Implement the platform in the following order:

PHASE 1: FARMERS
PHASE 2: BUYING CENTRES
PHASE 3: TRANSPORT AND LOGISTICS
PHASE 4: FACTORIES
PHASE 5: HQ NETWORK INTELLIGENCE

Important: although development proceeds bottom-up, the data architecture must remain connected to the eventual HQ view.

Do not implement isolated mock dashboards.

Every module must reuse the shared API client, authentication context, map infrastructure, design system and domain relationships.

Implement Phase 1 first. Once it is functional, proceed to the next phase without breaking previous work.

# 6. PHASE 1: FARMER INTELLIGENCE

This is the first module to implement.

Use the existing route:

/workspace/farmers

The farmer module should provide an operational view of farmers registered in the system.

## A. Farmer overview

Display relevant indicators based on actual API data:

- Total registered farmers.
- Active farmers.
- Number of buying centres represented.
- Farmers with collection activity.
- Total green leaf delivered for the selected period, where supported.

Do not invent metrics or hardcode totals.

Use backend data and distinguish between unavailable and zero values.

## B. Farmer directory

Build a responsive farmer directory.

Include:
- Search.
- Filtering.
- Sorting.
- Pagination.
- Farmer identifier.
- Farmer name.
- Assigned buying centre.
- Factory relationship where available through the centre.
- Status.
- Relevant delivery information if supported by the API.

Use Calcite components.

The directory should support selecting a farmer to open a detailed farmer profile.

## C. Farmer profile

Build a dedicated detail experience.

Show:
- Farmer identification.
- Registration information.
- Assigned buying centre.
- Related factory.
- Contact information where authorised.
- Farmer status.
- Delivery history.
- Payment history where permitted.
- Geographic context.

Use tabs or a structured detail panel.

Do not expose personal information to users who are not authorised.

## D. Farmer spatial intelligence

Use ArcGIS Maps SDK to display the farmer's geographic context where reliable farmer coordinates exist.

If farmer coordinates are not available, do not fabricate them.

Instead, show the farmer's registered buying centre as the known spatial reference.

The map should allow the user to:
- See the farmer's assigned centre.
- Open the centre.
- Navigate to the associated factory.
- Understand the farmer-to-centre relationship.

Use existing geography API data.

## E. Farmer relationships

The most important feature is showing how a farmer connects to the rest of the supply chain.

Represent the relationship:

FARMER → BUYING CENTRE → FACTORY

This relationship should be interactive.

Selecting the buying centre should allow navigation into the Buying Centre Intelligence module.

The farmer's delivery records should remain associated with their farmer ID and buying-centre relationship.

# 7. PHASE 2: BUYING CENTRE INTELLIGENCE

Use the existing route:

/workspace/centres

A buying centre is a critical operational and geographic node.

Build a centre intelligence experience that includes:

## A. Centre overview

- Total buying centres.
- Active centres.
- Farmers registered across centres.
- Green leaf collection volumes.
- Collection activity.
- Factory distribution.

Use actual backend records.

## B. Buying centre directory

Display:
- Centre name.
- Centre identifier.
- County.
- Assigned factory.
- Number of associated farmers where available.
- Operational status.
- Geographic location.

Support search, filters, sorting and pagination.

## C. Buying centre detail

When a centre is selected, display:

- Centre profile.
- Geographic location.
- Assigned factory.
- Farmers registered at the centre.
- Collection records.
- Daily and historical collection summaries.
- Associated vehicles and routes when those relationships exist.

## D. Spatial experience

Display all buying centres on an ArcGIS map.

Use actual coordinates from the backend.

Allow selection of a centre to:
- Open its detail panel.
- Highlight associated farmers where coordinates exist.
- Highlight the associated factory.
- Show relevant routes when available.

Do not create fake geographic relationships.

The supplied demonstration dataset specifies 18 Vihiga buying centres connected to Mudete factory. The Nandi assignments in the demonstration dataset include synthetic allocations. Treat those as demo assumptions, not verified operational KTDA assignments.

## E. Centre intelligence

The centre should become a meaningful operational unit.

Allow authorised users to understand:

- How many farmers are served.
- How much green leaf is collected.
- Which vehicles serve the centre.
- Where the centre sits in its factory catchment.
- Whether collection patterns change over time.

# 8. PHASE 3: TRANSPORT AND LOGISTICS

Use:

/workspace/logistics

Build:
- Vehicle directory.
- Driver directory.
- Route directory.
- Route stops.
- Vehicle trips.
- Collection assignments.
- Dispatch and arrival information.

Use ArcGIS Maps SDK for route visualisation.

Show relationships:

BUYING CENTRE → ROUTE → VEHICLE/TRIP → FACTORY

Important:
- Do not claim live vehicle tracking unless a real telemetry source is available.
- Static routes and historical trips must be clearly distinguished from live GPS.
- Use actual route geometry if available.
- Do not draw fabricated roads or vehicle tracks.

# 9. PHASE 4: FACTORY INTELLIGENCE

Use:

/workspace/factories

Factories are the aggregation points of the operational supply network.

Build:

## A. Factory overview

- Total factories.
- Assigned buying centres.
- Associated farmers.
- Green leaf received.
- Active trips.
- Processing batches.
- Production records.

All figures must come from actual API data and valid aggregations.

## B. Factory directory

Show:
- Factory name.
- County.
- Geographic location.
- Number of assigned buying centres.
- Number of farmers served.
- Incoming green leaf.
- Operational indicators.

## C. Factory detail

Include:
- Factory profile.
- Geographic location.
- Buying-centre catchment.
- Associated farmers.
- Incoming deliveries.
- Factory receipts.
- Processing batches.
- Production.
- Relevant financial indicators where authorised.

## D. Factory spatial intelligence

Display:
- Factory point.
- Associated buying centres.
- Relevant collection routes.
- Catchment visualisation where supported.
- Collection density and distribution where sufficient data exists.

Selecting a factory should update the map, metrics and detail panels together.

Do not assume that a factory catchment is a legally defined boundary. If it is derived from buying-centre assignments, label it as an operational catchment.

# 10. PHASE 5: HQ NETWORK INTELLIGENCE

Preserve the existing HQ workspace.

The final objective is to make HQ the network-wide intelligence layer.

Use the existing routes:

/workspace/overview
/workspace/spatial
/workspace/finance
/workspace/processing
/workspace/users
/workspace/audit

HQ should be able to understand the whole network through:

- Factories.
- Buying centres.
- Farmers.
- Collections.
- Transport.
- Processing.
- Production.
- Financial information where authorised.

The overview should aggregate the lower-level modules.

The spatial intelligence view should connect all operational geography.

HQ should be able to select a factory and drill into its buying centres, farmers, collections, routes and processing information.

Use consistent shared filters and geographic context.

Do not duplicate data or implement a separate source of truth for HQ.

# 11. API INTEGRATION

Use the existing backend API.

Documented endpoints include:

Geography:
- GET /api/v1/geography/counties/
- GET /api/v1/geography/factories/
- GET /api/v1/geography/buying-centres/

Farmers:
- GET /api/v1/farmers/farmers/
- GET /api/v1/farmers/assignments/

Collections:
- GET /api/v1/collections/records/
- GET /api/v1/collections/centre-summaries/
- GET /api/v1/collections/factory-receipts/

Logistics:
- GET /api/v1/logistics/drivers/
- GET /api/v1/logistics/vehicles/
- GET /api/v1/logistics/routes/
- GET /api/v1/logistics/route-stops/
- GET /api/v1/logistics/trips/

Processing:
- GET /api/v1/processing/batches/
- GET /api/v1/processing/production/
- GET /api/v1/processing/tea-lots/
- GET /api/v1/processing/allocations/

Finance:
- GET /api/v1/finance/farmer-payments/
- GET /api/v1/finance/tea-sales/
- GET /api/v1/finance/export-shipments/

Intelligence:
- GET /api/v1/intelligence/map/
- GET /api/v1/intelligence/dashboard/
- GET /api/v1/intelligence/dashboard/factories/{factory_id}/

Inspect the actual serializers, viewsets and response payloads before implementation.

Do not assume the fields or response structures without checking.

All endpoints must use the existing authentication and API client.

Respect the authenticated user's backend data scope.

Use server-side filtering and pagination where supported.

Do not fetch every record unnecessarily.

Use appropriate loading, empty, error and retry states.

# 12. GEOSPATIAL IMPLEMENTATION

ArcGIS Maps SDK is a central part of this product.

Create reusable map infrastructure.

Use:
- MapView.
- FeatureLayer when suitable service layers exist.
- GraphicsLayer for client-side operational graphics.
- GeoJSONLayer where appropriate.
- Feature selection and popups.
- Layer visibility controls.
- Extent navigation.
- Spatial filtering.

Choose layer types based on the actual data source.

Do not create a separate map implementation for every page.

Create reusable components for:
- Map container.
- Map toolbar.
- Layer controls.
- Feature selection.
- Feature detail panel.
- Geographic navigation.
- Map loading and error states.

Use the actual GeoJSON returned by the backend.

Respect GeoJSON coordinate ordering: longitude, latitude.

Do not fabricate geometries, coordinates, boundaries, routes or GPS positions.

Do not calculate operational catchments without explaining the method and assumptions.

The same geographic entity should have consistent styling and behaviour throughout the application.

# 13. DATA AND ANALYTICS INTEGRITY

This system uses demonstration records as well as supplied geographic data.

Never present synthetic operational records as verified live KTDA data.

Where appropriate, clearly label the environment as demonstration data.

Important distinctions:

- Green leaf collected is not necessarily the same as green leaf received at the factory.
- Farmer payment amounts are not the same as factory sales revenue.
- Green leaf weights are not the same as made tea production.
- Dispatch weight and received weight must remain distinct.
- Operational catchments derived from assignments are not necessarily official administrative boundaries.

Do not invent missing values.

Do not silently substitute zeros for unavailable information.

Do not use fabricated live GPS information.

# 14. ROLE-BASED ACCESS

The backend remains the authority for permissions.

Roles:
- HQ_ADMIN.
- FACTORY_MANAGER.
- CENTRE_CLERK.
- FARMER.

Build the modules so that the same components can be reused under different data scopes.

HQ_ADMIN:
Network-wide access.

FACTORY_MANAGER:
Assigned factory and authorised descendant records.

CENTRE_CLERK:
Assigned centre and permitted associated records.

FARMER:
Own profile and authorised own records.

Do not expose restricted information in client state.

Handle 401 and 403 responses correctly.

Do not assume that a user can access a module merely because a route exists.

# 15. CODE QUALITY

Write maintainable, readable React code.

Use:
- Reusable components.
- Clear feature boundaries.
- Shared hooks.
- Centralised API services.
- Consistent naming.
- Appropriate error boundaries.
- Responsive layouts.

Write human-quality code comments.

Comments should explain non-obvious decisions, important relationships and implementation constraints.

Avoid commenting every line.

Avoid generic AI-style comments that simply repeat what the code does.

Do not create giant components containing all business logic.

Keep data fetching, state management, rendering and spatial interactions reasonably separated.

Clean up ArcGIS event handlers and MapView resources correctly when components unmount.

Avoid unnecessary dependencies.

Do not rewrite existing working authentication or application shell code.

# 16. RESPONSIVE DESIGN

All modules must work on:

- Desktop.
- Laptop.
- Tablet.
- Mobile.

On desktop:
- Use a directory and detail-panel layout alongside the map where appropriate.
- Preserve sufficient map area.
- Use clear navigation and compact information panels.

On tablet:
- Allow panels to collapse.
- Keep map interactions accessible.

On mobile:
- Use stacked layouts.
- Make tables horizontally scrollable or provide a suitable mobile alternative.
- Keep filters usable.
- Prevent map controls from obscuring important content.

Use responsive CSS and Calcite components.

# 17. IMPLEMENTATION RULES

Implement Phase 1: FARMER INTELLIGENCE first.

Do not jump ahead and create all five modules as empty placeholders.

After implementing the farmer module:

1. Run the frontend build.
2. Fix errors.
3. Verify routing.
4. Verify API integration.
5. Verify farmer profile and centre relationships.
6. Verify role restrictions.
7. Report the actual implementation status.

Then proceed to Buying Centre Intelligence using the same architecture.

Continue progressively through Logistics, Factories and HQ.

Preserve existing routes and components.

Do not break the existing HQ shell.

Do not replace working functionality with mock data.

If an endpoint lacks a required field, identify the gap rather than inventing a value.

# 18. DEFINITION OF SUCCESS

The first implementation is successful when an authorised user can:

1. Open the farmer directory.
2. Search and filter farmers.
3. Open an individual farmer profile.
4. See their assigned buying centre.
5. Navigate to that buying centre.
6. Understand the farmer's relationship to the factory.
7. View authorised delivery history.
8. Explore the known geographic context on the map.

The architecture must make it possible to continue from farmer to centre, centre to transport, transport to factory, and factory to HQ without rebuilding the system.

The ultimate product is one connected spatial supply chain intelligence platform.

Begin by inspecting the existing project and implementing Phase 1.