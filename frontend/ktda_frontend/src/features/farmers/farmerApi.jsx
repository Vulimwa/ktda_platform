import { apiRequest } from '../../auth/api.jsx'

const farmersEndpoint = '/api/v1/farmers/farmers/'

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

export function listFarmers(filters, signal) {
  return apiRequest(
    withQuery(farmersEndpoint, {
      page: filters.page,
      search: filters.search,
      status: filters.status,
      buying_centre: filters.buyingCentre,
      factory: filters.factory,
      ordering: filters.ordering,
    }),
    { signal },
  )
}

export function getFarmerSummary(period, filters, signal) {
  return apiRequest(
    withQuery(`${farmersEndpoint}summary/`, {
      period,
      search: filters.search,
      status: filters.status,
      buying_centre: filters.buyingCentre,
      factory: filters.factory,
    }),
    { signal },
  )
}

export function getFarmer(farmerId, signal) {
  return apiRequest(`${farmersEndpoint}${encodeURIComponent(farmerId)}/`, { signal })
}

export function listFarmerDeliveries(farmerId, page, signal) {
  return apiRequest(
    withQuery('/api/v1/collections/records/', {
      farmer: farmerId,
      page,
      ordering: '-collection_date',
    }),
    { signal },
  )
}

export function listFarmerPayments(farmerId, page, signal) {
  return apiRequest(
    withQuery('/api/v1/finance/farmer-payments/', {
      farmer: farmerId,
      page,
      ordering: '-accrual_date',
    }),
    { signal },
  )
}
