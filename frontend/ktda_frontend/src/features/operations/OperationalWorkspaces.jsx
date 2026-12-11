import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/Icon.jsx'
import ResourceEditor from '../../components/ResourceEditor.jsx'
import { apiRequest } from '../../auth/api.jsx'
import { useAuth } from '../../auth/useAuth.jsx'
import {
  getNetworkMap,
  getPage,
  operationsRequestMessage,
  withQuery,
} from './operationsApi.jsx'
import './operations.css'

const OperationalMap = lazy(() => import('../../maps/OperationalMap.jsx'))
const PAGE_SIZE = 100

const recordTabs = {
  collections: [
    {
      label: 'Deliveries',
      path: '/api/v1/collections/records/',
      columns: [
        ['code', 'Record'],
        ['collection_date', 'Date'],
        ['farmer_name', 'Farmer'],
        ['farmer_number', 'Farmer ID'],
        ['buying_centre_name', 'Buying centre'],
        ['green_leaf_kg', 'Collected (kg)'],
        ['status', 'Status'],
      ],
    },
    {
      label: 'Centre totals',
      path: '/api/v1/collections/centre-summaries/',
      columns: [
        ['code', 'Record'],
        ['collection_date', 'Date'],
        ['buying_centre', 'Centre ID'],
        ['delivery_count', 'Deliveries'],
        ['total_green_leaf_kg', 'Collected (kg)'],
        ['factory_receipt.received_weight_kg', 'Received (kg)'],
      ],
    },
    {
      label: 'Factory receipts',
      path: '/api/v1/collections/factory-receipts/',
      columns: [
        ['code', 'Receipt'],
        ['receipt_date', 'Date'],
        ['factory', 'Factory ID'],
        ['dispatched_weight_kg', 'Dispatched (kg)'],
        ['received_weight_kg', 'Received (kg)'],
        ['dispatch_variance_kg', 'Dispatch variance (kg)'],
      ],
    },
  ],
  processing: [
    {
      label: 'Batches',
      path: '/api/v1/processing/batches/',
      columns: [
        ['code', 'Batch'],
        ['factory', 'Factory ID'],
        ['processing_start_date', 'Started'],
        ['processing_end_date', 'Ended'],
        ['green_leaf_input_kg', 'Green leaf input (kg)'],
        ['green_leaf_processed_kg', 'Processed (kg)'],
        ['status', 'Status'],
      ],
    },
    {
      label: 'Production',
      path: '/api/v1/processing/production/',
      columns: [
        ['code', 'Record'],
        ['production_date', 'Date'],
        ['batch', 'Batch ID'],
        ['made_tea_output_kg', 'Made tea (kg)'],
        ['process_loss_kg', 'Process loss (kg)'],
      ],
    },
    {
      label: 'Tea lots',
      path: '/api/v1/processing/tea-lots/',
      columns: [
        ['code', 'Lot'],
        ['factory', 'Factory ID'],
        ['lot_date', 'Date'],
        ['quantity_kg', 'Quantity (kg)'],
        ['status', 'Status'],
      ],
    },
    {
      label: 'Allocations',
      path: '/api/v1/processing/allocations/',
      columns: [
        ['code', 'Allocation'],
        ['tea_lot', 'Tea lot ID'],
        ['production_record', 'Production ID'],
        ['allocated_kg', 'Allocated (kg)'],
      ],
    },
  ],
  finance: [
    {
      label: 'Farmer payments',
      path: '/api/v1/finance/farmer-payments/',
      columns: [
        ['code', 'Payment'],
        ['farmer', 'Farmer ID'],
        ['accrual_date', 'Accrued'],
        ['payment_date', 'Paid'],
        ['amount_due', 'Due'],
        ['amount_paid', 'Paid amount'],
        ['outstanding_amount', 'Outstanding'],
        ['currency', 'Currency'],
        ['status', 'Status'],
      ],
    },
    {
      label: 'Tea sales',
      path: '/api/v1/finance/tea-sales/',
      columns: [
        ['code', 'Sale'],
        ['factory', 'Factory ID'],
        ['sale_date', 'Date'],
        ['tea_lot', 'Tea lot ID'],
        ['quantity_kg', 'Quantity (kg)'],
        ['gross_amount', 'Gross'],
        ['net_amount', 'Net'],
        ['currency', 'Currency'],
      ],
    },
    {
      label: 'Export shipments',
      path: '/api/v1/finance/export-shipments/',
      columns: [
        ['code', 'Shipment'],
        ['factory', 'Factory ID'],
        ['shipment_date', 'Date'],
        ['destination_placeholder', 'Destination'],
        ['quantity_kg', 'Quantity (kg)'],
        ['gross_amount', 'Gross'],
        ['currency', 'Currency'],
        ['status', 'Status'],
      ],
    },
  ],
}

const logisticsTabs = [
  { id: 'overview', label: 'Overview' },
  {
    id: 'vehicles',
    label: 'Vehicles',
    path: '/api/v1/logistics/vehicles/',
    columns: [
      ['code', 'Vehicle ID'],
      ['registration', 'Registration'],
      ['vehicle_type', 'Type'],
      ['capacity_kg', 'Capacity (kg)'],
      ['home_factory', 'Home factory ID'],
      ['default_driver', 'Default driver ID'],
      ['status', 'Status'],
    ],
  },
  {
    id: 'drivers',
    label: 'Drivers',
    path: '/api/v1/logistics/drivers/',
    columns: [
      ['code', 'Driver ID'],
      ['full_name', 'Name'],
      ['home_factory', 'Factory ID'],
      ['status', 'Status'],
    ],
  },
  {
    id: 'routes',
    label: 'Routes',
    path: '/api/v1/logistics/routes/',
    columns: [
      ['code', 'Route ID'],
      ['name', 'Route'],
      ['factory_name', 'Factory'],
      ['route_source', 'Source'],
      ['status', 'Status'],
      ['route_stops', 'Recorded stops'],
    ],
  },
  {
    id: 'stops',
    label: 'Route stops',
    path: '/api/v1/logistics/route-stops/',
    columns: [
      ['code', 'Stop record'],
      ['route', 'Route ID'],
      ['buying_centre', 'Centre ID'],
      ['stop_sequence', 'Sequence'],
    ],
  },
  {
    id: 'trips',
    label: 'Vehicle trips',
    path: '/api/v1/logistics/trips/',
    columns: [
      ['code', 'Trip'],
      ['trip_date', 'Date'],
      ['route_name', 'Route'],
      ['vehicle_registration', 'Vehicle'],
      ['driver_name', 'Driver'],
      ['factory_name', 'Factory'],
      ['departure_time', 'Departure'],
      ['arrival_time', 'Recorded arrival'],
      ['status', 'Status'],
    ],
  },
  {
    id: 'scheduling',
    label: 'Planned collections',
    path: '/api/v1/logistics/trips/',
    columns: [
      ['code', 'Trip'],
      ['trip_date', 'Planned date'],
      ['route_name', 'Route'],
      ['vehicle_registration', 'Vehicle'],
      ['driver_name', 'Driver'],
      ['factory_name', 'Factory'],
      ['status', 'Recorded status'],
    ],
  },
]

const factoryTabs = [
  { id: 'centres', label: 'Buying centres' },
  { id: 'transport', label: 'Transport' },
  { id: 'receipts', label: 'Factory receipts' },
  { id: 'processing', label: 'Processing & production' },
  { id: 'lots', label: 'Tea lots & allocations' },
]
const factoryFinanceTab = { id: 'finance', label: 'Finance' }

function valueAt(record, path) {
  return path.split('.').reduce((value, part) => value?.[part], record)
}

function downloadCsv(columns, records, filename) {
  const escapeCell = (value) => {
    let text = value === null || value === undefined ? '' : present(value)
    if (/^\s*[=+\-@]/.test(text)) text = `'${text}`
    return `"${text.replace(/"/g, '""')}"`
  }
  const lines = [
    columns.map(([, label]) => escapeCell(label)).join(','),
    ...records.map((record) => (
      columns.map(([key]) => escapeCell(valueAt(record, key))).join(',')
    )),
  ]
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function present(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      return value.map((item) => item.buying_centre_name || item.code).filter(Boolean).join(', ') || '—'
    }
    return value.name || value.code || value.id || '—'
  }
  return String(value)
}

function formatNumber(value, decimals = 0) {
  if (value === null || value === undefined || value === '') return 'Unavailable'
  const number = Number(value)
  return Number.isFinite(number)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: decimals }).format(number)
    : 'Unavailable'
}

function formatProductionYield(outputKg, inputKg) {
  const output = Number(outputKg)
  const input = Number(inputKg)
  if (
    outputKg === null
    || outputKg === undefined
    || inputKg === null
    || inputKg === undefined
    || !Number.isFinite(output)
    || !Number.isFinite(input)
    || input <= 0
  ) {
    return 'Unavailable'
  }
  return `${formatNumber((output / input) * 100, 2)}%`
}

function PageHeading({ eyebrow, title, description, actions }) {
  return (
    <header className="operations-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="operations-description">{description}</p>
      </div>
      {actions && <div className="operations-heading-actions">{actions}</div>}
    </header>
  )
}

function MetricGrid({ metrics }) {
  return (
    <div className="operations-metrics">
      {metrics.map((metric) => (
        <article className="operations-metric" key={metric.label}>
          <span>{metric.label}</span>
          <strong>{metric.value}</strong>
          {metric.note && <small>{metric.note}</small>}
        </article>
      ))}
    </div>
  )
}

function RequestState({ loading, error, empty, retry }) {
  if (loading) {
    return <div className="operations-state"><calcite-loader active label="Loading records" /></div>
  }
  if (error) {
    return (
      <div className="operations-state operations-error" role="alert">
        <Icon name="exclamation-mark-triangle" />
        <span>{error}</span>
        {retry && <calcite-button appearance="outline" onClick={retry}>Try again</calcite-button>}
      </div>
    )
  }
  if (empty) {
    return (
      <div className="operations-state">
        <Icon name="information" />
        <span>{empty}</span>
      </div>
    )
  }
  return null
}

