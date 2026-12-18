
const fs = require("fs");
const path = require("path");
const express = require("express");
const { del: xoaBlobCV, get: layBlobCV } = require("@vercel/blob");
const { Readable } = require("stream");
const db = require("../database/db");
const { kiemTraDangNhap, kiemTraVaiTro } = require("../middleware/auth");

const router = express.Router();
const thuMucCV = process.env.VERCEL
  ? path.join("/tmp", "tuyendung-ai", "cv")
  : path.join(__dirname, "..", "uploads", "cv");

const trangThaiDotTuyenKhoaUngVien = new Set(["ket_thuc", "da_dong", "dong", "closed"]);
const trangThaiHopLe = new Set(["moi", "da_phan_tich", "da_chon", "da_lien_he", "da_xep_lich", "da_phong_van", "offer", "da_tuyen", "tu_choi", "talent_pool"]);
function loiDuLieuLienHe(email, sdt) {
  const emailValue = String(email || "").trim();
  const phoneValue = String(sdt || "").trim();

  if (emailValue && (emailValue.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailValue))) {
    return "Email không đúng định dạng";
  }

  if (phoneValue && !/^0\d{9}$/.test(phoneValue)) {
    return "Số điện thoại phải có 10 chữ số và bắt đầu bằng 0";
  }

  return null;
}

function dotTuyenKhoaTaoUngVien(trangThai) {
  return trangThaiDotTuyenKhoaUngVien.has(String(trangThai || "").toLowerCase());
}

