-- ============================================================
-- BBF SisAdmin - Patch: Novedades offline (idempotencia por client_uuid)
-- Archivo: BD/20261222_novedades_offline.sql
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Descripcion: Entrega 1 de 2 (solo BD/Back). Agrega a
--   bbf_novedades_empleado la clave del cliente (CLIENT_UUID),
--   el origen de registro, la fecha de captura del dispositivo
--   y el identificador del dispositivo. SP_BBF_NOVEDAD_CREAR
--   (7 -> 10 parametros) y SP_BBF_INCAPACIDAD_CREAR (15 -> 18)
--   reciben P_CLIENT_UUID, P_FECHA_CAPTURA y P_ID_DISPOSITIVO
--   anexados y deduplican dentro del SP: si el UUID ya existe
--   con el mismo usuario y el mismo tipo (general/incapacidad
--   segun el endpoint) se devuelve el ID_NOVEDAD existente
--   (sin insertar filas ni historial nuevos); si existe con
--   otro usuario o con el tipo del otro endpoint se rechaza
--   con SIGNAL 45000 sin devolver datos del registro ajeno.
--   Sin UUID el comportamiento es
--   el legacy: CLIENT_UUID NULL y ORIGEN_REGISTRO 'WEB'.
-- Despliegue: conjunto con el Back (cambia la firma de los SP);
--   no desplegar solo el Back ni solo este parche.
-- Idempotente: las columnas y el indice unico se crean solo
--   si no existen (INFORMATION_SCHEMA) y los SP se recrean con
--   DROP + CREATE. Aplicarlo dos veces termina sin error y
--   deja la BD en el mismo estado.
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 1. Columnas nuevas en bbf_novedades_empleado (idempotente)
-- ------------------------------------------------------------
SET @bbf_col = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado' AND COLUMN_NAME = 'CLIENT_UUID');
SET @bbf_sql = IF(@bbf_col = 0,
    'ALTER TABLE `bbf_novedades_empleado` ADD COLUMN `CLIENT_UUID` char(36) NULL DEFAULT NULL AFTER `UPDATED_AT`',
    'SELECT 1');
PREPARE bbf_stmt FROM @bbf_sql; EXECUTE bbf_stmt; DEALLOCATE PREPARE bbf_stmt;

SET @bbf_col = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado' AND COLUMN_NAME = 'ORIGEN_REGISTRO');
SET @bbf_sql = IF(@bbf_col = 0,
    'ALTER TABLE `bbf_novedades_empleado` ADD COLUMN `ORIGEN_REGISTRO` enum(''WEB'',''MOVIL_OFFLINE'') NOT NULL DEFAULT ''WEB'' AFTER `CLIENT_UUID`',
    'SELECT 1');
PREPARE bbf_stmt FROM @bbf_sql; EXECUTE bbf_stmt; DEALLOCATE PREPARE bbf_stmt;

SET @bbf_col = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado' AND COLUMN_NAME = 'FECHA_CAPTURA_DISPOSITIVO');
SET @bbf_sql = IF(@bbf_col = 0,
    'ALTER TABLE `bbf_novedades_empleado` ADD COLUMN `FECHA_CAPTURA_DISPOSITIVO` datetime NULL DEFAULT NULL AFTER `ORIGEN_REGISTRO`',
    'SELECT 1');
PREPARE bbf_stmt FROM @bbf_sql; EXECUTE bbf_stmt; DEALLOCATE PREPARE bbf_stmt;

SET @bbf_col = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado' AND COLUMN_NAME = 'ID_DISPOSITIVO');
SET @bbf_sql = IF(@bbf_col = 0,
    'ALTER TABLE `bbf_novedades_empleado` ADD COLUMN `ID_DISPOSITIVO` varchar(64) NULL DEFAULT NULL AFTER `FECHA_CAPTURA_DISPOSITIVO`',
    'SELECT 1');
PREPARE bbf_stmt FROM @bbf_sql; EXECUTE bbf_stmt; DEALLOCATE PREPARE bbf_stmt;

