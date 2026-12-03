import { useEffect, useId, useMemo, useState } from 'react'
import { apiFetch } from '../../services/apiClient'

const DEFAULT_POINTS = [
  { id: 'olmos', label: 'Olmos (Fundo)' },
  { id: 'motupe', label: 'Motupe (Tramo)' },
  { id: 'chiclayo', label: 'Chiclayo (Origen)' },
  { id: 'ferrenafe', label: 'Ferreñafe (Origen)' },
  { id: 'chulucanas', label: 'Chulucanas (Piura)' },
]

function GoogleStyleWeatherIcon({ type, desc, size = 56 }) {
  const uid = useId().replace(/:/g, '')
  const key = String(type || '').toUpperCase()
  const text = String(desc || '').toLowerCase()

  const isThunder = key.includes('THUNDER') || text.includes('tormenta')
  const isRain =
    key.includes('RAIN') ||
    key.includes('SHOWER') ||
    key.includes('DRIZZLE') ||
    text.includes('lluvia') ||
    text.includes('llovizna')
  const isClear = key === 'CLEAR' || text.includes('despejado') || text.includes('soleado')
  const isPartly =
    key === 'MOSTLY_CLEAR' ||
    key === 'PARTLY_CLOUDY' ||
    text.includes('parcial')

  const cloudGradId = `cg-${uid}`
  const sunGradId = `sg-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 select-none"
    >
      <defs>
        <linearGradient id={cloudGradId} x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f3f4f6" />
          <stop offset="55%" stopColor="#d1d5db" />
          <stop offset="100%" stopColor="#9ca3af" />
        </linearGradient>
        <linearGradient id={sunGradId} x1="18" y1="10" x2="42" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f97316" />
        </linearGradient>
      </defs>

      {isClear && (
        <circle cx="32" cy="32" r="15" fill={`url(#${sunGradId})`} />
      )}

      {isPartly && (
        <circle cx="24" cy="24" r="11" fill={`url(#${sunGradId})`} />
      )}

      {!isClear && (
        <path
          d="M21 44h23.5c5.25 0 9.5-4.1 9.5-9.2 0-4.7-3.65-8.65-8.35-9.15C44.15 19.55 38.75 15 32.2 15c-6.85 0-12.55 4.95-13.65 11.45C13.85 27.1 10.5 31.1 10.5 35.8c0 4.55 3.7 8.2 8.25 8.2H21Z"
          fill={`url(#${cloudGradId})`}
        />
      )}

      {isRain && !isThunder && (
        <path
          d="M35.5 46.5c0 0-4.5 5.2-4.5 8a4.5 4.5 0 0 0 9 0c0-2.8-4.5-8-4.5-8Z"
          fill="#2563eb"
        />
      )}

      {isThunder && (
        <path
          d="M33 44l-4 7h4l-2 6 7-8h-4l2-5h-3Z"
          fill="#f59e0b"
        />
      )}
    </svg>
  )
}

