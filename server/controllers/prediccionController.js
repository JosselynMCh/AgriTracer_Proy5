import pool from '../db.js'
import { resolveGlobalFilters } from '../utils/filterParams.js'

const NEAR_OLMOS_DISTRICTS = ['olmos', 'motupe']

export async function getPrediccion(req, res) {
  try {
    const { campana, idPeriodo, fechaInicio, fechaFin, soloPico } =
      await resolveGlobalFilters(req.query)

    const [
      convocatoriasRes,
      convocatoriasAllRes,
      topWorkersRes,
      busesRes,
      proveedoresRes,
      rutasRes,
      paraderosRes,
      costoBaseRes,
    ] = await Promise.all([
      pool.query(
        `
        SELECT
          c.id_convocatoria,
          c.titulo,
          COALESCE(c.campana, c.titulo) AS campana,
          TO_CHAR(c.fecha_trabajo, 'DD/MM/YYYY') AS fecha,
          c.turno,
          c.trabajadores_requeridos,
          c.estado,
          COALESCE(z.nombre, 'Sin zona') AS zona,
          COALESCE(d.nombre, 'Sin distrito') AS distrito
        FROM convocatorias c
        LEFT JOIN zonas z ON z.id_zona = c.id_zona
        LEFT JOIN distritos d ON d.id_distrito = c.id_distrito
        WHERE ($1::TEXT IS NULL OR c.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(c.campana, '') || '%')
          AND ($2::DATE IS NULL OR $3::DATE IS NULL OR c.fecha_trabajo BETWEEN $2::DATE AND $3::DATE)
          AND ($4::BOOLEAN = FALSE OR EXTRACT(MONTH FROM c.fecha_trabajo) IN (11, 12))
        ORDER BY c.fecha_trabajo DESC, c.id_convocatoria DESC
        `,
        [campana, fechaInicio, fechaFin, soloPico]
      ),
      pool.query(`
        SELECT
          c.id_convocatoria,
          c.titulo,
          COALESCE(c.campana, c.titulo) AS campana,
          TO_CHAR(c.fecha_trabajo, 'DD/MM/YYYY') AS fecha,
          c.turno,
          c.trabajadores_requeridos,
          c.estado,
          COALESCE(z.nombre, 'Sin zona') AS zona,
          COALESCE(d.nombre, 'Sin distrito') AS distrito
        FROM convocatorias c
        LEFT JOIN zonas z ON z.id_zona = c.id_zona
        LEFT JOIN distritos d ON d.id_distrito = c.id_distrito
        ORDER BY c.fecha_trabajo DESC, c.id_convocatoria DESC
      `),
      pool.query(
        `
        SELECT DISTINCT ON (t.id_trabajador)
          t.id_trabajador,
          t.tipo_documento,
          t.numero_documento,
          t.nombres,
          t.apellidos,
          t.telefono,
          t.paradero_preferido,
          COALESCE(d.nombre, 'Sin distrito') AS distrito,
          COALESCE(pr.campana, pr.nombre, 'Campaña anterior') AS campana_anterior,
          COALESCE(rt.puntaje_hpw, 0)::float AS puntaje_hpw,
          COALESCE(rt.puntaje_productividad, 0)::float AS puntaje_productividad,
          COALESCE(rt.porcentaje_asistencia, 0)::float AS porcentaje_asistencia,
          COALESCE(rt.puntaje_calidad, 0)::float AS puntaje_calidad,
          COALESCE(rt.clasificacion_hpw, 'NO_CLASIFICADO') AS clasificacion_hpw,
          rt.notas_fuente
        FROM trabajadores t
        LEFT JOIN distritos d ON d.id_distrito = t.id_distrito
        LEFT JOIN rendimiento_trabajadores rt ON rt.id_trabajador = t.id_trabajador
        LEFT JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
        WHERE t.estado_trabajador = 'ACTIVO'
          AND ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
          AND ($2::BIGINT IS NULL OR rt.id_periodo = $2)
          AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
        ORDER BY t.id_trabajador, rt.puntaje_hpw DESC NULLS LAST, rt.fecha_evaluacion DESC NULLS LAST
        `,
        [campana, idPeriodo, soloPico]
      ),
      pool.query(`
        SELECT
          b.bus_id,
          b.id_proveedor,
          COALESCE(p.razon_social, 'Flota Propia') AS proveedor,
          b.numero_placa,
          COALESCE(b.codigo_interno, 'BUS-' || b.bus_id) AS codigo_interno,
          b.capacidad,
          b.estado_bus
        FROM buses b
        LEFT JOIN proveedores_transporte p ON p.id_proveedor = b.id_proveedor
        ORDER BY (b.estado_bus = 'DISPONIBLE') DESC, b.capacidad DESC
      `),
      pool.query(`
        SELECT
          p.id_proveedor,
          p.razon_social,
          p.ruc,
          p.nombre_contacto,
          p.telefono,
          COUNT(b.bus_id)::int AS total_buses,
          COALESCE(SUM(b.capacidad), 0)::int AS capacidad_total,
          COUNT(b.bus_id) FILTER (WHERE b.estado_bus = 'DISPONIBLE')::int AS buses_disponibles
        FROM proveedores_transporte p
        LEFT JOIN buses b ON b.id_proveedor = p.id_proveedor
        WHERE p.esta_activo = TRUE
        GROUP BY p.id_proveedor
        ORDER BY buses_disponibles DESC, capacidad_total DESC
      `),
      pool.query(`
        SELECT
          id_ruta,
          nombre,
          descripcion_origen,
          descripcion_destino,
          distancia_estimada_km::float AS distancia_estimada_km,
          duracion_estimada_minutos
        FROM rutas
        WHERE esta_activo = TRUE
        ORDER BY id_ruta ASC
      `),
      pool.query(`
        SELECT
          id_paradero,
          id_ruta,
          nombre_paradero,
          latitud::float AS latitud,
          longitud::float AS longitud,
          orden_paradero
        FROM paraderos_ruta
        WHERE latitud IS NOT NULL AND longitud IS NOT NULL
        ORDER BY id_ruta ASC, orden_paradero ASC
      `),
      pool.query(`
        SELECT COALESCE(
          (SELECT ROUND(AVG(costo_por_persona), 2)::float FROM vista_costo_transporte_por_persona WHERE costo_por_persona IS NOT NULL),
          18.60
        ) AS costo_por_persona
      `),
    ])

    const convocatorias =
      convocatoriasRes.rows.length > 0
        ? convocatoriasRes.rows
        : convocatoriasAllRes.rows
    const requestedId = Number(req.query.id_convocatoria)
    const selectedConvocatoria =
      convocatorias.find((c) => Number(c.id_convocatoria) === requestedId) ||
      convocatorias[0] ||
      null

    const baseRequeridos = Number(selectedConvocatoria?.trabajadores_requeridos || 0)
    const requeridos = soloPico
      ? Math.max(baseRequeridos, 12500)
      : baseRequeridos

    // Ordenar mejores trabajadores por puntaje HPW descendente
    const mejoresTrabajadores = [...topWorkersRes.rows]
      .sort((a, b) => b.puntaje_hpw - a.puntaje_hpw)
      .map((w) => {
        const distLower = (w.distrito || '').toLowerCase()
        const requiereCampamento = !NEAR_OLMOS_DISTRICTS.some((d) =>
          distLower.includes(d)
        )
        return {
          ...w,
          requiere_campamento_olmos: requiereCampamento,
        }
      })

    const trabajadoresLejanos = mejoresTrabajadores.filter(
      (w) => w.requiere_campamento_olmos
    )

    // Predicción de buses disponibles vs requeridos (Best-Fit para minimizar asientos desperdiciados y costos)
    const costoPorAsiento = Number(costoBaseRes.rows[0]?.costo_por_persona || 18.6)
    const busesDisponibles = busesRes.rows.filter(
      (b) => b.estado_bus === 'DISPONIBLE'
    )
    const asientosDisponibles = busesDisponibles.reduce(
      (sum, b) => sum + Number(b.capacidad || 0),
      0
    )

    // Ordenar de menor a mayor capacidad para Best-Fit
    const busesAsc = [...busesDisponibles].sort(
      (a, b) => Number(a.capacidad) - Number(b.capacidad)
    )
    const busesDesc = [...busesDisponibles].sort(
      (a, b) => Number(b.capacidad) - Number(a.capacidad)
    )

    let busesRecomendados = []
    let tipoSeleccion = 'SIN_FLOTA'
    const margenMaximoExceso = Math.max(8, Math.ceil(requeridos * 0.25))
    const capacidadSimilarObjetivo = Math.max(15, Math.ceil(requeridos / 5) * 5)

    if (requeridos > 0 && busesAsc.length > 0) {
      // 1. ¿Un solo bus cubre los requeridos con capacidad similar (sin exceso grande)?
      const singleFit = busesAsc.find((b) => Number(b.capacidad) >= requeridos)
      if (singleFit && Number(singleFit.capacidad) - requeridos <= margenMaximoExceso) {
        busesRecomendados = [singleFit]
        tipoSeleccion = 'UN_BUS_OPTIMO'
      } else if (singleFit) {
        // Todos los buses disponibles son muy grandes para lo requerido (ej. 50+ para 35)
        busesRecomendados = []
        tipoSeleccion = 'FLOTA_SOBREDIMENSIONADA'
      } else if (asientosDisponibles >= requeridos) {
        // 2. Combinación óptima (greedy + ajuste de último bus para minimizar exceso)
        let sum = 0
        const picked = []
        const remaining = [...busesDesc]
        while (sum < requeridos && remaining.length > 0) {
          const faltante = requeridos - sum
          // Si alguno de los restantes cubre exacto/cerca el faltante, tomar el menor que lo cubra
          const fitLast = [...remaining]
            .reverse()
            .find((b) => Number(b.capacidad) >= faltante)
          const chosen = fitLast || remaining[0]
          picked.push(chosen)
          sum += Number(chosen.capacidad)
          const idx = remaining.findIndex((b) => b.bus_id === chosen.bus_id)
          remaining.splice(idx, 1)
        }
        busesRecomendados = picked
        tipoSeleccion = 'MULTI_BUS_OPTIMO'
      } else {
        busesRecomendados = busesDesc
        tipoSeleccion = 'FLOTA_INSUFICIENTE'
      }
    }

    const asientosOptimos =
      busesRecomendados.length > 0
        ? busesRecomendados.reduce((sum, b) => sum + Number(b.capacidad || 0), 0)
        : capacidadSimilarObjetivo
    const asientosDesperdiciados = Math.max(0, asientosOptimos - requeridos)
    const ocupacionOptimaPct =
      asientosOptimos > 0
        ? Math.min(100, Math.round((requeridos / asientosOptimos) * 100))
        : 0
    const costoOptimo = Number((asientosOptimos * costoPorAsiento).toFixed(2))

    // Alternativa sobredimensionada (si se eligiera el bus más grande en vez del óptimo)
    const busMasGrande = busesDesc[0] || null
    const asientosSobredimensionados =
      busMasGrande && Number(busMasGrande.capacidad) > asientosOptimos
        ? Number(busMasGrande.capacidad)
        : asientosOptimos + 15
    const costoSobredimensionado = Number(
      (asientosSobredimensionados * costoPorAsiento).toFixed(2)
    )
    const ahorroEstimado = Number(
      Math.max(0, costoSobredimensionado - costoOptimo).toFixed(2)
    )
    const porcentajeAhorro =
      costoSobredimensionado > 0
        ? Math.round((ahorroEstimado / costoSobredimensionado) * 100)
        : 0

    const deficitAsientos = Math.max(0, requeridos - asientosDisponibles)
    const busExternoSugeridoCapacidad =
      deficitAsientos > 0
        ? Math.max(15, Math.ceil(deficitAsientos / 5) * 5)
        : capacidadSimilarObjetivo
    const busesExtraNecesarios =
      deficitAsientos > 0 ? Math.ceil(deficitAsientos / 40) : 0

    // Empresa recomendada para contratar más buses
    const empresaRecomendada = proveedoresRes.rows[0] || null

    const escenarios = [
      {
        id: 'optimo',
        titulo: 'Decisión Óptima (Recomendada)',
        detalle:
          busesRecomendados.length > 0
            ? busesRecomendados
                .map((b) => `${b.codigo_interno} (${b.capacidad} asientos)`)
                .join(' + ')
            : `Contratar bus de ${busExternoSugeridoCapacidad} asientos`,
        asientos: asientosOptimos || busExternoSugeridoCapacidad,
        desperdicio: asientosDesperdiciados,
        ocupacionPct: ocupacionOptimaPct,
        costoEstimado: costoOptimo,
        impacto:
          ahorroEstimado > 0
            ? `Ahorro de S/. ${ahorroEstimado.toFixed(2)} (${porcentajeAhorro}%)`
            : 'Menor costo operativo',
        recomendado: true,
      },
      {
        id: 'sobredimensionado',
        titulo: 'Si se elige un bus más grande (Sobredimensionado)',
        detalle:
          busMasGrande && Number(busMasGrande.capacidad) > asientosOptimos
            ? `${busMasGrande.codigo_interno} (${busMasGrande.capacidad} asientos)`
            : `Bus estándar de ${asientosSobredimensionados} asientos`,
        asientos: asientosSobredimensionados,
        desperdicio: Math.max(0, asientosSobredimensionados - requeridos),
        ocupacionPct:
          asientosSobredimensionados > 0
            ? Math.min(
                100,
                Math.round((requeridos / asientosSobredimensionados) * 100)
              )
            : 0,
        costoEstimado: costoSobredimensionado,
        impacto: `+S/. ${ahorroEstimado.toFixed(2)} de sobrecosto por asientos vacíos`,
        recomendado: false,
      },
      {
        id: 'externo',
        titulo: 'Si se contrata flota externa adicional',
        detalle: empresaRecomendada
          ? `${empresaRecomendada.razon_social} (${
              deficitAsientos > 0
                ? `Bus de ${busExternoSugeridoCapacidad} asientos`
                : 'Respaldo operativo'
            })`
          : 'Proveedor externo',
        asientos: deficitAsientos > 0 ? busExternoSugeridoCapacidad : requeridos,
        desperdicio:
          deficitAsientos > 0
            ? Math.max(0, busExternoSugeridoCapacidad - deficitAsientos)
            : 0,
        ocupacionPct:
          deficitAsientos > 0 && busExternoSugeridoCapacidad > 0
            ? Math.round((deficitAsientos / busExternoSugeridoCapacidad) * 100)
            : 100,
        costoEstimado: Number(
          (
            (deficitAsientos > 0 ? busExternoSugeridoCapacidad : requeridos) *
            costoPorAsiento *
            1.15
          ).toFixed(2)
        ),
        impacto:
          deficitAsientos > 0
            ? `Cubre el déficit de ${deficitAsientos} asientos (+15% tarifa externa)`
            : 'Innecesario: la flota propia disponible cubre la demanda (+15% costo extra)',
        recomendado: deficitAsientos > 0,
      },
    ]

    // Ruta recomendada hacia campamentos de Olmos (prioriza rutas que conectan distritos lejanos con Olmos o mayor cobertura)
    const rutas = rutasRes.rows
    const rutaOlmos =
      rutas.find((r) =>
        `${r.nombre} ${r.descripcion_origen} ${r.descripcion_destino}`
          .toLowerCase()
          .includes('olmos')
      ) ||
      rutas[0] ||
      null

    const paraderosRutaRecomendada = rutaOlmos
      ? paraderosRes.rows.filter(
          (p) => Number(p.id_ruta) === Number(rutaOlmos.id_ruta)
        )
      : []

    const recommendedIds = new Set(busesRecomendados.map((b) => b.bus_id))
    const busesDisponiblesOrdenados = [...busesDisponibles].sort((a, b) => {
      const aRec = recommendedIds.has(a.bus_id) ? 0 : 1
      const bRec = recommendedIds.has(b.bus_id) ? 0 : 1
      if (aRec !== bRec) return aRec - bRec

      const aFit = Number(a.capacidad) >= requeridos ? 0 : 1
      const bFit = Number(b.capacidad) >= requeridos ? 0 : 1
      if (aFit !== bFit) return aFit - bFit

      return (
        Math.abs(Number(a.capacidad) - requeridos) -
        Math.abs(Number(b.capacidad) - requeridos)
      )
    })

    return res.json({
      ok: true,
      data: {
        convocatorias,
        selectedConvocatoria,
        resumen: {
          trabajadoresRequeridos: requeridos,
          asientosDisponibles,
          deficitAsientos,
          busesExtraNecesarios,
          trabajadoresParaCampamentoOlmos: trabajadoresLejanos.length,
        },
        mejoresTrabajadores,
        busesDisponibles: busesDisponiblesOrdenados,
        busesRecomendados,
        semaforoRiesgos: [
          {
            id: 'riesgo-flota-pico',
            zona: selectedConvocatoria?.zona && selectedConvocatoria.zona !== 'Sin zona' ? selectedConvocatoria.zona : 'Corredor Norte / Olmos - Motupe',
            riesgo: soloPico
              ? `Escasez de flota en semanas pico (${requeridos} req., ${asientosDisponibles} asientos disp.)`
              : `Déficit proyectado de flota si sube demanda (${busesRecomendados.length} buses asignables)`,
            probabilidad: soloPico || asientosDisponibles < requeridos ? 'Alta (85%)' : 'Media (50%)',
            impacto: 'Crítico',
            nivel: soloPico || asientosDisponibles < requeridos ? 'CRITICO' : 'ALTO',
            dueno: 'Transporte',
            mitigacion: busExternoSugeridoCapacidad > 0
              ? `Contratar bus externo (${busExternoSugeridoCapacidad} asientos) y reasignar ruta alterna.`
              : 'Mantener reserva de flota operativa y rotación de turnos.',
          },
          {
            id: 'riesgo-clima-bloqueo',
            zona: rutaOlmos ? `${rutaOlmos.nombre} (${rutaOlmos.descripcion_origen})` : 'Corredor Olmos - Piura',
            riesgo: 'Riesgo climático (lluvias/calor) y bloqueos o desvíos de acceso en vía',
            probabilidad: soloPico ? 'Alta (75%)' : 'Media (45%)',
            impacto: 'Alto',
            nivel: soloPico ? 'ALTO' : 'MEDIO',
            dueno: 'Operaciones',
            mitigacion: 'Activar ruta de contingencia, paraderos techados y aviso temprano vía GPS.',
          },
          {
            id: 'riesgo-ausentismo-hpw',
            zona: 'Zonas Rurales / Competencia Local',
            riesgo: `Ausentismo y brecha de mano de obra HPW (${mejoresTrabajadores.filter((w) => w.clasificacion_hpw === 'HPW').length} HPW listos)`,
            probabilidad: 'Media (60%)',
            impacto: 'Alto',
            nivel: 'ALTO',
            dueno: 'Gestión Humana',
            mitigacion: 'Activar bono de reingreso, campamento Olmos para zonas lejanas y contacto WhatsApp.',
          },
          {
            id: 'riesgo-volatilidad-flete',
            zona: 'Corredores > 50 km (Fletes)',
            riesgo: `Volatilidad de costos/fletes por encima del tope S/. 18.80 (est. S/. ${costoPorAsiento}/asiento)`,
            probabilidad: costoPorAsiento > 18.8 ? 'Alta (80%)' : 'Media (55%)',
            impacto: 'Alto',
            nivel: costoPorAsiento > 18.8 ? 'CRITICO' : 'MEDIO',
            dueno: 'Logística / Finanzas',
            mitigacion: 'Priorizar trabajadores de alta proximidad (≤ 35 km) y cerrar tarifa fija semanal.',
          },
        ],
        informeOptimizacion: {
          tipoSeleccion,
          capacidadSimilarObjetivo,
          costoPorAsiento,
          costoOptimo,
          costoSobredimensionado,
          ahorroEstimado,
          porcentajeAhorro,
          asientosOptimos,
          asientosDesperdiciados,
          ocupacionOptimaPct,
          busExternoSugeridoCapacidad,
          escenarios,
        },
        proveedores: proveedoresRes.rows,
        empresaRecomendada,
        rutaRecomendada: rutaOlmos
          ? {
              ...rutaOlmos,
              paraderos: paraderosRutaRecomendada,
              objetivo:
                'Recojo de trabajadores de zonas lejanas hacia campamentos de Olmos',
            }
          : null,
      },
    })
  } catch (error) {
    console.error('Error en getPrediccion:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al generar la predicción operativa.',
    })
  }
}

