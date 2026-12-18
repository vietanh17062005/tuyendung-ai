const express = require("express");
const db = require("../database/db");

const router = express.Router();

/*
 * Dữ liệu công khai cho trang chủ — ai cũng xem được, không cần đăng nhập.
 * Chỉ trả về những gì được phép hiển thị ra ngoài: tên đợt, trạng thái, thời gian, số ứng viên.
 * Không trả về thông tin ứng viên, người tạo hay JD bị từ chối/hủy.
 */
router.get("/dot-tuyen", async function(req, res) {
  try {
    const [rows] = await db.query(
      `SELECT dt.id,
              dt.ten_dot,
              DATE_FORMAT(dt.ngay_bat_dau, '%Y-%m-%d') AS ngay_bat_dau,
              DATE_FORMAT(dt.ngay_ket_thuc, '%Y-%m-%d') AS ngay_ket_thuc,
              CASE
                WHEN dt.trang_thai = 'ket_thuc'
                  OR (dt.ngay_ket_thuc IS NOT NULL
                      AND DATE(dt.ngay_ket_thuc) < DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)))
                THEN 'ket_thuc'
                ELSE 'dang_tuyen'
              END AS tinh_trang,
              (SELECT COUNT(*) FROM ung_vien uv WHERE uv.dot_tuyen_id = dt.id) AS so_ung_vien
         FROM dot_tuyen dt
        WHERE dt.trang_thai IN ('dang_tuyen', 'ket_thuc')
        ORDER BY tinh_trang = 'ket_thuc', dt.ngay_bat_dau DESC, dt.id DESC
        LIMIT 200`,
    );

    res.set("Cache-Control", "public, max-age=60");
    res.json(rows.map(function(row) {
      return {
        id: Number(row.id),
        ten_dot: row.ten_dot,
        ngay_bat_dau: row.ngay_bat_dau,
        ngay_ket_thuc: row.ngay_ket_thuc,
        trang_thai: row.tinh_trang,
        so_ung_vien: Number(row.so_ung_vien) || 0,
      };
    }));
  } catch (error) {
    console.error("GET /api/cong-khai/dot-tuyen:", error);
    res.status(500).json({ message: "Không tải được danh sách đợt tuyển dụng." });
  }
});

/*
 * Bản mô tả công việc (JD) của một đợt để xem trong popup trang chủ.
 * Chỉ đợt đang tuyển / đã kết thúc; lấy JD mới nhất có nội dung (ưu tiên JD đã duyệt).
 */
router.get("/dot-tuyen/:id", async function(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: "Đợt tuyển dụng không hợp lệ." });

    const [dots] = await db.query(
      `SELECT dt.id, dt.ten_dot, dt.mo_ta,
              DATE_FORMAT(dt.ngay_bat_dau, '%Y-%m-%d') AS ngay_bat_dau,
              DATE_FORMAT(dt.ngay_ket_thuc, '%Y-%m-%d') AS ngay_ket_thuc,
              CASE
                WHEN dt.trang_thai = 'ket_thuc'
                  OR (dt.ngay_ket_thuc IS NOT NULL
                      AND DATE(dt.ngay_ket_thuc) < DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)))
                THEN 'ket_thuc'
                ELSE 'dang_tuyen'
              END AS tinh_trang,
              (SELECT COUNT(*) FROM ung_vien uv WHERE uv.dot_tuyen_id = dt.id) AS so_ung_vien
         FROM dot_tuyen dt
        WHERE dt.id = ? AND dt.trang_thai IN ('dang_tuyen', 'ket_thuc')
        LIMIT 1`,
      [id],
    );
    const dot = dots[0];
    if (!dot) return res.status(404).json({ message: "Không tìm thấy đợt tuyển dụng." });

    const [jds] = await db.query(
      `SELECT tieu_de, bo_phan, dia_diem, loai_hinh, muc_luong, ky_nang, mo_ta, yeu_cau, quyen_loi
         FROM jd
        WHERE dot_tuyen_id = ? AND trang_thai NOT IN ('tu_choi', 'huy')
        ORDER BY (COALESCE(mo_ta, '') <> '' OR COALESCE(yeu_cau, '') <> '') DESC,
                 trang_thai = 'da_duyet' DESC, id DESC
        LIMIT 1`,
      [id],
    );
    const jd = jds[0] || null;

    res.set("Cache-Control", "public, max-age=60");
    res.json({
      id: Number(dot.id),
      ten_dot: dot.ten_dot,
      mo_ta_dot: dot.mo_ta || "",
      ngay_bat_dau: dot.ngay_bat_dau,
      ngay_ket_thuc: dot.ngay_ket_thuc,
      trang_thai: dot.tinh_trang,
      so_ung_vien: Number(dot.so_ung_vien) || 0,
      jd: jd && {
        tieu_de: jd.tieu_de || "",
        bo_phan: jd.bo_phan || "",
        dia_diem: jd.dia_diem || "",
        loai_hinh: jd.loai_hinh || "",
        muc_luong: jd.muc_luong || "",
        ky_nang: jd.ky_nang || "",
        mo_ta: jd.mo_ta || "",
        yeu_cau: jd.yeu_cau || "",
        quyen_loi: jd.quyen_loi || "",
      },
    });
  } catch (error) {
    console.error("GET /api/cong-khai/dot-tuyen/:id:", error);
    res.status(500).json({ message: "Không tải được bản mô tả công việc." });
  }
});

module.exports = router;
