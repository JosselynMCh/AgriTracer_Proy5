import pool from '../db.js'
import { resolveGlobalFilters } from '../utils/filterParams.js'
import { getRentabilidadReingreso } from '../utils/rentabilidadAnalytics.js'

export async function listTrabajadores(req, res) {
  try {
    const { campana, idPeriodo, soloPico } = await resolveGlobalFilters(req.query)

    const [
      workersRes,
      distritosRes,
      kpiMetaRes,
      satisfaccionClimaRes,
      quejasMotivosRes,
      reingresoHpwRes,
      rentabilidadOrigen,
    ] = await Promise.all([
      pool.query(
        `
        SELECT DISTINCT ON (t.id_trabajador)
          t.id_trabajador,
          t.tipo_documento,
          t.numero_documento,
          t.nombres,
          t.apellidos,
          t.telefono,
          t.estado_trabajador,
          t.paradero_preferido,
          COALESCE(d.nombre, 'Sin distrito') AS distrito,
          COALESCE(z.nombre, 'Sin zona') AS zona,
          COALESCE(rt.clasificacion_hpw, 'NO_CLASIFICADO') AS clasificacion_hpw,
          rt.puntaje_hpw
        FROM trabajadores t
        LEFT JOIN distritos d ON d.id_distrito = t.id_distrito
        LEFT JOIN zonas_distritos zd ON zd.id_distrito = d.id_distrito
        LEFT JOIN zonas z ON z.id_zona = zd.id_zona
        LEFT JOIN rendimiento_trabajadores rt ON rt.id_trabajador = t.id_trabajador
        LEFT JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
        WHERE (
          ($1::TEXT IS NULL AND $2::BIGINT IS NULL AND $3::BOOLEAN = FALSE)
          OR (
            ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
            AND ($2::BIGINT IS NULL OR rt.id_periodo = $2)
            AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
          )
        )
        ORDER BY t.id_trabajador ASC, rt.fecha_evaluacion DESC NULLS LAST
        `,
        [campana, idPeriodo, soloPico]
      ),
      pool.query(
        'SELECT id_distrito, nombre FROM distritos WHERE esta_activo = TRUE ORDER BY nombre'
      ),
      pool.query(
        `SELECT valor::float AS meta_reingreso FROM parametros_kpi WHERE codigo = 'KPI_REINGRESO_HPW_MIN' LIMIT 1`
      ),
      pool.query(
        `
        SELECT
          COUNT(DISTINCT es.id_encuesta)::int AS total_encuestas,
          COALESCE(ROUND(AVG(rs.calificacion), 2), 0)::float AS indice_clima,
          COUNT(*) FILTER (WHERE rs.calificacion <= 2)::int AS total_quejas
        FROM encuestas_satisfaccion es
        JOIN periodos_rendimiento pr ON pr.id_periodo = es.id_periodo
        JOIN respuestas_satisfaccion rs ON rs.id_encuesta = es.id_encuesta
        WHERE es.estado = 'COMPLETADA'
          AND ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
          AND ($2::BIGINT IS NULL OR es.id_periodo = $2)
          AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
        `,
        [campana, idPeriodo, soloPico]
      ),
      pool.query(
        `
        SELECT
          d.codigo,
          d.nombre AS dimension,
          ROUND(AVG(rs.calificacion), 2)::float AS promedio,
          COUNT(*) FILTER (WHERE rs.calificacion <= 2)::int AS quejas,
          MAX(ss.area_responsable) AS area_responsable,
          MAX(ss.accion_mejora) AS accion_sugerida
        FROM respuestas_satisfaccion rs
        JOIN dimensiones_satisfaccion d ON d.id_dimension = rs.id_dimension
        JOIN encuestas_satisfaccion es ON es.id_encuesta = rs.id_encuesta
        JOIN periodos_rendimiento pr ON pr.id_periodo = es.id_periodo
        LEFT JOIN seguimiento_satisfaccion ss ON ss.id_respuesta = rs.id_respuesta
        WHERE es.estado = 'COMPLETADA'
          AND ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
          AND ($2::BIGINT IS NULL OR es.id_periodo = $2)
          AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
        GROUP BY d.id_dimension, d.codigo, d.nombre
        ORDER BY quejas DESC, promedio ASC
        LIMIT 5
        `,
        [campana, idPeriodo, soloPico]
      ),
      pool.query(
        `
        SELECT
          COALESCE(
            ROUND(100.0 * COUNT(*) FILTER (WHERE rt.clasificacion_hpw = 'HPW') / NULLIF(COUNT(*), 0), 1),
            0
          )::float AS tasa_reingreso_hpw,
          COUNT(DISTINCT rt.id_trabajador) FILTER (WHERE rt.clasificacion_hpw = 'HPW')::int AS hpw_activos
        FROM rendimiento_trabajadores rt
        JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
        WHERE ($1::TEXT IS NULL OR pr.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(pr.campana, '') || '%')
          AND ($2::BIGINT IS NULL OR rt.id_periodo = $2)
          AND ($3::BOOLEAN = FALSE OR EXTRACT(MONTH FROM pr.fecha_inicio) IN (11, 12) OR EXTRACT(MONTH FROM pr.fecha_fin) IN (11, 12))
        `,
        [campana, idPeriodo, soloPico]
      ),
      getRentabilidadReingreso({ campana, idPeriodo, soloPico }),
    ])

    const metaReingresoPicos = kpiMetaRes.rows[0]?.meta_reingreso || 65
    const climaRow = satisfaccionClimaRes.rows[0] || {}
    const indiceClima = Number(climaRow.indice_clima || 0)
    const indiceClimaPct = Number(((indiceClima / 5) * 100).toFixed(1))
    const tasaReingresoHpw = Number(reingresoHpwRes.rows[0]?.tasa_reingreso_hpw || 0)
    const cumpleMetaHpw = tasaReingresoHpw >= metaReingresoPicos
    const brechaHpw = Number((tasaReingresoHpw - metaReingresoPicos).toFixed(1))

    const motivosQuejas = quejasMotivosRes.rows.map((q) => ({
      codigo: q.codigo,
      motivo: q.dimension,
      promedio: q.promedio,
      quejas: q.quejas,
      area: q.area_responsable || 'Gestión Humana',
      accion: q.accion_sugerida || 'Implementar plan de mejora y seguimiento en campo.',
    }))

    const accionesRetencion = [
      ...(brechaHpw < 0
        ? [
            {
              id: 'ret-bono',
              titulo: 'Activar bono de reingreso y prioridad WhatsApp en semanas pico',
              detalle: `La tasa actual (${tasaReingresoHpw}%) está ${Math.abs(brechaHpw)} pts por debajo de la meta ≥ ${metaReingresoPicos}%.`,
              area: 'Gestión Humana',
              prioridad: 'ALTA',
            },
          ]
        : []),
      ...motivosQuejas.slice(0, 3).map((m) => ({
        id: `ret-${m.codigo}`,
        titulo: m.accion,
        detalle: `${m.motivo}: ${m.quejas} inconformidades reportadas (clima ${m.promedio}/5).`,
        area: m.area,
        prioridad: m.quejas > 0 ? 'ALTA' : 'MEDIA',
      })),
    ]

    return res.json({
      ok: true,
      data: {
        items: workersRes.rows,
        distritos: distritosRes.rows,
        retencionPanel: {
          indiceClima,
          indiceClimaPct,
          totalEncuestas: climaRow.total_encuestas || 0,
          totalQuejas: climaRow.total_quejas || 0,
          tasaReingresoHpw,
          metaReingresoPicos,
          cumpleMetaHpw,
          brechaHpw,
          hpwActivos: reingresoHpwRes.rows[0]?.hpw_activos || 0,
          motivosQuejas,
          accionesRetencion,
        },
        rentabilidadOrigen,
      },
    })
  } catch (error) {
    console.error('Error en listTrabajadores:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al cargar los trabajadores.',
    })
  }
}

