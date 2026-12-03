import { useState } from 'react'

function IconShield({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 4v5c0 5-3.5 7.5-7 9-3.5-1.5-7-4-7-9V7l7-4z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01" />
    </svg>
  )
}

function IconTrendDown({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7l6 6 4-4 8 8" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h4v-4" />
    </svg>
  )
}

function IconSmile({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 14s1.5 2 4 2 4-2 4-2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 9h.01M15 9h.01" />
    </svg>
  )
}

const NIVEL_STYLES = {
  CRITICO: {
    label: 'Crítico',
    cls: 'bg-red-100 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
  ALTO: {
    label: 'Alto',
    cls: 'bg-amber-100 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  MEDIO: {
    label: 'Medio',
    cls: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    dot: 'bg-yellow-500',
  },
  BAJO: {
    label: 'Controlado',
    cls: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
}

const TABS = [
  { id: 'edm03', label: 'Riesgos y Acciones (EDM03)', icon: IconShield },
  { id: 'rutas', label: 'Rutas Diarias vs. Campaña (Costo S/.)', icon: IconTrendDown },
  { id: 'satisfaccion', label: 'Satisfacción Laboral', icon: IconSmile },
]

export default function GovernanceMatrixCard({ matriz }) {
  const [activeTab, setActiveTab] = useState('edm03')

  const riesgos = matriz?.riesgos || []
  const resumenRent = matriz?.resumenRentabilidad || null
  const comparativo = matriz?.comparativoRutas || null
  const satisfaccion = matriz?.satisfaccion || null

  return (
    <div className="rounded-xl border border-gray-200/80 bg-white p-4 shadow-xs flex flex-col h-full">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900">
            Matriz de Riesgos y Decisiones de Gobierno (EDM03)
          </h2>
          <p className="text-[11px] text-gray-500">
            Riesgos territoriales, capacidad de flota y comparativa de costos de transporte
          </p>
        </div>
      </div>

      {/* Pestañas superiores */}
      <div className="mb-3 flex flex-wrap gap-1.5 border-b border-gray-200 pb-2.5">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isActive
                  ? 'bg-[#15803d] text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200/70 hover:text-gray-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Pestaña 1: Riesgos y Acciones de Gobierno (EDM03) */}
      {activeTab === 'edm03' && (
        <div className="flex flex-col justify-between gap-3 flex-1">
          {resumenRent && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                <p className="text-[10px] font-semibold text-emerald-800 uppercase">
                  Ahorro por priorizar origen cercano / HPW
                </p>
                <p className="text-sm font-bold text-emerald-950">
                  S/. {Number(resumenRent.ahorroPorPersona || 0).toFixed(2)} / pers.{' '}
                  <span className="text-[11px] font-semibold text-emerald-700">
                    (S/. {Number(resumenRent.ahorroEstimadoTotal || 0).toLocaleString('es-PE')} est.)
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
                <p className="text-[10px] font-semibold text-amber-800 uppercase">
                  Brecha de reingreso HPW por zona
                </p>
                <p className="text-sm font-bold text-amber-950">
                  {resumenRent.zonaMayorBrecha}: {resumenRent.tasaZonaMayorBrecha}%{' '}
                  <span className="text-[11px] font-semibold text-amber-700">
                    ({resumenRent.brechaZona} pts vs 65%)
                  </span>
                </p>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 font-semibold">
                <th className="py-2 pr-2.5">Zona / Corredor</th>
                <th className="py-2 pr-2.5">Riesgo Detectado</th>
                <th className="py-2 pr-2.5">Nivel</th>
                <th className="py-2">Decisión Sugerida / Responsable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {riesgos.map((row) => {
                const badge = NIVEL_STYLES[row.nivel] || NIVEL_STYLES.MEDIO
                return (
                  <tr key={row.id} className="hover:bg-gray-50/70 align-top">
                    <td className="py-2.5 pr-2.5 font-semibold text-gray-900">
                      {row.zona}
                    </td>
                    <td className="py-2.5 pr-2.5 text-gray-700">{row.riesgo}</td>
                    <td className="py-2.5 pr-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2.5 text-gray-800">
                      <span className="font-medium">{row.decision}</span>
                      <span className="ml-1 font-semibold text-[#15803d]">
                        — {row.responsable}
                      </span>
                    </td>
                  </tr>
                )
              })}

              {riesgos.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-gray-500">
                    No hay riesgos registrados para los filtros seleccionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Pestaña 2: Rutas Diarias vs. Campaña (Costo S/.) */}
      {activeTab === 'rutas' && (
        <div className="flex flex-col justify-between gap-3 flex-1">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 font-semibold">
                  <th className="py-2 pr-2.5">Modalidad</th>
                  <th className="py-2 pr-2.5 text-center">Rutas</th>
                  <th className="py-2 pr-2.5">Monto Total (S/.)</th>
                  <th className="py-2 pr-2.5">Costo / Persona</th>
                  <th className="py-2">Proximidad Prom.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {[comparativo?.diarias, comparativo?.campana]
                  .filter(Boolean)
                  .map((item) => {
                    const overCap = !item.cumpleTope
                    return (
                      <tr key={item.tipo} className="hover:bg-gray-50/70">
                        <td className="py-3 pr-2.5 font-semibold text-gray-900">
                          {item.tipo}
                        </td>
                        <td className="py-3 pr-2.5 text-center font-semibold text-gray-800">
                          {item.cantidadRutas}
                        </td>
                        <td className="py-3 pr-2.5 font-medium text-gray-800 whitespace-nowrap">
                          S/.{' '}
                          {Number(item.montoTotal || 0).toLocaleString('es-PE', {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-3 pr-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              overCap
                                ? 'bg-red-100 text-red-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            S/. {Number(item.costoPersona || 0).toFixed(2)}
                            <span className="text-[10px] opacity-80">
                              / S/. {Number(item.topeCosto || 18.8).toFixed(2)}
                            </span>
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-16 rounded-full bg-gray-200 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  item.indiceProximidad >= 75
                                    ? 'bg-emerald-500'
                                    : 'bg-amber-500'
                                }`}
                                style={{ width: `${item.indiceProximidad}%` }}
                              />
                            </div>
                            <span className="font-semibold text-gray-800">
                              {item.indiceProximidad}%
                            </span>
                            <span className="text-[11px] text-gray-500">
                              ({item.distanciaPromedioKm} km)
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}

                {!comparativo && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-gray-500">
                      No hay datos comparativos de rutas disponibles.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {comparativo && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-bold text-emerald-800">
                  Conclusión de Ahorro (Tope S/.{' '}
                  {Number(comparativo.topeCosto || 18.8).toFixed(2)}/persona)
                </span>
                {comparativo.ahorroPorPersona > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    Ahorro S/. {Number(comparativo.ahorroPorPersona).toFixed(2)} (
                    {comparativo.pctAhorro}%)
                  </span>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-emerald-800">
                {comparativo.conclusion}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Pestaña 3: Satisfacción Laboral (Encuestas y Seguimiento) */}
      {activeTab === 'satisfaccion' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 flex-1">
          <div className="rounded-lg border border-gray-200 bg-gray-50/50 p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-gray-800">
                Dimensiones Evaluadas ({satisfaccion?.totalEncuestas ?? 0} encuestas)
              </span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                Prom. {Number(satisfaccion?.promedioGeneral || 0).toFixed(2)} / 5.0
              </span>
            </div>

            <div className="space-y-1.5">
              {(satisfaccion?.dimensiones || []).map((dim) => {
                const pct = Math.min(100, Math.round((Number(dim.promedio || 0) / 5) * 100))
                return (
                  <div
                    key={dim.codigo}
                    className="rounded-md border border-gray-200/80 bg-white px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-gray-800 truncate">
                        {dim.nombre}
                      </span>
                      <span className="font-bold text-gray-900 shrink-0">
                        {Number(dim.promedio || 0).toFixed(2)} / 5
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-gray-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            dim.promedio >= 3.5
                              ? 'bg-emerald-500'
                              : dim.promedio >= 2.8
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-red-600 font-semibold shrink-0">
                        {dim.criticos} críticas
                      </span>
                    </div>
                  </div>
                )
              })}

              {(satisfaccion?.dimensiones || []).length === 0 && (
                <p className="py-4 text-center text-[11px] text-gray-500">
                  Sin encuestas para los filtros seleccionados.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-gray-200 bg-gray-50/50 p-2.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-gray-800">
                Seguimiento de Mejoras por Área
              </span>
              <span className="text-[10px] font-semibold text-gray-500">
                Calificaciones ≤ 2
              </span>
            </div>

            <div className="space-y-1.5">
              {(satisfaccion?.seguimientoAreas || []).map((seg) => (
                <div
                  key={seg.area}
                  className="flex items-center justify-between gap-2 rounded-md border border-gray-200/80 bg-white px-2.5 py-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{seg.area}</p>
                    <p className="text-[10px] text-gray-500">
                      {seg.pendientes} acciones pendientes
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 shrink-0">
                    {seg.alta_prioridad} prioridad alta
                  </span>
                </div>
              ))}

              {(satisfaccion?.seguimientoAreas || []).length === 0 && (
                <p className="py-4 text-center text-[11px] text-gray-500">
                  Sin seguimientos pendientes para los filtros seleccionados.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