function RecordTable({
  columns,
  records,
  emptyMessage = 'No records are available in this scope.',
  renderActions,
}) {
  if (!records?.length) {
    return <RequestState empty={emptyMessage} />
  }

  return (
    <div className="operations-table-wrap">
      <table className="operations-table">
        <thead>
          <tr>
            {columns.map(([, label]) => <th key={label} scope="col">{label}</th>)}
            {renderActions && <th scope="col">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {records.map((record, rowIndex) => (
            <tr key={`${record.type ?? 'record'}-${record.id ?? record.code ?? rowIndex}`}>
              {columns.map(([key]) => <td key={key}>{present(valueAt(record, key))}</td>)}
              {renderActions && <td>{renderActions(record)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const resourcePolicies = {
  '/api/v1/collections/records/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK'],
    canEdit: (record) => record.status === 'draft',
    deactivate: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canDeactivate: (record) => record.status === 'draft',
    actionLabel: 'Void',
    transitions: [
      {
        from: 'draft',
        action: 'submit',
        label: 'Submit',
        fields: [],
        roles: ['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK'],
      },
      {
        from: 'recorded',
        action: 'verify',
        label: 'Verify',
        fields: [],
        roles: ['HQ_ADMIN', 'FACTORY_MANAGER'],
      },
    ],
  },
  '/api/v1/collections/factory-receipts/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
  },
  '/api/v1/logistics/drivers/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canEdit: (record) => record.status === 'active',
    deactivate: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canDeactivate: (record) => record.status === 'active',
  },
  '/api/v1/logistics/vehicles/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canEdit: (record) => record.status === 'active',
    deactivate: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canDeactivate: (record) => record.status === 'active',
  },
  '/api/v1/logistics/routes/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canEdit: (record) => record.status === 'active',
    deactivate: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canDeactivate: (record) => record.status === 'active',
  },
  '/api/v1/logistics/route-stops/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER'],
  },
  '/api/v1/logistics/trips/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canEdit: (record) => record.status === 'planned',
    deactivate: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canDeactivate: (record) => ['planned', 'in_progress'].includes(record.status),
    actionLabel: 'Cancel',
    transitions: [
      {
        from: 'planned',
        action: 'dispatch',
        label: 'Dispatch',
        fields: [{ name: 'departure_time', label: 'Departure time', type: 'time', required: true }],
      },
      {
        from: 'in_progress',
        action: 'complete',
        label: 'Complete',
        fields: [{ name: 'arrival_time', label: 'Arrival time', type: 'time', required: true }],
      },
    ],
  },
  '/api/v1/processing/batches/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    edit: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    canEdit: (record) => record.status === 'draft',
  },
  '/api/v1/processing/production/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
  },
  '/api/v1/processing/tea-lots/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
  },
  '/api/v1/processing/allocations/': {
    create: ['HQ_ADMIN', 'FACTORY_MANAGER'],
  },
  '/api/v1/finance/tea-sales/': {
    create: ['HQ_ADMIN'],
  },
  '/api/v1/finance/export-shipments/': {
    create: ['HQ_ADMIN'],
  },
  '/api/v1/accounts/users/': {
    create: ['HQ_ADMIN'],
    edit: ['HQ_ADMIN'],
    deactivate: ['HQ_ADMIN'],
  },
  '/api/v1/accounts/scopes/': {
    create: ['HQ_ADMIN'],
    edit: ['HQ_ADMIN'],
  },
}

const accessTabs = [
  {
    label: 'Users',
    path: '/api/v1/accounts/users/',
    columns: [
      ['username', 'Username'],
      ['email', 'Email'],
      ['first_name', 'First name'],
      ['last_name', 'Last name'],
      ['code', 'Account code'],
      ['is_active', 'Active'],
    ],
  },
  {
    label: 'Role scopes',
    path: '/api/v1/accounts/scopes/',
    columns: [
      ['user', 'User ID'],
      ['role', 'Role ID'],
      ['scope_type', 'Scope type'],
      ['factory', 'Factory ID'],
      ['buying_centre', 'Buying centre ID'],
      ['farmer', 'Farmer ID'],
    ],
  },
]

function ResourceManager({
  endpoint,
  title,
  user,
  onMutated,
  children,
}) {
  const [editor, setEditor] = useState(null)
  const policy = resourcePolicies[endpoint]
  if (!policy) return children(() => null)

  const canCreate = policy.create?.includes(user.role)
  const canEdit = policy.edit?.includes(user.role)
  const canDeactivate = policy.deactivate?.includes(user.role)
  const actions = (record) => {
    const editable = canEdit && (!policy.canEdit || policy.canEdit(record))
    const deactivatable = canDeactivate
      && (!policy.canDeactivate || policy.canDeactivate(record))
    const transitions = (policy.transitions ?? [])
      .filter((transition) => (
        transition.from === record.status
        && (!transition.roles || transition.roles.includes(user.role))
      ))
    if (!editable && !deactivatable && transitions.length === 0) return null
    return (
      <div className="resource-row-actions">
        {editable && (
          <button onClick={() => setEditor({ mode: 'edit', record })} type="button">Edit</button>
        )}
        {deactivatable && (
          <button
            onClick={() => setEditor({ mode: 'deactivate', record })}
            type="button"
          >{policy.actionLabel || 'Deactivate'}</button>
        )}
        {transitions.map((transition) => (
          <button
            key={transition.action}
            onClick={() => setEditor({ mode: 'transition', record, transition })}
            type="button"
          >{transition.label}</button>
        ))}
      </div>
    )
  }

  return (
    <>
      {canCreate && (
        <div className="resource-create-action">
          <calcite-button
            onClick={() => setEditor({ mode: 'create', record: null })}
            scale="s"
          >Create {title}</calcite-button>
        </div>
      )}
      {children(actions)}
      {editor && (
        <ResourceEditor
          actionLabel={policy.actionLabel}
          canWrite
          endpoint={endpoint}
          mode={editor.mode}
          transition={editor.transition}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null)
            onMutated()
          }}
          record={editor.record}
          title={title}
        />
      )}
    </>
  )
}

function Pagination({ count, page, setPage }) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
  if (pages <= 1) return null
  return (
    <div className="operations-pagination">
      <span>{formatNumber(count)} records · page {page} of {pages}</span>
      <div>
        <calcite-button
          appearance="outline"
          disabled={page <= 1}
          onClick={() => setPage((current) => current - 1)}
          scale="s"
        >Previous</calcite-button>
        <calcite-button
          appearance="outline"
          disabled={page >= pages}
          onClick={() => setPage((current) => current + 1)}
          scale="s"
        >Next</calcite-button>
      </div>
    </div>
  )
}

function useCalciteSearch(setSearch) {
  const inputRef = useRef(null)
  useEffect(() => {
    const input = inputRef.current
    if (!input) return undefined
    const handleInput = (event) => setSearch(event.currentTarget.value)
    input.addEventListener('calciteInput', handleInput)
    return () => input.removeEventListener('calciteInput', handleInput)
  }, [setSearch])
  return inputRef
}

function WorkspaceMap({ locations, onLocationSelected, focusLocationKey, className = '' }) {
  return (
    <Suspense fallback={<div className="operations-map-loading"><calcite-loader active label="Loading map" /></div>}>
      <OperationalMap
        className="operations-map-frame"
        emptyMessage="No mapped locations are available in this scope."
        focusLocationKey={focusLocationKey}
        locations={locations}
        onLocationSelected={onLocationSelected}
        showMapTools
        alwaysRenderMap
        mapClassName={className}
      />
    </Suspense>
  )
}

function overviewMetrics(dashboard) {
  if (!dashboard) return []
  return [
    { label: 'Factories', value: formatNumber(dashboard.factories) },
    { label: 'Buying centres', value: formatNumber(dashboard.buying_centres), note: `${formatNumber(dashboard.active_buying_centres)} active` },
    { label: 'Farmers', value: formatNumber(dashboard.farmers), note: `${formatNumber(dashboard.active_farmers)} active` },
    { label: 'Vehicles', value: formatNumber(dashboard.vehicles), note: `${formatNumber(dashboard.active_vehicles)} active` },
    { label: 'Drivers', value: formatNumber(dashboard.drivers), note: `${formatNumber(dashboard.active_drivers)} active` },
    { label: 'Routes', value: formatNumber(dashboard.routes), note: `${formatNumber(dashboard.active_routes)} active` },
    { label: 'Trips planned', value: formatNumber(dashboard.planned_trips) },
    { label: 'Trips in progress', value: formatNumber(dashboard.in_progress_trips) },
    { label: 'Trips completed', value: formatNumber(dashboard.completed_trips) },
    { label: 'Open alerts', value: formatNumber(dashboard.open_alerts) },
    { label: 'Green leaf collected today', value: `${formatNumber(dashboard.green_leaf_kg_today, 3)} kg` },
    ...(dashboard.green_leaf_received_kg === undefined
      ? []
      : [
          { label: 'Green leaf collected', value: `${formatNumber(dashboard.green_leaf_collected_kg, 3)} kg`, note: 'Recorded collection records' },
          { label: 'Green leaf dispatched', value: `${formatNumber(dashboard.green_leaf_dispatched_kg, 3)} kg`, note: 'Recorded factory receipts' },
          { label: 'Green leaf received', value: `${formatNumber(dashboard.green_leaf_received_kg, 3)} kg`, note: 'Recorded factory receipts' },
          { label: 'Green leaf processed', value: `${formatNumber(dashboard.green_leaf_processed_kg, 3)} kg`, note: 'Recorded processing batches' },
          { label: 'Made tea produced', value: `${formatNumber(dashboard.made_tea_output_kg, 3)} kg`, note: 'Recorded production records' },
          { label: 'Tea lots', value: formatNumber(dashboard.tea_lots), note: `${formatNumber(dashboard.tea_lot_quantity_kg, 3)} kg recorded` },
        ]),
  ]
}

