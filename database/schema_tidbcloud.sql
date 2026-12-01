-- Khung schema cho TiDB Cloud, tong hop tu schema hien tai va cac migration.
-- Chon dung database truoc khi chay. Tat ca bang dung IF NOT EXISTS de khong
-- xoa hay ghi de du lieu dang co.
USE tuyendung_ai;

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS nguoi_dung (
  id INT NOT NULL AUTO_INCREMENT,
  ho_ten VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  mat_khau VARCHAR(255) NOT NULL,
  vai_tro VARCHAR(30) NOT NULL,
  trang_thai VARCHAR(20) NOT NULL DEFAULT 'hoat_dong',
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_sua DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nguoi_dung_email (email),
  KEY idx_nguoi_dung_vai_tro (vai_tro),
  KEY idx_nguoi_dung_trang_thai (trang_thai)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dot_tuyen (
  id INT NOT NULL AUTO_INCREMENT,
  ten VARCHAR(150) NOT NULL,
  mo_ta TEXT NULL,
  trang_thai VARCHAR(30) NOT NULL DEFAULT 'nhap',
  nguoi_tao INT NOT NULL,
  ngay_bat_dau DATE NULL,
  ngay_ket_thuc DATE NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_sua DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dot_tuyen_trang_thai (trang_thai),
  KEY idx_dot_tuyen_nguoi_tao (nguoi_tao),
  CONSTRAINT fk_dot_tuyen_nguoi_tao FOREIGN KEY (nguoi_tao) REFERENCES nguoi_dung (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS jd (
  id INT NOT NULL AUTO_INCREMENT,
  dot_tuyen_id INT NOT NULL,
  tieu_de VARCHAR(200) NOT NULL,
  mo_ta TEXT NULL,
  yeu_cau TEXT NULL,
  quyen_loi TEXT NULL,
  bo_phan VARCHAR(100) NULL,
  dia_diem VARCHAR(200) NULL,
  loai_hinh VARCHAR(50) NULL,
  muc_luong VARCHAR(150) NULL,
  han_nhan_ho_so DATE NULL,
  ky_nang TEXT NULL,
  tieu_chi JSON NULL,
  trang_thai VARCHAR(30) NOT NULL DEFAULT 'nhap',
  nguoi_duyet INT NULL,
  ngay_duyet DATETIME NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_sua DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_jd_dot_tuyen (dot_tuyen_id),
  KEY idx_jd_trang_thai (trang_thai),
  KEY idx_jd_nguoi_duyet (nguoi_duyet),
  CONSTRAINT fk_jd_dot_tuyen FOREIGN KEY (dot_tuyen_id) REFERENCES dot_tuyen (id) ON DELETE CASCADE,
  CONSTRAINT fk_jd_nguoi_duyet FOREIGN KEY (nguoi_duyet) REFERENCES nguoi_dung (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS jd_lich_su_ai (
  id INT NOT NULL AUTO_INCREMENT,
  jd_id INT NOT NULL,
  y_tuong TEXT NULL,
  hoi_dap JSON NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_jd_lich_su_ai_jd_id (jd_id),
  CONSTRAINT fk_jd_lich_su_ai_jd FOREIGN KEY (jd_id) REFERENCES jd (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ung_vien (
  id INT NOT NULL AUTO_INCREMENT,
  dot_tuyen_id INT NOT NULL,
  ho_ten VARCHAR(100) NOT NULL,
  email VARCHAR(150) NULL,
  sdt VARCHAR(20) NULL,
  nguon VARCHAR(50) NULL,
  trang_thai VARCHAR(40) NOT NULL DEFAULT 'moi',
  ghi_chu TEXT NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_sua DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ung_vien_dot_tuyen (dot_tuyen_id),
  KEY idx_ung_vien_email (email),
  KEY idx_ung_vien_trang_thai (trang_thai),
  KEY idx_ung_vien_ho_ten (ho_ten),
  CONSTRAINT fk_ung_vien_dot_tuyen FOREIGN KEY (dot_tuyen_id) REFERENCES dot_tuyen (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cv (
  id INT NOT NULL AUTO_INCREMENT,
  ung_vien_id INT NOT NULL,
  ten_file VARCHAR(255) NOT NULL,
  duong_dan VARCHAR(500) NOT NULL,
  loai_file VARCHAR(50) NULL,
  kich_thuoc BIGINT NULL,
  nguoi_tai INT NOT NULL,
  ngay_tai DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_cv_ung_vien (ung_vien_id),
  KEY idx_cv_nguoi_tai (nguoi_tai),
  CONSTRAINT fk_cv_nguoi_tai FOREIGN KEY (nguoi_tai) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_cv_ung_vien FOREIGN KEY (ung_vien_id) REFERENCES ung_vien (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS phan_tich_ai (
  id INT NOT NULL AUTO_INCREMENT,
  ung_vien_id INT NOT NULL,
  cv_id INT NOT NULL,
  jd_id INT NOT NULL,
  du_lieu JSON NULL,
  diem DECIMAL(5,2) NULL,
  tom_tat TEXT NULL,
  diem_manh JSON NULL,
  diem_yeu JSON NULL,
  canh_bao JSON NULL,
  giai_thich TEXT NULL,
  goi_y TEXT NULL,
  model VARCHAR(100) NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_ung_vien (ung_vien_id),
  KEY idx_ai_cv (cv_id),
  KEY idx_ai_jd (jd_id),
  KEY idx_ai_diem (diem),
  CONSTRAINT fk_ai_cv FOREIGN KEY (cv_id) REFERENCES cv (id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_jd FOREIGN KEY (jd_id) REFERENCES jd (id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_ung_vien FOREIGN KEY (ung_vien_id) REFERENCES ung_vien (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS phong_van (
  id INT NOT NULL AUTO_INCREMENT,
  ung_vien_id INT NOT NULL,
  nguoi_tao INT NOT NULL,
  nguoi_phong_van INT NOT NULL,
  bat_dau DATETIME NOT NULL,
  ket_thuc DATETIME NULL,
  hinh_thuc VARCHAR(30) NOT NULL,
  dia_diem VARCHAR(255) NULL,
  trang_thai VARCHAR(30) NOT NULL DEFAULT 'da_len_lich',
  ghi_chu TEXT NULL,
  vong_phong_van VARCHAR(100) NOT NULL DEFAULT 'Vòng 1',
  email_trang_thai VARCHAR(30) NOT NULL DEFAULT 'chua_gui',
  email_loi TEXT NULL,
  email_da_gui_luc DATETIME NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_phong_van_ung_vien (ung_vien_id),
  KEY idx_phong_van_nguoi_tao (nguoi_tao),
  KEY idx_phong_van_nguoi_pv (nguoi_phong_van),
  KEY idx_phong_van_thoi_gian (bat_dau),
  KEY idx_phong_van_trang_thai (trang_thai),
  CONSTRAINT fk_phong_van_nguoi_pv FOREIGN KEY (nguoi_phong_van) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_phong_van_nguoi_tao FOREIGN KEY (nguoi_tao) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_phong_van_ung_vien FOREIGN KEY (ung_vien_id) REFERENCES ung_vien (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS phong_van_nguoi_tham_gia (
  phong_van_id INT NOT NULL,
  nguoi_dung_id INT NOT NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (phong_van_id, nguoi_dung_id),
  KEY idx_pv_tham_gia_nguoi_dung (nguoi_dung_id),
  CONSTRAINT fk_pv_tham_gia_lich FOREIGN KEY (phong_van_id) REFERENCES phong_van (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_pv_tham_gia_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS nguoi_phong_van (
  id INT NOT NULL AUTO_INCREMENT,
  nguoi_dung_id INT NOT NULL,
  so_dien_thoai VARCHAR(30) NULL,
  bo_phan VARCHAR(150) NULL,
  chuc_danh VARCHAR(150) NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nguoi_phong_van_nguoi_dung (nguoi_dung_id),
  CONSTRAINT fk_nguoi_phong_van_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS danh_gia (
  id INT NOT NULL AUTO_INCREMENT,
  phong_van_id INT NOT NULL,
  nguoi_danh_gia INT NOT NULL,
  diem DECIMAL(5,2) NULL,
  diem_manh TEXT NULL,
  diem_yeu TEXT NULL,
  nhan_xet TEXT NULL,
  de_xuat VARCHAR(50) NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_danh_gia (phong_van_id, nguoi_danh_gia),
  KEY idx_danh_gia_phong_van (phong_van_id),
  KEY idx_danh_gia_nguoi (nguoi_danh_gia),
  KEY idx_danh_gia_diem (diem),
  CONSTRAINT fk_danh_gia_nguoi FOREIGN KEY (nguoi_danh_gia) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_danh_gia_phong_van FOREIGN KEY (phong_van_id) REFERENCES phong_van (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tieu_chi_danh_gia (
  id INT NOT NULL AUTO_INCREMENT,
  dot_tuyen_id INT NULL,
  ten VARCHAR(150) NOT NULL,
  mo_ta VARCHAR(500) NULL,
  trong_so DECIMAL(5,2) NOT NULL DEFAULT 1,
  diem_toi_da DECIMAL(5,2) NOT NULL DEFAULT 10,
  dang_dung TINYINT(1) NOT NULL DEFAULT 1,
  thu_tu INT NOT NULL DEFAULT 0,
  ngay_tao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_tieu_chi_dot_tuyen (dot_tuyen_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS danh_gia_phong_van (
  id BIGINT NOT NULL AUTO_INCREMENT,
  phong_van_id BIGINT NOT NULL,
  nguoi_danh_gia_id BIGINT NOT NULL,
  diem_json LONGTEXT NOT NULL,
  diem_tong DECIMAL(5,2) NOT NULL DEFAULT 0,
  nhan_xet TEXT NULL,
  de_xuat ENUM('dat','can_nhac','rot','vong_tiep') NOT NULL DEFAULT 'can_nhac',
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_cap_nhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_danh_gia_pv_nguoi (phong_van_id, nguoi_danh_gia_id),
  KEY idx_danh_gia_pv (phong_van_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quyet_dinh (
  id INT NOT NULL AUTO_INCREMENT,
  ung_vien_id INT NOT NULL,
  nguoi_quyet_dinh INT NOT NULL,
  ket_qua VARCHAR(30) NOT NULL,
  ly_do TEXT NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_quyet_dinh_ung_vien (ung_vien_id),
  KEY idx_quyet_dinh_nguoi (nguoi_quyet_dinh),
  KEY idx_quyet_dinh_ket_qua (ket_qua),
  CONSTRAINT fk_quyet_dinh_nguoi FOREIGN KEY (nguoi_quyet_dinh) REFERENCES nguoi_dung (id),
  CONSTRAINT fk_quyet_dinh_ung_vien FOREIGN KEY (ung_vien_id) REFERENCES ung_vien (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quyet_dinh_phong_van (
  id BIGINT NOT NULL AUTO_INCREMENT,
  phong_van_id BIGINT NOT NULL,
  ung_vien_id BIGINT NOT NULL,
  nguoi_quyet_dinh_id BIGINT NOT NULL,
  ket_qua ENUM('dat','can_nhac','rot','vong_tiep') NOT NULL,
  ghi_chu TEXT NULL,
  email_trang_thai ENUM('chua_gui','da_gui','loi') NOT NULL DEFAULT 'chua_gui',
  email_da_gui_luc DATETIME NULL,
  email_loi TEXT NULL,
  ngay_quyet_dinh DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ngay_cap_nhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_quyet_dinh_pv (phong_van_id),
  KEY idx_quyet_dinh_ung_vien (ung_vien_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS thanh_vien (
  id INT NOT NULL AUTO_INCREMENT,
  dot_tuyen_id INT NOT NULL,
  nguoi_dung_id INT NOT NULL,
  vai_tro VARCHAR(30) NOT NULL,
  ngay_them DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_thanh_vien (dot_tuyen_id, nguoi_dung_id),
  KEY idx_thanh_vien_dot_tuyen (dot_tuyen_id),
  KEY idx_thanh_vien_nguoi_dung (nguoi_dung_id),
  CONSTRAINT fk_thanh_vien_dot_tuyen FOREIGN KEY (dot_tuyen_id) REFERENCES dot_tuyen (id) ON DELETE CASCADE,
  CONSTRAINT fk_thanh_vien_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS thong_bao (
  id INT NOT NULL AUTO_INCREMENT,
  nguoi_dung_id INT NOT NULL,
  tieu_de VARCHAR(200) NOT NULL,
  noi_dung TEXT NOT NULL,
  loai VARCHAR(50) NULL,
  da_doc TINYINT(1) NOT NULL DEFAULT 0,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_thong_bao_nguoi_dung (nguoi_dung_id),
  KEY idx_thong_bao_da_doc (da_doc),
  KEY idx_thong_bao_ngay_tao (ngay_tao),
  CONSTRAINT fk_thong_bao_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS nhat_ky (
  id INT NOT NULL AUTO_INCREMENT,
  nguoi_dung_id INT NULL,
  hanh_dong VARCHAR(100) NOT NULL,
  loai VARCHAR(50) NOT NULL,
  du_lieu_id INT NULL,
  chi_tiet JSON NULL,
  ip VARCHAR(45) NULL,
  ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_nhat_ky_nguoi_dung (nguoi_dung_id),
  KEY idx_nhat_ky_loai (loai),
  KEY idx_nhat_ky_du_lieu (du_lieu_id),
  KEY idx_nhat_ky_ngay_tao (ngay_tao),
  CONSTRAINT fk_nhat_ky_nguoi_dung FOREIGN KEY (nguoi_dung_id) REFERENCES nguoi_dung (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ung_vien_review (
  ung_vien_id BIGINT UNSIGNED NOT NULL,
  ghi_chu_noi_bo TEXT NULL,
  muc_luong_mong_muon VARCHAR(100) NULL,
  diem_ghi_de TINYINT UNSIGNED NULL,
  de_xuat_ghi_de VARCHAR(40) NULL,
  ly_do_ghi_de TEXT NULL,
  nguoi_ghi_de_id BIGINT UNSIGNED NULL,
  ngay_ghi_de DATETIME NULL,
  lich_su_lien_he LONGTEXT NULL,
  ngay_cap_nhat TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (ung_vien_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
