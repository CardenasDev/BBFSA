-- ============================================================
-- BBF SisAdmin - Renombrar labor "Reporte Fito" a "Manejo de Camas"
-- ============================================================

UPDATE `bbf_evaluacion_labores`
SET `NOMBRE` = 'Manejo de Camas',
    `DESCRIPCION` = 'Labor de manejo de camas',
    `UPDATED_AT` = CURRENT_TIMESTAMP()
WHERE `CODIGO` = 'REPORTE_FITO'
   OR LOWER(`NOMBRE`) LIKE '%reporte%fito%'
   OR LOWER(`NOMBRE`) LIKE '%fitosanitario%';