-- Indice unico: respaldo atomico de la deduplicacion (los NULL legacy no colisionan).
SET @bbf_idx = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado' AND INDEX_NAME = 'UQ_BBF_NOVEDAD_CLIENT_UUID');
SET @bbf_sql = IF(@bbf_idx = 0,
    'ALTER TABLE `bbf_novedades_empleado` ADD UNIQUE KEY `UQ_BBF_NOVEDAD_CLIENT_UUID` (`CLIENT_UUID`)',
    'SELECT 1');
PREPARE bbf_stmt FROM @bbf_sql; EXECUTE bbf_stmt; DEALLOCATE PREPARE bbf_stmt;

-- ------------------------------------------------------------
-- 2. SP_BBF_NOVEDAD_CREAR (10 parametros)
--    Firma previa de 7 + P_CLIENT_UUID, P_FECHA_CAPTURA, P_ID_DISPOSITIVO.
--    Guarda de replay al inicio: mismo UUID, mismo usuario y
--    tipo no-incapacidad -> devuelve el ID_NOVEDAD existente;
--    otro usuario o una incapacidad existente -> SIGNAL 45000.
--    El error 1062 (indice unico) se convierte en la misma
--    respuesta idempotente tras ROLLBACK, para replayes simultaneos.
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS `SP_BBF_NOVEDAD_CREAR`;

DELIMITER ;;

