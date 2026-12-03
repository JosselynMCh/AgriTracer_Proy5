import { useEffect, useRef, useState } from 'react'

let googleMapsPromise = null
const directionsCache = new Map()

function buildPathKey(points) {
  return points.map((p) => `${Number(p.lat).toFixed(5)},${Number(p.lng).toFixed(5)}`).join('|')
}

function decodeEncodedPolyline(encoded) {
  if (!encoded) return []
  const points = []
  let index = 0
  let lat = 0
  let lng = 0

  while (index < encoded.length) {
    let shift = 0
    let result = 0
    let byte
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)
    lat += result & 1 ? ~(result >> 1) : result >> 1

    shift = 0
    result = 0
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)
    lng += result & 1 ? ~(result >> 1) : result >> 1

    points.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }
  return points
}

async function fetchRoutesApiPath(apiKey, points) {
  if (!apiKey || !points || points.length < 2) return null
  try {
    const body = {
      origin: { location: { latLng: { latitude: points[0].lat, longitude: points[0].lng } } },
      destination: {
        location: {
          latLng: {
            latitude: points[points.length - 1].lat,
            longitude: points[points.length - 1].lng,
          },
        },
      },
      intermediates: points.slice(1, -1).slice(0, 23).map((pt) => ({
        location: { latLng: { latitude: pt.lat, longitude: pt.lng } },
      })),
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      computeAlternativeRoutes: true,
      polylineQuality: 'OVERVIEW',
    }

    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.routes?.length) return null

    const shortest = data.routes.reduce(
      (best, curr) =>
        (curr.distanceMeters ?? Infinity) < (best.distanceMeters ?? Infinity) ? curr : best,
      data.routes[0]
    )
    const decoded = decodeEncodedPolyline(shortest?.polyline?.encodedPolyline)
    return decoded.length >= 2 ? decoded : null
  } catch {
    return null
  }
}

async function getShortestRoadPath(maps, apiKey, points) {
  if (!points || points.length < 2) return points || []
  const key = buildPathKey(points)
  if (directionsCache.has(key)) {
    return directionsCache.get(key)
  }

  // 1. Intentar con Routes API (actual de Google Cloud)
  const routesApiPath = await fetchRoutesApiPath(apiKey, points)
  if (routesApiPath) {
    directionsCache.set(key, routesApiPath)
    return routesApiPath
  }

  // 2. Respaldo con DirectionsService (Maps JS / Directions API)
  return new Promise((resolve) => {
    const service = new maps.DirectionsService()
    const origin = points[0]
    const destination = points[points.length - 1]
    const waypoints = points.slice(1, -1).slice(0, 23).map((pt) => ({
      location: pt,
      stopover: true,
    }))

    service.route(
      {
        origin,
        destination,
        waypoints,
        travelMode: maps.TravelMode.DRIVING,
        provideRouteAlternatives: true,
        optimizeWaypoints: false,
      },
      (result, status) => {
        if (status === 'OK' && result?.routes?.length > 0) {
          const shortestRoute = result.routes.reduce((best, curr) => {
            const bestDist = (best.legs || []).reduce(
              (acc, l) => acc + (l.distance?.value || 0),
              0
            )
            const currDist = (curr.legs || []).reduce(
              (acc, l) => acc + (l.distance?.value || 0),
              0
            )
            return currDist < bestDist ? curr : best
          }, result.routes[0])

          const roadPath = shortestRoute.overview_path || points
          directionsCache.set(key, roadPath)
          resolve(roadPath)
        } else {
          resolve(points)
        }
      }
    )
  })
}

