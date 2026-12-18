const express = require("express");
const db = require("../database/db");
const { kiemTraDangNhap, kiemTraVaiTro } = require("../middleware/auth");
const { taoCauHoi, soanJD } = require("../services/ai");

const router = express.Router();

async function khoiTaoBangLichSuJD() {

  await db.query(`

    CREATE TABLE IF NOT EXISTS jd_lich_su_ai (

      id INT NOT NULL AUTO_INCREMENT,

      jd_id INT NOT NULL,

      y_tuong TEXT NULL,

      hoi_dap JSON NULL,

      ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

      PRIMARY KEY (id),

      KEY idx_jd_lich_su_ai_jd_id (jd_id),

      CONSTRAINT fk_jd_lich_su_ai_jd

        FOREIGN KEY (jd_id) REFERENCES jd (id)

        ON DELETE CASCADE

        ON UPDATE CASCADE

    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci

  `);

}

khoiTaoBangLichSuJD().catch(function(error) {

  console.error("Khởi tạo bảng lịch sử JD AI thất bại:", error);

});


const JD_METADATA_COLUMNS = {
  bo_phan: "VARCHAR(100) NULL",
  dia_diem: "VARCHAR(200) NULL",
  loai_hinh: "VARCHAR(50) NULL",
  muc_luong: "VARCHAR(150) NULL",
  ky_nang: "TEXT NULL",
};
let metadataReady;

async function layCotBang(tableName) {
  const [rows] = await db.query(`SHOW COLUMNS FROM ${tableName}`);
  return rows.map((row) => row.Field);
}

function layNgayCapNhatJD(columns) {
  return columns.includes("ngay_cap_nhat") ? "ngay_cap_nhat" : "ngay_sua";
}

async function damBaoCotMetadataJD() {
  if (!metadataReady) {
    metadataReady = (async function() {
      const columns = new Set(await layCotBang("jd"));
      for (const [name, definition] of Object.entries(JD_METADATA_COLUMNS)) {
        if (!columns.has(name)) {
          await db.query(`ALTER TABLE jd ADD COLUMN ${name} ${definition}`);
        }
      }
    })().catch(function(error) {
      metadataReady = null;
      throw error;
    });
  }
  await metadataReady;
}

function parseTieuChi(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }
  return [];
}

function normalizeJD(row) {
  if (!row) return null;
  return {
    ...row,
    ten_dot_tuyen: row.ten_dot_tuyen || row.ten_dot || row.ten || "",
    tieu_chi: parseTieuChi(row.tieu_chi),
  };
}

async function layDotTuyenTheoId(id) {
  const [rows] = await db.query("SELECT * FROM dot_tuyen WHERE id = ? LIMIT 1", [id]);
  return rows[0] || null;
}

function layNguoiDung(req) {
  return req.nguoiDung || req.user || req.nguoi_dung || {};
}

router.get(
  "/",
  kiemTraDangNhap,
  async function(req, res) {
    try {
      await damBaoCotMetadataJD();
      const columns = await layCotBang("jd");
      const ngayCapNhatField = layNgayCapNhatJD(columns);
      const dotColumns = await layCotBang("dot_tuyen");
      const dotTenField = dotColumns.includes("ten") ? "ten" : "ten_dot";

      const [rows] = await db.query(`
        SELECT
          jd.id,
          jd.dot_tuyen_id,
          jd.tieu_de,
          jd.mo_ta,
          jd.yeu_cau,
          jd.quyen_loi,
          jd.trang_thai,
          jd.tieu_chi,
          jd.bo_phan,
          jd.dia_diem,
          jd.loai_hinh,
          jd.muc_luong,
          jd.ky_nang,
          jd.ngay_tao,
          jd.${ngayCapNhatField} AS ngay_cap_nhat,
          dt.${dotTenField} AS ten_dot_tuyen
        FROM jd
        LEFT JOIN dot_tuyen dt ON dt.id = jd.dot_tuyen_id
        ORDER BY jd.id DESC
      `);

      res.json({ success: true, data: rows.map(normalizeJD) });
    } catch (error) {
      console.error("GET /api/jd:", error);
      res.status(500).json({ message: "Không lấy được danh sách JD" });
    }
  },
);

