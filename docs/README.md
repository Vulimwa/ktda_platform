# KSSCIP project documentation

> Everything happens somewhere. These guides explain how KSSCIP connects
> operational tea-supply records to the places and relationships behind them.

KSSCIP is being built feature by feature. These documents describe the project's
motivation, intended outcomes, technical foundation and known limits; they
distinguish implemented behavior from the longer-term proposal.

The original business proposal and database design have been rewritten as
maintainable Markdown. The [root README](../README.md) introduces the project
and provides local setup instructions.

## Guides

- [Business requirements](business-requirements.md) explains the inspiration,
  problem, proposed solution, users, feature scope and future direction.
- [Data model](data-model.md) describes the Django domain apps and their
  relationships, spatial fields and data provenance.
- [Architecture and security](architecture-and-security.md) covers the request
  path, API groups, session authentication, data scopes and known limits.
- [Development guide](developmentguide.md) gives local environment, coding and
  validation guidance.

Component-specific instructions live in the
[backend README](../backend/ktda_platform/README.md) and
[frontend README](../frontend/ktda_frontend/README.md).

## Reading the proposal accurately

The business requirements include both the current foundation and longer-term
ideas such as GPS tracking, EWS/SAP integration, route optimization,
notifications, forecasting and anomaly detection. Those are not claims about
features currently available in this repository. Read requirements alongside
the current product boundary in the
[architecture guide](architecture-and-security.md).