function duongDanFile(duongDan) {
  if (!duongDan || /^https?:\/\//i.test(String(duongDan))) return null;
  const projectRoot = path.resolve(__dirname, "..");
  const uploadRoot = path.resolve(thuMucCV);
  const value = String(duongDan).replace(/\\/g, "/");
  const candidates = [
    path.resolve(projectRoot, value),
    path.resolve(uploadRoot, path.basename(value)),
  ];
  for (const resolved of candidates) {
    if (resolved.startsWith(uploadRoot + path.sep) && fs.existsSync(resolved)) return resolved;
  }
  // Trả về đường dẫn an toàn để caller có thể báo tệp không còn trên máy chủ.
  const fallback = candidates.find(item => item.startsWith(uploadRoot + path.sep));
  return fallback || null;
}

// Danh sách ứng viên
router.get("/", kiemTraDangNhap, async (req, res) => {
  try {
    const dieuKien = [];
    const thamSo = [];

    if (req.query.dot_tuyen_id) {
      dieuKien.push("uv.dot_tuyen_id = ?");
      thamSo.push(req.query.dot_tuyen_id);
    }

    // Người phỏng vấn được xem danh sách tất cả ứng viên; quyền đánh giá
    // vẫn được kiểm soát riêng theo lịch được phân công.

    if (req.query.trang_thai && trangThaiHopLe.has(req.query.trang_thai)) {
      dieuKien.push("uv.trang_thai = ?");
      thamSo.push(req.query.trang_thai);
    }

    const where = dieuKien.length ? `WHERE ${dieuKien.join(" AND ")}` : "";

    const [rows] = await db.query(`
            SELECT uv.id, uv.dot_tuyen_id, uv.ho_ten, uv.email,
                   uv.so_dien_thoai AS sdt, uv.trang_thai, uv.ngay_tao,
                   uv.ngay_cap_nhat, dt.ten_dot AS ten_dot_tuyen,
                   (SELECT cv.id FROM cv WHERE cv.ung_vien_id = uv.id
                    ORDER BY cv.la_ban_chinh DESC, cv.ngay_tai_len DESC, cv.id DESC LIMIT 1) AS cv_id,
                   (SELECT cv.ten_file FROM cv WHERE cv.ung_vien_id = uv.id
                    ORDER BY cv.la_ban_chinh DESC, cv.ngay_tai_len DESC, cv.id DESC LIMIT 1) AS ten_file
            FROM ung_vien uv
            INNER JOIN dot_tuyen dt ON uv.dot_tuyen_id = dt.id
            ${where}
            ORDER BY uv.id DESC
        `, thamSo);

    res.json(rows);
  } catch (error) {
    console.error("GET /api/ung-vien:", error);
    res.status(500).json({ message: "Không lấy được danh sách ứng viên" });
  }
});

// Cập nhật ứng viên
router.put("/:id", kiemTraDangNhap, kiemTraVaiTro("admin", "manager", "hr"), async (req, res) => {
  try {
    const [rows] = await db.query(`
            SELECT id, dot_tuyen_id, ho_ten, email, so_dien_thoai, trang_thai
            FROM ung_vien
            WHERE id = ?
        `, [req.params.id]);

    if (!rows.length) {
      return res.status(404).json({ message: "Không tìm thấy ứng viên" });
    }

    const current = rows[0];
    const body = req.body;

    const hoTen = body.ho_ten === undefined ? current.ho_ten : String(body.ho_ten).trim();
    const email = body.email === undefined ? current.email : body.email;
    const sdt = body.so_dien_thoai !== undefined
      ? body.so_dien_thoai
      : body.sdt !== undefined
        ? body.sdt
        : current.so_dien_thoai;
    const trangThai = body.trang_thai === undefined ? current.trang_thai : body.trang_thai;
    const dotTuyenId = body.dot_tuyen_id || current.dot_tuyen_id;

    if (!hoTen) {
      return res.status(400).json({ message: "Họ và tên là bắt buộc" });
    }

    // "+84 912 345 678", "0912.345.678"... đều đưa về dạng 0912345678 trước khi kiểm tra và lưu.
    const sdtChuan = String(sdt || "").replace(/[\s.\-()]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
    const loiLienHe = loiDuLieuLienHe(email, sdtChuan);
    if (loiLienHe) return res.status(400).json({ message: loiLienHe });

    if (!trangThaiHopLe.has(trangThai)) {
      return res.status(400).json({ message: "Trạng thái ứng viên không hợp lệ" });
    }

    if (
      ["offer", "da_tuyen"].includes(trangThai) &&
      trangThai !== current.trang_thai &&
      !["admin", "manager"].includes(req.nguoiDung?.vai_tro)
    ) {
      return res.status(403).json({
        message: "Chỉ Admin hoặc Manager mới được ra quyết định tuyển dụng cuối cùng"
      });
    }

    if (String(dotTuyenId) !== String(current.dot_tuyen_id)) {
      const [dotTuyen] = await db.query(
        "SELECT trang_thai FROM dot_tuyen WHERE id = ?",
        [dotTuyenId]
      );

      if (!dotTuyen.length) {
        return res.status(400).json({ message: "Đợt tuyển dụng không tồn tại" });
      }

      if (dotTuyenKhoaTaoUngVien(dotTuyen[0].trang_thai)) {
        return res.status(400).json({
          message: "Không thể chuyển ứng viên sang đợt tuyển dụng đã tạm dừng hoặc đóng"
        });
      }
    }

    await db.query(`
            UPDATE ung_vien
            SET dot_tuyen_id = ?, ho_ten = ?, email = ?, so_dien_thoai = ?, trang_thai = ?
            WHERE id = ?
        `, [
      dotTuyenId,
      hoTen,
      String(email || "").trim() || null,
      sdtChuan || null,
      trangThai,
      req.params.id
    ]);

    res.json({ message: "Cập nhật ứng viên thành công" });
  } catch (error) {
    console.error("PUT /api/ung-vien/:id:", error);
    res.status(500).json({ message: "Không cập nhật được ứng viên" });
  }
});

// Tải xuống CV
router.get("/:id/cv/:cvId", kiemTraDangNhap, async (req, res) => {
  try {
    const [rows] = await db.query(`
            SELECT ten_file, duong_dan
            FROM cv
            WHERE id = ? AND ung_vien_id = ?
        `, [req.params.cvId, req.params.id]);

    if (!rows.length) {
      return res.status(404).json({ message: "Không tìm thấy CV" });
    }

    if (/^https:\/\//i.test(String(rows[0].duong_dan || ""))) {
      let blobUrl;
      try { blobUrl = new URL(rows[0].duong_dan); } catch (_) { blobUrl = null; }
      if (!blobUrl || blobUrl.protocol !== "https:" || !/(^|\.)blob\.vercel-storage\.com$/i.test(blobUrl.hostname)) {
        return res.status(400).json({ message: "Đường dẫn CV lưu trữ không hợp lệ" });
      }
      const blob = await layBlobCV(rows[0].duong_dan, { access: "private" });
      if (!blob || blob.statusCode !== 200 || !blob.stream) {
        return res.status(404).json({ message: "Không tìm thấy CV trong kho lưu trữ riêng tư" });
      }
      const tenFile = rows[0].ten_file || "CV-ung-vien";
      res.setHeader("Content-Type", blob.blob.contentType || "application/octet-stream");
      res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(tenFile)}`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      Readable.fromWeb(blob.stream).on("error", error => {
        console.error("Lỗi đọc CV private:", error);
        if (!res.headersSent) res.status(500);
        res.end();
      }).pipe(res);
      return;
    }

    const filePath = duongDanFile(rows[0].duong_dan);

    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: "Tệp CV không còn tồn tại" });
    }

    res.download(filePath, rows[0].ten_file);
  } catch (error) {
    console.error("GET /api/ung-vien/:id/cv/:cvId:", error);
    res.status(500).json({ message: "Không tải được CV" });
  }
});

// Xóa CV đồng thời xóa ứng viên (mỗi ứng viên chỉ có một CV).
router.delete("/:id/cv/:cvId", kiemTraDangNhap, kiemTraVaiTro("admin", "manager", "hr"), async (req, res) => {
  let connection;
  let transactionStarted = false;
  try {
    const candidateId = Number(req.params.id);
    const cvId = Number(req.params.cvId);
    if (!Number.isInteger(candidateId) || candidateId <= 0 || !Number.isInteger(cvId) || cvId <= 0) {
      return res.status(400).json({ message: "ID ứng viên hoặc CV không hợp lệ." });
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      "SELECT id, duong_dan FROM cv WHERE id = ? AND ung_vien_id = ? LIMIT 1",
      [cvId, candidateId],
    );
    if (!rows.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Không tìm thấy CV của ứng viên này." });
    }
    const filePathOrUrl = rows[0].duong_dan;
    // Dọn dữ liệu liên quan trước để tương thích cả database có/không có ON DELETE CASCADE.
    // Phiếu đánh giá không có khóa ngoại tới lịch phỏng vấn: xóa trước để id lịch cấp lại sau này không "nhận" điểm cũ.
    await connection.query(
      "DELETE FROM danh_gia_phong_van WHERE phong_van_id IN (SELECT id FROM phong_van WHERE ung_vien_id = ?)",
      [candidateId],
    );
    const [interviewColumns] = await connection.query("SHOW COLUMNS FROM phong_van");
    if (interviewColumns.some(column => column.Field === "ung_vien_id")) {
      await connection.query("DELETE FROM phong_van WHERE ung_vien_id = ?", [candidateId]);
    }
    const [decisionColumns] = await connection.query("SHOW COLUMNS FROM quyet_dinh");
    if (decisionColumns.some(column => column.Field === "ung_vien_id")) {
      await connection.query("DELETE FROM quyet_dinh WHERE ung_vien_id = ?", [candidateId]);
    }
    const [analysisColumns] = await connection.query("SHOW COLUMNS FROM phan_tich_ai");
    if (analysisColumns.some(column => column.Field === "ung_vien_id")) {
      await connection.query("DELETE FROM phan_tich_ai WHERE ung_vien_id = ?", [candidateId]);
    }
    await connection.query("DELETE FROM cv WHERE id = ? AND ung_vien_id = ?", [cvId, candidateId]);
    const [deleted] = await connection.query("DELETE FROM ung_vien WHERE id = ?", [candidateId]);
    if (!deleted.affectedRows) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Không tìm thấy ứng viên." });
    }
    await connection.commit();
    transactionStarted = false;
    if (filePathOrUrl && /^https?:\/\//i.test(filePathOrUrl)) {
      try { await xoaBlobCV(filePathOrUrl); } catch (error) { console.error("Không xóa được CV trên Blob:", error); }
    } else {
      const localPath = duongDanFile(filePathOrUrl);
      if (localPath) fs.unlink(localPath, () => { });
    }
    res.json({ message: "Đã xóa CV và ứng viên thành công." });
  } catch (error) {
    if (connection && transactionStarted) {
      try { await connection.rollback(); } catch (rollbackError) { console.error("Rollback xóa CV/ứng viên thất bại:", rollbackError); }
    }
    console.error("DELETE /api/ung-vien/:id/cv/:cvId:", error);
    res.status(500).json({ message: "Không xóa được CV và ứng viên. Hãy kiểm tra dữ liệu liên quan trong database." });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