export async function savePrediccionRun(req, res) {
  const { id_convocatoria, resumen_salida = {} } = req.body ?? {}

  try {
    const { rows } = await pool.query(
      `
      INSERT INTO ejecuciones_algoritmo (
        tipo_ejecucion, id_convocatoria, nombre_algoritmo, version_algoritmo,
        resumen_salida, estado_ejecucion, fecha_fin_ejecucion, ejecutado_por
      )
      VALUES ('PREDICCION', $1, 'Predictor HPW & Flota Olmos', '2.0', $2::jsonb, 'COMPLETADO', NOW(), $3)
      RETURNING id_ejecucion_algoritmo
      `,
      [
        id_convocatoria ? Number(id_convocatoria) : null,
        JSON.stringify(resumen_salida),
        req.user?.id || null,
      ]
    )

    return res.status(201).json({
      ok: true,
      message: 'Predicción registrada en ejecuciones_algoritmo.',
      id_ejecucion_algoritmo: rows[0].id_ejecucion_algoritmo,
    })
  } catch (error) {
    console.error('Error en savePrediccionRun:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al guardar la ejecución de predicción.',
    })
  }
}

const WEATHER_POINTS = {
  olmos: {
    id: 'olmos',
    label: 'Olmos (Fundo / Destino)',
    sublabel: 'Carretera Panamericana Norte Km 885',
    lat: -5.984,
    lng: -79.745,
  },
  motupe: {
    id: 'motupe',
    label: 'Motupe (Tramo Intermedio)',
    sublabel: 'Corredor Norte Olmos - Motupe',
    lat: -6.151,
    lng: -79.714,
  },
  chiclayo: {
    id: 'chiclayo',
    label: 'Chiclayo (Origen Principal)',
    sublabel: 'Salida Panamericana Norte',
    lat: -6.7714,
    lng: -79.8409,
  },
  ferrenafe: {
    id: 'ferrenafe',
    label: 'Ferreñafe (Origen Sur)',
    sublabel: 'Corredor Ferreñafe - Lambayeque',
    lat: -6.638,
    lng: -79.788,
  },
  chulucanas: {
    id: 'chulucanas',
    label: 'Chulucanas (Corredor Piura)',
    sublabel: 'Carretera Chulucanas - Olmos',
    lat: -5.092,
    lng: -80.163,
  },
}