function OverviewWorkspace() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [state, setState] = useState({ requestKey: '', error: '', dashboard: null, locations: [] })
  const [reload, setReload] = useState(0)
  const period = '30'
  const dashboardPath = user.role === 'FACTORY_MANAGER' && user.scope?.factory_id
    ? `/api/v1/intelligence/dashboard/factories/${user.scope.factory_id}/`
    : '/api/v1/intelligence/dashboard/'
  const requestKey = `${dashboardPath}|${period}|${reload}`

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      apiRequest(dashboardPath, { signal: controller.signal }),
      getNetworkMap(controller.signal, period),
    ])
      .then(([dashboard, locations]) => {
        setState({ requestKey, error: '', dashboard, locations })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setState({
          requestKey,
          error: operationsRequestMessage(error),
          dashboard: null,
          locations: [],
        })
      })
    return () => controller.abort()
  }, [dashboardPath, period, reload, requestKey])

  const loading = state.requestKey !== requestKey
  const error = loading ? '' : state.error

  const openLocation = (location) => {
    if (location.type === 'factory') {
      navigate(`/workspace/factories?factory=${encodeURIComponent(location.id)}`)
    } else if (location.type === 'buying_centre') {
      navigate(`/workspace/centres/${encodeURIComponent(location.id)}`)
    }
  }

  return (
    <section className="operations-page">
      <PageHeading
        eyebrow="Network intelligence"
        title="Operational overview"
        description="A scoped view of the supply network built from recorded locations and operational activity."
        actions={<span className="operations-as-of">Updated {state.dashboard?.as_of ? new Date(state.dashboard.as_of).toLocaleString() : '—'}</span>}
      />
      {error && <RequestState error={error} retry={() => setReload((value) => value + 1)} />}
      {loading && <RequestState loading />}
      {!loading && !error && (
        <>
          <MetricGrid metrics={overviewMetrics(state.dashboard)} />
          {user.role === 'HQ_ADMIN' && (
            <HqNetworkIntelligence financial={state.dashboard?.financial} />
          )}
          <section className="operations-panel">
            <div className="operations-panel-heading">
              <div>
                <h2>Supply network</h2>
                <p>Factory and buying-centre points are shown at their stored coordinates.</p>
              </div>
              <Link className="operations-text-link" to="/workspace/spatial">Open spatial intelligence</Link>
            </div>
            <WorkspaceMap locations={state.locations} onLocationSelected={openLocation} />
          </section>
          <div className="operations-shortcuts">
            <Link to="/workspace/factories"><Icon name="building-index" /> Factory intelligence</Link>
            <Link to="/workspace/logistics"><Icon name="truck-travel-mode" /> Logistics and trips</Link>
            <Link to="/workspace/processing"><Icon name="gear" /> Processing records</Link>
          </div>
        </>
      )}
    </section>
  )
}

