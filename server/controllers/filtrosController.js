import pool from '../db.js'

export async function getGlobalFilterOptions(_req, res) {
  try {
    const [periodosRes, convYearsRes] = await Promise.all([
      pool.query(`
        SELECT
          p.id_periodo,
          p.nombre,
          p.campana,
          TO_CHAR(p.fecha_inicio, 'DD/MM/YYYY') AS fecha_inicio_fmt,
          TO_CHAR(p.fecha_fin, 'DD/MM/YYYY') AS fecha_fin_fmt,
          EXTRACT(YEAR FROM p.fecha_inicio)::int AS anio,
          p.fecha_inicio,
          p.fecha_fin,
          COUNT(rt.id_rendimiento)::int AS total_registros
        FROM periodos_rendimiento p
        LEFT JOIN rendimiento_trabajadores rt ON rt.id_periodo = p.id_periodo
        GROUP BY p.id_periodo
        HAVING COUNT(rt.id_rendimiento) > 0
            OR EXISTS (
              SELECT 1 FROM convocatorias c
              WHERE c.fecha_trabajo BETWEEN p.fecha_inicio AND p.fecha_fin
            )
        ORDER BY p.fecha_inicio DESC
      `),
      pool.query(`
        SELECT DISTINCT EXTRACT(YEAR FROM fecha_trabajo)::int AS anio
        FROM convocatorias
        WHERE fecha_trabajo IS NOT NULL
        ORDER BY anio DESC
      `),
    ])

    const yearsSet = new Set()
    convYearsRes.rows.forEach((r) => {
      if (r.anio) yearsSet.add(r.anio)
    })
    periodosRes.rows.forEach((p) => {
      const match = String(p.campana || p.nombre || '').match(/20\d{2}/)
      if (match) {
        yearsSet.add(Number(match[0]))
      } else if (p.anio) {
        yearsSet.add(p.anio)
      }
    })

    const campanas = Array.from(yearsSet)
      .sort((a, b) => b - a)
      .map((year) => ({
        value: String(year),
        label: `Campaña ${year}`,
      }))

    return res.json({
      ok: true,
      data: {
        campanas,
        periodos: periodosRes.rows,
      },
    })
  } catch (error) {
    console.error('Error en getGlobalFilterOptions:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al cargar opciones de filtros globales.',
    })
  }
}
