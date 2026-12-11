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

const basemapSources = {
  topographic: {
    title: 'Esri World Topographic Map',
    urlTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{level}/{row}/{col}',
    copyright: 'Sources: Esri, HERE, Garmin, Intermap, increment P Corp., GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), OpenStreetMap contributors, and the GIS User Community',
  },
  streets: {
    title: 'Esri World Street Map',
    urlTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{level}/{row}/{col}',
    copyright: 'Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, OpenStreetMap contributors, and the GIS User Community',
  },
  imagery: {
    title: 'Esri World Imagery',
    urlTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{level}/{row}/{col}',
    copyright: 'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
  },
}

function createBasemapLayer(basemapId) {
  const source = basemapSources[basemapId]
  return new WebTileLayer({ ...source })
}

function toPoint(location) {
  const geometry = location.location ?? location.geometry
  const coordinates = geometry?.coordinates
  if (
    geometry?.type !== 'Point'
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

function makePopupTemplate(location) {
  const activityLabel = (label) => (
    location.collection_period_label
      ? `${label} · ${location.collection_period_label}`
      : label
  )
  const fieldInfos = [
    { fieldName: 'farmer_count', label: 'Connected farmers' },
    { fieldName: 'active_farmers', label: 'Active farmers' },
  ]

  if (location.type === 'factory') {
    fieldInfos.push({ fieldName: 'buying_centre_count', label: 'Buying centres' })
  } else {
    fieldInfos.push({ fieldName: 'factory_name', label: 'Assigned factory' })
  }

  fieldInfos.push(
    {
      fieldName: 'farmers_with_collection_activity',
      label: activityLabel('Farmers with collections'),
    },
    { fieldName: 'collection_count', label: activityLabel('Deliveries') },
    {
      fieldName: 'green_leaf_kg',
      label: activityLabel('Green leaf (kg)'),
      format: { digitSeparator: true, places: 3 },
    },
  )

  if (location.type === 'factory') {
    fieldInfos.push({ fieldName: 'buying_centre_names', label: 'Connected centres' })
  }

  return {
    title: '{name}',
    content: [
      { type: 'text', text: '{county} · {code}' },
      { type: 'fields', fieldInfos },
    ],
  }
}

function openFeaturePopup(view, graphic) {
  view.openPopup({
    features: [graphic],
    location: graphic.geometry,
  })
}

function fitLocations(view, locations) {
  const points = locations.map(({ point }) => point)
  if (points.length === 0) return Promise.resolve()
  if (points.length === 1) {
    return view.goTo({ target: points[0], zoom: 12 })
  }

  const extent = new Extent({
    xmin: Math.min(...points.map(({ longitude }) => longitude)),
    ymin: Math.min(...points.map(({ latitude }) => latitude)),
    xmax: Math.max(...points.map(({ longitude }) => longitude)),
    ymax: Math.max(...points.map(({ latitude }) => latitude)),
    spatialReference: { wkid: 4326 },
  })
  return view.goTo(extent.width && extent.height
    ? extent.expand(1.5)
    : { target: points[0], zoom: 10 })
}

function OperationalMap({
  locations,
  onLocationSelected,
  alwaysRenderMap = false,
  className = '',
  mapClassName = '',
  emptyMessage = 'No verified coordinates are available for this farmer or their assigned centre.',
  focusLocationKey = '',
  showMapTools = false,
}) {
  const containerRef = useRef(null)
  const basemapSelectRef = useRef(null)
  const mapRef = useRef(null)
  const viewRef = useRef(null)
  const basemapLayerRef = useRef(null)
  const graphicsLayerRef = useRef(null)
  const activeRef = useRef(false)
  const selectionRef = useRef(onLocationSelected)
  const locationsRef = useRef([])
  const focusKeyRef = useRef(focusLocationKey)
  const didInitialFitRef = useRef(false)
  const fitScheduledRef = useRef(false)
  const lastFocusKeyRef = useRef('')
  const [loading, setLoading] = useState(true)
  const [mapError, setMapError] = useState('')
  const [basemapId, setBasemapId] = useState('topographic')

  const mappedLocations = useMemo(
    () => locations.flatMap((location) => {
      const point = toPoint(location)
      return point ? [{ ...location, point }] : []
    }),
    [locations],
  )

  useEffect(() => {
    locationsRef.current = mappedLocations
    focusKeyRef.current = focusLocationKey
  }, [focusLocationKey, mappedLocations])

  useEffect(() => {
    selectionRef.current = onLocationSelected
  }, [onLocationSelected])

  useEffect(() => {
    if (!showMapTools) return undefined

    const select = basemapSelectRef.current
    if (!select) return undefined

    const handleBasemapChange = (event) => {
      const selectedBasemap = event.currentTarget.value
      const source = basemapSources[selectedBasemap]
      const map = mapRef.current
      const currentLayer = basemapLayerRef.current

      if (!source || !map || !currentLayer) {
        setMapError('The selected basemap is unavailable. Try again when the map is ready.')
        return
      }

      const nextLayer = createBasemapLayer(selectedBasemap)
      map.remove(currentLayer)
      map.add(nextLayer, 0)
      basemapLayerRef.current = nextLayer
      setBasemapId(selectedBasemap)
      nextLayer.when().catch((error) => {
        if (activeRef.current) {
          setMapError(error.message || `Could not load ${source.title}.`)
        }
      })
    }

    select.addEventListener('calciteSelectChange', handleBasemapChange)
    return () => select.removeEventListener('calciteSelectChange', handleBasemapChange)
  }, [showMapTools])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined

    let active = true
    activeRef.current = true
    const graphicsLayer = new GraphicsLayer({ title: 'Tea supply-chain locations' })
    const basemapLayer = createBasemapLayer('topographic')
    const map = new EsriMap({ layers: [basemapLayer, graphicsLayer] })
    const initialLocation = locationsRef.current[0]
    const view = new MapView({
      container,
      map,
      center: initialLocation?.point ?? { longitude: 37.9, latitude: 0.5 },
      zoom: initialLocation ? 10 : 6,
      popupEnabled: false,
    })

    view.ui.remove('zoom')
    mapRef.current = map
    basemapLayerRef.current = basemapLayer
    graphicsLayerRef.current = graphicsLayer
    viewRef.current = view

    const clickHandle = view.on('click', async (event) => {
      try {
        const hit = await view.hitTest(event)
        if (!active) return
        const result = hit.results.find(
          (item) => item.type === 'graphic' && item.graphic.layer === graphicsLayer,
        )
        if (!result) return

        const { id, type } = result.graphic.attributes
        const location = locationsRef.current.find(
          (item) => item.id === id && item.type === type,
        )
        if (location) selectionRef.current?.(location)
        await view.goTo({
          target: result.graphic.geometry,
          zoom: Math.max(view.zoom ?? 0, 12),
        })
        if (!active) return
        await openFeaturePopup(view, result.graphic)
      } catch (error) {
        if (active) setMapError(error.message || 'Could not inspect the selected map feature.')
      }
    })

    const fitInitialLocations = () => {
      if (!active || didInitialFitRef.current || focusKeyRef.current) return
      const currentLocations = locationsRef.current
      if (currentLocations.length === 0) return
      fitScheduledRef.current = true
      fitLocations(view, currentLocations)
        .then(() => { didInitialFitRef.current = true })
        .catch((error) => {
          if (active) setMapError(error.message || 'Could not fit the map to supplied locations.')
        })
    }

    view.when(() => {
      if (!active) return
      setLoading(false)
      fitInitialLocations()
    }).catch((error) => {
      if (active) {
        setLoading(false)
        setMapError(error.message || 'The map could not be initialized.')
      }
    })

    return () => {
      active = false
      activeRef.current = false
      clickHandle.remove()
      view.destroy()
      mapRef.current = null
      basemapLayerRef.current = null
      viewRef.current = null
      graphicsLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    const graphicsLayer = graphicsLayerRef.current
    const view = viewRef.current
    if (!graphicsLayer || !view) return

    graphicsLayer.removeAll()
    const graphics = mappedLocations.map((location) => {
      const isFactory = location.type === 'factory'
      const attributes = {
        id: location.id,
        name: location.name,
        code: location.code,
        type: location.type,
        county: location.county,
        factory_name: location.factory_name,
        farmer_count: Number(location.farmer_count ?? 0),
        active_farmers: Number(location.active_farmers ?? 0),
        buying_centre_count: Number(location.buying_centre_count ?? 0),
        farmers_with_collection_activity: Number(
          location.farmers_with_collection_activity ?? 0,
        ),
        collection_count: Number(location.collection_count ?? 0),
        green_leaf_kg: Number(location.green_leaf_kg ?? 0),
        buying_centre_names: (location.buying_centres ?? [])
          .map((centre) => centre.name)
          .join(', '),
      }
      return new Graphic({
        geometry: location.point,
        symbol: new SimpleMarkerSymbol({
          style: isFactory ? 'diamond' : 'circle',
          color: isFactory ? '#c55029' : '#087b77',
          size: isFactory ? 21 : 15,
          outline: { color: '#ffffff', width: 2.5 },
        }),
        attributes,
        popupTemplate: location.farmer_count === undefined
          ? { title: '{name}', content: location.kind }
          : makePopupTemplate(location),
      })
    })
    graphicsLayer.addMany(graphics)

    if (mappedLocations.length && !focusLocationKey && !fitScheduledRef.current) {
      const scheduleFit = () => {
        if (
          activeRef.current
          && !focusKeyRef.current
          && !didInitialFitRef.current
          && !fitScheduledRef.current
        ) {
          fitScheduledRef.current = true
          fitLocations(view, locationsRef.current)
            .then(() => { didInitialFitRef.current = true })
            .catch((error) => {
              if (activeRef.current) {
                setMapError(error.message || 'Could not fit the map to supplied locations.')
              }
            })
        }
      }
      view.when(scheduleFit).catch((error) => {
        if (activeRef.current) {
          setMapError(error.message || 'The map could not be initialized.')
        }
      })
    }

    if (!focusLocationKey) {
      lastFocusKeyRef.current = ''
      if (view.popup?.visible) {
        view.closePopup().catch((error) => {
          if (activeRef.current) {
            setMapError(error.message || 'Could not close the selected feature popup.')
          }
        })
      }
      return
    }

    const focusLocation = mappedLocations.find(
      (location) => `${location.type}:${location.id}` === focusLocationKey,
    )
    const focusGraphic = graphics.find(
      (graphic) => `${graphic.attributes.type}:${graphic.attributes.id}` === focusLocationKey,
    )
    if (!focusLocation || !focusGraphic) return

    selectionRef.current?.(focusLocation)
    if (lastFocusKeyRef.current === focusLocationKey) {
      openFeaturePopup(view, focusGraphic).catch((error) => {
        if (activeRef.current) {
          setMapError(error.message || 'Could not open the selected factory popup.')
        }
      })
      return
    }

    lastFocusKeyRef.current = focusLocationKey
    view.when(() => {
      if (!activeRef.current) return undefined
      return view.goTo({ target: focusLocation.point, zoom: 12 })
        .then(() => activeRef.current && openFeaturePopup(view, focusGraphic))
        .catch((error) => {
          if (activeRef.current) {
            setMapError(error.message || 'Could not navigate to the selected factory.')
          }
        })
    })
      .catch((error) => {
        if (activeRef.current) {
          setMapError(error.message || 'The map could not be initialized.')
        }
      })
  }, [mappedLocations, focusLocationKey])

  if (mappedLocations.length === 0 && !alwaysRenderMap) {
    return (
      <div className={`operational-map-empty ${className}`}>
        <Icon name="map" scale="l" />
        <p>{emptyMessage}</p>
      </div>
    )
  }

  function zoomBy(increment) {
    const view = viewRef.current
    if (!view) {
      setMapError('The map is still loading. Try zooming again shortly.')
      return
    }

    const zoom = Math.max(2, Math.min(19, (view.zoom ?? 6) + increment))
    view.goTo({ zoom }).catch((error) => {
      if (activeRef.current) {
        setMapError(error.message || 'Could not change the map zoom.')
      }
    })
  }

  return (
    <div className={`operational-map-wrap ${className}`}>
      {loading && <calcite-loader active label="Loading map" />}
      {mapError && <p className="map-inline-error" role="alert">{mapError}</p>}
      <div className={`operational-map ${mapClassName}`} ref={containerRef} />
      {showMapTools && (
        <div className="farmer-map-controls" aria-label="Map controls">
          <label className="farmer-map-basemap-control">
            <span>Basemap</span>
            <calcite-select
              aria-label="Choose a basemap"
              disabled={loading}
              ref={basemapSelectRef}
              scale="s"
              value={basemapId}
            >
              <calcite-option value="topographic">Topographic</calcite-option>
              <calcite-option value="streets">Streets</calcite-option>
              <calcite-option value="imagery">Imagery</calcite-option>
            </calcite-select>
          </label>
          <div className="farmer-map-zoom-controls" aria-label="Map zoom">
            <button aria-label="Zoom in" onClick={() => zoomBy(1)} type="button">+</button>
            <button aria-label="Zoom out" onClick={() => zoomBy(-1)} type="button">-</button>
          </div>
        </div>
      )}
      <p className="map-attribution">Basemap: {basemapSources[basemapId].title}</p>
    </div>
  )
}

export default OperationalMap
