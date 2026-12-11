import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth.jsx'
import Icon from '../../components/Icon.jsx'
import ResourceEditor from '../../components/ResourceEditor.jsx'
import {
  centreRequestMessage,
  getBuyingCentreSummary,
  getSpatialNetwork,
  listBuyingCentres,
  listCounties,
  listFactories,
} from './centreApi.jsx'
import { formatCentreCoordinates } from './centreFormat.jsx'
import { formatFarmerNumber } from '../farmers/farmerFormat.jsx'
import './centre.css'

const OperationalMap = lazy(() => import('../../maps/OperationalMap.jsx'))

const initialFilters = {
  page: 1,
  search: '',
  county: '',
  factory: '',
  status: '',
  ordering: 'name',
}
const periodChoices = ['30', '90', 'all']

function BuyingCentreDirectory() {
  const { user } = useAuth()
  const isHeadOffice = user.role === 'HQ_ADMIN'
  const navigate = useNavigate()
  const location = useLocation()
  const searchRef = useRef(null)
  const countyRef = useRef(null)
  const factoryRef = useRef(null)
  const statusRef = useRef(null)
  const orderingRef = useRef(null)
  const periodRef = useRef(null)
  const [searchText, setSearchText] = useState('')
  const [filters, setFilters] = useState(initialFilters)
  const [period, setPeriod] = useState('30')
  const [attributeTableOpen, setAttributeTableOpen] = useState(false)
  const [factoryDistributionOpen, setFactoryDistributionOpen] = useState(false)
  const [selectedLocation, setSelectedLocation] = useState(null)
  const [directory, setDirectory] = useState({
    results: [],
    count: 0,
    next: null,
    previous: null,
    loading: true,
    error: '',
  })
  const [summary, setSummary] = useState({ data: null, loading: true, error: '' })
  const [counties, setCounties] = useState({ results: [], error: '' })
  const [factories, setFactories] = useState({ results: [], error: '' })
  const [network, setNetwork] = useState({ data: null, loading: true, error: '' })
  const [retry, setRetry] = useState({ directory: 0, summary: 0, network: 0 })
  const [centreEditor, setCentreEditor] = useState(null)
  const canManageCentres = ['HQ_ADMIN', 'FACTORY_MANAGER'].includes(user.role)
  const canCreateCentres = user.role === 'HQ_ADMIN'
  const canEditCentreOperations = [
    'HQ_ADMIN',
    'FACTORY_MANAGER',
    'CENTRE_CLERK',
  ].includes(user.role)

  useEffect(() => {
    const handleSearch = (event) => {
      setSearchText(event.currentTarget.value)
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleCounty = (event) => {
      const county = event.currentTarget.value
      setFilters((current) => ({
        ...current,
        county,
        page: 1,
      }))
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleFactory = (event) => {
      const factory = event.currentTarget.value
      setFilters((current) => ({
        ...current,
        factory,
        page: 1,
      }))
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleStatus = (event) => {
      const status = event.currentTarget.value
      setFilters((current) => ({
        ...current,
        status,
        page: 1,
      }))
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
    }
    const handleOrdering = (event) => {
      const ordering = event.currentTarget.value
      setFilters((current) => ({
        ...current,
        ordering,
        page: 1,
      }))
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
    }
    const handlePeriod = (event) => {
      setPeriod(event.currentTarget.value)
      setDirectory((current) => ({ ...current, loading: true, error: '' }))
      setSummary((current) => ({ ...current, loading: true, error: '' }))
      setNetwork((current) => ({ ...current, loading: true, error: '' }))
    }

    const refsAndHandlers = [
      [searchRef.current, 'calciteInput', handleSearch],
      [countyRef.current, 'calciteSelectChange', handleCounty],
      [factoryRef.current, 'calciteSelectChange', handleFactory],
      [statusRef.current, 'calciteSelectChange', handleStatus],
      [orderingRef.current, 'calciteSelectChange', handleOrdering],
      [periodRef.current, 'calciteSelectChange', handlePeriod],
    ]
    refsAndHandlers.forEach(([element, eventName, handler]) => {
      element?.addEventListener(eventName, handler)
    })
    return () => {
      refsAndHandlers.forEach(([element, eventName, handler]) => {
        element?.removeEventListener(eventName, handler)
      })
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
    listBuyingCentres({ ...filters, period }, controller.signal)
      .then((data) => {
        setDirectory({ ...data, loading: false, error: '' })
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
          error: centreRequestMessage(error),
        }))
      })
    return () => controller.abort()
  }, [filters, period, retry.directory, navigate, location])

  useEffect(() => {
    const controller = new AbortController()
    getBuyingCentreSummary({
      search: filters.search,
      county: filters.county,
      factory: filters.factory,
      status: filters.status,
      period,
    }, controller.signal)
      .then((data) => setSummary({ data, loading: false, error: '' }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setSummary({
          data: null,
          loading: false,
          error: centreRequestMessage(error),
        })
      })
    return () => controller.abort()
  }, [
    filters.search,
    filters.county,
    filters.factory,
    filters.status,
    period,
    retry.summary,
    navigate,
    location,
  ])

  useEffect(() => {
    const controller = new AbortController()
    listCounties(controller.signal)
      .then((data) => setCounties({ results: data.results ?? [], error: '' }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setCounties({ results: [], error: centreRequestMessage(error) })
        }
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    listFactories(controller.signal)
      .then((data) => setFactories({ results: data.results ?? [], error: '' }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setFactories({ results: [], error: centreRequestMessage(error) })
        }
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getSpatialNetwork(controller.signal, period)
      .then((data) => setNetwork({ data, loading: false, error: '' }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setNetwork({
          data: null,
          loading: false,
          error: centreRequestMessage(error),
        })
      })
    return () => controller.abort()
  }, [period, retry.network, navigate, location])

  const periodLabel = period === 'all' ? 'All recorded activity' : `Last ${period} days`
  const mapLocations = useMemo(() => {
    const features = network.data?.features ?? []
    const query = filters.search.trim().toLocaleLowerCase()
    return features
      .filter((feature) => {
        const properties = feature.properties ?? {}
        const type = properties.type
        if (!['buying_centre', 'factory'].includes(type)) return false
        if (filters.factory) {
          if (type === 'factory' && String(properties.id) !== filters.factory) return false
          if (type === 'buying_centre' && String(properties.factory_id) !== filters.factory) return false
        }
        if (filters.county && String(properties.county_id ?? '') !== filters.county) {
          const countyName = (properties.county ?? '').toLocaleLowerCase()
          const selectedCounty = counties.results.find(
            (county) => String(county.id) === filters.county,
          )
          if (countyName !== selectedCounty?.name?.toLocaleLowerCase()) return false
        }
        if (filters.status && properties.status !== filters.status) return false
        if (
          query
          && !`${properties.name ?? ''} ${properties.code ?? ''} ${properties.county ?? ''} ${properties.factory_name ?? ''}`
            .toLocaleLowerCase()
            .includes(query)
        ) return false
        return true
      })
      .map((feature) => {
        const properties = feature.properties ?? {}
        const type = properties.type
        return {
          id: properties.id,
          name: properties.name,
          code: properties.code,
          county: properties.county,
          status: properties.status,
          factory_id: properties.factory_id,
          factory_name: properties.factory_name,
          farmer_count: properties.farmer_count,
          active_farmers: properties.active_farmers,
          collection_count: properties.collection_count,
          farmers_with_collection_activity: properties.farmers_with_collection_activity,
          green_leaf_kg: properties.green_leaf_kg,
          collection_period_label: periodLabel,
          buying_centre_count: properties.buying_centre_count,
          type,
          module: type === 'buying_centre' ? 'centres' : 'factories',
          kind: type === 'buying_centre' ? 'Buying centre' : 'Factory',
          geometry: feature.geometry,
        }
      })
  }, [network.data, filters, counties.results, periodLabel])

  const pageCount = Math.max(1, Math.ceil(directory.count / 100))
  const firstItem = directory.count === 0 ? 0 : (filters.page - 1) * 100 + 1
  const lastItem = Math.min(filters.page * 100, directory.count)
  const selectedMapLocation = selectedLocation
    ? mapLocations.find(
      (locationDetails) => (
        locationDetails.type === selectedLocation.type
        && String(locationDetails.id) === String(selectedLocation.id)
      ),
    ) ?? null
    : null

  function changePage(page) {
    setDirectory((current) => ({ ...current, loading: true, error: '' }))
    setFilters((current) => ({ ...current, page }))
  }

  function selectLocation(locationDetails) {
    if (locationDetails.type === 'buying_centre') {
      navigate(`/workspace/centres/${locationDetails.id}`)
    } else {
      navigate(`/workspace/factories?factory=${encodeURIComponent(locationDetails.id)}`)
    }
  }

  if (isHeadOffice) {
    return (
      <>
        <HeadOfficeCentreMap
          attributeTableOpen={attributeTableOpen}
          factoryDistributionOpen={factoryDistributionOpen}
          counties={counties.results}
          directory={directory}
          factories={factories.results}
          filters={filters}
          firstItem={firstItem}
          lastItem={lastItem}
          mapLocations={mapLocations}
          network={network}
          onChangePage={changePage}
          onCreateCentre={() => setCentreEditor({ mode: 'create', record: null })}
          onRetryDirectory={() => {
            setDirectory((current) => ({ ...current, loading: true, error: '' }))
            setRetry((current) => ({ ...current, directory: current.directory + 1 }))
          }}
          onRetryNetwork={() => {
            setNetwork((current) => ({ ...current, loading: true, error: '' }))
            setRetry((current) => ({ ...current, network: current.network + 1 }))
          }}
          onRetrySummary={() => {
            setSummary((current) => ({ ...current, loading: true, error: '' }))
            setRetry((current) => ({ ...current, summary: current.summary + 1 }))
          }}
          onSelectLocation={setSelectedLocation}
          onToggleTable={() => setAttributeTableOpen((open) => !open)}
          onToggleFactoryDistribution={() => setFactoryDistributionOpen((open) => !open)}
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
          countyRef={countyRef}
          factoryRef={factoryRef}
        />
        {centreEditor && (
          <ResourceEditor
            canWrite
            endpoint="/api/v1/geography/buying-centres/"
            mode={centreEditor.mode}
            onClose={() => setCentreEditor(null)}
            onSaved={() => {
              setCentreEditor(null)
              setRetry((current) => ({
                directory: current.directory + 1,
                summary: current.summary + 1,
                network: current.network + 1,
              }))
            }}
            title="buying centre"
          />
        )}
      </>
    )
  }

  return (
    <>
    <section className="centre-workspace" aria-labelledby="centres-page-title">
      <header className="centre-page-heading">
        <div>
          <p className="eyebrow">Operational intelligence</p>
          <h1 id="centres-page-title">Buying centres</h1>
          <p>Explore each centre's location, farmer network, collections and destination factory.</p>
        </div>
        <div className="resource-row-actions">
          {canCreateCentres && (
            <calcite-button
              onClick={() => setCentreEditor({ mode: 'create', record: null })}
              scale="s"
            >Create buying centre</calcite-button>
          )}
          <label className="centre-period-field">
            <span>Activity period</span>
            <calcite-select ref={periodRef} value={period} scale="m">
              {periodChoices.map((choice) => (
                <calcite-option key={choice} value={choice}>
                  {choice === 'all' ? 'All recorded activity' : `Last ${choice} days`}
                </calcite-option>
              ))}
            </calcite-select>
          </label>
        </div>
      </header>

      <calcite-alert open kind="info" icon>
        <span slot="message">
          Demonstration data may be synthetic. Review each record's source and verification
          status before treating it as confirmed operational activity.
        </span>
      </calcite-alert>

      {summary.error && (
        <calcite-alert open kind="warning" icon>
          <span slot="message">{summary.error} Directory records remain available; summary values are unavailable.</span>
          <calcite-button
            slot="actions-end"
            appearance="transparent"
            scale="s"
            onClick={() => {
              setSummary((current) => ({ ...current, loading: true, error: '' }))
              setRetry((current) => ({ ...current, summary: current.summary + 1 }))
            }}
          >
            Retry summary
          </calcite-button>
        </calcite-alert>
      )}

      <div className="centre-metrics" aria-label="Buying centre indicators">
        <Metric label="Buying centres" value={summary.data?.total_centres} loading={summary.loading} />
        <Metric label="Active centres" value={summary.data?.active_centres} loading={summary.loading} />
        <Metric label="Associated farmers" value={summary.data?.associated_farmers} loading={summary.loading} />
        <Metric label={`Collection activity · ${periodLabel}`} value={summary.data?.collection_record_count} loading={summary.loading} />
        <Metric
          label={`Green leaf collected · ${periodLabel}`}
          value={summary.data?.green_leaf_collected_kg}
          suffix="kg"
          precision={3}
          loading={summary.loading}
        />
        <Metric
          label={`Dispatched · ${periodLabel}`}
          value={summary.data?.green_leaf_dispatched_kg}
          suffix="kg"
          precision={3}
          loading={summary.loading}
        />
        <Metric
          label={`Factory received · ${periodLabel}`}
          value={summary.data?.green_leaf_received_kg}
          suffix="kg"
          precision={3}
          loading={summary.loading}
        />
      </div>

      {summary.data?.unallocated_trip_count > 0 && (
        <calcite-alert open kind="warning" icon>
          <span slot="message">
            {summary.data.unallocated_trip_count} trip(s) include more than one buying centre.
            Their factory receipt weights are not assigned to individual centres.
          </span>
        </calcite-alert>
      )}
      {summary.data?.receipt_access === false && (
        <calcite-alert open kind="info" icon>
          <span slot="message">Factory dispatch and receipt values are restricted for this role.</span>
        </calcite-alert>
      )}
      {summary.data?.centres_without_collection_records > 0 && (
        <div className="centre-activity-note">
          <Icon name="information" scale="s" />
          <span slot="message">
            {summary.data.centres_without_collection_records} centre(s) have no recorded
            collection in {period === 'all' ? 'the selected history' : `the last ${period} days`}.
            This reports missing activity records; it does not imply a delay.
          </span>
        </div>
      )}

      <section className="centre-network-panel" aria-label="Buying centre spatial network">
        <div className="centre-section-heading">
          <div>
            <p className="eyebrow">Spatial network</p>
            <h2>Centres and destination factories</h2>
          </div>
          <span>{mapLocations.filter((item) => item.type === 'buying_centre').length} centres mapped</span>
        </div>
        {network.error ? (
          <calcite-alert open kind="danger" icon>
            <span slot="message">{network.error}</span>
            <calcite-button
              slot="actions-end"
              appearance="transparent"
              scale="s"
              onClick={() => {
                setNetwork((current) => ({ ...current, loading: true, error: '' }))
                setRetry((current) => ({ ...current, network: current.network + 1 }))
              }}
            >
              Retry map
            </calcite-button>
          </calcite-alert>
        ) : (
          <Suspense fallback={<div className="centre-map-loading"><calcite-loader active label="Loading map components" /></div>}>
            <OperationalMap
              locations={mapLocations}
              onLocationSelected={selectLocation}
              showMapTools
              emptyMessage="No mapped centres or factories match these filters."
              className="centre-network-map"
              mapClassName="centre-network-map-canvas"
            />
          </Suspense>
        )}
        {network.loading && <div className="centre-map-loading"><calcite-loader active label="Loading spatial network" /></div>}
      </section>

      <section className="centre-directory-panel" aria-labelledby="centre-directory-title">
        <div className="centre-section-heading">
          <div>
            <p className="eyebrow">Scoped records</p>
            <h2 id="centre-directory-title">Centre directory</h2>
          </div>
          <span>{directory.count.toLocaleString('en-KE')} records</span>
        </div>

        <div className="centre-filters">
          <label>
            <span>Search centres</span>
            <calcite-input
              ref={searchRef}
              aria-label="Search buying centre name or identifier"
              placeholder="Name or centre ID"
              value={searchText}
              clearable
            />
          </label>
          <label>
            <span>County</span>
            <calcite-select ref={countyRef} value={filters.county}>
              <calcite-option value="">All counties</calcite-option>
              {counties.results.map((county) => (
                <calcite-option key={county.id} value={county.id}>{county.name}</calcite-option>
              ))}
            </calcite-select>
          </label>
          <label>
            <span>Destination factory</span>
            <calcite-select ref={factoryRef} value={filters.factory}>
              <calcite-option value="">All factories</calcite-option>
              {factories.results.map((factory) => (
                <calcite-option key={factory.id} value={factory.id}>{factory.name}</calcite-option>
              ))}
            </calcite-select>
          </label>
          <label>
            <span>Status</span>
            <calcite-select ref={statusRef} value={filters.status}>
              <calcite-option value="">All statuses</calcite-option>
              <calcite-option value="active">Active</calcite-option>
              <calcite-option value="inactive">Inactive</calcite-option>
            </calcite-select>
          </label>
          <label>
            <span>Sort by</span>
            <calcite-select ref={orderingRef} value={filters.ordering}>
              <calcite-option value="name">Name</calcite-option>
              <calcite-option value="-farmer_count">Farmer count</calcite-option>
              <calcite-option value="-green_leaf_collected_kg">Collection volume</calcite-option>
            </calcite-select>
          </label>
        </div>

        {counties.error && <p className="centre-data-note">County filters are unavailable: {counties.error}</p>}
        {factories.error && <p className="centre-data-note">Factory filters are unavailable: {factories.error}</p>}

        {directory.error && (
          <calcite-alert open kind="danger" icon>
            <span slot="message">{directory.error}</span>
            <calcite-button
              slot="actions-end"
              appearance="transparent"
              scale="s"
              onClick={() => {
                setDirectory((current) => ({ ...current, loading: true, error: '' }))
                setRetry((current) => ({ ...current, directory: current.directory + 1 }))
              }}
            >
              Retry
            </calcite-button>
          </calcite-alert>
        )}

        {directory.loading ? (
          <div className="centre-state"><calcite-loader active label="Loading buying centres" /></div>
        ) : directory.error ? null : directory.results.length === 0 ? (
          <div className="centre-state">
            <Icon name="search" scale="l" />
            <h3>No buying centres match these filters</h3>
            <p>Change the search or filters and try again.</p>
          </div>
        ) : (
          <>
            <div className="centre-table-scroll">
              <table className="centre-table">
                <thead>
                  <tr>
                    <th scope="col">Centre</th>
                    <th scope="col">County</th>
                    <th scope="col">Destination factory</th>
                    <th scope="col">Coordinates</th>
                    <th scope="col">Farmers</th>
                    <th scope="col">Collected</th>
                    <th scope="col">Dispatched</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {directory.results.map((centre) => (
                    <tr key={centre.id}>
                      <td>
                        <Link className="centre-table-link" to={`/workspace/centres/${centre.id}`}>
                          <strong>{centre.name}</strong>
                          <span>{centre.code}</span>
                        </Link>
                      </td>
                      <td>{centre.county_name || counties.results.find((item) => item.id === centre.county)?.name || 'Unavailable'}</td>
                      <td>
                        <Link className="centre-factory-link" to={`/workspace/factories?factory=${encodeURIComponent(centre.factory)}`}>
                          {centre.factory_detail?.name || factories.results.find((item) => item.id === centre.factory)?.name || 'Unavailable'}
                        </Link>
                      </td>
                      <td>{formatCentreCoordinates(centre.location)}</td>
                      <td>{formatFarmerNumber(centre.farmer_count)}</td>
                      <td>{formatWeight(centre.green_leaf_collected_kg)}</td>
                      <td>{formatWeight(centre.dispatched_weight_kg)}</td>
                      <td><span className={`centre-status centre-status-${centre.status}`}>{centre.status || 'Unavailable'}</span></td>
                      <td>
                        <div className="resource-row-actions">
                          <Link className="centre-open-link" to={`/workspace/centres/${centre.id}`}>
                            Open <Icon name="arrow-right" scale="s" />
                          </Link>
                          {canEditCentreOperations && (
                            <button
                              onClick={() => setCentreEditor({ mode: 'edit', record: centre })}
                              type="button"
                            >Edit</button>
                          )}
                          {canManageCentres && centre.status === 'active' && (
                            <button
                              onClick={() => setCentreEditor({ mode: 'deactivate', record: centre })}
                              type="button"
                            >Deactivate</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <footer className="centre-pagination">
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
    {centreEditor && (
      <ResourceEditor
        actionLabel="Deactivate"
        canWrite={canEditCentreOperations}
        endpoint="/api/v1/geography/buying-centres/"
        mode={centreEditor.mode}
        onClose={() => setCentreEditor(null)}
        onSaved={() => {
          setCentreEditor(null)
          setRetry((current) => ({
            directory: current.directory + 1,
            summary: current.summary + 1,
            network: current.network + 1,
          }))
        }}
        record={centreEditor.record}
        title="buying centre"
      />
    )}
    </>
  )
}

function HeadOfficeCentreMap({
  attributeTableOpen,
  factoryDistributionOpen,
  counties,
  directory,
  factories,
  filters,
  firstItem,
  lastItem,
  mapLocations,
  network,
  onChangePage,
  onRetryDirectory,
  onRetryNetwork,
  onRetrySummary,
  onSelectLocation,
  onToggleTable,
  onToggleFactoryDistribution,
  orderingRef,
  onCreateCentre,
  pageCount,
  period,
  periodLabel,
  periodRef,
  searchRef,
  searchText,
  selectedLocation,
  statusRef,
  summary,
  countyRef,
  factoryRef,
}) {
  return (
    <section className="centre-workspace centre-workspace-hq" aria-label="HQ buying centre map">
      <div className="centre-hq-map-view">
        <Suspense fallback={
          <div className="centre-hq-map-loading">
            <calcite-loader active label="Loading the buying centre network map" />
          </div>
        }>
          <OperationalMap
            alwaysRenderMap
            className="centre-hq-map-canvas"
            emptyMessage="No mapped centres or factories match these filters."
            locations={mapLocations}
            mapClassName="centre-hq-map-surface"
            onLocationSelected={onSelectLocation}
            showMapTools
          />
        </Suspense>

        <header className="centre-hq-map-heading">
          <p className="eyebrow">Head office · network intelligence</p>
          <h1>Buying centres in context</h1>
          <p>Explore centre locations, farmer networks, collections and destination factories.</p>
          <calcite-button onClick={onCreateCentre} scale="s">Create buying centre</calcite-button>
        </header>

        <div className="centre-hq-filter-panel">
          <div className="centre-filters centre-map-filters" aria-label="Global buying centre filters">
            <label>
              <span>Search</span>
              <calcite-input
                ref={searchRef}
                aria-label="Search buying centre name or identifier"
                placeholder="Centre name or ID"
                value={searchText}
                clearable
              />
            </label>
            <label>
              <span>County</span>
              <calcite-select ref={countyRef} value={filters.county}>
                <calcite-option value="">All counties</calcite-option>
                {counties.map((county) => (
                  <calcite-option key={county.id} value={county.id}>{county.name}</calcite-option>
                ))}
              </calcite-select>
            </label>
            <label>
              <span>Destination factory</span>
              <calcite-select ref={factoryRef} value={filters.factory}>
                <calcite-option value="">All factories</calcite-option>
                {factories.map((factory) => (
                  <calcite-option key={factory.id} value={factory.id}>{factory.name}</calcite-option>
                ))}
              </calcite-select>
            </label>
            <label>
              <span>Status</span>
              <calcite-select ref={statusRef} value={filters.status}>
                <calcite-option value="">All statuses</calcite-option>
                <calcite-option value="active">Active</calcite-option>
                <calcite-option value="inactive">Inactive</calcite-option>
              </calcite-select>
            </label>
            <label>
              <span>Activity period</span>
              <calcite-select ref={periodRef} value={period}>
                <calcite-option value="30">Last 30 days</calcite-option>
                <calcite-option value="90">Last 90 days</calcite-option>
                <calcite-option value="all">All recorded activity</calcite-option>
              </calcite-select>
            </label>
            <label>
              <span>Table sort</span>
              <calcite-select ref={orderingRef} value={filters.ordering}>
                <calcite-option value="name">Name</calcite-option>
                <calcite-option value="-farmer_count">Farmer count</calcite-option>
                <calcite-option value="-green_leaf_collected_kg">Collection volume</calcite-option>
              </calcite-select>
            </label>
          </div>
        </div>

        <div className="centre-map-metrics" aria-label="Filtered buying centre indicators">
          <Metric label="Centres" value={summary.data?.total_centres} loading={summary.loading} />
          <Metric label="Active" value={summary.data?.active_centres} loading={summary.loading} />
          <Metric label="Farmers" value={summary.data?.associated_farmers} loading={summary.loading} />
          <Metric label="Collection records" value={summary.data?.collection_record_count} loading={summary.loading} />
          <Metric label={`Collected · ${periodLabel}`} value={summary.data?.green_leaf_collected_kg} suffix="kg" precision={3} loading={summary.loading} />
          <Metric label={`Dispatched · ${periodLabel}`} value={summary.data?.green_leaf_dispatched_kg} suffix="kg" precision={3} loading={summary.loading} />
          <Metric label={`Received · ${periodLabel}`} value={summary.data?.green_leaf_received_kg} suffix="kg" precision={3} loading={summary.loading} />
        </div>

        {(summary.error || directory.error || network.error) && (
          <div className="centre-hq-map-alerts">
            {summary.error && (
              <calcite-alert open kind="warning" icon>
                <span slot="message">{summary.error} Map statistics are unavailable.</span>
                <calcite-button slot="actions-end" appearance="transparent" scale="s" onClick={onRetrySummary}>
                  Retry summary
                </calcite-button>
              </calcite-alert>
            )}
            {directory.error && (
              <calcite-alert open kind="danger" icon>
                <span slot="message">{directory.error}</span>
                <calcite-button slot="actions-end" appearance="transparent" scale="s" onClick={onRetryDirectory}>
                  Retry directory
                </calcite-button>
              </calcite-alert>
            )}
            {network.error && (
              <calcite-alert open kind="warning" icon>
                <span slot="message">{network.error} Map locations are unavailable.</span>
                <calcite-button slot="actions-end" appearance="transparent" scale="s" onClick={onRetryNetwork}>
                  Retry map
                </calcite-button>
              </calcite-alert>
            )}
          </div>
        )}

        {!attributeTableOpen && summary.data?.unallocated_trip_count > 0 && (
          <div className="centre-hq-map-exception" role="note" aria-live="polite">
            <Icon name="information" scale="s" />
            <span>
              {summary.data.unallocated_trip_count} trip(s) include multiple centres.
              Factory receipts for those trips are not attributed to one centre.
            </span>
          </div>
        )}
        {summary.loading && <calcite-loader className="centre-map-updating" active label="Updating filtered map" />}

        {!attributeTableOpen && (
          <button
            aria-controls="centre-factory-distribution"
            aria-expanded={factoryDistributionOpen}
            className="centre-factory-distribution-toggle"
            onClick={onToggleFactoryDistribution}
            type="button"
          >
            <Icon name="building-index" scale="s" />
            Factory distribution
            <span>{summary.data?.factory_distribution?.length ?? 0}</span>
          </button>
        )}

        <div className="centre-map-legend" aria-label="Map legend">
          <span><i className="centre-map-dot centre-map-dot-factory" /> Factories</span>
          <span><i className="centre-map-dot centre-map-dot-centre" /> Buying centres</span>
        </div>

        {selectedLocation && !attributeTableOpen && (
          <CentreMapSelection
            location={selectedLocation}
            periodLabel={periodLabel}
            onClose={() => onSelectLocation(null)}
          />
        )}

        {factoryDistributionOpen && !attributeTableOpen && (
          <FactoryDistribution
            distribution={summary.data?.factory_distribution ?? []}
            loading={summary.loading}
          />
        )}

        {!attributeTableOpen && (
          <button
            aria-label="Open buying centre attribute table"
            aria-controls="centre-map-attribute-table"
            aria-expanded="false"
            className="centre-attribute-toggle"
            onClick={onToggleTable}
            type="button"
          >
            <Icon name="table" scale="s" />
            Buying centre table
            <span>{directory.count.toLocaleString('en-KE')}</span>
          </button>
        )}

        {attributeTableOpen && (
          <section
            className="centre-attribute-dock"
            id="centre-map-attribute-table"
            aria-label="Buying centre attribute table"
          >
            <header>
              <div>
                <p className="eyebrow">Filtered records</p>
                <h2>Buying centres <span>{directory.count.toLocaleString('en-KE')}</span></h2>
              </div>
              <button
                aria-label="Close buying centre attribute table"
                className="centre-attribute-close"
                onClick={onToggleTable}
                type="button"
              >
                <Icon name="x" scale="s" />
              </button>
            </header>
            <CentreTableResults
              counties={counties}
              directory={directory}
              factories={factories}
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

function FactoryDistribution({ distribution, loading }) {
  return (
    <section
      className="centre-factory-distribution"
      id="centre-factory-distribution"
      aria-label="Factory distribution of buying centres and activity"
    >
      <header>
        <div>
          <p className="eyebrow">Filtered network</p>
          <h2>Factory distribution</h2>
        </div>
        {loading && <calcite-loader active label="Updating factory distribution" />}
      </header>
      {distribution.length === 0 && !loading ? (
        <p className="centre-factory-distribution-empty">No factory distribution is available for these filters.</p>
      ) : (
        <>
          <p className="centre-factory-distribution-note">
            Centre and farmer counts use current assignments. Collection and receipt weights
            follow the factory recorded on each transaction.
          </p>
          <ul>
            {distribution.map((factory) => (
              <li key={factory.factory_id ?? factory.factory_code ?? 'unassigned'}>
                <div className="centre-factory-distribution-title">
                  <strong>{factory.factory_name}</strong>
                  <span>{factory.factory_code || 'Unassigned'}</span>
                </div>
                <p>
                  {formatFarmerNumber(factory.centre_count)} centres
                  <span aria-hidden="true"> · </span>
                  {formatFarmerNumber(factory.active_centre_count)} active
                </p>
                <p>
                  {formatFarmerNumber(factory.associated_farmers)} farmers
                  <span aria-hidden="true"> · </span>
                  {formatWeight(factory.green_leaf_collected_kg)}
                </p>
                <p className="centre-factory-distribution-receipts">
                  Dispatched {formatWeight(factory.green_leaf_dispatched_kg)}
                  <span aria-hidden="true"> · </span>
                  Received {formatWeight(factory.green_leaf_received_kg)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function CentreMapSelection({ location, periodLabel, onClose }) {
  const isCentre = location.type === 'buying_centre'
  return (
    <aside className="centre-map-selection" aria-label="Selected map feature">
      <button
        aria-label="Close selected map feature"
        className="centre-map-selection-close"
        onClick={onClose}
        type="button"
      >
        <Icon name="x" scale="s" />
      </button>
      <p className="eyebrow">{isCentre ? 'Buying centre' : 'Destination factory'}</p>
      <h2>{location.name}</h2>
      <span className="centre-map-location-code">{location.code}</span>
      <dl>
        {isCentre && (
          <>
            <div><dt>County</dt><dd>{location.county || 'Unavailable'}</dd></div>
            <div><dt>Destination factory</dt><dd>{location.factory_name || 'Unavailable'}</dd></div>
            <div><dt>Farmers</dt><dd>{formatFarmerNumber(location.farmer_count)}</dd></div>
            <div><dt>Active farmers</dt><dd>{formatFarmerNumber(location.active_farmers)}</dd></div>
            <div><dt>Green leaf · {periodLabel}</dt><dd>{formatWeight(location.green_leaf_kg)}</dd></div>
            <div><dt>Collection records · {periodLabel}</dt><dd>{formatFarmerNumber(location.collection_count)}</dd></div>
          </>
        )}
        {!isCentre && (
          <>
            <div><dt>County</dt><dd>{location.county || 'Unavailable'}</dd></div>
            <div><dt>Buying centres</dt><dd>{formatFarmerNumber(location.buying_centre_count)}</dd></div>
            <div><dt>Farmers</dt><dd>{formatFarmerNumber(location.farmer_count)}</dd></div>
            <div><dt>Green leaf · {periodLabel}</dt><dd>{formatWeight(location.green_leaf_kg)}</dd></div>
          </>
        )}
      </dl>
      {isCentre && (
        <Link className="centre-map-selection-link" to={`/workspace/centres/${location.id}`}>
          Open centre profile <Icon name="arrow-right" scale="s" />
        </Link>
      )}
      {!isCentre && (
        <Link className="centre-map-selection-link" to={`/workspace/factories?factory=${encodeURIComponent(location.id)}`}>
          Open factory records <Icon name="arrow-right" scale="s" />
        </Link>
      )}
    </aside>
  )
}

function CentreTableResults({
  counties,
  directory,
  factories,
  filters,
  firstItem,
  lastItem,
  onChangePage,
  pageCount,
}) {
  if (directory.loading) {
    return <div className="centre-state"><calcite-loader active label="Loading buying centres" /></div>
  }
  if (directory.error) return null
  if (directory.results.length === 0) {
    return (
      <div className="centre-state">
        <Icon name="search" scale="l" />
        <h3>No buying centres match these filters</h3>
        <p>Change the search or filters and try again.</p>
      </div>
    )
  }

  return (
    <>
      <div className="centre-table-scroll">
        <table className="centre-table">
          <thead>
            <tr>
              <th scope="col">Centre</th>
              <th scope="col">County</th>
              <th scope="col">Destination factory</th>
              <th scope="col">Coordinates</th>
              <th scope="col">Farmers</th>
              <th scope="col">Collected</th>
              <th scope="col">Dispatched</th>
              <th scope="col">Status</th>
              <th scope="col"><span className="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {directory.results.map((centre) => (
              <tr key={centre.id}>
                <td>
                  <Link className="centre-table-link" to={`/workspace/centres/${centre.id}`}>
                    <strong>{centre.name}</strong>
                    <span>{centre.code}</span>
                  </Link>
                </td>
                <td>{centre.county_name || counties.find((item) => item.id === centre.county)?.name || 'Unavailable'}</td>
                <td>
                  <Link className="centre-factory-link" to={`/workspace/factories?factory=${encodeURIComponent(centre.factory)}`}>
                    {centre.factory_detail?.name || factories.find((item) => item.id === centre.factory)?.name || 'Unavailable'}
                  </Link>
                </td>
                <td>{formatCentreCoordinates(centre.location)}</td>
                <td>{formatFarmerNumber(centre.farmer_count)}</td>
                <td>{formatWeight(centre.green_leaf_collected_kg)}</td>
                <td>{formatWeight(centre.dispatched_weight_kg)}</td>
                <td><span className={`centre-status centre-status-${centre.status}`}>{centre.status || 'Unavailable'}</span></td>
                <td>
                  <Link className="centre-open-link" to={`/workspace/centres/${centre.id}`}>
                    Open <Icon name="arrow-right" scale="s" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="centre-pagination">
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
  const display = loading
    ? '…'
    : value === null || value === undefined
      ? 'Unavailable'
      : `${formatFarmerNumber(value, precision)}${suffix ? ` ${suffix}` : ''}`

  return (
    <article className="centre-metric">
      <span>{label}</span>
      <strong>{display}</strong>
    </article>
  )
}

function formatWeight(value) {
  const formatted = formatFarmerNumber(value, 3)
  return formatted === 'Unavailable' ? formatted : `${formatted} kg`
}

export default BuyingCentreDirectory
