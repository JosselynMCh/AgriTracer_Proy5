import { useEffect, useState } from 'react'
import { apiFetch } from '../../services/apiClient'

export default function GlobalFiltersBar({ filters, onChange }) {
  const [options, setOptions] = useState({ campanas: [], periodos: [] })

  useEffect(() => {
    let cancelled = false
    apiFetch('/api/filtros')
      .then((res) => {
        if (!cancelled) {
          setOptions({
            campanas: res.campanas || [],
            periodos: res.periodos || [],
          })
        }
      })
      .catch(() => {
        // Si falla la carga de catálogos, mantener selectores básicos
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Filtra los periodos (cultivos + fechas) correspondientes al año de campaña elegido
  const availablePeriodos = filters.campana
    ? options.periodos.filter((p) => {
        const year = filters.campana
        return (
          String(p.campana || '').includes(year) ||
          String(p.nombre || '').includes(year) ||
          String(p.anio || '') === year
        )
      })
    : options.periodos

  const hasActiveFilter =
    Boolean(filters.campana) ||
    Boolean(filters.idPeriodo) ||
    Boolean(filters.soloPico)

  return (
    <div className="rounded-xl border border-gray-200/80 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
        <span className="text-xs font-bold uppercase tracking-wide text-gray-500 mr-1">
          Filtros globales:
        </span>

        {/* Campaña general (por año: Campaña 2024, 2025, 2026...) */}
        <select
          value={filters.campana}
          onChange={(e) =>
            onChange({
              ...filters,
              campana: e.target.value,
              idPeriodo: '',
            })
          }
          aria-label="Filtrar por campaña"
          className="w-full sm:w-auto rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-1.5 text-xs font-medium text-gray-800 outline-none focus:border-[#147a3f]"
        >
          <option value="">Todas las campañas</option>
          {options.campanas.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        {/* Periodo específico (Palta, Arándano, fechas...) */}
        <select
          value={filters.idPeriodo}
          onChange={(e) =>
            onChange({ ...filters, idPeriodo: e.target.value })
          }
          aria-label="Filtrar por periodo"
          className="w-full sm:w-auto rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-1.5 text-xs font-medium text-gray-800 outline-none focus:border-[#147a3f]"
        >
          <option value="">Todos los periodos</option>
          {availablePeriodos.map((p) => (
            <option key={p.id_periodo} value={p.id_periodo}>
              {p.nombre} ({p.fecha_inicio_fmt} - {p.fecha_fin_fmt})
            </option>
          ))}
        </select>

        {/* Semanas Pico (Nov-Dic · 12k-15k) */}
        <button
          type="button"
          onClick={() =>
            onChange({ ...filters, soloPico: !filters.soloPico })
          }
          aria-pressed={filters.soloPico}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
            filters.soloPico
              ? 'bg-amber-500 text-white shadow-xs'
              : 'border border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
          }`}
        >
          <span>🔥</span>
          <span>Semanas Pico (Nov–Dic · 12,000–15,000 trab.)</span>
        </button>
      </div>

      {hasActiveFilter && (
        <button
          type="button"
          onClick={() =>
            onChange({ campana: '', idPeriodo: '', soloPico: false })
          }
          className="text-xs font-semibold text-gray-500 hover:text-gray-800 underline cursor-pointer"
        >
          Limpiar filtros
        </button>
      )}
    </div>
  )
}
