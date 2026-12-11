import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/Icon.jsx'
import { formatFarmerDate, formatFarmerNumber } from './farmerFormat.jsx'
import './farmer.css'

const OperationalMap = lazy(() => import('../../maps/OperationalMap.jsx'))

function FarmerMapDirectory({
  directory,
  filters,
  factories,
  centres,
  searchText,
  period,
  periodLabel,
  summary,
  mapLocations,
  focusLocationKey,
  selectedLocation,
  attributeTableOpen,
  searchRef,
  statusRef,
  factoryRef,
  centreRef,
  orderingRef,
  periodRef,
  pageCount,
  firstItem,
  lastItem,
  onSelectLocation,
  onToggleTable,
  onChangePage,
  onCreateFarmer,
  onRetryDirectory,
  onRetrySummary,
}) {
  const controls = (
    <div className="farmer-filters farmer-map-filters" aria-label="Global farmer filters">
      <label className="farmer-filter farmer-filter-search">
        <span>Search</span>
        <calcite-input
          ref={searchRef}
          aria-label="Search farmer number, name, centre, factory or county"
          placeholder="Farmer, centre, factory or county"
          value={searchText}
          clearable
        />
      </label>
      <label className="farmer-filter">
        <span>Status</span>
        <calcite-select ref={statusRef} value={filters.status}>
          <calcite-option value="">All statuses</calcite-option>
          <calcite-option value="active">Active</calcite-option>
          <calcite-option value="inactive">Inactive</calcite-option>
        </calcite-select>
      </label>
      <label className="farmer-filter">
        <span>Factory</span>
        <calcite-select ref={factoryRef} value={filters.factory}>
          <calcite-option value="">All factories</calcite-option>
          {factories.map((factory) => (
            <calcite-option key={factory.id} value={factory.id}>
              {factory.name}
            </calcite-option>
          ))}
        </calcite-select>
      </label>
      <label className="farmer-filter">
        <span>Buying centre</span>
        <calcite-select ref={centreRef} value={filters.buyingCentre}>
          <calcite-option value="">All centres</calcite-option>
          {centres.map((centre) => (
            <calcite-option key={centre.id} value={centre.id}>
              {centre.name}
            </calcite-option>
          ))}
        </calcite-select>
      </label>
      <label className="farmer-filter">
        <span>Activity period</span>
        <calcite-select ref={periodRef} value={period}>
          <calcite-option value="7">Last 7 days</calcite-option>
          <calcite-option value="30">Last 30 days</calcite-option>
          <calcite-option value="90">Last 90 days</calcite-option>
          <calcite-option value="all">All recorded activity</calcite-option>
        </calcite-select>
      </label>
      <label className="farmer-filter">
        <span>Table sort</span>
        <calcite-select ref={orderingRef} value={filters.ordering}>
          <calcite-option value="full_name">Farmer name</calcite-option>
          <calcite-option value="farmer_number">Farmer number</calcite-option>
          <calcite-option value="registration_date">Registration date</calcite-option>
          <calcite-option value="status">Status</calcite-option>
        </calcite-select>
      </label>
    </div>
  )

  const metrics = (
    <div className="farmer-map-metrics" aria-label="Filtered farmer indicators">
      <Metric label="Farmers" value={summary.data?.total_farmers} loading={summary.loading} />
      <Metric label="Active" value={summary.data?.active_farmers} loading={summary.loading} />
      <Metric label="Centres" value={summary.data?.buying_centres_represented} loading={summary.loading} />
      <Metric
        label={`Collecting · ${periodLabel}`}
        value={summary.data?.farmers_with_collection_activity}
        loading={summary.loading}
      />
      <Metric
        label={`Green leaf · ${periodLabel}`}
        value={summary.data?.green_leaf_kg}
        suffix="kg"
        precision={3}
        loading={summary.loading}
      />
    </div>
  )

  return (
    <section className="farmer-workspace farmer-workspace-hq" aria-label="HQ farmer map">
      <div className="farmer-hq-map-view">
        <Suspense fallback={
          <div className="farmer-hq-map-loading">
            <calcite-loader active label="Loading the network map" />
          </div>
        }>
          <OperationalMap
            alwaysRenderMap
            className="farmer-hq-map-canvas"
            emptyMessage="No mapped factories or buying centres match these filters."
            focusLocationKey={focusLocationKey}
            locations={mapLocations}
            mapClassName="farmer-hq-map-surface"
            onLocationSelected={onSelectLocation}
            showMapTools
          />
        </Suspense>

        <header className="farmer-hq-map-heading">
          <p className="eyebrow">Head office · network intelligence</p>
          <h1>Farmers in context</h1>
          <p>Explore how farmers connect through buying centres to factories.</p>
          <calcite-button onClick={onCreateFarmer} scale="s">Register farmer</calcite-button>
        </header>

        <div className="farmer-hq-filter-panel">
          {controls}
        </div>

        {metrics}

        <div className="farmer-map-legend" aria-label="Map legend">
          <span>
            <i className="farmer-map-dot farmer-map-dot-factory" />
            Factories
          </span>
          <span>
            <i className="farmer-map-dot farmer-map-dot-centre" />
            Buying centres
          </span>
        </div>

        {(summary.error || directory.error) && (
          <div className="farmer-map-alerts">
            {summary.error && (
              <calcite-alert open kind="warning" icon>
                <span>{summary.error} Map statistics are unavailable.</span>
                <calcite-button
                  slot="actions-end"
                  appearance="transparent"
                  scale="s"
                  onClick={onRetrySummary}
                >
                  Retry
                </calcite-button>
              </calcite-alert>
            )}
            {directory.error && (
              <calcite-alert open kind="danger" icon>
                <span>{directory.error}</span>
                <calcite-button
                  slot="actions-end"
                  appearance="transparent"
                  scale="s"
                  onClick={onRetryDirectory}
                >
                  Retry
                </calcite-button>
              </calcite-alert>
            )}
          </div>
        )}

        {summary.loading && (
          <calcite-loader className="farmer-map-updating" active label="Updating filtered map" />
        )}

        {selectedLocation && (
          <LocationDetails location={selectedLocation} onClose={() => onSelectLocation(null)} />
        )}

        {!attributeTableOpen && (
          <button
            aria-label="Open farmer attribute table"
            aria-controls="farmer-map-attribute-table"
            aria-expanded="false"
            className="farmer-attribute-toggle"
            onClick={onToggleTable}
            type="button"
          >
            <Icon name="table" scale="s" />
            Farmer table
            <span>{directory.count.toLocaleString('en-KE')}</span>
          </button>
        )}

        {attributeTableOpen && (
          <section
            className="farmer-attribute-dock"
            id="farmer-map-attribute-table"
            aria-label="Farmer attribute table"
          >
            <header>
              <div>
                <p className="eyebrow">Filtered records</p>
                <h2>Farmers <span>{directory.count.toLocaleString('en-KE')}</span></h2>
              </div>
              <button
                aria-label="Close attribute table"
                className="farmer-attribute-close"
                onClick={onToggleTable}
                type="button"
              >
                <Icon name="x" scale="s" />
              </button>
            </header>
            <TableResults
              directory={directory}
              filters={filters}
              firstItem={firstItem}
              lastItem={lastItem}
              onChangePage={onChangePage}
              pageCount={pageCount}
            />
          </section>
        )}
      </div>
    </section>
  )
}

