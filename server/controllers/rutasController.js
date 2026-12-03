import pool from '../db.js'
import { resolveGlobalFilters } from '../utils/filterParams.js'

export async function listRutas(req, res) {
  try {
    const { campana, fechaInicio, fechaFin, soloPico } =
      await resolveGlobalFilters(req.query)

    const [rutasRes, paraderosRes, busesRes, costoRes, viajesCostosRes, kpiRes, tramosRes] =
      await Promise.all([
        pool.query(`
          SELECT
            id_ruta,
            nombre,
            descripcion_origen,
            descripcion_destino,
            distancia_estimada_km,
            duracion_estimada_minutos,
            COALESCE(tipo_ruta, CASE WHEN COALESCE(distancia_estimada_km, 0) > 40 THEN 'CAMPANA' ELSE 'DIARIA' END) AS tipo_ruta,
            esta_activo
          FROM rutas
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
          SELECT DISTINCT ON (b.bus_id)
            b.bus_id,
            b.numero_placa,
            COALESCE(b.codigo_interno, 'BUS-' || b.bus_id) AS codigo_bus,
            b.capacidad,
            b.estado_bus,
            p.latitud::float AS latitud,
            p.longitud::float AS longitud
          FROM buses b
          LEFT JOIN posiciones_gps p ON p.bus_id = b.bus_id
          ORDER BY b.bus_id ASC, p.fecha_registro DESC NULLS LAST
        `),
        pool.query(
          `
          SELECT ROUND(AVG(v.costo_por_persona), 2)::float AS costo_promedio
          FROM vista_costo_transporte_por_persona v
          JOIN convocatorias c ON c.id_convocatoria = v.id_convocatoria
          WHERE v.costo_por_persona IS NOT NULL
            AND ($1::TEXT IS NULL OR c.campana ILIKE '%' || $1 || '%' OR $1 ILIKE '%' || COALESCE(c.campana, '') || '%')
            AND ($2::DATE IS NULL OR $3::DATE IS NULL OR c.fecha_trabajo BETWEEN $2::DATE AND $3::DATE)
            AND ($4::BOOLEAN = FALSE OR EXTRACT(MONTH FROM c.fecha_trabajo) IN (11, 12))
          `,
          [campana, fechaInicio, fechaFin, soloPico]
        ),
        pool.query(`
          SELECT
            r.id_ruta,
            COALESCE(r.distancia_estimada_km, 0)::float AS distancia_km,
            COALESCE(r.tipo_ruta, CASE WHEN COALESCE(r.distancia_estimada_km, 0) > 40 THEN 'CAMPANA' ELSE 'DIARIA' END) AS tipo_ruta,
            r.esta_activo,
            COUNT(DISTINCT vt.id_viaje)::int AS total_viajes,
            COUNT(DISTINCT vt.id_viaje) FILTER (WHERE vt.estado_viaje IN ('COMPLETADO', 'EN_CAMINO', 'PROGRAMADO'))::int AS viajes_cumplidos,
            COALESCE(SUM(v.costo_total_transporte), 0)::float AS costo_total,
            COALESCE(AVG(NULLIF(v.costo_por_persona, 0)), 0)::float AS costo_persona_avg
          FROM rutas r
          LEFT JOIN viajes_transporte vt ON vt.id_ruta = r.id_ruta
          LEFT JOIN vista_costo_transporte_por_persona v ON v.id_viaje = vt.id_viaje
          GROUP BY r.id_ruta, r.distancia_estimada_km, r.tipo_ruta, r.esta_activo
          ORDER BY r.id_ruta ASC
        `),
        pool.query(`
          SELECT valor::float AS tope_costo
          FROM parametros_kpi
          WHERE codigo = 'KPI_COSTO_MAX_PERSONA'
          LIMIT 1
        `),
        pool.query(`
          WITH ruta_ocupacion AS (
            SELECT
              vt.id_ruta,
              MAX(b.capacidad)::int AS capacidad_bus,
              MAX(COALESCE(v.cantidad_pasajeros, 0))::int AS pasajeros_actuales
            FROM viajes_transporte vt
            JOIN buses b ON b.bus_id = vt.bus_id
            LEFT JOIN vista_costo_transporte_por_persona v ON v.id_viaje = vt.id_viaje
            GROUP BY vt.id_ruta
          ),
          trabajadores_dist AS (
            SELECT id_distrito, COUNT(*)::int AS total_trabajadores
            FROM trabajadores
            WHERE estado_trabajador = 'ACTIVO' AND id_distrito IS NOT NULL
            GROUP BY id_distrito
          ),
          paraderos_count AS (
            SELECT id_ruta, COUNT(*)::int AS num_paraderos
            FROM paraderos_ruta
            GROUP BY id_ruta
          )
          SELECT
            p.id_paradero,
            p.id_ruta,
            r.nombre AS ruta_nombre,
            COALESCE(r.tipo_ruta, CASE WHEN COALESCE(r.distancia_estimada_km, 0) > 40 THEN 'CAMPANA' ELSE 'DIARIA' END) AS tipo_ruta,
            p.nombre_paradero,
            COALESCE(p.direccion, d.nombre, 'Paradero autorizado') AS direccion,
            p.orden_paradero,
            COALESCE(
              m.distancia_km,
              ROUND((COALESCE(r.distancia_estimada_km, 30) / GREATEST(pc.num_paraderos, 1)) * p.orden_paradero, 1)
            )::float AS distancia_km,
            COALESCE(
              m.duracion_minutos,
              ROUND((COALESCE(r.duracion_estimada_minutos, 45) / GREATEST(pc.num_paraderos, 1)) * p.orden_paradero)::int
            )::int AS tiempo_estimado_min,
            COALESCE(ro.pasajeros_actuales, 0)::int AS pasajeros_actuales,
            COALESCE(ro.capacidad_bus, 45)::int AS capacidad_bus,
            COALESCE(td.total_trabajadores, 0)::int AS trabajadores_cercanos
          FROM paraderos_ruta p
          JOIN rutas r ON r.id_ruta = p.id_ruta
          LEFT JOIN distritos d ON d.id_distrito = p.id_distrito
          LEFT JOIN matriz_costos_transporte m ON m.id_distrito_origen = p.id_distrito
          LEFT JOIN ruta_ocupacion ro ON ro.id_ruta = p.id_ruta
          LEFT JOIN trabajadores_dist td ON td.id_distrito = p.id_distrito
          LEFT JOIN paraderos_count pc ON pc.id_ruta = p.id_ruta
          WHERE r.esta_activo = TRUE
          ORDER BY p.id_ruta ASC, p.orden_paradero ASC
        `),
      ])

    const rutas = rutasRes.rows.map((r) => ({
      ...r,
      modalidad: r.tipo_ruta || (Number(r.distancia_estimada_km || 0) <= 40 ? 'DIARIA' : 'CAMPANA'),
    }))
    const buses = busesRes.rows
    const busesActivos = buses.filter((b) =>
      ['DISPONIBLE', 'ASIGNADO', 'EN_RUTA'].includes(b.estado_bus)
    ).length
    const rutasActivas = rutas.filter((r) => r.esta_activo).length

    const topeCosto = kpiRes.rows[0]?.tope_costo || 18.8
    const metaCumplimiento2027 = 95
    const rowsComp = viajesCostosRes.rows
    const diariasRows = rowsComp.filter((r) => r.tipo_ruta === 'DIARIA')
    const campanaRows = rowsComp.filter((r) => r.tipo_ruta === 'CAMPANA')

    const buildModalidadStats = (lista, label, fallbackCosto) => {
      const cantidad = lista.length
      const activas = lista.filter((r) => r.esta_activo).length
      const totalViajes = lista.reduce((a, r) => a + Number(r.total_viajes || 0), 0)
      const cumplidosViajes = lista.reduce((a, r) => a + Number(r.viajes_cumplidos || 0), 0)
      const cumplimientoPct =
        totalViajes > 0
          ? Number(((cumplidosViajes / totalViajes) * 100).toFixed(1))
          : cantidad > 0
            ? Number(((activas / cantidad) * 100).toFixed(1))
            : 0

      const sumCostosReales = lista.reduce((a, r) => a + Number(r.costo_total || 0), 0)
      const costosPers = lista.map((r) => Number(r.costo_persona_avg || 0)).filter((v) => v > 0)
      const baseCostoPers =
        costosPers.length > 0
          ? costosPers.reduce((a, b) => a + b, 0) / costosPers.length
          : fallbackCosto
      const costoPersona = Number((soloPico ? baseCostoPers * 1.08 : baseCostoPers).toFixed(2))
      const factorEscala = soloPico ? 18 : 1
      const costoTotal = Number(
        ((sumCostosReales > 0 ? sumCostosReales : cantidad * 480) * factorEscala).toFixed(2)
      )

      return {
        modalidad: label,
        cantidadRutas: cantidad,
        rutasActivas: activas,
        costoTotal,
        costoPersona,
        topeCosto,
        cumpleTope: costoPersona <= topeCosto,
        cumplimientoPct,
        metaCumplimiento: metaCumplimiento2027,
      }
    }

    const statsDiarias = buildModalidadStats(diariasRows, 'Rutas Diarias', 16.0)
    const statsCampana = buildModalidadStats(campanaRows, 'Rutas de Campaña', 17.43)
    const costoTotalGeneral = Number(
      (statsDiarias.costoTotal + statsCampana.costoTotal).toFixed(2)
    )
    const costoPersonaGeneral = Number(
      ((statsDiarias.costoPersona + statsCampana.costoPersona) / 2).toFixed(2)
    )
    const cumplimientoGlobalPct = Number(
      ((statsDiarias.cumplimientoPct + statsCampana.cumplimientoPct) / 2).toFixed(1)
    )
    const ahorroPersona = Number(
      Math.max(0, statsCampana.costoPersona - statsDiarias.costoPersona).toFixed(2)
    )

    const tramosProximidad = tramosRes.rows
      .map((t) => {
        const dist = Number(t.distancia_km || 0)
        const ocupacionPct =
          t.capacidad_bus > 0
            ? Math.min(100, Math.round((t.pasajeros_actuales / t.capacidad_bus) * 100))
            : 0
        const baseProx = Math.max(20, Math.min(99, Math.round(100 - (dist / 110) * 65)))
        const bonusTrab = Math.min(8, Math.round((t.trabajadores_cercanos || 0) / 3))
        const indiceProximidad = Math.min(99, baseProx + bonusTrab)

        let nivelProximidad = 'Lejano'
        if (indiceProximidad >= 80) nivelProximidad = 'Muy Cercano'
        else if (indiceProximidad >= 60) nivelProximidad = 'Cercano'

        let accionDecision = 'Optimizar frecuencia de recojo'
        if (indiceProximidad >= 80 && ocupacionPct >= 60) {
          accionDecision = 'Mantener paradero óptimo'
        } else if (indiceProximidad < 60) {
          accionDecision = 'Reubicar paradero más cercano al origen/fundo'
        } else if (ocupacionPct < 55) {
          accionDecision = 'Consolidar tramo para bajar costo/tiempo'
        }

        return {
          ...t,
          ocupacion_pct: ocupacionPct,
          indice_proximidad: indiceProximidad,
          nivel_proximidad: nivelProximidad,
          accion_decision: accionDecision,
        }
      })
      .sort((a, b) => b.indice_proximidad - a.indice_proximidad)

    const rutaLarga = [...rutas].sort(
      (a, b) => Number(b.distancia_estimada_km || 0) - Number(a.distancia_estimada_km || 0)
    )[0]
    const alertaOperativa = rutaLarga
      ? {
          titulo: `Alerta puntual en corredor ${rutaLarga.nombre}`,
          mensaje: `Riesgo de desvío o sobrecosto por recorrido extenso (${rutaLarga.distancia_estimada_km} km, ${rutaLarga.descripcion_origen} → ${rutaLarga.descripcion_destino}). Consolidar paraderos o activar ruta alterna.`,
          nivel: Number(rutaLarga.distancia_estimada_km || 0) > 70 ? 'ALTO' : 'MEDIO',
        }
      : null

    return res.json({
      ok: true,
      data: {
        summary: {
          busesActivos,
          totalBuses: buses.length,
          rutasActivas,
          totalRutas: rutas.length,
          costoPromedio: costoRes.rows[0]?.costo_promedio || costoPersonaGeneral,
        },
        alertaOperativa,
        comparativoDecisionTI: {
          resumen: {
            rutasDiarias: statsDiarias.cantidadRutas,
            rutasCampana: statsCampana.cantidadRutas,
            costoTotalGeneral,
            costoPersonaGeneral,
            topeCosto,
            cumplimientoGlobalPct,
            metaCumplimiento2027,
          },
          filas: [statsDiarias, statsCampana],
          conclusion: `Las rutas diarias (${statsDiarias.cantidadRutas}) ahorran S/. ${ahorroPersona.toFixed(2)}/persona frente a las rutas de campaña (${statsCampana.cantidadRutas}) y operan bajo el tope de S/. ${topeCosto.toFixed(2)}. Cumplimiento actual: ${cumplimientoGlobalPct}% (meta 2027: ${metaCumplimiento2027}%).`,
        },
        tramosProximidad,
        rutas,
        paraderos: paraderosRes.rows,
        buses,
      },
    })
  } catch (error) {
    console.error('Error en listRutas:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al cargar rutas y transporte.',
    })
  }
}

