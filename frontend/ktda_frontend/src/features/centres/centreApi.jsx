import { apiRequest } from '../../auth/api.jsx'

const centresEndpoint = '/api/v1/geography/buying-centres/'

function withQuery(path, values) {
  const query = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      query.set(key, String(value))
    }
  })
  const suffix = query.toString()
  return suffix ? `${path}?${suffix}` : path
}

export function listBuyingCentres(filters, signal) {
  return apiRequest(
    withQuery(centresEndpoint, {
      page: filters.page,
      search: filters.search,
      county: filters.county,
      factory: filters.factory,
      status: filters.status,
      ordering: filters.ordering,
      period: filters.period,
    }),
    { signal },
  )
}

export function getBuyingCentreSummary(filters, signal) {
  return apiRequest(
    withQuery(`${centresEndpoint}summary/`, {
      search: filters.search,
      county: filters.county,
      factory: filters.factory,
      status: filters.status,
      buying_centre: filters.buyingCentre,
      period: filters.period,
    }),
    { signal },
  )
}

export function getBuyingCentre(centreId, signal) {
  return apiRequest(`${centresEndpoint}${encodeURIComponent(centreId)}/`, { signal })
}

export function listCentreFarmers(centreId, filters, signal) {
  return apiRequest(
    withQuery('/api/v1/farmers/farmers/', {
      buying_centre: centreId,
      search: filters.search,
      page: filters.page,
      ordering: filters.ordering,
    }),
    { signal },
  )
}

export function listCentreCollections(centreId, page, signal) {
  return apiRequest(
    withQuery('/api/v1/collections/records/', {
      buying_centre: centreId,
      page,
      ordering: '-collection_date',
    }),
    { signal },
  )
}

export function listCentreTripSummaries(centreId, page, signal) {
  return apiRequest(
    withQuery('/api/v1/collections/centre-summaries/', {
      buying_centre: centreId,
      page,
      ordering: '-collection_date',
    }),
    { signal },
  )
}

export function getCentreTransport(centreId, period, page, signal) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const dateTo = new Date(today)
  dateTo.setDate(dateTo.getDate() + 7)
  const dateFrom = new Date(today)
  if (period !== 'all') {
    dateFrom.setDate(dateFrom.getDate() - Number(period) + 1)
  }
  const dateRange = {
    date_from: period === 'all' ? '' : formatDateParameter(dateFrom),
    date_to: formatDateParameter(dateTo),
  }
  return Promise.all([
    apiRequest(
      withQuery('/api/v1/logistics/routes/', {
        buying_centre: centreId,
        ordering: 'name',
      }),
      { signal },
    ),
    apiRequest(
      withQuery('/api/v1/logistics/trips/', {
        buying_centre: centreId,
        ...dateRange,
        ordering: '-trip_date',
        page,
      }),
      { signal },
    ),
  ]).then(([routes, trips]) => ({ routes, trips }))
}

export function listCounties(signal) {
  return apiRequest('/api/v1/geography/counties/?ordering=name', { signal })
}

export function listFactories(signal) {
  return apiRequest('/api/v1/geography/factories/?ordering=name', { signal })
}

export function getSpatialNetwork(signal, period) {
  return apiRequest(
    withQuery('/api/v1/intelligence/map/', { period }),
    { signal },
  )
}

export function centreRequestMessage(error) {
  if (error?.status === 401) return 'Your session has expired. Sign in again.'
  if (error?.status === 403) return 'Django denied access to this information for your account.'
  if (error?.status === 404) return 'This buying centre is not available in your assigned scope.'
  return error?.message || 'The request could not be completed. Try again.'
}

function formatDateParameter(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
