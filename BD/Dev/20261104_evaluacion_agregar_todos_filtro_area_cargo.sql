-- ============================================================
-- BBF SisAdmin - Módulo Evaluaciones
-- Archivo: BD/Dev/20261104_evaluacion_agregar_todos_filtro_area_cargo.sql
-- Motor: MySQL / MariaDB 10.4+ (utf8mb4)
-- Fecha: 2026-11-04
-- Descripción: Agrega filtros opcionales de Área y Cargo al SP
--   SP_BBF_EVALUACION_AGREGAR_EMPLEADOS_TODOS y crea el nuevo SP
--   SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES para el autocomplete
--   del componente de captura de evaluaciones.
-- ============================================================

DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_AGREGAR_EMPLEADOS_TODOS`;
DROP PROCEDURE IF EXISTS `SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES`;

DELIMITER ;;

-- ============================================================
-- SP 1: Agregar empleados activos con filtros opcionales de
--        Área y Cargo (retro-compatible: NULL = sin filtro)
-- ============================================================
CREATE DEFINER=`root`@`localhost` PROCEDURE `SP_BBF_EVALUACION_AGREGAR_EMPLEADOS_TODOS`(
    IN  P_ID_EVALUACION        INT,
    IN  P_ID_USUARIO           INT,
    IN  P_ID_AREA              INT,      -- NULL = todos los áreas
    IN  P_ID_CARGO             INT,      -- NULL = todos los cargos
    OUT P_INSERTADOS           INT,
    OUT P_OMITIDOS_DUPLICADOS  INT,
    OUT P_MENSAJE              VARCHAR(500)
)
BEGIN
    DECLARE V_ESTADO VARCHAR(20);

    -- Verificar que la evaluación exista y esté en estado editable
    SELECT `ESTADO` INTO V_ESTADO
    FROM `bbf_evaluaciones`
    WHERE `ID_EVALUACION` = P_ID_EVALUACION AND `ELIMINADO` = 0
    LIMIT 1;

    IF V_ESTADO IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'La evaluacion no existe o fue eliminada.';
    END IF;
    IF V_ESTADO IN ('COMPLETADA', 'CERRADA') THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'No se pueden agregar empleados a una evaluacion cerrada/completada.';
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
          WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION
            AND `EE`.`ID_EMPLEADO`   = `E`.`ID_EMPLEADO`
      );

    -- Insertar empleados que coinciden con el filtro y aún no están en la evaluación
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
          WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION
            AND `EE`.`ID_EMPLEADO`   = `E`.`ID_EMPLEADO`
      );

    SET P_INSERTADOS = ROW_COUNT();

    SET P_MENSAJE = CONCAT(
        'Proceso completado: ', P_INSERTADOS, ' empleados agregados, ',
        P_OMITIDOS_DUPLICADOS, ' ya participaban.'
    );

    -- Devolver la lista de empleados asignados a la evaluación (igual que antes)
    SELECT `EE`.*, `E`.`NUMERO_DOCUMENTO`,
           CONCAT_WS(' ', `E`.`NOMBRES`, `E`.`APELLIDOS`) AS `EMPLEADO`,
           `E`.`ESTADO_EMPLEADO`
    FROM `bbf_evaluacion_empleados` `EE`
    INNER JOIN `bbf_empleados` `E` ON `E`.`ID_EMPLEADO` = `EE`.`ID_EMPLEADO`
    WHERE `EE`.`ID_EVALUACION` = P_ID_EVALUACION
    ORDER BY `E`.`NOMBRES`, `E`.`APELLIDOS`;
END ;;

-- ============================================================
-- SP 2: Listar empleados activos disponibles para el autocomplete
--        del componente, con filtros opcionales de Área y Cargo.
--        Excluye los que ya están en la evaluación.
-- ============================================================
CREATE DEFINER=`root`@`localhost` PROCEDURE `SP_BBF_EVALUACION_EMPLEADOS_DISPONIBLES`(
    IN P_ID_EVALUACION INT,
    IN P_ID_AREA       INT,   -- NULL = todos los áreas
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
