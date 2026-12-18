-- MySQL dump 10.13  Distrib 8.4.13, for Linux (x86_64)
--
-- Host: gateway01.ap-southeast-1.prod.aws.tidbcloud.com    Database: tuyendung_ai
-- ------------------------------------------------------
-- Server version	8.0.11-TiDB-v8.5.3-serverless

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `cv`
--

DROP TABLE IF EXISTS `cv`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cv` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ung_vien_id` int NOT NULL,
  `ten_file` varchar(255) NOT NULL,
  `duong_dan` varchar(255) DEFAULT NULL,
  `loai_file` varchar(100) NOT NULL,
  `kich_thuoc` int DEFAULT NULL,
  `noi_dung` text DEFAULT NULL,
  `la_ban_chinh` tinyint(1) DEFAULT '1',
  `ngay_tai_len` date DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_cv_ung_vien` (`ung_vien_id`),
  CONSTRAINT `fk_cv_ung_vien` FOREIGN KEY (`ung_vien_id`) REFERENCES `ung_vien` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `danh_gia_phong_van`
--

DROP TABLE IF EXISTS `danh_gia_phong_van`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `danh_gia_phong_van` (
  `id` int NOT NULL AUTO_INCREMENT,
  `phong_van_id` int NOT NULL,
  `nguoi_danh_gia_id` int NOT NULL,
  `diem_json` json NOT NULL,
  `diem_tong` decimal(5,2) NOT NULL DEFAULT '0',
  `nhan_xet` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `de_xuat` enum('dat','can_nhac','rot','vong_tiep') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'can_nhac',
  `ngay_tao` date NOT NULL DEFAULT (CURRENT_DATE),
  `ngay_cap_nhat` date NOT NULL DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `uq_danh_gia_pv_nguoi` (`phong_van_id`,`nguoi_danh_gia_id`),
  KEY `idx_danh_gia_pv` (`phong_van_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `dot_tuyen`
--

DROP TABLE IF EXISTS `dot_tuyen`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `dot_tuyen` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ten_dot` varchar(200) NOT NULL,
  `mo_ta` text DEFAULT NULL,
  `trang_thai` enum('dang_tuyen','tam_dung','ket_thuc') NOT NULL DEFAULT 'dang_tuyen',
  `ngay_bat_dau` date DEFAULT NULL,
  `ngay_ket_thuc` date DEFAULT NULL,
  `nguoi_tao_id` int NOT NULL,
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  `ngay_cap_nhat` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_dot_tuyen_trang_thai` (`trang_thai`),
  KEY `idx_dot_tuyen_nguoi_tao` (`nguoi_tao_id`),
  CONSTRAINT `fk_dot_tuyen_nguoi_tao` FOREIGN KEY (`nguoi_tao_id`) REFERENCES `nguoi_dung` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `jd`
--