router.post(
  "/",
  kiemTraDangNhap,
  kiemTraVaiTro("admin", "manager", "hr"),
  async function(req, res) {
    try {
      await damBaoCotMetadataJD();
      const dotTuyenId = Number(req.body?.dot_tuyen_id);
      const tieuDe = String(req.body?.tieu_de || "").trim();
      if (!Number.isInteger(dotTuyenId) || dotTuyenId <= 0) {
        return res.status(400).json({ message: "Vui lòng chọn đợt tuyển dụng" });
      }
      if (!tieuDe) {
        return res.status(400).json({ message: "Vui lòng nhập tiêu đề JD" });
      }

      const dotTuyen = await layDotTuyenTheoId(dotTuyenId);
      if (!dotTuyen) {
        return res.status(404).json({ message: "Đợt tuyển dụng không tồn tại" });
      }

      const insertData = {
        dot_tuyen_id: dotTuyenId,
        tieu_de: tieuDe,
        mo_ta: req.body?.mo_ta || null,
        yeu_cau: req.body?.yeu_cau || null,
        quyen_loi: req.body?.quyen_loi || null,
        tieu_chi: JSON.stringify(Array.isArray(req.body?.tieu_chi) ? req.body.tieu_chi : []),
        // Không còn trạng thái Nháp: JD lưu xong là dùng được ngay.
        trang_thai: "da_duyet",
        bo_phan: String(req.body?.bo_phan || "").trim() || null,
        dia_diem: String(req.body?.dia_diem || "").trim() || null,
        loai_hinh: String(req.body?.loai_hinh || "").trim() || null,
        muc_luong: String(req.body?.muc_luong || "").trim() || null,
        ky_nang: String(req.body?.ky_nang || "").trim() || null,
      };
      const insertColumns = Object.keys(insertData);
      const [result] = await db.query(
        `INSERT INTO jd (${insertColumns.join(", ")})
         VALUES (${insertColumns.map(() => "?").join(", ")})`,
        insertColumns.map((column) => insertData[column]),
      );

      res.status(201).json({ success: true, message: "Thêm JD thành công", data: { id: result.insertId } });
    } catch (error) {
      console.error("POST /api/jd:", error);
      res.status(500).json({ message: "Không thêm được JD" });
    }
  },
);

router.post(
  "/ai/cau-hoi",
  kiemTraDangNhap,
  kiemTraVaiTro("admin", "manager", "hr"),
  async function(req, res) {
    try {
      const yTuong = String(req.body?.y_tuong || "").trim();
      if (!yTuong) {
        return res.status(400).json({ message: "Vui lòng nhập ý tưởng vị trí cần tuyển" });
      }

      const dotTuyen = req.body?.dot_tuyen_id ? await layDotTuyenTheoId(Number(req.body.dot_tuyen_id)) : null;
      const cauHoi = await taoCauHoi(dotTuyen || { ten: "", mo_ta: "" }, yTuong);

      if (req.body?.jd_id) {
        await db.query(
          `INSERT INTO jd_lich_su_ai (jd_id, y_tuong, hoi_dap) VALUES (?, ?, ?)`,
          [
            Number(req.body.jd_id),
            yTuong,
            JSON.stringify({ step: "clarify", cau_hoi: cauHoi, template: req.body?.template || null }),
          ],
        );
      }

      res.json({ success: true, data: { cau_hoi: cauHoi } });
    } catch (error) {
      console.error("POST /api/jd/ai/cau-hoi:", error);
      res.status(500).json({ message: "Không tạo được câu hỏi làm rõ từ AI" });
    }
  },
);

router.post(
  "/ai/soan",
  kiemTraDangNhap,
  kiemTraVaiTro("admin", "manager", "hr"),
  async function(req, res) {
    try {
      const yTuong = String(req.body?.y_tuong || "").trim();
      const hoiDap = Array.isArray(req.body?.hoi_dap) ? req.body.hoi_dap : [];
      if (!yTuong) {
        return res.status(400).json({ message: "Vui lòng nhập ý tưởng vị trí cần tuyển" });
      }

      const dotTuyen = req.body?.dot_tuyen_id ? await layDotTuyenTheoId(Number(req.body.dot_tuyen_id)) : null;
      const jd = await soanJD(dotTuyen || { ten: "", mo_ta: "" }, yTuong, hoiDap, req.body?.ngon_ngu || "vi");

      res.json({ success: true, data: jd });
    } catch (error) {
      console.error("POST /api/jd/ai/soan:", error);
      res.status(500).json({ message: "Không soạn được JD từ AI" });
    }
  },
);

