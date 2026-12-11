const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function apiUrl(path) {
  return `${apiBaseUrl}${path}`
}

async function responseMessage(response) {
  const data = await response.json().catch(() => ({}))
  const message =
    data.detail ??
    Object.values(data).flat().find((value) => typeof value === 'string')

  return message || `Request failed (${response.status}).`
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    credentials: 'include',
    ...options,
  })

  if (!response.ok) {
    throw new ApiError(await responseMessage(response), response.status)
  }

  return response.status === 204 ? null : response.json()
}

async function getCsrfToken() {
  const response = await fetch(apiUrl('/api/v1/accounts/csrf/'), {
    credentials: 'include',
  })

  if (!response.ok) {
    throw new ApiError(await responseMessage(response), response.status)
  }

  const { csrfToken } = await response.json()
  if (!csrfToken) {
    throw new ApiError('The server did not provide a CSRF token.')
  }
  return csrfToken
}

export async function apiMutation(path, method, data) {
  const csrfToken = await getCsrfToken()
  const headers = { 'X-CSRFToken': csrfToken }
  const options = { method, headers }
  if (data !== undefined) {
    headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(data)
  }
  return apiRequest(path, options)
}

export function getCurrentUser() {
  return apiRequest('/api/v1/accounts/me/')
}

export async function login(credentials) {
  const csrfToken = await getCsrfToken()
  await apiRequest('/api/v1/accounts/login/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRFToken': csrfToken,
    },
    body: JSON.stringify(credentials),
  })

  return getCurrentUser()
}

export async function logout() {
  const csrfToken = await getCsrfToken()
  return apiRequest('/api/v1/accounts/logout/', {
    method: 'POST',
    headers: { 'X-CSRFToken': csrfToken },
  })
}