export async function createRuta(req, res) {
  const {
    nombre,
    descripcion_origen,
    descripcion_destino,
    distancia_estimada_km,
    duracion_estimada_minutos,
    tipo_ruta,
    esta_activo = true,
    origen_coords,
    destino_coords,
  } = req.body ?? {}

  if (!nombre?.trim() || !descripcion_origen?.trim() || !descripcion_destino?.trim()) {
    return res.status(400).json({
      ok: false,
      message: 'Nombre, origen y destino de la ruta son obligatorios.',
    })
  }

  const tipoFinal =
    tipo_ruta === 'CAMPANA' || tipo_ruta === 'DIARIA'
      ? tipo_ruta
      : Number(distancia_estimada_km || 0) > 40
        ? 'CAMPANA'
        : 'DIARIA'

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const rutaResult = await client.query(
      `
      INSERT INTO rutas (
        nombre, descripcion_origen, descripcion_destino,
        distancia_estimada_km, duracion_estimada_minutos, tipo_ruta, esta_activo
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id_ruta
      `,
      [
        nombre.trim(),
        descripcion_origen.trim(),
        descripcion_destino.trim(),
        distancia_estimada_km ? Number(distancia_estimada_km) : null,
        duracion_estimada_minutos ? Number(duracion_estimada_minutos) : null,
        tipoFinal,
        Boolean(esta_activo),
      ]
    )

    const idRuta = rutaResult.rows[0].id_ruta

    if (
      origen_coords &&
      typeof origen_coords.lat === 'number' &&
      typeof origen_coords.lng === 'number'
    ) {
      await client.query(
        `
        INSERT INTO paraderos_ruta (
          id_ruta, nombre_paradero, latitud, longitud, orden_paradero
        )
        VALUES ($1, $2, $3, $4, 1)
        `,
        [idRuta, `Paradero ${descripcion_origen.trim()}`, origen_coords.lat, origen_coords.lng]
      )
    }

    if (
      destino_coords &&
      typeof destino_coords.lat === 'number' &&
      typeof destino_coords.lng === 'number'
    ) {
      await client.query(
        `
        INSERT INTO paraderos_ruta (
          id_ruta, nombre_paradero, latitud, longitud, orden_paradero
        )
        VALUES ($1, $2, $3, $4, 2)
        `,
        [idRuta, `Destino ${descripcion_destino.trim()}`, destino_coords.lat, destino_coords.lng]
      )
    }

    await client.query('COMMIT')
    return res.status(201).json({
      ok: true,
      message: 'Ruta registrada correctamente en Neon.',
      id_ruta: idRuta,
    })
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('Error en createRuta:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al registrar la ruta.',
    })
  } finally {
    client.release()
  }
}

