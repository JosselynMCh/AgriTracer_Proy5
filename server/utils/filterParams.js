import pool from '../db.js'

/**
 * Extrae y resuelve los filtros globales (campana, id_periodo, pico) desde req.query.
 */
export async function resolveGlobalFilters(query = {}) {
  const campana = query.campana?.trim() || null
  const idPeriodo = query.id_periodo ? Number(query.id_periodo) : null
  const soloPico = query.pico === 'true' || query.pico === '1'

  let periodo = null
  if (idPeriodo) {
    const { rows } = await pool.query(
      'SELECT id_periodo, nombre, campana, fecha_inicio, fecha_fin FROM periodos_rendimiento WHERE id_periodo = $1 LIMIT 1',
      [idPeriodo]
    )
    periodo = rows[0] || null
  }

  return {
    campana,
    idPeriodo,
    periodo,
    fechaInicio: periodo?.fecha_inicio || null,
    fechaFin: periodo?.fecha_fin || null,
    soloPico,
  }
}
