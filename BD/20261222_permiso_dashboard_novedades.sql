-- ============================================================
-- BBF SisAdmin - Patch: Permiso DASHBOARD_NOVEDADES_VER
-- Archivo: BD/20261222_permiso_dashboard_novedades.sql
-- Motor: MySQL 8.0 / MariaDB 10.4+ (utf8mb4)
-- Descripcion: Nuevo permiso para que el card "Resumen de
--   Novedades" del dashboard sea visible. El card depende de
--   este permiso (no de NOVEDADES_VER); el endpoint
--   GET /novelties/panel sigue requiriendo NOVEDADES_VER.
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
