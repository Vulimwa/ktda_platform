export function formatFarmerDate(value) {
  if (!value) return 'Unavailable'

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unavailable'

  return new Intl.DateTimeFormat('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatFarmerNumber(value, maximumFractionDigits = 0) {
  if (value === null || value === undefined || value === '') return 'Unavailable'
  const number = Number(value)
  if (!Number.isFinite(number)) return 'Unavailable'

  return new Intl.NumberFormat('en-KE', { maximumFractionDigits }).format(number)
}

export function farmerRequestMessage(error) {
  if (error?.status === 401) return 'Your session has expired. Sign in again.'
  if (error?.status === 403) return 'Django denied access to this information for your account.'
  if (error?.status === 404) return 'This farmer is not available in your assigned scope.'
  return error?.message || 'The request could not be completed. Try again.'
}