const weatherCache = new Map()
const WEATHER_TTL_MS = 30 * 60 * 1000

function buildOperationalRisk(rainPct, tempC, windKmh) {
  if (rainPct >= 60 || windKmh >= 35) {
    return {
      level: 'ALTO',
      label: 'Alerta por lluvias / vía húmeda',
      advice: `Probabilidad de lluvia ${rainPct}%. Reducir velocidad en carretera y asegurar paraderos techados.`,
    }
  }
  if (rainPct >= 35 || tempC >= 33) {
    return {
      level: 'MEDIO',
      label: tempC >= 33 ? 'Estrés térmico en campo' : 'Llovizna probable en tramo',
      advice:
        tempC >= 33
          ? `Temperatura ${tempC.toFixed(1)} °C. Reforzar puntos de hidratación en campo.`
          : `Probabilidad de lluvia ${rainPct}%. Monitorear desvíos preventivos.`,
    }
  }
  return {
    level: 'BAJO',
    label: 'Tránsito vial normal',
    advice: 'Condiciones favorables para el traslado y cosecha en el corredor.',
  }
}

function wmoToTypeAndDesc(code) {
  const c = Number(code ?? 2)
  if (c === 0) return { type: 'CLEAR', desc: 'Despejado' }
  if (c <= 2) return { type: 'PARTLY_CLOUDY', desc: 'Parcialmente nublado' }
  if (c === 3) return { type: 'CLOUDY', desc: 'Nublado' }
  if (c >= 45 && c <= 48) return { type: 'FOG', desc: 'Neblina' }
  if (c >= 95) return { type: 'THUNDERSTORM', desc: 'Tormenta' }
  if (c >= 51 && c <= 82) return { type: 'RAIN', desc: 'Lluvia' }
  return { type: 'PARTLY_CLOUDY', desc: 'Nublado' }
}