export async function createTrabajador(req, res) {
  const {
    tipo_documento = 'DNI',
    numero_documento,
    nombres,
    apellidos,
    telefono,
    id_distrito,
    estado_trabajador = 'ACTIVO',
  } = req.body ?? {}

  if (!numero_documento || !nombres || !apellidos) {
    return res.status(400).json({
      ok: false,
      message: 'Número de documento, nombres y apellidos son obligatorios.',
    })
  }

  try {
    const { rows } = await pool.query(
      `
      INSERT INTO trabajadores (
        tipo_documento, numero_documento, nombres, apellidos,
        telefono, id_distrito, estado_trabajador
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id_trabajador
      `,
      [
        tipo_documento,
        numero_documento.trim(),
        nombres.trim(),
        apellidos.trim(),
        telefono?.trim() || null,
        id_distrito || null,
        estado_trabajador,
      ]
    )

    return res.status(201).json({
      ok: true,
      message: 'Trabajador registrado correctamente.',
      id_trabajador: rows[0].id_trabajador,
    })
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        ok: false,
        message: 'Ya existe un trabajador con ese número de documento.',
      })
    }
    console.error('Error en createTrabajador:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al registrar el trabajador.',
    })
  }
}

export async function getTrabajadorDetalle(req, res) {
  const idTrabajador = Number(req.params.id)
  if (!idTrabajador) {
    return res.status(400).json({ ok: false, message: 'ID de trabajador inválido.' })
  }

  try {
    const [rendimientoRes, convocatoriasRes] = await Promise.all([
      pool.query(
        `
        SELECT
          rt.id_rendimiento,
          pr.nombre AS periodo_nombre,
          COALESCE(pr.campana, pr.nombre) AS campana,
          TO_CHAR(pr.fecha_inicio, 'DD/MM/YYYY') AS fecha_inicio,
          TO_CHAR(pr.fecha_fin, 'DD/MM/YYYY') AS fecha_fin,
          rt.dias_trabajados::float AS dias_trabajados,
          rt.puntaje_productividad::float AS puntaje_productividad,
          rt.porcentaje_asistencia::float AS porcentaje_asistencia,
          rt.puntaje_calidad::float AS puntaje_calidad,
          rt.puntaje_hpw::float AS puntaje_hpw,
          rt.clasificacion_hpw,
          rt.notas_fuente
        FROM rendimiento_trabajadores rt
        JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
        WHERE rt.id_trabajador = $1
        ORDER BY pr.fecha_inicio ASC, rt.id_rendimiento ASC
        `,
        [idTrabajador]
      ),
      pool.query(
        `
        SELECT
          cc.id_candidato,
          c.titulo,
          COALESCE(c.campana, 'Sin campaña') AS campana,
          TO_CHAR(c.fecha_trabajo, 'DD/MM/YYYY') AS fecha,
          cc.puntaje_hpw::float AS puntaje_hpw,
          cc.puntaje_seleccion::float AS puntaje_seleccion,
          cc.motivo_seleccion,
          cc.estado_invitacion,
          cc.estado_asistencia
        FROM candidatos_convocatoria cc
        JOIN convocatorias c ON c.id_convocatoria = cc.id_convocatoria
        WHERE cc.id_trabajador = $1
        ORDER BY c.fecha_trabajo DESC
        `,
        [idTrabajador]
      ),
    ])

    return res.json({
      ok: true,
      data: {
        rendimientos: rendimientoRes.rows,
        convocatorias: convocatoriasRes.rows,
      },
    })
  } catch (error) {
    console.error('Error en getTrabajadorDetalle:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al cargar el detalle de rendimiento del trabajador.',
    })
  }
}