function HqNetworkIntelligence({ financial }) {
  const [factories, setFactories] = useState({ loading: true, error: '', records: [] })
  const [alerts, setAlerts] = useState({ requestKey: '', error: '', records: [], count: 0 })
  const [factoryIds, setFactoryIds] = useState(['', ''])
  const [comparison, setComparison] = useState({ requestKey: '', error: '', records: [] })
  const [alertsPage, setAlertsPage] = useState(1)
  const [reload, setReload] = useState(0)
  const factorySelectRefs = useRef([])
  const factoryIdsKey = factoryIds.join('|')
  const comparisonRequestKey = `${factoryIdsKey}|${reload}`

  useEffect(() => {
    const controller = new AbortController()
    getPage('/api/v1/geography/factories/?ordering=name', controller.signal)
      .then((data) => {
        setFactories({ loading: false, error: '', records: data.results })
        setFactoryIds((current) => (
          current.some((id) => !id || !data.results.some((factory) => String(factory.id) === id))
            ? [String(data.results[0]?.id ?? ''), String(data.results[1]?.id ?? '')]
            : current
        ))
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setFactories({
          loading: false,
          error: operationsRequestMessage(error),
          records: [],
        })
      })
    return () => controller.abort()
  }, [reload])

  useEffect(() => {
    const controller = new AbortController()
    getPage(withQuery('/api/v1/intelligence/alerts/', {
      page: alertsPage,
      status: 'open',
      ordering: '-created_at',
    }), controller.signal)
      .then((data) => setAlerts({
        requestKey: `${alertsPage}|${reload}`,
        error: '',
        records: data.results,
        count: data.count,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setAlerts({
          requestKey: `${alertsPage}|${reload}`,
          error: operationsRequestMessage(error),
          records: [],
          count: 0,
        })
      })
    return () => controller.abort()
  }, [alertsPage, reload])

  useEffect(() => {
    const listeners = factorySelectRefs.current.map((select, index) => {
      if (!select) return null
      const handleChange = (event) => {
        setFactoryIds((current) => {
          const next = [...current]
          next[index] = event.currentTarget.value
          return next
        })
      }
      select.addEventListener('calciteSelectChange', handleChange)
      return () => select.removeEventListener('calciteSelectChange', handleChange)
    })
    return () => listeners.forEach((removeListener) => removeListener?.())
  }, [factories.records.length])

  useEffect(() => {
    factorySelectRefs.current.forEach((select, index) => {
      if (select) select.value = factoryIds[index] ?? ''
    })
  }, [factories.records, factoryIds])

  useEffect(() => {
    if (!factoryIds[0] || !factoryIds[1] || factoryIds[0] === factoryIds[1]) {
      return undefined
    }

    const controller = new AbortController()
    Promise.all(factoryIds.map((id) => apiRequest(
      `/api/v1/intelligence/dashboard/factories/${encodeURIComponent(id)}/`,
      { signal: controller.signal },
    )))
      .then((records) => setComparison({
        requestKey: comparisonRequestKey,
        error: '',
        records,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setComparison({
          requestKey: comparisonRequestKey,
          error: operationsRequestMessage(error),
          records: [],
        })
      })
    return () => controller.abort()
  }, [comparisonRequestKey, factoryIds])

  const canCompare = Boolean(factoryIds[0] && factoryIds[1] && factoryIds[0] !== factoryIds[1])
  const comparisonLoading = canCompare && comparison.requestKey !== comparisonRequestKey
  const comparisonError = !canCompare || comparisonLoading ? '' : comparison.error
  const comparisonRecords = canCompare && comparison.requestKey === comparisonRequestKey
    ? comparison.records
    : []
  const alertsLoading = alerts.requestKey !== `${alertsPage}|${reload}`
  const metricRows = [
    ['Buying centres', 'buying_centres', false],
    ['Farmers', 'farmers', false],
    ['Active vehicles', 'active_vehicles', false],
    ['Active routes', 'active_routes', false],
    ['Planned trips', 'planned_trips', false],
    ['Trips in progress', 'in_progress_trips', false],
    ['Completed trips', 'completed_trips', false],
    ['Factory receipts', 'factory_receipts', false],
    ['Green leaf collected (kg)', 'green_leaf_collected_kg', true],
    ['Green leaf dispatched (kg)', 'green_leaf_dispatched_kg', true],
    ['Green leaf received (kg)', 'green_leaf_received_kg', true],
    ['Green leaf input (kg)', 'green_leaf_input_kg', true],
    ['Green leaf processed (kg)', 'green_leaf_processed_kg', true],
    ['Made tea produced (kg)', 'made_tea_output_kg', true],
    ['Calculated production yield', 'production_yield', false],
    ['Tea lots', 'tea_lots', false],
  ]

  return (
    <div className="hq-intelligence-grid">
      <section className="operations-panel">
        <div className="operations-panel-heading">
          <div>
            <h2>Factory comparison</h2>
            <p>Compare the same all-record reporting window; underlying records remain available in each factory profile.</p>
          </div>
        </div>
        {factories.error && <RequestState error={factories.error} retry={() => setReload((value) => value + 1)} />}
        {factories.loading && <RequestState loading />}
        {!factories.loading && !factories.error && factories.records.length < 2 && (
          <RequestState empty="At least two factories in your scope are needed for a comparison." />
        )}
        {!factories.loading && !factories.error && factories.records.length >= 2 && (
          <>
            <div className="comparison-filters">
              {[0, 1].map((index) => (
                <label key={index}>
                  <span>{index === 0 ? 'Factory A' : 'Factory B'}</span>
                  <calcite-select
                    ref={(select) => { factorySelectRefs.current[index] = select }}
                    value={factoryIds[index]}
                    scale="m"
                  >
                    {factories.records.map((factory) => (
                      <calcite-option key={factory.id} value={String(factory.id)}>
                        {factory.name}
                      </calcite-option>
                    ))}
                  </calcite-select>
                </label>
              ))}
            </div>
            {factoryIds[0] === factoryIds[1]
              ? <RequestState empty="Choose two different factories to compare." />
              : comparisonError
                ? <RequestState error={comparisonError} retry={() => setReload((value) => value + 1)} />
                : comparisonLoading
                  ? <RequestState loading />
                  : comparisonRecords.length === 2 && (
                    <>
                      <div className="operations-table-wrap">
                        <table className="operations-table">
                          <thead>
                            <tr>
                              <th scope="col">Measure</th>
                              {comparisonRecords.map((record) => (
                                <th key={record.factory.id} scope="col">
                                  <Link
                                    className="operations-text-link"
                                    to={`/workspace/factories?factory=${encodeURIComponent(record.factory.id)}`}
                                  >{record.factory.name}</Link>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {metricRows.map(([label, key, isWeight]) => (
                              <tr key={key}>
                                <td>{label}</td>
                                {comparisonRecords.map((record) => (
                                  <td key={record.factory.id}>
                                    {isWeight
                                      ? formatNumber(record[key], 3)
                                      : key === 'production_yield'
                                        ? formatProductionYield(record.made_tea_output_kg, record.green_leaf_input_kg)
                                        : formatNumber(record[key])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="factory-record-grid">
                        {comparisonRecords.map((record) => (
                          <div key={record.factory.id}>
                            <h3>{record.factory.name} · financial records by currency</h3>
                            <RecordTable
                              columns={[
                                ['currency', 'Currency'],
                                ['is_synthetic', 'Synthetic data'],
                                ['records', 'Records'],
                                ['amount_due', 'Farmer payments due'],
                                ['amount_paid', 'Farmer payments paid'],
                                ['outstanding_amount', 'Outstanding'],
                              ]}
                              records={record.financial?.farmer_payments}
                              emptyMessage="No farmer payment summaries are available."
                            />
                            <RecordTable
                              columns={[
                                ['currency', 'Currency'],
                                ['is_synthetic', 'Synthetic data'],
                                ['quantity_kg', 'Sales quantity (kg)'],
                                ['gross_amount', 'Gross sales'],
                                ['net_amount', 'Net sales'],
                              ]}
                              records={record.financial?.tea_sales}
                              emptyMessage="No tea sales are available."
                            />
                            <RecordTable
                              columns={[
                                ['currency', 'Currency'],
                                ['is_synthetic', 'Synthetic data'],
                                ['quantity_kg', 'Export quantity (kg)'],
                                ['gross_amount', 'Shipment value'],
                                ['gross_amount_kes', 'Shipment value (KES)'],
                              ]}
                              records={record.financial?.export_shipments}
                              emptyMessage="No export shipment summaries are available."
                            />
                          </div>
                        ))}
                      </div>
                      <p className="operations-integrity-note">
                        Financial values remain separated by currency. Export shipments are not added to tea-sale revenue, and profitability is not calculated from incomplete cost data.
                      </p>
                    </>
                  )}
          </>
        )}
      </section>
      <section className="operations-panel">
        <div className="operations-panel-heading">
          <div>
            <h2>Operational exceptions</h2>
            <p>Only persisted alerts are shown; no conditions are invented to fill this list.</p>
          </div>
          <span>{formatNumber(alerts.count)} open alerts</span>
        </div>
        {!alertsLoading && alerts.error && <RequestState error={alerts.error} retry={() => setReload((value) => value + 1)} />}
        {alertsLoading && <RequestState loading />}
        {!alertsLoading && !alerts.error && !alerts.records.length && (
          <RequestState empty="No open alerts are recorded in the available scope." />
        )}
        {!alertsLoading && !alerts.error && alerts.records.length > 0 && (
          <div className="operations-table-wrap">
            <table className="operations-table">
              <thead>
                <tr>
                  <th scope="col">Alert</th>
                  <th scope="col">Severity</th>
                  <th scope="col">Affected entity</th>
                  <th scope="col">Detected</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {alerts.records.map((alert) => {
                  const target = alert.buying_centre
                    ? `/workspace/centres/${encodeURIComponent(alert.buying_centre)}`
                    : alert.factory
                      ? `/workspace/factories?factory=${encodeURIComponent(alert.factory)}`
                      : ''
                  return (
                    <tr key={alert.id}>
                      <td><strong>{alert.alert_type}</strong><br />{alert.message}</td>
                      <td>{alert.severity}</td>
                      <td>
                        {target
                          ? <Link className="operations-text-link" to={target}>{alert.buying_centre ? 'Buying centre' : 'Factory'} #{alert.buying_centre || alert.factory}</Link>
                          : 'Not linked'}
                      </td>
                      <td>{alert.created_at ? new Date(alert.created_at).toLocaleString() : '—'}</td>
                      <td>{alert.status}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <Pagination count={alerts.count} page={alertsPage} setPage={setAlertsPage} />
          </div>
        )}
      </section>
      <NetworkFinanceSummary financial={financial} />
    </div>
  )
}

function NetworkFinanceSummary({ financial }) {
  if (!financial) return null
  const paymentRecords = financial.farmer_payments ?? []
  const salesRecords = financial.tea_sales ?? []
  const shipmentRecords = financial.export_shipments ?? []
  const hasRecords = paymentRecords.length || salesRecords.length || shipmentRecords.length

  return (
    <section className="operations-panel hq-finance-summary">
      <div className="operations-panel-heading">
        <div>
          <h2>Financial and commercial visibility</h2>
          <p>Separate farmer payables, tea sales and export shipments; amounts are grouped by currency and synthetic-data status.</p>
        </div>
        <Link className="operations-text-link" to="/workspace/finance">Open financial records</Link>
      </div>
      {!hasRecords && <RequestState empty="No financial records are available in this scope." />}
      {Boolean(paymentRecords.length) && (
        <div className="finance-summary-table">
          <h3>Farmer payments</h3>
          <RecordTable
            columns={[
              ['currency', 'Currency'],
              ['is_synthetic', 'Synthetic data'],
              ['records', 'Records'],
              ['pending_records', 'Pending'],
              ['partial_records', 'Partial'],
              ['paid_records', 'Paid'],
              ['amount_due', 'Amount due'],
              ['amount_paid', 'Amount paid'],
              ['outstanding_amount', 'Outstanding'],
            ]}
            records={paymentRecords}
          />
        </div>
      )}
      {Boolean(salesRecords.length) && (
        <div className="finance-summary-table">
          <h3>Tea sales</h3>
          <RecordTable
            columns={[
              ['currency', 'Currency'],
              ['is_synthetic', 'Synthetic data'],
              ['records', 'Records'],
              ['quantity_kg', 'Quantity (kg)'],
              ['gross_amount', 'Gross sales'],
              ['net_amount', 'Net sales'],
            ]}
            records={salesRecords}
          />
        </div>
      )}
      {Boolean(shipmentRecords.length) && (
        <div className="finance-summary-table">
          <h3>Export shipments</h3>
          <RecordTable
            columns={[
              ['currency', 'Currency'],
              ['is_synthetic', 'Synthetic data'],
              ['records', 'Records'],
              ['quantity_kg', 'Quantity (kg)'],
              ['gross_amount', 'Shipment value'],
              ['gross_amount_kes', 'Shipment value (KES)'],
            ]}
            records={shipmentRecords}
          />
        </div>
      )}
      <p className="operations-integrity-note">
        Export shipments are a fulfilment view of sales, not additional sales revenue. These figures do not establish profitability because operating costs are not represented.
      </p>
    </section>
  )
}

function AuditWorkspace() {
  const [state, setState] = useState({ requestKey: '', error: '', records: [], count: 0 })
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const endpoint = withQuery('/api/v1/intelligence/audit-logs/', {
    page,
    ordering: '-created_at',
  })
  const requestKey = `${endpoint}|${reload}`

  useEffect(() => {
    const controller = new AbortController()
    getPage(endpoint, controller.signal)
      .then((data) => setState({
        requestKey,
        error: '',
        records: data.results,
        count: data.count,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setState({
          requestKey,
          error: operationsRequestMessage(error),
          records: [],
          count: 0,
        })
      })
    return () => controller.abort()
  }, [endpoint, requestKey])

  const loading = state.requestKey !== requestKey
  const error = loading ? '' : state.error

  return (
    <section className="operations-page">
      <PageHeading
        eyebrow="HQ accountability"
        title="Audit log"
        description="Review append-only changes recorded by the backend. Access is enforced by the audit API."
        actions={<calcite-button appearance="outline" onClick={() => setReload((value) => value + 1)}>Refresh</calcite-button>}
      />
      {error && <RequestState error={error} retry={() => setReload((value) => value + 1)} />}
      {loading && <RequestState loading />}
      {!loading && !error && !state.records.length && (
        <RequestState empty="No audit entries are available in this scope." />
      )}
      {!loading && !error && state.records.length > 0 && (
        <>
          <div className="operations-table-wrap operations-panel">
            <table className="operations-table">
              <thead>
                <tr>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Resource</th>
                  <th scope="col">Record</th>
                  <th scope="col">Changes</th>
                </tr>
              </thead>
              <tbody>
                {state.records.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.created_at ? new Date(entry.created_at).toLocaleString() : '—'}</td>
                    <td>{present(entry.actor_username)}</td>
                    <td>{entry.action}</td>
                    <td>{entry.model_label}</td>
                    <td>{entry.object_code}</td>
                    <td>
                      <details>
                        <summary>View recorded changes</summary>
                        <pre className="audit-changes">{JSON.stringify(entry.changes, null, 2)}</pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination count={state.count} page={page} setPage={setPage} />
        </>
      )}
    </section>
  )
}

function FactoriesWorkspace() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedFactoryId = searchParams.get('factory') || ''
  const [network, setNetwork] = useState({ requestKey: '', error: '', factories: [], locations: [] })
  const [detail, setDetail] = useState({ requestKey: '', error: '', dashboard: null, records: [] })
  const [activeTab, setActiveTab] = useState('centres')
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [factoryEditor, setFactoryEditor] = useState(null)
  const selectedFactory = network.factories.find((factory) => String(factory.id) === selectedFactoryId)
  const availableFactoryTabs = user.role === 'HQ_ADMIN'
    ? [...factoryTabs, factoryFinanceTab]
    : factoryTabs
  const selectedFactoryIdRef = useRef(selectedFactoryId)
  const networkRequestKey = String(reload)
  const detailRequestKey = `${selectedFactoryId}|${activeTab}|${page}|${reload}`

  useEffect(() => {
    selectedFactoryIdRef.current = selectedFactoryId
  }, [selectedFactoryId])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      getPage('/api/v1/geography/factories/?ordering=name', controller.signal),
      getNetworkMap(controller.signal, 'all'),
    ])
      .then(([factories, locations]) => {
      setNetwork({
        requestKey: networkRequestKey,
        error: '',
        factories: factories.results,
        locations,
      })
        if (!selectedFactoryIdRef.current && factories.results[0]) {
          setSearchParams({ factory: String(factories.results[0].id) }, { replace: true })
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setNetwork({
          requestKey: networkRequestKey,
          error: operationsRequestMessage(error),
          factories: [],
          locations: [],
        })
      })
    return () => controller.abort()
  }, [networkRequestKey, setSearchParams])

  useEffect(() => {
    if (!selectedFactoryId) return undefined
    const controller = new AbortController()
    const factoryFilter = { factory: selectedFactoryId, page }
    const dashboard = apiRequest(
      `/api/v1/intelligence/dashboard/factories/${encodeURIComponent(selectedFactoryId)}/`,
      { signal: controller.signal },
    )
    let recordsRequest
    if (activeTab === 'centres') {
      recordsRequest = getPage(withQuery('/api/v1/geography/buying-centres/', factoryFilter), controller.signal)
    } else if (activeTab === 'transport') {
      recordsRequest = Promise.all([
        getPage(withQuery('/api/v1/logistics/routes/', { ...factoryFilter, ordering: 'name' }), controller.signal),
        getPage(withQuery('/api/v1/logistics/trips/', { ...factoryFilter, ordering: '-trip_date' }), controller.signal),
      ])
    } else if (activeTab === 'receipts') {
      recordsRequest = getPage(withQuery('/api/v1/collections/factory-receipts/', { ...factoryFilter, ordering: '-receipt_date' }), controller.signal)
    } else if (activeTab === 'finance' && user.role === 'HQ_ADMIN') {
      recordsRequest = Promise.all([
        getPage(withQuery('/api/v1/finance/tea-sales/', { ...factoryFilter, ordering: '-sale_date' }), controller.signal),
        getPage(withQuery('/api/v1/finance/export-shipments/', { ...factoryFilter, ordering: '-shipment_date' }), controller.signal),
      ])
    } else if (activeTab === 'lots') {
      recordsRequest = Promise.all([
        getPage(withQuery('/api/v1/processing/tea-lots/', { ...factoryFilter, ordering: '-lot_date' }), controller.signal),
        getPage(withQuery('/api/v1/processing/allocations/', { ...factoryFilter, ordering: '-code' }), controller.signal),
      ])
    } else {
      recordsRequest = Promise.all([
        getPage(withQuery('/api/v1/processing/batches/', { ...factoryFilter, ordering: '-processing_start_date' }), controller.signal),
        getPage(withQuery('/api/v1/processing/production/', { ...factoryFilter, ordering: '-production_date' }), controller.signal),
      ])
    }

    Promise.all([dashboard, recordsRequest])
      .then(([dashboardData, records]) => {
        setDetail({
          requestKey: detailRequestKey,
          error: '',
          dashboard: dashboardData,
          records: Array.isArray(records) ? records : [records],
        })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setDetail({
          requestKey: detailRequestKey,
          error: operationsRequestMessage(error),
          dashboard: null,
          records: [],
        })
      })
    return () => controller.abort()
  }, [activeTab, detailRequestKey, page, reload, selectedFactoryId, user.role])

  const features = useMemo(() => {
    if (!selectedFactoryId) return network.locations
    return network.locations.filter((location) => (
      (location.type === 'factory' && String(location.id) === selectedFactoryId)
      || (location.type === 'buying_centre' && String(location.factory_id) === selectedFactoryId)
    ))
  }, [network.locations, selectedFactoryId])

  const openLocation = (location) => {
    if (location.type === 'factory') {
      setSearchParams({ factory: String(location.id) })
    } else if (location.type === 'buying_centre') {
      navigate(`/workspace/centres/${encodeURIComponent(location.id)}`)
    }
  }

  const selectTab = (tab) => {
    setActiveTab(tab)
    setPage(1)
  }

  const networkLoading = network.requestKey !== networkRequestKey
  const networkError = networkLoading ? '' : network.error
  const detailLoading = Boolean(selectedFactoryId) && detail.requestKey !== detailRequestKey
  const detailError = detailLoading ? '' : detail.error
  const summary = detail.requestKey === detailRequestKey ? detail.dashboard : null
  const activeTabDefinition = availableFactoryTabs.find((tab) => tab.id === activeTab)
  const detailRecords = detail.requestKey === detailRequestKey ? detail.records : []

  return (
    <section className="operations-page">
      <PageHeading
        eyebrow="Factory intelligence"
        title="Factories"
        description="Explore each factory's assigned centres, linked transport, receipts and recorded processing."
        actions={user.role === 'HQ_ADMIN' && (
          <div className="resource-row-actions">
            <calcite-button onClick={() => setFactoryEditor({ mode: 'create', record: null })} scale="s">
              Create factory
            </calcite-button>
            {selectedFactory && (
              <>
                <calcite-button
                  appearance="outline"
                  onClick={() => setFactoryEditor({ mode: 'edit', record: selectedFactory })}
                  scale="s"
                >Edit factory</calcite-button>
                <calcite-button
                  appearance="outline"
                  onClick={() => setFactoryEditor({ mode: 'deactivate', record: selectedFactory })}
                  scale="s"
                >Deactivate</calcite-button>
              </>
            )}
          </div>
        )}
      />
      {factoryEditor && (
        <ResourceEditor
          actionLabel="Deactivate"
          canWrite
          endpoint="/api/v1/geography/factories/"
          mode={factoryEditor.mode}
          onClose={() => setFactoryEditor(null)}
          onSaved={() => {
            setFactoryEditor(null)
            setReload((value) => value + 1)
          }}
          record={factoryEditor.record}
          title="factory"
        />
      )}
      {networkError && <RequestState error={networkError} retry={() => setReload((value) => value + 1)} />}
      {networkLoading && <RequestState loading />}
      {!networkLoading && !networkError && network.factories.length === 0 && (
        <RequestState empty="No factories are available in this account's scope." />
      )}
      {!networkLoading && !networkError && network.factories.length > 0 && (
        <div className="factory-layout">
          <aside className="factory-directory operations-panel">
            <div className="operations-panel-heading">
              <div>
                <h2>Factory directory</h2>
                <p>{formatNumber(network.factories.length)} available records</p>
              </div>
            </div>
            <div className="factory-directory-list">
              {network.factories.map((factory) => (
                <button
                  aria-current={String(factory.id) === selectedFactoryId ? 'page' : undefined}
                  className="factory-directory-item"
                  key={factory.id}
                  onClick={() => setSearchParams({ factory: String(factory.id) })}
                  type="button"
                >
                  <Icon name="building-index" />
                  <span><strong>{factory.name}</strong><small>{factory.code} · {factory.county_name || factory.county}</small></span>
                  <Icon name="chevron-right" scale="s" />
                </button>
              ))}
            </div>
          </aside>
          <div className="factory-detail">
            {selectedFactory && (
              <>
                <section className="operations-panel factory-map-panel">
                  <div className="operations-panel-heading">
                    <div>
                      <h2>{selectedFactory.name}</h2>
                      <p>{selectedFactory.code} · {selectedFactory.county_name || selectedFactory.county} · {selectedFactory.status}</p>
                    </div>
                    <Link className="operations-text-link" to={`/workspace/spatial?factory=${encodeURIComponent(selectedFactory.id)}`}>Network map</Link>
                  </div>
                  <p className="operations-map-note">
                    The map shows stored points and current centre assignments, not an official catchment boundary or road route. Review each centre's assignment source and verification before treating the relationship as confirmed.
                  </p>
                  <WorkspaceMap
                    className="factory-map"
                    focusLocationKey={`factory:${selectedFactory.id}`}
                    locations={features}
                    onLocationSelected={openLocation}
                  />
                </section>
                <MetricGrid metrics={[
                  { label: 'Assigned centres', value: formatNumber(summary?.buying_centres) },
                  { label: 'Associated farmers', value: formatNumber(summary?.farmers) },
                  { label: 'Green leaf dispatched', value: summary ? `${formatNumber(summary.green_leaf_dispatched_kg, 3)} kg` : 'Unavailable', note: 'All recorded factory receipts' },
                  { label: 'Green leaf received', value: summary ? `${formatNumber(summary.green_leaf_received_kg, 3)} kg` : 'Unavailable', note: 'All recorded factory receipts' },
                  { label: 'Trips in progress', value: formatNumber(summary?.in_progress_trips) },
                  { label: 'Factory receipts', value: formatNumber(summary?.factory_receipts) },
                  { label: 'Processing batches', value: formatNumber(summary?.processing_batches), note: `${formatNumber(summary?.open_processing_batches)} without an end date` },
                  { label: 'Green leaf processed', value: summary ? `${formatNumber(summary.green_leaf_processed_kg, 3)} kg` : 'Unavailable' },
                  { label: 'Made tea output', value: summary ? `${formatNumber(summary.made_tea_output_kg, 3)} kg` : 'Unavailable' },
                  { label: 'Calculated production yield', value: summary ? formatProductionYield(summary.made_tea_output_kg, summary.green_leaf_input_kg) : 'Unavailable', note: 'Made tea output ÷ green leaf input' },
                  { label: 'Tea lots', value: formatNumber(summary?.tea_lots) },
                ]} />
                <section className="operations-panel">
                  <div className="operations-panel-heading">
                    <div>
                      <h2>{activeTabDefinition?.label}</h2>
                      <p>Records are retrieved from the factory-scoped API.</p>
                    </div>
                  </div>
                  <nav className="operations-tabs" aria-label="Factory records">
                    {availableFactoryTabs.map((tab) => (
                      <button
                        aria-current={activeTab === tab.id ? 'page' : undefined}
                        className={activeTab === tab.id ? 'operations-tab active' : 'operations-tab'}
                        key={tab.id}
                        onClick={() => selectTab(tab.id)}
                        type="button"
                      >{tab.label}</button>
                    ))}
                  </nav>
                  {detailError && <RequestState error={detailError} retry={() => setReload((value) => value + 1)} />}
                  {detailLoading && <RequestState loading />}
                  {!detailLoading && !detailError && activeTab === 'centres' && (
                    <>
                      <RecordTable
                        columns={[
                          ['name', 'Buying centre'],
                          ['code', 'Centre ID'],
                          ['county_name', 'County'],
                          ['farmer_count', 'Farmers'],
                          ['green_leaf_collected_kg', 'Collected (kg)'],
                          ['status', 'Status'],
                        ]}
                        records={detailRecords[0]?.results}
                        emptyMessage="No buying centres are currently assigned to this factory."
                      />
                      <div className="operations-panel-footer">
                        <Link className="operations-text-link" to="/workspace/centres">Open buying-centre intelligence</Link>
                      </div>
                      <Pagination count={detailRecords[0]?.count ?? 0} page={page} setPage={setPage} />
                    </>
                  )}
                  {!detailLoading && !detailError && activeTab === 'transport' && (
                    <div className="factory-record-grid">
                      <div>
                        <h3>Routes</h3>
                        <RecordTable
                          columns={[
                            ['name', 'Route'],
                            ['code', 'Route ID'],
                            ['status', 'Status'],
                            ['route_stops', 'Recorded stops'],
                          ]}
                          records={detailRecords[0]?.results}
                          emptyMessage="No routes are recorded for this factory."
                        />
                        <Pagination count={detailRecords[0]?.count ?? 0} page={page} setPage={setPage} />
                      </div>
                      <div>
                        <h3>Trips</h3>
                        <RecordTable
                          columns={[
                            ['trip_date', 'Date'],
                            ['route_name', 'Route'],
                            ['vehicle_registration', 'Vehicle'],
                            ['driver_name', 'Driver'],
                            ['status', 'Status'],
                          ]}
                          records={detailRecords[1]?.results}
                          emptyMessage="No vehicle trips are recorded for this factory."
                        />
                        <Pagination count={detailRecords[1]?.count ?? 0} page={page} setPage={setPage} />
                      </div>
                    </div>
                  )}
                  {!detailLoading && !detailError && activeTab === 'receipts' && (
                    <>
                      <RecordTable
                        columns={[
                          ['code', 'Receipt'],
                          ['receipt_date', 'Date'],
                          ['dispatched_weight_kg', 'Dispatched (kg)'],
                          ['received_weight_kg', 'Received (kg)'],
                          ['dispatch_variance_kg', 'Dispatch variance (kg)'],
                        ]}
                        records={detailRecords[0]?.results}
                        emptyMessage="No factory receipts are recorded for this factory."
                      />
                      <p className="operations-integrity-note">
                        Dispatch variance = dispatched minus received. A positive value is a recorded difference for investigation, not proof of loss.
                      </p>
                      <Pagination count={detailRecords[0]?.count ?? 0} page={page} setPage={setPage} />
                    </>
                  )}
                  {!detailLoading && !detailError && activeTab === 'processing' && (
                    <div className="factory-record-grid">
                      <div>
                        <h3>Processing batches</h3>
                        <RecordTable
                          columns={[
                            ['code', 'Batch'],
                            ['processing_start_date', 'Started'],
                            ['green_leaf_input_kg', 'Input (kg)'],
                            ['green_leaf_processed_kg', 'Processed (kg)'],
                            ['status', 'Status'],
                          ]}
                          records={detailRecords[0]?.results}
                          emptyMessage="No processing batches are recorded."
                        />
                        <Pagination count={detailRecords[0]?.count ?? 0} page={page} setPage={setPage} />
                      </div>
                      <div>
                        <h3>Production records</h3>
                        <RecordTable
                          columns={[
                            ['code', 'Record'],
                            ['production_date', 'Date'],
                            ['made_tea_output_kg', 'Made tea (kg)'],
                            ['process_loss_kg', 'Process loss (kg)'],
                          ]}
                          records={detailRecords[1]?.results}
                          emptyMessage="No made-tea production records are available."
                        />
                        <Pagination count={detailRecords[1]?.count ?? 0} page={page} setPage={setPage} />
                      </div>
                    </div>
                  )}
                  {!detailLoading && !detailError && activeTab === 'lots' && (
                    <div className="factory-record-grid">
                      <div>
                        <h3>Tea lots</h3>
                        <RecordTable
                          columns={[
                            ['code', 'Lot'],
                            ['lot_date', 'Produced'],
                            ['quantity_kg', 'Quantity (kg)'],
                            ['status', 'Status'],
                          ]}
                          records={detailRecords[0]?.results}
                          emptyMessage="No tea lots are recorded for this factory."
                        />
                        <Pagination count={detailRecords[0]?.count ?? 0} page={page} setPage={setPage} />
                      </div>
                      <div>
                        <h3>Lot allocations</h3>
                        <RecordTable
                          columns={[
                            ['code', 'Allocation'],
                            ['tea_lot', 'Tea lot ID'],
                            ['production_record', 'Production record ID'],
                            ['allocated_kg', 'Allocated (kg)'],
                          ]}
                          records={detailRecords[1]?.results}
                          emptyMessage="No tea-lot allocations are recorded for this factory."
                        />
                        <Pagination count={detailRecords[1]?.count ?? 0} page={page} setPage={setPage} />
                      </div>
                    </div>
                  )}
                  {!detailLoading && !detailError && activeTab === 'finance' && user.role === 'HQ_ADMIN' && (
                    <>
                      <div className="factory-record-grid">
                        <div>
                          <h3>Tea sales</h3>
                          <RecordTable
                            columns={[
                              ['code', 'Sale'],
                              ['sale_date', 'Date'],
                              ['tea_lot', 'Tea lot ID'],
                              ['quantity_kg', 'Quantity (kg)'],
                              ['net_amount', 'Net amount'],
                              ['currency', 'Currency'],
                            ]}
                            records={detailRecords[0]?.results}
                            emptyMessage="No tea sales are recorded for this factory."
                          />
                          <Pagination count={detailRecords[0]?.count ?? 0} page={page} setPage={setPage} />
                        </div>
                        <div>
                          <h3>Export shipments</h3>
                          <RecordTable
                            columns={[
                              ['code', 'Shipment'],
                              ['shipment_date', 'Date'],
                              ['destination_placeholder', 'Destination'],
                              ['quantity_kg', 'Quantity (kg)'],
                              ['gross_amount', 'Gross amount'],
                              ['currency', 'Currency'],
                              ['status', 'Status'],
                            ]}
                            records={detailRecords[1]?.results}
                            emptyMessage="No export shipments are recorded for this factory."
                          />
                          <Pagination count={detailRecords[1]?.count ?? 0} page={page} setPage={setPage} />
                        </div>
                      </div>
                      <p className="operations-integrity-note">
                        Sales and shipment amounts retain their recorded currency. Shipment value is not added to tea-sale revenue.
                      </p>
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function LogisticsWorkspace() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('overview')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [resource, setResource] = useState({ requestKey: '', error: '', count: 0, records: [] })
  const [locations, setLocations] = useState([])
  const [selectedRouteId, setSelectedRouteId] = useState('')
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [tripDetails, setTripDetails] = useState({ requestKey: '', error: '', records: [] })
  const [tripFilters, setTripFilters] = useState({
    factory: '',
    route: '',
    vehicle: '',
    driver: '',
    status: '',
    date_from: '',
    date_to: '',
  })
  const [dashboard, setDashboard] = useState({ requestKey: '', error: '', data: null })
  const [reload, setReload] = useState(0)
  const tripFilterRefs = useRef({})
  const updateSearch = useCallback((value) => {
    setSearch(value)
    setPage(1)
  }, [setPage])
  const updateTripFilter = useCallback((key, value) => {
    setTripFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
    setSelectedTrip(null)
  }, [])
  const searchRef = useCalciteSearch(updateSearch)
  const activeDefinition = logisticsTabs.find((tab) => tab.id === activeTab)
  const isTripView = activeTab === 'trips' || activeTab === 'scheduling'
  const endpoint = activeTab === 'overview'
    ? ''
    : withQuery(activeDefinition.path, {
        page,
        search,
        ordering: activeTab === 'trips' || activeTab === 'scheduling'
          ? '-trip_date'
          : activeTab === 'routes'
            ? 'name'
            : activeTab === 'stops'
              ? 'stop_sequence'
              : undefined,
        ...(isTripView
          ? {
              ...tripFilters,
              status: activeTab === 'scheduling' ? 'planned' : tripFilters.status,
            }
          : {}),
      })
  const requestKey = `${endpoint}|${reload}`
  const dashboardPath = user.role === 'FACTORY_MANAGER' && user.scope?.factory_id
    ? `/api/v1/intelligence/dashboard/factories/${user.scope.factory_id}/`
    : '/api/v1/intelligence/dashboard/'

  useEffect(() => {
    if (activeTab !== 'overview') return undefined
    const controller = new AbortController()
    const summaryKey = `${dashboardPath}|${reload}`
    apiRequest(dashboardPath, { signal: controller.signal })
      .then((data) => setDashboard({ requestKey: summaryKey, error: '', data }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setDashboard({
          requestKey: summaryKey,
          error: operationsRequestMessage(error),
          data: null,
        })
      })
    return () => controller.abort()
  }, [activeTab, dashboardPath, reload])

  useEffect(() => {
    if (activeTab === 'overview') return undefined
    const controller = new AbortController()
    const requests = [getPage(endpoint, controller.signal)]
    if (['routes', 'stops', 'trips', 'scheduling'].includes(activeTab)) {
      requests.push(getNetworkMap(controller.signal, 'all'))
    }
    Promise.all(requests)
      .then(([data, network]) => {
        setResource({
          requestKey,
          error: '',
          count: data.count,
          records: data.results,
        })
        if (network) setLocations(network)
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setResource({
          requestKey,
          error: operationsRequestMessage(error),
          count: 0,
          records: [],
        })
      })
    return () => controller.abort()
  }, [activeTab, endpoint, reload, requestKey])

  useEffect(() => {
    if (!isTripView) return undefined
    const controls = Object.entries(tripFilterRefs.current)
      .filter(([, control]) => control)
    const listeners = controls.map(([key, control]) => {
      const eventName = control.tagName === 'CALCITE-SELECT'
        ? 'calciteSelectChange'
        : 'calciteInput'
      const handleChange = (event) => updateTripFilter(key, event.currentTarget.value)
      control.addEventListener(eventName, handleChange)
      return () => control.removeEventListener(eventName, handleChange)
    })
    return () => listeners.forEach((removeListener) => removeListener())
  }, [activeTab, isTripView, updateTripFilter])

  const tripDetailRequestKey = selectedTrip
    ? `${selectedTrip.id}|${reload}`
    : ''
  useEffect(() => {
    if (!isTripView || !selectedTrip) return undefined
    const controller = new AbortController()
    Promise.all([
      getPage(withQuery('/api/v1/logistics/route-stops/', {
        route: selectedTrip.route,
        ordering: 'stop_sequence',
      }), controller.signal),
      getPage(withQuery('/api/v1/collections/records/', {
        trip: selectedTrip.id,
        ordering: 'collection_date',
      }), controller.signal),
      getPage(withQuery('/api/v1/collections/factory-receipts/', {
        trip: selectedTrip.id,
      }), controller.signal),
    ])
      .then((records) => setTripDetails({
        requestKey: tripDetailRequestKey,
        error: '',
        records,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setTripDetails({
          requestKey: tripDetailRequestKey,
          error: operationsRequestMessage(error),
          records: [],
        })
      })
    return () => controller.abort()
  }, [isTripView, selectedTrip, tripDetailRequestKey])

  const resourceLoading = resource.requestKey !== requestKey
  const resourceError = resourceLoading ? '' : resource.error
  const resourceRecords = resourceLoading ? [] : resource.records
  const activeRoute = resourceRecords.find((route) => String(route.id) === selectedRouteId)
  const stopIds = activeRoute?.route_stops?.map((stop) => String(stop.buying_centre)) ?? []
  const tripStopIds = tripDetails.requestKey === tripDetailRequestKey
    ? tripDetails.records[0]?.results?.map((stop) => String(stop.buying_centre)) ?? []
    : []
  const mapLocations = activeRoute && activeTab === 'routes'
    ? locations.filter((location) => (
      (location.type === 'factory' && String(location.id) === String(activeRoute.factory))
      || (location.type === 'buying_centre' && stopIds.includes(String(location.id)))
    ))
    : selectedTrip && isTripView
      ? locations.filter((location) => (
        (location.type === 'factory' && String(location.id) === String(selectedTrip.factory))
        || (location.type === 'buying_centre' && tripStopIds.includes(String(location.id)))
      ))
    : locations

  const selectTab = (tab) => {
    setActiveTab(tab)
    setPage(1)
    setSelectedRouteId('')
    setSelectedTrip(null)
  }

  const openLocation = (location) => {
    if (location.type === 'factory') {
      navigate(`/workspace/factories?factory=${encodeURIComponent(location.id)}`)
    } else if (location.type === 'buying_centre') {
      navigate(`/workspace/centres/${encodeURIComponent(location.id)}`)
    }
  }

  if (activeTab === 'overview') {
    const summaryKey = `${dashboardPath}|${reload}`
    const loading = dashboard.requestKey !== summaryKey
    const error = loading ? '' : dashboard.error
    const data = loading ? null : dashboard.data
    const metrics = data
      ? [
          { label: 'Vehicles', value: formatNumber(data.vehicles), note: `${formatNumber(data.active_vehicles)} active` },
          { label: 'Drivers', value: formatNumber(data.drivers), note: `${formatNumber(data.active_drivers)} active` },
          { label: 'Routes', value: formatNumber(data.routes), note: `${formatNumber(data.active_routes)} active` },
          { label: 'Planned trips', value: formatNumber(data.planned_trips) },
          { label: 'Trips in progress', value: formatNumber(data.in_progress_trips) },
          { label: 'Completed trips', value: formatNumber(data.completed_trips) },
          { label: 'Cancelled trips', value: formatNumber(data.cancelled_trips) },
          { label: 'Green leaf collected today', value: `${formatNumber(data.green_leaf_kg_today, 3)} kg` },
        ]
      : []
    return (
      <section className="operations-page">
        <PageHeading
          eyebrow="Transport and logistics"
          title="Logistics"
          description="Coordinate vehicles, drivers, planned trips and recorded collection activity within your authorized scope."
          actions={<span className="operations-live-note"><Icon name="information" /> Recorded trips only · no live GPS or ETA feed</span>}
        />
        {error && <RequestState error={error} retry={() => setReload((value) => value + 1)} />}
        {loading && <RequestState loading />}
        {!loading && !error && (
          <>
            <MetricGrid metrics={metrics} />
            <section className="operations-panel">
              <div className="operations-panel-heading">
                <div>
                  <h2>Transport records</h2>
                  <p>Planned trips show recorded planning data only; the system has no confirmed arrival schedule or GPS feed.</p>
                </div>
              </div>
              <div className="operations-shortcuts logistics-shortcuts">
                {logisticsTabs.filter((tab) => tab.id !== 'overview').map((tab) => (
                  <button
                    className="operations-shortcut-button"
                    key={tab.id}
                    onClick={() => selectTab(tab.id)}
                    type="button"
                  >{tab.label}</button>
                ))}
              </div>
            </section>
          </>
        )}
      </section>
    )
  }

  return (
    <section className="operations-page">
      <PageHeading
        eyebrow="Transport and logistics"
        title="Logistics"
        description="Review vehicle, driver, route-stop and trip records within your authorized factory scope."
        actions={<span className="operations-live-note"><Icon name="information" /> Recorded trips only · no live GPS or ETA feed</span>}
      />
      <section className="operations-panel">
        <nav className="operations-tabs" aria-label="Logistics records">
          {logisticsTabs.map((tab) => (
            <button
              aria-current={activeTab === tab.id ? 'page' : undefined}
              className={activeTab === tab.id ? 'operations-tab active' : 'operations-tab'}
              key={tab.id}
              onClick={() => selectTab(tab.id)}
              type="button"
            >{tab.label}</button>
          ))}
        </nav>
        <div className="operations-filter-row">
          <calcite-input
            aria-label={`Search ${activeDefinition.label.toLowerCase()}`}
            clearable
            placeholder={`Search ${activeDefinition.label.toLowerCase()}`}
            ref={searchRef}
            scale="m"
          />
          <div className="operations-filter-actions">
            <span>{formatNumber(resourceLoading ? 0 : resource.count)} records</span>
            <calcite-button
              appearance="outline"
              disabled={resourceLoading || Boolean(resourceError) || !resourceRecords.length}
              onClick={() => downloadCsv(
                activeDefinition.columns,
                resourceRecords,
                `logistics-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`,
              )}
              scale="s"
            >Export this page</calcite-button>
          </div>
        </div>
        {isTripView && (
          <div className="logistics-trip-filters">
            {[
              ['factory', 'Factory ID', 'number'],
              ['route', 'Route ID', 'number'],
              ['vehicle', 'Vehicle ID', 'number'],
              ['driver', 'Driver ID', 'number'],
              ['date_from', 'From date', 'date'],
              ['date_to', 'To date', 'date'],
            ].map(([key, label, type]) => (
              <label key={key}>
                <span>{label}</span>
                <calcite-input
                  ref={(control) => { tripFilterRefs.current[key] = control }}
                  type={type}
                  value={tripFilters[key]}
                  scale="s"
                />
              </label>
            ))}
            <label>
              <span>Trip status</span>
              <calcite-select
                ref={(control) => { tripFilterRefs.current.status = control }}
                value={activeTab === 'scheduling' ? 'planned' : tripFilters.status}
                disabled={activeTab === 'scheduling'}
                scale="s"
              >
                <calcite-option value="">All statuses</calcite-option>
                <calcite-option value="planned">Planned</calcite-option>
                <calcite-option value="in_progress">In progress</calcite-option>
                <calcite-option value="completed">Completed</calcite-option>
                <calcite-option value="cancelled">Cancelled</calcite-option>
              </calcite-select>
            </label>
          </div>
        )}
        {resourceError && <RequestState error={resourceError} retry={() => setReload((value) => value + 1)} />}
        {resourceLoading && <RequestState loading />}
        {!resourceLoading && !resourceError && (
          <div className={activeTab === 'routes' || activeTab === 'stops' || (isTripView && selectedTrip) ? 'logistics-content logistics-with-map' : 'logistics-content'}>
            <div>
              <ResourceManager
                endpoint={activeDefinition.path}
                onMutated={() => setReload((value) => value + 1)}
                title={activeDefinition.label.toLowerCase().replace(/s$/, '')}
                user={user}
              >
                {(renderActions) => activeTab === 'routes' || isTripView
                  ? (
                    <div className="operations-table-wrap">
                      <table className="operations-table">
                        <thead>
                          <tr>
                            {activeDefinition.columns.map(([, label]) => <th key={label}>{label}</th>)}
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {resourceRecords.map((record) => (
                            <tr
                              aria-selected={String(record.id) === (activeTab === 'routes' ? selectedRouteId : String(selectedTrip?.id ?? ''))}
                              className="operations-selectable-row"
                              key={record.id ?? record.code}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault()
                                  if (activeTab === 'routes') setSelectedRouteId(String(record.id))
                                  else setSelectedTrip(record)
                                }
                              }}
                              onClick={() => {
                                if (activeTab === 'routes') setSelectedRouteId(String(record.id))
                                else setSelectedTrip(record)
                              }}
                              role="button"
                              tabIndex={0}
                            >
                              {activeDefinition.columns.map(([key]) => <td key={key}>{present(valueAt(record, key))}</td>)}
                              <td onClick={(event) => event.stopPropagation()}>{renderActions(record)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!resourceRecords.length && (
                        <RequestState empty={activeTab === 'routes'
                          ? 'No route records are available in this scope.'
                          : activeTab === 'scheduling'
                            ? 'No planned trips are recorded in this scope.'
                            : 'No vehicle trips are recorded in this scope.'}
                        />
                      )}
                    </div>
                  )
                  : (
                    <RecordTable
                      columns={activeDefinition.columns}
                      records={resourceRecords}
                      renderActions={renderActions}
                    />
                  )}
              </ResourceManager>
              <Pagination count={resource.count} page={page} setPage={setPage} />
              {isTripView && selectedTrip && (
                <section className="trip-detail-panel">
                  <div className="operations-panel-heading">
                    <div>
                      <h2>Trip {selectedTrip.code}</h2>
                      <p>{selectedTrip.trip_date} · {selectedTrip.status} · {selectedTrip.factory_name}</p>
                    </div>
                    <Link
                      className="operations-text-link"
                      to={`/workspace/factories?factory=${encodeURIComponent(selectedTrip.factory)}`}
                    >Open destination factory</Link>
                  </div>
                  {tripDetails.requestKey !== tripDetailRequestKey
                    ? <RequestState loading />
                    : tripDetails.error
                      ? <RequestState error={tripDetails.error} retry={() => setReload((value) => value + 1)} />
                      : (
                        <>
                          <div className="trip-detail-facts">
                            <span>Vehicle: {present(selectedTrip.vehicle_registration)}</span>
                            <span>Driver: {present(selectedTrip.driver_name)}</span>
                            <span>Route: {present(selectedTrip.route_name)}</span>
                            <span>Recorded departure: {present(selectedTrip.departure_time)}</span>
                            <span>Recorded arrival: {present(selectedTrip.arrival_time)}</span>
                          </div>
                          <div className="factory-record-grid">
                            <div>
                              <h3>Route stops · recorded sequence</h3>
                              <RecordTable
                                columns={[
                                  ['stop_sequence', 'Sequence'],
                                  ['buying_centre_name', 'Buying centre'],
                                  ['buying_centre_code', 'Centre ID'],
                                ]}
                                records={tripDetails.records[0]?.results}
                                emptyMessage="No route stops are recorded for this trip's route."
                              />
                            </div>
                            <div>
                              <h3>Recorded collections</h3>
                              <RecordTable
                                columns={[
                                  ['code', 'Delivery'],
                                  ['collection_time', 'Time'],
                                  ['farmer_name', 'Farmer'],
                                  ['buying_centre_name', 'Centre'],
                                  ['green_leaf_kg', 'Collected (kg)'],
                                ]}
                                records={tripDetails.records[1]?.results}
                                emptyMessage="No collection records are linked to this trip."
                              />
                              <h3>Factory receipt</h3>
                              <RecordTable
                                columns={[
                                  ['code', 'Receipt'],
                                  ['receipt_date', 'Date'],
                                  ['dispatched_weight_kg', 'Dispatched (kg)'],
                                  ['received_weight_kg', 'Received (kg)'],
                                  ['dispatch_variance_kg', 'Dispatch variance (kg)'],
                                ]}
                                records={tripDetails.records[2]?.results}
                                emptyMessage="No factory receipt is linked to this trip."
                              />
                            </div>
                          </div>
                          <p className="operations-integrity-note">
                            The API records a trip date and actual departure/arrival times where present. It does not expose a planned arrival time or per-stop ETA.
                          </p>
                        </>
                      )}
                </section>
              )}
            </div>
            {(activeTab === 'routes' || activeTab === 'stops' || (isTripView && selectedTrip)) && (
              <div className="logistics-map-panel">
                <p className="operations-map-note">
                  {activeRoute
                    ? `${activeRoute.name}: mapped centre stops and factory point. No authoritative road geometry is available.`
                    : 'Map context uses stored factory and centre points. Route geometry and live vehicle locations are not available.'}
                </p>
                <WorkspaceMap
                  className="logistics-map"
                  locations={mapLocations}
                  onLocationSelected={openLocation}
                />
              </div>
            )}
          </div>
        )}
      </section>
      <p className="operations-integrity-note">
        A vehicle serves a centre through a route and its recorded stops; this view does not imply a permanent vehicle-to-centre assignment.
      </p>
    </section>
  )
}

function SpatialWorkspace() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const factoryId = searchParams.get('factory') || ''
  const [period, setPeriod] = useState('30')
  const [state, setState] = useState({ requestKey: '', error: '', locations: [], factories: [] })
  const [reload, setReload] = useState(0)
  const factoryRef = useRef(null)
  const periodRef = useRef(null)
  const requestKey = `${period}|${reload}`

  useEffect(() => {
    const factorySelect = factoryRef.current
    const periodSelect = periodRef.current
    if (!factorySelect || !periodSelect) return undefined
    const handleFactory = (event) => {
      const value = event.currentTarget.value
      setSearchParams(value ? { factory: value } : {})
    }
    const handlePeriod = (event) => setPeriod(event.currentTarget.value)
    factorySelect.addEventListener('calciteSelectChange', handleFactory)
    periodSelect.addEventListener('calciteSelectChange', handlePeriod)
    return () => {
      factorySelect.removeEventListener('calciteSelectChange', handleFactory)
      periodSelect.removeEventListener('calciteSelectChange', handlePeriod)
    }
  }, [setSearchParams])

  useEffect(() => {
    if (factoryRef.current) factoryRef.current.value = factoryId
  }, [factoryId, state.factories])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      getNetworkMap(controller.signal, period),
      getPage('/api/v1/geography/factories/?ordering=name', controller.signal),
    ])
      .then(([locations, factories]) => {
      setState({
        requestKey,
        error: '',
        locations,
        factories: factories.results,
      })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
      setState({
        requestKey,
          error: operationsRequestMessage(error),
        locations: [],
        factories: [],
      })
      })
    return () => controller.abort()
  }, [period, reload, requestKey])

  const loading = state.requestKey !== requestKey
  const error = loading ? '' : state.error
  const locations = useMemo(() => {
    if (!factoryId) return state.locations
    return state.locations.filter((location) => (
      (location.type === 'factory' && String(location.id) === factoryId)
      || (location.type === 'buying_centre' && String(location.factory_id) === factoryId)
    ))
  }, [factoryId, state.locations])

  const openLocation = (location) => {
    if (location.type === 'factory') {
      setSearchParams({ factory: String(location.id) })
    } else if (location.type === 'buying_centre') {
      navigate(`/workspace/centres/${encodeURIComponent(location.id)}`)
    }
  }

  return (
    <section className="operations-page spatial-page">
      <PageHeading
        eyebrow="HQ network intelligence"
        title="Spatial intelligence"
        description="Explore stored factory and buying-centre locations connected using their current recorded assignments."
      />
      <div className="spatial-filters">
        <label>
          <span>Factory</span>
          <calcite-select ref={factoryRef} value={factoryId} scale="m">
            <calcite-option value="">All factories in scope</calcite-option>
            {state.factories.map((factory) => (
              <calcite-option key={factory.id} value={String(factory.id)}>{factory.name}</calcite-option>
            ))}
          </calcite-select>
        </label>
        <label>
          <span>Collection period</span>
          <calcite-select ref={periodRef} value={period} scale="m">
            <calcite-option value="7">Last 7 days</calcite-option>
            <calcite-option value="30">Last 30 days</calcite-option>
            <calcite-option value="90">Last 90 days</calcite-option>
            <calcite-option value="all">All recorded history</calcite-option>
          </calcite-select>
        </label>
        <span className="spatial-feature-count">{formatNumber(locations.length)} mapped places</span>
      </div>
      {error && <RequestState error={error} retry={() => setReload((value) => value + 1)} />}
      {loading && <RequestState loading />}
      {!loading && !error && (
        <div className="spatial-map-panel">
          <WorkspaceMap locations={locations} onLocationSelected={openLocation} />
          <div className="spatial-map-legend">
            <span><i className="legend-factory" /> Factory</span>
            <span><i className="legend-centre" /> Buying centre</span>
            <small>Map markers use stored coordinates; no route line or catchment boundary is inferred.</small>
          </div>
        </div>
      )}
      {!loading && !error && (
        <section className="operations-panel spatial-records">
          <div className="operations-panel-heading">
            <div>
              <h2>Mapped network records</h2>
              <p>Collection totals follow the selected period; location assignments reflect current factory links.</p>
            </div>
          </div>
          <RecordTable
            columns={[
              ['name', 'Location'],
              ['code', 'Identifier'],
              ['type', 'Type'],
              ['county', 'County'],
              ['factory_name', 'Assigned factory'],
              ['farmer_count', 'Farmers'],
              ['collection_count', `Deliveries (${period === 'all' ? 'all time' : `${period} days`})`],
              ['green_leaf_kg', 'Collected (kg)'],
            ]}
            records={locations}
          />
        </section>
      )}
    </section>
  )
}

function AccessAdminWorkspace() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [resource, setResource] = useState({ requestKey: '', error: '', count: 0, records: [] })
  const [reload, setReload] = useState(0)
  const updateSearch = useCallback((value) => {
    setSearch(value)
    setPage(1)
  }, [])
  const searchRef = useCalciteSearch(updateSearch)
  const definition = accessTabs[activeTab]
  const endpoint = withQuery(definition.path, { page, search, ordering: 'username' })
  const requestKey = `${endpoint}|${reload}`

  useEffect(() => {
    const controller = new AbortController()
    getPage(endpoint, controller.signal)
      .then((data) => setResource({
        requestKey,
        error: '',
        count: data.count,
        records: data.results,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setResource({
          requestKey,
          error: operationsRequestMessage(error),
          count: 0,
          records: [],
        })
      })
    return () => controller.abort()
  }, [endpoint, requestKey])

  const loading = resource.requestKey !== requestKey
  const error = loading ? '' : resource.error

  return (
    <section className="operations-page">
      <PageHeading
        eyebrow="Access administration"
        title="Users and scopes"
        description="Manage accounts and role-to-scope assignments. Scope changes immediately affect API access and are audited."
      />
      <section className="operations-panel">
        <nav className="operations-tabs" aria-label="User and role records">
          {accessTabs.map((tab, index) => (
            <button
              aria-current={activeTab === index ? 'page' : undefined}
              className={activeTab === index ? 'operations-tab active' : 'operations-tab'}
              key={tab.path}
              onClick={() => {
                setActiveTab(index)
                setPage(1)
              }}
              type="button"
            >{tab.label}</button>
          ))}
        </nav>
        <div className="operations-filter-row">
          <calcite-input
            aria-label={`Search ${definition.label.toLowerCase()}`}
            clearable
            placeholder={`Search ${definition.label.toLowerCase()}`}
            ref={searchRef}
            scale="m"
          />
          <span>{formatNumber(loading ? 0 : resource.count)} records</span>
        </div>
        {error && <RequestState error={error} retry={() => setReload((value) => value + 1)} />}
        {loading && <RequestState loading />}
        {!loading && !error && (
          <>
            <ResourceManager
              endpoint={definition.path}
              onMutated={() => setReload((value) => value + 1)}
              title={definition.label.toLowerCase().replace(/s$/, '')}
              user={user}
            >
              {(renderActions) => (
                <RecordTable
                  columns={definition.columns}
                  records={resource.records}
                  renderActions={renderActions}
                />
              )}
            </ResourceManager>
            <Pagination count={resource.count} page={page} setPage={setPage} />
          </>
        )}
      </section>
    </section>
  )
}

function DomainRecordsWorkspace({ section }) {
  const { user } = useAuth()
  const definitions = recordTabs[section] ?? []
  const [activeTab, setActiveTab] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [resource, setResource] = useState({ requestKey: '', error: '', count: 0, records: [] })
  const [reload, setReload] = useState(0)
  const updateSearch = useCallback((value) => {
    setSearch(value)
    setPage(1)
  }, [setPage])
  const searchRef = useCalciteSearch(updateSearch)
  const definition = definitions[activeTab]
  const endpoint = withQuery(definition.path, {
    page,
    search,
    ordering: section === 'collections' ? '-collection_date' : undefined,
  })
  const requestKey = `${endpoint}|${reload}`

  useEffect(() => {
    const controller = new AbortController()
    getPage(endpoint, controller.signal)
      .then((data) => setResource({
        requestKey,
        error: '',
        count: data.count,
        records: data.results,
      }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setResource({
          requestKey,
          error: operationsRequestMessage(error),
          count: 0,
          records: [],
        })
      })
    return () => controller.abort()
  }, [endpoint, reload, requestKey])

  const resourceLoading = resource.requestKey !== requestKey
  const resourceError = resourceLoading ? '' : resource.error

  const title = section === 'finance' ? 'Finance' : section === 'processing' ? 'Processing' : 'Collections'
  const description = section === 'finance'
    ? 'Review authorized payment and sales records while keeping currencies and business measures distinct.'
    : section === 'processing'
      ? 'Explore recorded processing batches, made-tea production, tea lots and lot allocations.'
      : 'Review farmer deliveries, centre-by-trip totals and factory receipts as separate measures.'

  return (
    <section className="operations-page">
      <PageHeading eyebrow="Operational records" title={title} description={description} />
      <section className="operations-panel">
        <nav className="operations-tabs" aria-label={`${title} record types`}>
          {definitions.map((tab, index) => (
            <button
              aria-current={activeTab === index ? 'page' : undefined}
              className={activeTab === index ? 'operations-tab active' : 'operations-tab'}
              key={tab.path}
              onClick={() => {
                setActiveTab(index)
                setPage(1)
              }}
              type="button"
            >{tab.label}</button>
          ))}
        </nav>
        <div className="operations-filter-row">
          <calcite-input
            aria-label={`Search ${definition.label.toLowerCase()}`}
            clearable
            placeholder={`Search ${definition.label.toLowerCase()}`}
            ref={searchRef}
            scale="m"
          />
          <div className="operations-filter-actions">
            <span>{formatNumber(resource.count)} records</span>
            <calcite-button
              appearance="outline"
              disabled={resourceLoading || Boolean(resourceError) || !resource.records.length}
              onClick={() => downloadCsv(
                definition.columns,
                resource.records,
                `${section}-${definition.label.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`,
              )}
              scale="s"
            >Export this page</calcite-button>
          </div>
        </div>
        {resourceError && <RequestState error={resourceError} retry={() => setReload((value) => value + 1)} />}
        {resourceLoading && <RequestState loading />}
        {!resourceLoading && !resourceError && (
          <>
            <ResourceManager
              endpoint={definition.path}
              onMutated={() => setReload((value) => value + 1)}
              title={definition.label.toLowerCase().replace(/s$/, '')}
              user={user}
            >
              {(renderActions) => (
                <RecordTable
                  columns={definition.columns}
                  records={resource.records}
                  renderActions={renderActions}
                />
              )}
            </ResourceManager>
            <Pagination count={resource.count} page={page} setPage={setPage} />
          </>
        )}
        {section === 'collections' && (
          <p className="operations-integrity-note">
            Collected green leaf, dispatched weight and factory-received weight are separate values and are never combined here.
          </p>
        )}
        {section === 'collections' && activeTab === 2 && (
          <p className="operations-integrity-note">
            Dispatch variance is dispatched minus received; positive differences need review and do not establish a cause.
          </p>
        )}
        {section === 'finance' && (
          <p className="operations-integrity-note">
            Amounts retain their recorded currency. Export shipment value is not added to tea-sale revenue.
          </p>
        )}
      </section>
    </section>
  )
}

export default function OperationalWorkspaces({ section }) {
  if (section === 'overview') return <OverviewWorkspace />
  if (section === 'factories') return <FactoriesWorkspace />
  if (section === 'logistics') return <LogisticsWorkspace />
  if (section === 'spatial') return <SpatialWorkspace />
  if (section === 'audit') return <AuditWorkspace />
  if (section === 'users') return <AccessAdminWorkspace />
  if (recordTabs[section]) return <DomainRecordsWorkspace section={section} />
  return null
}