async function fetchOpenMeteoFallback(point) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${point.lat}&longitude=${point.lng}&current=temperature_2m,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FLima&forecast_days=7`
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Open-Meteo HTTP ${r.status}`)
  const om = await r.json()
  const cur = om.current || {}
  const tempC = Number(cur.temperature_2m ?? 26)
  const rainPct = Number(cur.precipitation_probability ?? 0)
  const humidity = Number(cur.relative_humidity_2m ?? 70)
  const windKmh = Math.round(Number(cur.wind_speed_10m ?? 8))
  const curMeta = wmoToTypeAndDesc(cur.weather_code)

  const hTimes = om.hourly?.time || []
  const nowHourIdx = Math.max(
    0,
    hTimes.findIndex((t) => new Date(t).getTime() >= Date.now() - 3600 * 1000)
  )
  const hourly = []
  for (let i = 0; i < 8; i++) {
    const idx = nowHourIdx + i * 3
    if (idx >= hTimes.length) break
    const hr = new Date(hTimes[idx]).getHours()
    const ampm = hr === 0 ? '12 a.m.' : hr < 12 ? `${hr} a.m.` : hr === 12 ? '12 p.m.' : `${hr - 12} p.m.`
    hourly.push({
      hour: hr,
      label: ampm,
      tempC: Math.round(om.hourly.temperature_2m?.[idx] ?? tempC),
      rainPct: Math.round(om.hourly.precipitation_probability?.[idx] ?? 0),
      windKmh: Math.round(om.hourly.wind_speed_10m?.[idx] ?? 0),
    })
  }

  const dayNames = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
  const daily = (om.daily?.time || []).slice(0, 7).map((dStr, i) => {
    const dt = new Date(`${dStr}T12:00:00`)
    const meta = wmoToTypeAndDesc(om.daily.weather_code?.[i])
    return {
      dayLabel: dayNames[dt.getDay()],
      dateLabel: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
      maxC: Math.round(om.daily.temperature_2m_max?.[i] ?? tempC),
      minC: Math.round(om.daily.temperature_2m_min?.[i] ?? tempC - 5),
      rainPct: Math.round(om.daily.precipitation_probability_max?.[i] ?? 0),
      desc: meta.desc,
      type: meta.type,
    }
  })

  return {
    point,
    points: Object.values(WEATHER_POINTS),
    current: {
      tempC: Math.round(tempC),
      tempF: Math.round((tempC * 9) / 5 + 32),
      condition: curMeta.desc,
      type: curMeta.type,
      rainPct,
      humidity,
      windKmh,
    },
    hourly,
    daily,
    operationalRisk: buildOperationalRisk(rainPct, tempC, windKmh),
    updatedAt: new Date().toISOString(),
  }
}

