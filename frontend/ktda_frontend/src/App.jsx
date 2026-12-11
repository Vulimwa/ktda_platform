import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import Brand from './components/Brand.jsx'
import Icon from './components/Icon.jsx'
import { apiUrl } from './auth/api.jsx'
import LoginPage from './auth/LoginPage.jsx'
import ProtectedRoute from './auth/ProtectedRoute.jsx'
import { useAuth } from './auth/useAuth.jsx'
import { moduleEndpoint, moduleForRole, modulesForRole, roleLabel, scopeLabel } from './auth/access.jsx'
import FarmerDirectory from './features/farmers/FarmerDirectory.jsx'
import FarmerProfilePage from './features/farmers/FarmerProfilePage.jsx'
import BuyingCentreDirectory from './features/centres/BuyingCentreDirectory.jsx'
import BuyingCentreProfilePage from './features/centres/BuyingCentreProfilePage.jsx'
import OperationalWorkspaces from './features/operations/OperationalWorkspaces.jsx'
import farmersImage from './assets/images/optimized/tea-pickers.webp'
import buyingCentreImage from './assets/images/optimized/buying-centre.webp'
import truckImage from './assets/images/optimized/tea-transport.webp'
import factoryImage from './assets/images/optimized/tea-factory.webp'
import headOfficeImage from './assets/images/optimized/ktda-head-office.webp'
import './App.css'

const capabilityNodes = [
  ['network-visibility', 'Network visibility', 'Connect farms, centres and factories.', 'map'],
  ['factory-centres', 'Factory & centre insight', 'Understand key places in the network.', 'building-index'],
  ['collection-insight', 'Collection insight', 'Relate deliveries to their centres.', 'tree'],
  ['transport-context', 'Transport context', 'Place routes and trips in context.', 'truck-travel-mode'],
  ['operational-picture', 'Operational picture', 'Bring spatial and operational records together.', 'graph-bar'],
]

