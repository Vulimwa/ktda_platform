import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth.jsx'
import Icon from '../../components/Icon.jsx'
import ResourceEditor from '../../components/ResourceEditor.jsx'
import FarmerMapDirectory from './FarmerMapDirectory.jsx'
import { getFarmerSummary, listFarmers } from './farmerApi.jsx'
import { farmerRequestMessage, formatFarmerDate, formatFarmerNumber } from './farmerFormat.jsx'
import './farmer.css'

const initialFilters = {
  page: 1,
  search: '',
  status: '',
  buyingCentre: '',
  factory: '',
  ordering: 'full_name',
}

const pageSize = 100

function FarmerDirectory() {
  const { user } = useAuth()
  const isHeadOffice = user.role === 'HQ_ADMIN'
  const navigate = useNavigate()
  const location = useLocation()
  const searchRef = useRef(null)
  const statusRef = useRef(null)
  const centreRef = useRef(null)
  const factoryRef = useRef(null)
  const orderingRef = useRef(null)
  const periodRef = useRef(null)
  const [searchText, setSearchText] = useState('')
  const [filters, setFilters] = useState(initialFilters)
  const [period, setPeriod] = useState('30')
  const [attributeTableOpen, setAttributeTableOpen] = useState(false)
  const [selectedLocation, setSelectedLocation] = useState(null)
  const [listRetry, setListRetry] = useState(0)
  const [summaryRetry, setSummaryRetry] = useState(0)
  const [farmerEditor, setFarmerEditor] = useState(null)
  const [directory, setDirectory] = useState({
    farmers: [],
    count: 0,
    next: null,
    previous: null,
    loading: true,
    error: '',
  })
  const [summary, setSummary] = useState({ data: null, loading: true, error: '' })

  useEffect(() => {
    const searchInput = searchRef.current
    const statusSelect = statusRef.current
    const centreSelect = centreRef.current
    const factorySelect = factoryRef.current
    const orderingSelect = orderingRef.current
    const periodSelect = periodRef.current

    const handleSearch = (event) => {
      setSearchText(event.currentTarget.value)
      setSelectedLocation(null)
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
      setSummary((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleStatus = (event) => {
      const status = event.currentTarget.value
      setFilters((current) => ({ ...current, status, page: 1 }))
      setSelectedLocation(null)
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
      setSummary((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleCentre = (event) => {
      const buyingCentre = event.currentTarget.value
      setFilters((current) => ({ ...current, buyingCentre, page: 1 }))
      setSelectedLocation(null)
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
      setSummary((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleFactory = (event) => {
      const factory = event.currentTarget.value
      setFilters((current) => ({
        ...current,
        factory,
        buyingCentre: '',
        page: 1,
      }))
      setSelectedLocation(null)
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
      setSummary((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleOrdering = (event) => {
      const ordering = event.currentTarget.value
      setFilters((current) => ({ ...current, ordering, page: 1 }))
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
    }
    const handlePeriod = (event) => {
      setPeriod(event.currentTarget.value)
      setSelectedLocation(null)
      setSummary((current) => ({ ...current, loading: true, error: '' }))
    }

    searchInput?.addEventListener('calciteInput', handleSearch)
    statusSelect?.addEventListener('calciteSelectChange', handleStatus)
    centreSelect?.addEventListener('calciteSelectChange', handleCentre)
    factorySelect?.addEventListener('calciteSelectChange', handleFactory)
    orderingSelect?.addEventListener('calciteSelectChange', handleOrdering)
    periodSelect?.addEventListener('calciteSelectChange', handlePeriod)

    return () => {
      searchInput?.removeEventListener('calciteInput', handleSearch)
      statusSelect?.removeEventListener('calciteSelectChange', handleStatus)
      centreSelect?.removeEventListener('calciteSelectChange', handleCentre)
      factorySelect?.removeEventListener('calciteSelectChange', handleFactory)
      orderingSelect?.removeEventListener('calciteSelectChange', handleOrdering)
      periodSelect?.removeEventListener('calciteSelectChange', handlePeriod)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => (
        current.search === searchText
          ? current
          : { ...current, search: searchText, page: 1 }
      ))
    }, 250)

    return () => window.clearTimeout(timer)
  }, [searchText])

  useEffect(() => {
    const controller = new AbortController()
    listFarmers(filters, controller.signal)
      .then((response) => {
        setDirectory({
          farmers: response.results,
          count: response.count,
          next: response.next,
          previous: response.previous,
          loading: false,
          error: '',
        })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setDirectory((current) => ({
          ...current,
          loading: false,
          error: farmerRequestMessage(error),
        }))
      })

    return () => controller.abort()
  }, [filters, listRetry, navigate, location])

  useEffect(() => {
    const controller = new AbortController()
    getFarmerSummary(period, {
      search: filters.search,
      status: filters.status,
      buyingCentre: filters.buyingCentre,
      factory: filters.factory,
    }, controller.signal)
      .then((data) => setSummary({ data, loading: false, error: '' }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setSummary({ data: null, loading: false, error: farmerRequestMessage(error) })
      })

    return () => controller.abort()
  }, [
    period,
    filters.search,
    filters.status,
    filters.buyingCentre,
    filters.factory,
    summaryRetry,
    navigate,
    location,
  ])

  const pageCentres = [...new Map(
    directory.farmers
      .filter((farmer) => farmer.buying_centre_detail)
      .map((farmer) => [
        farmer.buying_centre_detail.id,
        farmer.buying_centre_detail,
      ]),
  ).values()]
  const centres = summary.data?.available_buying_centres ?? pageCentres
  const factories = summary.data?.available_factories ?? []
  const filteredCentres = factories.length && filters.factory
    ? centres.filter((centre) => (
      String(centre.factory_id ?? centre.factory?.id) === filters.factory
    ))
    : centres
  const mapLocations = useMemo(() => [
    ...(summary.data?.map?.factories ?? []),
    ...(summary.data?.map?.buying_centres ?? []),
  ], [summary.data])
  const focusLocationKey = filters.factory ? `factory:${filters.factory}` : ''
  const selectedMapLocation = selectedLocation ?? (
    filters.factory
      ? mapLocations.find(
        (mapLocation) => mapLocation.type === 'factory'
          && String(mapLocation.id) === filters.factory,
      ) ?? null
      : null
  )
  const pageCount = Math.max(1, Math.ceil(directory.count / pageSize))
  const firstItem = directory.count === 0 ? 0 : (filters.page - 1) * pageSize + 1
  const lastItem = Math.min(filters.page * pageSize, directory.count)
  const periodLabel = period === 'all' ? 'All recorded activity' : `Last ${period} days`

  function changePage(page) {
    setDirectory((current) => ({ ...current, loading: true, error: '' }))
    setFilters((current) => ({ ...current, page }))
  }

  if (isHeadOffice) {
    return (
      <>
        <FarmerMapDirectory
          attributeTableOpen={attributeTableOpen}
          centres={filteredCentres}
          directory={directory}
          factories={factories}
          filters={filters}
          firstItem={firstItem}
          focusLocationKey={focusLocationKey}
          lastItem={lastItem}
          mapLocations={mapLocations}
          onChangePage={changePage}
          onCreateFarmer={() => setFarmerEditor({ mode: 'create', record: null })}
          onRetryDirectory={() => {
            setDirectory((current) => ({ ...current, loading: true, error: '' }))
            setListRetry((retry) => retry + 1)
          }}
          onRetrySummary={() => {
            setSummary((current) => ({ ...current, loading: true, error: '' }))
            setSummaryRetry((retry) => retry + 1)
          }}
          onSelectLocation={setSelectedLocation}
          onToggleTable={() => setAttributeTableOpen((open) => !open)}
          orderingRef={orderingRef}
          pageCount={pageCount}
          period={period}
          periodLabel={periodLabel}
          periodRef={periodRef}
          searchRef={searchRef}
          searchText={searchText}
          selectedLocation={selectedMapLocation}
          statusRef={statusRef}
          summary={summary}
          factoryRef={factoryRef}
          centreRef={centreRef}
        />
        {farmerEditor && (
          <ResourceEditor
            canWrite
            endpoint="/api/v1/farmers/farmers/"
            mode={farmerEditor.mode}
            onClose={() => setFarmerEditor(null)}
            onSaved={() => {
              setFarmerEditor(null)
              setListRetry((retry) => retry + 1)
              setSummaryRetry((retry) => retry + 1)
            }}
            title="farmer"
          />
        )}
      </>
    )
  }

  return (
    <>
    <section className="farmer-workspace" aria-labelledby="farmer-page-title">
      <header className="farmer-page-heading">
        <div>
          <p className="eyebrow">Operational intelligence</p>
          <h1 id="farmer-page-title">Farmer directory</h1>
          <p>Explore farmers and their verified connections to centres and factories.</p>
        </div>
        {['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK'].includes(user.role) && (
          <calcite-button
            onClick={() => setFarmerEditor({ mode: 'create', record: null })}
            scale="s"
          >Register farmer</calcite-button>
        )}
        <label className="farmer-period-field">
          <span>Activity period</span>
          <calcite-select ref={periodRef} value={period} scale="m">
            <calcite-option value="7">Last 7 days</calcite-option>
            <calcite-option value="30">Last 30 days</calcite-option>
            <calcite-option value="90">Last 90 days</calcite-option>
            <calcite-option value="all">All recorded activity</calcite-option>
          </calcite-select>
        </label>
      </header>

      <calcite-alert open kind="info" icon>
        <span>
          Farmer coordinates are not part of the current data model. Profiles use the
          assigned buying centre as the known spatial reference.
        </span>
      </calcite-alert>

      {summary.error && (
        <calcite-alert open kind="warning" icon>
          <span>{summary.error} Farmer records remain available; summary values are unavailable.</span>
          <calcite-button
            slot="actions-end"
            appearance="transparent"
            scale="s"
            onClick={() => {
              setSummary({ data: null, loading: true, error: '' })
              setSummaryRetry((retry) => retry + 1)
            }}
          >
            Retry summary
          </calcite-button>
        </calcite-alert>
      )}

      <div className="farmer-metrics" aria-label="Scoped farmer indicators">
        <MetricCard label="Registered farmers" value={summary.data?.total_farmers} loading={summary.loading} />
        <MetricCard label="Active farmers" value={summary.data?.active_farmers} loading={summary.loading} />
        <MetricCard label="Centres represented" value={summary.data?.buying_centres_represented} loading={summary.loading} />
        <MetricCard label={`Farmers with collections · ${periodLabel}`} value={summary.data?.farmers_with_collection_activity} loading={summary.loading} />
        <MetricCard
          label={`Green leaf · ${periodLabel}`}
          value={summary.data?.green_leaf_kg}
          suffix="kg"
          precision={3}
          loading={summary.loading}
        />
      </div>

      <section className="farmer-directory-panel" aria-labelledby="farmer-directory-title">
        <div className="farmer-panel-heading">
          <div>
            <p className="eyebrow">Scoped records</p>
            <h2 id="farmer-directory-title">Farmers</h2>
          </div>
          <span className="farmer-result-count">
            {directory.count.toLocaleString('en-KE')} records
          </span>
        </div>

        <div className="farmer-filters">
          <label className="farmer-filter farmer-filter-search">
            <span>Search farmers</span>
            <calcite-input
              ref={searchRef}
              aria-label="Search farmer number, name, centre or county"
              placeholder="Name, farmer number, centre or county"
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
            <calcite-select
              ref={factoryRef}
              value={filters.factory}
            >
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
              {filteredCentres.map((centre) => (
                <calcite-option key={centre.id} value={centre.id}>
                  {centre.name}
                </calcite-option>
              ))}
            </calcite-select>
          </label>
          <label className="farmer-filter">
            <span>Sort by</span>
            <calcite-select ref={orderingRef} value={filters.ordering}>
              <calcite-option value="full_name">Farmer name</calcite-option>
              <calcite-option value="farmer_number">Farmer number</calcite-option>
              <calcite-option value="registration_date">Registration date</calcite-option>
              <calcite-option value="status">Status</calcite-option>
            </calcite-select>
          </label>
        </div>

        {directory.error && (
          <calcite-alert open kind="danger" icon>
            <span>{directory.error}</span>
            <calcite-button
              slot="actions-end"
              appearance="transparent"
              scale="s"
              onClick={() => {
                setDirectory((current) => ({ ...current, loading: true, error: '' }))
                setListRetry((retry) => retry + 1)
              }}
            >
              Retry
            </calcite-button>
          </calcite-alert>
        )}

        {directory.loading ? (
          <div className="farmer-loading-state">
            <calcite-loader active label="Loading farmers" />
          </div>
        ) : directory.error ? null : directory.farmers.length === 0 ? (
          <div className="farmer-empty-state">
            <Icon name="search" scale="l" />
            <h3>No farmers match these filters</h3>
            <p>Change the search or status filter and try again.</p>
          </div>
        ) : (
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
                  onClick={() => changePage(filters.page - 1)}
                >
                  Previous
                </calcite-button>
                <span>Page {filters.page} of {pageCount}</span>
                <calcite-button
                  appearance="outline"
                  scale="s"
                  disabled={!directory.next || directory.loading}
                  onClick={() => changePage(filters.page + 1)}
                >
                  Next
                </calcite-button>
              </div>
            </footer>
          </>
        )}
      </section>
    </section>
    {farmerEditor && (
      <ResourceEditor
        canWrite
        endpoint="/api/v1/farmers/farmers/"
        mode={farmerEditor.mode}
        onClose={() => setFarmerEditor(null)}
        onSaved={() => {
          setFarmerEditor(null)
          setListRetry((retry) => retry + 1)
          setSummaryRetry((retry) => retry + 1)
        }}
        title="farmer"
      />
    )}
    </>
  )
}

function MetricCard({ label, value, suffix = '', precision = 0, loading }) {
  const displayedValue = loading
    ? '…'
    : value === null || value === undefined
      ? 'Unavailable'
      : `${formatFarmerNumber(value, precision)}${suffix ? ` ${suffix}` : ''}`

  return (
    <article className="farmer-metric-card">
      <span>{label}</span>
      <strong>{displayedValue}</strong>
    </article>
  )
}

export default FarmerDirectory
