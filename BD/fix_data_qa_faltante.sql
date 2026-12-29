-- ============================================================
-- BBF SisAdmin - Datos faltantes detectados en la verificacion de QA
-- Derivado de BD/verificar_data_qa.sql (query A2)
-- Idempotente: INSERT IGNORE + asignacion condicional.
--
-- NOTA: SALARIO_MINIMO 2027 NO se inserta por SQL. Se parametriza
-- desde la aplicacion: Pantalla "Parametricas > Parametros del sistema"
-- -> boton "Nueva vigencia salarial" (Front/system-parameters.component.ts),
-- que llama POST /api/parameters/system (permiso PARAMETROS_ADMINISTRAR)
-- y usa SP_BBF_PARAM_SISTEMA_GUARDAR con vigencia 2027-01-01..2027-12-31.
-- ============================================================

USE `cWeb`;
SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 1) Permisos ausentes exigidos por Back/routes/api.php (A2)
--    ARCHIVOS_LIMPIEZA_* provienen de BD/QA/2610221.sql (IDs 105/106);
--    CONTRATACION_EXAMENES_ELIMINAR no estaba en ningun script del repo.
--    NOTA: PARAMETROS_ADMINISTRAR ya existe y esta asignado a SUPER_ADMIN,
--    por lo que "Nueva vigencia salarial" queda habilitada tras este fix.
-- ------------------------------------------------------------
INSERT IGNORE INTO `bbf_permisos` (`CODIGO`,`NOMBRE`,`DESCRIPCION`,`MODULO`,`ACTIVO`) VALUES
('ARCHIVOS_LIMPIEZA_VER',          'Ver limpieza de archivos',      'Listar archivos del storage por fecha',                        'ARCHIVOS',      1),
('ARCHIVOS_LIMPIEZA_ELIMINAR',     'Eliminar archivos del storage', 'Eliminar permanentemente archivos seleccionados del storage', 'ARCHIVOS',      1),
('CONTRATACION_EXAMENES_ELIMINAR', 'Eliminar examenes medicos',     'Eliminar un examen medico registrado de un empleado',          'CONTRATACION', 1);

-- Asignacion a roles administrativos (mismo criterio que BD/20261222_permiso_dashboard_novedades.sql)
INSERT IGNORE INTO `bbf_rol_permisos` (`ID_ROL`, `ID_PERMISO`)
SELECT r.`ID_ROL`, p.`ID_PERMISO`
FROM `bbf_roles` r
JOIN `bbf_permisos` p
  ON p.`CODIGO` IN ('ARCHIVOS_LIMPIEZA_VER', 'ARCHIVOS_LIMPIEZA_ELIMINAR', 'CONTRATACION_EXAMENES_ELIMINAR')
WHERE UPPER(r.`NOMBRE`) IN ('SUPER_ADMIN', 'ADMINISTRADOR')
  AND IFNULL(r.`ELIMINADO`, 0) = 0;

-- ------------------------------------------------------------
-- 2) OPCIONAL - decision de perfiles de QA (NO ejecutado por defecto)
--    Descomentar solo si se quiere que los roles supervisor vean
--    el card de novedades o el KPI de empleados:
--
-- INSERT IGNORE INTO `bbf_rol_permisos` (`ID_ROL`, `ID_PERMISO`)
-- SELECT r.`ID_ROL`, p.`ID_PERMISO`
-- FROM `bbf_roles` r
-- JOIN `bbf_permisos` p ON p.`CODIGO` = 'DASHBOARD_NOVEDADES_VER'
-- WHERE UPPER(r.`NOMBRE`) IN ('SUPERVISOR', 'SUPERVISOR CULTIVO') AND r.ACTIVO = 1 AND r.ELIMINADO = 0;
--
-- INSERT IGNORE INTO `bbf_rol_permisos` (`ID_ROL`, `ID_PERMISO`)
-- SELECT r.`ID_ROL`, p.`ID_PERMISO`
-- FROM `bbf_roles` r
-- JOIN `bbf_permisos` p ON p.`CODIGO` = 'EMPLEADOS_KPI_VER'
-- WHERE UPPER(r.`NOMBRE`) = 'SUPERVISOR CULTIVO' AND r.ACTIVO = 1 AND r.ELIMINADO = 0;
-- ------------------------------------------------------------

-- ------------------------------------------------------------
-- 3) VERIFICACION (esperado: 3 filas activas con SUPER_ADMIN)
-- ------------------------------------------------------------
SELECT p.CODIGO, p.ACTIVO,
       (SELECT GROUP_CONCAT(r.NOMBRE ORDER BY r.NOMBRE SEPARATOR ', ')
          FROM `bbf_rol_permisos` rp
          JOIN `bbf_roles` r ON r.ID_ROL = rp.ID_ROL
         WHERE rp.ID_PERMISO = p.ID_PERMISO
           AND r.ACTIVO = 1 AND r.ELIMINADO = 0) AS roles_asignados
FROM `bbf_permisos` p
WHERE p.CODIGO IN ('ARCHIVOS_LIMPIEZA_VER', 'ARCHIVOS_LIMPIEZA_ELIMINAR', 'CONTRATACION_EXAMENES_ELIMINAR')
ORDER BY p.CODIGO;

-- Permiso que habilita "Nueva vigencia salarial" (esperado: SUPER_ADMIN)
SELECT p.CODIGO, p.ACTIVO,
       (SELECT GROUP_CONCAT(r.NOMBRE ORDER BY r.NOMBRE SEPARATOR ', ')
          FROM `bbf_rol_permisos` rp
          JOIN `bbf_roles` r ON r.ID_ROL = rp.ID_ROL
         WHERE rp.ID_PERMISO = p.ID_PERMISO
           AND r.ACTIVO = 1 AND r.ELIMINADO = 0) AS roles_asignados
FROM `bbf_permisos` p
WHERE p.CODIGO = 'PARAMETROS_ADMINISTRAR';