function CapabilityNetwork() {
  const diagramRef = useRef(null)
  const centerRef = useRef(null)
  const nodeRefs = useRef({})
  const [layout, setLayout] = useState({ width: 1, height: 1, connections: [] })

  const updateConnections = useCallback(() => {
    const diagram = diagramRef.current
    const center = centerRef.current
    if (!diagram || !center) return

    const diagramBounds = diagram.getBoundingClientRect()
    const centerBounds = center.getBoundingClientRect()
    if (!diagramBounds.width || !diagramBounds.height) return

    const centerPoint = {
      x: centerBounds.left + centerBounds.width / 2 - diagramBounds.left,
      y: centerBounds.top + centerBounds.height / 2 - diagramBounds.top,
    }

    const connections = capabilityNodes.flatMap(([id]) => {
      const node = nodeRefs.current[id]
      if (!node) return []

      const bounds = node.getBoundingClientRect()
      const target = {
        x: bounds.left + bounds.width / 2 - diagramBounds.left,
        y: bounds.top + bounds.height / 2 - diagramBounds.top,
      }
      const dx = target.x - centerPoint.x
      const dy = target.y - centerPoint.y
      const length = Math.hypot(dx, dy)
      if (!length) return []

      const unitX = dx / length
      const unitY = dy / length
      const centerEdge = 1 / Math.max(
        Math.abs(dx) / (centerBounds.width / 2),
        Math.abs(dy) / (centerBounds.height / 2),
      )
      const nodeEdge = 1 / Math.max(
        Math.abs(dx) / (bounds.width / 2),
        Math.abs(dy) / (bounds.height / 2),
      )
      const startX = centerPoint.x + dx * centerEdge + unitX * 4
      const startY = centerPoint.y + dy * centerEdge + unitY * 4
      const endX = target.x - dx * nodeEdge - unitX * 12
      const endY = target.y - dy * nodeEdge - unitY * 12

      return [{ id, path: `M ${startX} ${startY} L ${endX} ${endY}` }]
    })

    setLayout({
      width: diagramBounds.width,
      height: diagramBounds.height,
      connections,
    })
  }, [])

  useEffect(() => {
    const diagram = diagramRef.current
    if (!diagram) return undefined

    const observer = new ResizeObserver(updateConnections)
    observer.observe(diagram)
    if (centerRef.current) observer.observe(centerRef.current)
    Object.values(nodeRefs.current).forEach((node) => observer.observe(node))
    const frame = requestAnimationFrame(updateConnections)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [updateConnections])

  return (
    <div className="network-diagram" ref={diagramRef} role="group" aria-label="KTDA platform capabilities connected around a central spatial network">
      <svg
        className="network-lines"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <marker id="network-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" />
          </marker>
        </defs>
        {layout.connections.map(({ id, path }) => (
          <path className="network-connection" d={path} key={id} />
        ))}
      </svg>
      <div className="network-center" ref={centerRef}>
        <Icon name="map" scale="l" />
        <strong>KTDA platform</strong>
        <span>Spatial intelligence</span>
      </div>
      {capabilityNodes.map(([id, title, detail, icon]) => (
        <article
          className={`network-node network-node-${id}`}
          key={id}
          ref={(element) => { nodeRefs.current[id] = element }}
          tabIndex={0}
        >
          <Icon name={icon} scale="m" />
          <div>
            <h3>{title}</h3>
            <p>{detail}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

function LandingPage() {
  const locations = [
    { title: 'Farmers', detail: 'Tea gardens', image: farmersImage, alt: 'Tea pickers harvesting in a tea field' },
    { title: 'Buying centres', detail: 'Leaf collection', image: buyingCentreImage, alt: 'Tea buying centre' },
    { title: 'Routes', detail: 'Transport network', image: truckImage, alt: 'KTDA transport truck at an industrial gate' },
    { title: 'Factories', detail: 'Tea processing', image: factoryImage, alt: 'Tea factory entrance' },
    { title: 'Head office', detail: 'Network oversight', image: headOfficeImage, alt: 'KTDA office entrance' },
  ]

  return (
    <main className="landing-page">
      <header className="public-header page-width">
        <Brand />
        <nav className="public-nav" aria-label="Main navigation">
          <a href="#about">About</a>
          <a href="#capabilities">Capabilities</a>
          <Link className="button button-outline button-small" to="/login">Sign in</Link>
        </nav>
      </header>

      <section className="hero-section" id="about">
        <div className="hero-copy page-width">
          <p className="eyebrow"><span className="eyebrow-rule" />A spatial view of the tea supply chain</p>
          <h1>Everything happens <em>somewhere.</em></h1>
          <p className="hero-description">
            Connecting farmers, buying centres, transport networks and factories through spatial intelligence.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" to="/login">
              Access platform <Icon name="arrow-right" scale="s" />
            </Link>
            <a className="text-link" href="#capabilities">Explore the platform</a>
          </div>
          <p className="concept-note">An independent platform concept for connected supply-chain insight.</p>
        </div>
      </section>

      <section className="operations-section page-width" aria-label="Connected supply chain locations">
        <div className="section-heading">
          <p className="eyebrow">Connected across the supply chain</p>
          <h2>From the field to the factory.</h2>
        </div>
        <div className="operations-grid">
          {locations.map((location) => (
            <article className="operations-card" key={location.title}>
              <img src={location.image} alt={location.alt} loading="lazy" />
              <div className="operations-card-copy">
                <h3>{location.title}</h3>
                <p>{location.detail}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="capabilities page-width" id="capabilities">
        <div className="section-heading">
          <p className="eyebrow">One connected picture</p>
          <h2>See how each part connects.</h2>
          <p className="section-description">A central view links the people, places and movement behind each collection.</p>
        </div>
        <CapabilityNetwork />
      </section>

      <section className="closing-cta">
        <div className="page-width closing-inner">
          <div>
            <p className="eyebrow">Start with your role</p>
            <h2>Explore the supply chain in context.</h2>
          </div>
          <Link className="button button-light" to="/login">
            Access platform <Icon name="arrow-right" scale="s" />
          </Link>
        </div>
      </section>

      <footer className="public-footer page-width">
        <Brand />
        <p>Proposed spatial supply-chain intelligence platform · Not an official KTDA service</p>
      </footer>
    </main>
  )
}

function WorkspaceLayout() {
  const { user, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const modules = modulesForRole(user.role)
  const isHeadOfficeMap = user.role === 'HQ_ADMIN'
    && ['/workspace/farmers', '/workspace/centres', '/workspace/spatial'].includes(location.pathname)

  async function handleLogout() {
    setLogoutError('')
    try {
      await signOut()
      navigate('/', { replace: true })
    } catch (error) {
      setLogoutError(error.message || 'Could not sign out. Please try again.')
    }
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <Brand />
        <div className="workspace-user">
          <div className="user-copy">
            <strong>{user.first_name || user.username}</strong>
            <span>{roleLabel(user.role)}</span>
          </div>
          <button className="logout-button" onClick={handleLogout} type="button">
            <Icon name="sign-out" scale="s" /><span>Sign out</span>
          </button>
        </div>
      </header>
      <div className={`workspace-body${sidebarCollapsed ? ' workspace-body-collapsed' : ''}${isHeadOfficeMap ? ' workspace-body-map' : ''}`}>
        <aside className={`workspace-sidebar${sidebarCollapsed ? ' workspace-sidebar-collapsed' : ''}`}>
          <div className="sidebar-heading">
            <p className="sidebar-label">Workspace</p>
            <button
              aria-controls="workspace-navigation"
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="sidebar-toggle"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              type="button"
            >
              <Icon name={sidebarCollapsed ? 'chevron-right' : 'chevron-left'} scale="s" />
            </button>
          </div>
          <nav aria-label="Workspace navigation" id="workspace-navigation">
            {modules.map((item) => (
              <Link
                aria-label={item.label}
                className="sidebar-link"
                key={item.id}
                title={sidebarCollapsed ? item.label : undefined}
                to={`/workspace/${item.id}`}
              >
                <Icon name={item.icon} scale="s" />
                <span className="sidebar-link-label">{item.label}</span>
              </Link>
            ))}
          </nav>
          <div className="scope-card" title={scopeLabel(user)}>
            <span className="scope-indicator" />
            <div>
              <small>Assigned scope</small>
              <strong>{scopeLabel(user)}</strong>
            </div>
          </div>
        </aside>
        <main className={`workspace-main${isHeadOfficeMap ? ' workspace-main-map' : ''}`}>
          {logoutError && <p className="inline-error" role="alert">{logoutError}</p>}
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function WorkspaceHome() {
  const { user } = useAuth()
  const modules = modulesForRole(user.role)
  const initialModule = modules.find((item) => item.id === 'overview') ?? modules[0]
  return <Navigate to={`/workspace/${initialModule.id}`} replace />
}

function WorkspaceSection() {
  const { section, recordId } = useParams()
  const { user } = useAuth()
  const item = moduleForRole(user.role, section)

  if (!item) return <AccessDenied />

  if (section === 'farmers') {
    return recordId
      ? <FarmerProfilePage farmerId={recordId} />
      : <FarmerDirectory />
  }

  if (section === 'centres') {
    return recordId
      ? <BuyingCentreProfilePage centreId={recordId} />
      : <BuyingCentreDirectory />
  }

  if (section === 'profile') {
    return <FarmerProfilePage farmerId={user.scope?.farmer_id} ownProfile />
  }

  if (['overview', 'factories', 'logistics', 'spatial', 'collections', 'processing', 'finance', 'audit', 'users'].includes(section)) {
    return <OperationalWorkspaces section={section} />
  }

  const additionalEndpoints =
    typeof item.additionalEndpoints === 'function'
      ? item.additionalEndpoints(user)
      : item.additionalEndpoints ?? []

  return (
    <section className="workspace-content">
      <p className="eyebrow">{roleLabel(user.role)} workspace</p>
      <h1>{item.label}</h1>
      <p className="workspace-description">{item.summary}</p>
      <div className="resource-panel">
        <div className="resource-icon"><Icon name={item.icon} /></div>
        <div className="resource-copy">
          <span>Available data</span>
          <h2>{item.label}</h2>
          <p>Data is filtered by the role and scope assigned to your account.</p>
        </div>
        <a className="button button-primary" href={apiUrl(moduleEndpoint(item, user))} target="_blank" rel="noreferrer">
          Open records <Icon name="launch" scale="s" />
        </a>
      </div>
      {additionalEndpoints.length > 0 && (
        <div className="related-resources">
          <span>Related sections</span>
          {additionalEndpoints.map((endpoint) => (
            <a href={apiUrl(endpoint.path)} key={endpoint.path} target="_blank" rel="noreferrer">
              {endpoint.label}
            </a>
          ))}
        </div>
      )}
      <p className="scope-reminder">
        <Icon name="information" scale="s" />
        API permissions are enforced by the server, not just this navigation.
      </p>
    </section>
  )
}

function AccessDenied() {
  return (
    <section className="access-denied">
      <div className="resource-icon"><Icon name="lock" /></div>
      <p className="eyebrow">Access restricted</p>
      <h1>This section isn’t available for your role.</h1>
      <p>Choose an item from your workspace navigation.</p>
      <Link className="button button-outline" to="/workspace">Return to workspace</Link>
    </section>
  )
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/workspace"
        element={<ProtectedRoute><WorkspaceLayout /></ProtectedRoute>}
      >
        <Route index element={<WorkspaceHome />} />
        <Route path=":section" element={<WorkspaceSection />} />
        <Route path=":section/:recordId" element={<WorkspaceSection />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