router.post(
  "/ai/luu",
  kiemTraDangNhap,
  kiemTraVaiTro("admin", "manager", "hr"),
  async function(req, res) {
    try {
      const jdId = Number(req.body?.jd_id);
      const yTuong = String(req.body?.y_tuong || "").trim();
      const hoiDap = Array.isArray(req.body?.hoi_dap) ? req.body.hoi_dap : [];

      if (!Number.isInteger(jdId) || jdId <= 0) {
        return res.status(400).json({ message: "ID JD không hợp lệ" });
      }

      const [jd] = await db.query("SELECT id FROM jd WHERE id = ? LIMIT 1", [jdId]);
      if (!jd.length) {
        return res.status(404).json({ message: "Không tìm thấy JD" });
      }

      const [result] = await db.query(
        `INSERT INTO jd_lich_su_ai (jd_id, y_tuong, hoi_dap) VALUES (?, ?, ?)`,
        [jdId, yTuong || null, JSON.stringify(hoiDap)],
      );

      res.status(201).json({ success: true, message: "Lưu lịch sử AI của JD thành công", data: { id: result.insertId } });
    } catch (error) {
      console.error("POST /api/jd/ai/luu:", error);
      res.status(500).json({ message: "Không lưu được lịch sử AI của JD" });
    }
  },
);

router.put(
  "/:id",
  kiemTraDangNhap,
  kiemTraVaiTro("admin", "manager", "hr"),
  async function(req, res) {
    try {
      await damBaoCotMetadataJD();
      const id = Number(req.params.id);
      const dotTuyenId = Number(req.body?.dot_tuyen_id);
      const tieuDe = String(req.body?.tieu_de || "").trim();

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: "ID JD không hợp lệ" });
      }
      if (!Number.isInteger(dotTuyenId) || dotTuyenId <= 0) {
        return res.status(400).json({ message: "Vui lòng chọn đợt tuyển dụng" });
      }
      if (!tieuDe) {
        return res.status(400).json({ message: "Vui lòng nhập tiêu đề JD" });
      }

      const [jd] = await db.query("SELECT id, trang_thai FROM jd WHERE id = ? LIMIT 1", [id]);
      if (!jd.length) {
        return res.status(404).json({ message: "Không tìm thấy JD" });
      }
      if (layNguoiDung(req).vai_tro === "hr" && jd[0].trang_thai === "huy") {
        return res.status(403).json({ message: "HR không được sửa JD đã hủy" });
      }

      const updateData = {
        dot_tuyen_id: dotTuyenId,
        tieu_de: tieuDe,
        mo_ta: req.body?.mo_ta || null,
        yeu_cau: req.body?.yeu_cau || null,
        quyen_loi: req.body?.quyen_loi || null,
        tieu_chi: JSON.stringify(Array.isArray(req.body?.tieu_chi) ? req.body.tieu_chi : []),
        bo_phan: String(req.body?.bo_phan || "").trim() || null,
        dia_diem: String(req.body?.dia_diem || "").trim() || null,
        loai_hinh: String(req.body?.loai_hinh || "").trim() || null,
        muc_luong: String(req.body?.muc_luong || "").trim() || null,
        ky_nang: String(req.body?.ky_nang || "").trim() || null,
      };
      const updateColumns = Object.keys(updateData);
      await db.query(
        `UPDATE jd SET ${updateColumns.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`,
        [...updateColumns.map((column) => updateData[column]), id],
      );

      res.json({ success: true, message: "Cập nhật JD thành công" });
    } catch (error) {
      console.error("PUT /api/jd/:id:", error);
      res.status(500).json({ message: "Không cập nhật được JD" });
    }
  },
);

router.delete(
  "/:id",
  kiemTraDangNhap,
  kiemTraVaiTro("admin", "manager"),
  async function(req, res) {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: "ID JD không hợp lệ" });
      }

      const [jd] = await db.query("SELECT id, trang_thai FROM jd WHERE id = ? LIMIT 1", [id]);
      if (!jd.length) {
        return res.status(404).json({ message: "Không tìm thấy JD" });
      }
      await db.query("DELETE FROM jd WHERE id = ?", [id]);
      res.json({ success: true, message: "Xóa JD thành công" });
    } catch (error) {
      console.error("DELETE /api/jd/:id:", error);
      res.status(500).json({ message: "Không thể xóa JD" });
    }
  },
);

module.exports = router;
