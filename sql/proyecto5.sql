CREATE TABLE roles (
    id_rol BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    descripcion VARCHAR(250)
);

CREATE TABLE usuarios (
    id_usuario BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre_usuario VARCHAR(60) NOT NULL UNIQUE,
    hash_contrasena TEXT NOT NULL, -- Guardar hash seguro, nunca contrasena en texto plano
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    correo VARCHAR(150) UNIQUE,
    telefono VARCHAR(25),
    foto_base64 TEXT,
    esta_activo BOOLEAN NOT NULL DEFAULT TRUE,
    ultimo_acceso TIMESTAMPTZ,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_modificacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE usuarios_roles (
    id_usuario BIGINT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
    id_rol BIGINT NOT NULL REFERENCES roles(id_rol),
    fecha_asignacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id_usuario, id_rol)
);

CREATE TABLE regiones (
    id_region BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE provincias (
    id_provincia BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_region BIGINT NOT NULL REFERENCES regiones(id_region),
    nombre VARCHAR(100) NOT NULL,
    UNIQUE (id_region, nombre),
    UNIQUE (id_provincia, id_region)
);

CREATE TABLE distritos (
    id_distrito BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_provincia BIGINT NOT NULL REFERENCES provincias(id_provincia),
    nombre VARCHAR(120) NOT NULL,
    esta_activo BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (id_provincia, nombre)
);

CREATE TABLE zonas (
    id_zona BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    descripcion TEXT,
    id_usuario_lider BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    esta_activo BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (nombre)
);

CREATE TABLE zonas_distritos (
    id_zona BIGINT NOT NULL REFERENCES zonas(id_zona) ON DELETE CASCADE,
    id_distrito BIGINT NOT NULL REFERENCES distritos(id_distrito),
    PRIMARY KEY (id_zona, id_distrito)
);

-- 2. TRABAJADORES Y RENDIMIENTO HPW
CREATE TABLE trabajadores (
    id_trabajador BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo_documento VARCHAR(20) NOT NULL DEFAULT 'DNI',
    numero_documento VARCHAR(25) NOT NULL UNIQUE,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    telefono VARCHAR(25),
    id_distrito BIGINT REFERENCES distritos(id_distrito),
    direccion TEXT,
    paradero_preferido VARCHAR(200),
    fecha_contratacion DATE,
    estado_trabajador VARCHAR(20) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado_trabajador IN ('ACTIVO','INACTIVO','SUSPENDIDO')),
    consentimiento_gps BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_modificacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE periodos_rendimiento (
    id_periodo BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    campana VARCHAR(120),
    CHECK (fecha_fin >= fecha_inicio),
    UNIQUE (nombre, fecha_inicio, fecha_fin)
);

CREATE TABLE rendimiento_trabajadores (
    performance_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trabajador BIGINT NOT NULL REFERENCES trabajadores(id_trabajador) ON DELETE CASCADE,
    id_periodo BIGINT NOT NULL REFERENCES periodos_rendimiento(id_periodo),
    dias_trabajados NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (dias_trabajados >= 0),
    puntaje_productividad NUMERIC(6,2) CHECK (puntaje_productividad BETWEEN 0 AND 100),
    porcentaje_asistencia NUMERIC(6,2) CHECK (porcentaje_asistencia BETWEEN 0 AND 100),
    puntaje_calidad NUMERIC(6,2) CHECK (puntaje_calidad BETWEEN 0 AND 100),
    puntaje_hpw NUMERIC(6,2) CHECK (puntaje_hpw BETWEEN 0 AND 100),
    clasificacion_hpw VARCHAR(20) NOT NULL DEFAULT 'NO_CLASIFICADO'
        CHECK (clasificacion_hpw IN ('HPW','NO_HPW','NO_CLASIFICADO')),
    fecha_evaluacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notas_fuente TEXT,
    UNIQUE (id_trabajador, id_periodo)
);

-- 3. CONVOCATORIAS Y RESULTADOS DEL ALGORITMO
CREATE TABLE convocatorias (
    id_convocatoria BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    titulo VARCHAR(180) NOT NULL,
    campana VARCHAR(120),
    fecha_trabajo DATE NOT NULL,
    turno VARCHAR(30) NOT NULL CHECK (turno IN ('MANANA','TARDE','NOCHE','COMPLETO')),
    id_zona BIGINT REFERENCES zonas(id_zona),
    id_distrito BIGINT REFERENCES distritos(id_distrito),
    trabajadores_requeridos INTEGER NOT NULL CHECK (trabajadores_requeridos > 0),
    estado VARCHAR(25) NOT NULL DEFAULT 'BORRADOR'
        CHECK (estado IN ('BORRADOR','PROGRAMADA','ENVIADA','EN_PROCESO','CERRADA','CANCELADA')),
    creado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_modificacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ejecuciones_algoritmo (
    id_ejecucion_algoritmo BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo_ejecucion VARCHAR(30) NOT NULL
        CHECK (tipo_ejecucion IN ('SELECCION_HPW','OPTIMIZACION_RUTAS','PREDICCION')),
    id_convocatoria BIGINT REFERENCES convocatorias(id_convocatoria) ON DELETE SET NULL,
    nombre_algoritmo VARCHAR(120) NOT NULL,
    version_algoritmo VARCHAR(60),
    parametros JSONB NOT NULL DEFAULT '{}'::JSONB,
    resumen_entrada JSONB NOT NULL DEFAULT '{}'::JSONB,
    resumen_salida JSONB NOT NULL DEFAULT '{}'::JSONB,
    estado_ejecucion VARCHAR(20) NOT NULL DEFAULT 'COMPLETADO'
        CHECK (estado_ejecucion IN ('PENDIENTE','EJECUTANDO','COMPLETADO','ERROR')),
    fecha_inicio_ejecucion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_fin_ejecucion TIMESTAMPTZ,
    ejecutado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL
);

CREATE TABLE candidatos_convocatoria (
    id_candidato BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_convocatoria BIGINT NOT NULL REFERENCES convocatorias(id_convocatoria) ON DELETE CASCADE,
    id_trabajador BIGINT NOT NULL REFERENCES trabajadores(id_trabajador),
    id_ejecucion_algoritmo BIGINT REFERENCES ejecuciones_algoritmo(id_ejecucion_algoritmo) ON DELETE SET NULL,
    puntaje_hpw NUMERIC(6,2) CHECK (puntaje_hpw BETWEEN 0 AND 100),
    costo_transporte_estimado NUMERIC(10,2) CHECK (costo_transporte_estimado >= 0),
    distancia_km NUMERIC(10,2) CHECK (distancia_km >= 0),
    puntaje_seleccion NUMERIC(8,3),
    motivo_seleccion TEXT,
    estado_invitacion VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado_invitacion IN ('PENDIENTE','ENVIADA','ACEPTADA','RECHAZADA','SIN_RESPUESTA')),
    fecha_invitacion TIMESTAMPTZ,
    fecha_respuesta TIMESTAMPTZ,
    estado_asistencia VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado_asistencia IN ('PENDIENTE','ASISTIO','NO_ASISTIO','JUSTIFICADO')),
    UNIQUE (id_convocatoria, id_trabajador)
);

-- 4. TRANSPORTE, BUSES, RUTAS Y PARADEROS
CREATE TABLE proveedores_transporte (
    id_proveedor BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    razon_social VARCHAR(160) NOT NULL,
    ruc VARCHAR(20),
    nombre_contacto VARCHAR(120),
    telefono VARCHAR(25),
    esta_activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE buses (
    bus_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_proveedor BIGINT REFERENCES proveedores_transporte(id_proveedor),
    numero_placa VARCHAR(15) NOT NULL UNIQUE,
    codigo_interno VARCHAR(40) UNIQUE,
    capacidad INTEGER NOT NULL CHECK (capacidad > 0),
    id_dispositivo_gps VARCHAR(100) UNIQUE,
    proveedor_gps VARCHAR(60) DEFAULT 'CERTISAT',
    estado_bus VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado_bus IN ('DISPONIBLE','ASIGNADO','EN_RUTA','MANTENIMIENTO','INACTIVO'))
);

CREATE TABLE rutas (
    id_ruta BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(160) NOT NULL,
    descripcion_origen VARCHAR(250),
    descripcion_destino VARCHAR(250),
    distancia_estimada_km NUMERIC(10,2) CHECK (distancia_estimada_km >= 0),
    duracion_estimada_minutos INTEGER CHECK (duracion_estimada_minutos >= 0),
    esta_activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE paraderos_ruta (
    id_paradero BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_ruta BIGINT NOT NULL REFERENCES rutas(id_ruta) ON DELETE CASCADE,
    nombre_paradero VARCHAR(160) NOT NULL,
    direccion TEXT,
    id_distrito BIGINT REFERENCES distritos(id_distrito),
    latitud NUMERIC(10,7),
    longitud NUMERIC(10,7),
    orden_paradero INTEGER NOT NULL CHECK (orden_paradero > 0),
    hora_llegada_prevista TIME,
    UNIQUE (id_ruta, orden_paradero),
    CHECK (latitud IS NULL OR latitud BETWEEN -90 AND 90),
    CHECK (longitud IS NULL OR longitud BETWEEN -180 AND 180)
);

CREATE TABLE viajes_transporte (
    id_viaje BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_convocatoria BIGINT NOT NULL REFERENCES convocatorias(id_convocatoria),
    id_ruta BIGINT NOT NULL REFERENCES rutas(id_ruta),
    bus_id BIGINT NOT NULL REFERENCES buses(bus_id),
    fecha_hora_salida TIMESTAMPTZ,
    fecha_hora_llegada_estimada TIMESTAMPTZ,
    fecha_hora_llegada_real TIMESTAMPTZ,
    pasajeros_previstos INTEGER NOT NULL DEFAULT 0 CHECK (pasajeros_previstos >= 0),
    pasajeros_reales INTEGER CHECK (pasajeros_reales >= 0),
    estado_viaje VARCHAR(20) NOT NULL DEFAULT 'PROGRAMADO'
        CHECK (estado_viaje IN ('PROGRAMADO','EN_CAMINO','LLEGADA','CANCELADO')),
    asignado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL
);

CREATE TABLE pasajeros_viaje (
    id_viaje BIGINT NOT NULL REFERENCES viajes_transporte(id_viaje) ON DELETE CASCADE,
    id_trabajador BIGINT NOT NULL REFERENCES trabajadores(id_trabajador),
    id_paradero_abordaje BIGINT REFERENCES paraderos_ruta(id_paradero),
    estado_abordaje VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado_abordaje IN ('PENDIENTE','ABORDO','NO_ABORDO')),
    fecha_abordaje TIMESTAMPTZ,
    PRIMARY KEY (id_viaje, id_trabajador)
);

