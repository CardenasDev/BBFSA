-- ============================================================
-- BBF SisAdmin - Patch: Restaurar SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES
-- Archivo: BD/20261110_sp_evaluacion_empleados_disponibles.sql
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Fecha: 2026-11-10
-- Descripcion: Restaura el SP usado por el autocomplete de
--   Agregar Empleados a la evaluacion semanal. Es identico al
--   contenido en BD/20261110_script_bd_evaluaciones_dashboard_unificado.sql
--   (seccion 4.3b); use UNO u OTRO, no ambos a ciegas.
-- Idempotente: DROP PROCEDURE IF EXISTS + CREATE.
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES`;

DELIMITER ;;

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

DELIMITER ;

SET FOREIGN_KEY_CHECKS = 1;

-- Verificacion sugerida:
--   CALL SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES(2, 5, 9);
-- ============================================================
