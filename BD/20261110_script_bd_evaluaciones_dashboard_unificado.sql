-- ============================================================
-- BBF SisAdmin - Script Unificado Base de Datos
-- Modulo: Evaluaciones Semanales + Dashboard Ejecutivo + KPIs
--         de Talento Humano + Alertas Unificadas de Contratacion
-- Archivo: BD/20261110_script_bd_evaluaciones_dashboard_unificado.sql
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Fecha: 2026-11-10
--
-- NOTAS DE IDEMPOTENCIA Y TRANSACCIONALIDAD
-- ------------------------------------------
--  * El script es RE-EJECUTABLE: DDL con CREATE TABLE IF NOT EXISTS,
--    vistas con CREATE OR REPLACE, SPs con DROP PROCEDURE IF EXISTS,
--    indices con creacion condicional via information_schema, y DML
--    con INSERT IGNORE / INSERT ... ON DUPLICATE KEY UPDATE.
--  * MySQL/MariaDB NO soporta transacciones sobre DDL: cada CREATE/ALTER
--    confirma implicitamente. Por eso el script envuelve SOLO el bloque
--    DML (seeds, permisos) en START TRANSACTION ... COMMIT.
--  * FOREIGN_KEY_CHECKS se desactiva al inicio y se restaura al final.
--    Si el script falla en medio, vuelva a ejecutarlo: no quedan
--    objetos a medio crear que impidan re-correrlo.
--  * Las tablas del modulo de Evaluaciones NO se recrean (CREATE IF NOT
--    EXISTS) para no destruir datos existentes. Para un rebuild limpio
--    use BD/20261028_evaluaciones_modulo.sql en ventana de mantenimiento.
--  * Nombres de columnas de salida de los SPs se conservan en MAYUSCULA
--    (el backend Laravel los normaliza a minusculas con
--    array_change_key_case): NO renombrar sin ajustar Back/Front.
-- ============================================================

SET NAMES utf8mb4;
SET SESSION sql_mode = 'NO_AUTO_VALUE_ON_ZERO';
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================
-- 1. ESTRUCTURA DDL
-- ============================================================

-- 1.1  CATALOGO DE LABORES AGRICOLAS (10 labores parametrizables)
CREATE TABLE IF NOT EXISTS `bbf_evaluacion_labores` (
  `ID_EVALUACION_LABOR` int(11) NOT NULL AUTO_INCREMENT,
  `CODIGO` varchar(50) NOT NULL,
  `NOMBRE` varchar(150) NOT NULL,
  `DESCRIPCION` varchar(500) DEFAULT NULL,
  `PONDERACION_MAXIMA_DEFAULT` decimal(10,2) NOT NULL DEFAULT 1000.00,
  `ORDEN` int(11) NOT NULL DEFAULT 0,
  `ACTIVO` tinyint(1) NOT NULL DEFAULT 1,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_EVALUACION_LABOR`),
  UNIQUE KEY `UQ_BBF_EVAL_LABORES_CODIGO` (`CODIGO`),
  UNIQUE KEY `UQ_BBF_EVAL_LABORES_NOMBRE` (`NOMBRE`),
  KEY `IDX_BBF_EVAL_LABORES_ACTIVO_ORDEN` (`ACTIVO`,`ORDEN`),
  CONSTRAINT `CK_BBF_EVAL_LABORES_PONDERACION` CHECK (`PONDERACION_MAXIMA_DEFAULT` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.2  CABECERA DE EVALUACION SEMANAL
CREATE TABLE IF NOT EXISTS `bbf_evaluaciones` (
  `ID_EVALUACION` int(11) NOT NULL AUTO_INCREMENT,
  `ANIO` smallint(6) NOT NULL,
  `NUMERO_SEMANA` int(11) NOT NULL,
  `NOMBRE_SEMANA` varchar(100) DEFAULT NULL,
  `FECHA_INICIO` date NOT NULL,
  `FECHA_FIN` date DEFAULT NULL,
  `ESTADO` enum('BORRADOR','EN_PROCESO','COMPLETADA','CERRADA') NOT NULL DEFAULT 'BORRADOR',
  `OBSERVACIONES` text DEFAULT NULL,
  `ID_USUARIO_CREA` int(11) NOT NULL,
  `ID_USUARIO_CIERRE` int(11) DEFAULT NULL,
  `FECHA_CIERRE` datetime DEFAULT NULL,
  `ELIMINADO` tinyint(1) NOT NULL DEFAULT 0,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_EVALUACION`),
  UNIQUE KEY `UQ_BBF_EVALUACIONES_ANIO_SEMANA` (`ANIO`,`NUMERO_SEMANA`),
  KEY `IDX_BBF_EVALUACIONES_ESTADO_FECHA` (`ESTADO`,`FECHA_INICIO`),
  KEY `FK_BBF_EVALUACIONES_USUARIO_CREA` (`ID_USUARIO_CREA`),
  KEY `FK_BBF_EVALUACIONES_USUARIO_CIERRE` (`ID_USUARIO_CIERRE`),
  CONSTRAINT `FK_BBF_EVALUACIONES_USUARIO_CREA` FOREIGN KEY (`ID_USUARIO_CREA`) REFERENCES `bbf_usuarios` (`ID_USUARIO`),
  CONSTRAINT `FK_BBF_EVALUACIONES_USUARIO_CIERRE` FOREIGN KEY (`ID_USUARIO_CIERRE`) REFERENCES `bbf_usuarios` (`ID_USUARIO`),
  CONSTRAINT `CK_BBF_EVALUACIONES_FECHAS` CHECK (`FECHA_FIN` IS NULL OR `FECHA_FIN` >= `FECHA_INICIO`),
  CONSTRAINT `CK_BBF_EVALUACIONES_SEMANA` CHECK (`NUMERO_SEMANA` BETWEEN 1 AND 53)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.2.1  Garantizar columna ELIMINADO en despliegues antiguos de bbf_evaluaciones
--         (CREATE TABLE IF NOT EXISTS no altera tablas ya existentes).
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME   = 'bbf_evaluaciones'
    AND COLUMN_NAME  = 'ELIMINADO'
);
SET @ddl_col := IF(@col_exists = 0,
  'ALTER TABLE `bbf_evaluaciones` ADD COLUMN `ELIMINADO` tinyint(1) NOT NULL DEFAULT 0 AFTER `FECHA_CIERRE`',
  'SELECT 1');
PREPARE stmt_col FROM @ddl_col; EXECUTE stmt_col; DEALLOCATE PREPARE stmt_col;