CREATE TABLE posiciones_gps (
    id_posicion_gps BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bus_id BIGINT NOT NULL REFERENCES buses(bus_id) ON DELETE CASCADE,
    id_viaje BIGINT REFERENCES viajes_transporte(id_viaje) ON DELETE SET NULL,
    latitud NUMERIC(10,7) NOT NULL CHECK (latitud BETWEEN -90 AND 90),
    longitud NUMERIC(10,7) NOT NULL CHECK (longitud BETWEEN -180 AND 180),
    velocidad_kmh NUMERIC(7,2) CHECK (velocidad_kmh >= 0),
    direccion_rumbo NUMERIC(6,2),
    fecha_registro TIMESTAMPTZ NOT NULL,
    fecha_recepcion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. COSTOS, ASISTENCIA Y KPI
CREATE TABLE costos_transporte (
    id_costo_transporte BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_viaje BIGINT NOT NULL REFERENCES viajes_transporte(id_viaje) ON DELETE CASCADE,
    tipo_costo VARCHAR(30) NOT NULL
        CHECK (tipo_costo IN ('FLETE','COMBUSTIBLE','PEAJE','OTRO')),
    importe NUMERIC(12,2) NOT NULL CHECK (importe >= 0),
    moneda CHAR(3) NOT NULL DEFAULT 'PEN',
    descripcion TEXT,
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    registrado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL
);

CREATE TABLE registros_asistencia (
    id_asistencia BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_convocatoria BIGINT NOT NULL REFERENCES convocatorias(id_convocatoria) ON DELETE CASCADE,
    id_trabajador BIGINT NOT NULL REFERENCES trabajadores(id_trabajador),
    estado_asistencia VARCHAR(20) NOT NULL
        CHECK (estado_asistencia IN ('ASISTIO','NO_ASISTIO','JUSTIFICADO')),
    fecha_registro_entrada TIMESTAMPTZ,
    registrado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    observaciones TEXT,
    UNIQUE (id_convocatoria, id_trabajador)
);

CREATE TABLE notificaciones (
    id_notificacion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario BIGINT REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
    id_trabajador BIGINT REFERENCES trabajadores(id_trabajador) ON DELETE CASCADE,
    titulo VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    canal VARCHAR(20) NOT NULL DEFAULT 'APP'
        CHECK (canal IN ('APP','SMS','WHATSAPP','EMAIL','SISTEMA')),
    estado_notificacion VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado_notificacion IN ('PENDIENTE','ENVIADA','LEIDA','ERROR')),
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_envio TIMESTAMPTZ,
    fecha_lectura TIMESTAMPTZ,
    CHECK (id_usuario IS NOT NULL OR id_trabajador IS NOT NULL)
);

-- 6. AUDITORIA
CREATE TABLE registros_auditoria (
    id_auditoria BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    accion VARCHAR(80) NOT NULL,
    nombre_entidad VARCHAR(100) NOT NULL,
    id_entidad BIGINT,
    valores_anteriores JSONB,
    valores_nuevos JSONB,
    direccion_ip INET,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. INDICES PARA CONSULTAS FRECUENTES
CREATE INDEX indice_workers_district ON trabajadores(id_distrito);
CREATE INDEX indice_worker_performance_period ON rendimiento_trabajadores(id_periodo, clasificacion_hpw);
CREATE INDEX indice_convocations_date_status ON convocatorias(fecha_trabajo, estado);
CREATE INDEX indice_candidates_convocation_status ON candidatos_convocatoria(id_convocatoria, estado_invitacion);
CREATE INDEX indice_candidates_worker ON candidatos_convocatoria(id_trabajador);
CREATE INDEX indice_trips_convocation ON viajes_transporte(id_convocatoria);
CREATE INDEX indice_gps_bus_recorded ON posiciones_gps(bus_id, fecha_registro DESC);
CREATE INDEX indice_gps_trip_recorded ON posiciones_gps(id_viaje, fecha_registro DESC);
CREATE INDEX indice_costs_trip ON costos_transporte(id_viaje);
CREATE INDEX indice_notifications_user_status ON notificaciones(id_usuario, estado_notificacion);
CREATE INDEX indice_audit_entity ON registros_auditoria(nombre_entidad, id_entidad, fecha_creacion DESC);

-- 8. VISTAS PARA EL DASHBOARD
CREATE OR REPLACE VIEW vista_costo_transporte_por_persona AS
SELECT
    t.id_viaje,
    t.id_convocatoria,
    t.bus_id,
    COALESCE(SUM(tc.importe), 0)::NUMERIC(12,2) AS costo_total_transporte,
    COALESCE(t.pasajeros_reales, t.pasajeros_previstos, 0) AS cantidad_pasajeros,
    CASE
        WHEN COALESCE(t.pasajeros_reales, t.pasajeros_previstos, 0) > 0
        THEN ROUND(
            COALESCE(SUM(tc.importe), 0) /
            COALESCE(t.pasajeros_reales, t.pasajeros_previstos)::NUMERIC, 2
        )
        ELSE NULL
    END AS costo_por_persona
FROM viajes_transporte t
LEFT JOIN costos_transporte tc ON tc.id_viaje = t.id_viaje
GROUP BY t.id_viaje, t.id_convocatoria, t.bus_id, t.pasajeros_reales, t.pasajeros_previstos;

CREATE OR REPLACE VIEW vista_reingreso_hpw AS
SELECT
    c.id_convocatoria,
    c.fecha_trabajo,
    c.campana,
    COUNT(*) FILTER (WHERE cp.puntaje_hpw IS NOT NULL) AS trabajadores_hpw_evaluados,
    COUNT(*) FILTER (
        WHERE cp.puntaje_hpw >= 70 AND ar.estado_asistencia = 'ASISTIO'
    ) AS trabajadores_hpw_reingresados,
    CASE
        WHEN COUNT(*) FILTER (WHERE cp.puntaje_hpw >= 70) > 0
        THEN ROUND(
            100.0 * COUNT(*) FILTER (
                WHERE cp.puntaje_hpw >= 70 AND ar.estado_asistencia = 'ASISTIO'
            ) /
            COUNT(*) FILTER (WHERE cp.puntaje_hpw >= 70), 2
        )
        ELSE 0
    END AS porcentaje_reingreso_hpw
FROM convocatorias c
JOIN candidatos_convocatoria cp ON cp.id_convocatoria = c.id_convocatoria
LEFT JOIN registros_asistencia ar
    ON ar.id_convocatoria = c.id_convocatoria AND ar.id_trabajador = cp.id_trabajador
GROUP BY c.id_convocatoria, c.fecha_trabajo, c.campana;

CREATE OR REPLACE VIEW vista_indicadores_dashboard AS
SELECT
    (SELECT ROUND(AVG(costo_por_persona), 2)
     FROM vista_costo_transporte_por_persona
     WHERE costo_por_persona IS NOT NULL) AS costo_promedio_transporte_persona,
    (SELECT ROUND(AVG(porcentaje_reingreso_hpw), 2)
     FROM vista_reingreso_hpw) AS porcentaje_promedio_reingreso_hpw,
    (SELECT COUNT(*) FROM distritos WHERE esta_activo = TRUE) AS distritos_activos,
    (SELECT COUNT(*) FROM trabajadores WHERE estado_trabajador = 'ACTIVO') AS trabajadores_activos,
    (SELECT COUNT(*) FROM convocatorias
     WHERE fecha_trabajo >= CURRENT_DATE AND estado IN ('PROGRAMADA','ENVIADA','EN_PROCESO')
    ) AS convocatorias_proximas;

-- 9. DATOS INICIALES DE ROLES Y REGIONES
INSERT INTO roles (nombre, descripcion) VALUES
('ADMINISTRADOR', 'Acceso integral y administracion del sistema'),
('RECLUTAMIENTO', 'Gestion de trabajadores y convocatorias'),
('LIDER_ZONA', 'Gestion de convocatorias y seguimiento de su zona'),
('TRANSPORTE', 'Gestion de buses, rutas, viajes y costos'),
('ANALISTA_MO', 'Analisis de mano de obra, rendimiento y KPI'),
('GERENCIA', 'Consulta de indicadores y reportes')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO regiones (nombre) VALUES ('Lambayeque'), ('Piura')
ON CONFLICT (nombre) DO NOTHING;

-- 10. TRIGGER PARA ACTUALIZAR fecha_modificacion
CREATE OR REPLACE FUNCTION actualizar_fecha_modificacion()
RETURNS TRIGGER AS $$
BEGIN
    NEW.fecha_modificacion = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER disparador_users_updated_at
BEFORE UPDATE ON usuarios
FOR EACH ROW EXECUTE FUNCTION actualizar_fecha_modificacion();

CREATE TRIGGER disparador_workers_updated_at
BEFORE UPDATE ON trabajadores
FOR EACH ROW EXECUTE FUNCTION actualizar_fecha_modificacion();

CREATE TRIGGER disparador_convocations_updated_at
BEFORE UPDATE ON convocatorias
FOR EACH ROW EXECUTE FUNCTION actualizar_fecha_modificacion();

COMMIT;


---


-- ==========================================
-- ALTER TABLE: DATOS ADICIONALES DE USUARIOS
-- ==========================================

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS foto_perfil_url TEXT;

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS foto_perfil_nombre VARCHAR(255);

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS fecha_actualizacion_foto TIMESTAMPTZ;

-- ==========================================
-- ALTER TABLE: PREFERENCIAS DEL SISTEMA
-- ==========================================

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS idioma VARCHAR(10) NOT NULL DEFAULT 'es';

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS tema VARCHAR(15) NOT NULL DEFAULT 'CLARO';

ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS notificaciones_email BOOLEAN NOT NULL DEFAULT TRUE;

-- Preferencias individuales de notificaciones
ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS preferencias_notificacion JSONB
NOT NULL DEFAULT '{
    "convocatorias_hpw": true,
    "transporte_rutas": true,
    "reportes_alertas": true,
    "notificaciones_sistema": true
}'::JSONB;

