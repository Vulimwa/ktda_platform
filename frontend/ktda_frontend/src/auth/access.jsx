const factoryRoles = ['HQ_ADMIN', 'FACTORY_MANAGER']
const centreRoles = ['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK']
const fieldRoles = ['HQ_ADMIN', 'FACTORY_MANAGER', 'CENTRE_CLERK']

const modules = [
  {
    id: 'overview',
    label: 'Overview',
    icon: 'graph-bar',
    roles: centreRoles,
    endpoint: (user) =>
      user.role === 'FACTORY_MANAGER' && user.scope?.factory_id
        ? `/api/v1/intelligence/dashboard/factories/${user.scope.factory_id}/`
        : '/api/v1/intelligence/dashboard/',
    summary: 'A scoped view of the network and its activity.',
  },
  {
    id: 'factories',
    label: 'Factories',
    icon: 'building-index',
    roles: ['HQ_ADMIN', 'FACTORY_MANAGER'],
    endpoint: '/api/v1/geography/factories/',
    summary: 'Explore factory records available to your account.',
  },
  {
    id: 'centres',
    label: 'Buying centres',
    icon: 'pin',
    roles: centreRoles,
    endpoint: '/api/v1/geography/buying-centres/',
    summary: 'View buying centres within your assigned area.',
  },
  {
    id: 'farmers',
    label: 'Farmers',
    icon: 'users',
    roles: centreRoles,
    endpoint: '/api/v1/farmers/farmers/',
    summary: 'Browse farmer records within your permitted scope.',
  },
  {
    id: 'collections',
    label: 'Collections',
    icon: 'tree',
    roles: fieldRoles,
    endpoint: '/api/v1/collections/records/',
    summary: 'Review green leaf collection records.',
  },
  {
    id: 'logistics',
    label: 'Logistics',
    icon: 'truck-travel-mode',
    roles: factoryRoles,
    endpoint: '/api/v1/logistics/trips/',
    additionalEndpoints: [
      { label: 'Routes', path: '/api/v1/logistics/routes/' },
      { label: 'Vehicles', path: '/api/v1/logistics/vehicles/' },
    ],
    summary: 'View trips and transport records in your scope.',
  },
  {
    id: 'processing',
    label: 'Processing',
    icon: 'gear',
    roles: factoryRoles,
    endpoint: '/api/v1/processing/batches/',
    summary: 'Review factory processing batches.',
  },
  {
    id: 'finance',
    label: 'Finance',
    icon: 'credit-card',
    roles: ['HQ_ADMIN'],
    endpoint: '/api/v1/finance/farmer-payments/',
    additionalEndpoints: (user) =>
      user.role === 'HQ_ADMIN'
        ? [
            { label: 'Tea sales', path: '/api/v1/finance/tea-sales/' },
            { label: 'Export shipments', path: '/api/v1/finance/export-shipments/' },
          ]
        : [],
    summary: 'See payment information permitted for your role.',
  },
  {
    id: 'spatial',
    label: 'Spatial intelligence',
    icon: 'map',
    roles: factoryRoles,
    endpoint: '/api/v1/intelligence/map/',
    summary: 'Open the GeoJSON view of locations in your scope.',
  },
  {
    id: 'users',
    label: 'User management',
    icon: 'user',
    roles: ['HQ_ADMIN'],
    endpoint: '/api/v1/accounts/users/',
    additionalEndpoints: [
      { label: 'Roles', path: '/api/v1/accounts/roles/' },
      { label: 'User scopes', path: '/api/v1/accounts/scopes/' },
    ],
    summary: 'Manage application accounts and assignments.',
  },
  {
    id: 'audit',
    label: 'Audit logs',
    icon: 'file-text',
    roles: ['HQ_ADMIN'],
    endpoint: '/api/v1/intelligence/audit-logs/',
    summary: 'Review recorded account and data changes.',
  },
  {
    id: 'profile',
    label: 'My profile',
    icon: 'user',
    roles: ['FARMER'],
    endpoint: '/api/v1/farmers/farmers/',
    summary: 'View your farmer record and assigned buying centre.',
  },
  {
    id: 'deliveries',
    label: 'My deliveries',
    icon: 'tree',
    roles: ['FARMER'],
    endpoint: '/api/v1/collections/records/',
    summary: 'Review your recorded leaf deliveries.',
  },
  {
    id: 'payments',
    label: 'My payments',
    icon: 'credit-card',
    roles: ['FARMER'],
    endpoint: '/api/v1/finance/farmer-payments/',
    summary: 'Review payments associated with your farmer account.',
  },
]

export function modulesForRole(role) {
  return modules.filter((item) => item.roles.includes(role))
}

export function moduleForRole(role, id) {
  return modulesForRole(role).find((item) => item.id === id)
}

export function moduleEndpoint(item, user) {
  return typeof item.endpoint === 'function' ? item.endpoint(user) : item.endpoint
}

export function roleLabel(role) {
  return (
    {
      HQ_ADMIN: 'Head office',
      FACTORY_MANAGER: 'Factory manager',
      CENTRE_CLERK: 'Buying centre clerk',
      FARMER: 'Farmer',
    }[role] ?? 'Account'
  )
}

export function scopeLabel(user) {
  if (user.scope?.type === 'NETWORK') return 'Network-wide access'
  if (user.scope?.factory_id) return `Factory #${user.scope.factory_id}`
  if (user.scope?.buying_centre_id) return `Buying centre #${user.scope.buying_centre_id}`
  if (user.scope?.farmer_id) return 'Your farmer account'
  return 'Scope not assigned'
}
