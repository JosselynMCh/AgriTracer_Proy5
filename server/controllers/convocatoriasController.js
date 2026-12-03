import pool from '../db.js'
import { resolveGlobalFilters } from '../utils/filterParams.js'
import { getRentabilidadReingreso } from '../utils/rentabilidadAnalytics.js'

export async function listConvocatorias(req, res) {
  try {
    const { campana, idPeriodo, fechaInicio, fechaFin, soloPico } =
      await resolveGlobalFilters(req.query)
    const params = [campana, fechaInicio, fechaFin, soloPico]
    const rendParams = [campana, idPeriodo, soloPico]

    const [
      itemsRes,
      historicasRes,
      zonasDistribRes,
      zonasRes,
      distritosRes,
      periodosRes,
      kpiCostoRes,
      rentabilidadOrigen,
    ] = await Promise.all([
      pool.query(
        `
        SELECT
          c.id_convocatoria,
          c.titulo,
          c.campana,
          TO_CHAR(c.fecha_trabajo, 'DD/MM/YYYY') AS fecha,
          c.fecha_trabajo,
          c.turno,
          c.trabajadores_requeridos,
          c.estado,
          c.id_zona,
          COALESCE(z.nombre, 'Sin zona') AS zona,
          c.id_distrito,
          COALESCE(d.nombre, 'Sin distrito') AS distrito,
          FALSE AS es_historica,
          NULL::float AS satisfaccion_prom
        FROM convocatorias c
        LEFT JOIN zonas z ON z.id_zona = c.id_zona
        LEFT JOIN distritos d ON d.id_distrito = c.id_distrito
        WHERE ($1::TEXT IS NULL OR c.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(c.campana, '') || '%')
          AND ($2::DATE IS NULL OR $3::DATE IS NULL OR c.fecha_trabajo BETWEEN $2::DATE AND $3::DATE)
          AND ($4::BOOLEAN = FALSE OR EXTRACT(MONTH FROM c.fecha_trabajo) IN (11, 12))
        ORDER BY c.fecha_trabajo DESC, c.id_convocatoria DESC
        `,
        params
      ),
      pool.query(
        `
        SELECT
          'hist-' || pr.id_periodo || '-' || COALESCE(z.id_zona, 0) AS id_convocatoria,
          pr.id_periodo,
          pr.nombre || ' — ' || COALESCE(z.nombre, 'General') AS titulo,
          pr.campana,
          TO_CHAR(pr.fecha_inicio, 'DD/MM/YYYY') AS fecha,
          pr.fecha_inicio AS fecha_trabajo,
          'COMPLETO' AS turno,
          COUNT(DISTINCT rt.id_trabajador)::int AS trabajadores_requeridos,
          COUNT(DISTINCT rt.id_trabajador) FILTER (WHERE rt.clasificacion_hpw = 'HPW')::int AS hpw_confirmados,
          'CERRADA' AS estado,
          z.id_zona,
          COALESCE(z.nombre, 'Sin zona') AS zona,
          MIN(d.id_distrito)::bigint AS id_distrito,
          CASE
            WHEN COUNT(DISTINCT d.nombre) > 1
              THEN MIN(d.nombre) || ' (+' || (COUNT(DISTINCT d.nombre) - 1) || ')'
            ELSE COALESCE(MIN(d.nombre), 'Sin distrito')
          END AS distrito,
          STRING_AGG(DISTINCT d.nombre, ', ' ORDER BY d.nombre) AS distritos_detalle,
          TRUE AS es_historica,
          ROUND(AVG(rs.calificacion), 2)::float AS satisfaccion_prom
        FROM rendimiento_trabajadores rt
        JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
        JOIN trabajadores t ON t.id_trabajador = rt.id_trabajador
        LEFT JOIN distritos d ON d.id_distrito = t.id_distrito
        LEFT JOIN zonas_distritos zd ON zd.id_distrito = d.id_distrito
        LEFT JOIN zonas z ON z.id_zona = zd.id_zona
        LEFT JOIN encuestas_satisfaccion es
          ON es.id_trabajador = t.id_trabajador AND es.id_periodo = pr.id_periodo
        LEFT JOIN respuestas_satisfaccion rs ON rs.id_encuesta = es.id_encuesta
        WHERE ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
          AND ($2::BIGINT IS NULL OR rt.id_periodo = $2)
          AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
        GROUP BY pr.id_periodo, pr.nombre, pr.campana, pr.fecha_inicio, z.id_zona, z.nombre
        ORDER BY pr.fecha_inicio DESC, trabajadores_requeridos DESC
        `,
        rendParams
      ),
      pool.query(
        `
        SELECT
          COALESCE(z.nombre, 'Sin zona') AS zona,
          COUNT(*)::int AS total
        FROM convocatorias c
        LEFT JOIN zonas z ON z.id_zona = c.id_zona
        WHERE ($1::TEXT IS NULL OR c.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(c.campana, '') || '%')
          AND ($2::DATE IS NULL OR $3::DATE IS NULL OR c.fecha_trabajo BETWEEN $2::DATE AND $3::DATE)
          AND ($4::BOOLEAN = FALSE OR EXTRACT(MONTH FROM c.fecha_trabajo) IN (11, 12))
        GROUP BY z.nombre
        ORDER BY total DESC
        `,
        params
      ),
      pool.query(`
        SELECT
          z.id_zona,
          z.nombre,
          COUNT(DISTINCT t.id_trabajador) FILTER (WHERE t.estado_trabajador = 'ACTIVO')::int AS trabajadores_activos,
          ROUND(AVG(rs.calificacion), 2)::float AS satisfaccion_prom
        FROM zonas z
        LEFT JOIN zonas_distritos zd ON zd.id_zona = z.id_zona
        LEFT JOIN trabajadores t ON t.id_distrito = zd.id_distrito
        LEFT JOIN encuestas_satisfaccion es ON es.id_trabajador = t.id_trabajador
        LEFT JOIN respuestas_satisfaccion rs ON rs.id_encuesta = es.id_encuesta
        WHERE z.esta_activo = TRUE
        GROUP BY z.id_zona, z.nombre
        ORDER BY z.nombre
      `),
      pool.query(`
        SELECT
          d.id_distrito,
          d.nombre,
          MIN(zd.id_zona)::bigint AS id_zona,
          MAX(m.distancia_km)::float AS distancia_km,
          MAX(m.costo_estimado_persona)::float AS costo_estimado_persona
        FROM distritos d
        LEFT JOIN zonas_distritos zd ON zd.id_distrito = d.id_distrito
        LEFT JOIN matriz_costos_transporte m ON m.id_distrito_origen = d.id_distrito
        WHERE d.esta_activo = TRUE
        GROUP BY d.id_distrito, d.nombre
        ORDER BY d.nombre
      `),
      pool.query(`
        SELECT
          id_periodo,
          nombre,
          campana,
          TO_CHAR(fecha_inicio, 'DD/MM/YYYY') AS fecha_inicio_fmt,
          TO_CHAR(fecha_fin, 'DD/MM/YYYY') AS fecha_fin_fmt
        FROM periodos_rendimiento
        ORDER BY fecha_inicio DESC
      `),
      pool.query(`
        SELECT valor::float AS tope_costo
        FROM parametros_kpi
        WHERE codigo = 'KPI_COSTO_MAX_PERSONA'
        LIMIT 1
      `),
      getRentabilidadReingreso({ campana, idPeriodo, soloPico }),
    ])

    const directItems = itemsRes.rows
    const useHistoricas = directItems.length === 0 && historicasRes.rows.length > 0
    const items = useHistoricas ? historicasRes.rows : directItems

    const total = items.length
    const confirmadas = items.filter((i) =>
      ['PROGRAMADA', 'ENVIADA', 'CERRADA'].includes(i.estado)
    ).length
    const enProceso = items.filter((i) =>
      ['EN_PROCESO', 'BORRADOR'].includes(i.estado)
    ).length
    const canceladas = items.filter((i) => i.estado === 'CANCELADA').length

    let distribucionZonas = []
    if (useHistoricas) {
      const zoneTotals = {}
      items.forEach((it) => {
        zoneTotals[it.zona] = (zoneTotals[it.zona] || 0) + Number(it.trabajadores_requeridos || 0)
      })
      const sumAll = Object.values(zoneTotals).reduce((a, b) => a + b, 0)
      distribucionZonas = Object.entries(zoneTotals)
        .sort((a, b) => b[1] - a[1])
        .map(([name, val]) => ({
          name,
          total: val,
          percent: sumAll > 0 ? Math.round((val / sumAll) * 100) : 0,
        }))
    } else {
      const totalZonas = zonasDistribRes.rows.reduce((sum, z) => sum + z.total, 0)
      distribucionZonas = zonasDistribRes.rows.map((z) => ({
        name: z.zona,
        total: z.total,
        percent: totalZonas > 0 ? Math.round((z.total / totalZonas) * 100) : 0,
      }))
    }

    return res.json({
      ok: true,
      data: {
        summary: {
          total,
          confirmadas,
          enProceso,
          canceladas,
        },
        items,
        mostrandoHistoricas: useHistoricas,
        distribucionZonas,
        rentabilidadOrigen,
        catalogos: {
          zonas: zonasRes.rows,
          distritos: distritosRes.rows,
          periodos: periodosRes.rows,
          topeCosto: kpiCostoRes.rows[0]?.tope_costo || 18.8,
        },
      },
    })
  } catch (error) {
    console.error('Error en listConvocatorias:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al cargar convocatorias.',
    })
  }
}