CREATE PROCEDURE `SP_BBF_NOVEDAD_CREAR`(
    IN P_ID_EMPLEADO INT,
    IN P_CODIGO_TIPO VARCHAR(50),
    IN P_FECHA_INICIO DATE,
    IN P_FECHA_FIN DATE,
    IN P_MOTIVO VARCHAR(500),
    IN P_OBSERVACIONES TEXT,
    IN P_ID_USUARIO INT,
    IN P_CLIENT_UUID CHAR(36),
    IN P_FECHA_CAPTURA DATETIME,
    IN P_ID_DISPOSITIVO VARCHAR(64)
)
BEGIN
    DECLARE V_ID_TIPO INT DEFAULT NULL;
    DECLARE V_REQUIERE_FIN TINYINT DEFAULT 0;
    DECLARE V_ES_INCAPACIDAD TINYINT DEFAULT 0;
    DECLARE V_DIAS INT DEFAULT 1;
    DECLARE V_ID_NOVEDAD BIGINT;
    DECLARE V_CLIENT_UUID CHAR(36) DEFAULT NULL;
    DECLARE V_ID_DISPOSITIVO VARCHAR(64) DEFAULT NULL;
    DECLARE V_ORIGEN_REGISTRO VARCHAR(20) DEFAULT 'WEB';
    DECLARE V_EXISTENTE_ID BIGINT DEFAULT NULL;
    DECLARE V_EXISTENTE_USUARIO INT DEFAULT NULL;
    DECLARE V_EXISTENTE_ES_INCAPACIDAD TINYINT DEFAULT NULL;
    DECLARE V_DUP_CLIENT_UUID TINYINT DEFAULT 0;

    DECLARE CONTINUE HANDLER FOR 1062 SET V_DUP_CLIENT_UUID = 1;

    SET V_CLIENT_UUID = NULLIF(TRIM(P_CLIENT_UUID), '');
    SET V_ID_DISPOSITIVO = NULLIF(TRIM(P_ID_DISPOSITIVO), '');
    SET V_ORIGEN_REGISTRO = IF(V_CLIENT_UUID IS NOT NULL, 'MOVIL_OFFLINE', 'WEB');

    bloque_novedad: BEGIN
        IF V_CLIENT_UUID IS NOT NULL THEN
            SELECT N.ID_NOVEDAD, N.ID_REGISTRADO_POR, T.ES_INCAPACIDAD
              INTO V_EXISTENTE_ID, V_EXISTENTE_USUARIO, V_EXISTENTE_ES_INCAPACIDAD
              FROM bbf_novedades_empleado N
              JOIN bbf_tipos_novedad T ON T.ID_TIPO_NOVEDAD = N.ID_TIPO_NOVEDAD
             WHERE N.CLIENT_UUID = V_CLIENT_UUID
             LIMIT 1;
            IF V_EXISTENTE_ID IS NOT NULL THEN
                IF V_EXISTENTE_USUARIO = P_ID_USUARIO AND IFNULL(V_EXISTENTE_ES_INCAPACIDAD, 0) = 0 THEN
                    SELECT V_EXISTENTE_ID AS ID_NOVEDAD;
                    LEAVE bloque_novedad;
                END IF;
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El client_uuid ya fue utilizado por otro usuario.';
            END IF;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM bbf_empleados WHERE ID_EMPLEADO=P_ID_EMPLEADO AND IFNULL(ELIMINADO,0)=0) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El empleado no existe o fue eliminado.';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM bbf_usuarios WHERE ID_USUARIO=P_ID_USUARIO) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El usuario registrador no existe.';
        END IF;

        SELECT ID_TIPO_NOVEDAD, REQUIERE_FECHA_FIN, ES_INCAPACIDAD
          INTO V_ID_TIPO, V_REQUIERE_FIN, V_ES_INCAPACIDAD
          FROM bbf_tipos_novedad
         WHERE CODIGO=UPPER(TRIM(P_CODIGO_TIPO)) AND ACTIVO=1 LIMIT 1;

        IF V_ID_TIPO IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El tipo de novedad no existe o esta inactivo.';
        END IF;
        IF V_ES_INCAPACIDAD=1 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Use SP_BBF_INCAPACIDAD_CREAR para registrar incapacidades.';
        END IF;
        IF P_FECHA_INICIO IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La fecha de inicio es obligatoria.';
        END IF;
        IF V_REQUIERE_FIN=1 AND P_FECHA_FIN IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El tipo de novedad requiere fecha de finalizacion.';
        END IF;
        IF P_FECHA_FIN IS NOT NULL AND P_FECHA_FIN < P_FECHA_INICIO THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La fecha final no puede ser anterior a la fecha inicial.';
        END IF;

        SET V_DIAS = DATEDIFF(COALESCE(P_FECHA_FIN,P_FECHA_INICIO),P_FECHA_INICIO)+1;
        START TRANSACTION;
        INSERT INTO bbf_novedades_empleado
        (ID_EMPLEADO,ID_TIPO_NOVEDAD,FECHA_INICIO,FECHA_FIN,NUMERO_DIAS,MOTIVO,OBSERVACIONES,ID_REGISTRADO_POR,CLIENT_UUID,ORIGEN_REGISTRO,FECHA_CAPTURA_DISPOSITIVO,ID_DISPOSITIVO)
        VALUES
        (P_ID_EMPLEADO,V_ID_TIPO,P_FECHA_INICIO,P_FECHA_FIN,V_DIAS,NULLIF(TRIM(P_MOTIVO),''),NULLIF(TRIM(P_OBSERVACIONES),''),P_ID_USUARIO,V_CLIENT_UUID,V_ORIGEN_REGISTRO,P_FECHA_CAPTURA,V_ID_DISPOSITIVO);
        IF V_DUP_CLIENT_UUID = 1 THEN
            ROLLBACK;
            SELECT N.ID_NOVEDAD, N.ID_REGISTRADO_POR, T.ES_INCAPACIDAD
              INTO V_EXISTENTE_ID, V_EXISTENTE_USUARIO, V_EXISTENTE_ES_INCAPACIDAD
              FROM bbf_novedades_empleado N
              JOIN bbf_tipos_novedad T ON T.ID_TIPO_NOVEDAD = N.ID_TIPO_NOVEDAD
             WHERE N.CLIENT_UUID = V_CLIENT_UUID
             LIMIT 1;
            IF V_EXISTENTE_ID IS NOT NULL AND V_EXISTENTE_USUARIO = P_ID_USUARIO AND IFNULL(V_EXISTENTE_ES_INCAPACIDAD, 0) = 0 THEN
                SELECT V_EXISTENTE_ID AS ID_NOVEDAD;
                LEAVE bloque_novedad;
            END IF;
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El client_uuid ya fue utilizado por otro usuario.';
        END IF;
        SET V_ID_NOVEDAD=LAST_INSERT_ID();

        INSERT INTO bbf_novedad_historial
        (ID_NOVEDAD,ACCION,ESTADO_NUEVO,DETALLE,ID_USUARIO)
        VALUES (V_ID_NOVEDAD,'CREACION','REGISTRADA','Novedad registrada.',P_ID_USUARIO);
        COMMIT;

        SELECT V_ID_NOVEDAD AS ID_NOVEDAD;
    END bloque_novedad;
