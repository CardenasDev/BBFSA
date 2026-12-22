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
