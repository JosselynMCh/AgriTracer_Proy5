import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch, buildFilterQuery } from '../../services/apiClient'
import GoogleMapView from '../common/GoogleMapView'
import LoadingOverlay from '../common/LoadingOverlay'

const ROUTE_COLORS = ['#15803d', '#2563eb', '#f59e0b', '#ef4444', '#8b5cf6', '#0d9488']

const EMPTY_FORM = {
  nombre: '',
  descripcion_origen: '',
  descripcion_destino: '',
  distancia_estimada_km: '',
  duracion_estimada_minutos: '',
  tipo_ruta: 'DIARIA',
  esta_activo: true,
  origen_coords: null,
  destino_coords: null,
}

export default function RutasTransporteSection({ globalFilters }) {
  const [data, setData] = useState(null)
  const [loadedKey, setLoadedKey] = useState(null)
  const [error, setError] = useState('')
  const [mapMode, setMapMode] = useState('Ruta')
  const [detailRoute, setDetailRoute] = useState(null)

  // Modal Nueva / Editar Ruta
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingRouteId, setEditingRouteId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [pickingPoint, setPickingPoint] = useState('origen') // 'origen' | 'destino'
  const [saving, setSaving] = useState(false)

  const filterQs = buildFilterQuery(globalFilters)

  const reloadRutas = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/rutas${filterQs}`)
      setData(res)
      setLoadedKey(filterQs)
      setError('')
    } catch (err) {
      setLoadedKey(filterQs)
      setError(err.message)
    }
  }, [filterQs])

  useEffect(() => {
    let cancelled = false
    apiFetch(`/api/rutas${filterQs}`)
      .then((res) => {
        if (!cancelled) {
          setData(res)
          setLoadedKey(filterQs)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadedKey(filterQs)
          setError(err.message)
        }
      })
    return () => {
      cancelled = true
    }
  }, [filterQs])

  const loading = loadedKey !== filterQs && !error

  const summary = data?.summary || {}
  const alertaOperativa = data?.alertaOperativa || null
  const comparativoTI = data?.comparativoDecisionTI || null
  const compResumen = comparativoTI?.resumen || null
  const compFilas = comparativoTI?.filas || []
  const tramosProximidad = useMemo(() => data?.tramosProximidad || [], [data])
  const rutas = useMemo(() => data?.rutas || [], [data])
  const allParaderos = useMemo(() => data?.paraderos || [], [data])
  const buses = useMemo(() => data?.buses || [], [data])

  const { polylines, markers } = useMemo(() => {
    const visibleParaderos = detailRoute
      ? allParaderos.filter((p) => Number(p.id_ruta) === Number(detailRoute.id_ruta))
      : []

    const byRoute = new Map()
    visibleParaderos.forEach((p) => {
      if (!byRoute.has(p.id_ruta)) byRoute.set(p.id_ruta, [])
      byRoute.get(p.id_ruta).push(p)
    })

    const lines = Array.from(byRoute.values()).map((stops, idx) => ({
      path: stops.map((s) => ({ lat: s.latitud, lng: s.longitud })),
      color: ROUTE_COLORS[idx % ROUTE_COLORS.length],
      weight: 5,
      opacity: mapMode === 'Ruta' ? 0.95 : 0.45,
    }))

    const stopMarkers =
      mapMode === 'Ruta'
        ? Array.from(byRoute.values()).flatMap((stops) =>
            stops.map((s, idx) => {
              const isFirst = idx === 0
              const isLast = idx === stops.length - 1 && stops.length > 1
              return {
                lat: s.latitud,
                lng: s.longitud,
                title: s.nombre_paradero,
                label: String(s.orden_paradero),
                color: isFirst ? '#16a34a' : isLast ? '#dc2626' : '#f97316',
                scale: 12,
                zIndex: 10,
                info: `<strong>${s.nombre_paradero}</strong><br/>Paradero #${s.orden_paradero}`,
              }
            })
          )
        : []

    const busMarkers =
      detailRoute && mapMode === 'Buses'
        ? buses
            .filter((b) => typeof b.latitud === 'number' && typeof b.longitud === 'number')
            .map((b) => ({
              lat: b.latitud,
              lng: b.longitud,
              title: `${b.codigo_bus} (${b.numero_placa})`,
              label: 'B',
              color: '#0b3d2c',
              scale: 12,
              zIndex: 20,
              info: `<strong>${b.codigo_bus}</strong><br/>Placa: ${b.numero_placa}<br/>Estado: ${b.estado_bus}`,
            }))
        : []

    return {
      polylines: lines,
      markers: [...stopMarkers, ...busMarkers],
    }
  }, [allParaderos, buses, detailRoute, mapMode])

  // Marcadores y línea de vista previa dentro del modal de Nueva Ruta
  const pickerMarkers = useMemo(() => {
    const list = []
    if (form.origen_coords) {
      list.push({
        lat: form.origen_coords.lat,
        lng: form.origen_coords.lng,
        title: 'Origen (A)',
        label: 'A',
        color: '#16a34a',
        scale: 12,
      })
    }
    if (form.destino_coords) {
      list.push({
        lat: form.destino_coords.lat,
        lng: form.destino_coords.lng,
        title: 'Destino (B)',
        label: 'B',
        color: '#dc2626',
        scale: 12,
      })
    }
    return list
  }, [form.origen_coords, form.destino_coords])

  const pickerPolylines = useMemo(() => {
    if (form.origen_coords && form.destino_coords) {
      return [
        {
          path: [form.origen_coords, form.destino_coords],
          color: '#147a3f',
          weight: 4,
        },
      ]
    }
    return []
  }, [form.origen_coords, form.destino_coords])

  const openCreateModal = () => {
    setEditingRouteId(null)
    setForm(EMPTY_FORM)
    setPickingPoint('origen')
    setShowFormModal(true)
  }

  const openEditModal = (route) => {
    setEditingRouteId(route.id_ruta)
    setForm({
      nombre: route.nombre || '',
      descripcion_origen: route.descripcion_origen || '',
      descripcion_destino: route.descripcion_destino || '',
      distancia_estimada_km: route.distancia_estimada_km ?? '',
      duracion_estimada_minutos: route.duracion_estimada_minutos ?? '',
      tipo_ruta: route.tipo_ruta || route.modalidad || 'DIARIA',
      esta_activo: Boolean(route.esta_activo),
      origen_coords: null,
      destino_coords: null,
    })
    setShowFormModal(true)
  }

  const handleSaveRoute = async (e) => {
    e.preventDefault()
    if (!form.nombre.trim() || !form.descripcion_origen.trim() || !form.descripcion_destino.trim()) {
      return
    }

    try {
      setSaving(true)
      if (editingRouteId) {
        await apiFetch(`/api/rutas/${editingRouteId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        })
      } else {
        await apiFetch('/api/rutas', {
          method: 'POST',
          body: JSON.stringify(form),
        })
      }
      setShowFormModal(false)
      await reloadRutas()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const kpiItems = [
    {
      id: 'buses',
      label: 'Buses Activos',
      value: `${summary.busesActivos ?? 0} / ${summary.totalBuses ?? 0}`,
      icon: 'bus',
    },
    {
      id: 'rutas',
      label: 'Rutas Activas',
      value: `${summary.rutasActivas ?? 0} / ${summary.totalRutas ?? 0}`,
      icon: 'route',
    },
    {
      id: 'costo',
      label: 'Costo Promedio',
      value: `S/. ${Number(summary.costoPromedio || 0).toFixed(2)}`,
      icon: 'bus',
    },
  ]

  const detailStops = detailRoute
    ? allParaderos.filter((p) => Number(p.id_ruta) === Number(detailRoute.id_ruta))
    : []

  return (
    <div className="space-y-4">
      <LoadingOverlay show={loading || saving} />
      {/* Encabezado + Botón Nueva Ruta */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-[#0b4f34]">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10Zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM6 11V6h12v5H6Z" />
            </svg>
          </span>
          <h1 className="text-xl font-bold text-gray-900">Rutas y Transporte</h1>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#147a3f] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#0f6132] cursor-pointer"
        >
          <span className="text-base leading-none">+</span>
          <span>Nueva Ruta</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Tarjetas KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {kpiItems.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-4 rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-100/80 text-[#15803d]">
              {item.icon === 'route' ? (
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2a4 4 0 0 0-4 4c0 2.5 4 7 4 7s4-4.5 4-7a4 4 0 0 0-4-4Zm0 5.5A1.5 1.5 0 1 1 12 4.5a1.5 1.5 0 0 1 0 3ZM6 15a2 2 0 1 0 0 4h4v2h4v-2h4a2 2 0 1 0 0-4H6Z" />
                </svg>
              ) : (
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10Zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM6 11V6h12v5H6Z" />
                </svg>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500">{item.label}</p>
              <span className="mt-0.5 block text-2xl font-bold text-gray-900">
                {item.value}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Rutas diarias vs. de campaña y costo en S/. (Decisiones de TI) */}
      {compResumen && (
        <section className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">
                Rutas Diarias vs. de Campaña y Costo en S/. (Decisiones de TI)
              </h2>
              <p className="text-[11px] text-gray-500">
                Comparativa de conteo de rutas, costo total, costo por persona frente al tope de S/.{' '}
                {Number(compResumen.topeCosto || 18.8).toFixed(2)} y cumplimiento (meta{' '}
                {compResumen.metaCumplimiento2027 || 95}% en 2027)
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-700">
              Meta 2027: ≥ {compResumen.metaCumplimiento2027 || 95}% cumplimiento
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3">
              <p className="text-[11px] font-medium text-gray-500">
                Conteo Diarias vs. Campaña
              </p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                {compResumen.rutasDiarias} Diarias · {compResumen.rutasCampana} Campaña
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3">
              <p className="text-[11px] font-medium text-gray-500">Costo Total (S/.)</p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                S/.{' '}
                {Number(compResumen.costoTotalGeneral || 0).toLocaleString('es-PE', {
                  minimumFractionDigits: 2,
                })}
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3">
              <p className="text-[11px] font-medium text-gray-500">
                Costo / Persona vs. Tope
              </p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                S/. {Number(compResumen.costoPersonaGeneral || 0).toFixed(2)}{' '}
                <span className="text-xs font-semibold text-gray-500">
                  / S/. {Number(compResumen.topeCosto || 18.8).toFixed(2)}
                </span>
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3">
              <p className="text-[11px] font-medium text-gray-500">
                Cumplimiento de Rutas
              </p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                {compResumen.cumplimientoGlobalPct}%{' '}
                <span className="text-xs font-semibold text-amber-600">
                  (Meta {compResumen.metaCumplimiento2027 || 95}% en 2027)
                </span>
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 font-semibold">
                  <th className="py-2 pr-3">Modalidad</th>
                  <th className="py-2 pr-3 text-center">Cantidad de Rutas</th>
                  <th className="py-2 pr-3">Costo Total (S/.)</th>
                  <th className="py-2 pr-3">Costo / Persona (Tope S/. 18.80)</th>
                  <th className="py-2">Cumplimiento (Meta 95% en 2027)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {compFilas.map((fila) => (
                  <tr key={fila.modalidad} className="hover:bg-gray-50/70">
                    <td className="py-3 pr-3 font-semibold text-gray-900">
                      {fila.modalidad}
                    </td>
                    <td className="py-3 pr-3 text-center font-semibold">
                      {fila.cantidadRutas}
                    </td>
                    <td className="py-3 pr-3 font-medium whitespace-nowrap">
                      S/.{' '}
                      {Number(fila.costoTotal || 0).toLocaleString('es-PE', {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          fila.cumpleTope
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        S/. {Number(fila.costoPersona || 0).toFixed(2)} / S/.{' '}
                        {Number(fila.topeCosto || 18.8).toFixed(2)}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 rounded-full bg-gray-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              fila.cumplimientoPct >= fila.metaCumplimiento
                                ? 'bg-emerald-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, fila.cumplimientoPct)}%` }}
                          />
                        </div>
                        <span className="font-semibold text-gray-800">
                          {fila.cumplimientoPct}%
                        </span>
                        <span className="text-[11px] text-gray-500">
                          (Meta {fila.metaCumplimiento}%)
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {comparativoTI?.conclusion && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
              {comparativoTI.conclusion}
            </p>
          )}
        </section>
      )}

      {alertaOperativa && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
            alertaOperativa.nivel === 'ALTO'
              ? 'border-amber-200 bg-amber-50/80 text-amber-900'
              : 'border-sky-200 bg-sky-50/80 text-sky-900'
          }`}
        >
          <div>
            <strong className="font-bold">{alertaOperativa.titulo}:</strong>{' '}
            <span>{alertaOperativa.mensaje}</span>
          </div>
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold uppercase">
            Nivel {alertaOperativa.nivel}
          </span>
        </div>
      )}

      {/* Tabla + Mapa */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7 rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-[15px] font-bold text-gray-900">
                Rutas Disponibles
              </h2>
              <p className="text-[11px] text-gray-400">
                Haz clic en el ojito (👁) de una ruta para ver su mapa y detalle
              </p>
            </div>
            {detailRoute ? (
              <button
                type="button"
                onClick={() => setDetailRoute(null)}
                className="text-xs font-semibold text-[#15803d] hover:underline cursor-pointer"
              >
                Limpiar selección
              </button>
            ) : (
              <span className="text-xs font-semibold text-gray-500">
                {rutas.length} rutas
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 font-semibold">
                  <th className="py-2.5 pr-3">Nombre de Ruta</th>
                  <th className="py-2.5 pr-3">Origen - Destino</th>
                  <th className="py-2.5 pr-3">Distancia (km)</th>
                  <th className="py-2.5 pr-3">Estado</th>
                  <th className="py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {rutas.map((route) => {
                  const isFocused = Number(detailRoute?.id_ruta) === Number(route.id_ruta)
                  return (
                    <tr
                      key={route.id_ruta}
                      className={`transition ${
                        isFocused ? 'bg-emerald-50/80' : 'hover:bg-gray-50/70'
                      }`}
                    >
                      <td className="py-3.5 pr-3 font-medium text-gray-900 whitespace-nowrap">
                        <span>{route.nombre}</span>
                        <span
                          className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            route.modalidad === 'DIARIA'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-sky-50 text-sky-700 border border-sky-200'
                          }`}
                        >
                          {route.modalidad === 'DIARIA' ? 'Diaria' : 'Campaña'}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3">
                        {route.descripcion_origen} - {route.descripcion_destino}
                      </td>
                      <td className="py-3.5 pr-3 font-medium">
                        {route.distancia_estimada_km ?? '—'}
                      </td>
                      <td className="py-3.5 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            route.esta_activo
                              ? 'border border-emerald-200 bg-emerald-100 text-emerald-700'
                              : 'border border-gray-200 bg-gray-100 text-gray-600'
                          }`}
                        >
                          {route.esta_activo ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5 text-[#0284c7]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setDetailRoute(route)
                            }}
                            aria-label={`Ver ${route.nombre}`}
                            className="rounded p-1 hover:bg-sky-50 cursor-pointer"
                          >
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openEditModal(route)
                            }}
                            aria-label={`Editar ${route.nombre}`}
                            className="rounded p-1 hover:bg-sky-50 cursor-pointer"
                          >
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mapa de Rutas + Detalle debajo */}
        <div className="xl:col-span-5 rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs flex flex-col gap-4">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-gray-900">
                {detailRoute ? `Mapa: ${detailRoute.nombre}` : 'Mapa de Rutas'}
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-gray-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" /> Origen
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> Destino
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0b3d2c]" /> Bus
                </span>
              </div>
            </div>

            <div className="relative h-[280px] overflow-hidden rounded-xl border border-gray-100 bg-[#e6eef6]">
              {detailRoute && (
                <div className="absolute right-3 top-3 z-10 inline-flex rounded-lg border border-gray-200 bg-white p-0.5 shadow-xs text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setMapMode('Ruta')}
                    className={`rounded-md px-3 py-1 transition cursor-pointer ${
                      mapMode === 'Ruta'
                        ? 'bg-emerald-100 text-[#15803d]'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Ruta
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode('Buses')}
                    className={`rounded-md px-3 py-1 transition cursor-pointer ${
                      mapMode === 'Buses'
                        ? 'bg-emerald-100 text-[#15803d]'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Buses
                  </button>
                </div>
              )}

              {!detailRoute && (
                <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 rounded-lg border border-emerald-200 bg-white/95 px-3 py-2 text-center text-[11px] font-medium text-gray-700 shadow-xs">
                  Haz clic en el ojito (👁) de una ruta en la tabla para visualizar su trazado aquí.
                </div>
              )}

              <GoogleMapView
                center={{ lat: -6.25, lng: -79.85 }}
                zoom={8}
                polylines={polylines}
                markers={markers}
                className="h-full w-full"
              />
            </div>
          </div>

          {/* Detalle debajo del mapa */}
          {detailRoute ? (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-gray-900">
                    {detailRoute.nombre}
                  </h3>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      detailRoute.modalidad === 'DIARIA'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {detailRoute.modalidad === 'DIARIA' ? 'Ruta Diaria' : 'Ruta de Campaña'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailRoute(null)}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-800 cursor-pointer"
                >
                  ✕ Cerrar
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-gray-700">
                <p><strong>Origen:</strong> {detailRoute.descripcion_origen}</p>
                <p><strong>Destino:</strong> {detailRoute.descripcion_destino}</p>
                <p><strong>Distancia:</strong> {detailRoute.distancia_estimada_km ?? '—'} km</p>
                <p><strong>Duración est.:</strong> {detailRoute.duracion_estimada_minutos ?? '—'} min</p>
              </div>

              <div className="border-t border-emerald-200/70 pt-2">
                <p className="text-[11px] font-bold text-gray-800 mb-1.5">
                  Paraderos ({detailStops.length})
                </p>
                {detailStops.length > 0 ? (
                  <ul className="space-y-1 text-[11px] text-gray-600 max-h-32 overflow-y-auto pr-1">
                    {detailStops.map((s) => (
                      <li key={s.id_paradero} className="flex items-center justify-between">
                        <span>
                          <strong>#{s.orden_paradero}</strong> {s.nombre_paradero}
                        </span>
                        <span className="text-[10px] text-gray-400">
                          {s.latitud.toFixed(4)}, {s.longitud.toFixed(4)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-gray-500">Sin paraderos registrados.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-4 text-center text-xs text-gray-500">
              Selecciona el ícono <strong>👁</strong> de cualquier ruta para ver su recorrido en el mapa y su detalle completo aquí debajo.
            </div>
          )}
        </div>
      </div>

      {/* Indicador de Tramo de Ruta y Proximidad */}
      <section className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-gray-900">
              Indicador de Tramo de Ruta y Proximidad (Ordenado por Cercanía)
            </h2>
            <p className="text-[11px] text-gray-500">
              Paraderos ordenados de mayor a menor proximidad al origen del trabajador y al fundo, con ocupación del bus y acción sugerida
            </p>
          </div>
          {detailRoute && (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold text-emerald-700">
              Filtrado: {detailRoute.nombre}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-[13px]">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 font-semibold">
                <th className="py-2.5 pr-3">Paradero / Tramo</th>
                <th className="py-2.5 pr-3">Ruta</th>
                <th className="py-2.5 pr-3">Distancia / Tiempo</th>
                <th className="py-2.5 pr-3">Ocupación Bus</th>
                <th className="py-2.5 pr-3">Índice Proximidad</th>
                <th className="py-2.5">Acción de Decisión</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {(detailRoute
                ? tramosProximidad.filter((t) => Number(t.id_ruta) === Number(detailRoute.id_ruta))
                : tramosProximidad
              ).map((tramo) => {
                const isTop = tramo.indice_proximidad >= 80
                const isMid = tramo.indice_proximidad >= 60 && tramo.indice_proximidad < 80
                return (
                  <tr
                    key={tramo.id_paradero}
                    className={isTop ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:bg-gray-50/70'}
                  >
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-gray-900">
                        #{tramo.orden_paradero} · {tramo.nombre_paradero}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {tramo.direccion} · {tramo.trabajadores_cercanos} trab. cercanos
                      </p>
                    </td>
                    <td className="py-3 pr-3 font-medium text-gray-800 whitespace-nowrap">
                      {tramo.ruta_nombre}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="font-semibold text-gray-900">{tramo.distancia_km} km</span>
                      <span className="text-gray-400"> · </span>
                      <span className="text-gray-600">{tramo.tiempo_estimado_min} min</span>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="font-semibold text-gray-800">
                        {tramo.pasajeros_actuales}/{tramo.capacidad_bus}
                      </span>
                      <span className="ml-1 text-[11px] text-gray-500">
                        ({tramo.ocupacion_pct}%)
                      </span>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 rounded-full bg-gray-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isTop ? 'bg-emerald-500' : isMid ? 'bg-amber-500' : 'bg-red-500'
                            }`}
                            style={{ width: `${tramo.indice_proximidad}%` }}
                          />
                        </div>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isTop
                              ? 'bg-emerald-100 text-emerald-700'
                              : isMid
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {tramo.indice_proximidad}% · {tramo.nivel_proximidad}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 text-xs font-medium text-[#15803d]">
                      {tramo.accion_decision}
                    </td>
                  </tr>
                )
              })}

              {tramosProximidad.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-gray-500">
                    No hay tramos o paraderos registrados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Registrar / Editar Ruta con selector en mapa */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                {editingRouteId ? 'Editar Ruta' : 'Registrar Nueva Ruta'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRoute} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Nombre de la Ruta
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Ruta Norte Express"
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-[#147a3f]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Origen
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Olmos"
                    value={form.descripcion_origen}
                    onChange={(e) =>
                      setForm({ ...form, descripcion_origen: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-[#147a3f]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Destino
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Fundo Agrovisión"
                    value={form.descripcion_destino}
                    onChange={(e) =>
                      setForm({ ...form, descripcion_destino: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-[#147a3f]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Distancia (km)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="Ej. 65.4"
                    value={form.distancia_estimada_km}
                    onChange={(e) =>
                      setForm({ ...form, distancia_estimada_km: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-[#147a3f]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Tipo de Ruta
                  </label>
                  <select
                    value={form.tipo_ruta}
                    onChange={(e) => setForm({ ...form, tipo_ruta: e.target.value })}
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-[#147a3f]"
                  >
                    <option value="DIARIA">Ruta Diaria</option>
                    <option value="CAMPANA">Ruta de Campaña</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">
                    Duración estimada (min)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Ej. 85"
                    value={form.duracion_estimada_minutos}
                    onChange={(e) =>
                      setForm({ ...form, duracion_estimada_minutos: e.target.value })
                    }
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 outline-none focus:border-[#147a3f]"
                  />
                </div>
              </div>

              {!editingRouteId && (
                <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-700">
                      Ubica los puntos en el mapa (haz clic sobre el mapa):
                    </span>
                    <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setPickingPoint('origen')}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          pickingPoint === 'origen'
                            ? 'bg-emerald-600 text-white'
                            : 'text-gray-600'
                        }`}
                      >
                        Punto A (Origen)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickingPoint('destino')}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          pickingPoint === 'destino'
                            ? 'bg-red-600 text-white'
                            : 'text-gray-600'
                        }`}
                      >
                        Punto B (Destino)
                      </button>
                    </div>
                  </div>

                  <div className="h-52 overflow-hidden rounded-lg border border-gray-200">
                    <GoogleMapView
                      center={{ lat: -6.25, lng: -79.85 }}
                      zoom={8}
                      fitToData={false}
                      markers={pickerMarkers}
                      polylines={pickerPolylines}
                      onMapClick={(coords) => {
                        if (pickingPoint === 'origen') {
                          setForm((prev) => ({ ...prev, origen_coords: coords }))
                          setPickingPoint('destino')
                        } else {
                          setForm((prev) => ({ ...prev, destino_coords: coords }))
                        }
                      }}
                      className="h-full w-full"
                    />
                  </div>

                  <div className="flex flex-wrap justify-between text-[11px] text-gray-500">
                    <span>
                      Origen A:{' '}
                      {form.origen_coords
                        ? `${form.origen_coords.lat}, ${form.origen_coords.lng}`
                        : 'Sin marcar'}
                    </span>
                    <span>
                      Destino B:{' '}
                      {form.destino_coords
                        ? `${form.destino_coords.lat}, ${form.destino_coords.lng}`
                        : 'Sin marcar'}
                    </span>
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.esta_activo}
                  onChange={(e) =>
                    setForm({ ...form, esta_activo: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#147a3f]"
                />
                <span>Ruta activa</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="rounded-lg border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#147a3f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0f6132] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Guardando...' : editingRouteId ? 'Actualizar' : 'Guardar Ruta en BD'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
