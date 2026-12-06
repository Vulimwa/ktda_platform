import { useEffect, useMemo, useRef, useState } from 'react'
import EsriMap from '@arcgis/core/Map.js'
import Graphic from '@arcgis/core/Graphic.js'
import Extent from '@arcgis/core/geometry/Extent.js'
import Point from '@arcgis/core/geometry/Point.js'
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js'
import WebTileLayer from '@arcgis/core/layers/WebTileLayer.js'
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol.js'
import MapView from '@arcgis/core/views/MapView.js'
import Icon from '../components/Icon.jsx'
import '@arcgis/core/assets/esri/themes/light/main.css'

function toPoint(location) {
  const coordinates = location.geometry?.coordinates
  if (
    location.geometry?.type !== 'Point'
    || !Array.isArray(coordinates)
    || coordinates.length < 2
  ) {
    return null
  }

  const [longitude, latitude] = coordinates.map(Number)
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null

  return new Point({
    longitude,
    latitude,
    spatialReference: { wkid: 4326 },
  })
}

function OperationalMap({ locations, onLocationSelected }) {
  const containerRef = useRef(null)
  const selectionRef = useRef(onLocationSelected)
  const [loading, setLoading] = useState(true)
  const [mapError, setMapError] = useState('')

  const mappedLocations = useMemo(
    () => locations.flatMap((location) => {
      const point = toPoint(location)
      return point ? [{ ...location, point }] : []
    }),
    [locations],
  )

  useEffect(() => {
    selectionRef.current = onLocationSelected
  }, [onLocationSelected])

  useEffect(() => {
    const container = containerRef.current
    if (!container || mappedLocations.length === 0) return undefined

    let active = true
    const graphicsLayer = new GraphicsLayer({ title: 'Farmer supply-chain locations' })
    // OSM tiles provide a basemap without requiring an ArcGIS API key; attribution stays visible.
    const streetLayer = new WebTileLayer({
      urlTemplate: 'https://{subDomain}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      subDomains: ['a', 'b', 'c'],
      copyright: '© OpenStreetMap contributors',
      title: 'OpenStreetMap',
    })
    const map = new EsriMap({ layers: [streetLayer, graphicsLayer] })
    const view = new MapView({
      container,
      map,
      center: mappedLocations[0].point,
      zoom: 12,
    })

    setLoading(true)
    setMapError('')
    graphicsLayer.addMany(
      mappedLocations.map((location) => new Graphic({
        geometry: location.point,
        symbol: new SimpleMarkerSymbol({
          style: 'circle',
          color: location.type === 'factory' ? '#9a6b35' : '#3b6b48',
          size: 12,
          outline: { color: '#ffffff', width: 2 },
        }),
        attributes: {
          id: location.id,
          name: location.name,
          kind: location.kind,
        },
        popupTemplate: {
          title: '{name}',
          content: '{kind}',
        },
      })),
    )

    const clickHandle = view.on('click', async (event) => {
      try {
        const hit = await view.hitTest(event)
        const result = hit.results.find(
          (item) => item.type === 'graphic' && item.graphic.layer === graphicsLayer,
        )
        if (result) selectionRef.current?.(result.graphic.attributes)
      } catch (error) {
        if (active) setMapError(error.message || 'Could not inspect the selected map feature.')
      }
    })

    view.when(() => {
      if (!active) return
      setLoading(false)

      const points = mappedLocations.map(({ point }) => point)
      const extent = new Extent({
        xmin: Math.min(...points.map(({ longitude }) => longitude)),
        ymin: Math.min(...points.map(({ latitude }) => latitude)),
        xmax: Math.max(...points.map(({ longitude }) => longitude)),
        ymax: Math.max(...points.map(({ latitude }) => latitude)),
        spatialReference: { wkid: 4326 },
      })
      const target = points.length > 1 && extent.width && extent.height
        ? extent.expand(1.5)
        : { target: points[0], zoom: 12 }

      view.goTo(target).catch((error) => {
        if (active) setMapError(error.message || 'Could not navigate to the supplied locations.')
      })
    }).catch((error) => {
      if (active) {
        setLoading(false)
        setMapError(error.message || 'The map could not be initialized.')
      }
    })

    return () => {
      active = false
      clickHandle.remove()
      view.destroy()
    }
  }, [mappedLocations])

  if (mappedLocations.length === 0) {
    return (
      <div className="operational-map-empty">
        <Icon name="map" scale="l" />
        <p>No verified coordinates are available for this farmer or their assigned centre.</p>
      </div>
    )
  }

  return (
    <div className="operational-map-wrap">
      {loading && <calcite-loader active label="Loading map" />}
      {mapError && <p className="map-inline-error" role="alert">{mapError}</p>}
      <div className="operational-map" ref={containerRef} />
      <p className="map-attribution">Map tiles © OpenStreetMap contributors</p>
    </div>
  )
}

export default OperationalMap