export default function WeatherCorridorWidget() {
  const [selectedPoint, setSelectedPoint] = useState('olmos')
  const [unit, setUnit] = useState('C')
  const [metricTab, setMetricTab] = useState('temp') // 'temp' | 'rain' | 'wind'
  const [selectedDayIdx, setSelectedDayIdx] = useState(0)
  const [weather, setWeather] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiFetch(`/api/prediccion/clima?punto=${encodeURIComponent(selectedPoint)}`)
      .then((data) => {
        if (!cancelled) {
          setWeather(data)
          setSelectedDayIdx(0)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [selectedPoint])

  const loading = weather?.point?.id !== selectedPoint && !error

  const toDisplayTemp = (tempC) => {
    if (tempC == null) return '--'
    return unit === 'C' ? Math.round(tempC) : Math.round((tempC * 9) / 5 + 32)
  }

  const chartData = useMemo(() => {
    const list = weather?.hourly || []
    if (list.length === 0) {
      return { coords: [], linePath: '', areaPath: '', width: 640, height: 96, color: '#fbbc04', fill: '#fef3c7' }
    }

    const width = 640
    const height = 96
    const padX = 28
    const padTop = 26
    const padBottom = 6

    const values = list.map((item) =>
      metricTab === 'temp'
        ? unit === 'C'
          ? item.tempC
          : Math.round((item.tempC * 9) / 5 + 32)
        : metricTab === 'rain'
          ? item.rainPct
          : item.windKmh
    )

    const minVal = Math.min(...values)
    const maxVal = Math.max(...values)
    const span = Math.max(4, maxVal - minVal)

    const coords = list.map((item, idx) => {
      const denom = Math.max(1, list.length - 1)
      const x = list.length === 1 ? width / 2 : padX + (idx * (width - padX * 2)) / denom
      const val = values[idx]
      const y =
        height -
        padBottom -
        ((val - minVal) / span) * (height - padTop - padBottom)
      return {
        ...item,
        displayVal:
          metricTab === 'temp'
            ? `${val}`
            : metricTab === 'rain'
              ? `${val}%`
              : `${val}`,
        x,
        y,
      }
    })

    // Curva suave continua estilo Google Clima
    const linePath = coords.reduce((path, pt, i, arr) => {
      if (i === 0) return `M ${pt.x} ${pt.y}`
      const prev = arr[i - 1]
      const cx = (prev.x + pt.x) / 2
      return `${path} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`
    }, '')

    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`
        : ''

    const palette =
      metricTab === 'temp'
        ? { color: '#fbbc04', fill: '#fef3c7' }
        : metricTab === 'rain'
          ? { color: '#1a73e8', fill: '#dbeafe' }
          : { color: '#0d9488', fill: '#ccfbf1' }

    return { coords, linePath, areaPath, width, height, ...palette }
  }, [weather, metricTab, unit])

  const current = weather?.current
  const points = weather?.points || DEFAULT_POINTS
  const risk = weather?.operationalRisk
  const nowLabel = new Date().toLocaleString('es-PE', {
    weekday: 'long',
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <section className="rounded-2xl border border-gray-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
      {/* Barra superior de ubicación y carretera */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-700">
          <span className="inline-flex items-center gap-1 font-semibold text-gray-900">
            <svg className="h-4 w-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
              <circle cx="12" cy="11" r="2" />
            </svg>
            {weather?.point?.label || 'Olmos (Fundo / Destino)'}
          </span>
          {weather?.point?.sublabel && (
            <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-medium text-[#1a73e8]">
              {weather.point.sublabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {points.map((pt) => {
            const active = selectedPoint === pt.id
            return (
              <button
                key={pt.id}
                type="button"
                onClick={() => setSelectedPoint(pt.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#e8f0fe] text-[#1a73e8] border border-[#d2e3fc]'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200/70'
                }`}
              >
                {pt.label}
              </button>
            )
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Cabecera estilo Google Clima */}
      <div className="flex flex-wrap items-start justify-between gap-4 pt-1">
        <div className="flex items-center gap-3.5">
          <GoogleStyleWeatherIcon
            type={current?.type}
            desc={current?.condition}
            size={60}
          />

          <div className="flex items-start gap-1.5">
            <span className="text-[48px] leading-none font-normal tracking-tight text-[#202124]">
              {loading && !current ? '--' : toDisplayTemp(current?.tempC)}
            </span>
            <div className="mt-1 flex items-center gap-1 text-sm text-[#70757a]">
              <button
                type="button"
                onClick={() => setUnit('C')}
                className={`cursor-pointer ${unit === 'C' ? 'font-medium text-[#202124]' : 'hover:text-gray-800'}`}
              >
                °C
              </button>
              <span className="text-gray-300">|</span>
              <button
                type="button"
                onClick={() => setUnit('F')}
                className={`cursor-pointer ${unit === 'F' ? 'font-medium text-[#202124]' : 'hover:text-gray-800'}`}
              >
                °F
              </button>
            </div>
          </div>

          <div className="pl-2 text-xs leading-relaxed text-[#70757a]">
            <p>Prob. de precipitaciones: {current?.rainPct ?? 0}%</p>
            <p>Humedad: {current?.humidity ?? 0}%</p>
            <p>Viento: a {current?.windKmh ?? 0} km/h</p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-[22px] leading-tight font-normal text-[#202124]">Clima</p>
          <p className="text-sm text-[#70757a] capitalize">{nowLabel}</p>
          <p className="text-sm text-[#70757a]">{current?.condition || 'Cargando...'}</p>
        </div>
      </div>

      {/* Pestañas Temperatura | Precipitaciones | Viento */}
      <div className="flex items-center gap-4 text-[13px]">
        {[
          { id: 'temp', label: 'Temperatura' },
          { id: 'rain', label: 'Precipitaciones' },
          { id: 'wind', label: 'Viento' },
        ].map((tab, i) => {
          const active = metricTab === tab.id
          return (
            <div key={tab.id} className="flex items-center gap-4">
              {i > 0 && <span className="h-3.5 w-px bg-gray-200" />}
              <button
                type="button"
                onClick={() => setMetricTab(tab.id)}
                className={`pb-1.5 border-b-[3px] transition cursor-pointer ${
                  active
                    ? 'border-[#fbbc04] font-medium text-[#202124]'
                    : 'border-transparent text-[#70757a] hover:text-[#202124]'
                }`}
              >
                {tab.label}
              </button>
            </div>
          )
        })}
      </div>

      {/* Gráfica suave con números encima */}
      <div className="w-full overflow-x-auto">
        <div className="min-w-[540px]">
          <svg
            viewBox={`0 0 ${chartData.width || 640} ${chartData.height || 96}`}
            className="w-full h-24 overflow-visible"
          >
            {chartData.areaPath && (
              <path d={chartData.areaPath} fill={chartData.fill} fillOpacity="0.65" />
            )}
            {chartData.linePath && (
              <path
                d={chartData.linePath}
                fill="none"
                stroke={chartData.color}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}
            {chartData.coords.map((c, idx) => (
              <text
                key={idx}
                x={c.x}
                y={c.y - 8}
                textAnchor="middle"
                fontSize="12"
                fontWeight={idx === 0 ? '600' : '500'}
                fill={idx === 0 ? '#202124' : '#70757a'}
              >
                {c.displayVal}
              </text>
            ))}
          </svg>

          <div className="grid grid-cols-8 text-center text-xs text-[#70757a] mt-1.5">
            {(weather?.hourly || []).map((h, idx) => (
              <span key={idx}>{h.label}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Tira de días estilo Google Clima */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2 pt-1">
        {(weather?.daily || []).map((d, idx) => {
          const isSelected = selectedDayIdx === idx
          return (
            <button
              key={`${d.dayLabel}-${idx}`}
              type="button"
              onClick={() => setSelectedDayIdx(idx)}
              className={`rounded-xl py-3 px-2 flex flex-col items-center gap-1.5 transition cursor-pointer ${
                isSelected ? 'bg-[#f8f9fa]' : 'hover:bg-gray-50'
              }`}
            >
              <span className="text-sm text-[#202124] capitalize">{d.dayLabel}</span>
              <GoogleStyleWeatherIcon type={d.type} desc={d.desc} size={40} />
              <div className="text-xs flex items-center gap-1.5">
                <span className="font-medium text-[#202124]">{toDisplayTemp(d.maxC)}°</span>
                <span className="text-[#70757a]">{toDisplayTemp(d.minC)}°</span>
              </div>
            </button>
          )
        })}
      </div>

      {risk && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
            risk.level === 'ALTO'
              ? 'border-red-200 bg-red-50/70 text-red-900'
              : risk.level === 'MEDIO'
                ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
          }`}
        >
          <span>
            <strong>Impacto en ruta ({risk.label}):</strong> {risk.advice}
          </span>
        </div>
      )}
    </section>
  )
}
