import pool from '../db.js'

const LIDERES_ZONA = {
  'Zona Norte': 'LZ Norte (Olmos - Motupe)',
  'Zona Centro': 'LZ Centro (Chiclayo - Lambayeque)',
  'Zona Sur': 'LZ Sur (Ferreñafe - Pítipo)',
  'Zona Piura': 'LZ Piura (Chulucanas - La Unión)',
}

export async function getRentabilidadReingreso({
  campana = null,
  idPeriodo = null,
  soloPico = false,
} = {}) {
  const [kpiRes, zonasRes, topTrabRes] = await Promise.all([
    pool.query(`
      SELECT codigo, valor::float AS valor
      FROM parametros_kpi
      WHERE codigo IN ('KPI_COSTO_MAX_PERSONA', 'KPI_REINGRESO_HPW_MIN')
    `),
    pool.query(
      `
      WITH dist_costos AS (
        SELECT
          d.id_distrito,
          d.nombre AS distrito,
          COALESCE(z.nombre, 'Zona Norte') AS zona,
          COALESCE(
            MAX(m.distancia_km),
            CASE
              WHEN z.nombre ILIKE '%Piura%' THEN 78
              WHEN z.nombre ILIKE '%Norte%' THEN 24
              WHEN z.nombre ILIKE '%Sur%' THEN 18
              ELSE 20
            END
          )::float AS distancia_km,
          COALESCE(
            MAX(m.duracion_minutos),
            CASE
              WHEN z.nombre ILIKE '%Piura%' THEN 85
              WHEN z.nombre ILIKE '%Norte%' THEN 32
              WHEN z.nombre ILIKE '%Sur%' THEN 24
              ELSE 28
            END
          )::float AS duracion_min,
          COALESCE(
            MAX(m.costo_estimado_persona),
            CASE
              WHEN z.nombre ILIKE '%Piura%' THEN 18.40
              WHEN z.nombre ILIKE '%Norte%' THEN 11.80
              WHEN z.nombre ILIKE '%Sur%' THEN 9.50
              ELSE 11.20
            END
          )::float AS costo_persona
        FROM distritos d
        LEFT JOIN zonas_distritos zd ON zd.id_distrito = d.id_distrito
        LEFT JOIN zonas z ON z.id_zona = zd.id_zona
        LEFT JOIN matriz_costos_transporte m ON m.id_distrito_origen = d.id_distrito
        GROUP BY d.id_distrito, d.nombre, z.nombre
      )
      SELECT
        dc.zona,
        CASE WHEN AVG(dc.distancia_km) <= 35 THEN 'CERCANO' ELSE 'LEJANO' END AS tipo_origen,
        COUNT(DISTINCT rt.id_trabajador)::int AS trabajadores,
        ROUND(AVG(rt.puntaje_hpw), 1)::float AS puntaje_hpw_prom,
        ROUND(100.0 * COUNT(*) FILTER (WHERE rt.clasificacion_hpw = 'HPW') / NULLIF(COUNT(*), 0), 1)::float AS tasa_reingreso_pct,
        ROUND(AVG(rt.porcentaje_asistencia), 1)::float AS asistencia_prom_pct,
        ROUND(AVG(dc.distancia_km)::numeric, 1)::float AS distancia_km_prom,
        ROUND(AVG(dc.duracion_min)::numeric, 0)::int AS tiempo_min_prom,
        ROUND(AVG(dc.costo_persona)::numeric, 2)::float AS costo_transporte_prom
      FROM rendimiento_trabajadores rt
      JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
      JOIN trabajadores t ON t.id_trabajador = rt.id_trabajador
      JOIN dist_costos dc ON dc.id_distrito = t.id_distrito
      WHERE ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
        AND ($2::BIGINT IS NULL OR rt.id_periodo = $2)
        AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
      GROUP BY dc.zona
      ORDER BY tasa_reingreso_pct DESC, costo_transporte_prom ASC
      `,
      [campana, idPeriodo, soloPico]
    ),
    pool.query(
      `
      WITH dist_costos AS (
        SELECT
          d.id_distrito,
          d.nombre AS distrito,
          COALESCE(z.nombre, 'Zona Norte') AS zona,
          COALESCE(
            MAX(m.distancia_km),
            CASE
              WHEN z.nombre ILIKE '%Piura%' THEN 78
              WHEN z.nombre ILIKE '%Norte%' THEN 24
              WHEN z.nombre ILIKE '%Sur%' THEN 18
              ELSE 20
            END
          )::float AS distancia_km,
          COALESCE(
            MAX(m.costo_estimado_persona),
            CASE
              WHEN z.nombre ILIKE '%Piura%' THEN 18.40
              WHEN z.nombre ILIKE '%Norte%' THEN 11.80
              WHEN z.nombre ILIKE '%Sur%' THEN 9.50
              ELSE 11.20
            END
          )::float AS costo_persona
        FROM distritos d
        LEFT JOIN zonas_distritos zd ON zd.id_distrito = d.id_distrito
        LEFT JOIN zonas z ON z.id_zona = zd.id_zona
        LEFT JOIN matriz_costos_transporte m ON m.id_distrito_origen = d.id_distrito
        GROUP BY d.id_distrito, d.nombre, z.nombre
      )
      SELECT DISTINCT ON (t.id_trabajador)
        t.id_trabajador,
        t.nombres,
        t.apellidos,
        t.numero_documento,
        dc.distrito,
        dc.zona,
        CASE WHEN dc.distancia_km <= 35 THEN 'CERCANO' ELSE 'LEJANO' END AS tipo_origen,
        dc.distancia_km,
        dc.costo_persona,
        COALESCE(rt.puntaje_hpw, 0)::float AS puntaje_hpw,
        COALESCE(rt.porcentaje_asistencia, 0)::float AS porcentaje_asistencia,
        COALESCE(rt.clasificacion_hpw, 'NO_CLASIFICADO') AS clasificacion_hpw
      FROM trabajadores t
      JOIN dist_costos dc ON dc.id_distrito = t.id_distrito
      JOIN rendimiento_trabajadores rt ON rt.id_trabajador = t.id_trabajador
      JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
      WHERE t.estado_trabajador = 'ACTIVO'
        AND ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
        AND ($2::BIGINT IS NULL OR rt.id_periodo = $2)
        AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
      ORDER BY t.id_trabajador, rt.fecha_evaluacion DESC
      `,
      [campana, idPeriodo, soloPico]
    ),
  ])

  const kpiMap = Object.fromEntries(kpiRes.rows.map((r) => [r.codigo, Number(r.valor)]))
  const topeCosto = kpiMap.KPI_COSTO_MAX_PERSONA || 18.8
  const metaReingreso = kpiMap.KPI_REINGRESO_HPW_MIN || 65

  const factorPico = soloPico ? 1.07 : 1

  const porZona = zonasRes.rows.map((z) => {
    const costoEst = Number((Number(z.costo_transporte_prom || 12) * factorPico).toFixed(2))
    const puntaje = Number(z.puntaje_hpw_prom || 0)
    const asistencia = Number(z.asistencia_prom_pct || 0)
    const reingreso = Number(z.tasa_reingreso_pct || 0)
    const rotacion = Number(Math.max(0, 100 - asistencia).toFixed(1))
    const eficienciaNeta = Number(((puntaje * (asistencia / 100)) / Math.max(costoEst, 1)).toFixed(2))

    let prioridad = 'CONDICIONAL'
    let prioridadLabel = 'Evaluar en Pico'
    let decision = 'Asumir flete solo si HPW ≥ 85 y falta cobertura local.'

    if (z.tipo_origen === 'CERCANO' && costoEst <= 14.5 && reingreso >= 55) {
      prioridad = 'ALTA'
      prioridadLabel = 'Priorizar Reingreso'
      decision = 'Convocar primero: alto rendimiento y bajo flete de traslado.'
    } else if (costoEst > topeCosto) {
      prioridad = 'RESTRINGIDA'
      prioridadLabel = 'Restringir Ruta Larga'
      decision = `Supera tope S/. ${topeCosto.toFixed(2)}; sustituir por origen cercano.`
    }

    return {
      zona: z.zona,
      liderZona: LIDERES_ZONA[z.zona] || `LZ ${z.zona}`,
      tipoOrigen: z.tipo_origen,
      trabajadores: z.trabajadores,
      puntajeHpw: puntaje,
      tasaReingresoPct: reingreso,
      permanenciaPct: asistencia,
      rotacionPct: rotacion,
      distanciaKm: Number(z.distancia_km_prom || 0),
      tiempoMin: Number(z.tiempo_min_prom || 0),
      costoTransporte: costoEst,
      topeCosto,
      cumpleTope: costoEst <= topeCosto,
      eficienciaNeta,
      prioridad,
      prioridadLabel,
      decision,
    }
  })

  const buildGrupoOrigen = (tipo, label) => {
    const subset = porZona.filter((z) => z.tipoOrigen === tipo)
    if (subset.length === 0) {
      return {
        tipo,
        label,
        trabajadores: 0,
        puntajeHpw: 0,
        tasaReingresoPct: 0,
        permanenciaPct: 0,
        rotacionPct: 0,
        costoTransporte: 0,
        eficienciaNeta: 0,
      }
    }
    const totalTrab = subset.reduce((a, b) => a + b.trabajadores, 0) || 1
    const wAvg = (fn) =>
      Number((subset.reduce((a, b) => a + fn(b) * b.trabajadores, 0) / totalTrab).toFixed(2))
    return {
      tipo,
      label,
      trabajadores: totalTrab,
      puntajeHpw: wAvg((x) => x.puntajeHpw),
      tasaReingresoPct: wAvg((x) => x.tasaReingresoPct),
      permanenciaPct: wAvg((x) => x.permanenciaPct),
      rotacionPct: wAvg((x) => x.rotacionPct),
      costoTransporte: wAvg((x) => x.costoTransporte),
      eficienciaNeta: wAvg((x) => x.eficienciaNeta),
    }
  }

  const cercano = buildGrupoOrigen('CERCANO', 'Origen Cercano (Local / Olmos ≤ 35 km)')
  const lejano = buildGrupoOrigen('LEJANO', 'Origen Lejano (Foráneo > 35 km)')

  const ahorroPorPersona = Number(
    Math.max(0, lejano.costoTransporte - cercano.costoTransporte).toFixed(2)
  )
  const trabajadoresEscala = soloPico ? 12480 : cercano.trabajadores || 100
  const ahorroEstimadoTotal = Number((ahorroPorPersona * trabajadoresEscala).toFixed(2))

  const zonaMayorBrecha =
    [...porZona].sort((a, b) => a.tasaReingresoPct - b.tasaReingresoPct)[0] || null
  const brechaZona = zonaMayorBrecha
    ? Number((zonaMayorBrecha.tasaReingresoPct - metaReingreso).toFixed(1))
    : 0

  const rankingConvocatoria = topTrabRes.rows
    .map((w) => {
      const costoEst = Number((Number(w.costo_persona || 12) * factorPico).toFixed(2))
      const eficiencia = Number(
        ((w.puntaje_hpw * (w.porcentaje_asistencia / 100)) / Math.max(costoEst, 1)).toFixed(2)
      )
      const prioridad =
        w.tipo_origen === 'CERCANO' && w.clasificacion_hpw === 'HPW'
          ? '1° Prioridad Local'
          : w.clasificacion_hpw === 'HPW' && costoEst <= topeCosto && w.puntaje_hpw >= 85
            ? '2° HPW Rentable'
            : costoEst > topeCosto
              ? '3° Flete Alto'
              : 'Evaluar Cobertura'
      return {
        ...w,
        costo_est: costoEst,
        eficiencia_neta: eficiencia,
        prioridad_convocatoria: prioridad,
      }
    })
    .sort((a, b) => b.eficiencia_neta - a.eficiencia_neta)
    .slice(0, 20)

  return {
    topeCosto,
    metaReingreso,
    comparativaOrigen: {
      cercano,
      lejano,
      ahorroPorPersona,
      ahorroEstimadoTotal,
    },
    porZona,
    rankingConvocatoria,
    resumenEjecutivo: {
      ahorroPorPersona,
      ahorroEstimadoTotal,
      zonaMayorBrecha: zonaMayorBrecha?.zona || 'Zona Norte',
      tasaZonaMayorBrecha: zonaMayorBrecha?.tasaReingresoPct ?? 0,
      brechaZona,
      reglaDecision:
        'Priorizar reingreso en zonas cercanas con HPW alto y flete bajo; asumir flete mayor solo si el HPW lejano compensa con productividad ≥ 85 y ≤ S/. 18.80; restringir rutas largas salvo déficit de cobertura en semanas pico.',
    },
  }
}