DROP TABLE IF EXISTS `jd`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `jd` (
  `id` int NOT NULL AUTO_INCREMENT,
  `dot_tuyen_id` int NOT NULL,
  `tieu_de` varchar(200) NOT NULL,
  `mo_ta` text DEFAULT NULL,
  `yeu_cau` text DEFAULT NULL,
  `quyen_loi` text DEFAULT NULL,
  `trang_thai` enum('cho_duyet','da_duyet','tu_choi','huy') NOT NULL DEFAULT 'da_duyet',
  `nguoi_duyet` int DEFAULT NULL,
  `nguoi_duyet_id` int DEFAULT NULL,
  `ngay_duyet` date DEFAULT NULL,
  `tieu_chi` json DEFAULT NULL,
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  `ngay_cap_nhat` date DEFAULT (CURRENT_DATE),
  `bo_phan` varchar(100) DEFAULT NULL,
  `dia_diem` varchar(200) DEFAULT NULL,
  `loai_hinh` varchar(50) DEFAULT NULL,
  `muc_luong` varchar(150) DEFAULT NULL,
  `han_nhan_ho_so` date DEFAULT NULL,
  `ky_nang` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_jd_dot_tuyen` (`dot_tuyen_id`),
  KEY `idx_jd_trang_thai` (`trang_thai`),
  KEY `idx_jd_nguoi_duyet` (`nguoi_duyet_id`),
  CONSTRAINT `fk_jd_dot_tuyen` FOREIGN KEY (`dot_tuyen_id`) REFERENCES `dot_tuyen` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_jd_nguoi_duyet` FOREIGN KEY (`nguoi_duyet_id`) REFERENCES `nguoi_dung` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `jd_lich_su_ai`
--

DROP TABLE IF EXISTS `jd_lich_su_ai`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `jd_lich_su_ai` (
  `id` int NOT NULL AUTO_INCREMENT,
  `jd_id` int NOT NULL,
  `y_tuong` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hoi_dap` json DEFAULT NULL,
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_jd_lich_su_ai_jd` (`jd_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `nguoi_dung`
--

DROP TABLE IF EXISTS `nguoi_dung`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `nguoi_dung` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ho_ten` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `mat_khau` varchar(255) NOT NULL,
  `vai_tro` enum('admin','manager','hr','interviewer') NOT NULL DEFAULT 'interviewer',
  `trang_thai` varchar(20) NOT NULL DEFAULT 'hoat_dong',
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  `ngay_sua` date NOT NULL DEFAULT (CURRENT_DATE),
  `so_dien_thoai` varchar(30) DEFAULT NULL,
  `phai_doi_mat_khau` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_nguoi_dung_vai_tro` (`vai_tro`),
  KEY `idx_nguoi_dung_trang_thai` (`trang_thai`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `phan_tich_ai`
--

DROP TABLE IF EXISTS `phan_tich_ai`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `phan_tich_ai` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ung_vien_id` int NOT NULL,
  `jd_id` int NOT NULL,
  `diem_phu_hop` decimal(5,2) DEFAULT NULL,
  `tom_tat` text DEFAULT NULL,
  `diem_manh` json DEFAULT NULL,
  `diem_yeu` json DEFAULT NULL,
  `canh_bao` json DEFAULT NULL,
  `de_xuat` text DEFAULT NULL,
  `du_lieu_phan_tich` json DEFAULT NULL,
  `trang_thai` enum('cho_xu_ly','dang_xu_ly','hoan_thanh','loi') NOT NULL DEFAULT 'cho_xu_ly',
  `ngay_phan_tich` date DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_ai_ung_vien` (`ung_vien_id`),
  KEY `idx_ai_jd` (`jd_id`),
  KEY `idx_ai_diem` (`diem_phu_hop`),
  CONSTRAINT `fk_ai_ung_vien` FOREIGN KEY (`ung_vien_id`) REFERENCES `ung_vien` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ai_jd` FOREIGN KEY (`jd_id`) REFERENCES `jd` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `phong_van`
--

DROP TABLE IF EXISTS `phong_van`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `phong_van` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ung_vien_id` int NOT NULL,
  `dot_tuyen_id` int NOT NULL,
  `thoi_gian` datetime NOT NULL,
  `hinh_thuc` enum('online','offline') DEFAULT 'online',
  `dia_diem` varchar(255) DEFAULT NULL,
  `ghi_chu` text DEFAULT NULL,
  `trang_thai` enum('da_len_lich','da_xac_nhan','da_phong_van','huy') DEFAULT 'da_len_lich',
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  `email_trang_thai` varchar(30) NOT NULL DEFAULT 'chua_gui',
  `email_loi` text DEFAULT NULL,
  `email_da_gui_luc` date DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_phong_van_ung_vien` (`ung_vien_id`),
  KEY `idx_phong_van_dot_tuyen` (`dot_tuyen_id`),
  KEY `idx_phong_van_thoi_gian` (`thoi_gian`),
  CONSTRAINT `fk_phong_van_ung_vien` FOREIGN KEY (`ung_vien_id`) REFERENCES `ung_vien` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_phong_van_dot_tuyen` FOREIGN KEY (`dot_tuyen_id`) REFERENCES `dot_tuyen` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `phong_van_nguoi_tham_gia`
--

DROP TABLE IF EXISTS `phong_van_nguoi_tham_gia`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `phong_van_nguoi_tham_gia` (
  `phong_van_id` int NOT NULL,
  `nguoi_dung_id` int NOT NULL,
  `ngay_tao` date NOT NULL DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`phong_van_id`,`nguoi_dung_id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_pv_tham_gia_nguoi_dung` (`nguoi_dung_id`),
  CONSTRAINT `fk_pv_tham_gia_lich` FOREIGN KEY (`phong_van_id`) REFERENCES `phong_van` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_pv_tham_gia_nguoi_dung` FOREIGN KEY (`nguoi_dung_id`) REFERENCES `nguoi_dung` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `quyet_dinh`
--

DROP TABLE IF EXISTS `quyet_dinh`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `quyet_dinh` (
  `id` int NOT NULL AUTO_INCREMENT,
  `phong_van_id` int DEFAULT NULL,
  `ung_vien_id` int NOT NULL,
  `dot_tuyen_id` int DEFAULT NULL,
  `nguoi_quyet_dinh_id` int NOT NULL,
  `ket_qua` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `muc_luong` decimal(15,2) DEFAULT NULL,
  `ghi_chu` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email_trang_thai` enum('chua_gui','da_gui','loi') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'chua_gui',
  `email_da_gui_luc` date DEFAULT NULL,
  `email_loi` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ngay_quyet_dinh` date NOT NULL DEFAULT (CURRENT_DATE),
  `ngay_cap_nhat` date NOT NULL DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `uq_quyet_dinh_pv` (`phong_van_id`),
  KEY `idx_quyet_dinh_ung_vien` (`ung_vien_id`),
  KEY `idx_quyet_dinh_dot_tuyen` (`dot_tuyen_id`),
  KEY `idx_quyet_dinh_nguoi` (`nguoi_quyet_dinh_id`),
  KEY `idx_quyet_dinh_ket_qua` (`ket_qua`),
  CONSTRAINT `fk_quyet_dinh_nguoi` FOREIGN KEY (`nguoi_quyet_dinh_id`) REFERENCES `nguoi_dung` (`id`),
  CONSTRAINT `fk_quyet_dinh_ung_vien` FOREIGN KEY (`ung_vien_id`) REFERENCES `ung_vien` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `thong_bao`
--

DROP TABLE IF EXISTS `thong_bao`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `thong_bao` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nguoi_dung_id` int NOT NULL,
  `tieu_de` varchar(150) NOT NULL,
  `noi_dung` text DEFAULT NULL,
  `loai` varchar(50) DEFAULT NULL,
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_thong_bao_nguoi_dung` (`nguoi_dung_id`),
  CONSTRAINT `fk_thong_bao_nguoi_dung` FOREIGN KEY (`nguoi_dung_id`) REFERENCES `nguoi_dung` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `tieu_chi_danh_gia`
--

DROP TABLE IF EXISTS `tieu_chi_danh_gia`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tieu_chi_danh_gia` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ten` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mo_ta` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trong_so` decimal(5,2) NOT NULL DEFAULT '1',
  `diem_toi_da` decimal(5,2) NOT NULL DEFAULT '10',
  `dang_dung` tinyint(1) NOT NULL DEFAULT '1',
  `thu_tu` int NOT NULL DEFAULT '0',
  `ngay_tao` date NOT NULL DEFAULT (CURRENT_DATE),
  `dot_tuyen_id` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_tieu_chi_dot_tuyen` (`dot_tuyen_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `ung_vien`
--

DROP TABLE IF EXISTS `ung_vien`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ung_vien` (
  `id` int NOT NULL AUTO_INCREMENT,
  `dot_tuyen_id` int NOT NULL,
  `ho_ten` varchar(150) NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `so_dien_thoai` varchar(30) DEFAULT NULL,
  `dia_chi` varchar(255) DEFAULT NULL,
  `linkedin` varchar(255) DEFAULT NULL,
  `github` varchar(255) DEFAULT NULL,
  `trang_thai` varchar(30) DEFAULT NULL,
  `ngay_tao` date DEFAULT (CURRENT_DATE),
  `ngay_cap_nhat` date DEFAULT (CURRENT_DATE),
  `diem_ghi_de` tinyint unsigned DEFAULT NULL,
  `de_xuat_ghi_de` varchar(40) DEFAULT NULL,
  `ly_do_ghi_de` text DEFAULT NULL,
  `nguoi_ghi_de_id` int DEFAULT NULL,
  `ngay_ghi_de` date DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_ung_vien_dot_tuyen` (`dot_tuyen_id`),
  KEY `idx_ung_vien_trang_thai` (`trang_thai`),
  KEY `idx_ung_vien_email` (`email`),
  CONSTRAINT `fk_ung_vien_dot_tuyen` FOREIGN KEY (`dot_tuyen_id`) REFERENCES `dot_tuyen` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-18 11:47:34
