import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth.jsx'
import { moduleForRole } from '../../auth/access.jsx'
import Icon from '../../components/Icon.jsx'
import ResourceEditor from '../../components/ResourceEditor.jsx'
import {
  getFarmer,
  listFarmerDeliveries,
  listFarmerPayments,
} from './farmerApi.jsx'
import FarmerHistoryPanel from './FarmerHistoryPanel.jsx'
import {
  farmerRequestMessage,
  formatFarmerDate,
  formatFarmerNumber,
} from './farmerFormat.jsx'
import './farmer.css'

const OperationalMap = lazy(() => import('../../maps/OperationalMap.jsx'))

function FarmerProfilePage({ farmerId, ownProfile = false }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const resolvedFarmerId = farmerId ?? user.scope?.farmer_id
  const canViewPayments = ['HQ_ADMIN', 'FARMER'].includes(user.role)
  const [profile, setProfile] = useState({
    farmerId: null,
    farmer: null,
    error: null,
    loading: true,
  })
  const [profileRetry, setProfileRetry] = useState(0)
  const [activeTab, setActiveTab] = useState('overview')
  const [deliveryPage, setDeliveryPage] = useState(1)
  const [deliveryRetry, setDeliveryRetry] = useState(0)
  const [deliveries, setDeliveries] = useState({
    farmerId: null,
    page: 0,
    data: null,
    error: null,
    loading: true,
  })
  const [paymentPage, setPaymentPage] = useState(1)
  const [paymentRetry, setPaymentRetry] = useState(0)
  const [payments, setPayments] = useState({
    farmerId: null,
    page: 0,
    data: null,
    error: null,
    loading: true,
  })
  const [farmerEditor, setFarmerEditor] = useState(null)

  useEffect(() => {
    if (!resolvedFarmerId) return undefined

    const controller = new AbortController()
    getFarmer(resolvedFarmerId, controller.signal)
      .then((farmer) => {
        setProfile({ farmerId: resolvedFarmerId, farmer, error: null, loading: false })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setProfile({ farmerId: resolvedFarmerId, farmer: null, error, loading: false })
      })

    return () => controller.abort()
  }, [resolvedFarmerId, profileRetry, navigate, location])

  useEffect(() => {
    if (!resolvedFarmerId) return undefined

    const controller = new AbortController()
    listFarmerDeliveries(resolvedFarmerId, deliveryPage, controller.signal)
      .then((data) => {
        setDeliveries({
          farmerId: resolvedFarmerId,
          page: deliveryPage,
          data,
          error: null,
          loading: false,
        })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setDeliveries({
          farmerId: resolvedFarmerId,
          page: deliveryPage,
          data: null,
          error,
          loading: false,
        })
      })

    return () => controller.abort()
  }, [resolvedFarmerId, deliveryPage, deliveryRetry, navigate, location])

  useEffect(() => {
    if (!resolvedFarmerId || !canViewPayments) return undefined

    const controller = new AbortController()
    listFarmerPayments(resolvedFarmerId, paymentPage, controller.signal)
      .then((data) => {
        setPayments({
          farmerId: resolvedFarmerId,
          page: paymentPage,
          data,
          error: null,
          loading: false,
        })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) {
          navigate('/login', { replace: true, state: { from: location } })
          return
        }
        setPayments({
          farmerId: resolvedFarmerId,
          page: paymentPage,
          data: null,
          error,
          loading: false,
        })
      })

    return () => controller.abort()
  }, [resolvedFarmerId, paymentPage, paymentRetry, canViewPayments, navigate, location])

  const farmer = profile.farmerId === resolvedFarmerId ? profile.farmer : null
  const profileLoading = Boolean(resolvedFarmerId)
    && (profile.farmerId !== resolvedFarmerId || profile.loading)
  const profileError = profile.farmerId === resolvedFarmerId ? profile.error : null
  const deliveryLoading =
    Boolean(resolvedFarmerId)
    && (
      deliveries.farmerId !== resolvedFarmerId
      || deliveries.page !== deliveryPage
      || deliveries.loading
    )
  const paymentLoading = canViewPayments
    && Boolean(resolvedFarmerId)
    && (
      payments.farmerId !== resolvedFarmerId
      || payments.page !== paymentPage
      || payments.loading
    )

  const centre = farmer?.buying_centre_detail
  const factory = centre?.factory
  // Farmer records have no point geometry, so only real assigned facility points are plotted.
  const mapLocations = useMemo(() => {
    const locations = []
    if (centre?.location) {
      locations.push({
        id: centre.id,
        name: centre.name,
        kind: 'Assigned buying centre',
        type: 'buying_centre',
        module: 'centres',
        geometry: centre.location,
      })
    }
    if (factory?.location) {
      locations.push({
        id: factory.id,
        name: factory.name,
        kind: 'Assigned factory',
        type: 'factory',
        module: 'factories',
        geometry: factory.location,
      })
    }
    return locations
  }, [centre, factory])

  const handleMapSelection = useCallback((feature) => {
    const module = feature.module
    if (!moduleForRole(user.role, module)) return

    if (module === 'centres') {
      navigate(`/workspace/centres/${feature.id}`)
      return
    }
    navigate(`/workspace/factories?factory=${encodeURIComponent(feature.id)}`)
  }, [navigate, user.role])

  if (!resolvedFarmerId) {
    return (
      <section className="farmer-profile-page">
        <calcite-alert open kind="warning" icon>
          <span>This account has no farmer record assigned to its scope.</span>
        </calcite-alert>
      </section>
    )
  }

  if (profileLoading) {
    return <div className="farmer-loading-state"><calcite-loader active label="Loading farmer profile" /></div>
  }

  if (profileError || !farmer) {
    return (
      <section className="farmer-profile-page">
        <div className="farmer-profile-back">
          <Link to={ownProfile ? '/workspace' : '/workspace/farmers'}>
            <Icon name="arrow-left" scale="s" /> Back
          </Link>
        </div>
        <calcite-alert open kind="danger" icon>
          <span>{farmerRequestMessage(profileError)}</span>
          {profileError?.status !== 404 && (
            <calcite-button
              slot="actions-end"
              appearance="transparent"
              scale="s"
              onClick={() => {
                setProfile((current) => ({ ...current, error: null, loading: true }))
                setProfileRetry((retry) => retry + 1)
              }}
            >
              Retry
            </calcite-button>
          )}
        </calcite-alert>
      </section>
    )
  }

  const assignmentIsSynthetic =
    farmer.is_synthetic
    || centre?.assignment_is_synthetic
    || centre?.assignment_verification_status !== 'verified'
  const deliveriesState = deliveries.farmerId === resolvedFarmerId
    && deliveries.page === deliveryPage
    ? deliveries
    : { data: null, error: null }
  const paymentsState = payments.farmerId === resolvedFarmerId
    && payments.page === paymentPage
    ? payments
    : { data: null, error: null }
  const centreRoute = moduleForRole(user.role, 'centres')
    && centre?.id
    ? `/workspace/centres/${centre.id}`
    : null
  const factoryRoute = moduleForRole(user.role, 'factories')
    ? `/workspace/factories?factory=${encodeURIComponent(factory?.id ?? '')}`
    : null
  const canSubmitRegistration = ['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK']
    .includes(user.role)
  const canReviewRegistration = ['HQ_ADMIN', 'FACTORY_MANAGER'].includes(user.role)
  const canEditFarmer = user.role === 'HQ_ADMIN'
    || (
      ['FACTORY_MANAGER', 'CENTRE_CLERK'].includes(user.role)
      && farmer.status === 'draft'
    )
  const canDeactivateFarmer = ['HQ_ADMIN', 'FACTORY_MANAGER'].includes(user.role)
    && farmer.status === 'active'
  const farmerTransitions = farmer.status === 'submitted' && canReviewRegistration
    ? [
        { action: 'approve', label: 'Approve registration', fields: [] },
        {
          action: 'reject',
          label: 'Reject',
          fields: [{ name: 'reason', label: 'Rejection reason', type: 'textarea', required: true }],
        },
        {
          action: 'return-for-correction',
          label: 'Return for correction',
          fields: [{ name: 'reason', label: 'Correction reason', type: 'textarea', required: true }],
        },
      ]
    : ['draft', 'rejected'].includes(farmer.status) && canSubmitRegistration
      ? [{ action: 'submit', label: 'Submit for verification', fields: [] }]
      : []

  return (
    <section className="farmer-profile-page" aria-labelledby="farmer-profile-title">
      <div className="farmer-profile-back">
        <Link to={ownProfile ? '/workspace' : '/workspace/farmers'}>
          <Icon name="arrow-left" scale="s" /> {ownProfile ? 'Workspace' : 'Farmer directory'}
        </Link>
      </div>

      <header className="farmer-profile-heading">
        <div>
          <p className="eyebrow">{ownProfile ? 'My farmer profile' : 'Farmer profile'}</p>
          <h1 id="farmer-profile-title">{farmer.full_name}</h1>
          <p>{farmer.farmer_number} <span aria-hidden="true">·</span> {farmer.county_name || 'County unavailable'}</p>
        </div>
        <span className={`farmer-status farmer-status-${farmer.status}`}>
          {farmer.status || 'Unavailable'}
        </span>
        {(canEditFarmer || canDeactivateFarmer) && !ownProfile && (
          <div className="resource-row-actions">
            {canEditFarmer && (
              <calcite-button
                appearance="outline"
                onClick={() => setFarmerEditor({ mode: 'edit', record: farmer })}
                scale="s"
              >Edit farmer</calcite-button>
            )}
            {canDeactivateFarmer && (
              <calcite-button
                appearance="outline"
                onClick={() => setFarmerEditor({ mode: 'deactivate', record: farmer })}
                scale="s"
              >Deactivate</calcite-button>
            )}
          </div>
        )}
        {farmerTransitions.length > 0 && (
          <div className="resource-row-actions">
            {farmerTransitions.map((transition) => (
              <calcite-button
                appearance={transition.action === 'approve' ? 'solid' : 'outline'}
                key={transition.action}
                onClick={() => setFarmerEditor({
                  mode: 'transition',
                  record: farmer,
                  transition,
                })}
                scale="s"
              >{transition.label}</calcite-button>
            ))}
          </div>
        )}
      </header>
      {farmerEditor && (
        <ResourceEditor
          actionLabel="Deactivate"
          canWrite
          endpoint="/api/v1/farmers/farmers/"
          mode={farmerEditor.mode}
          transition={farmerEditor.transition}
          onClose={() => setFarmerEditor(null)}
          onSaved={() => {
            setFarmerEditor(null)
            setProfile((current) => ({ ...current, loading: true }))
            setProfileRetry((retry) => retry + 1)
          }}
          record={farmerEditor.record}
          title="farmer"
        />
      )}

      {assignmentIsSynthetic && (
        <calcite-alert open kind="warning" icon>
          <span>
            This farmer record or centre assignment is marked synthetic or unverified.
            Treat the relationship as demonstration data, not a confirmed operational assignment.
          </span>
        </calcite-alert>
      )}

      <div className="farmer-profile-tabs" role="tablist" aria-label="Farmer profile sections">
        <calcite-button
          role="tab"
          aria-selected={activeTab === 'overview'}
          appearance={activeTab === 'overview' ? 'solid' : 'outline'}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </calcite-button>
        <calcite-button
          role="tab"
          aria-selected={activeTab === 'deliveries'}
          appearance={activeTab === 'deliveries' ? 'solid' : 'outline'}
          onClick={() => setActiveTab('deliveries')}
        >
          Deliveries
        </calcite-button>
        {canViewPayments && (
          <calcite-button
            role="tab"
            aria-selected={activeTab === 'payments'}
            appearance={activeTab === 'payments' ? 'solid' : 'outline'}
            onClick={() => setActiveTab('payments')}
          >
            Payments
          </calcite-button>
        )}
      </div>

      {activeTab === 'overview' && (
        <div className="farmer-profile-grid">
          <section className="farmer-detail-card">
            <div className="farmer-section-heading">
              <div>
                <p className="eyebrow">Registration</p>
                <h2>Farmer details</h2>
              </div>
              <Icon name="user" scale="m" />
            </div>
            <dl className="farmer-detail-list">
              <Detail label="Farmer number" value={farmer.farmer_number} />
              <Detail label="Registered" value={formatFarmerDate(farmer.registration_date)} />
              <Detail label="County" value={farmer.county_name} />
              <Detail
                label="Farm size"
                value={                farmer.farm_size_acres === null || farmer.farm_size_acres === undefined
                  ? 'Unavailable'
                  : `${formatFarmerNumber(farmer.farm_size_acres, 2)} acres`}
              />
              {farmer.contact_placeholder && (
                <Detail label="Contact" value={farmer.contact_placeholder} />
              )}
            </dl>
          </section>

          <section className="farmer-detail-card farmer-relationship-card">
            <div className="farmer-section-heading">
              <div>
                <p className="eyebrow">Supply-chain relationship</p>
                <h2>Farmer → centre → factory</h2>
              </div>
              <Icon name="organization" scale="m" />
            </div>
            <div className="farmer-relationship-chain">
              <RelationshipNode
                label="Farmer"
                name={farmer.full_name}
                code={farmer.farmer_number}
                icon="user"
              />
              <Icon name="arrow-right" scale="s" />
              <RelationshipNode
                label="Buying centre"
                name={centre?.name}
                code={centre?.code}
                icon="pin"
                to={centreRoute}
              />
              <Icon name="arrow-right" scale="s" />
              <RelationshipNode
                label="Factory"
                name={factory?.name}
                code={factory?.code}
                icon="building-index"
                to={factoryRoute}
              />
            </div>
          </section>

          <section className="farmer-detail-card farmer-map-card">
            <div className="farmer-section-heading">
              <div>
                <p className="eyebrow">Geographic context</p>
                <h2>Assigned centre and factory</h2>
                <p>Farmer coordinates are unavailable; only supplied facility locations are mapped.</p>
              </div>
            </div>
            <div className="farmer-map-legend" aria-label="Map legend">
              <span><i className="farmer-map-dot farmer-map-dot-centre" /> Buying centre</span>
              <span><i className="farmer-map-dot farmer-map-dot-factory" /> Factory</span>
            </div>
            <Suspense fallback={<div className="farmer-loading-state"><calcite-loader active label="Loading spatial components" /></div>}>
              <OperationalMap
                locations={mapLocations}
                onLocationSelected={handleMapSelection}
              />
            </Suspense>
            <div className="farmer-map-actions">
              {centreRoute && centre?.id && (
                <Link to={centreRoute}>Open {centre.name} <Icon name="arrow-right" scale="s" /></Link>
              )}
              {factoryRoute && factory?.id && (
                <Link to={factoryRoute}>Open {factory.name} <Icon name="arrow-right" scale="s" /></Link>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'deliveries' && (
        <FarmerHistoryPanel
          kind="deliveries"
          state={deliveriesState}
          loading={deliveryLoading}
          page={deliveryPage}
          onPageChange={setDeliveryPage}
          onRetry={() => {
            setDeliveries((current) => ({ ...current, error: null, loading: true }))
            setDeliveryRetry((retry) => retry + 1)
          }}
        />
      )}

      {activeTab === 'payments' && canViewPayments && (
        <FarmerHistoryPanel
          kind="payments"
          state={paymentsState}
          loading={paymentLoading}
          page={paymentPage}
          onPageChange={setPaymentPage}
          onRetry={() => {
            setPayments((current) => ({ ...current, error: null, loading: true }))
            setPaymentRetry((retry) => retry + 1)
          }}
        />
      )}
    </section>
  )
}

function Detail({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || 'Unavailable'}</dd>
    </div>
  )
}

function RelationshipNode({ label, name, code, icon, to }) {
  const content = (
    <>
      <Icon name={icon} scale="m" />
      <span>{label}</span>
      <strong>{name || 'Unavailable'}</strong>
      {code && <small>{code}</small>}
    </>
  )

  return to
    ? <Link className="farmer-relationship-node" to={to}>{content}</Link>
    : <div className="farmer-relationship-node">{content}</div>
}

export default FarmerProfilePage
