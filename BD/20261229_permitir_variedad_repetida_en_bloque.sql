-- Quitar la restricción que impedía asignar la misma variedad varias veces a un bloque.
-- Conserva un índice no único para las consultas por bloque y variedad.
ALTER TABLE `bbf_proyeccion_bloque_variedad`
  DROP INDEX `UQ_BBF_PROY_BLOQUE_VARIEDAD`,
  ADD INDEX `IDX_BBF_PROY_BV_BLOQUE_VARIEDAD` (`ID_BLOQUE`, `ID_VARIEDAD`);
