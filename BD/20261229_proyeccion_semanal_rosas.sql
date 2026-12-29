-- MySQL script para el módulo de Proyección semanal de producción de rosas (PRD1229)
-- Fecha: 2026-12-29
-- Tablas nuevas: 4
-- Permisos: se reutilizan bbf_permisos, bbf_roles, bbf_usuarios, bbf_rol_permisos (ya existentes)

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@character_set_client */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@time_zone */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@unique_checks, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@foreign_key_checks, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@sql_mode, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@sql_notes, SQL_NOTES=0 */;

--
-- Table structure for table `bbf_proyeccion_variedades`
--

DROP TABLE IF EXISTS `bbf_proyeccion_variedades`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bbf_proyeccion_variedades` (
  `ID_VARIEDAD` int(11) NOT NULL AUTO_INCREMENT,
  `NOMBRE` varchar(150) NOT NULL,
  `COLOR` varchar(50) NOT NULL,
  `CODIGO_HEX` varchar(7) DEFAULT NULL,
  `ACTIVO` tinyint(1) NOT NULL DEFAULT 1,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_VARIEDAD`),
  UNIQUE KEY `UQ_BBF_PROY_VARIEDADES_NOMBRE` (`NOMBRE`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `bbf_proyeccion_bloques`
--

DROP TABLE IF EXISTS `bbf_proyeccion_bloques`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bbf_proyeccion_bloques` (
  `ID_BLOQUE` int(11) NOT NULL AUTO_INCREMENT,
  `NOMBRE` varchar(150) NOT NULL,
  `ID_VARIEDAD` int(11) NOT NULL,
  `NUMERO_REAL_CAMAS` int(11) NOT NULL DEFAULT 0,
  `ACTIVO` tinyint(1) NOT NULL DEFAULT 1,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_BLOQUE`),
  UNIQUE KEY `UQ_BBF_PROY_BLOQUES_NOMBRE` (`NOMBRE`),
  KEY `FK_BBF_PROY_BLOQUE_VARIEDAD` (`ID_VARIEDAD`),
  CONSTRAINT `FK_BBF_PROY_BLOQUE_VARIEDAD` FOREIGN KEY (`ID_VARIEDAD`) REFERENCES `bbf_proyeccion_variedades` (`ID_VARIEDAD`),
  CONSTRAINT `CK_BBF_PROY_BLOQUE_CAMAS` CHECK (`NUMERO_REAL_CAMAS` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `bbf_proyecciones_semanales`
--

DROP TABLE IF EXISTS `bbf_proyecciones_semanales`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bbf_proyecciones_semanales` (
  `ID_PROYECCION_SEMANA` int(11) NOT NULL AUTO_INCREMENT,
  `ANIO` smallint(6) NOT NULL,
  `NUMERO_SEMANA` int(11) NOT NULL,
  `NOMBRE_SEMANA` varchar(100) DEFAULT NULL,
  `FECHA_INICIO` date NOT NULL,
  `FECHA_FIN` date DEFAULT NULL,
  `ESTADO` enum('BORRADOR','EN_PROCESO','COMPLETADA','CERRADA') NOT NULL DEFAULT 'BORRADOR',
  `OBSERVACIONES` text DEFAULT NULL,
  `ID_USUARIO_CREA` int(11) NOT NULL,
  `ELIMINADO` tinyint(1) NOT NULL DEFAULT 0,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_PROYECCION_SEMANA`),
  UNIQUE KEY `UQ_BBF_PROY_SEMANA_ANIO_SEMANA` (`ANIO`,`NUMERO_SEMANA`),
  KEY `FK_BBF_PROY_SEMANA_USUARIO_CREA` (`ID_USUARIO_CREA`),
  CONSTRAINT `FK_BBF_PROY_SEMANA_USUARIO_CREA` FOREIGN KEY (`ID_USUARIO_CREA`) REFERENCES `bbf_usuarios` (`ID_USUARIO`),
  CONSTRAINT `CK_BBF_PROY_SEMANA_FECHAS` CHECK (`FECHA_FIN` IS NULL OR `FECHA_FIN` >= `FECHA_INICIO`),
  CONSTRAINT `CK_BBF_PROY_SEMANA_SEMANA` CHECK (`NUMERO_SEMANA` BETWEEN 1 AND 53)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `bbf_proyeccion_muestras`
--

DROP TABLE IF EXISTS `bbf_proyeccion_muestras`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bbf_proyeccion_muestras` (
  `ID_MUESTRA` int(11) NOT NULL AUTO_INCREMENT,
  `ID_PROYECCION_SEMANA` int(11) NOT NULL,
  `ID_BLOQUE` int(11) NOT NULL,
  `NUMERO_ESPACIO` int(11) NOT NULL,
  `VALOR` int(11) NOT NULL DEFAULT 0,
  `CREATED_AT` datetime NOT NULL DEFAULT current_timestamp(),
  `UPDATED_AT` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ID_MUESTRA`),
  UNIQUE KEY `UQ_BBF_PROY_MUESTRA_SEMANA_BLOQUE_ESPACIO` (`ID_PROYECCION_SEMANA`,`ID_BLOQUE`,`NUMERO_ESPACIO`),
  KEY `FK_BBF_PROY_MUESTRA_SEMANA` (`ID_PROYECCION_SEMANA`),
  KEY `FK_BBF_PROY_MUESTRA_BLOQUE` (`ID_BLOQUE`),
  CONSTRAINT `FK_BBF_PROY_MUESTRA_SEMANA` FOREIGN KEY (`ID_PROYECCION_SEMANA`) REFERENCES `bbf_proyecciones_semanales` (`ID_PROYECCION_SEMANA`) ON DELETE CASCADE,
  CONSTRAINT `FK_BBF_PROY_MUESTRA_BLOQUE` FOREIGN KEY (`ID_BLOQUE`) REFERENCES `bbf_proyeccion_bloques` (`ID_BLOQUE`),
  CONSTRAINT `CK_BBF_PROY_MUESTRA_ESPACIO` CHECK (`NUMERO_ESPACIO` BETWEEN 1 AND 8),
  CONSTRAINT `CK_BBF_PROY_MUESTRA_VALOR` CHECK (`VALOR` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;