export async function createConvocatoria(req, res) {
  const {
    titulo,
    campana = 'Campaña Actual',
    fecha_trabajo,
    turno = 'MANANA',
    id_zona,
    id_distrito,
    trabajadores_requeridos,
    estado = 'PROGRAMADA',
  } = req.body ?? {}

  if (!titulo || !fecha_trabajo || !trabajadores_requeridos) {
    return res.status(400).json({
      ok: false,
      message: 'Título, fecha y trabajadores requeridos son obligatorios.',
    })
  }

  try {
    const { rows } = await pool.query(
      `
      INSERT INTO convocatorias (
        titulo, campana, fecha_trabajo, turno, id_zona, id_distrito,
        trabajadores_requeridos, estado, creado_por
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id_convocatoria
      `,
      [
        titulo.trim(),
        campana,
        fecha_trabajo,
        turno,
        id_zona || null,
        id_distrito || null,
        Number(trabajadores_requeridos),
        estado,
        req.user?.id || null,
      ]
    )

    return res.status(201).json({
      ok: true,
      message: 'Convocatoria registrada correctamente.',
      id_convocatoria: rows[0].id_convocatoria,
    })
  } catch (error) {
    console.error('Error en createConvocatoria:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al registrar la convocatoria.',
    })
  }
}

const VALID_ESTADOS = [
  'BORRADOR',
  'PROGRAMADA',
  'ENVIADA',
  'EN_PROCESO',
  'CERRADA',
  'CANCELADA',
]

export async function updateConvocatoriaEstado(req, res) {
  const { id } = req.params
  const { estado } = req.body ?? {}

  if (!VALID_ESTADOS.includes(estado)) {
    return res.status(400).json({
      ok: false,
      message: 'Estado de convocatoria no válido.',
    })
  }

  try {
    const { rowCount, rows } = await pool.query(
      `
      UPDATE convocatorias
      SET estado = $1, fecha_modificacion = NOW()
      WHERE id_convocatoria = $2
      RETURNING id_convocatoria, estado
      `,
      [estado, Number(id)]
    )

    if (rowCount === 0) {
      return res.status(404).json({
        ok: false,
        message: 'Convocatoria no encontrada.',
      })
    }

    return res.json({
      ok: true,
      message: 'Estado actualizado correctamente.',
      data: rows[0],
    })
  } catch (error) {
    console.error('Error en updateConvocatoriaEstado:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al actualizar el estado de la convocatoria.',
    })
  }
}