----------------------


-- =========================================================
-- SCRIPT COMPLEMENTARIO: ONE-DATA BI (INTEGRADO A LA BD 1)
-- PostgreSQL 14+ | Sin esquemas adicionales
-- Nota: Se reutilizan 'usuarios', 'roles' y 'registros_auditoria'
-- de la base de datos principal para evitar duplicidad.
-- =========================================================

-- 1. AREAS CORPORATIVAS (Campo, Packing, Gestion Humana, Comercial, Finanzas)
CREATE TABLE IF NOT EXISTS areas (
    id_area BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    descripcion TEXT,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO areas (nombre, descripcion) VALUES
('Campo', 'Produccion y operaciones agricolas'),
('Packing', 'Procesamiento y empaque de productos'),
('Gestion Humana', 'Personal, asistencia y recursos humanos'),
('Comercial', 'Ventas, clientes y comercializacion'),
('Finanzas', 'Presupuestos, costos y resultados financieros')
ON CONFLICT (nombre) DO NOTHING;

-- Roles adicionales de gobierno / BI en la tabla 'roles' existente
INSERT INTO roles (nombre, descripcion) VALUES
('DIRECTORIO', 'Acceso ejecutivo corporativo'),
('GERENCIA_GENERAL', 'Supervision general del negocio'),
('GERENTE_AREA', 'Gestion de indicadores de un area'),
('SUBGERENTE', 'Supervision operativa y presupuestal'),
('ANALISTA', 'Consulta y analisis de informacion')
ON CONFLICT (nombre) DO NOTHING;

-- Vinculo opcional de usuario con su area corporativa principal
ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS id_area BIGINT REFERENCES areas(id_area) ON DELETE SET NULL;

-- 2. FUENTES DE DATOS (APO14)
CREATE TABLE IF NOT EXISTS fuentes_datos (
    id_fuente BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_area BIGINT NOT NULL REFERENCES areas(id_area),
    nombre VARCHAR(120) NOT NULL,
    tipo VARCHAR(30) NOT NULL
        CHECK (tipo IN (
            'BASE_DATOS', 'API', 'ARCHIVO',
            'ERP', 'SISTEMA_EXTERNO', 'OTRO'
        )),
    sistema_origen VARCHAR(120),
    descripcion TEXT,
    configuracion JSONB NOT NULL DEFAULT '{}'::JSONB,
    intervalo_sincronizacion_min INTEGER NOT NULL DEFAULT 60
        CHECK (intervalo_sincronizacion_min > 0),
    ultima_sincronizacion TIMESTAMPTZ,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA'
        CHECK (estado IN ('ACTIVA', 'INACTIVA', 'ERROR')),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (id_area, nombre)
);

-- 3. FLUJOS DE DATOS Y CICLO DE VIDA (APO14.08.4)
CREATE TABLE IF NOT EXISTS flujos_datos (
    id_flujo BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL UNIQUE,
    descripcion TEXT,
    area_origen_id BIGINT REFERENCES areas(id_area),
    area_destino_id BIGINT REFERENCES areas(id_area),
    fuente_origen_id BIGINT REFERENCES fuentes_datos(id_fuente),
    fuente_destino_id BIGINT REFERENCES fuentes_datos(id_fuente),
    frecuencia VARCHAR(30) NOT NULL DEFAULT 'HORARIA',
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado IN ('ACTIVO', 'PAUSADO', 'INACTIVO')),
    creado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS etapas_ciclo_datos (
    id_etapa BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_flujo BIGINT NOT NULL REFERENCES flujos_datos(id_flujo) ON DELETE CASCADE,
    nombre VARCHAR(120) NOT NULL,
    orden INTEGER NOT NULL CHECK (orden > 0),
    tipo_etapa VARCHAR(30) NOT NULL
        CHECK (tipo_etapa IN (
            'EXTRACCION', 'TRANSFORMACION', 'VALIDACION',
            'CARGA', 'ALMACENAMIENTO', 'CONSUMO', 'ARCHIVO'
        )),
    descripcion TEXT,
    politica_retencion_dias INTEGER
        CHECK (politica_retencion_dias IS NULL OR politica_retencion_dias >= 0),
    UNIQUE (id_flujo, orden)
);

CREATE TABLE IF NOT EXISTS ejecuciones_flujo (
    id_ejecucion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_flujo BIGINT NOT NULL REFERENCES flujos_datos(id_flujo),
    inicio TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fin TIMESTAMPTZ,
    estado VARCHAR(20) NOT NULL DEFAULT 'EN_PROCESO'
        CHECK (estado IN (
            'EN_PROCESO', 'EXITOSO', 'FALLIDO',
            'ADVERTENCIA', 'CANCELADO'
        )),
    registros_leidos BIGINT NOT NULL DEFAULT 0 CHECK (registros_leidos >= 0),
    registros_procesados BIGINT NOT NULL DEFAULT 0 CHECK (registros_procesados >= 0),
    registros_rechazados BIGINT NOT NULL DEFAULT 0 CHECK (registros_rechazados >= 0),
    mensaje_error TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    CHECK (fin IS NULL OR fin >= inicio)
);

-- 4. CALIDAD DE DATOS
CREATE TABLE IF NOT EXISTS reglas_calidad (
    id_regla BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_fuente BIGINT REFERENCES fuentes_datos(id_fuente),
    nombre VARCHAR(120) NOT NULL,
    descripcion TEXT,
    tipo_regla VARCHAR(30) NOT NULL
        CHECK (tipo_regla IN (
            'COMPLETITUD', 'UNICIDAD', 'CONSISTENCIA',
            'VALIDEZ', 'INTEGRIDAD', 'ACTUALIDAD'
        )),
    criterio JSONB NOT NULL DEFAULT '{}'::JSONB,
    obligatoria BOOLEAN NOT NULL DEFAULT TRUE,
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS resultados_calidad (
    id_resultado BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_regla BIGINT NOT NULL REFERENCES reglas_calidad(id_regla),
    id_ejecucion BIGINT REFERENCES ejecuciones_flujo(id_ejecucion),
    fecha_evaluacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    registros_evaluados BIGINT NOT NULL DEFAULT 0 CHECK (registros_evaluados >= 0),
    registros_correctos BIGINT NOT NULL DEFAULT 0 CHECK (registros_correctos >= 0),
    registros_observados BIGINT NOT NULL DEFAULT 0 CHECK (registros_observados >= 0),
    observaciones TEXT,
    CHECK (registros_correctos + registros_observados <= registros_evaluados)
);

-- 5. DATA WAREHOUSE UNIFICADO
CREATE TABLE IF NOT EXISTS conjuntos_datos_dw (
    id_conjunto BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_area BIGINT NOT NULL REFERENCES areas(id_area),
    nombre VARCHAR(120) NOT NULL UNIQUE,
    descripcion TEXT,
    granularidad VARCHAR(120),
    esquema JSONB NOT NULL DEFAULT '{}'::JSONB,
    fecha_actualizacion TIMESTAMPTZ,
    estado VARCHAR(15) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);

CREATE TABLE IF NOT EXISTS registros_dw (
    id_registro BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_conjunto BIGINT NOT NULL REFERENCES conjuntos_datos_dw(id_conjunto),
    id_fuente BIGINT REFERENCES fuentes_datos(id_fuente),
    id_ejecucion BIGINT REFERENCES ejecuciones_flujo(id_ejecucion),
    clave_origen VARCHAR(200),
    datos JSONB NOT NULL,
    hash_registro VARCHAR(128),
    fecha_origen TIMESTAMPTZ,
    fecha_carga TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (id_fuente, clave_origen, id_conjunto)
);

CREATE INDEX IF NOT EXISTS idx_registros_dw_conjunto_fecha
    ON registros_dw (id_conjunto, fecha_carga DESC);

CREATE INDEX IF NOT EXISTS idx_registros_dw_datos
    ON registros_dw USING GIN (datos);

-- 6. DASHBOARDS Y MIGRACION (KPI 1)
CREATE TABLE IF NOT EXISTS dashboards (
    id_dashboard BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL UNIQUE,
    descripcion TEXT,
    categoria VARCHAR(40) NOT NULL
        CHECK (categoria IN (
            'CORPORATIVO', 'CAMPO', 'PACKING',
            'GESTION_HUMANA', 'COMERCIAL',
            'FINANZAS', 'OPERACIONES'
        )),
    url_interna TEXT,
    propietario_id BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO'
        CHECK (estado IN ('ACTIVO', 'INACTIVO', 'MANTENIMIENTO')),
    migrado BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_migracion TIMESTAMPTZ,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (migrado = FALSE AND fecha_migracion IS NULL)
        OR
        (migrado = TRUE AND fecha_migracion IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS dashboards_areas (
    id_dashboard BIGINT NOT NULL REFERENCES dashboards(id_dashboard) ON DELETE CASCADE,
    id_area BIGINT NOT NULL REFERENCES areas(id_area),
    PRIMARY KEY (id_dashboard, id_area)
);

CREATE TABLE IF NOT EXISTS dashboards_conjuntos_datos (
    id_dashboard BIGINT NOT NULL REFERENCES dashboards(id_dashboard) ON DELETE CASCADE,
    id_conjunto BIGINT NOT NULL REFERENCES conjuntos_datos_dw(id_conjunto),
    PRIMARY KEY (id_dashboard, id_conjunto)
);

CREATE TABLE IF NOT EXISTS historial_migracion_dashboards (
    id_migracion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_dashboard BIGINT NOT NULL REFERENCES dashboards(id_dashboard),
    fecha_inicio TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_fin TIMESTAMPTZ,
    estado VARCHAR(20) NOT NULL DEFAULT 'EN_PROCESO'
        CHECK (estado IN (
            'EN_PROCESO', 'EXITOSA', 'FALLIDA', 'REVERSADA'
        )),
    version_origen VARCHAR(60),
    version_destino VARCHAR(60),
    responsable_id BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    observaciones TEXT,
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio)
);

-- 7. DISPONIBILIDAD DEL SERVICIO (KPI 2 >= 99.5%)
CREATE TABLE IF NOT EXISTS incidentes_servicio (
    id_incidente BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    servicio VARCHAR(100) NOT NULL DEFAULT 'DASHBOARDS',
    inicio TIMESTAMPTZ NOT NULL,
    fin TIMESTAMPTZ,
    causa TEXT,
    estado VARCHAR(20) NOT NULL DEFAULT 'ABIERTO'
        CHECK (estado IN ('ABIERTO', 'RESUELTO', 'CERRADO')),
    registrado_por BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    CHECK (fin IS NULL OR fin >= inicio),
    CHECK (
        (estado = 'ABIERTO' AND fin IS NULL)
        OR
        (estado IN ('RESUELTO', 'CERRADO') AND fin IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS comprobaciones_servicio (
    id_comprobacion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    servicio VARCHAR(100) NOT NULL DEFAULT 'DASHBOARDS',
    fecha_comprobacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    disponible BOOLEAN NOT NULL,
    tiempo_respuesta_ms INTEGER
        CHECK (tiempo_respuesta_ms IS NULL OR tiempo_respuesta_ms >= 0),
    detalle TEXT
);

CREATE INDEX IF NOT EXISTS idx_comprobaciones_servicio_fecha
    ON comprobaciones_servicio (servicio, fecha_comprobacion DESC);

-- 8. ALERTAS BI, NOTIFICACIONES DE ALERTA Y JIRA SERVICE MANAGEMENT
CREATE TABLE IF NOT EXISTS alertas_bi (
    id_alerta BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_area BIGINT REFERENCES areas(id_area),
    id_fuente BIGINT REFERENCES fuentes_datos(id_fuente),
    id_flujo BIGINT REFERENCES flujos_datos(id_flujo),
    id_ejecucion BIGINT REFERENCES ejecuciones_flujo(id_ejecucion),
    id_incidente BIGINT REFERENCES incidentes_servicio(id_incidente),
    tipo VARCHAR(35) NOT NULL
        CHECK (tipo IN (
            'SINCRONIZACION', 'CALIDAD_DATOS', 'DISPONIBILIDAD',
            'ACTUALIZACION', 'INTEGRACION', 'SEGURIDAD', 'OTRA'
        )),
    severidad VARCHAR(15) NOT NULL DEFAULT 'MEDIA'
        CHECK (severidad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
    titulo VARCHAR(180) NOT NULL,
    mensaje TEXT NOT NULL,
    fecha_generacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado IN (
            'PENDIENTE', 'EN_ATENCION', 'RESUELTA', 'DESCARTADA'
        )),
    asignado_a BIGINT REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    fecha_resolucion TIMESTAMPTZ,
    CHECK (
        (estado = 'RESUELTA' AND fecha_resolucion IS NOT NULL)
        OR
        (estado <> 'RESUELTA' AND fecha_resolucion IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS notificaciones_alerta (
    id_notificacion_alerta BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_alerta BIGINT NOT NULL REFERENCES alertas_bi(id_alerta) ON DELETE CASCADE,
    id_usuario BIGINT NOT NULL REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
    fecha_envio TIMESTAMPTZ,
    fecha_lectura TIMESTAMPTZ,
    canal VARCHAR(20) NOT NULL DEFAULT 'INTERNO'
        CHECK (canal IN ('INTERNO', 'CORREO', 'JIRA')),
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado IN ('PENDIENTE', 'ENVIADA', 'FALLIDA', 'LEIDA'))
);

CREATE TABLE IF NOT EXISTS jira_tickets (
    id_ticket BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_alerta BIGINT NOT NULL UNIQUE REFERENCES alertas_bi(id_alerta) ON DELETE CASCADE,
    jira_issue_key VARCHAR(40) UNIQUE,
    jira_issue_id VARCHAR(80),
    proyecto_jira VARCHAR(80),
    url_ticket TEXT,
    estado_sincronizacion VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado_sincronizacion IN (
            'PENDIENTE', 'SINCRONIZADO', 'ERROR'
        )),
    estado_ticket VARCHAR(40),
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ultima_sincronizacion TIMESTAMPTZ,
    detalle_error TEXT
);

-- 9. VISTAS DE KPI Y MONITOREO ONE-DATA BI
CREATE OR REPLACE VIEW vw_kpi_migracion_dashboards AS
SELECT
    COUNT(*) FILTER (WHERE estado = 'ACTIVO') AS total_dashboards,
    COUNT(*) FILTER (WHERE estado = 'ACTIVO' AND migrado = TRUE) AS dashboards_migrados,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE estado = 'ACTIVO' AND migrado = TRUE)
        / NULLIF(COUNT(*) FILTER (WHERE estado = 'ACTIVO'), 0), 2
    ) AS porcentaje_migrado,
    CASE
        WHEN COUNT(*) FILTER (WHERE estado = 'ACTIVO') = 0 THEN 'SIN DATOS'
        WHEN COUNT(*) FILTER (WHERE estado = 'ACTIVO' AND migrado = TRUE)
             = COUNT(*) FILTER (WHERE estado = 'ACTIVO') THEN 'CUMPLIDO'
        ELSE 'EN PROCESO'
    END AS estado_kpi
FROM dashboards;

CREATE OR REPLACE VIEW vw_kpi_disponibilidad_diaria AS
SELECT
    servicio,
    fecha_comprobacion::DATE AS fecha,
    COUNT(*) AS total_comprobaciones,
    COUNT(*) FILTER (WHERE disponible = TRUE) AS comprobaciones_exitosas,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE disponible = TRUE)
        / NULLIF(COUNT(*), 0), 3
    ) AS disponibilidad_porcentaje,
    CASE
        WHEN 100.0 * COUNT(*) FILTER (WHERE disponible = TRUE)
             / NULLIF(COUNT(*), 0) >= 99.5 THEN 'CUMPLIDO'
        ELSE 'FUERA DE OBJETIVO'
    END AS estado_kpi
FROM comprobaciones_servicio
GROUP BY servicio, fecha_comprobacion::DATE;

CREATE OR REPLACE VIEW vw_estado_sincronizacion AS
SELECT
    f.id_flujo,
    f.nombre AS flujo,
    f.estado AS estado_flujo,
    a.nombre AS area_origen,
    MAX(e.inicio) AS ultima_ejecucion,
    COUNT(e.id_ejecucion) FILTER (WHERE e.estado = 'FALLIDO') AS ejecuciones_fallidas,
    COUNT(e.id_ejecucion) FILTER (WHERE e.estado = 'EXITOSO') AS ejecuciones_exitosas,
    (
        SELECT e2.estado
        FROM ejecuciones_flujo e2
        WHERE e2.id_flujo = f.id_flujo
        ORDER BY e2.inicio DESC
        LIMIT 1
    ) AS estado_ultima_ejecucion
FROM flujos_datos f
LEFT JOIN areas a ON a.id_area = f.area_origen_id
LEFT JOIN ejecuciones_flujo e ON e.id_flujo = f.id_flujo
GROUP BY f.id_flujo, f.nombre, f.estado, a.nombre;

CREATE OR REPLACE VIEW vw_alertas_pendientes AS
SELECT
    al.id_alerta,
    al.tipo,
    al.severidad,
    al.titulo,
    al.mensaje,
    al.fecha_generacion,
    ar.nombre AS area,
    fu.nombre AS fuente,
    al.estado,
    jt.jira_issue_key,
    jt.estado_sincronizacion AS estado_jira
FROM alertas_bi al
LEFT JOIN areas ar ON ar.id_area = al.id_area
LEFT JOIN fuentes_datos fu ON fu.id_fuente = al.id_fuente
LEFT JOIN jira_tickets jt ON jt.id_alerta = al.id_alerta
WHERE al.estado IN ('PENDIENTE', 'EN_ATENCION');

CREATE OR REPLACE VIEW vw_resumen_area AS
SELECT
    a.id_area,
    a.nombre AS area,
    (SELECT COUNT(*) FROM fuentes_datos f WHERE f.id_area = a.id_area) AS total_fuentes,
    (SELECT COUNT(*) FROM fuentes_datos f WHERE f.id_area = a.id_area AND f.estado = 'ACTIVA') AS fuentes_activas,
    (SELECT COUNT(*) FROM flujos_datos fl WHERE fl.area_origen_id = a.id_area) AS total_flujos,
    (SELECT COUNT(*) FROM flujos_datos fl WHERE fl.area_origen_id = a.id_area AND fl.estado = 'ACTIVO') AS flujos_activos,
    (SELECT COUNT(*) FROM alertas_bi al WHERE al.id_area = a.id_area AND al.estado IN ('PENDIENTE', 'EN_ATENCION')) AS alertas_pendientes
FROM areas a;


-- =====================================================================
-- 01_correcciones_swarm.sql
-- Correcciones a la BD de Swarm 2.0 & Agri Tracer (PostgreSQL)
-- Ejecutar UNA sola vez, DESPUES del script original y ANTES de los datos de prueba.
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- 1. LIMPIEZA Y CONSISTENCIA DE NOMBRES
-- ---------------------------------------------------------------------
-- UNIQUE (id_provincia, id_region) es redundante: id_provincia ya es PK.
ALTER TABLE provincias DROP CONSTRAINT IF EXISTS provincias_id_provincia_id_region_key;

-- Columnas que quedaron en ingles
ALTER TABLE rendimiento_trabajadores RENAME COLUMN performance_id TO id_rendimiento;
ALTER TABLE notificaciones RENAME COLUMN message TO mensaje;

-- Indices y triggers con nombres en espanol
ALTER INDEX IF EXISTS indice_workers_district                RENAME TO indice_trabajadores_distrito;
ALTER INDEX IF EXISTS indice_worker_performance_period       RENAME TO indice_rendimiento_periodo_clasificacion;
ALTER INDEX IF EXISTS indice_convocations_date_status        RENAME TO indice_convocatorias_fecha_estado;
ALTER INDEX IF EXISTS indice_candidates_convocation_status   RENAME TO indice_candidatos_convocatoria_estado;
ALTER INDEX IF EXISTS indice_candidates_worker               RENAME TO indice_candidatos_trabajador;
ALTER INDEX IF EXISTS indice_trips_convocation               RENAME TO indice_viajes_convocatoria;
ALTER INDEX IF EXISTS indice_gps_bus_recorded                RENAME TO indice_gps_bus_fecha;
ALTER INDEX IF EXISTS indice_gps_trip_recorded               RENAME TO indice_gps_viaje_fecha;
ALTER INDEX IF EXISTS indice_costs_trip                      RENAME TO indice_costos_viaje;
ALTER INDEX IF EXISTS indice_notifications_user_status       RENAME TO indice_notificaciones_usuario_estado;
ALTER INDEX IF EXISTS indice_audit_entity                    RENAME TO indice_auditoria_entidad;

ALTER TRIGGER disparador_users_updated_at        ON usuarios      RENAME TO disparador_usuarios_modificacion;
ALTER TRIGGER disparador_workers_updated_at      ON trabajadores  RENAME TO disparador_trabajadores_modificacion;
ALTER TRIGGER disparador_convocations_updated_at ON convocatorias RENAME TO disparador_convocatorias_modificacion;

-- ---------------------------------------------------------------------
-- 2. COLUMNAS Y RESTRICCIONES FALTANTES
-- ---------------------------------------------------------------------
-- KPI 2 se mide "en semanas pico": hay que poder marcar una convocatoria como pico.
ALTER TABLE convocatorias
    ADD COLUMN IF NOT EXISTS es_semana_pico BOOLEAN NOT NULL DEFAULT FALSE;

-- Cada distrito pertenece a una sola zona (un distrito con dos Lideres de Zona rompe la operativa).
ALTER TABLE zonas_distritos
    ADD CONSTRAINT uq_zonas_distritos_distrito UNIQUE (id_distrito);

-- DNI peruano: 8 digitos
ALTER TABLE trabajadores
    ADD CONSTRAINT ck_trabajadores_dni
    CHECK (tipo_documento <> 'DNI' OR numero_documento ~ '^[0-9]{8}$');

-- Coherencia de fechas
ALTER TABLE candidatos_convocatoria
    ADD CONSTRAINT ck_candidatos_fechas
    CHECK (fecha_respuesta IS NULL OR fecha_invitacion IS NULL OR fecha_respuesta >= fecha_invitacion);

ALTER TABLE viajes_transporte
    ADD CONSTRAINT ck_viajes_horas
    CHECK (fecha_hora_llegada_estimada IS NULL OR fecha_hora_salida IS NULL
           OR fecha_hora_llegada_estimada >= fecha_hora_salida);

-- ---------------------------------------------------------------------
-- 3. TABLAS NUEVAS
-- ---------------------------------------------------------------------
-- 3.1 Metas de los KPI y umbral HPW (sin numeros "quemados" en las vistas)
CREATE TABLE IF NOT EXISTS parametros_kpi (
    codigo VARCHAR(40) PRIMARY KEY,
    descripcion VARCHAR(250) NOT NULL,
    valor NUMERIC(10,2) NOT NULL,
    unidad VARCHAR(20) NOT NULL,
    fecha_modificacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO parametros_kpi (codigo, descripcion, valor, unidad) VALUES
('KPI_COSTO_MAX_PERSONA',   'KPI 1: costo promedio maximo de transporte por persona', 18.80, 'PEN'),
('KPI_REINGRESO_HPW_MIN',   'KPI 2: % minimo de reingreso HPW en semanas pico',       65.00, 'PORCENTAJE'),
('OBJ_REINGRESO_HPW_MIN',   'Objetivo SMART: rango inferior de reingreso HPW',         60.00, 'PORCENTAJE'),
('UMBRAL_HPW',              'Puntaje minimo para clasificar a un trabajador como HPW', 70.00, 'PUNTOS')
ON CONFLICT (codigo) DO NOTHING;

-- 3.2 Matriz de costo de transporte (distrito de origen del obrero -> distrito de trabajo)
--     Es el insumo del algoritmo "costo de transporte vs rendimiento HPW".
CREATE TABLE IF NOT EXISTS matriz_costos_transporte (
    id_matriz BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_distrito_origen BIGINT NOT NULL REFERENCES distritos(id_distrito),
    id_distrito_destino BIGINT NOT NULL REFERENCES distritos(id_distrito),
    distancia_km NUMERIC(10,2) NOT NULL CHECK (distancia_km >= 0),
    duracion_minutos INTEGER CHECK (duracion_minutos >= 0),
    costo_estimado_persona NUMERIC(10,2) NOT NULL CHECK (costo_estimado_persona >= 0),
    vigente_desde DATE NOT NULL DEFAULT CURRENT_DATE,
    UNIQUE (id_distrito_origen, id_distrito_destino, vigente_desde)
);

-- ---------------------------------------------------------------------
-- 4. VISTAS CORREGIDAS PARA LOS KPI
-- ---------------------------------------------------------------------
-- 4.1 Costo por persona: ignora viajes cancelados y suma solo costos en soles
CREATE OR REPLACE VIEW vista_costo_transporte_por_persona AS
SELECT
    t.id_viaje,
    t.id_convocatoria,
    t.bus_id,
    COALESCE(SUM(tc.importe), 0)::NUMERIC(12,2) AS costo_total_transporte,
    COALESCE(t.pasajeros_reales, t.pasajeros_previstos, 0) AS cantidad_pasajeros,
    CASE
        WHEN COALESCE(t.pasajeros_reales, t.pasajeros_previstos, 0) > 0
        THEN ROUND(
            COALESCE(SUM(tc.importe), 0) /
            COALESCE(t.pasajeros_reales, t.pasajeros_previstos)::NUMERIC, 2
        )
        ELSE NULL
    END AS costo_por_persona
FROM viajes_transporte t
LEFT JOIN costos_transporte tc
       ON tc.id_viaje = t.id_viaje AND tc.moneda = 'PEN'
WHERE t.estado_viaje <> 'CANCELADO'
GROUP BY t.id_viaje, t.id_convocatoria, t.bus_id, t.pasajeros_reales, t.pasajeros_previstos;

-- 4.2 Reingreso HPW: se reconstruyen las dependencias, por eso se elimina primero
DROP VIEW IF EXISTS vista_indicadores_dashboard;
DROP VIEW IF EXISTS vista_reingreso_hpw;

-- Reingreso = trabajador clasificado HPW en un periodo ANTERIOR a la convocatoria,
-- que fue invitado y efectivamente asistio. Solo convocatorias CERRADAS.
CREATE VIEW vista_reingreso_hpw AS
SELECT
    c.id_convocatoria,
    c.fecha_trabajo,
    c.campana,
    c.es_semana_pico,
    COUNT(cp.id_trabajador) AS trabajadores_hpw_convocados,
    COUNT(cp.id_trabajador) FILTER (WHERE ar.estado_asistencia = 'ASISTIO') AS trabajadores_hpw_reingresados,
    CASE
        WHEN COUNT(cp.id_trabajador) > 0
        THEN ROUND(
            100.0 * COUNT(cp.id_trabajador) FILTER (WHERE ar.estado_asistencia = 'ASISTIO')
            / COUNT(cp.id_trabajador), 2)
        ELSE NULL
    END AS porcentaje_reingreso_hpw
FROM convocatorias c
JOIN candidatos_convocatoria cp
      ON cp.id_convocatoria = c.id_convocatoria
     AND cp.estado_invitacion IN ('ENVIADA','ACEPTADA','RECHAZADA','SIN_RESPUESTA')
LEFT JOIN registros_asistencia ar
      ON ar.id_convocatoria = cp.id_convocatoria AND ar.id_trabajador = cp.id_trabajador
WHERE c.estado = 'CERRADA'
  AND EXISTS (
        SELECT 1
        FROM rendimiento_trabajadores rt
        JOIN periodos_rendimiento pr ON pr.id_periodo = rt.id_periodo
        WHERE rt.id_trabajador = cp.id_trabajador
          AND rt.clasificacion_hpw = 'HPW'
          AND pr.fecha_fin < c.fecha_trabajo
  )
GROUP BY c.id_convocatoria, c.fecha_trabajo, c.campana, c.es_semana_pico;

-- 4.3 Dashboard: KPI ponderados (no promedio de promedios) + meta + cumple/no cumple
CREATE VIEW vista_indicadores_dashboard AS
WITH costo AS (
    SELECT ROUND(SUM(costo_total_transporte) / NULLIF(SUM(cantidad_pasajeros), 0), 2) AS valor
    FROM vista_costo_transporte_por_persona
),
reingreso AS (
    SELECT ROUND(100.0 * SUM(trabajadores_hpw_reingresados)
                 / NULLIF(SUM(trabajadores_hpw_convocados), 0), 2) AS valor
    FROM vista_reingreso_hpw
    WHERE es_semana_pico
),
metas AS (
    SELECT
        MAX(valor) FILTER (WHERE codigo = 'KPI_COSTO_MAX_PERSONA') AS meta_costo,
        MAX(valor) FILTER (WHERE codigo = 'KPI_REINGRESO_HPW_MIN') AS meta_reingreso
    FROM parametros_kpi
)
SELECT
    costo.valor                          AS costo_promedio_transporte_persona,
    metas.meta_costo                     AS meta_costo_transporte,
    (costo.valor <= metas.meta_costo)    AS cumple_kpi_costo,
    reingreso.valor                      AS porcentaje_reingreso_hpw_semanas_pico,
    metas.meta_reingreso                 AS meta_reingreso_hpw,
    (reingreso.valor >= metas.meta_reingreso) AS cumple_kpi_reingreso,
    (SELECT COUNT(*) FROM distritos WHERE esta_activo = TRUE) AS distritos_activos,
    (SELECT COUNT(*) FROM trabajadores WHERE estado_trabajador = 'ACTIVO') AS trabajadores_activos,
    (SELECT COUNT(*) FROM convocatorias
      WHERE fecha_trabajo >= CURRENT_DATE
        AND estado IN ('PROGRAMADA','ENVIADA','EN_PROCESO')) AS convocatorias_proximas
FROM costo, reingreso, metas;

-- ---------------------------------------------------------------------
-- 5. TRIGGERS DE NEGOCIO Y GOBIERNO DE DATOS (COBIT EDM03 / APO14)
-- ---------------------------------------------------------------------
-- 5.1 El viaje no puede superar la capacidad del bus
CREATE OR REPLACE FUNCTION validar_capacidad_viaje()
RETURNS TRIGGER AS $$
DECLARE
    v_capacidad INTEGER;
BEGIN
    SELECT capacidad INTO v_capacidad FROM buses WHERE bus_id = NEW.bus_id;
    IF NEW.pasajeros_previstos > v_capacidad
       OR COALESCE(NEW.pasajeros_reales, 0) > v_capacidad THEN
        RAISE EXCEPTION 'Los pasajeros superan la capacidad del bus (%)', v_capacidad;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER disparador_viajes_capacidad
BEFORE INSERT OR UPDATE ON viajes_transporte
FOR EACH ROW EXECUTE FUNCTION validar_capacidad_viaje();

-- 5.2 Auditoria automatica de tablas criticas.
--     La aplicacion puede indicar el usuario con:  SET LOCAL app.id_usuario = '5';
CREATE OR REPLACE FUNCTION fn_auditar_cambios()
RETURNS TRIGGER AS $$
DECLARE
    v_usuario BIGINT;
BEGIN
    v_usuario := NULLIF(current_setting('app.id_usuario', TRUE), '')::BIGINT;

    IF TG_OP = 'DELETE' THEN
        INSERT INTO registros_auditoria (id_usuario, accion, nombre_entidad, id_entidad, valores_anteriores)
        VALUES (v_usuario, TG_OP, TG_TABLE_NAME, (to_jsonb(OLD) ->> TG_ARGV[0])::BIGINT, to_jsonb(OLD));
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO registros_auditoria (id_usuario, accion, nombre_entidad, id_entidad, valores_anteriores, valores_nuevos)
        VALUES (v_usuario, TG_OP, TG_TABLE_NAME, (to_jsonb(NEW) ->> TG_ARGV[0])::BIGINT, to_jsonb(OLD), to_jsonb(NEW));
        RETURN NEW;
    ELSE
        INSERT INTO registros_auditoria (id_usuario, accion, nombre_entidad, id_entidad, valores_nuevos)
        VALUES (v_usuario, TG_OP, TG_TABLE_NAME, (to_jsonb(NEW) ->> TG_ARGV[0])::BIGINT, to_jsonb(NEW));
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER disparador_auditoria_convocatorias
AFTER INSERT OR UPDATE OR DELETE ON convocatorias
FOR EACH ROW EXECUTE FUNCTION fn_auditar_cambios('id_convocatoria');

CREATE TRIGGER disparador_auditoria_candidatos
AFTER INSERT OR UPDATE OR DELETE ON candidatos_convocatoria
FOR EACH ROW EXECUTE FUNCTION fn_auditar_cambios('id_candidato');

CREATE TRIGGER disparador_auditoria_trabajadores
AFTER INSERT OR UPDATE OR DELETE ON trabajadores
FOR EACH ROW EXECUTE FUNCTION fn_auditar_cambios('id_trabajador');

CREATE TRIGGER disparador_auditoria_viajes
AFTER INSERT OR UPDATE OR DELETE ON viajes_transporte
FOR EACH ROW EXECUTE FUNCTION fn_auditar_cambios('id_viaje');

CREATE TRIGGER disparador_auditoria_costos
AFTER INSERT OR UPDATE OR DELETE ON costos_transporte
FOR EACH ROW EXECUTE FUNCTION fn_auditar_cambios('id_costo_transporte');

-- ---------------------------------------------------------------------
-- 6. INDICES ADICIONALES
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS indice_provincias_region        ON provincias(id_region);
CREATE INDEX IF NOT EXISTS indice_distritos_provincia      ON distritos(id_provincia);
CREATE INDEX IF NOT EXISTS indice_convocatorias_zona       ON convocatorias(id_zona);
CREATE INDEX IF NOT EXISTS indice_convocatorias_pico       ON convocatorias(fecha_trabajo) WHERE es_semana_pico;
CREATE INDEX IF NOT EXISTS indice_paraderos_distrito       ON paraderos_ruta(id_distrito);
CREATE INDEX IF NOT EXISTS indice_pasajeros_trabajador     ON pasajeros_viaje(id_trabajador);
CREATE INDEX IF NOT EXISTS indice_matriz_destino           ON matriz_costos_transporte(id_distrito_destino, id_distrito_origen);
CREATE INDEX IF NOT EXISTS indice_asistencia_trabajador    ON registros_asistencia(id_trabajador);

COMMIT;







-- =====================================================================
-- 03_datos_historicos_swarm.sql
-- Complemento para 02_datos_prueba_swarm.sql
-- PostgreSQL 14+
--
-- IMPORTANTE:
--   1. Ejecutar despues de crear las tablas y cargar los distritos.
--   2. Este script NO elimina ni reemplaza registros existentes.
--   3. Es re-ejecutable: evita duplicar trabajadores, periodos y rendimientos.
--   4. Los datos generados son FICTICIOS y sirven para pruebas/simulacion.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. TRABAJADORES ADICIONALES
--    Se agregan 60 trabajadores ficticios con DNI de prueba.
--    Se utilizan distritos que ya aparecen en tu script original.
-- ---------------------------------------------------------------------

WITH datos AS (
    SELECT
        gs AS n,
        (ARRAY[
            'Juan','Maria','Luis','Rosa','Pedro','Carmen','Jose','Ana',
            'Miguel','Lucia','Diego','Sofia','Carlos','Elena','Jorge',
            'Paola','Marco','Daniela','Victor','Milagros'
        ])[((gs - 1) % 20) + 1] AS nombre,
        (ARRAY[
            'Perez','Cabrera','Fernandez','Chavez','Sanchez','Llontop',
            'Tello','Gonzales','Ruiz','Mendoza','Zapata','Neyra',
            'Vasquez','Rojas','Silva','Torres','Díaz','Bances',
            'Palacios','Cruz'
        ])[((gs * 7 - 1) % 20) + 1] AS apellido1,
        (ARRAY[
            'Silva','Diaz','Rojas','Torres','Vera','Gonzales','Vasquez',
            'Mego','Bances','Ramos','Cruz','Palacios','Lopez','Garcia',
            'Flores','Castro','Reyes','Aguilar','Campos','Rivera'
        ])[((gs * 11 - 1) % 20) + 1] AS apellido2,
        (ARRAY[
            'Chiclayo','José Leonardo Ortiz','La Victoria','Pimentel',
            'Monsefú','Lambayeque','Mochumí','Túcume','Ferreñafe',
            'Pítipo','Pueblo Nuevo','Piura','Castilla','Catacaos',
            'Sullana','Bellavista','Chulucanas'
        ])[((gs * 5 - 1) % 17) + 1] AS distrito
    FROM generate_series(1, 60) AS gs
)
INSERT INTO trabajadores
    (numero_documento, nombres, apellidos, telefono, id_distrito,
     direccion, paradero_preferido, fecha_contratacion,
     estado_trabajador, consentimiento_gps)
SELECT
    (70000100 + d.n)::varchar(20),
    d.nombre,
    d.apellido1 || ' ' || d.apellido2,
    (900001000 + d.n)::varchar(20),
    dis.id_distrito,
    'Direccion de prueba N.° ' || d.n,
    CASE
        WHEN d.distrito IN ('Chiclayo','José Leonardo Ortiz','La Victoria')
            THEN 'Centro de Chiclayo'
        WHEN d.distrito IN ('Lambayeque','Mochumí','Túcume')
            THEN 'Plaza principal'
        WHEN d.distrito IN ('Ferreñafe','Pítipo','Pueblo Nuevo')
            THEN 'Plaza de Ferreñafe'
        WHEN d.distrito IN ('Piura','Castilla','Catacaos')
            THEN 'Plaza principal de Piura'
        ELSE 'Plaza principal del distrito'
    END,
    DATE '2023-01-01' + ((d.n * 13) % 1300),
    CASE WHEN d.n % 13 = 0 THEN 'SUSPENDIDO' ELSE 'ACTIVO' END,
    (d.n % 4 <> 0)
FROM datos d
JOIN distritos dis ON dis.nombre = d.distrito
WHERE NOT EXISTS (
    SELECT 1
    FROM trabajadores t
    WHERE t.numero_documento = (70000100 + d.n)::varchar(20)
);

-- ---------------------------------------------------------------------
-- 2. PERIODOS HISTORICOS Y ACTUALES
--    Se conservan los periodos que ya existen en tu base de datos.
-- ---------------------------------------------------------------------

INSERT INTO periodos_rendimiento (nombre, fecha_inicio, fecha_fin, campana)
SELECT v.nombre, v.fecha_inicio, v.fecha_fin, v.campana
FROM (VALUES
    ('Campana Arandano 2023', DATE '2023-08-01', DATE '2023-12-31', 'ARANDANO 2023'),
    ('Campana Palta 2024',    DATE '2024-01-01', DATE '2024-06-30', 'PALTA 2024'),
    ('Campana Arandano 2024', DATE '2024-08-01', DATE '2024-12-31', 'ARANDANO 2024'),
    ('Campana Palta 2025',    DATE '2025-01-01', DATE '2025-06-30', 'PALTA 2025'),
    ('Campana Arandano 2026', DATE '2026-08-01', DATE '2026-12-31', 'ARANDANO 2026')
) AS v(nombre, fecha_inicio, fecha_fin, campana)
WHERE NOT EXISTS (
    SELECT 1
    FROM periodos_rendimiento p
    WHERE p.nombre = v.nombre
);

-- ---------------------------------------------------------------------
-- 3. RENDIMIENTO HISTORICO POR TRABAJADOR Y CAMPANA
--
--    Escala de ejemplo:
--      productividad: 0 a 100
--      asistencia:    0 a 100
--      calidad:       0 a 100
--      HPW = 40% productividad + 30% asistencia + 30% calidad
--
--    Los valores se generan de forma deterministica para que cada
--    ejecucion produzca los mismos datos.
--    Se evita insertar nuevamente el mismo trabajador/periodo.
-- ---------------------------------------------------------------------

WITH base AS (
    SELECT
        t.id_trabajador,
        p.id_periodo,
        t.numero_documento,
        p.nombre AS periodo,
        ROW_NUMBER() OVER (
            PARTITION BY p.id_periodo
            ORDER BY t.id_trabajador
        ) AS n,
        CASE
            WHEN p.campana LIKE '%2023%' THEN 1
            WHEN p.campana LIKE '%2024%' THEN 2
            WHEN p.campana LIKE '%2025%' THEN 3
            ELSE 4
        END AS etapa
    FROM trabajadores t
    CROSS JOIN periodos_rendimiento p
    WHERE p.nombre IN (
        'Campana Arandano 2023',
        'Campana Palta 2024',
        'Campana Arandano 2024',
        'Campana Palta 2025',
        'Campana Arandano 2025',
        'Campana Palta 2026',
        'Campana Arandano 2026'
    )
),
metricas AS (
    SELECT
        b.*,
        -- Productividad con variacion amplia para representar perfiles distintos.
        LEAST(100, GREATEST(25,
            38 + ((b.n * 17 + b.etapa * 9) % 58)
            + CASE WHEN b.numero_documento::bigint % 9 = 0 THEN 8 ELSE 0 END
            - CASE WHEN b.numero_documento::bigint % 7 = 0 THEN 12 ELSE 0 END
        ))::numeric AS productividad,
        LEAST(100, GREATEST(45,
            58 + ((b.n * 13 + b.etapa * 7) % 43)
            - CASE WHEN b.numero_documento::bigint % 8 = 0 THEN 18 ELSE 0 END
        ))::numeric AS asistencia,
        LEAST(100, GREATEST(40,
            55 + ((b.n * 19 + b.etapa * 5) % 46)
            - CASE WHEN b.numero_documento::bigint % 10 = 0 THEN 20 ELSE 0 END
        ))::numeric AS calidad,
        LEAST(110, GREATEST(8,
            18 + ((b.n * 11 + b.etapa * 6) % 78)
        ))::integer AS dias
    FROM base b
),
calculado AS (
    SELECT
        m.*,
        ROUND(
            0.40 * m.productividad +
            0.30 * m.asistencia +
            0.30 * m.calidad,
            2
        ) AS score
    FROM metricas m
)
INSERT INTO rendimiento_trabajadores
    (id_trabajador, id_periodo, dias_trabajados,
     puntaje_productividad, porcentaje_asistencia,
     puntaje_calidad, puntaje_hpw, clasificacion_hpw, notas_fuente)
SELECT
    c.id_trabajador,
    c.id_periodo,
    c.dias,
    c.productividad,
    c.asistencia,
    c.calidad,
    c.score,
    CASE WHEN c.score >= 70 THEN 'HPW' ELSE 'NO_HPW' END,
    'Dato sintetico historico para entrenamiento y evaluacion del modelo'
FROM calculado c
WHERE NOT EXISTS (
    SELECT 1
    FROM rendimiento_trabajadores rt
    WHERE rt.id_trabajador = c.id_trabajador
      AND rt.id_periodo = c.id_periodo
);

COMMIT;

-- =====================================================================
-- 4. CONSULTAS DE VERIFICACION
--    Ejecutar despues del COMMIT.
-- =====================================================================

-- Cantidad de trabajadores:
-- SELECT COUNT(*) AS total_trabajadores FROM trabajadores;

-- Trabajadores por periodo:
-- SELECT p.nombre, COUNT(rt.id_rendimiento) AS registros
-- FROM periodos_rendimiento p
-- LEFT JOIN rendimiento_trabajadores rt ON rt.id_periodo = p.id_periodo
-- GROUP BY p.nombre, p.fecha_inicio
-- ORDER BY p.fecha_inicio;

-- Distribucion HPW / NO_HPW por campana:
-- SELECT p.campana, rt.clasificacion_hpw, COUNT(*) AS cantidad
-- FROM rendimiento_trabajadores rt
-- JOIN periodos_rendimiento p ON p.id_periodo = rt.id_periodo
-- GROUP BY p.campana, rt.clasificacion_hpw
-- ORDER BY p.campana, rt.clasificacion_hpw;

-- Evolucion del rendimiento por trabajador:
-- SELECT t.numero_documento, t.nombres, t.apellidos,
--        p.campana, rt.puntaje_hpw, rt.clasificacion_hpw
-- FROM rendimiento_trabajadores rt
-- JOIN trabajadores t ON t.id_trabajador = rt.id_trabajador
-- JOIN periodos_rendimiento p ON p.id_periodo = rt.id_periodo
-- ORDER BY t.numero_documento, p.fecha_inicio;

-- Comprobar que no haya duplicados trabajador-periodo:
-- SELECT id_trabajador, id_periodo, COUNT(*)
-- FROM rendimiento_trabajadores
-- GROUP BY id_trabajador, id_periodo
-- HAVING COUNT(*) > 1;


-- 04_satisfaccion_trabajadores_agrovision.sql
-- Complemento PostgreSQL para Agrovision. Datos 100% sinteticos.
-- Ejecutar despues de cargar trabajadores y periodos_rendimiento.
-- No elimina ni reemplaza registros existentes.

BEGIN;

CREATE TABLE IF NOT EXISTS dimensiones_satisfaccion (
    id_dimension BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(40) NOT NULL UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO dimensiones_satisfaccion (codigo,nombre,descripcion) VALUES
('REMUNERACION','Remuneracion y pagos','Sueldo, puntualidad de pago, descuentos e incentivos.'),
('TRATO_LABORAL','Trato laboral','Respeto, trato justo y comunicacion de supervisores.'),
('AMBIENTE_LABORAL','Ambiente laboral','Clima de trabajo, compañerismo y respeto.'),
('SERVICIOS_HIGIENICOS','Servicios higienicos y baños','Limpieza, disponibilidad y mantenimiento de baños.'),
('ALIMENTACION','Alimentacion','Calidad, higiene y disponibilidad de alimentos.'),
('TRANSPORTE','Transporte de personal','Puntualidad, seguridad y comodidad del traslado.'),
('SEGURIDAD','Seguridad y salud en el trabajo','EPP, capacitacion y prevencion de riesgos.'),
('JORNADA','Jornada y descansos','Horarios, pausas, descansos y turnos.'),
('SERVICIOS_BASICOS','Agua y servicios basicos','Agua potable, hidratacion y zonas de descanso.'),
('SUPERVISION','Organizacion y supervision','Claridad de instrucciones y organizacion de labores.')
ON CONFLICT (codigo) DO NOTHING;

CREATE TABLE IF NOT EXISTS encuestas_satisfaccion (
    id_encuesta BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trabajador BIGINT NOT NULL REFERENCES trabajadores(id_trabajador),
    id_periodo BIGINT NOT NULL REFERENCES periodos_rendimiento(id_periodo),
    fecha_encuesta DATE NOT NULL,
    canal VARCHAR(20) NOT NULL DEFAULT 'PRESENCIAL'
      CHECK (canal IN ('PRESENCIAL','MOVIL','WEB','TELEFONICA')),
    comentario_general TEXT,
    autorizo_uso_datos BOOLEAN NOT NULL DEFAULT TRUE,
    estado VARCHAR(20) NOT NULL DEFAULT 'COMPLETADA'
      CHECK (estado IN ('BORRADOR','COMPLETADA','ANULADA')),
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_encuesta_trabajador_periodo UNIQUE(id_trabajador,id_periodo)
);

CREATE INDEX IF NOT EXISTS idx_encuestas_periodo ON encuestas_satisfaccion(id_periodo);
CREATE INDEX IF NOT EXISTS idx_encuestas_trabajador ON encuestas_satisfaccion(id_trabajador);

CREATE TABLE IF NOT EXISTS respuestas_satisfaccion (
    id_respuesta BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encuesta BIGINT NOT NULL REFERENCES encuestas_satisfaccion(id_encuesta) ON DELETE CASCADE,
    id_dimension BIGINT NOT NULL REFERENCES dimensiones_satisfaccion(id_dimension),
    calificacion SMALLINT NOT NULL CHECK(calificacion BETWEEN 1 AND 5),
    comentario TEXT,
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_respuesta_encuesta_dimension UNIQUE(id_encuesta,id_dimension)
);

CREATE INDEX IF NOT EXISTS idx_respuestas_dimension ON respuestas_satisfaccion(id_dimension);
CREATE INDEX IF NOT EXISTS idx_respuestas_calificacion ON respuestas_satisfaccion(calificacion);

CREATE TABLE IF NOT EXISTS seguimiento_satisfaccion (
    id_seguimiento BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_respuesta BIGINT NOT NULL REFERENCES respuestas_satisfaccion(id_respuesta) ON DELETE CASCADE,
    area_responsable VARCHAR(100) NOT NULL,
    prioridad VARCHAR(15) NOT NULL DEFAULT 'MEDIA'
      CHECK(prioridad IN ('BAJA','MEDIA','ALTA','CRITICA')),
    problema_identificado TEXT NOT NULL,
    accion_mejora TEXT,
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
      CHECK(estado IN ('PENDIENTE','EN_PROCESO','ATENDIDO','CERRADO')),
    fecha_compromiso DATE,
    fecha_cierre DATE,
    observaciones TEXT,
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_seguimiento_respuesta UNIQUE(id_respuesta)
);

CREATE INDEX IF NOT EXISTS idx_seguimiento_estado ON seguimiento_satisfaccion(estado);

-- Una encuesta por trabajador y periodo de campaña disponible.
-- Incluye campañas historicas y 2026 presentes en periodos_rendimiento.
INSERT INTO encuestas_satisfaccion
(id_trabajador,id_periodo,fecha_encuesta,canal,comentario_general,autorizo_uso_datos,estado)
SELECT t.id_trabajador,p.id_periodo,
       p.fecha_inicio + mod(t.id_trabajador,(p.fecha_fin-p.fecha_inicio)+1)::integer,
       (ARRAY['PRESENCIAL','MOVIL','WEB','TELEFONICA'])[
          mod(t.id_trabajador+p.id_periodo,4)::integer+1],
       (ARRAY[
        'Solicita mejorar la puntualidad de los pagos y la comunicacion de turnos.',
        'Se siente conforme con la campaña, aunque considera necesario mejorar los servicios.',
        'Indica que el trato del personal encargado puede mejorar.',
        'Considera positivo el ambiente de trabajo y el compañerismo.',
        'Solicita mayor mantenimiento de baños y zonas de descanso.',
        'Manifiesta conformidad general con las condiciones de trabajo.',
        'Solicita mejorar la organizacion del transporte y los horarios.',
        'Considera importante reforzar la seguridad y la entrega de implementos.'
       ])[mod(t.id_trabajador+p.id_periodo,8)::integer+1],
       TRUE,'COMPLETADA'
FROM trabajadores t
CROSS JOIN periodos_rendimiento p
WHERE p.fecha_inicio IS NOT NULL AND p.fecha_fin>=p.fecha_inicio
ON CONFLICT(id_trabajador,id_periodo) DO NOTHING;

-- Diez respuestas por encuesta, escala 1 (muy insatisfecho) a 5 (muy satisfecho).
WITH base AS (
 SELECT e.id_encuesta,e.id_trabajador,e.id_periodo,d.id_dimension,d.codigo,d.nombre,
        (1+mod(abs(e.id_trabajador*7+e.id_periodo*3+d.id_dimension*5),5))::smallint nota
 FROM encuestas_satisfaccion e
 CROSS JOIN dimensiones_satisfaccion d
 WHERE e.estado='COMPLETADA' AND d.activa
),
texto AS (
 SELECT b.*,
 CASE
 WHEN nota<=2 THEN CASE codigo
  WHEN 'REMUNERACION' THEN 'No esta conforme con el pago y solicita mayor claridad sobre descuentos e incentivos.'
  WHEN 'TRATO_LABORAL' THEN 'Reporta situaciones de trato poco respetuoso y solicita mejor comunicacion.'
  WHEN 'AMBIENTE_LABORAL' THEN 'Percibe dificultades de compañerismo y coordinacion durante la jornada.'
  WHEN 'SERVICIOS_HIGIENICOS' THEN 'Reporta falta de limpieza, mantenimiento o disponibilidad suficiente de baños.'
  WHEN 'ALIMENTACION' THEN 'Solicita mejorar la calidad, cantidad o higiene de los alimentos.'
  WHEN 'TRANSPORTE' THEN 'Reporta demoras, incomodidad o problemas de organizacion en el transporte.'
  WHEN 'SEGURIDAD' THEN 'Solicita mejores implementos de proteccion y mayor prevencion de riesgos.'
  WHEN 'JORNADA' THEN 'Considera que los horarios y descansos necesitan mejor organizacion.'
  WHEN 'SERVICIOS_BASICOS' THEN 'Reporta dificultades para acceder a agua potable o zonas de descanso.'
  ELSE 'Solicita instrucciones mas claras y mejor organizacion de la supervision.' END
 WHEN nota=3 THEN CASE codigo
  WHEN 'REMUNERACION' THEN 'El pago es aceptable, pero espera mayor claridad sobre incentivos y descuentos.'
  WHEN 'TRATO_LABORAL' THEN 'El trato es regular, aunque algunas situaciones podrian mejorar.'
  WHEN 'AMBIENTE_LABORAL' THEN 'El ambiente es aceptable, pero la coordinacion puede mejorar.'
  WHEN 'SERVICIOS_HIGIENICOS' THEN 'Los baños cumplen parcialmente y requieren mantenimiento mas frecuente.'
  WHEN 'ALIMENTACION' THEN 'La alimentacion es regular y podria mejorar en variedad y calidad.'
  WHEN 'TRANSPORTE' THEN 'El transporte es aceptable, aunque presenta algunas demoras.'
  WHEN 'SEGURIDAD' THEN 'Conoce las medidas de seguridad, pero solicita reforzar algunas practicas.'
  WHEN 'JORNADA' THEN 'La jornada es manejable, aunque los descansos podrian organizarse mejor.'
  WHEN 'SERVICIOS_BASICOS' THEN 'Los servicios basicos estan disponibles, pero no siempre son suficientes.'
  ELSE 'La supervision es regular, aunque se necesita comunicar mejor las indicaciones.' END
 ELSE CASE codigo
  WHEN 'REMUNERACION' THEN 'Esta conforme con el pago recibido y la informacion proporcionada.'
  WHEN 'TRATO_LABORAL' THEN 'Indica que recibe un trato respetuoso por parte de los encargados.'
  WHEN 'AMBIENTE_LABORAL' THEN 'Se siente comodo con sus compañeros y el ambiente de trabajo.'
  WHEN 'SERVICIOS_HIGIENICOS' THEN 'Considera adecuados la limpieza y disponibilidad de los servicios higienicos.'
  WHEN 'ALIMENTACION' THEN 'Esta conforme con la alimentacion proporcionada.'
  WHEN 'TRANSPORTE' THEN 'Considera que el traslado es organizado y adecuado.'
  WHEN 'SEGURIDAD' THEN 'Se siente protegido y considera adecuadas las medidas de seguridad.'
  WHEN 'JORNADA' THEN 'Esta conforme con los horarios y descansos establecidos.'
  WHEN 'SERVICIOS_BASICOS' THEN 'Considera adecuados el acceso al agua y los espacios de descanso.'
  ELSE 'Esta conforme con la organizacion y comunicacion de los supervisores.' END
 END AS comentario
 FROM base b
)
INSERT INTO respuestas_satisfaccion(id_encuesta,id_dimension,calificacion,comentario)
SELECT id_encuesta,id_dimension,nota,comentario FROM texto
ON CONFLICT(id_encuesta,id_dimension) DO NOTHING;

-- Crear seguimiento para calificaciones 1 y 2.
INSERT INTO seguimiento_satisfaccion
(id_respuesta,area_responsable,prioridad,problema_identificado,accion_mejora,estado,fecha_compromiso,observaciones)
SELECT r.id_respuesta,
 CASE d.codigo
  WHEN 'REMUNERACION' THEN 'Gestion Humana / Planillas'
  WHEN 'TRATO_LABORAL' THEN 'Gestion Humana'
  WHEN 'AMBIENTE_LABORAL' THEN 'Gestion Humana'
  WHEN 'SERVICIOS_HIGIENICOS' THEN 'Servicios Generales'
  WHEN 'ALIMENTACION' THEN 'Servicios Generales'
  WHEN 'TRANSPORTE' THEN 'Logistica / Transporte'
  WHEN 'SEGURIDAD' THEN 'Seguridad y Salud en el Trabajo'
  WHEN 'JORNADA' THEN 'Operaciones / Gestion Humana'
  WHEN 'SERVICIOS_BASICOS' THEN 'Servicios Generales'
  ELSE 'Operaciones' END,
 CASE WHEN r.calificacion=1 THEN 'ALTA' ELSE 'MEDIA' END,
 r.comentario,
 CASE d.codigo
  WHEN 'REMUNERACION' THEN 'Revisar conceptos de pago, descuentos y comunicacion de remuneraciones.'
  WHEN 'TRATO_LABORAL' THEN 'Reforzar pautas de trato respetuoso y canal de reporte.'
  WHEN 'AMBIENTE_LABORAL' THEN 'Evaluar acciones de integracion y mejora del clima laboral.'
  WHEN 'SERVICIOS_HIGIENICOS' THEN 'Programar inspeccion y limpieza de servicios higienicos.'
  WHEN 'ALIMENTACION' THEN 'Verificar calidad, higiene y condiciones del servicio de alimentacion.'
  WHEN 'TRANSPORTE' THEN 'Revisar puntualidad, capacidad y condiciones del transporte.'
  WHEN 'SEGURIDAD' THEN 'Inspeccionar EPP, riesgos y medidas preventivas.'
  WHEN 'JORNADA' THEN 'Revisar horarios, pausas y comunicacion de turnos.'
  WHEN 'SERVICIOS_BASICOS' THEN 'Verificar disponibilidad de agua y espacios de descanso.'
  ELSE 'Revisar comunicacion, instrucciones y organizacion de la supervision.' END,
 'PENDIENTE',CURRENT_DATE+15,
 'Seguimiento sintetico de prueba; requiere validacion del area responsable.'
FROM respuestas_satisfaccion r
JOIN dimensiones_satisfaccion d ON d.id_dimension=r.id_dimension
WHERE r.calificacion<=2
ON CONFLICT(id_respuesta) DO NOTHING;

COMMIT;

-- CONSULTAS DE VERIFICACION

-- Encuestas por campaña:
-- SELECT p.campana,COUNT(*) total
-- FROM encuestas_satisfaccion e JOIN periodos_rendimiento p USING(id_periodo)
-- GROUP BY p.campana ORDER BY p.campana;

-- Promedio por dimension y campaña:
-- SELECT p.campana,d.nombre,ROUND(AVG(r.calificacion),2) promedio,COUNT(*) respuestas
-- FROM respuestas_satisfaccion r
-- JOIN encuestas_satisfaccion e USING(id_encuesta)
-- JOIN periodos_rendimiento p USING(id_periodo)
-- JOIN dimensiones_satisfaccion d USING(id_dimension)
-- GROUP BY p.campana,d.nombre ORDER BY p.campana,d.nombre;

-- Comentarios negativos:
-- SELECT p.campana,t.numero_documento,t.nombres,t.apellidos,d.nombre,
--        r.calificacion,r.comentario
-- FROM respuestas_satisfaccion r
-- JOIN encuestas_satisfaccion e USING(id_encuesta)
-- JOIN trabajadores t USING(id_trabajador)
-- JOIN periodos_rendimiento p USING(id_periodo)
-- JOIN dimensiones_satisfaccion d USING(id_dimension)
-- WHERE r.calificacion<=2 ORDER BY p.campana,r.calificacion;

-- Relacion satisfaccion-rendimiento:
-- SELECT t.numero_documento,p.campana,ROUND(AVG(r.calificacion),2) satisfaccion,
--        rt.puntaje_hpw,rt.clasificacion_hpw,rt.porcentaje_asistencia
-- FROM encuestas_satisfaccion e
-- JOIN trabajadores t USING(id_trabajador)
-- JOIN periodos_rendimiento p USING(id_periodo)
-- JOIN respuestas_satisfaccion r USING(id_encuesta)
-- LEFT JOIN rendimiento_trabajadores rt
--   ON rt.id_trabajador=e.id_trabajador AND rt.id_periodo=e.id_periodo
-- GROUP BY t.numero_documento,p.campana,rt.puntaje_hpw,rt.clasificacion_hpw,rt.porcentaje_asistencia;

-- Seguimientos pendientes:
-- SELECT * FROM seguimiento_satisfaccion WHERE estado IN ('PENDIENTE','EN_PROCESO')
-- ORDER BY prioridad DESC,fecha_compromiso;
