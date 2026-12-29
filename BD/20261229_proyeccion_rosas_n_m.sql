-- MySQL/MariaDB script completo para el módulo de Proyección semanal de producción de rosas (PRD1229)
-- Modelo: N:M; cada asignación guarda sus camas y una variedad puede repetirse en el mismo bloque.
-- Fecha: 2026-12-29
-- Listo para ejecutar en cualquier cliente MySQL/MariaDB

SET @OLD_CHARACTER_SET_CLIENT = @@CHARACTER_SET_CLIENT;
SET NAMES utf8mb4;
SET @OLD_TIME_ZONE = @@TIME_ZONE;
SET TIME_ZONE = '+00:00';
SET @OLD_UNIQUE_CHECKS = @@UNIQUE_CHECKS, UNIQUE_CHECKS = 0;
SET @OLD_FOREIGN_KEY_CHECKS = @@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS = 0;
SET @OLD_SQL_MODE = @@SQL_MODE, SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';
SET @OLD_SQL_NOTES = @@SQL_NOTES, SQL_NOTES = 0;

-- ============================================================================
-- 1. TABLAS
-- ============================================================================

-- Variedades
DROP TABLE IF EXISTS `bbf_proyeccion_variedades`;
CREATE TABLE `bbf_proyeccion_variedades` (
  `ID_VARIEDAD` int(11) NOT NULL AUTO_INCREMENT,
  `NOMBRE` varchar(150) NOT NULL,
  `COLOR` varchar(50) NOT NULL,
  `CODIGO_HEX` varchar(7) DEFAULT NULL,
  `ACTIVO` tinyint(1) NOT NULL DEFAULT 1,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_VARIEDAD`),
  UNIQUE KEY `UQ_BBF_PROY_VARIEDADES_NOMBRE` (`NOMBRE`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bloques (sin variedad ni camas - eso va en la tabla intermedia)
DROP TABLE IF EXISTS `bbf_proyeccion_bloques`;
CREATE TABLE `bbf_proyeccion_bloques` (
  `ID_BLOQUE` int(11) NOT NULL AUTO_INCREMENT,
  `NOMBRE` varchar(150) NOT NULL,
  `ACTIVO` tinyint(1) NOT NULL DEFAULT 1,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_BLOQUE`),
  UNIQUE KEY `UQ_BBF_PROY_BLOQUES_NOMBRE` (`NOMBRE`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Asignaciones de camas por bloque y variedad; se permiten varias filas de la misma variedad por bloque.
DROP TABLE IF EXISTS `bbf_proyeccion_bloque_variedad`;
CREATE TABLE `bbf_proyeccion_bloque_variedad` (
  `ID_BLOQUE_VARIEDAD` int(11) NOT NULL AUTO_INCREMENT,
  `ID_BLOQUE` int(11) NOT NULL,
  `ID_VARIEDAD` int(11) NOT NULL,
  `NUMERO_REAL_CAMAS` int(11) NOT NULL DEFAULT 0,
  `ACTIVO` tinyint(1) NOT NULL DEFAULT 1,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_BLOQUE_VARIEDAD`),
  KEY `IDX_BBF_PROY_BV_BLOQUE_VARIEDAD` (`ID_BLOQUE`, `ID_VARIEDAD`),
  KEY `FK_BBF_PROY_BV_BLOQUE` (`ID_BLOQUE`),
  KEY `FK_BBF_PROY_BV_VARIEDAD` (`ID_VARIEDAD`),
  CONSTRAINT `FK_BBF_PROY_BV_BLOQUE` FOREIGN KEY (`ID_BLOQUE`) REFERENCES `bbf_proyeccion_bloques` (`ID_BLOQUE`) ON DELETE CASCADE,
  CONSTRAINT `FK_BBF_PROY_BV_VARIEDAD` FOREIGN KEY (`ID_VARIEDAD`) REFERENCES `bbf_proyeccion_variedades` (`ID_VARIEDAD`),
  CONSTRAINT `CK_BBF_PROY_BV_CAMAS` CHECK (`NUMERO_REAL_CAMAS` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Semanas
DROP TABLE IF EXISTS `bbf_proyecciones_semanales`;
CREATE TABLE `bbf_proyecciones_semanales` (
  `ID_PROYECCION_SEMANA` int(11) NOT NULL AUTO_INCREMENT,
  `ANIO` smallint(6) NOT NULL,
  `NUMERO_SEMANA` int(11) NOT NULL,
  `NOMBRE_SEMANA` varchar(100) DEFAULT NULL,
  `FECHA_INICIO` date NOT NULL,
  `FECHA_FIN` date DEFAULT NULL,
  `ESTADO` enum('BORRADOR','EN_PROCESO','COMPLETADA','CERRADA') NOT NULL DEFAULT 'BORRADOR',
  `OBSERVACIONES` text DEFAULT NULL,
  `ID_USUARIO_CREA` int(11) NOT NULL,
  `ELIMINADO` tinyint(1) NOT NULL DEFAULT 0,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_PROYECCION_SEMANA`),
  UNIQUE KEY `UQ_BBF_PROY_SEMANA_ANIO_SEMANA` (`ANIO`,`NUMERO_SEMANA`),
  KEY `FK_BBF_PROY_SEMANA_USUARIO_CREA` (`ID_USUARIO_CREA`),
  CONSTRAINT `FK_BBF_PROY_SEMANA_USUARIO_CREA` FOREIGN KEY (`ID_USUARIO_CREA`) REFERENCES `bbf_usuarios` (`ID_USUARIO`),
  CONSTRAINT `CK_BBF_PROY_SEMANA_FECHAS` CHECK (`FECHA_FIN` IS NULL OR `FECHA_FIN` >= `FECHA_INICIO`),
  CONSTRAINT `CK_BBF_PROY_SEMANA_SEMANA` CHECK (`NUMERO_SEMANA` BETWEEN 1 AND 53)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Muestras
DROP TABLE IF EXISTS `bbf_proyeccion_muestras`;
CREATE TABLE `bbf_proyeccion_muestras` (
  `ID_MUESTRA` int(11) NOT NULL AUTO_INCREMENT,
  `ID_PROYECCION_SEMANA` int(11) NOT NULL,
  `ID_BLOQUE` int(11) NOT NULL,
  `NUMERO_ESPACIO` int(11) NOT NULL,
  `VALOR` int(11) NOT NULL DEFAULT 0,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_MUESTRA`),
  UNIQUE KEY `UQ_BBF_PROY_MUESTRA_SEMANA_BLOQUE_ESPACIO` (`ID_PROYECCION_SEMANA`,`ID_BLOQUE`,`NUMERO_ESPACIO`),
  KEY `FK_BBF_PROY_MUESTRA_SEMANA` (`ID_PROYECCION_SEMANA`),
  KEY `FK_BBF_PROY_MUESTRA_BLOQUE` (`ID_BLOQUE`),
  CONSTRAINT `FK_BBF_PROY_MUESTRA_SEMANA` FOREIGN KEY (`ID_PROYECCION_SEMANA`) REFERENCES `bbf_proyecciones_semanales` (`ID_PROYECCION_SEMANA`) ON DELETE CASCADE,
  CONSTRAINT `FK_BBF_PROY_MUESTRA_BLOQUE` FOREIGN KEY (`ID_BLOQUE`) REFERENCES `bbf_proyeccion_bloques` (`ID_BLOQUE`) ON DELETE CASCADE,
  CONSTRAINT `CK_BBF_PROY_MUESTRA_ESPACIO` CHECK (`NUMERO_ESPACIO` BETWEEN 1 AND 8),
  CONSTRAINT `CK_BBF_PROY_MUESTRA_VALOR` CHECK (`VALOR` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. PROCEDIMIENTOS ALMACENADOS (compatible con MariaDB - usa RESIGNAL)
-- ============================================================================

DELIMITER //

-- Variedades
DROP PROCEDURE IF EXISTS `SP_BBF_PROY_VARIEDADES_LISTAR`//
CREATE PROCEDURE `SP_BBF_PROY_VARIEDADES_LISTAR`(IN P_INCLUDE_INACTIVE INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT id_variedad, nombre, color, codigo_hex, activo
    FROM bbf_proyeccion_variedades
    WHERE P_INCLUDE_INACTIVE = 1 OR activo = 1
    ORDER BY nombre ASC;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_VARIEDAD_GUARDAR`//
CREATE PROCEDURE `SP_BBF_PROY_VARIEDAD_GUARDAR`(
    IN P_ID INT,
    IN P_NOMBRE VARCHAR(150),
    IN P_COLOR VARCHAR(50),
    IN P_CODIGO_HEX VARCHAR(7),
    IN P_ACTIVO INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF P_ID IS NULL OR P_ID = 0 THEN
        INSERT INTO bbf_proyeccion_variedades (nombre, color, codigo_hex, activo)
        VALUES (P_NOMBRE, P_COLOR, P_CODIGO_HEX, P_ACTIVO);
        SELECT LAST_INSERT_ID() AS id_variedad;
    ELSE
        UPDATE bbf_proyeccion_variedades
        SET nombre = P_NOMBRE, color = P_COLOR, codigo_hex = P_CODIGO_HEX, activo = P_ACTIVO
        WHERE id_variedad = P_ID;
        SELECT P_ID AS id_variedad;
    END IF;
END//

-- Bloques
DROP PROCEDURE IF EXISTS `SP_BBF_PROY_BLOQUES_LISTAR`//
CREATE PROCEDURE `SP_BBF_PROY_BLOQUES_LISTAR`(IN P_INCLUDE_INACTIVE INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT b.id_bloque, b.nombre, b.activo
    FROM bbf_proyeccion_bloques b
    WHERE P_INCLUDE_INACTIVE = 1 OR b.activo = 1
    ORDER BY b.nombre ASC;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_BLOQUE_GUARDAR`//
CREATE PROCEDURE `SP_BBF_PROY_BLOQUE_GUARDAR`(
    IN P_ID INT,
    IN P_NOMBRE VARCHAR(150),
    IN P_ACTIVO INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF P_ID IS NULL OR P_ID = 0 THEN
        INSERT INTO bbf_proyeccion_bloques (nombre, activo)
        VALUES (P_NOMBRE, P_ACTIVO);
        SELECT LAST_INSERT_ID() AS id_bloque;
    ELSE
        UPDATE bbf_proyeccion_bloques
        SET nombre = P_NOMBRE, activo = P_ACTIVO
        WHERE id_bloque = P_ID;
        SELECT P_ID AS id_bloque;
    END IF;
END//

-- Bloque x Variedad
DROP PROCEDURE IF EXISTS `SP_BBF_PROY_BLOQUE_VARIEDADES_LISTAR`//
CREATE PROCEDURE `SP_BBF_PROY_BLOQUE_VARIEDADES_LISTAR`(IN P_ID_BLOQUE INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT bv.id_bloque_variedad, bv.id_bloque, bv.id_variedad, v.nombre AS variedad, v.color AS color,
           bv.numero_real_camas, bv.activo
    FROM bbf_proyeccion_bloque_variedad bv
    INNER JOIN bbf_proyeccion_variedades v ON v.id_variedad = bv.id_variedad
    WHERE bv.id_bloque = P_ID_BLOQUE
    ORDER BY v.nombre ASC;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_BLOQUE_VARIEDAD_GUARDAR`//
CREATE PROCEDURE `SP_BBF_PROY_BLOQUE_VARIEDAD_GUARDAR`(
    IN P_ID INT,
    IN P_ID_BLOQUE INT,
    IN P_ID_VARIEDAD INT,
    IN P_NUMERO_REAL_CAMAS INT,
    IN P_ACTIVO INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF P_ID IS NULL OR P_ID = 0 THEN
        INSERT INTO bbf_proyeccion_bloque_variedad (id_bloque, id_variedad, numero_real_camas, activo)
        VALUES (P_ID_BLOQUE, P_ID_VARIEDAD, P_NUMERO_REAL_CAMAS, P_ACTIVO);
        SELECT LAST_INSERT_ID() AS id_bloque_variedad;
    ELSE
        UPDATE bbf_proyeccion_bloque_variedad
        SET id_variedad = P_ID_VARIEDAD, numero_real_camas = P_NUMERO_REAL_CAMAS, activo = P_ACTIVO
        WHERE id_bloque_variedad = P_ID;
        SELECT P_ID AS id_bloque_variedad;
    END IF;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_BLOQUE_VARIEDAD_ELIMINAR`//
CREATE PROCEDURE `SP_BBF_PROY_BLOQUE_VARIEDAD_ELIMINAR`(IN P_ID INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    DELETE FROM bbf_proyeccion_bloque_variedad WHERE id_bloque_variedad = P_ID;
    SELECT P_ID AS id_bloque_variedad_eliminado;
END//

-- Semanas
DROP PROCEDURE IF EXISTS `SP_BBF_PROY_SEMANAS_LISTAR`//
CREATE PROCEDURE `SP_BBF_PROY_SEMANAS_LISTAR`()
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT id_proyeccion_semana, anio, numero_semana, nombre_semana, fecha_inicio, fecha_fin,
           estado, observaciones, id_usuario_crea, eliminado, created_at, updated_at
    FROM bbf_proyecciones_semanales
    WHERE eliminado = 0
    ORDER BY anio DESC, numero_semana DESC;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_SEMANA_GUARDAR`//
CREATE PROCEDURE `SP_BBF_PROY_SEMANA_GUARDAR`(
    IN P_ID INT,
    IN P_ANIO INT,
    IN P_NUMERO_SEMANA INT,
    IN P_NOMBRE_SEMANA VARCHAR(100),
    IN P_FECHA_INICIO DATE,
    IN P_FECHA_FIN DATE,
    IN P_ESTADO VARCHAR(20),
    IN P_OBSERVACIONES TEXT,
    IN P_ID_USUARIO INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF P_ID IS NULL OR P_ID = 0 THEN
        INSERT INTO bbf_proyecciones_semanales (anio, numero_semana, nombre_semana, fecha_inicio, fecha_fin, estado, observaciones, id_usuario_crea)
        VALUES (P_ANIO, P_NUMERO_SEMANA, P_NOMBRE_SEMANA, P_FECHA_INICIO, P_FECHA_FIN, P_ESTADO, P_OBSERVACIONES, P_ID_USUARIO);
        SELECT LAST_INSERT_ID() AS id_proyeccion_semana;
    ELSE
        UPDATE bbf_proyecciones_semanales
        SET anio = P_ANIO, numero_semana = P_NUMERO_SEMANA, nombre_semana = P_NOMBRE_SEMANA,
            fecha_inicio = P_FECHA_INICIO, fecha_fin = P_FECHA_FIN, estado = P_ESTADO, observaciones = P_OBSERVACIONES
        WHERE id_proyeccion_semana = P_ID;
        SELECT P_ID AS id_proyeccion_semana;
    END IF;
END//

-- Muestras
DROP PROCEDURE IF EXISTS `SP_BBF_PROY_MUESTRAS_LISTAR`//
CREATE PROCEDURE `SP_BBF_PROY_MUESTRAS_LISTAR`(
    IN P_ID_SEMANA INT,
    IN P_ID_BLOQUE INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT id_muestra, id_proyeccion_semana, id_bloque, numero_espacio, valor, created_at, updated_at
    FROM bbf_proyeccion_muestras
    WHERE id_proyeccion_semana = P_ID_SEMANA AND id_bloque = P_ID_BLOQUE
    ORDER BY numero_espacio ASC;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_MUESTRA_GUARDAR`//
CREATE PROCEDURE `SP_BBF_PROY_MUESTRA_GUARDAR`(
    IN P_ID_SEMANA INT,
    IN P_ID_BLOQUE INT,
    IN P_NUMERO_ESPACIO INT,
    IN P_VALOR INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    IF EXISTS (SELECT 1 FROM bbf_proyeccion_muestras WHERE id_proyeccion_semana = P_ID_SEMANA AND id_bloque = P_ID_BLOQUE AND numero_espacio = P_NUMERO_ESPACIO) THEN
        UPDATE bbf_proyeccion_muestras
        SET valor = P_VALOR
        WHERE id_proyeccion_semana = P_ID_SEMANA AND id_bloque = P_ID_BLOQUE AND numero_espacio = P_NUMERO_ESPACIO;
        SELECT id_muestra, id_proyeccion_semana, id_bloque, numero_espacio, valor
        FROM bbf_proyeccion_muestras
        WHERE id_proyeccion_semana = P_ID_SEMANA AND id_bloque = P_ID_BLOQUE AND numero_espacio = P_NUMERO_ESPACIO;
    ELSE
        INSERT INTO bbf_proyeccion_muestras (id_proyeccion_semana, id_bloque, numero_espacio, valor)
        VALUES (P_ID_SEMANA, P_ID_BLOQUE, P_NUMERO_ESPACIO, P_VALOR);
        SELECT LAST_INSERT_ID() AS id_muestra, P_ID_SEMANA AS id_proyeccion_semana, P_ID_BLOQUE AS id_bloque, P_NUMERO_ESPACIO AS numero_espacio, P_VALOR AS valor;
    END IF;
END//

DROP PROCEDURE IF EXISTS `SP_BBF_PROY_SEMANA_INICIAR_MUESTRAS`//
CREATE PROCEDURE `SP_BBF_PROY_SEMANA_INICIAR_MUESTRAS`(IN P_ID_SEMANA INT)
BEGIN
    DECLARE v_id_bloque INT;
    DECLARE v_espacio INT;
    DECLARE done INT DEFAULT FALSE;
    DECLARE cur_bloques CURSOR FOR
        SELECT id_bloque FROM bbf_proyeccion_bloques WHERE activo = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;

    OPEN cur_bloques;
    read_loop: LOOP
        FETCH cur_bloques INTO v_id_bloque;
        IF done THEN
            LEAVE read_loop;
        END IF;
        SET v_espacio = 1;
        WHILE v_espacio <= 8 DO
            IF NOT EXISTS (SELECT 1 FROM bbf_proyeccion_muestras WHERE id_proyeccion_semana = P_ID_SEMANA AND id_bloque = v_id_bloque AND numero_espacio = v_espacio) THEN
                INSERT INTO bbf_proyeccion_muestras (id_proyeccion_semana, id_bloque, numero_espacio, valor)
                VALUES (P_ID_SEMANA, v_id_bloque, v_espacio, 0);
            END IF;
            SET v_espacio = v_espacio + 1;
        END WHILE;
    END LOOP;
    CLOSE cur_bloques;

    SELECT COUNT(*) AS muestras_inicializadas FROM bbf_proyeccion_muestras WHERE id_proyeccion_semana = P_ID_SEMANA;
END//

-- Proyección calculada
DROP PROCEDURE IF EXISTS `SP_BBF_PROY_CALCULADA`//
CREATE PROCEDURE `SP_BBF_PROY_CALCULADA`(IN P_ID_SEMANA INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SELECT b.id_bloque, b.nombre AS nombre_bloque,
           bv.id_bloque_variedad, bv.id_variedad, v.nombre AS variedad, v.color AS color,
           bv.numero_real_camas,
           GROUP_CONCAT(m.numero_espacio ORDER BY m.numero_espacio) AS espacios,
           GROUP_CONCAT(m.valor ORDER BY m.numero_espacio) AS valores
    FROM bbf_proyeccion_bloques b
    INNER JOIN bbf_proyeccion_bloque_variedad bv ON bv.id_bloque = b.id_bloque AND bv.activo = 1
    INNER JOIN bbf_proyeccion_variedades v ON v.id_variedad = bv.id_variedad AND v.activo = 1
    LEFT JOIN bbf_proyeccion_muestras m ON m.id_bloque = b.id_bloque AND m.id_proyeccion_semana = P_ID_SEMANA
    WHERE b.activo = 1
    GROUP BY b.id_bloque, b.nombre, bv.id_bloque_variedad, bv.id_variedad, v.nombre, v.color, bv.numero_real_camas
    ORDER BY b.nombre ASC, v.nombre ASC;
END//

DELIMITER ;

-- ============================================================================
-- 3. PERMISOS
-- ============================================================================

INSERT IGNORE INTO `bbf_permisos` (`CODIGO`, `NOMBRE`, `DESCRIPCION`, `MODULO`, `ACTIVO`, `CREATED_AT`, `UPDATED_AT`) VALUES
('PROYECCIONES_VER', 'Ver proyecciones semanales', 'Permite consultar variedades, bloques, semanas y la proyección calculada.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL),
('PROYECCIONES_CREAR', 'Crear semanas y capturar muestras', 'Permite crear semanas de proyección, inicializar muestras y registrar valores de captura.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL),
('PROYECCIONES_EDITAR', 'Editar semanas y muestras', 'Permite cambiar el estado de una semana y actualizar valores de muestra.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL),
('PROYECCIONES_ADMINISTRAR', 'Administrar catálogos de proyección', 'Permite crear, actualizar y activar/inactivar variedades, bloques y asignar variedades a bloques.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL);

-- ============================================================================
-- FIN - Restaurar configuración original
-- ============================================================================

SET TIME_ZONE = @OLD_TIME_ZONE;
SET FOREIGN_KEY_CHECKS = @OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS = @OLD_UNIQUE_CHECKS;
SET SQL_MODE = @OLD_SQL_MODE;
SET SQL_NOTES = @OLD_SQL_NOTES;