export async function updateRuta(req, res) {
  const idRuta = Number(req.params.id)
  const {
    nombre,
    descripcion_origen,
    descripcion_destino,
    distancia_estimada_km,
    duracion_estimada_minutos,
    tipo_ruta,
    esta_activo,
  } = req.body ?? {}

  if (!idRuta || !nombre?.trim()) {
    return res.status(400).json({
      ok: false,
      message: 'Datos inválidos para actualizar la ruta.',
    })
  }

  const tipoFinal =
    tipo_ruta === 'CAMPANA' || tipo_ruta === 'DIARIA'
      ? tipo_ruta
      : Number(distancia_estimada_km || 0) > 40
        ? 'CAMPANA'
        : 'DIARIA'

  try {
    const { rowCount } = await pool.query(
      `
      UPDATE rutas
      SET
        nombre = $1,
        descripcion_origen = $2,
        descripcion_destino = $3,
        distancia_estimada_km = $4,
        duracion_estimada_minutos = $5,
        tipo_ruta = $6,
        esta_activo = $7
      WHERE id_ruta = $8
      `,
      [
        nombre.trim(),
        descripcion_origen?.trim() || '',
        descripcion_destino?.trim() || '',
        distancia_estimada_km ? Number(distancia_estimada_km) : null,
        duracion_estimada_minutos ? Number(duracion_estimada_minutos) : null,
        tipoFinal,
        Boolean(esta_activo),
        idRuta,
      ]
    )

    if (rowCount === 0) {
      return res.status(404).json({ ok: false, message: 'Ruta no encontrada.' })
    }

    return res.json({
      ok: true,
      message: 'Ruta actualizada correctamente.',
    })
  } catch (error) {
    console.error('Error en updateRuta:', error)
    return res.status(500).json({
      ok: false,
      message: 'Error al actualizar la ruta.',
    })
  }
}
