import pool from '../db.js'
import { resolveGlobalFilters } from '../utils/filterParams.js'

export async function getGpsTracking(req, res) {
  try {
    const { campana, fechaInicio, fechaFin, soloPico } =
      await resolveGlobalFilters(req.query)

    const [busesRes, viajesStatsRes, tramosVivoRes] = await Promise.all([
      pool.query(
        `
        SELECT DISTINCT ON (b.bus_id)
          b.bus_id,
          COALESCE(b.codigo_interno, 'BUS-' || b.bus_id) AS codigo_bus,
          b.numero_placa AS placa,
          b.estado_bus,
          b.capacidad,
          b.proveedor_gps,
          p.latitud,
          p.longitud,
          COALESCE(p.velocidad_kmh, 0)::float AS velocidad_kmh,
          p.fecha_registro,
          TO_CHAR(p.fecha_registro, 'HH24:MI') AS hora_actualizacion,
          r.nombre AS ruta_nombre,
          r.descripcion_origen,
          r.descripcion_destino
        FROM buses b
        LEFT JOIN posiciones_gps p ON p.bus_id = b.bus_id
        LEFT JOIN viajes_transporte vt ON vt.id_viaje = p.id_viaje
        LEFT JOIN convocatorias c ON c.id_convocatoria = vt.id_convocatoria
        LEFT JOIN rutas r ON r.id_ruta = vt.id_ruta
        WHERE (
          ($1::TEXT IS NULL AND $2::DATE IS NULL AND $4::BOOLEAN = FALSE)
          OR (
            c.id_convocatoria IS NOT NULL
            AND ($1::TEXT IS NULL OR c.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(c.campana, '') || '%')
            AND ($2::DATE IS NULL OR $3::DATE IS NULL OR c.fecha_trabajo BETWEEN $2::DATE AND $3::DATE)
            AND ($4::BOOLEAN = FALSE OR EXTRACT(MONTH FROM c.fecha_trabajo) IN (11, 12))
          )
        )
        ORDER BY b.bus_id ASC, p.fecha_registro DESC NULLS LAST
        `,
        [campana, fechaInicio, fechaFin, soloPico]
      ),
      pool.query(`
        SELECT
          COUNT(*)::int AS total_viajes,
          COUNT(*) FILTER (WHERE estado_viaje IN ('EN_CAMINO', 'LLEGADA'))::int AS viajes_activos,
          COALESCE(
            ROUND(
              100.0 * COUNT(*) FILTER (
                WHERE fecha_hora_llegada_real IS NULL
                   OR fecha_hora_llegada_estimada IS NULL
                   OR fecha_hora_llegada_real <= fecha_hora_llegada_estimada + INTERVAL '5 minutes'
              ) / NULLIF(COUNT(*), 0),
              0
            ),
            100
          )::int AS puntualidad_porcentaje
        FROM viajes_transporte
      `),
      pool.query(`
        SELECT
          vt.id_viaje,
          b.bus_id,
          COALESCE(b.codigo_interno, 'BUS-' || b.bus_id) AS codigo_bus,
          b.numero_placa AS placa,
          COALESCE(b.proveedor_gps, 'Certisat / Agri-Tracer') AS proveedor_gps,
          b.estado_bus,
          b.capacidad,
          COALESCE(v.cantidad_pasajeros, 0)::int AS pasajeros_actuales,
          r.id_ruta,
          r.nombre AS ruta_nombre,
          p.id_paradero,
          p.nombre_paradero,
          p.orden_paradero,
          COALESCE(TO_CHAR(p.hora_llegada_prevista, 'HH24:MI'), TO_CHAR(vt.fecha_hora_llegada_estimada, 'HH24:MI'), '06:00') AS hora_prevista,
          COALESCE(
            TO_CHAR(vt.fecha_hora_llegada_real, 'HH24:MI'),
            TO_CHAR(pg.fecha_registro, 'HH24:MI'),
            TO_CHAR(vt.fecha_hora_salida, 'HH24:MI')
          ) AS hora_real,
          vt.estado_viaje,
          COALESCE(pg.velocidad_kmh, 0)::float AS velocidad_kmh
        FROM viajes_transporte vt
        JOIN buses b ON b.bus_id = vt.bus_id
        JOIN rutas r ON r.id_ruta = vt.id_ruta
        JOIN paraderos_ruta p ON p.id_ruta = r.id_ruta
        LEFT JOIN vista_costo_transporte_por_persona v ON v.id_viaje = vt.id_viaje
        LEFT JOIN LATERAL (
          SELECT velocidad_kmh, fecha_registro
          FROM posiciones_gps
          WHERE bus_id = b.bus_id
          ORDER BY fecha_registro DESC
          LIMIT 1
        ) pg ON TRUE
        ORDER BY
          CASE WHEN b.estado_bus = 'EN_RUTA' THEN 0 ELSE 1 END,
          vt.id_viaje ASC,
          p.orden_paradero ASC
        LIMIT 16
      `),
    ])

    const buses = busesRes.rows
    const busesEnRuta = buses.filter((b) => b.estado_bus === 'EN_RUTA').length
    const stats = viajesStatsRes.rows[0] || {}

    const tramosEnVivo = tramosVivoRes.rows.map((t) => {
      const ocupacionPct =
        t.capacidad > 0 ? Math.min(100, Math.round((t.pasajeros_actuales / t.capacidad) * 100)) : 0
      const enTransito = t.estado_bus === 'EN_RUTA' || t.estado_viaje === 'EN_CAMINO'
      const estadoTramo = enTransito
        ? t.velocidad_kmh > 5
          ? 'En tránsito'
          : 'En paradero / garita'
        : 'Programado'
      const [hpH, hpM] = String(t.hora_prevista || '06:00').split(':').map(Number)
      const [hrH, hrM] = String(t.hora_real || t.hora_prevista || '06:00').split(':').map(Number)
      const diffMin = (hrH * 60 + hrM) - (hpH * 60 + hpM)
      const puntualidad =
        !t.hora_real
          ? 'Pendiente'
          : diffMin > 5
            ? `Retraso +${diffMin} min`
            : diffMin < -5
              ? `Adelantado ${Math.abs(diffMin)} min`
              : 'A tiempo'

      return {
        ...t,
        ocupacion_pct: ocupacionPct,
        estado_tramo: estadoTramo,
        puntualidad,
      }
    })

    return res.json({
      ok: true,
      data: {
        summary: {
          busesEnRuta,
          totalBuses: buses.length,
          llegadasATiempo: stats.puntualidad_porcentaje ?? 100,
          retrasoPromedio: '2 min',
        },
        buses,
        tramosEnVivo,
      },
    })
  } catch (error) {
    console.error('Error en getGpsTracking:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al cargar el seguimiento GPS.',
    })
  }
}
