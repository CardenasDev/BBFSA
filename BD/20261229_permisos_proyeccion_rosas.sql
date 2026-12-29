-- Permisos para el módulo de Proyección semanal de producción de rosas (PRD1229)
-- Se insertan en la tabla bbf_permisos (ya existente)

INSERT IGNORE INTO `bbf_permisos` (`CODIGO`, `NOMBRE`, `DESCRIPCION`, `MODULO`, `ACTIVO`, `CREATED_AT`, `UPDATED_AT`) VALUES
('PROYECCIONES_VER', 'Ver proyecciones semanales', 'Permite consultar variedades, bloques, semanas y la proyección calculada.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL),
('PROYECCIONES_CREAR', 'Crear semanas y capturar muestras', 'Permite crear semanas de proyección, inicializar muestras y registrar valores de captura.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL),
('PROYECCIONES_EDITAR', 'Editar semanas y muestras', 'Permite cambiar el estado de una semana y actualizar valores de muestra.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL),
('PROYECCIONES_ADMINISTRAR', 'Administrar catálogos de proyección', 'Permite crear, actualizar y activar/inactivar variedades y bloques.', 'PROYECCIONES', 1, CURRENT_TIMESTAMP, NULL);
