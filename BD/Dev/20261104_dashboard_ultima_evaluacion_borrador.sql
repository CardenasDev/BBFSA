-- ============================================================
-- BBF SisAdmin - Ajuste Dashboard: última evaluación en BORRADOR
-- Archivo: BD/Dev/20261104_dashboard_ultima_evaluacion_borrador.sql
-- ============================================================

DROP PROCEDURE IF EXISTS `SP_BBF_DASHBOARD_ULTIMA_EVALUACION_OBTENER`;

DELIMITER ;;

CREATE DEFINER=`root`@`localhost` PROCEDURE `SP_BBF_DASHBOARD_ULTIMA_EVALUACION_OBTENER`()
BEGIN
    DECLARE V_ID_EVALUACION     INT            DEFAULT NULL;
    DECLARE V_TOTAL_CAMAS       DECIMAL(18,2)  DEFAULT 0.00;
    DECLARE V_TOTAL_META        DECIMAL(18,2)  DEFAULT 0.00;
    DECLARE V_TOTAL_EMPLEADOS   INT            DEFAULT 0;

    -- 1) Última evaluación en construcción (BORRADOR) iniciada a la fecha actual
    SELECT `ID_EVALUACION`
      INTO V_ID_EVALUACION
    FROM `bbf_evaluaciones`
    WHERE `ESTADO` = 'BORRADOR'
      AND `ELIMINADO` = 0
      AND `FECHA_INICIO` <= CURRENT_DATE()
    ORDER BY `ANIO` DESC, `NUMERO_SEMANA` DESC
    LIMIT 1;

    -- 2) Sin datos: result set vacío con la misma forma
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

        -- 4) Payload único para la card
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

DELIMITER ;
