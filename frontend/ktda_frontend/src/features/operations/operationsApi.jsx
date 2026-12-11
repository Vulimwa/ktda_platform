import { apiRequest } from '../../auth/api.jsx'

export function withQuery(path, values = {}) {
  const query = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) {
      query.set(key, String(value))
    }
  })
  const suffix = query.toString()
  return suffix ? `${path}?${suffix}` : path
}

export function getPage(path, signal) {
  return apiRequest(path, { signal }).then((response) => ({
    count: Array.isArray(response) ? response.length : response.count ?? 0,
    results: Array.isArray(response) ? response : response.results ?? [],
    next: Array.isArray(response) ? null : response.next,
    previous: Array.isArray(response) ? null : response.previous,
  }))
}

export function getNetworkMap(signal, period) {
  return apiRequest(
    withQuery('/api/v1/intelligence/map/', { period }),
    { signal },
  ).then((geoJson) => geoJson.features.map((feature) => ({
    ...feature.properties,
    type: feature.properties.type,
    location: feature.geometry,
  })))
}

export function operationsRequestMessage(error) {
  if (error?.name === 'AbortError') return ''
  if (error?.status === 401) return 'Your session has expired. Sign in again.'
  if (error?.status === 403) return 'Your account does not have access to this information.'
  if (error?.status === 404) return 'This record is not available in your assigned scope.'
  return error?.message || 'The request could not be completed. Try again.'
}
