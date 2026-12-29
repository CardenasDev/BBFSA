-- ============================================================
-- BBF SisAdmin - Deltas SQL para QA (cWeb) sobre baseline BD/QA/261226.sql
-- Generado: 2026-12-28
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Idempotente: se puede re-ejecutar sin borrar datos.
-- NO incluye baseline (DROP TABLE): solo deltas pendientes.
--
-- Fuentes (en orden obligatorio):
--   1. BD/Dev/20261218_firma_trabajador_contrato.sql (DEFINER normalizado)
--   2. BD/20261222_novedades_offline.sql             (SPs 10/18 parametros)
--   3. BD/20261222_sp_novedad_panel_gerencial.sql
--   4. BD/20261222_permiso_dashboard_novedades.sql
--
-- Ejecutar con la BD cWeb seleccionada, o por CLI:
--   mysql -h <host_qa> -u cDev -p --default-character-set=utf8mb4 cWeb < deltas_qa_sobre_261226.sql
-- ============================================================

USE `cWeb`;
-- ===== INICIO: BD\Dev\20261218_firma_trabajador_contrato.sql =====
-- ============================================================
-- BBF SisAdmin - Firma dibujada del trabajador en contratos
-- Delta: no reescribe los snapshots BD/PRD/* ni BD/QA/*
-- ============================================================

-- 1) Columna que conserva la URL publica relativa de la firma dibujada.
SET @bbf_tiene_firma_trabajador = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'bbf_empleado_contratos'
      AND COLUMN_NAME = 'FIRMA_TRABAJADOR_URL'
);

SET @bbf_sql_firma_trabajador = IF(
    @bbf_tiene_firma_trabajador = 0,
    'ALTER TABLE `bbf_empleado_contratos` ADD COLUMN `FIRMA_TRABAJADOR_URL` VARCHAR(500) DEFAULT NULL AFTER `ARCHIVO_CONTRATO_URL`',
    'SELECT 1'
);

PREPARE bbf_stmt_firma_trabajador FROM @bbf_sql_firma_trabajador;
EXECUTE bbf_stmt_firma_trabajador;
DEALLOCATE PREPARE bbf_stmt_firma_trabajador;

-- 2) Persistencia de la referencia (el archivo PNG se guarda en public/uploads/contracts/{id}/).
DROP PROCEDURE IF EXISTS `SP_BBF_CONTRATACION_CONTRATO_FIRMA_TRABAJADOR_GUARDAR`;

DELIMITER ;;

CREATE PROCEDURE `SP_BBF_CONTRATACION_CONTRATO_FIRMA_TRABAJADOR_GUARDAR`(
    IN P_ID_EMPLEADO_CONTRATO INT,
    IN P_FIRMA_TRABAJADOR_URL VARCHAR(500)
)
BEGIN
    DECLARE V_EXISTE_CONTRATO INT DEFAULT 0;
    DECLARE V_URL_ANTERIOR VARCHAR(500) DEFAULT NULL;

    SELECT COUNT(*), MAX(FIRMA_TRABAJADOR_URL)
    INTO V_EXISTE_CONTRATO, V_URL_ANTERIOR
    FROM bbf_empleado_contratos
    WHERE ID_EMPLEADO_CONTRATO = P_ID_EMPLEADO_CONTRATO
      AND IFNULL(ELIMINADO, 0) = 0;

    IF V_EXISTE_CONTRATO = 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'El contrato indicado no existe o fue eliminado.';
    END IF;

    UPDATE bbf_empleado_contratos
    SET FIRMA_TRABAJADOR_URL = P_FIRMA_TRABAJADOR_URL,
        UPDATED_AT = CURRENT_TIMESTAMP
    WHERE ID_EMPLEADO_CONTRATO = P_ID_EMPLEADO_CONTRATO
      AND IFNULL(ELIMINADO, 0) = 0;

    SELECT ROW_COUNT() AS FILAS_AFECTADAS,
           V_URL_ANTERIOR AS FIRMA_TRABAJADOR_URL_ANTERIOR;
END ;;

DELIMITER ;

-- 3) Lectura para generacion: la columna viaja en el bloque de firmas.
DROP PROCEDURE IF EXISTS `SP_BBF_CONTRATACION_CONTRATO_DATOS_GENERAR`;

DELIMITER ;;

CREATE PROCEDURE `SP_BBF_CONTRATACION_CONTRATO_DATOS_GENERAR`(
    IN P_ID_EMPLEADO_CONTRATO INT
)
BEGIN
    SELECT
        EC.ID_EMPLEADO_CONTRATO,
        EC.ID_EMPLEADO,

        E.ID_ASPIRANTE_ORIGEN,
        E.NUMERO_DOCUMENTO,
        E.NOMBRES,
        E.APELLIDOS,
        CONCAT(E.NOMBRES, ' ', E.APELLIDOS) AS NOMBRE_COMPLETO,
        E.CORREO,
        E.TELEFONO,
        E.FECHA_INGRESO,
        E.ESTADO_EMPLEADO,

        TD.NOMBRE AS TIPO_DOCUMENTO,

        FI.FECHA_NACIMIENTO,
        FI.LUGAR_NACIMIENTO,
        FI.NACIONALIDAD,
        FI.DEPARTAMENTO_NACIMIENTO,
        FI.CIUDAD_RESIDENCIA,
        FI.DEPARTAMENTO_RESIDENCIA,
        FI.DIRECCION_RESIDENCIA,
        FI.TELEFONO_ALTERNO,
        FI.CORREO_PERSONAL,
        FI.ESTADO_CIVIL,
        FI.NIVEL_EDUCATIVO,
        FI.PERSONAS_A_CARGO,
        FI.NUMERO_HIJOS,

        EC.ID_TIPO_CONTRATO,
        TC.NOMBRE AS TIPO_CONTRATO,

        EC.ID_PLANTILLA_CONTRATO,
        CP.NOMBRE_PLANTILLA,
        CP.CODIGO_FORMATO,
        CP.VERSION_FORMATO,
        CP.FECHA_VIGENCIA,
        CP.TIPO_CARGO_CONTRATO AS TIPO_CARGO_PLANTILLA,
        CP.ARCHIVO_PLANTILLA_URL,
        CP.ARCHIVO_PLANTILLA_RUTA,
        CP.FORMATO_SALIDA_DEFAULT,
        CP.CONFIG_CAMPOS_JSON,
        CP.VALORES_DEFAULT_JSON,

        EC.ID_AREA,
        A.NOMBRE AS AREA,
        EC.ID_CARGO,
        C.NOMBRE AS CARGO,

        EC.FECHA_INICIO,
        EC.FECHA_FIN,
        EC.DURACION_MESES,
        EC.SALARIO_BASE,
        EC.AUXILIO_TRANSPORTE,
        EC.PERIODO_PAGO,
        EC.LUGAR_LABORES,
        EC.NUMERO_CONTRATO,
        EC.TIPO_CARGO_CONTRATO,
        EC.OBJETO_OBRA_LABOR,
        EC.PRORROGA_DIAS,
        EC.CLAUSULA_FUNCIONES,
        EC.JORNADA_LABORAL,
        EC.PERIODO_PRUEBA_DIAS,
        EC.ESTADO_CONTRATO,
        EC.ARCHIVO_CONTRATO_URL,
        EC.FIRMA_TRABAJADOR_URL,
        EC.OBSERVACIONES,

        CURRENT_DATE() AS FECHA_GENERACION

    FROM bbf_empleado_contratos EC
    INNER JOIN bbf_empleados E
        ON E.ID_EMPLEADO = EC.ID_EMPLEADO
       AND IFNULL(E.ELIMINADO, 0) = 0
    LEFT JOIN bbf_tipos_documento TD
        ON TD.ID_TIPO_DOCUMENTO = E.ID_TIPO_DOCUMENTO
    LEFT JOIN bbf_empleado_ficha_ingreso FI
        ON FI.ID_EMPLEADO = E.ID_EMPLEADO
       AND IFNULL(FI.ELIMINADO, 0) = 0
    LEFT JOIN bbf_tipos_contrato TC
        ON TC.ID_TIPO_CONTRATO = EC.ID_TIPO_CONTRATO
    LEFT JOIN bbf_contrato_plantillas CP
        ON CP.ID_PLANTILLA_CONTRATO = EC.ID_PLANTILLA_CONTRATO
    LEFT JOIN bbf_areas A
        ON A.ID_AREA = EC.ID_AREA
    LEFT JOIN bbf_cargos C
        ON C.ID_CARGO = EC.ID_CARGO
    WHERE EC.ID_EMPLEADO_CONTRATO = P_ID_EMPLEADO_CONTRATO
      AND IFNULL(EC.ELIMINADO, 0) = 0
    LIMIT 1;
END ;;
DELIMITER ;
-- ===== FIN: BD\Dev\20261218_firma_trabajador_contrato.sql =====

-- ===== INICIO: BD\20261222_novedades_offline.sql =====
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
-- ===== FIN: BD\20261222_novedades_offline.sql =====

-- ===== INICIO: BD\20261222_sp_novedad_panel_gerencial.sql =====
-- ============================================================
-- BBF SisAdmin - Patch: SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER
-- Archivo: BD/20261222_sp_novedad_panel_gerencial.sql
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Descripcion: Panel gerencial del modulo de Novedades.
--   RS1: resumen global (empleados activos, total de novedades,
--        novedades en estado REGISTRADA o VALIDADA y total de
--        incapacidades con seguimiento).
--   RS2: empleados con novedades en estado REGISTRADA o
--        VALIDADA.
-- Idempotente: DROP PROCEDURE IF EXISTS + CREATE.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP PROCEDURE IF EXISTS `SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER`;

DELIMITER ;;

CREATE PROCEDURE `SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER`()
BEGIN
    -- Result set 1: resumen global
    SELECT
        (SELECT COUNT(*) FROM `bbf_empleados` `e`
          WHERE `e`.`ESTADO_EMPLEADO` = 'ACTIVO'
            AND IFNULL(`e`.`ELIMINADO`, 0) = 0) AS `TOTAL_EMPLEADOS_ACTIVOS`,
        (SELECT COUNT(*) FROM `bbf_novedades_empleado` `n`) AS `TOTAL_NOVEDADES`,
        (SELECT COUNT(*) FROM `bbf_novedades_empleado` `n`
          WHERE `n`.`ESTADO` IN ('REGISTRADA','VALIDADA')) AS `TOTAL_NOVEDADES_ACTIVAS`,
        (SELECT COUNT(DISTINCT `s`.`ID_INCAPACIDAD`) FROM `bbf_incapacidad_seguimiento` `s`) AS `TOTAL_INCAPACIDADES_CON_SEGUIMIENTO`;

    -- Result set 2: empleados con novedades activas
    SELECT
        `E`.`ID_EMPLEADO`,
        CONCAT_WS(' ', `E`.`NOMBRES`, `E`.`APELLIDOS`) AS `NOMBRE_COMPLETO`,
        `TN`.`CODIGO` AS `CODIGO_TIPO_NOVEDAD`,
        `TN`.`NOMBRE` AS `TIPO_NOVEDAD`,
        COUNT(DISTINCT `N`.`ID_NOVEDAD`) AS `TOTAL_NOVEDADES`,
        MIN(`N`.`FECHA_INICIO`) AS `FECHA_INICIO`,
        MAX(`N`.`FECHA_FIN`) AS `FECHA_FIN`,
        CASE WHEN MAX(`N`.`FECHA_FIN`) IS NULL THEN NULL
             ELSE DATEDIFF(MAX(`N`.`FECHA_FIN`), CURDATE()) END AS `DIAS_RESTANTES`
    FROM `bbf_novedades_empleado` `N`
    INNER JOIN `bbf_empleados` `E` ON `E`.`ID_EMPLEADO` = `N`.`ID_EMPLEADO`
    INNER JOIN `bbf_tipos_novedad` `TN` ON `TN`.`ID_TIPO_NOVEDAD` = `N`.`ID_TIPO_NOVEDAD`
    WHERE `N`.`ESTADO` IN ('REGISTRADA','VALIDADA')
    GROUP BY `E`.`ID_EMPLEADO`
    ORDER BY `NOMBRE_COMPLETO`, `FECHA_INICIO`;
END ;;

DELIMITER ;

SET FOREIGN_KEY_CHECKS = 1;

-- Verificacion sugerida:
--   CALL SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER();
-- ============================================================
-- ===== FIN: BD\20261222_sp_novedad_panel_gerencial.sql =====

-- ===== INICIO: BD\20261222_permiso_dashboard_novedades.sql =====
-- ============================================================
-- BBF SisAdmin - Patch: Permiso DASHBOARD_NOVEDADES_VER
-- Archivo: BD/20261222_permiso_dashboard_novedades.sql
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Descripcion: Nuevo permiso para que el card "Resumen de
--   Novedades" del dashboard sea visible y para consumir su
--   endpoint GET /novelties/panel. No depende de NOVEDADES_VER.
-- Idempotente: INSERT IGNORE por CODIGO unico.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 1. Permisos del sistema (INSERT IGNORE por CODIGO unico)
INSERT IGNORE INTO `bbf_permisos` (`CODIGO`,`NOMBRE`,`DESCRIPCION`,`MODULO`,`ACTIVO`) VALUES
('DASHBOARD_NOVEDADES_VER', 'Ver panel de novedades en el dashboard', 'Ver el resumen de novedades y los empleados con novedades activas en el dashboard ejecutivo.', 'DASHBOARD', 1);

-- 2. Asociar el permiso a los roles administrativos (SUPER_ADMIN / Administrador)
--    bbf_rol_permisos tiene UNIQUE (ID_ROL, ID_PERMISO) -> INSERT IGNORE es idempotente.
INSERT IGNORE INTO `bbf_rol_permisos` (`ID_ROL`, `ID_PERMISO`)
SELECT r.`ID_ROL`, p.`ID_PERMISO`
FROM `bbf_roles` r
JOIN `bbf_permisos` p
  ON p.`CODIGO` = 'DASHBOARD_NOVEDADES_VER'
WHERE UPPER(r.`NOMBRE`) IN ('SUPER_ADMIN', 'ADMINISTRADOR')
  AND IFNULL(r.`ELIMINADO`, 0) = 0;

SET FOREIGN_KEY_CHECKS = 1;

-- Verificacion sugerida:
--   SELECT CODIGO, NOMBRE FROM bbf_permisos WHERE CODIGO = 'DASHBOARD_NOVEDADES_VER';
-- ============================================================
-- ===== FIN: BD\20261222_permiso_dashboard_novedades.sql =====


-- ===== VERIFICACION (esperado: 10 | 18 | 4 | 1 | 1 | 1 | 1 | >=7) =====
SELECT 'SP_BBF_NOVEDAD_CREAR (params)' AS componente, COUNT(*) AS valor
  FROM information_schema.PARAMETERS
 WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = 'SP_BBF_NOVEDAD_CREAR'
UNION ALL
SELECT 'SP_BBF_INCAPACIDAD_CREAR (params)', COUNT(*)
  FROM information_schema.PARAMETERS
 WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = 'SP_BBF_INCAPACIDAD_CREAR'
UNION ALL
SELECT 'Columnas offline en bbf_novedades_empleado', COUNT(*)
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_novedades_empleado'
   AND COLUMN_NAME IN ('CLIENT_UUID','ORIGEN_REGISTRO','FECHA_CAPTURA_DISPOSITIVO','ID_DISPOSITIVO')
UNION ALL
SELECT 'FIRMA_TRABAJADOR_URL', COUNT(*)
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bbf_empleado_contratos'
   AND COLUMN_NAME = 'FIRMA_TRABAJADOR_URL'
UNION ALL
SELECT 'Permiso DASHBOARD_NOVEDADES_VER', COUNT(*)
  FROM bbf_permisos WHERE CODIGO = 'DASHBOARD_NOVEDADES_VER'
UNION ALL
SELECT 'SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER', COUNT(*)
  FROM information_schema.ROUTINES
 WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'SP_BBF_NOVEDAD_PANEL_GERENCIAL_OBTENER'
UNION ALL
SELECT 'SP_BBF_CONTRATACION_CONTRATO_FIRMA_TRABAJADOR_GUARDAR', COUNT(*)
  FROM information_schema.ROUTINES
 WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME = 'SP_BBF_CONTRATACION_CONTRATO_FIRMA_TRABAJADOR_GUARDAR'
UNION ALL
SELECT 'SP_BBF_EVALUACION_* (baseline)', COUNT(*)
  FROM information_schema.ROUTINES
 WHERE ROUTINE_SCHEMA = DATABASE() AND ROUTINE_NAME LIKE 'SP_BBF_EVALUACION_%';