function loadGoogleMaps(apiKey) {
  if (window.google?.maps) {
    return Promise.resolve(window.google.maps)
  }
  if (googleMapsPromise) {
    return googleMapsPromise
  }

  googleMapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-google-maps="true"]')
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google.maps))
      existing.addEventListener('error', () =>
        reject(new Error('No se pudo cargar Google Maps.'))
      )
      return
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}`
    script.async = true
    script.defer = true
    script.dataset.googleMaps = 'true'
    script.onload = () => {
      if (window.google?.maps) {
        resolve(window.google.maps)
      } else {
        reject(new Error('Google Maps no se inicializó correctamente.'))
      }
    }
    script.onerror = () =>
      reject(new Error('Error al cargar el script de Google Maps.'))
    document.head.appendChild(script)
  })

  return googleMapsPromise
}

export default function GoogleMapView({
  center = { lat: -6.15, lng: -79.85 },
  zoom = 8,
  markers = [],
  polylines = [],
  onMapClick,
  fitToData = true,
  className = 'h-full w-full min-h-[250px]',
}) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const overlaysRef = useRef([])
  const clickListenerRef = useRef(null)
  const onMapClickRef = useRef(onMapClick)
  const [mapError, setMapError] = useState('')
  const [ready, setReady] = useState(false)

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

  useEffect(() => {
    onMapClickRef.current = onMapClick
  }, [onMapClick])

  useEffect(() => {
    if (!apiKey) return

    let cancelled = false
    window.gm_authFailure = () => {
      if (!cancelled) {
        setMapError(
          'Google Maps rechazó la clave API (revisa las restricciones o la facturación en Google Cloud).'
        )
      }
    }

    loadGoogleMaps(apiKey)
      .then((maps) => {
        if (cancelled || !containerRef.current) return
        if (!mapRef.current) {
          mapRef.current = new maps.Map(containerRef.current, {
            center,
            zoom,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: true,
          })
          clickListenerRef.current = mapRef.current.addListener('click', (e) => {
            if (onMapClickRef.current && e.latLng) {
              onMapClickRef.current({
                lat: Number(e.latLng.lat().toFixed(6)),
                lng: Number(e.latLng.lng().toFixed(6)),
              })
            }
          })
        }
        setReady(true)
      })
      .catch((err) => {
        if (!cancelled) setMapError(err.message)
      })

    return () => {
      cancelled = true
      if (clickListenerRef.current && window.google?.maps) {
        window.google.maps.event.removeListener(clickListenerRef.current)
        clickListenerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey])

  useEffect(() => {
    const maps = window.google?.maps
    const map = mapRef.current
    if (!ready || !maps || !map) return

    let cancelled = false
    overlaysRef.current.forEach((o) => o.setMap(null))
    overlaysRef.current = []

    const bounds = new maps.LatLngBounds()
    let hasPoints = false

    markers.forEach((m) => {
      if (typeof m.lat !== 'number' || typeof m.lng !== 'number') return
      const pos = { lat: m.lat, lng: m.lng }
      const marker = new maps.Marker({
        position: pos,
        map,
        title: m.title || '',
        zIndex: m.zIndex || 1,
        label: m.label
          ? {
              text: String(m.label),
              color: '#ffffff',
              fontSize: '11px',
              fontWeight: '700',
            }
          : undefined,
        icon: m.color
          ? {
              path: maps.SymbolPath.CIRCLE,
              scale: m.scale || 10,
              fillColor: m.color,
              fillOpacity: 1,
              strokeColor: '#ffffff',
              strokeWeight: 2.5,
            }
          : undefined,
      })

      if (m.info) {
        const infoWindow = new maps.InfoWindow({ content: m.info })
        marker.addListener('click', () => {
          infoWindow.open({ anchor: marker, map })
        })
      }

      overlaysRef.current.push(marker)
      bounds.extend(pos)
      hasPoints = true
    })

    const drawRoutes = async () => {
      const validLines = polylines.filter((line) => line.path && line.path.length >= 2)
      const resolvedPaths = await Promise.all(
        validLines.map((line) =>
          line.straight ? Promise.resolve(line.path) : getShortestRoadPath(maps, apiKey, line.path)
        )
      )

      if (cancelled) return

      validLines.forEach((line, idx) => {
        const roadPath = resolvedPaths[idx] || line.path
        const poly = new maps.Polyline({
          path: roadPath,
          geodesic: false,
          strokeColor: line.color || '#15803d',
          strokeOpacity: line.opacity ?? 0.92,
          strokeWeight: line.weight || 5,
          map,
        })
        overlaysRef.current.push(poly)
        roadPath.forEach((pt) => {
          bounds.extend(pt)
          hasPoints = true
        })
      })

      if (fitToData && hasPoints && (markers.length > 1 || validLines.length > 0)) {
        map.fitBounds(bounds, 48)
      } else if (fitToData && markers.length === 1) {
        map.setCenter({ lat: markers[0].lat, lng: markers[0].lng })
        map.setZoom(12)
      } else if (!fitToData) {
        map.setCenter(center)
        map.setZoom(zoom)
      }
    }

    drawRoutes()

    return () => {
      cancelled = true
    }
  }, [ready, apiKey, markers, polylines, center, zoom, fitToData])

  if (!apiKey) {
    return (
      <div className="flex h-full min-h-[250px] items-center justify-center rounded-xl bg-gray-100 p-4 text-center text-xs text-gray-600">
        Falta configurar VITE_GOOGLE_MAPS_API_KEY en .env.
      </div>
    )
  }

  if (mapError) {
    return (
      <div className="flex h-full min-h-[250px] items-center justify-center rounded-xl bg-amber-50 p-4 text-center text-xs text-amber-800 border border-amber-200">
        {mapError}
      </div>
    )
  }

  return <div ref={containerRef} className={className} />
}