function TableResults({ directory, filters, firstItem, lastItem, pageCount, onChangePage }) {
  if (directory.loading) {
    return (
      <div className="farmer-loading-state">
        <calcite-loader active label="Loading farmers" />
      </div>
    )
  }

  if (directory.error) return null

  if (directory.farmers.length === 0) {
    return (
      <div className="farmer-empty-state">
        <Icon name="search" scale="l" />
        <h3>No farmers match these filters</h3>
        <p>Change the search or status filter and try again.</p>
      </div>
    )
  }

  return (
    <>
      <div className="farmer-table-scroll">
        <table className="farmer-table">
          <thead>
            <tr>
              <th scope="col">Farmer</th>
              <th scope="col">Buying centre</th>
              <th scope="col">Factory</th>
              <th scope="col">Registered</th>
              <th scope="col">Status</th>
              <th scope="col"><span className="visually-hidden">Profile</span></th>
            </tr>
          </thead>
          <tbody>
            {directory.farmers.map((farmer) => (
              <tr key={farmer.id}>
                <td>
                  <Link className="farmer-table-link" to={`/workspace/farmers/${farmer.id}`}>
                    <strong>{farmer.full_name}</strong>
                    <span>{farmer.farmer_number}</span>
                  </Link>
                </td>
                <td>
                  {farmer.buying_centre_detail?.name || 'Unavailable'}
                  <span className="farmer-table-secondary">
                    {farmer.buying_centre_detail?.county_name || farmer.county_name || 'County unavailable'}
                  </span>
                </td>
                <td>{farmer.buying_centre_detail?.factory?.name || 'Unavailable'}</td>
                <td>{formatFarmerDate(farmer.registration_date)}</td>
                <td>
                  <span className={`farmer-status farmer-status-${farmer.status}`}>
                    {farmer.status || 'Unavailable'}
                  </span>
                </td>
                <td>
                  <Link className="farmer-open-link" to={`/workspace/farmers/${farmer.id}`}>
                    View profile <Icon name="arrow-right" scale="s" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <footer className="farmer-pagination">
        <span>
          Showing {firstItem.toLocaleString('en-KE')}–{lastItem.toLocaleString('en-KE')}
          {' '}of {directory.count.toLocaleString('en-KE')}
        </span>
        <div>
          <calcite-button
            appearance="outline"
            scale="s"
            disabled={!directory.previous || directory.loading}
            onClick={() => onChangePage(filters.page - 1)}
          >
            Previous
          </calcite-button>
          <span>Page {filters.page} of {pageCount}</span>
          <calcite-button
            appearance="outline"
            scale="s"
            disabled={!directory.next || directory.loading}
            onClick={() => onChangePage(filters.page + 1)}
          >
            Next
          </calcite-button>
        </div>
      </footer>
    </>
  )
}

function Metric({ label, value, suffix = '', precision = 0, loading }) {
  const displayedValue = loading
    ? '…'
    : value === null || value === undefined
      ? 'Unavailable'
      : `${formatFarmerNumber(value, precision)}${suffix ? ` ${suffix}` : ''}`

  return (
    <article>
      <span>{label}</span>
      <strong>{displayedValue}</strong>
    </article>
  )
}

function LocationDetails({ location, onClose }) {
  const isFactory = location.type === 'factory'
  const centres = location.buying_centres ?? []

  return (
    <aside className="farmer-map-location-details" aria-label={`${location.name} map details`}>
      <button
        aria-label="Close location details"
        className="farmer-map-details-close"
        onClick={onClose}
        type="button"
      >
        <Icon name="x" scale="s" />
      </button>
      <p className="eyebrow">{isFactory ? 'Tea factory' : 'Buying centre'} · {location.county}</p>
      <h2>{location.name}</h2>
      <span className="farmer-map-location-code">{location.code}</span>
      <dl>
        <div><dt>Connected farmers</dt><dd>{formatFarmerNumber(location.farmer_count)}</dd></div>
        <div><dt>Active farmers</dt><dd>{formatFarmerNumber(location.active_farmers)}</dd></div>
        {isFactory && (
          <div><dt>Buying centres</dt><dd>{formatFarmerNumber(location.buying_centre_count)}</dd></div>
        )}
        <div><dt>Farmers with collections</dt><dd>{formatFarmerNumber(location.farmers_with_collection_activity)}</dd></div>
        <div><dt>Deliveries</dt><dd>{formatFarmerNumber(location.collection_count)}</dd></div>
        <div><dt>Green leaf</dt><dd>{formatFarmerNumber(location.green_leaf_kg, 3)} kg</dd></div>
      </dl>
      {isFactory && centres.length > 0 && (
        <div className="farmer-map-connected-centres">
          <strong>Connected buying centres</strong>
          <ul>
            {centres.slice(0, 6).map((centre) => (
              <li key={centre.id}>
                {centre.name}
                <span>
                  {formatFarmerNumber(centre.farmer_count)}{' '}
                  {centre.farmer_count === 1 ? 'farmer' : 'farmers'}
                </span>
              </li>
            ))}
          </ul>
          {centres.length > 6 && <p>And {centres.length - 6} more centres on the map.</p>}
        </div>
      )}
      {!isFactory && location.factory_name && (
        <p className="farmer-map-parent-factory">Supplied to {location.factory_name}</p>
      )}
    </aside>
  )
}

export default FarmerMapDirectory
