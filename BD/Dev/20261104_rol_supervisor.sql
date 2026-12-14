-- ============================================================
-- BBF SisAdmin - Rol SUPERVISOR (Administrador de Consulta)
-- ============================================================

INSERT INTO `bbf_roles` (`NOMBRE`, `DESCRIPCION`, `ACTIVO`, `ELIMINADO`)
SELECT 'SUPERVISOR', 'Supervisor con acceso de consulta a KPI de rotación, última evaluación y evaluaciones.', 1, 0
WHERE NOT EXISTS (
    SELECT 1 FROM `bbf_roles` WHERE `NOMBRE` = 'SUPERVISOR'
);

INSERT IGNORE INTO `bbf_rol_permisos` (`ID_ROL`, `ID_PERMISO`)
SELECT r.`ID_ROL`, p.`ID_PERMISO`
FROM `bbf_roles` r
JOIN `bbf_permisos` p
  ON p.`CODIGO` IN (
        'DASHBOARD_VER',
        'EMPLEADOS_KPI_VER',
        'DASHBOARD_EVALUACION_ULTIMA_VER',
        'EVALUACIONES_VER'
  )
WHERE r.`NOMBRE` = 'SUPERVISOR';