-- 1.3  EMPLEADOS ASIGNADOS A LA EVALUACION SEMANAL
CREATE TABLE IF NOT EXISTS `bbf_evaluacion_empleados` (
  `ID_EVALUACION_EMPLEADO` bigint(20) NOT NULL AUTO_INCREMENT,
  `ID_EVALUACION` int(11) NOT NULL,
  `ID_EMPLEADO` int(11) NOT NULL,
  `ESTADO_EVALUACION` enum('PENDIENTE','EN_PROCESO','EVALUADA','NO_APLICA') NOT NULL DEFAULT 'PENDIENTE',
  `OBSERVACIONES` text DEFAULT NULL,
  `ID_REGISTRADO_POR` int(11) NOT NULL,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_EVALUACION_EMPLEADO`),
  UNIQUE KEY `UQ_BBF_EVAL_EMPLEADO` (`ID_EVALUACION`,`ID_EMPLEADO`),
  KEY `IDX_BBF_EVAL_EMPLEADOS_EVAL` (`ID_EVALUACION`,`ESTADO_EVALUACION`),
  KEY `FK_BBF_EVAL_EMPLEADOS_EMPLEADO` (`ID_EMPLEADO`),
  KEY `FK_BBF_EVAL_EMPLEADOS_REGISTRADO` (`ID_REGISTRADO_POR`),
  CONSTRAINT `FK_BBF_EVAL_EMPLEADOS_EVALUACION` FOREIGN KEY (`ID_EVALUACION`) REFERENCES `bbf_evaluaciones` (`ID_EVALUACION`) ON DELETE CASCADE,
  CONSTRAINT `FK_BBF_EVAL_EMPLEADOS_EMPLEADO` FOREIGN KEY (`ID_EMPLEADO`) REFERENCES `bbf_empleados` (`ID_EMPLEADO`) ON DELETE RESTRICT,
  CONSTRAINT `FK_BBF_EVAL_EMPLEADOS_REGISTRADO` FOREIGN KEY (`ID_REGISTRADO_POR`) REFERENCES `bbf_usuarios` (`ID_USUARIO`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.4  CALIFICACIONES / PUNTUACIONES POR EMPLEADO Y LABOR
CREATE TABLE IF NOT EXISTS `bbf_evaluacion_detalles` (
  `ID_EVALUACION_DETALLE` bigint(20) NOT NULL AUTO_INCREMENT,
  `ID_EVALUACION_EMPLEADO` bigint(20) NOT NULL,
  `ID_EVALUACION_LABOR` int(11) NOT NULL,
  `VALOR_OBTENIDO` decimal(14,2) NOT NULL DEFAULT 0.00,
  `VALOR_MAXIMO` decimal(10,2) DEFAULT NULL,
  `OBSERVACIONES` varchar(500) DEFAULT NULL,
  `ID_EVALUADO_POR` int(11) NOT NULL,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_EVALUACION_DETALLE`),
  UNIQUE KEY `UQ_BBF_EVAL_DETALLE` (`ID_EVALUACION_EMPLEADO`,`ID_EVALUACION_LABOR`),
  KEY `IDX_BBF_EVAL_DETALLE_LABOR` (`ID_EVALUACION_LABOR`),
  KEY `FK_BBF_EVAL_DETALLE_EVALUADO` (`ID_EVALUADO_POR`),
  CONSTRAINT `FK_BBF_EVAL_DETALLE_EMPLEADO` FOREIGN KEY (`ID_EVALUACION_EMPLEADO`) REFERENCES `bbf_evaluacion_empleados` (`ID_EVALUACION_EMPLEADO`) ON DELETE CASCADE,
  CONSTRAINT `FK_BBF_EVAL_DETALLE_LABOR` FOREIGN KEY (`ID_EVALUACION_LABOR`) REFERENCES `bbf_evaluacion_labores` (`ID_EVALUACION_LABOR`) ON DELETE RESTRICT,
  CONSTRAINT `FK_BBF_EVAL_DETALLE_EVALUADO` FOREIGN KEY (`ID_EVALUADO_POR`) REFERENCES `bbf_usuarios` (`ID_USUARIO`),
  CONSTRAINT `CK_BBF_EVAL_DETALLE_VALORES` CHECK (`VALOR_OBTENIDO` >= 0 AND (`VALOR_MAXIMO` IS NULL OR `VALOR_MAXIMO` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1.5  METAS DE CAMAS POR LABOR / EVALUACION (Meta base por defecto: 1,168 camas)
CREATE TABLE IF NOT EXISTS `bbf_evaluacion_metas_finca` (
  `ID_EVALUACION_META` int(11) NOT NULL AUTO_INCREMENT,
  `ID_EVALUACION` int(11) NOT NULL,
  `ID_EVALUACION_LABOR` int(11) NOT NULL,
  `META_CAMAS` decimal(14,2) NOT NULL,
  `OBSERVACIONES` varchar(500) DEFAULT NULL,
  `ID_REGISTRADO_POR` int(11) NOT NULL,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_EVALUACION_META`),
  UNIQUE KEY `UQ_BBF_EVAL_META` (`ID_EVALUACION`,`ID_EVALUACION_LABOR`),
  KEY `FK_BBF_EVAL_META_LABOR` (`ID_EVALUACION_LABOR`),
  KEY `FK_BBF_EVAL_META_REGISTRADO` (`ID_REGISTRADO_POR`),
  CONSTRAINT `FK_BBF_EVAL_META_EVALUACION` FOREIGN KEY (`ID_EVALUACION`) REFERENCES `bbf_evaluaciones` (`ID_EVALUACION`) ON DELETE CASCADE,
  CONSTRAINT `FK_BBF_EVAL_META_LABOR` FOREIGN KEY (`ID_EVALUACION_LABOR`) REFERENCES `bbf_evaluacion_labores` (`ID_EVALUACION_LABOR`) ON DELETE RESTRICT,
  CONSTRAINT `FK_BBF_EVAL_META_REGISTRADO` FOREIGN KEY (`ID_REGISTRADO_POR`) REFERENCES `bbf_usuarios` (`ID_USUARIO`),
  CONSTRAINT `CK_BBF_EVAL_META_CAMAS` CHECK (`META_CAMAS` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. VISTAS
-- ============================================================

-- 2.1  Total semana por empleado con regla de calificacion de 5 niveles
DROP VIEW IF EXISTS `vw_bbf_evaluacion_totales_empleado`;
CREATE VIEW `vw_bbf_evaluacion_totales_empleado` AS
SELECT
  `ee`.`ID_EVALUACION`               AS `ID_EVALUACION`,
  `ee`.`ID_EVALUACION_EMPLEADO`      AS `ID_EVALUACION_EMPLEADO`,
  `ee`.`ID_EMPLEADO`                 AS `ID_EMPLEADO`,
  `e`.`NUMERO_DOCUMENTO`             AS `NUMERO_DOCUMENTO`,
  CONCAT_WS(' ', `e`.`NOMBRES`, `e`.`APELLIDOS`) AS `EMPLEADO`,
  COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) AS `TOTAL_SEMANA`,
  COUNT(`ed`.`ID_EVALUACION_DETALLE`)     AS `TOTAL_LABORES_REGISTRADAS`,
  CASE
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) = 0    THEN ''
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) >= 500 THEN 'EXCELENTE'
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) > 400  THEN '100'
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) <= 250 THEN 'LLAMADO DE ATENCION'
    ELSE 'FALTA'                                          -- 251 - 400
  END AS `ESTADO_SEMANA`,
  CASE
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) = 0    THEN ''
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) >= 500 THEN 'EXCELENTE'
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) > 400  THEN '100'
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) <= 250 THEN 'LLAMADO DE ATENCION'
    ELSE 'FALTA'                                          -- 251 - 400
  END AS `ESTADO`,
  CASE
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) = 0    THEN ''
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) >= 500 THEN 'EXCELENTE'
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) > 400  THEN '100'
    WHEN COALESCE(SUM(`ed`.`VALOR_OBTENIDO`), 0) <= 250 THEN 'LLAMADO DE ATENCION'
    ELSE 'FALTA'                                          -- 251 - 400
  END AS `ESTADO_TOTAL_SEMANA`
FROM `bbf_evaluacion_empleados` `ee`
INNER JOIN `bbf_empleados` `e` ON `e`.`ID_EMPLEADO` = `ee`.`ID_EMPLEADO`
LEFT JOIN `bbf_evaluacion_detalles` `ed` ON `ed`.`ID_EVALUACION_EMPLEADO` = `ee`.`ID_EVALUACION_EMPLEADO`
GROUP BY `ee`.`ID_EVALUACION`, `ee`.`ID_EVALUACION_EMPLEADO`, `ee`.`ID_EMPLEADO`,
         `e`.`NUMERO_DOCUMENTO`, `e`.`NOMBRES`, `e`.`APELLIDOS`;

-- ============================================================
-- 3. INDEXES & PERMISOS DML (+ SEEDS)
-- ============================================================
START TRANSACTION;

-- 3.1  Seed idempotente del catalogo de 10 labores agricolas.
--      REPORTE_FITO queda registrado como 'Manejo de Camas'.
INSERT IGNORE INTO `bbf_evaluacion_labores`
  (`CODIGO`,`NOMBRE`,`DESCRIPCION`,`PONDERACION_MAXIMA_DEFAULT`,`ORDEN`,`ACTIVO`) VALUES
('DESBOTONE','Desbotone','Labor de desbotone',1000.00,1,1),
('GUIADA_TALLOS','Guiada de Tallos','Labor de guiada de tallos',1000.00,2,1),
('PROGRAMACIONES','Programaciones','Labor de programaciones',1000.00,3,1),
('PINCH_BASALES','Pinch Basales','Labor de pinch basales',1000.00,4,1),
('DESCHUPONE','Deschupone','Labor de deschupone',1000.00,5,1),
('DESHIERBE','Deshierbe','Labor de deshierbe',1000.00,6,1),
('PALO_SECO','Palo Seco','Labor de palo seco',1000.00,7,1),
('BARRIDA','Barrida','Labor de barrida',1000.00,8,1),
('ENMALLE','Enmalle','Labor de enmalle',1000.00,9,1),
('REPORTE_FITO','Manejo de Camas','Labor de manejo de camas',1000.00,10,1);

-- 3.1.1  Asegurar renombrado en instalaciones ya desplegadas:
--        'Reporte Fito' / 'Reportes Fitosanitarios' -> 'Manejo de Camas'
--        El WHERE usa LOWER(NOMBRE) (columna sin indice); se desactiva
--        puntualmente sql_safe_updates para que MySQL Workbench no rechace
--        el statement (Error 1175). Se restaura al valor previo al terminar.
--        La segunda sentencia solo renombra filas legacy si 'Manejo de Camas'
--        esta libre (UQ_BBF_EVAL_LABORES_NOMBRE): evita Error 1062.
SET @safe_updates_prev := @@SESSION.sql_safe_updates;
SET SESSION sql_safe_updates = 0;

-- 3.1.1a  Fila oficial del catalogo (siempre existe tras 3.1)
UPDATE `bbf_evaluacion_labores`
SET `NOMBRE` = 'Manejo de Camas',
    `DESCRIPCION` = 'Labor de manejo de camas',
    `UPDATED_AT` = CURRENT_TIMESTAMP()
WHERE `CODIGO` = 'REPORTE_FITO';

-- 3.1.1b  Filas legacy con NOMBRE alterno (sin CODIGO oficial), solo si el
--         nombre destino esta libre; si ya esta ocupado, se dejan intactas
--         (son datos duplicados que requieren consolidacion manual).
UPDATE `bbf_evaluacion_labores`
SET `NOMBRE` = 'Manejo de Camas',
    `DESCRIPCION` = 'Labor de manejo de camas',
    `UPDATED_AT` = CURRENT_TIMESTAMP()
WHERE (LOWER(`NOMBRE`) LIKE '%reporte%fito%' OR LOWER(`NOMBRE`) LIKE '%fitosanitario%')
  AND `CODIGO` <> 'REPORTE_FITO'
  AND NOT EXISTS (
      SELECT 1 FROM (
          SELECT `ID_EVALUACION_LABOR` FROM `bbf_evaluacion_labores` WHERE `NOMBRE` = 'Manejo de Camas'
      ) AS `nombre_ocupado`
  );

SET SESSION sql_safe_updates = @safe_updates_prev;

-- 3.2  Permisos del sistema (INSERT IGNORE por CODIGO unico)
INSERT IGNORE INTO `bbf_permisos` (`CODIGO`,`NOMBRE`,`DESCRIPCION`,`MODULO`,`ACTIVO`) VALUES
('DASHBOARD_EVALUACION_ULTIMA_VER', 'Ver ultima evaluacion en dashboard', 'Ver la ultima evaluacion semanal en construccion en el dashboard ejecutivo.', 'DASHBOARD', 1),
('EMPLEADOS_KPI_VER',               'Ver KPI Empleados',                  'Ver la tasa de rotacion a 3 meses y el desglose demografico de trabajadores activos.', 'EMPLEADOS', 1);

-- 3.3  Asociar permisos al rol ADMINISTRADOR (SUPER_ADMIN / Administrador)
--      bbf_rol_permisos tiene UNIQUE (ID_ROL, ID_PERMISO) -> INSERT IGNORE es idempotente.
INSERT IGNORE INTO `bbf_rol_permisos` (`ID_ROL`, `ID_PERMISO`)
SELECT r.`ID_ROL`, p.`ID_PERMISO`
FROM `bbf_roles` r
JOIN `bbf_permisos` p
  ON p.`CODIGO` IN ('DASHBOARD_EVALUACION_ULTIMA_VER', 'EMPLEADOS_KPI_VER')
WHERE UPPER(r.`NOMBRE`) IN ('SUPER_ADMIN', 'ADMINISTRADOR')
  AND IFNULL(r.`ELIMINADO`, 0) = 0;

COMMIT;

-- 3.4  Indices de rendimiento DDL (creacion condicional, compatible MySQL/MariaDB)
--      IDX_BBF_EMP_ACTIVO_FECHAS  -> consulta de headcount activo del KPI
SET @idx_sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `bbf_empleados` ADD KEY `IDX_BBF_EMP_ACTIVO_FECHAS` (`ESTADO_EMPLEADO`,`FECHA_INGRESO`,`FECHA_RETIRO`)',
    'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_empleados' AND INDEX_NAME = 'IDX_BBF_EMP_ACTIVO_FECHAS'
);
PREPARE stmt_idx FROM @idx_sql; EXECUTE stmt_idx; DEALLOCATE PREPARE stmt_idx;

--      IDX_BBF_EMP_RETIRO_FECHA   -> salidas por FECHA_RETIRO en ventana de 3 meses
SET @idx_sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `bbf_empleados` ADD KEY `IDX_BBF_EMP_RETIRO_FECHA` (`FECHA_RETIRO`,`ESTADO_EMPLEADO`)',
    'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_empleados' AND INDEX_NAME = 'IDX_BBF_EMP_RETIRO_FECHA'
);
PREPARE stmt_idx FROM @idx_sql; EXECUTE stmt_idx; DEALLOCATE PREPARE stmt_idx;

--      IDX_BBF_FICHA_GENERO        -> desglose demografico por genero
SET @idx_sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `bbf_empleado_ficha_ingreso` ADD KEY `IDX_BBF_FICHA_GENERO` (`GENERO`)',
    'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_empleado_ficha_ingreso' AND INDEX_NAME = 'IDX_BBF_FICHA_GENERO'
);
PREPARE stmt_idx FROM @idx_sql; EXECUTE stmt_idx; DEALLOCATE PREPARE stmt_idx;

--      IDX_BBF_RETIROS_FECHA_ESTADO -> retiros por fecha y estado del proceso
SET @idx_sql := (
  SELECT IF(COUNT(*) = 0,
    'ALTER TABLE `bbf_retiros_empleado` ADD KEY `IDX_BBF_RETIROS_FECHA_ESTADO` (`FECHA_RETIRO`,`ESTADO`)',
    'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_retiros_empleado' AND INDEX_NAME = 'IDX_BBF_RETIROS_FECHA_ESTADO'
);
PREPARE stmt_idx FROM @idx_sql; EXECUTE stmt_idx; DEALLOCATE PREPARE stmt_idx;

-- ============================================================
-- 4. PROCEDIMIENTOS ALMACENADOS
-- ============================================================

DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_CREAR`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_EMPLEADO_AGREGAR`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_AGREGAR_EMPLEADOS_TODOS`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_REGISTRAR_CALIFICACIONES`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_PANEL_GERENCIAL_OBTENER`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_ELIMINAR`;
DROP PROCEDURE IF EXISTS `SP_BBF_DASHBOARD_ULTIMA_EVALUACION_OBTENER`;
DROP PROCEDURE IF EXISTS `SP_BBF_KPI_ROTACION_Y_DEMOGRAFIA`;
DROP PROCEDURE IF EXISTS `SP_BBF_CONTRATACION_ALERTAS_LISTAR`;

DELIMITER ;;

-- 4.1  Crear evaluacion semanal.
--      P_INICIALIZAR_METAS = 1 inserta las metas de finca por defecto
--      (1168.00 camas) para las 10 labores activas de forma idempotente.
CREATE PROCEDURE `SP_BBF_EVALUACION_CREAR`(
    IN P_NUMERO_SEMANA INT,
    IN P_NOMBRE_SEMANA VARCHAR(100),
    IN P_ANIO SMALLINT,
    IN P_FECHA_INICIO DATE,
    IN P_FECHA_FIN DATE,
    IN P_OBSERVACIONES TEXT,
    IN P_ID_USUARIO INT,
    IN P_INICIALIZAR_METAS TINYINT(1) -- NULL/0 = no inicializar; 1 = metas 1168.00 por labor activa
)
BEGIN
    DECLARE V_ID_EVALUACION INT DEFAULT NULL;

    IF NOT EXISTS (SELECT 1 FROM `bbf_usuarios` WHERE `ID_USUARIO` = P_ID_USUARIO) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El usuario creador no existe.';
    END IF;
    IF P_FECHA_FIN IS NOT NULL AND P_FECHA_FIN < P_FECHA_INICIO THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La fecha fin no puede ser anterior a la fecha inicio.';
    END IF;
    IF P_NUMERO_SEMANA < 1 OR P_NUMERO_SEMANA > 53 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Numero de semana invalido (1-53).';
    END IF;

    INSERT INTO `bbf_evaluaciones` (
        `ANIO`, `NUMERO_SEMANA`, `NOMBRE_SEMANA`, `FECHA_INICIO`, `FECHA_FIN`,
        `OBSERVACIONES`, `ID_USUARIO_CREA`
    ) VALUES (
        P_ANIO, P_NUMERO_SEMANA, NULLIF(TRIM(P_NOMBRE_SEMANA), ''), P_FECHA_INICIO, P_FECHA_FIN,
        NULLIF(TRIM(P_OBSERVACIONES), ''), P_ID_USUARIO
    );

    SET V_ID_EVALUACION = LAST_INSERT_ID();

    IF IFNULL(P_INICIALIZAR_METAS, 0) = 1 THEN
        INSERT IGNORE INTO `bbf_evaluacion_metas_finca`
            (`ID_EVALUACION`, `ID_EVALUACION_LABOR`, `META_CAMAS`, `ID_REGISTRADO_POR`)
        SELECT V_ID_EVALUACION, `ID_EVALUACION_LABOR`, 1168.00, P_ID_USUARIO
        FROM `bbf_evaluacion_labores`
        WHERE `ACTIVO` = 1;
    END IF;

    SELECT * FROM `bbf_evaluaciones` WHERE `ID_EVALUACION` = V_ID_EVALUACION;
END ;;

-- 4.2  Agregar un empleado individual a la evaluacion
CREATE PROCEDURE `SP_BBF_EVALUACION_EMPLEADO_AGREGAR`(
    IN P_ID_EVALUACION INT,
    IN P_ID_EMPLEADO INT,
    IN P_OBSERVACIONES TEXT,
    IN P_ID_USUARIO INT
)
BEGIN
    DECLARE V_ESTADO VARCHAR(20);

    IF NOT EXISTS (SELECT 1 FROM `bbf_empleados` WHERE `ID_EMPLEADO` = P_ID_EMPLEADO AND IFNULL(`ELIMINADO`, 0) = 0) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El empleado no existe o fue eliminado.';
    END IF;

    SELECT `ESTADO` INTO V_ESTADO FROM `bbf_evaluaciones`
    WHERE `ID_EVALUACION` = P_ID_EVALUACION AND IFNULL(`ELIMINADO`, 0) = 0 LIMIT 1;

    IF V_ESTADO IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluacion no existe o fue eliminada.';
    END IF;
    IF V_ESTADO IN ('COMPLETADA','CERRADA') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No se pueden agregar empleados a una evaluacion cerrada/completada.';
    END IF;

    INSERT INTO `bbf_evaluacion_empleados` (`ID_EVALUACION`,`ID_EMPLEADO`,`ESTADO_EVALUACION`,`OBSERVACIONES`,`ID_REGISTRADO_POR`)
    VALUES (P_ID_EVALUACION, P_ID_EMPLEADO, 'PENDIENTE', NULLIF(TRIM(P_OBSERVACIONES), ''), P_ID_USUARIO)
    ON DUPLICATE KEY UPDATE `OBSERVACIONES` = VALUES(`OBSERVACIONES`);

    SELECT `ee`.*, `e`.`NUMERO_DOCUMENTO`, CONCAT_WS(' ', `e`.`NOMBRES`, `e`.`APELLIDOS`) AS `EMPLEADO`, `e`.`ESTADO_EMPLEADO`
    FROM `bbf_evaluacion_empleados` `ee`
    INNER JOIN `bbf_empleados` `e` ON `e`.`ID_EMPLEADO` = `ee`.`ID_EMPLEADO`
    WHERE `ee`.`ID_EVALUACION` = P_ID_EVALUACION AND `ee`.`ID_EMPLEADO` = P_ID_EMPLEADO;
END ;;

-- 4.3  Agregar masivamente todos los colaboradores ACTIVOS (no eliminados),
--      con filtros opcionales de Area y Cargo. Evita duplicados con NOT EXISTS.
CREATE PROCEDURE `SP_BBF_EVALUACION_AGREGAR_EMPLEADOS_TODOS`(
    IN  P_ID_EVALUACION        INT,
    IN  P_ID_USUARIO           INT,
    IN  P_ID_AREA              INT,      -- NULL = todas las areas
    IN  P_ID_CARGO             INT,      -- NULL = todos los cargos
    OUT P_INSERTADOS           INT,
    OUT P_OMITIDOS_DUPLICADOS  INT,
    OUT P_MENSAJE              VARCHAR(500)
)
BEGIN
    DECLARE V_ESTADO VARCHAR(20);

    SELECT `ESTADO` INTO V_ESTADO FROM `bbf_evaluaciones`
    WHERE `ID_EVALUACION` = P_ID_EVALUACION AND IFNULL(`ELIMINADO`, 0) = 0 LIMIT 1;

    IF V_ESTADO IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluacion no existe o fue eliminada.';
    END IF;
    IF V_ESTADO IN ('COMPLETADA','CERRADA') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No se pueden agregar empleados a una evaluacion cerrada/completada.';
    END IF;

    -- Contar duplicados ANTES de insertar (empleados del filtro que ya participan)
    SELECT COUNT(*) INTO P_OMITIDOS_DUPLICADOS
    FROM `bbf_empleados` `E`
    WHERE `E`.`ESTADO_EMPLEADO` = 'ACTIVO'
      AND IFNULL(`E`.`ELIMINADO`, 0) = 0
      AND (P_ID_AREA  IS NULL OR `E`.`ID_AREA`  = P_ID_AREA)
      AND (P_ID_CARGO IS NULL OR `E`.`ID_CARGO` = P_ID_CARGO)
      AND EXISTS (
          SELECT 1 FROM `bbf_evaluacion_empleados` `EE`
          WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION AND `EE`.`ID_EMPLEADO` = `E`.`ID_EMPLEADO`
      );

    INSERT INTO `bbf_evaluacion_empleados` (
        `ID_EVALUACION`, `ID_EMPLEADO`, `ESTADO_EVALUACION`, `OBSERVACIONES`, `ID_REGISTRADO_POR`
    )
    SELECT
        P_ID_EVALUACION,
        `E`.`ID_EMPLEADO`,
        'PENDIENTE',
        CONCAT('Agregado masivo: ', DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')),
        P_ID_USUARIO
    FROM `bbf_empleados` `E`
    WHERE `E`.`ESTADO_EMPLEADO` = 'ACTIVO'
      AND IFNULL(`E`.`ELIMINADO`, 0) = 0
      AND (P_ID_AREA  IS NULL OR `E`.`ID_AREA`  = P_ID_AREA)
      AND (P_ID_CARGO IS NULL OR `E`.`ID_CARGO` = P_ID_CARGO)
      AND NOT EXISTS (
          SELECT 1 FROM `bbf_evaluacion_empleados` `EE`
          WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION AND `EE`.`ID_EMPLEADO` = `E`.`ID_EMPLEADO`
      );

    SET P_INSERTADOS = ROW_COUNT();

    SET P_MENSAJE = CONCAT('Proceso completado: ', P_INSERTADOS, ' empleados agregados, ', P_OMITIDOS_DUPLICADOS, ' ya participaban.');

    SELECT `EE`.*, `E`.`NUMERO_DOCUMENTO`, CONCAT_WS(' ', `E`.`NOMBRES`, `E`.`APELLIDOS`) AS `EMPLEADO`, `E`.`ESTADO_EMPLEADO`
    FROM `bbf_evaluacion_empleados` `EE`
    INNER JOIN `bbf_empleados` `E` ON `E`.`ID_EMPLEADO` = `EE`.`ID_EMPLEADO`
    WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION
    ORDER BY `E`.`NOMBRES`, `E`.`APELLIDOS`;
END ;;

-- 4.3b  Listar empleados activos disponibles (excluye ya asignados;
--       filtro opcional por Area y Cargo). Uso del autocomplete del front.
CREATE PROCEDURE `SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES`(
    IN P_ID_EVALUACION INT,
    IN P_ID_AREA       INT,   -- NULL = todas las areas
    IN P_ID_CARGO      INT    -- NULL = todos los cargos
)
BEGIN
    SELECT
        `E`.`ID_EMPLEADO`,
        `E`.`NUMERO_DOCUMENTO`,
        `E`.`NOMBRES`,
        `E`.`APELLIDOS`,
        CONCAT_WS(' ', `E`.`NOMBRES`, `E`.`APELLIDOS`) AS `NOMBRE_COMPLETO`,
        `E`.`ID_AREA`,
        `E`.`ID_CARGO`
    FROM `bbf_empleados` `E`
    WHERE `E`.`ESTADO_EMPLEADO` = 'ACTIVO'
      AND IFNULL(`E`.`ELIMINADO`, 0) = 0
      AND (P_ID_AREA  IS NULL OR `E`.`ID_AREA`  = P_ID_AREA)
      AND (P_ID_CARGO IS NULL OR `E`.`ID_CARGO` = P_ID_CARGO)
      AND NOT EXISTS (
          SELECT 1 FROM `bbf_evaluacion_empleados` `EE`
          WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION
            AND `EE`.`ID_EMPLEADO`   = `E`.`ID_EMPLEADO`
      )
    ORDER BY `E`.`NOMBRES`, `E`.`APELLIDOS`;
END ;;

-- 4.4  Registrar / actualizar (upsert) la calificacion por empleado y labor.
--      Unicidad UQ_BBF_EVAL_DETALLE (ID_EVALUACION_EMPLEADO, ID_EVALUACION_LABOR).
CREATE PROCEDURE `SP_BBF_EVALUACION_REGISTRAR_CALIFICACIONES`(
    IN P_ID_EVALUACION INT,
    IN P_ID_EMPLEADO INT,
    IN P_ID_EVALUACION_LABOR INT,
    IN P_VALOR_OBTENIDO DECIMAL(14,2),
    IN P_VALOR_MAXIMO DECIMAL(10,2),
    IN P_OBSERVACIONES VARCHAR(500),
    IN P_ID_USUARIO INT
)
BEGIN
    DECLARE V_ID_EVALUACION_EMPLEADO BIGINT;
    DECLARE V_PONDERACION DECIMAL(10,2);
    DECLARE V_ESTADO VARCHAR(20);

    IF P_VALOR_OBTENIDO IS NULL OR P_VALOR_OBTENIDO < 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El valor obtenido no puede ser negativo.';
    END IF;

    SELECT `ESTADO` INTO V_ESTADO FROM `bbf_evaluaciones`
    WHERE `ID_EVALUACION` = P_ID_EVALUACION AND IFNULL(`ELIMINADO`, 0) = 0 LIMIT 1;
    IF V_ESTADO IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluacion no existe o fue eliminada.';
    END IF;
    IF V_ESTADO IN ('COMPLETADA','CERRADA') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No se pueden registrar calificaciones en una evaluacion cerrada/completada.';
    END IF;

    SELECT `ID_EVALUACION_EMPLEADO` INTO V_ID_EVALUACION_EMPLEADO
    FROM `bbf_evaluacion_empleados`
    WHERE `ID_EVALUACION` = P_ID_EVALUACION AND `ID_EMPLEADO` = P_ID_EMPLEADO LIMIT 1;

    IF V_ID_EVALUACION_EMPLEADO IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El empleado no esta asignado a la evaluacion.';
    END IF;

    SELECT `PONDERACION_MAXIMA_DEFAULT` INTO V_PONDERACION
    FROM `bbf_evaluacion_labores`
    WHERE `ID_EVALUACION_LABOR` = P_ID_EVALUACION_LABOR AND `ACTIVO` = 1 LIMIT 1;

    IF V_PONDERACION IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La labor no existe o esta inactiva.';
    END IF;

    IF P_VALOR_MAXIMO IS NULL THEN
        SET P_VALOR_MAXIMO = V_PONDERACION;
    END IF;

    IF P_VALOR_OBTENIDO > P_VALOR_MAXIMO THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El valor obtenido supera la ponderacion maxima.';
    END IF;

    INSERT INTO `bbf_evaluacion_detalles` (
        `ID_EVALUACION_EMPLEADO`, `ID_EVALUACION_LABOR`, `VALOR_OBTENIDO`,
        `VALOR_MAXIMO`, `OBSERVACIONES`, `ID_EVALUADO_POR`
    ) VALUES (
        V_ID_EVALUACION_EMPLEADO, P_ID_EVALUACION_LABOR, P_VALOR_OBTENIDO,
        P_VALOR_MAXIMO, NULLIF(TRIM(P_OBSERVACIONES), ''), P_ID_USUARIO
    )
    ON DUPLICATE KEY UPDATE
        `VALOR_OBTENIDO` = VALUES(`VALOR_OBTENIDO`),
        `VALOR_MAXIMO` = VALUES(`VALOR_MAXIMO`),
        `OBSERVACIONES` = VALUES(`OBSERVACIONES`),
        `ID_EVALUADO_POR` = VALUES(`ID_EVALUADO_POR`),
        `UPDATED_AT` = CURRENT_TIMESTAMP;

    UPDATE `bbf_evaluacion_empleados`
    SET `ESTADO_EVALUACION` = 'EN_PROCESO'
    WHERE `ID_EVALUACION_EMPLEADO` = V_ID_EVALUACION_EMPLEADO
      AND `ESTADO_EVALUACION` IN ('PENDIENTE');

    SELECT `d`.*, `l`.`NOMBRE` AS `LABOR`, `l`.`CODIGO` AS `CODIGO_LABOR`
    FROM `bbf_evaluacion_detalles` `d`
    INNER JOIN `bbf_evaluacion_labores` `l` ON `l`.`ID_EVALUACION_LABOR` = `d`.`ID_EVALUACION_LABOR`
    WHERE `d`.`ID_EVALUACION_EMPLEADO` = V_ID_EVALUACION_EMPLEADO
      AND `d`.`ID_EVALUACION_LABOR` = P_ID_EVALUACION_LABOR;
END ;;

-- 4.5  Panel Gerencial: 2 result sets.
--      RS1 Detalle por labor: CAMAS_EJECUTADAS, META_CAMAS (bbf_evaluacion_metas_finca,
--          default 1168.00), PORCENTAJE_AVANCE, CAMAS_PENDIENTES (GREATEST para
--          evitar negativos), ESTADO_LABOR.
--      RS2 Consolidado global: TOTAL_CAMAS_EJECUTADAS, TOTAL_META_CAMAS,
--          PORCENTAJE_COBERTURA_GLOBAL, ESTADO_CONSOLIDADO.
CREATE PROCEDURE `SP_BBF_EVALUACION_PANEL_GERENCIAL_OBTENER`(
    IN P_ID_EVALUACION INT
)
BEGIN
    -- Result set 1: detalle por labor
    SELECT
        `l`.`ID_EVALUACION_LABOR` AS `ID_EVALUACION_LABOR`,
        `l`.`CODIGO` AS `CODIGO`,
        `l`.`NOMBRE` AS `NOMBRE`,
        `l`.`PONDERACION_MAXIMA_DEFAULT` AS `PONDERACION_MAXIMA`,
        COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0) AS `CAMAS_EJECUTADAS`,
        COALESCE(`m`.`META_CAMAS`, 1168.00) AS `META_CAMAS`,
        CASE
            WHEN COALESCE(`m`.`META_CAMAS`, 1168.00) = 0 THEN 0
            ELSE ROUND(COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0) / COALESCE(`m`.`META_CAMAS`, 1168.00) * 100, 2)
        END AS `PORCENTAJE_AVANCE`,
        GREATEST(0, COALESCE(`m`.`META_CAMAS`, 1168.00) - COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0)) AS `CAMAS_PENDIENTES`,
        CASE
            WHEN COALESCE(`m`.`META_CAMAS`, 1168.00) > 0
                 AND COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0) / COALESCE(`m`.`META_CAMAS`, 1168.00) * 100 >= 100 THEN 'Completado'
            WHEN COALESCE(`m`.`META_CAMAS`, 1168.00) > 0
                 AND COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0) / COALESCE(`m`.`META_CAMAS`, 1168.00) * 100 >= 50 THEN 'En Proceso'
            WHEN COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0) > 0 THEN 'Iniciado'
            ELSE 'Sin Iniciar'
        END AS `ESTADO_LABOR`,
        COUNT(DISTINCT `ee`.`ID_EMPLEADO`) AS `TOTAL_EMPLEADOS`
    FROM `bbf_evaluacion_labores` `l`
    LEFT JOIN `bbf_evaluacion_metas_finca` `m`
        ON `m`.`ID_EVALUACION` = P_ID_EVALUACION AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
    LEFT JOIN `bbf_evaluacion_empleados` `ee`
        ON `ee`.`ID_EVALUACION` = P_ID_EVALUACION
    LEFT JOIN `bbf_evaluacion_detalles` `d`
        ON `d`.`ID_EVALUACION_EMPLEADO` = `ee`.`ID_EVALUACION_EMPLEADO`
       AND `d`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
    WHERE `l`.`ACTIVO` = 1
    GROUP BY `l`.`ID_EVALUACION_LABOR`, `l`.`CODIGO`, `l`.`NOMBRE`, `l`.`PONDERACION_MAXIMA_DEFAULT`,
             `l`.`ORDEN`, `m`.`META_CAMAS`
    ORDER BY `l`.`ORDEN`, `l`.`NOMBRE`;

    -- Result set 2: consolidado global de la finca
    SELECT
        (SELECT COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0)
         FROM `bbf_evaluacion_detalles` `d`
         INNER JOIN `bbf_evaluacion_empleados` `ee` ON `ee`.`ID_EVALUACION_EMPLEADO` = `d`.`ID_EVALUACION_EMPLEADO`
         WHERE `ee`.`ID_EVALUACION` = P_ID_EVALUACION) AS `TOTAL_CAMAS_EJECUTADAS`,
        (SELECT COALESCE(SUM(COALESCE(`m`.`META_CAMAS`, 1168.00)), 0)
         FROM `bbf_evaluacion_labores` `l`
         LEFT JOIN `bbf_evaluacion_metas_finca` `m`
            ON `m`.`ID_EVALUACION` = P_ID_EVALUACION AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
         WHERE `l`.`ACTIVO` = 1) AS `TOTAL_META_CAMAS`,
        CASE
            WHEN (SELECT COALESCE(SUM(COALESCE(`m`.`META_CAMAS`, 1168.00)), 0)
                  FROM `bbf_evaluacion_labores` `l`
                  LEFT JOIN `bbf_evaluacion_metas_finca` `m`
                    ON `m`.`ID_EVALUACION` = P_ID_EVALUACION AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
                  WHERE `l`.`ACTIVO` = 1) = 0 THEN 0
            ELSE ROUND(
                (SELECT COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0)
                 FROM `bbf_evaluacion_detalles` `d`
                 INNER JOIN `bbf_evaluacion_empleados` `ee` ON `ee`.`ID_EVALUACION_EMPLEADO` = `d`.`ID_EVALUACION_EMPLEADO`
                 WHERE `ee`.`ID_EVALUACION` = P_ID_EVALUACION)
                /
                (SELECT COALESCE(SUM(COALESCE(`m`.`META_CAMAS`, 1168.00)), 0)
                 FROM `bbf_evaluacion_labores` `l`
                 LEFT JOIN `bbf_evaluacion_metas_finca` `m`
                   ON `m`.`ID_EVALUACION` = P_ID_EVALUACION AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
                 WHERE `l`.`ACTIVO` = 1) * 100, 2)
        END AS `PORCENTAJE_COBERTURA_GLOBAL`,
        CASE
            WHEN (SELECT COALESCE(SUM(COALESCE(`m`.`META_CAMAS`, 1168.00)), 0)
                  FROM `bbf_evaluacion_labores` `l`
                  LEFT JOIN `bbf_evaluacion_metas_finca` `m`
                    ON `m`.`ID_EVALUACION` = P_ID_EVALUACION AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
                  WHERE `l`.`ACTIVO` = 1) > 0
                 AND (SELECT COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0)
                      FROM `bbf_evaluacion_detalles` `d`
                      INNER JOIN `bbf_evaluacion_empleados` `ee` ON `ee`.`ID_EVALUACION_EMPLEADO` = `d`.`ID_EVALUACION_EMPLEADO`
                      WHERE `ee`.`ID_EVALUACION` = P_ID_EVALUACION)
                    /
                    (SELECT COALESCE(SUM(COALESCE(`m`.`META_CAMAS`, 1168.00)), 0)
                     FROM `bbf_evaluacion_labores` `l`
                     LEFT JOIN `bbf_evaluacion_metas_finca` `m`
                       ON `m`.`ID_EVALUACION` = P_ID_EVALUACION AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
                     WHERE `l`.`ACTIVO` = 1) * 100 >= 100 THEN 'Meta Cumplida'
            ELSE 'En Ejecucion'
        END AS `ESTADO_CONSOLIDADO`,
        (SELECT COUNT(*) FROM `bbf_evaluacion_empleados` WHERE `ID_EVALUACION` = P_ID_EVALUACION) AS `TOTAL_EMPLEADOS`;
END ;;

-- 4.6  Borrado logico de la evaluacion
CREATE PROCEDURE `SP_BBF_EVALUACION_ELIMINAR`(
    IN P_ID_EVALUACION INT,
    IN P_ID_USUARIO INT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM `bbf_evaluaciones`
        WHERE `ID_EVALUACION` = P_ID_EVALUACION
          AND IFNULL(`ELIMINADO`, 0) = 0
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluacion no existe o ya fue eliminada.';
    END IF;

    UPDATE `bbf_evaluaciones`
    SET `ELIMINADO` = 1,
        `UPDATED_AT` = CURRENT_TIMESTAMP
    WHERE `ID_EVALUACION` = P_ID_EVALUACION
      AND IFNULL(`ELIMINADO`, 0) = 0;

    SELECT ROW_COUNT() AS `FILAS_AFECTADAS`;
END ;;

-- 4.7  Dashboard Ejecutivo - tarjeta de ULTIMA EVALUACION en construccion.
--      Filtra el BORRADOR vigente (FECHA_INICIO <= hoy, no eliminado),
--      ordena por ANIO/SEMANA DESC y retorna 1 fila con consolidados.
CREATE PROCEDURE `SP_BBF_DASHBOARD_ULTIMA_EVALUACION_OBTENER`()
BEGIN
    DECLARE V_ID_EVALUACION     INT            DEFAULT NULL;
    DECLARE V_TOTAL_CAMAS       DECIMAL(18,2)  DEFAULT 0.00;
    DECLARE V_TOTAL_META        DECIMAL(18,2)  DEFAULT 0.00;
    DECLARE V_TOTAL_EMPLEADOS   INT            DEFAULT 0;

    -- 1) Ultima evaluacion en construccion (BORRADOR) iniciada a la fecha actual
    SELECT `ID_EVALUACION`
      INTO V_ID_EVALUACION
    FROM `bbf_evaluaciones`
    WHERE `ESTADO` = 'BORRADOR'
      AND IFNULL(`ELIMINADO`, 0) = 0
      AND `FECHA_INICIO` <= CURRENT_DATE()
    ORDER BY `ANIO` DESC, `NUMERO_SEMANA` DESC
    LIMIT 1;

    -- 2) Sin datos: result set vacio con la misma forma
    IF V_ID_EVALUACION IS NULL THEN
        SELECT
            NULL  AS `ID_EVALUACION`,
            NULL  AS `ANIO`,
            NULL  AS `NUMERO_SEMANA`,
            NULL  AS `NOMBRE_SEMANA`,
            NULL  AS `FECHA_INICIO`,
            NULL  AS `FECHA_FIN`,
            NULL  AS `ESTADO`,
            0     AS `TOTAL_CAMAS_EJECUTADAS`,
            0     AS `TOTAL_META_CAMAS`,
            0     AS `PORCENTAJE_COBERTURA_GLOBAL`,
            0     AS `TOTAL_TRABAJADORES_EVALUADOS`
        WHERE 1 = 0;
    ELSE
        -- 3) Consolidados
        SELECT COALESCE(SUM(`d`.`VALOR_OBTENIDO`), 0)
          INTO V_TOTAL_CAMAS
        FROM `bbf_evaluacion_detalles` `d`
        INNER JOIN `bbf_evaluacion_empleados` `ee`
                ON `ee`.`ID_EVALUACION_EMPLEADO` = `d`.`ID_EVALUACION_EMPLEADO`
        WHERE `ee`.`ID_EVALUACION` = V_ID_EVALUACION;

        SELECT COALESCE(SUM(COALESCE(`m`.`META_CAMAS`, 1168.00)), 0)
          INTO V_TOTAL_META
        FROM `bbf_evaluacion_labores` `l`
        LEFT JOIN `bbf_evaluacion_metas_finca` `m`
               ON `m`.`ID_EVALUACION` = V_ID_EVALUACION
              AND `m`.`ID_EVALUACION_LABOR` = `l`.`ID_EVALUACION_LABOR`
        WHERE `l`.`ACTIVO` = 1;

        SELECT COUNT(*)
          INTO V_TOTAL_EMPLEADOS
        FROM `bbf_evaluacion_empleados`
        WHERE `ID_EVALUACION` = V_ID_EVALUACION;

        -- 4) Payload unico para la card
        SELECT
            `e`.`ID_EVALUACION`               AS `ID_EVALUACION`,
            `e`.`ANIO`                        AS `ANIO`,
            `e`.`NUMERO_SEMANA`               AS `NUMERO_SEMANA`,
            `e`.`NOMBRE_SEMANA`               AS `NOMBRE_SEMANA`,
            `e`.`FECHA_INICIO`                AS `FECHA_INICIO`,
            `e`.`FECHA_FIN`                   AS `FECHA_FIN`,
            `e`.`ESTADO`                      AS `ESTADO`,
            V_TOTAL_CAMAS                     AS `TOTAL_CAMAS_EJECUTADAS`,
            V_TOTAL_META                      AS `TOTAL_META_CAMAS`,
            CASE
                WHEN V_TOTAL_META = 0 THEN 0
                ELSE ROUND(V_TOTAL_CAMAS / V_TOTAL_META * 100, 2)
            END                               AS `PORCENTAJE_COBERTURA_GLOBAL`,
            V_TOTAL_EMPLEADOS                 AS `TOTAL_TRABAJADORES_EVALUADOS`
        FROM `bbf_evaluaciones` `e`
        WHERE `e`.`ID_EVALUACION` = V_ID_EVALUACION;
    END IF;
END ;;

-- 4.8  KPI Talento Humano - Rotacion 3 meses + Demografia por genero.
--      RS1: tasa_rotacion, salidas, promedio_activos, ventana_inicio, ventana_fin, metodo_calculo
--      RS2: genero (MASCULINO/FEMENINO/NO_ESPECIFICADO normalizado), total_activos
CREATE PROCEDURE `SP_BBF_KPI_ROTACION_Y_DEMOGRAFIA`()
BEGIN
    DECLARE V_FECHA_FIN          DATE DEFAULT CURRENT_DATE();
    DECLARE V_FECHA_INICIO       DATE;
    DECLARE V_SALIDAS_3M         INT DEFAULT 0;
    DECLARE V_HC_INICIO          INT DEFAULT 0;
    DECLARE V_HC_FIN             INT DEFAULT 0;
    DECLARE V_PROMEDIO_ACTIVOS   DECIMAL(18,2) DEFAULT 0.00;
    DECLARE V_TASA_ROTACION      DECIMAL(18,2) DEFAULT 0.00;

    SET V_FECHA_INICIO := DATE_SUB(V_FECHA_FIN, INTERVAL 3 MONTH);

    -- Salidas en la ventana (empleados RETIRADOS con FECHA_RETIRO en los ultimos 3 meses)
    SELECT COUNT(*) INTO V_SALIDAS_3M
    FROM `bbf_empleados`
    WHERE `ESTADO_EMPLEADO` = 'RETIRADO'
      AND `FECHA_RETIRO` >= V_FECHA_INICIO
      AND `FECHA_RETIRO` <= V_FECHA_FIN
      AND IFNULL(`ELIMINADO`, 0) = 0;

    -- Headcount al inicio de la ventana
    SELECT COUNT(*) INTO V_HC_INICIO
    FROM `bbf_empleados`
    WHERE `FECHA_INGRESO` <= V_FECHA_INICIO
      AND (`FECHA_RETIRO` IS NULL OR `FECHA_RETIRO` > V_FECHA_INICIO)
      AND `ESTADO_EMPLEADO` = 'ACTIVO'
      AND IFNULL(`ELIMINADO`, 0) = 0;

    -- Headcount al final de la ventana (hoy)
    SELECT COUNT(*) INTO V_HC_FIN
    FROM `bbf_empleados`
    WHERE `FECHA_INGRESO` <= V_FECHA_FIN
      AND (`FECHA_RETIRO` IS NULL OR `FECHA_RETIRO` > V_FECHA_FIN)
      AND `ESTADO_EMPLEADO` = 'ACTIVO'
      AND IFNULL(`ELIMINADO`, 0) = 0;

    SET V_PROMEDIO_ACTIVOS := ROUND((V_HC_INICIO + V_HC_FIN) / 2.0, 2);

    SET V_TASA_ROTACION := CASE
        WHEN V_PROMEDIO_ACTIVOS > 0 THEN ROUND((V_SALIDAS_3M / V_PROMEDIO_ACTIVOS) * 100, 2)
        ELSE 0
    END;

    -- RS1: metricas principales
    SELECT
        V_TASA_ROTACION   AS `tasa_rotacion`,
        V_SALIDAS_3M      AS `salidas`,
        V_PROMEDIO_ACTIVOS AS `promedio_activos`,
        V_FECHA_INICIO    AS `ventana_inicio`,
        V_FECHA_FIN       AS `ventana_fin`,
        'promedio_puntas_mes' AS `metodo_calculo`;

    -- RS2: desglose demografico (ACTIVOS hoy por genero, normalizado)
    --      GENERO viene de bbf_empleado_ficha_ingreso.GENERO (texto libre -> normalizado)
    SELECT
        CASE
            WHEN UPPER(TRIM(`fi`.`GENERO`)) IN ('M','MASCULINO','MALE','HOMBRE') THEN 'MASCULINO'
            WHEN UPPER(TRIM(`fi`.`GENERO`)) IN ('F','FEMENINO','FEMALE','MUJER') THEN 'FEMENINO'
            ELSE 'NO_ESPECIFICADO'
        END AS `genero`,
        COUNT(DISTINCT `e`.`ID_EMPLEADO`) AS `total_activos`
    FROM `bbf_empleados` `e`
    LEFT JOIN `bbf_empleado_ficha_ingreso` `fi`
        ON `fi`.`ID_EMPLEADO` = `e`.`ID_EMPLEADO`
    WHERE `e`.`FECHA_INGRESO` <= V_FECHA_FIN
      AND (`e`.`FECHA_RETIRO` IS NULL OR `e`.`FECHA_RETIRO` > V_FECHA_FIN)
      AND `e`.`ESTADO_EMPLEADO` = 'ACTIVO'
      AND IFNULL(`e`.`ELIMINADO`, 0) = 0
    GROUP BY `genero`
    ORDER BY `total_activos` DESC;
END ;;

-- 4.9  Alertas Unificadas de Contratacion:
--      UNION ALL de contratos (vencidos / proximos a vencer) y examenes medicos
--      (vencidos FECHA_VENCIMIENTO < CURDATE() / proximos a vencer).
CREATE PROCEDURE `SP_BBF_CONTRATACION_ALERTAS_LISTAR`(
    IN P_DIAS_ANTES INT
)
BEGIN
    DECLARE V_DIAS_ANTES INT DEFAULT 30;
    SET V_DIAS_ANTES = IFNULL(P_DIAS_ANTES, 30);

    /* 1. ALERTAS DE CONTRATOS */
    SELECT
        EC.ID_EMPLEADO_CONTRATO             AS id_referencia,
        EC.ID_EMPLEADO,
        CONCAT(E.NOMBRES, ' ', E.APELLIDOS) AS nombre_completo,
        E.NUMERO_DOCUMENTO                  AS numero_documento,
        E.CORREO,
        E.TELEFONO,
        TC.NOMBRE                           AS tipo_contrato,
        CP.NOMBRE_PLANTILLA                 AS nombre_plantilla,
        EC.NUMERO_CONTRATO                  AS numero_contrato,
        EC.FECHA_INICIO                     AS fecha_inicio,
        EC.FECHA_FIN                        AS fecha_fin,
        EC.ESTADO_CONTRATO                  AS estado_contrato,
        A.NOMBRE                            AS area,
        C.NOMBRE                            AS cargo,
        DATEDIFF(EC.FECHA_FIN, CURDATE()) AS dias_para_vencer,
        CASE
            WHEN EC.FECHA_FIN < CURDATE() THEN 'CONTRATO_VENCIDO'
            WHEN DATEDIFF(EC.FECHA_FIN, CURDATE()) <= V_DIAS_ANTES THEN 'CONTRATO_PROXIMO_VENCER'
            ELSE 'CONTRATO_VIGENTE'
        END                                 AS tipo_alerta,
        NULL                                AS id_tipo_examen_medico,
        NULL                                AS tipo_examen_medico,
        NULL                                AS fecha_examen,
        NULL                                AS entidad_realiza,
        NULL                                AS resultado_general,
        NULL                                AS fecha_vencimiento_examen
    FROM bbf_empleado_contratos EC
    INNER JOIN bbf_empleados E ON E.ID_EMPLEADO = EC.ID_EMPLEADO AND IFNULL(E.ELIMINADO, 0) = 0
    LEFT JOIN bbf_tipos_contrato TC ON TC.ID_TIPO_CONTRATO = EC.ID_TIPO_CONTRATO
    LEFT JOIN bbf_contrato_plantillas CP ON CP.ID_PLANTILLA_CONTRATO = EC.ID_PLANTILLA_CONTRATO
    LEFT JOIN bbf_areas A ON A.ID_AREA = EC.ID_AREA
    LEFT JOIN bbf_cargos C ON C.ID_CARGO = EC.ID_CARGO
    WHERE IFNULL(EC.ELIMINADO, 0) = 0
      AND EC.FECHA_FIN IS NOT NULL
      AND EC.ESTADO_CONTRATO = 'ACTIVO'
      AND EC.FECHA_FIN <= DATE_ADD(CURDATE(), INTERVAL V_DIAS_ANTES DAY)

    UNION ALL

    /* 2. EXAMENES MEDICOS VENCIDOS (FECHA_VENCIMIENTO < CURDATE()) */
    SELECT
        EM.ID_EXAMEN_MEDICO                 AS id_referencia,
        EM.ID_EMPLEADO,
        CONCAT(E.NOMBRES, ' ', E.APELLIDOS) AS nombre_completo,
        E.NUMERO_DOCUMENTO                  AS numero_documento,
        E.CORREO,
        E.TELEFONO,
        NULL                                AS tipo_contrato,
        NULL                                AS nombre_plantilla,
        NULL                                AS numero_contrato,
        NULL                                AS fecha_inicio,
        NULL                                AS fecha_fin,
        NULL                                AS estado_contrato,
        A.NOMBRE                            AS area,
        C.NOMBRE                            AS cargo,
        DATEDIFF(CURDATE(), EM.FECHA_VENCIMIENTO) AS dias_para_vencer,
        'EXAMEN_MEDICO_VENCIDO'             AS tipo_alerta,
        TEM.ID_TIPO_EXAMEN_MEDICO           AS id_tipo_examen_medico,
        TEM.NOMBRE                          AS tipo_examen_medico,
        EM.FECHA_EXAMEN                     AS fecha_examen,
        EM.ENTIDAD_REALIZA                  AS entidad_realiza,
        EM.RESULTADO_GENERAL                AS resultado_general,
        EM.FECHA_VENCIMIENTO                AS fecha_vencimiento_examen
    FROM bbf_empleado_examenes_medicos EM
    INNER JOIN bbf_tipos_examen_medico TEM ON TEM.ID_TIPO_EXAMEN_MEDICO = EM.ID_TIPO_EXAMEN_MEDICO
    INNER JOIN bbf_empleados E ON E.ID_EMPLEADO = EM.ID_EMPLEADO AND IFNULL(E.ELIMINADO, 0) = 0
    LEFT JOIN bbf_areas A ON A.ID_AREA = E.ID_AREA
    LEFT JOIN bbf_cargos C ON C.ID_CARGO = E.ID_CARGO
    WHERE IFNULL(EM.ELIMINADO, 0) = 0
      AND EM.FECHA_VENCIMIENTO IS NOT NULL
      AND EM.FECHA_VENCIMIENTO < CURDATE()

    UNION ALL

    /* 3. EXAMENES MEDICOS PROXIMOS A VENCER */
    SELECT
        EM.ID_EXAMEN_MEDICO                 AS id_referencia,
        EM.ID_EMPLEADO,
        CONCAT(E.NOMBRES, ' ', E.APELLIDOS) AS nombre_completo,
        E.NUMERO_DOCUMENTO                  AS numero_documento,
        E.CORREO,
        E.TELEFONO,
        NULL                                AS tipo_contrato,
        NULL                                AS nombre_plantilla,
        NULL                                AS numero_contrato,
        NULL                                AS fecha_inicio,
        NULL                                AS fecha_fin,
        NULL                                AS estado_contrato,
        A.NOMBRE                            AS area,
        C.NOMBRE                            AS cargo,
        DATEDIFF(EM.FECHA_VENCIMIENTO, CURDATE()) AS dias_para_vencer,
        'EXAMEN_MEDICO_PROXIMO_VENCER'      AS tipo_alerta,
        TEM.ID_TIPO_EXAMEN_MEDICO           AS id_tipo_examen_medico,
        TEM.NOMBRE                          AS tipo_examen_medico,
        EM.FECHA_EXAMEN                     AS fecha_examen,
        EM.ENTIDAD_REALIZA                  AS entidad_realiza,
        EM.RESULTADO_GENERAL                AS resultado_general,
        EM.FECHA_VENCIMIENTO                AS fecha_vencimiento_examen
    FROM bbf_empleado_examenes_medicos EM
    INNER JOIN bbf_tipos_examen_medico TEM ON TEM.ID_TIPO_EXAMEN_MEDICO = EM.ID_TIPO_EXAMEN_MEDICO
    INNER JOIN bbf_empleados E ON E.ID_EMPLEADO = EM.ID_EMPLEADO AND IFNULL(E.ELIMINADO, 0) = 0
    LEFT JOIN bbf_areas A ON A.ID_AREA = E.ID_AREA
    LEFT JOIN bbf_cargos C ON C.ID_CARGO = E.ID_CARGO
    WHERE IFNULL(EM.ELIMINADO, 0) = 0
      AND EM.FECHA_VENCIMIENTO IS NOT NULL
      AND EM.FECHA_VENCIMIENTO BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL V_DIAS_ANTES DAY)

    ORDER BY
        CASE tipo_alerta
            WHEN 'CONTRATO_VENCIDO'             THEN 1
            WHEN 'EXAMEN_MEDICO_VENCIDO'        THEN 2
            WHEN 'CONTRATO_PROXIMO_VENCER'      THEN 3
            WHEN 'EXAMEN_MEDICO_PROXIMO_VENCER' THEN 4
            ELSE 5
        END,
        dias_para_vencer ASC,
        nombre_completo ASC;
END ;;

DELIMITER ;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- FIN DEL SCRIPT UNIFICADO
-- Verificacion posterior sugerida:
--   SHOW PROCEDURE STATUS WHERE Db = DATABASE() AND Name LIKE 'SP_BBF_%';
--   SHOW INDEX FROM bbf_empleados;  SHOW INDEX FROM bbf_retiros_empleado;
--   CALL SP_BBF_DASHBOARD_ULTIMA_EVALUACION_OBTENER();
--   CALL SP_BBF_KPI_ROTACION_Y_DEMOGRAFIA();
--   CALL SP_BBF_CONTRATACION_ALERTAS_LISTAR(30);
-- ============================================================
