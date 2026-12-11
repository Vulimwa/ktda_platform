import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth.jsx'
import Icon from '../../components/Icon.jsx'
import ResourceEditor from '../../components/ResourceEditor.jsx'
import {
  centreRequestMessage,
  getBuyingCentre,
  getBuyingCentreSummary,
  getCentreTransport,
  getSpatialNetwork,
  listCentreCollections,
  listCentreFarmers,
  listCentreTripSummaries,
} from './centreApi.jsx'
import {
  formatFarmerDate,
  formatFarmerNumber,
} from '../farmers/farmerFormat.jsx'
import { formatCentreCoordinates } from './centreFormat.jsx'
import './centre.css'

const OperationalMap = lazy(() => import('../../maps/OperationalMap.jsx'))
const pageSize = 100

function BuyingCentreProfilePage({ centreId }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const farmerSearchRef = useRef(null)
  const periodRef = useRef(null)
  const [period, setPeriod] = useState('30')
  const [farmerSearch, setFarmerSearch] = useState('')
  const [farmerFilters, setFarmerFilters] = useState({
    search: '',
    page: 1,
    ordering: 'full_name',
  })
  const [collectionPage, setCollectionPage] = useState(1)
  const [tripPage, setTripPage] = useState(1)
  const [transportPage, setTransportPage] = useState(1)
  const [activeTab, setActiveTab] = useState('overview')
  const [retry, setRetry] = useState({
    profile: 0,
    summary: 0,
    farmers: 0,
    collections: 0,
    trips: 0,
    transport: 0,
    network: 0,
  })
  const [profile, setProfile] = useState({
    data: null,
    loading: true,
    error: null,
  })
  const [summary, setSummary] = useState({
    data: null,
    loading: true,
    error: null,
  })
  const [farmers, setFarmers] = useState({
    data: null,
    loading: true,
    error: null,
  })
  const [collections, setCollections] = useState({
    data: null,
    loading: true,
    error: null,
  })
  const [trips, setTrips] = useState({
    data: null,
    loading: true,
    error: null,
  })
  const [transport, setTransport] = useState({
    data: null,
    loading: true,
    error: null,
    centreId: null,
  })
  const [network, setNetwork] = useState({ data: null, error: '' })
  const [centreEditor, setCentreEditor] = useState(null)

  useEffect(() => {
    const periodSelect = periodRef.current
    const handlePeriod = (event) => {
      setPeriod(event.currentTarget.value)
      setTransportPage(1)
      setTransport((current) => ({ ...current, loading: true, error: null }))
    }
    periodSelect?.addEventListener('calciteSelectChange', handlePeriod)
    return () => {
      periodSelect?.removeEventListener('calciteSelectChange', handlePeriod)
    }
  }, [profile.loading])

  useEffect(() => {
    const farmerSearchInput = farmerSearchRef.current
    const handleSearch = (event) => {
      setFarmerSearch(event.currentTarget.value)
      setFarmers((current) => ({ ...current, loading: true, error: null }))
    }
    farmerSearchInput?.addEventListener('calciteInput', handleSearch)
    return () => farmerSearchInput?.removeEventListener('calciteInput', handleSearch)
  }, [activeTab])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFarmerFilters((current) => (
        current.search === farmerSearch
          ? current
          : { ...current, search: farmerSearch, page: 1 }
      ))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [farmerSearch])

  useEffect(() => {
    if (!centreId) return undefined
    const controller = new AbortController()
    getBuyingCentre(centreId, controller.signal)
      .then((data) => setProfile({ data, loading: false, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setProfile({ data: null, loading: false, error })
      })
    return () => controller.abort()
  }, [centreId, retry.profile, navigate, location])

  useEffect(() => {
    if (!centreId) return undefined
    const controller = new AbortController()
    getBuyingCentreSummary({
      buyingCentre: centreId,
      period,
    }, controller.signal)
      .then((data) => setSummary({ data, loading: false, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setSummary({ data: null, loading: false, error })
      })
    return () => controller.abort()
  }, [centreId, period, retry.summary, navigate, location])

  useEffect(() => {
    if (!centreId) return undefined
    const controller = new AbortController()
    listCentreFarmers(centreId, farmerFilters, controller.signal)
      .then((data) => setFarmers({ data, loading: false, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setFarmers({ data: null, loading: false, error })
      })
    return () => controller.abort()
  }, [centreId, farmerFilters, retry.farmers, navigate, location])

  useEffect(() => {
    if (!centreId) return undefined
    const controller = new AbortController()
    listCentreCollections(centreId, collectionPage, controller.signal)
      .then((data) => setCollections({ data, loading: false, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setCollections({ data: null, loading: false, error })
      })
    return () => controller.abort()
  }, [centreId, collectionPage, retry.collections, navigate, location])

  useEffect(() => {
    if (!centreId) return undefined
    const controller = new AbortController()
    listCentreTripSummaries(centreId, tripPage, controller.signal)
      .then((data) => setTrips({ data, loading: false, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setTrips({ data: null, loading: false, error })
      })
    return () => controller.abort()
  }, [centreId, tripPage, retry.trips, navigate, location])

  useEffect(() => {
    if (!centreId) return undefined
    const controller = new AbortController()
    getCentreTransport(centreId, period, transportPage, controller.signal)
      .then((data) => setTransport({ data, loading: false, error: null, centreId }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setTransport({ data: null, loading: false, error, centreId })
      })
    return () => controller.abort()
  }, [centreId, period, transportPage, retry.transport, navigate, location])

  useEffect(() => {
    const controller = new AbortController()
    getSpatialNetwork(controller.signal)
      .then((data) => setNetwork({ data, error: '' }))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setNetwork({ data: null, error: centreRequestMessage(error) })
      })
    return () => controller.abort()
  }, [retry.network, navigate, location])

  const centre = profile.data
  const factory = centre?.factory_detail
  const relatedLocations = useMemo(() => {
    if (!centre) return []
    const locations = [
      {
        id: centre.id,
        name: centre.name,
        code: centre.code,
        county: centre.county_name,
        type: 'buying_centre',
        module: 'centres',
        kind: 'Selected buying centre',
        factory_id: centre.factory,
        location: centre.location,
      },
    ]
    if (factory?.location) {
      locations.push({
        id: factory.id,
        name: factory.name,
        code: factory.code,
        type: 'factory',
        module: 'factories',
        kind: 'Destination factory',
        location: factory.location,
      })
    }
    const surroundingCentres = (network.data?.features ?? [])
      .filter((feature) => (
        feature.properties?.type === 'buying_centre'
        && String(feature.properties.factory_id) === String(centre.factory)
        && String(feature.properties.id) !== String(centre.id)
      ))
      .map((feature) => ({
        id: feature.properties.id,
        name: feature.properties.name,
        code: feature.properties.code,
        county: feature.properties.county,
        type: 'buying_centre',
        module: 'centres',
        kind: 'Other centre assigned to this factory',
        factory_id: feature.properties.factory_id,
        geometry: feature.geometry,
      }))
    return [...locations, ...surroundingCentres]
  }, [centre, factory, network.data])

  function retryResource(key, setter) {
    setter((current) => ({ ...current, loading: true, error: null }))
    setRetry((current) => ({ ...current, [key]: current[key] + 1 }))
  }

  function selectLocation(locationDetails) {
    if (locationDetails.type === 'buying_centre') {
      navigate(`/workspace/centres/${locationDetails.id}`)
    } else {
      navigate(`/workspace/factories?factory=${encodeURIComponent(locationDetails.id)}`)
    }
  }

  if (profile.loading) {
    return <div className="centre-state"><calcite-loader active label="Loading buying centre" /></div>
  }
  if (profile.error || !centre) {
    return (
      <section className="centre-profile-page">
        <div className="centre-back-link">
          <Link to="/workspace/centres"><Icon name="arrow-left" scale="s" /> Buying centres</Link>
        </div>
        <calcite-alert open kind="danger" icon>
          <span slot="message">{centreRequestMessage(profile.error)}</span>
          {profile.error?.status !== 404 && (
            <calcite-button
              slot="actions-end"
              appearance="transparent"
              scale="s"
              onClick={() => retryResource('profile', setProfile)}
            >
              Retry
            </calcite-button>
          )}
        </calcite-alert>
      </section>
    )
  }

  const pageCount = Math.max(1, Math.ceil((farmers.data?.count ?? 0) / pageSize))
  const collectionRows = collections.data?.results ?? []
  const tripRows = trips.data?.results ?? []
  const routeRows = transport.data?.routes?.results ?? []
  const transportRows = transport.data?.trips?.results ?? []
  const transportLoading = transport.loading || transport.centreId !== centreId
  const assignmentIsSynthetic =
    centre.is_synthetic
    || centre.assignment_is_synthetic
    || centre.assignment_verification_status !== 'verified'
  const periodLabel = period === 'all' ? 'All recorded activity' : `Last ${period} days`

  return (
    <section className="centre-profile-page" aria-labelledby="centre-profile-title">
      <div className="centre-back-link">
        <Link to="/workspace/centres"><Icon name="arrow-left" scale="s" /> Buying centres</Link>
      </div>

      <header className="centre-profile-heading">
        <div>
          <p className="eyebrow">Buying centre intelligence</p>
          <h1 id="centre-profile-title">{centre.name}</h1>
          <p>{centre.code} <span aria-hidden="true">·</span> {centre.county_name || 'County unavailable'}</p>
        </div>
        <div className="resource-row-actions">
          <span className={`centre-status centre-status-${centre.status}`}>
            {centre.status || 'Unavailable'}
          </span>
          {['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK'].includes(user.role) && (
            <calcite-button
              appearance="outline"
              onClick={() => setCentreEditor({ mode: 'edit', record: centre })}
              scale="s"
            >Edit operational details</calcite-button>
          )}
          {['HQ_ADMIN', 'FACTORY_MANAGER'].includes(user.role) && (
            <>
              {centre.status === 'active' && (
                <calcite-button
                  appearance="outline"
                  onClick={() => setCentreEditor({ mode: 'deactivate', record: centre })}
                  scale="s"
                >Deactivate</calcite-button>
              )}
            </>
          )}
        </div>
      </header>
      {centreEditor && (
        <ResourceEditor
          actionLabel="Deactivate"
          canWrite
          endpoint="/api/v1/geography/buying-centres/"
          mode={centreEditor.mode}
          onClose={() => setCentreEditor(null)}
          onSaved={() => {
            setCentreEditor(null)
            setRetry((current) => ({
              ...current,
              profile: current.profile + 1,
              summary: current.summary + 1,
              network: current.network + 1,
            }))
          }}
          record={centreEditor.record}
          title="buying centre"
        />
      )}

      {assignmentIsSynthetic && (
        <calcite-alert open kind="warning" icon>
          <span slot="message">
            This centre or its current factory assignment is marked synthetic or unverified.
            Treat the relationship as demonstration data, not a confirmed operational assignment.
          </span>
        </calcite-alert>
      )}

      {summary.error && (
        <calcite-alert open kind="warning" icon>
          <span slot="message">{centreRequestMessage(summary.error)} Centre and relationship records remain available.</span>
          <calcite-button
            slot="actions-end"
            appearance="transparent"
            scale="s"
            onClick={() => retryResource('summary', setSummary)}
          >
            Retry summary
          </calcite-button>
        </calcite-alert>
      )}

      <div className="centre-profile-tools">
        <div className="centre-tabs" role="tablist" aria-label="Buying centre sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={activeTab === 'overview' ? 'is-active' : ''}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'farmers'}
            className={activeTab === 'farmers' ? 'is-active' : ''}
            onClick={() => setActiveTab('farmers')}
          >
            Farmer network
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'collections'}
            className={activeTab === 'collections' ? 'is-active' : ''}
            onClick={() => setActiveTab('collections')}
          >
            Collections & receipts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'transport'}
            className={activeTab === 'transport' ? 'is-active' : ''}
            onClick={() => setActiveTab('transport')}
          >
            Routes & vehicles
          </button>
        </div>
        <label className="centre-period-field">
          <span>Activity period</span>
          <calcite-select ref={periodRef} value={period} scale="s">
            <calcite-option value="30">Last 30 days</calcite-option>
            <calcite-option value="90">Last 90 days</calcite-option>
            <calcite-option value="all">All recorded activity</calcite-option>
          </calcite-select>
        </label>
      </div>

      <div className="centre-metrics centre-profile-metrics" aria-label="Centre activity indicators">
        <Metric label="Associated farmers" value={summary.data?.associated_farmers} loading={summary.loading} />
        <Metric label={`Green leaf collected · ${periodLabel}`} value={summary.data?.green_leaf_collected_kg} suffix="kg" precision={3} loading={summary.loading} />
        <Metric label={`Collection records · ${periodLabel}`} value={summary.data?.collection_record_count} loading={summary.loading} />
        <Metric label={`Green leaf dispatched · ${periodLabel}`} value={summary.data?.green_leaf_dispatched_kg} suffix="kg" precision={3} loading={summary.loading} />
        <Metric label={`Green leaf received · ${periodLabel}`} value={summary.data?.green_leaf_received_kg} suffix="kg" precision={3} loading={summary.loading} />
      </div>

      {summary.data?.receipt_access === false && (
        <calcite-alert open kind="info" icon>
          <span slot="message">Factory dispatch and receipt values are restricted for this role.</span>
        </calcite-alert>
      )}
      {summary.data?.unallocated_trip_count > 0 && (
        <calcite-alert open kind="warning" icon>
          <span slot="message">
            {summary.data.unallocated_trip_count} trip(s) included multiple buying centres.
            Their dispatch and receipt weights are not assigned to this centre.
          </span>
        </calcite-alert>
      )}
      {summary.data?.centres_without_collection_records > 0 && (
        <div className="centre-activity-note">
          <Icon name="information" scale="s" />
          <span slot="message">
            No collection record is available for this centre in {period === 'all' ? 'the selected history' : `the last ${period} days`}.
            This is a report of available records, not proof of an operational delay.
          </span>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="centre-profile-grid">
          <section className="centre-card">
            <SectionHeading eyebrow="Centre record" title="Overview" icon="pin" />
            <dl className="centre-detail-list">
              <Detail label="Centre ID" value={centre.code} />
              <Detail label="County" value={centre.county_name} />
              <Detail label="Status" value={centre.status} />
              <Detail label="Coordinates" value={formatCentreCoordinates(centre.location)} />
              <Detail label="Address" value={centre.address} />
              <Detail label="Record source" value={centre.source_record_type} />
              <Detail label="Assignment source" value={centre.assignment_source} />
              <Detail label="Assignment verification" value={centre.assignment_verification_status} />
            </dl>
            {centre.assignment_basis && (
              <div className="centre-assignment-basis">
                <strong>Assignment basis</strong>
                <p>{centre.assignment_basis}</p>
              </div>
            )}
          </section>

          <section className="centre-card">
            <SectionHeading eyebrow="Supply-chain connection" title="Centre → factory" icon="organization" />
            <div className="centre-relationship">
              <div className="centre-relationship-node">
                <Icon name="pin" scale="m" />
                <span>Buying centre</span>
                <strong>{centre.name}</strong>
                <small>{centre.code}</small>
              </div>
              <Icon name="arrow-right" scale="s" />
              <Link
                className="centre-relationship-node"
                to={`/workspace/factories?factory=${encodeURIComponent(centre.factory)}`}
              >
                <Icon name="building-index" scale="m" />
                <span>Destination factory</span>
                <strong>{factory?.name || 'Unavailable'}</strong>
                <small>{factory?.code || 'Factory details unavailable'}</small>
              </Link>
            </div>
            <div className="centre-factory-actions">
              <Link to={`/workspace/factories?factory=${encodeURIComponent(centre.factory)}`}>
                Open factory records <Icon name="arrow-right" scale="s" />
              </Link>
            </div>
          </section>

          <section className="centre-card centre-map-card">
            <SectionHeading eyebrow="Geographic context" title="Centre and surrounding network" icon="map" />
            {network.error ? (
              <calcite-alert open kind="warning" icon>
                <span slot="message">{network.error} The centre profile is still available.</span>
                <calcite-button
                  slot="actions-end"
                  appearance="transparent"
                  scale="s"
                  onClick={() => setRetry((current) => ({ ...current, network: current.network + 1 }))}
                >
                  Retry map
                </calcite-button>
              </calcite-alert>
            ) : (
              <>
                <div className="centre-map-legend">
                  <span><i className="centre-map-dot centre-map-dot-centre" /> Buying centres</span>
                  <span><i className="centre-map-dot centre-map-dot-factory" /> Factories</span>
                </div>
                <Suspense fallback={<div className="centre-map-loading"><calcite-loader active label="Loading map components" /></div>}>
                  <OperationalMap
                    locations={relatedLocations}
                    onLocationSelected={selectLocation}
                    showMapTools
                    emptyMessage="No verified centre or factory coordinates are available."
                    className="centre-profile-map"
                    mapClassName="centre-profile-map-canvas"
                  />
                </Suspense>
              </>
            )}
          </section>
        </div>
      )}

      {activeTab === 'overview' && (
        <section className="centre-card centre-trend-card" aria-labelledby="centre-trends-title">
          <SectionHeading eyebrow="Collection history" title="Daily and historical activity" icon="graph-bar" />
          <CollectionActivity
            daily={summary.data?.daily_collection_activity}
            monthly={summary.data?.monthly_collection_activity}
            loading={summary.loading}
          />
        </section>
      )}

      {activeTab === 'overview' && (
        <section className="centre-card centre-transport-snapshot" aria-labelledby="centre-transport-snapshot-title">
          <div className="centre-section-heading">
            <div>
              <p className="eyebrow">Operational movement</p>
              <h2 id="centre-transport-snapshot-title">Transport snapshot</h2>
            </div>
            <Icon name="truck" scale="m" />
          </div>
          <div className="centre-transport-snapshot-metrics">
            <Detail label="Linked routes" value={transportLoading ? 'Loading…' : transport.error ? 'Unavailable' : transport.data?.routes?.count ?? 0} />
            <Detail label="Recorded trips in window" value={transportLoading ? 'Loading…' : transport.error ? 'Unavailable' : transport.data?.trips?.count ?? 0} />
            <Detail label="Vehicle location" value="Live GPS unavailable" />
            <Detail label="Arrival estimate" value="ETA unavailable" />
          </div>
          <button className="centre-inline-action" type="button" onClick={() => setActiveTab('transport')}>
            View routes and vehicle trips <Icon name="arrow-right" scale="s" />
          </button>
        </section>
      )}

      {activeTab === 'farmers' && (
        <section className="centre-card" aria-labelledby="centre-farmers-title">
          <div className="centre-section-heading">
            <div>
              <p className="eyebrow">Assigned farmer network</p>
              <h2 id="centre-farmers-title">Farmers at {centre.name}</h2>
            </div>
            <span>{(farmers.data?.count ?? 0).toLocaleString('en-KE')} farmers</span>
          </div>
          <label className="centre-farmer-search">
            <span>Search this centre's farmers</span>
            <calcite-input
              ref={farmerSearchRef}
              aria-label="Search farmer name or identifier"
              placeholder="Farmer name or number"
              value={farmerSearch}
              clearable
            />
          </label>
          <ResourceError
            error={farmers.error}
            onRetry={() => retryResource('farmers', setFarmers)}
          />
          {farmers.loading ? (
            <div className="centre-state"><calcite-loader active label="Loading centre farmers" /></div>
          ) : farmers.error ? null : (farmers.data?.results ?? []).length === 0 ? (
            <div className="centre-state">
              <h3>No farmers match this search</h3>
              <p>Try a different name or farmer number.</p>
            </div>
          ) : (
            <>
              <div className="centre-table-scroll">
                <table className="centre-table">
                  <thead>
                    <tr>
                      <th scope="col">Farmer</th>
                      <th scope="col">Registered</th>
                      <th scope="col">County</th>
                      <th scope="col">Status</th>
                      <th scope="col"><span className="visually-hidden">Profile</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {farmers.data.results.map((farmerRecord) => (
                      <tr key={farmerRecord.id}>
                        <td>
                          <Link className="centre-table-link" to={`/workspace/farmers/${farmerRecord.id}`}>
                            <strong>{farmerRecord.full_name}</strong>
                            <span>{farmerRecord.farmer_number}</span>
                          </Link>
                        </td>
                        <td>{formatFarmerDate(farmerRecord.registration_date)}</td>
                        <td>{farmerRecord.county_name || centre.county_name || 'Unavailable'}</td>
                        <td>
                          <span className={`centre-status centre-status-${farmerRecord.status}`}>
                            {farmerRecord.status || 'Unavailable'}
                          </span>
                        </td>
                        <td>
                          <Link className="centre-open-link" to={`/workspace/farmers/${farmerRecord.id}`}>
                            View profile <Icon name="arrow-right" scale="s" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                count={farmers.data.count}
                page={farmerFilters.page}
                pageCount={pageCount}
                previous={farmers.data.previous}
                next={farmers.data.next}
                loading={farmers.loading}
                onChange={(page) => {
                  setFarmers((current) => ({ ...current, loading: true, error: null }))
                  setFarmerFilters((current) => ({ ...current, page }))
                }}
              />
            </>
          )}
        </section>
      )}

      {activeTab === 'collections' && (
        <div className="centre-collection-sections">
          <section className="centre-card" aria-labelledby="centre-deliveries-title">
            <div className="centre-section-heading">
              <div>
                <p className="eyebrow">Farmer delivery records</p>
                <h2 id="centre-deliveries-title">Green leaf collections</h2>
              </div>
              <span>{(collections.data?.count ?? 0).toLocaleString('en-KE')} records</span>
            </div>
            <ResourceError
              error={collections.error}
              onRetry={() => retryResource('collections', setCollections)}
            />
            {collections.loading ? (
              <div className="centre-state"><calcite-loader active label="Loading collection records" /></div>
            ) : collections.error ? null : collectionRows.length === 0 ? (
              <div className="centre-state">
                <h3>No collection records are available</h3>
                <p>Collection figures remain unavailable until the source records are present.</p>
              </div>
            ) : (
              <>
                <div className="centre-table-scroll">
                  <table className="centre-table">
                    <thead>
                      <tr>
                        <th scope="col">Collection date</th>
                        <th scope="col">Farmer</th>
                        <th scope="col">Green leaf collected</th>
                        <th scope="col">Record status</th>
                        <th scope="col">Data origin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {collectionRows.map((record) => (
                        <tr key={record.id}>
                          <td>{formatFarmerDate(record.collection_date)}</td>
                          <td>
                            <Link className="centre-table-link" to={`/workspace/farmers/${record.farmer}`}>
                              <strong>{record.farmer_name || record.farmer_number || 'Open farmer profile'}</strong>
                              <span>{record.farmer_number || 'Farmer ID unavailable'}</span>
                            </Link>
                          </td>
                          <td>{formatWeight(record.green_leaf_kg)}</td>
                          <td><span className={`centre-status centre-status-${record.status}`}>{record.status || 'Unavailable'}</span></td>
                          <td>{record.data_origin || 'Unavailable'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  count={collections.data.count}
                  page={collectionPage}
                  pageCount={Math.max(1, Math.ceil(collections.data.count / pageSize))}
                  previous={collections.data.previous}
                  next={collections.data.next}
                  loading={collections.loading}
                  onChange={(page) => {
                    setCollections((current) => ({ ...current, loading: true, error: null }))
                    setCollectionPage(page)
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}

      {activeTab === 'transport' && (
        <div className="centre-collection-sections">
          <calcite-alert open kind="info" icon>
                  <span slot="message">
                    This view shows recorded route and trip information. Live vehicle GPS positions
                    and estimated arrival times are not available in the current data.
                  </span>
                </calcite-alert>
                <section className="centre-card" aria-labelledby="centre-routes-title">
                  <div className="centre-section-heading">
                    <div>
                      <p className="eyebrow">Centre-linked routes</p>
                      <h2 id="centre-routes-title">Routes serving {centre.name}</h2>
                    </div>
                    <span>{transport.data?.routes?.count ?? 0} routes</span>
                  </div>
                  <ResourceError
                    error={transport.error}
                    onRetry={() => retryResource('transport', setTransport)}
                  />
                  {transportLoading ? (
                    <div className="centre-state"><calcite-loader active label="Loading routes and trips" /></div>
                  ) : transport.error ? null : routeRows.length === 0 ? (
                    <div className="centre-state">
                      <h3>No route is linked to this centre</h3>
                      <p>Routes appear here when the centre is recorded as one of their stops.</p>
                    </div>
                  ) : (
                    <div className="centre-route-list">
                      {routeRows.map((route) => (
                        <article className="centre-route-card" key={route.id}>
                          <div className="centre-route-heading">
                            <div>
                              <span className="eyebrow">{route.code}</span>
                              <h3>{route.name}</h3>
                            </div>
                            <span className={`centre-status centre-status-${route.status}`}>
                              {route.status || 'Unavailable'}
                            </span>
                          </div>
                          <p className="centre-route-factory">
                            Destination factory: <strong>{route.factory_name || 'Unavailable'}</strong>
                          </p>
                          <ol className="centre-route-stops">
                            {(route.route_stops ?? []).map((stop) => (
                              <li
                                className={String(stop.buying_centre) === String(centre.id) ? 'is-current' : ''}
                                key={stop.id}
                              >
                                <span>{stop.stop_sequence}</span>
                                <div>
                                  <strong>{stop.buying_centre_name || 'Buying centre'}</strong>
                                  <small>{stop.buying_centre_code || 'Centre ID unavailable'}</small>
                                </div>
                              </li>
                            ))}
                          </ol>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="centre-card" aria-labelledby="centre-vehicle-trips-title">
                  <div className="centre-section-heading">
                    <div>
                      <p className="eyebrow">Recorded vehicle activity</p>
                      <h2 id="centre-vehicle-trips-title">Trips serving this centre</h2>
                    </div>
                    <span>{transport.data?.trips?.count ?? 0} trips in selected window</span>
                  </div>
                  {transportLoading ? (
                    <div className="centre-state"><calcite-loader active label="Loading vehicle trips" /></div>
                  ) : transport.error ? null : transportRows.length === 0 ? (
                    <div className="centre-state">
                      <h3>No trips recorded in this window</h3>
                      <p>There are no route-linked trips from {period === 'all' ? 'the recorded history' : `the last ${period} days`} through the next seven days.</p>
                    </div>
                  ) : (
                    <>
                      <div className="centre-table-scroll">
                        <table className="centre-table centre-transport-table">
                          <thead>
                            <tr>
                              <th scope="col">Trip date</th>
                              <th scope="col">Route</th>
                              <th scope="col">Vehicle</th>
                              <th scope="col">Driver</th>
                              <th scope="col">Status</th>
                              <th scope="col">Departed</th>
                              <th scope="col">Recorded arrival</th>
                            </tr>
                          </thead>
                          <tbody>
                            {transportRows.map((trip) => (
                              <tr key={trip.id}>
                                <td>{formatFarmerDate(trip.trip_date)}</td>
                                <td>
                                  <strong>{trip.route_name || 'Unavailable'}</strong>
                                  <span className="centre-table-secondary">{trip.route_code || trip.route}</span>
                                </td>
                                <td>
                                  <strong>{trip.vehicle_registration || 'Unavailable'}</strong>
                                  <span className="centre-table-secondary">
                                    {[trip.vehicle_type, trip.vehicle_status].filter(Boolean).join(' · ') || trip.vehicle_code}
                                  </span>
                                </td>
                                <td>{trip.driver_name || 'Unavailable'}</td>
                                <td><span className={`centre-status centre-status-${trip.status}`}>{trip.status || 'Unavailable'}</span></td>
                                <td>{trip.departure_time || 'Not recorded'}</td>
                                <td>{trip.arrival_time || 'Not recorded'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <Pagination
                        count={transport.data.trips.count}
                        page={transportPage}
                        pageCount={Math.max(1, Math.ceil(transport.data.trips.count / pageSize))}
                        previous={transport.data.trips.previous}
                        next={transport.data.trips.next}
                        loading={transportLoading}
                        onChange={(page) => {
                          setTransport((current) => ({ ...current, loading: true, error: null }))
                          setTransportPage(page)
                        }}
                      />
                    </>
                  )}
                </section>
        </div>
      )}

      {activeTab === 'collections' && (
        <div className="centre-collection-sections">
          <section className="centre-card" aria-labelledby="centre-receipts-title">
            <div className="centre-section-heading">
              <div>
                <p className="eyebrow">Trip-level summaries</p>
                <h2 id="centre-receipts-title">Dispatch and factory receipt</h2>
              </div>
              <span>{(trips.data?.count ?? 0).toLocaleString('en-KE')} trip summaries</span>
            </div>
            <p className="centre-integrity-note">
              Factory receipts are matched only when a trip is linked to exactly one buying centre.
              A reported difference is a reason to review source records, not evidence of wrongdoing.
            </p>
            <ResourceError error={trips.error} onRetry={() => retryResource('trips', setTrips)} />
            {trips.loading ? (
              <div className="centre-state"><calcite-loader active label="Loading centre trip summaries" /></div>
            ) : trips.error ? null : tripRows.length === 0 ? (
              <div className="centre-state">
                <h3>No trip summaries are available</h3>
                <p>Dispatch and receipt volumes cannot be attributed without centre-trip records.</p>
              </div>
            ) : (
              <>
                <div className="centre-table-scroll">
                  <table className="centre-table centre-trip-table">
                    <thead>
                      <tr>
                        <th scope="col">Collection date</th>
                        <th scope="col">Trip</th>
                        <th scope="col">Green leaf collected</th>
                        <th scope="col">Deliveries</th>
                        <th scope="col">Dispatched</th>
                        <th scope="col">Factory received</th>
                        <th scope="col">Dispatch − received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tripRows.map((trip) => {
                        const receipt = trip.factory_receipt
                        const variance = receipt
                          ? Number(receipt.dispatched_weight_kg) - Number(receipt.received_weight_kg)
                          : null
                        return (
                          <tr key={trip.id}>
                            <td>{formatFarmerDate(trip.collection_date)}</td>
                            <td>{trip.trip_code || trip.trip}</td>
                            <td>{formatWeight(trip.total_green_leaf_kg)}</td>
                            <td>{formatFarmerNumber(trip.delivery_count)}</td>
                            <td>{receipt ? formatWeight(receipt.dispatched_weight_kg) : receiptStatus(trip, summary.data)}</td>
                            <td>{receipt ? formatWeight(receipt.received_weight_kg) : receiptStatus(trip, summary.data)}</td>
                            <td>
                              {variance === null
                                ? 'Unavailable'
                                : `${formatFarmerNumber(variance, 3)} kg`}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  count={trips.data.count}
                  page={tripPage}
                  pageCount={Math.max(1, Math.ceil(trips.data.count / pageSize))}
                  previous={trips.data.previous}
                  next={trips.data.next}
                  loading={trips.loading}
                  onChange={(page) => {
                    setTrips((current) => ({ ...current, loading: true, error: null }))
                    setTripPage(page)
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}
    </section>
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

function CollectionActivity({ daily, monthly, loading }) {
  if (loading) {
    return <div className="centre-state"><calcite-loader active label="Loading collection history" /></div>
  }

  const dailyRows = daily ?? []
  const monthlyRows = (monthly ?? []).slice(-12)
  const maximumDaily = Math.max(
    1,
    ...dailyRows.map((row) => Number(row.green_leaf_kg) || 0),
  )
  const maximumMonthly = Math.max(
    1,
    ...monthlyRows.map((row) => Number(row.green_leaf_kg) || 0),
  )

  return (
    <div className="centre-activity-charts">
      <section aria-labelledby="centre-daily-activity-title">
        <h3 id="centre-daily-activity-title">Recent delivery days · last 14 days</h3>
        {dailyRows.length === 0 ? (
          <p className="centre-data-note">No verified collection activity is recorded for the last 14 days.</p>
        ) : (
          <ul className="centre-activity-bars">
            {dailyRows.map((row) => {
              const weight = Number(row.green_leaf_kg) || 0
              const width = Math.max(1, (weight / maximumDaily) * 100)
              return (
                <li key={row.collection_date}>
                  <time dateTime={row.collection_date}>{formatFarmerDate(row.collection_date)}</time>
                  <div className="centre-activity-track" role="img" aria-label={`${formatWeight(weight)} collected`}>
                    <span style={{ width: `${width}%` }} />
                  </div>
                  <strong>{formatWeight(weight)}</strong>
                  <small>{formatFarmerNumber(row.record_count)} records</small>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <section aria-labelledby="centre-monthly-activity-title">
        <h3 id="centre-monthly-activity-title">Historical monthly collections · all recorded history</h3>
        {monthlyRows.length === 0 ? (
          <p className="centre-data-note">No historical collection records are available.</p>
        ) : (
          <ul className="centre-activity-bars">
            {monthlyRows.map((row) => {
              const weight = Number(row.green_leaf_kg) || 0
              const width = Math.max(1, (weight / maximumMonthly) * 100)
              const monthLabel = new Date(
                Number(row.collection_date__year),
                Number(row.collection_date__month) - 1,
              ).toLocaleDateString('en-KE', { month: 'short', year: 'numeric' })
              return (
                <li key={`${row.collection_date__year}-${row.collection_date__month}`}>
                  <span>{monthLabel}</span>
                  <div className="centre-activity-track" role="img" aria-label={`${formatWeight(weight)} collected`}>
                    <span style={{ width: `${width}%` }} />
                  </div>
                  <strong>{formatWeight(weight)}</strong>
                  <small>{formatFarmerNumber(row.record_count)} records</small>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function SectionHeading({ eyebrow, title, icon }) {
  return (
    <div className="centre-section-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      <Icon name={icon} scale="m" />
    </div>
  )
}

function Detail({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === '' ? 'Unavailable' : value}</dd>
    </div>
  )
}

function ResourceError({ error, onRetry }) {
  if (!error) return null
  return (
    <calcite-alert open kind="danger" icon>
      <span slot="message">{centreRequestMessage(error)}</span>
      <calcite-button slot="actions-end" appearance="transparent" scale="s" onClick={onRetry}>
        Retry
      </calcite-button>
    </calcite-alert>
  )
}

function Pagination({
  count,
  page,
  pageCount,
  previous,
  next,
  loading,
  onChange,
}) {
  return (
    <footer className="centre-pagination">
      <span>{count.toLocaleString('en-KE')} records</span>
      <div>
        <calcite-button
          appearance="outline"
          scale="s"
          disabled={!previous || loading}
          onClick={() => onChange(page - 1)}
        >
          Previous
        </calcite-button>
        <span>Page {page} of {pageCount}</span>
        <calcite-button
          appearance="outline"
          scale="s"
          disabled={!next || loading}
          onClick={() => onChange(page + 1)}
        >
          Next
        </calcite-button>
      </div>
    </footer>
  )
}

function formatWeight(value) {
  const formatted = formatFarmerNumber(value, 3)
  return formatted === 'Unavailable' ? formatted : `${formatted} kg`
}

function receiptStatus(trip, summary) {
  if (trip.trip_centre_count > 1) {
    return `Mixed-centre trip (${trip.trip_centre_count})`
  }
  if (summary?.receipt_access === false) return 'Restricted'
  return 'No receipt recorded'
}

export default BuyingCentreProfilePage
