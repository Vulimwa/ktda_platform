export function formatCentreCoordinates(location) {
  const coordinates = location?.type === 'Point' ? location.coordinates : null
  if (!Array.isArray(coordinates) || coordinates.length < 2) return 'Unavailable'
  const [longitude, latitude] = coordinates.map(Number)
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return 'Unavailable'
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
}
