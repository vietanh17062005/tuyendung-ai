const express = require("express");
const db = require("../database/db");
const { kiemTraDangNhap } = require("../middleware/auth");

const router = express.Router();

// Số liệu cho trang Tổng quan.
router.get(

  "/",

  kiemTraDangNhap,

  async function(req, res) {

    try {

      const khoangThoiGianUngVien = {

        all: "",

        week: " AND ngay_tao >= DATE_SUB(DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)), INTERVAL WEEKDAY(DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR))) DAY)",

        month: " AND ngay_tao >= DATE_FORMAT(DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)), '%Y-%m-01')",

      };

      const kyHieuThoiGian = req.query.period || "all";

      if (!Object.hasOwn(khoangThoiGianUngVien, kyHieuThoiGian)) {

        return res.status(400).json({

          message: "Khoảng thời gian lọc ứng viên không hợp lệ.",

        });

      }

      const dieuKienNgayTao = khoangThoiGianUngVien[kyHieuThoiGian];

      const [dotTuyen] = await db.query(

        "SELECT COUNT(*) AS so_luong FROM dot_tuyen",

      );

      const [ungVien] = await db.query(

        `SELECT COUNT(*) AS so_luong FROM ung_vien WHERE 1 = 1${dieuKienNgayTao}`,

      );

      const [dotDangTuyen] = await db.query(

        "SELECT COUNT(*) AS so_luong FROM dot_tuyen WHERE trang_thai = 'dang_tuyen'",

      );

      const [cotPhongVan] = await db.query("SHOW COLUMNS FROM phong_van");

      const truongPhongVan = cotPhongVan.map((cot) => cot.Field);

      const truongThoiGianPV = truongPhongVan.includes("bat_dau")

        ? "bat_dau"

        : "thoi_gian";

      const [phongVan] = await db.query(

        `SELECT COUNT(*) AS so_luong

         FROM phong_van

         WHERE ${truongThoiGianPV} >= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)

           AND trang_thai NOT IN ('huy', 'da_huy', 'cancelled')`,

      );

      const [daTuyen] = await db.query(`

        SELECT COUNT(*) AS so_luong

        FROM ung_vien

        WHERE trang_thai = 'da_tuyen'${dieuKienNgayTao}

      `);

      const [trangThaiUngVien] = await db.query(`

        SELECT trang_thai, COUNT(*) AS so_luong

        FROM ung_vien

        WHERE 1 = 1${dieuKienNgayTao}

        GROUP BY trang_thai

      `);

      const [phongVanSapToi] = await db.query(`

        SELECT pv.id, pv.${truongThoiGianPV} AS bat_dau, pv.hinh_thuc, pv.dia_diem,

               uv.id AS ung_vien_id, uv.dot_tuyen_id, uv.ho_ten AS ten_ung_vien,

               (SELECT GROUP_CONCAT(nd.ho_ten ORDER BY nd.ho_ten SEPARATOR ', ')

                FROM phong_van_nguoi_tham_gia pvt

                JOIN nguoi_dung nd ON nd.id = pvt.nguoi_dung_id

                WHERE pvt.phong_van_id = pv.id) AS ten_nguoi_phong_van

        FROM phong_van pv

        JOIN ung_vien uv ON uv.id = pv.ung_vien_id

        WHERE pv.${truongThoiGianPV} >= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)

          AND pv.trang_thai NOT IN ('huy', 'da_huy', 'cancelled')

        ORDER BY pv.${truongThoiGianPV} ASC

        LIMIT 5

      `);

      const [ungVienMoi] = await db.query(`

        SELECT id, dot_tuyen_id, ho_ten, trang_thai, ngay_tao

        FROM ung_vien

        WHERE 1 = 1${dieuKienNgayTao}

        ORDER BY ngay_tao DESC, id DESC

        LIMIT 4

      `);

      const [cotUngVien] = await db.query("SHOW COLUMNS FROM ung_vien");

      const truongNgaySua = cotUngVien.some((cot) => cot.Field === "ngay_cap_nhat")

        ? "ngay_cap_nhat"

        : cotUngVien.some((cot) => cot.Field === "ngay_sua")

          ? "ngay_sua"

          : null;

      const cotNgaySua = truongNgaySua ? `uv.${truongNgaySua}` : "uv.ngay_tao";

      const dieuKienNgaySua = truongNgaySua

        ? ` OR ${cotNgaySua} >= DATE_SUB(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR), INTERVAL 7 DAY)`

        : "";

      const [thongBao] = await db.query(`

        SELECT uv.id, uv.ho_ten,

               CASE

                 WHEN ${cotNgaySua} IS NOT NULL AND ${cotNgaySua} > uv.ngay_tao THEN 'updated'

                 ELSE 'added'

               END AS loai,

               GREATEST(uv.ngay_tao, COALESCE(${cotNgaySua}, uv.ngay_tao)) AS thoi_gian

        FROM ung_vien AS uv

        WHERE uv.ngay_tao >= DATE_SUB(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR), INTERVAL 7 DAY)${dieuKienNgaySua}

        ORDER BY thoi_gian DESC, id DESC

        LIMIT 8

      `);

      res.json({

        so_dot_tuyen: dotTuyen[0].so_luong,

        so_dot_dang_tuyen: dotDangTuyen[0].so_luong,

        so_ung_vien: ungVien[0].so_luong,

        so_phong_van: phongVan[0].so_luong,

        so_da_tuyen: daTuyen[0].so_luong,

        ung_vien_theo_trang_thai: trangThaiUngVien,

        phong_van_sap_toi: phongVanSapToi,

        ung_vien_moi: ungVienMoi,

        thong_bao: thongBao,

      });

    } catch (error) {

      console.error(error);

      res.status(500).json({

        message: "Không thể lấy dữ liệu tổng quan.",

      });

    }

  },

);

module.exports = router;