END ;;

DELIMITER ;

-- ------------------------------------------------------------
-- 3. SP_BBF_INCAPACIDAD_CREAR (18 parametros)
--    Firma previa de 15 + P_CLIENT_UUID, P_FECHA_CAPTURA, P_ID_DISPOSITIVO.
--    Misma guarda de replay (exige tipo incapacidad y mismo
--    usuario); al devolver el existente se retorna tambien su
--    ID_INCAPACIDAD y NUMERO_DIAS, sin duplicar la incapacidad
--    ni su seguimiento (trigger TR_BBF_INCAPACIDAD_CREAR_SEGUIMIENTO).
-- ------------------------------------------------------------
DROP PROCEDURE IF EXISTS `SP_BBF_INCAPACIDAD_CREAR`;

DELIMITER ;;

CREATE PROCEDURE `SP_BBF_INCAPACIDAD_CREAR`(
    IN P_ID_EMPLEADO INT,
    IN P_FECHA_INICIO DATE,
    IN P_FECHA_FIN DATE,
    IN P_DIAGNOSTICO VARCHAR(500),
    IN P_CODIGO_CIE10 VARCHAR(20),
    IN P_ID_EPS INT,
    IN P_ORIGEN_INCAPACIDAD VARCHAR(40),
    IN P_NUMERO_CERTIFICADO VARCHAR(100),
    IN P_NUMERO_RADICADO VARCHAR(100),
    IN P_ENTIDAD_EMISORA VARCHAR(200),
    IN P_ES_PRORROGA TINYINT,
    IN P_ID_INCAPACIDAD_ORIGEN BIGINT,
    IN P_FECHA_RADICACION DATE,
    IN P_OBSERVACIONES TEXT,
    IN P_ID_USUARIO INT,
    IN P_CLIENT_UUID CHAR(36),
    IN P_FECHA_CAPTURA DATETIME,
    IN P_ID_DISPOSITIVO VARCHAR(64)
)
BEGIN
    DECLARE V_ID_TIPO INT;
    DECLARE V_ID_NOVEDAD BIGINT;
    DECLARE V_ID_INCAPACIDAD BIGINT;
    DECLARE V_DIAS INT;
    DECLARE V_ORIGEN VARCHAR(40);
    DECLARE V_CLIENT_UUID CHAR(36) DEFAULT NULL;
    DECLARE V_ID_DISPOSITIVO VARCHAR(64) DEFAULT NULL;
    DECLARE V_ORIGEN_REGISTRO VARCHAR(20) DEFAULT 'WEB';
    DECLARE V_EXISTENTE_ID BIGINT DEFAULT NULL;
    DECLARE V_EXISTENTE_USUARIO INT DEFAULT NULL;
    DECLARE V_EXISTENTE_ES_INCAPACIDAD TINYINT DEFAULT NULL;
    DECLARE V_EXISTENTE_INCAPACIDAD BIGINT DEFAULT NULL;
    DECLARE V_EXISTENTE_DIAS INT DEFAULT NULL;
    DECLARE V_DUP_CLIENT_UUID TINYINT DEFAULT 0;

    DECLARE CONTINUE HANDLER FOR 1062 SET V_DUP_CLIENT_UUID = 1;

    SET V_CLIENT_UUID = NULLIF(TRIM(P_CLIENT_UUID), '');
    SET V_ID_DISPOSITIVO = NULLIF(TRIM(P_ID_DISPOSITIVO), '');
    SET V_ORIGEN_REGISTRO = IF(V_CLIENT_UUID IS NOT NULL, 'MOVIL_OFFLINE', 'WEB');

    bloque_incapacidad: BEGIN
        IF V_CLIENT_UUID IS NOT NULL THEN
            SELECT N.ID_NOVEDAD, N.ID_REGISTRADO_POR, T.ES_INCAPACIDAD, I.ID_INCAPACIDAD, N.NUMERO_DIAS
              INTO V_EXISTENTE_ID, V_EXISTENTE_USUARIO, V_EXISTENTE_ES_INCAPACIDAD, V_EXISTENTE_INCAPACIDAD, V_EXISTENTE_DIAS
              FROM bbf_novedades_empleado N
              JOIN bbf_tipos_novedad T ON T.ID_TIPO_NOVEDAD = N.ID_TIPO_NOVEDAD
              LEFT JOIN bbf_incapacidades I ON I.ID_NOVEDAD = N.ID_NOVEDAD
             WHERE N.CLIENT_UUID = V_CLIENT_UUID
             LIMIT 1;
            IF V_EXISTENTE_ID IS NOT NULL THEN
                IF V_EXISTENTE_USUARIO = P_ID_USUARIO AND IFNULL(V_EXISTENTE_ES_INCAPACIDAD, 0) = 1 AND V_EXISTENTE_INCAPACIDAD IS NOT NULL THEN
                    SELECT V_EXISTENTE_ID AS ID_NOVEDAD, V_EXISTENTE_INCAPACIDAD AS ID_INCAPACIDAD, V_EXISTENTE_DIAS AS NUMERO_DIAS;
                    LEAVE bloque_incapacidad;
                END IF;
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El client_uuid ya fue utilizado por otro usuario.';
            END IF;
        END IF;

        IF NOT EXISTS (SELECT 1 FROM bbf_empleados WHERE ID_EMPLEADO=P_ID_EMPLEADO AND IFNULL(ELIMINADO,0)=0) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El empleado no existe o fue eliminado.';
        END IF;
        IF P_FECHA_INICIO IS NULL OR P_FECHA_FIN IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Las fechas de inicio y finalizacion son obligatorias.';
        END IF;
        IF P_FECHA_FIN < P_FECHA_INICIO THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La fecha final no puede ser anterior a la fecha inicial.';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM bbf_usuarios WHERE ID_USUARIO=P_ID_USUARIO) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El usuario registrador no existe.';
        END IF;
        IF P_ID_EPS IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM bbf_entidades_seguridad_social
            WHERE ID_ENTIDAD_SEGURIDAD_SOCIAL=P_ID_EPS AND TIPO_ENTIDAD='EPS' AND ACTIVO=1
        ) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La EPS no existe, esta inactiva o no corresponde a una EPS.';
        END IF;
        IF IFNULL(P_ES_PRORROGA,0)=1 AND (P_ID_INCAPACIDAD_ORIGEN IS NULL OR NOT EXISTS (
            SELECT 1 FROM bbf_incapacidades WHERE ID_INCAPACIDAD=P_ID_INCAPACIDAD_ORIGEN
        )) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La prorroga requiere una incapacidad de origen valida.';
        END IF;

        SET V_ORIGEN=UPPER(TRIM(IFNULL(P_ORIGEN_INCAPACIDAD,'ENFERMEDAD_GENERAL')));
        IF V_ORIGEN NOT IN ('ENFERMEDAD_GENERAL','ACCIDENTE_LABORAL','ENFERMEDAD_LABORAL','ACCIDENTE_TRANSITO','LICENCIA_MATERNIDAD','LICENCIA_PATERNIDAD','OTRO') THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El origen de incapacidad no es valido.';
        END IF;

        SELECT ID_TIPO_NOVEDAD INTO V_ID_TIPO
        FROM bbf_tipos_novedad WHERE CODIGO='INCAPACIDAD' AND ACTIVO=1 LIMIT 1;
        IF V_ID_TIPO IS NULL THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El tipo INCAPACIDAD no esta disponible.';
        END IF;

        SET V_DIAS=DATEDIFF(P_FECHA_FIN,P_FECHA_INICIO)+1;
        START TRANSACTION;
        INSERT INTO bbf_novedades_empleado
        (ID_EMPLEADO,ID_TIPO_NOVEDAD,FECHA_INICIO,FECHA_FIN,NUMERO_DIAS,MOTIVO,OBSERVACIONES,ID_REGISTRADO_POR,CLIENT_UUID,ORIGEN_REGISTRO,FECHA_CAPTURA_DISPOSITIVO,ID_DISPOSITIVO)
        VALUES
        (P_ID_EMPLEADO,V_ID_TIPO,P_FECHA_INICIO,P_FECHA_FIN,V_DIAS,NULLIF(TRIM(P_DIAGNOSTICO),''),NULLIF(TRIM(P_OBSERVACIONES),''),P_ID_USUARIO,V_CLIENT_UUID,V_ORIGEN_REGISTRO,P_FECHA_CAPTURA,V_ID_DISPOSITIVO);
        IF V_DUP_CLIENT_UUID = 1 THEN
            ROLLBACK;
            SELECT N.ID_NOVEDAD, N.ID_REGISTRADO_POR, T.ES_INCAPACIDAD, I.ID_INCAPACIDAD, N.NUMERO_DIAS
              INTO V_EXISTENTE_ID, V_EXISTENTE_USUARIO, V_EXISTENTE_ES_INCAPACIDAD, V_EXISTENTE_INCAPACIDAD, V_EXISTENTE_DIAS
              FROM bbf_novedades_empleado N
              JOIN bbf_tipos_novedad T ON T.ID_TIPO_NOVEDAD = N.ID_TIPO_NOVEDAD
              LEFT JOIN bbf_incapacidades I ON I.ID_NOVEDAD = N.ID_NOVEDAD
             WHERE N.CLIENT_UUID = V_CLIENT_UUID
             LIMIT 1;
            IF V_EXISTENTE_ID IS NOT NULL AND V_EXISTENTE_USUARIO = P_ID_USUARIO AND IFNULL(V_EXISTENTE_ES_INCAPACIDAD, 0) = 1 AND V_EXISTENTE_INCAPACIDAD IS NOT NULL THEN
                SELECT V_EXISTENTE_ID AS ID_NOVEDAD, V_EXISTENTE_INCAPACIDAD AS ID_INCAPACIDAD, V_EXISTENTE_DIAS AS NUMERO_DIAS;
                LEAVE bloque_incapacidad;
            END IF;
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El client_uuid ya fue utilizado por otro usuario.';
        END IF;
        SET V_ID_NOVEDAD=LAST_INSERT_ID();

        INSERT INTO bbf_incapacidades
        (ID_NOVEDAD,ID_EPS,NUMERO_CERTIFICADO,NUMERO_RADICADO,DIAGNOSTICO,CODIGO_CIE10,
         ORIGEN_INCAPACIDAD,ENTIDAD_EMISORA,ES_PRORROGA,ID_INCAPACIDAD_ORIGEN,FECHA_RADICACION,OBSERVACIONES_MEDICAS)
        VALUES
        (V_ID_NOVEDAD,P_ID_EPS,NULLIF(TRIM(P_NUMERO_CERTIFICADO),''),NULLIF(TRIM(P_NUMERO_RADICADO),''),
         NULLIF(TRIM(P_DIAGNOSTICO),''),NULLIF(UPPER(TRIM(P_CODIGO_CIE10)),''),V_ORIGEN,
         NULLIF(TRIM(P_ENTIDAD_EMISORA),''),IFNULL(P_ES_PRORROGA,0),P_ID_INCAPACIDAD_ORIGEN,
         P_FECHA_RADICACION,NULLIF(TRIM(P_OBSERVACIONES),''));
        SET V_ID_INCAPACIDAD=LAST_INSERT_ID();

        INSERT INTO bbf_novedad_historial
        (ID_NOVEDAD,ACCION,ESTADO_NUEVO,DETALLE,ID_USUARIO)
        VALUES (V_ID_NOVEDAD,'CREACION','REGISTRADA','Incapacidad registrada.',P_ID_USUARIO);
        COMMIT;

        SELECT V_ID_NOVEDAD AS ID_NOVEDAD, V_ID_INCAPACIDAD AS ID_INCAPACIDAD, V_DIAS AS NUMERO_DIAS;
    END bloque_incapacidad;
END ;;

DELIMITER ;

-- ------------------------------------------------------------
-- 4. Post-check de solo lectura (idempotente): evidencia QA
--    de replay. El primer SELECT debe devolver 0 filas.
-- ------------------------------------------------------------
SELECT `CLIENT_UUID`, COUNT(*) AS `TOTAL`
  FROM `bbf_novedades_empleado`
 WHERE `CLIENT_UUID` IS NOT NULL
 GROUP BY `CLIENT_UUID`
HAVING COUNT(*) > 1;

SELECT `ORIGEN_REGISTRO`, COUNT(*) AS `TOTAL`
  FROM `bbf_novedades_empleado`
 GROUP BY `ORIGEN_REGISTRO`;
-- ============================================================