function metSymbolToTypeAndDesc(symbol) {
  const s = String(symbol || '').toLowerCase()
  if (s.includes('thunder')) return { type: 'THUNDERSTORM', desc: 'Tormenta' }
  if (s.includes('rain') || s.includes('sleet')) return { type: 'RAIN', desc: 'Lluvia' }
  if (s.includes('fog')) return { type: 'FOG', desc: 'Neblina' }
  if (s.includes('clearsky')) return { type: 'CLEAR', desc: 'Despejado' }
  if (s.includes('fair') || s.includes('partlycloudy')) return { type: 'PARTLY_CLOUDY', desc: 'Parcialmente nublado' }
  return { type: 'CLOUDY', desc: 'Nublado' }
}

function estimateRainPct(symbol, precipMm) {
  const s = String(symbol || '').toLowerCase()
  const mm = Number(precipMm || 0)
  if (mm >= 2 || s.includes('heavyrain')) return 85
  if (mm >= 0.5 || s.includes('rain')) return 65
  if (mm > 0 || s.includes('drizzle')) return 40
  if (s.includes('cloudy')) return 20
  return 10
}

async function fetchMetNoFallback(point) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${point.lat}&lon=${point.lng}`
  const r = await fetch(url, {
    headers: { 'User-Agent': 'AgriTracer/1.0 contact@agritracer.local' },
  })
  if (!r.ok) throw new Error(`MET.no HTTP ${r.status}`)
  const data = await r.json()
  const series = data.properties?.timeseries || []
  if (series.length === 0) throw new Error('MET.no sin datos')

  const first = series[0]
  const det = first.data?.instant?.details || {}
  const next1h = first.data?.next_1_hours || first.data?.next_6_hours || {}
  const curSymbol = next1h.summary?.symbol_code || 'partlycloudy_day'
  const curMeta = metSymbolToTypeAndDesc(curSymbol)
  const tempC = Number(det.air_temperature ?? 26)
  const humidity = Math.round(Number(det.relative_humidity ?? 70))
  const windKmh = Math.round(Number(det.wind_speed ?? 2) * 3.6)
  const rainPct = estimateRainPct(curSymbol, next1h.details?.precipitation_amount)

  const hourly = []
  for (let i = 0; i < 8; i++) {
    const item = series[i * 3]
    if (!item) break
    const d = item.data?.instant?.details || {}
    const n1 = item.data?.next_1_hours || item.data?.next_6_hours || {}
    const sym = n1.summary?.symbol_code || curSymbol
    const localDt = new Date(new Date(item.time).getTime() - 5 * 3600 * 1000)
    const hr = localDt.getUTCHours()
    const ampm = hr === 0 ? '12 a.m.' : hr < 12 ? `${hr} a.m.` : hr === 12 ? '12 p.m.' : `${hr - 12} p.m.`
    hourly.push({
      hour: hr,
      label: ampm,
      tempC: Math.round(Number(d.air_temperature ?? tempC)),
      rainPct: estimateRainPct(sym, n1.details?.precipitation_amount),
      windKmh: Math.round(Number(d.wind_speed ?? 2) * 3.6),
    })
  }

  const dayNames = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
  const byDay = new Map()
  series.forEach((item) => {
    const localDt = new Date(new Date(item.time).getTime() - 5 * 3600 * 1000)
    const key = localDt.toISOString().slice(0, 10)
    const t = Number(item.data?.instant?.details?.air_temperature ?? tempC)
    const n6 = item.data?.next_6_hours || item.data?.next_1_hours || {}
    const sym = n6.summary?.symbol_code || ''
    const rPct = estimateRainPct(sym, n6.details?.precipitation_amount)
    if (!byDay.has(key)) {
      byDay.set(key, {
        dt: localDt,
        maxC: t,
        minC: t,
        rainPct: rPct,
        sym: sym || curSymbol,
      })
    } else {
      const entry = byDay.get(key)
      entry.maxC = Math.max(entry.maxC, t)
      entry.minC = Math.min(entry.minC, t)
      entry.rainPct = Math.max(entry.rainPct, rPct)
      if (localDt.getUTCHours() === 12 && sym) entry.sym = sym
    }
  })

  const daily = Array.from(byDay.values())
    .slice(0, 7)
    .map((d) => {
      const meta = metSymbolToTypeAndDesc(d.sym)
      return {
        dayLabel: dayNames[d.dt.getUTCDay()],
        dateLabel: `${String(d.dt.getUTCDate()).padStart(2, '0')}/${String(d.dt.getUTCMonth() + 1).padStart(2, '0')}`,
        maxC: Math.round(d.maxC),
        minC: Math.round(d.minC),
        rainPct: d.rainPct,
        desc: meta.desc,
        type: meta.type,
      }
    })

  return {
    point,
    points: Object.values(WEATHER_POINTS),
    current: {
      tempC: Math.round(tempC),
      tempF: Math.round((tempC * 9) / 5 + 32),
      condition: curMeta.desc,
      type: curMeta.type,
      rainPct,
      humidity,
      windKmh,
    },
    hourly,
    daily,
    operationalRisk: buildOperationalRisk(rainPct, tempC, windKmh),
    updatedAt: new Date().toISOString(),
  }
}

async function fetchWeatherFallback(point) {
  try {
    return await fetchMetNoFallback(point)
  } catch (metErr) {
    console.warn('MET.no fallback failed, trying Open-Meteo:', metErr.message)
    return await fetchOpenMeteoFallback(point)
  }
}

export async function getCorridorWeather(req, res) {
  const puntoKey = String(req.query.punto || 'olmos').toLowerCase()
  const point = WEATHER_POINTS[puntoKey] || WEATHER_POINTS.olmos
  const cached = weatherCache.get(point.id)
  if (cached && Date.now() - cached.ts < WEATHER_TTL_MS) {
    return res.json({ ok: true, data: cached.payload })
  }

  const apiKey =
    process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY

  try {
    if (!apiKey) {
      const payload = await fetchWeatherFallback(point)
      weatherCache.set(point.id, { ts: Date.now(), payload })
      return res.json({ ok: true, data: payload })
    }

    const base = `key=${encodeURIComponent(apiKey)}&location.latitude=${point.lat}&location.longitude=${point.lng}&languageCode=es`
    const [curRes, hrsRes, daysRes] = await Promise.all([
      fetch(`https://weather.googleapis.com/v1/currentConditions:lookup?${base}`),
      fetch(`https://weather.googleapis.com/v1/forecast/hours:lookup?${base}&hours=24`),
      fetch(`https://weather.googleapis.com/v1/forecast/days:lookup?${base}&days=7`),
    ])

    if (!curRes.ok) {
      const errTxt = await curRes.text()
      console.warn(`Google Weather API ${curRes.status}:`, errTxt)
      const payload = await fetchWeatherFallback(point)
      weatherCache.set(point.id, { ts: Date.now(), payload })
      return res.json({ ok: true, data: payload })
    }

    const cur = await curRes.json()
    const hrsJson = hrsRes.ok ? await hrsRes.json() : { forecastHours: [] }
    const daysJson = daysRes.ok ? await daysRes.json() : { forecastDays: [] }

    const rainPct = cur.precipitation?.probability?.percent ?? 0
    const tempC = Number(cur.temperature?.degrees ?? 25)
    const windKmh = Number(cur.wind?.speed?.value ?? 0)
    const humidity = Number(cur.relativeHumidity ?? 0)

    const hourlyAll = (hrsJson.forecastHours || []).map((h) => {
      const hr = h.displayDateTime?.hours ?? 0
      const ampm = hr === 0 ? '12 a.m.' : hr < 12 ? `${hr} a.m.` : hr === 12 ? '12 p.m.' : `${hr - 12} p.m.`
      return {
        hour: hr,
        label: ampm,
        tempC: Math.round(h.temperature?.degrees ?? tempC),
        rainPct: h.precipitation?.probability?.percent ?? 0,
        windKmh: Math.round(h.wind?.speed?.value ?? 0),
        icon: h.weatherCondition?.iconBaseUri ? `${h.weatherCondition.iconBaseUri}.svg` : null,
        desc: h.weatherCondition?.description?.text || '',
      }
    })

    // Muestrear cada 3 horas (8 puntos) igual que Google Clima
    const hourly = hourlyAll.filter((_, idx) => idx % 3 === 0).slice(0, 8)

    const dayNames = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
    const daily = (daysJson.forecastDays || []).slice(0, 7).map((d) => {
      const { year, month, day } = d.displayDate || {}
      const dt = year && month && day ? new Date(year, month - 1, day) : new Date()
      const cond = d.daytimeForecast?.weatherCondition || {}
      return {
        dayLabel: dayNames[dt.getDay()],
        dateLabel: year ? `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}` : '',
        maxC: Math.round(d.maxTemperature?.degrees ?? tempC),
        minC: Math.round(d.minTemperature?.degrees ?? tempC - 5),
        rainPct: d.daytimeForecast?.precipitation?.probability?.percent ?? 0,
        desc: cond.description?.text || 'Despejado',
        type: cond.type || 'PARTLY_CLOUDY',
        icon: cond.iconBaseUri ? `${cond.iconBaseUri}.svg` : null,
      }
    })

    const operationalRisk = buildOperationalRisk(rainPct, tempC, windKmh)

    const payload = {
      point,
      points: Object.values(WEATHER_POINTS),
      current: {
        tempC: Math.round(tempC),
        tempF: Math.round((tempC * 9) / 5 + 32),
        condition: cur.weatherCondition?.description?.text || 'Parcialmente nublado',
        type: cur.weatherCondition?.type || 'PARTLY_CLOUDY',
        icon: cur.weatherCondition?.iconBaseUri
          ? `${cur.weatherCondition.iconBaseUri}.svg`
          : null,
        rainPct,
        humidity,
        windKmh,
      },
      hourly,
      daily,
      operationalRisk,
      updatedAt: new Date().toISOString(),
    }

    weatherCache.set(point.id, { ts: Date.now(), payload })
    return res.json({ ok: true, data: payload })
  } catch (error) {
    console.error('Error en Google Weather, usando respaldo:', error)
    try {
      const payload = await fetchWeatherFallback(point)
      weatherCache.set(point.id, { ts: Date.now(), payload })
      return res.json({ ok: true, data: payload })
    } catch (fallbackErr) {
      console.error('Error en fetchWeatherFallback:', fallbackErr)
      return res.status(500).json({
        ok: false,
        message: 'Error al consultar el clima del corredor.',
      })
    }
  }
}
