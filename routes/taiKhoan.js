const express = require("express");
const db = require("../database/db");

const { kiemTraDangNhap, taoToken, xoaBoNhoTaiKhoan } = require("../middleware/auth");
const { datPhaiDoiMatKhau } = require("../services/doiMatKhauLanDau");

const { kiemTraMatKhau, bamMatKhau, soKhopMatKhau } = require("../services/matKhau");
const router = express.Router();

// Lấy thông tin tài khoản
router.get("/", kiemTraDangNhap, async function(req, res) {
  try {
    const [rows] = await db.query(
      `
                SELECT
                    id,
                    ho_ten,
                    email,
                    vai_tro,
                    trang_thai,
                    ngay_tao
                FROM nguoi_dung
                WHERE id = ?
            `,
      [req.nguoiDung.id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Không tìm thấy tài khoản",
      });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error("GET /api/tai-khoan:", error);

    res.status(500).json({
      message: "Không lấy được thông tin tài khoản",
      error: error.message,
    });
  }
});

// Cập nhật thông tin tài khoản
router.put("/", kiemTraDangNhap, async function(req, res) {
  try {
    const { ho_ten, email } = req.body;

    if (!ho_ten || !ho_ten.trim() || !email || !email.trim()) {
      return res.status(400).json({
        message: "Vui lòng nhập đầy đủ thông tin",
      });
    }

    // Email lưu chữ thường để đăng nhập không phân biệt hoa/thường.
    const emailMoi = email.trim().toLowerCase();
    const hoTenMoi = ho_ten.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailMoi) || emailMoi.length > 150) {
      return res.status(400).json({ message: "Email không đúng định dạng (tối đa 150 ký tự)." });
    }
    if (hoTenMoi.length > 100) {
      return res.status(400).json({ message: "Họ tên tối đa 100 ký tự." });
    }

    const [emailTrung] = await db.query(
      `
                SELECT id
                FROM nguoi_dung
                WHERE LOWER(email) = ?
                AND id <> ?
            `,
      [emailMoi, req.nguoiDung.id],
    );

    if (emailTrung.length > 0) {
      return res.status(400).json({
        message: "Email đã được sử dụng",
      });
    }

    await db.query(
      `
                UPDATE nguoi_dung
                SET
                    ho_ten = ?,
                    email = ?,
                    ngay_sua = CURRENT_TIMESTAMP
                WHERE id = ?
            `,
      [hoTenMoi, emailMoi, req.nguoiDung.id],
    );
    xoaBoNhoTaiKhoan(req.nguoiDung.id);

    res.json({
      message: "Cập nhật thông tin thành công",
    });
  } catch (error) {
    console.error("PUT /api/tai-khoan:", error);

    res.status(500).json({
      message: "Không cập nhật được thông tin",
      error: error.message,
    });
  }
});

// Đổi mật khẩu
router.put("/mat-khau", kiemTraDangNhap, async function(req, res) {
  try {
    const { mat_khau_cu, mat_khau_moi } = req.body;

    if (!mat_khau_cu || !mat_khau_moi) {
      return res.status(400).json({
        message: "Vui lòng nhập đầy đủ mật khẩu",
      });
    }

    const loiMatKhau = kiemTraMatKhau(mat_khau_moi);
    if (loiMatKhau) {
      return res.status(400).json({
        message: loiMatKhau,
      });
    }

    if (mat_khau_moi === mat_khau_cu) {
      return res.status(400).json({
        message: "Mật khẩu mới phải khác mật khẩu hiện tại.",
      });
    }

    const [rows] = await db.query(
      `
                SELECT id, ho_ten, email, vai_tro, mat_khau
                FROM nguoi_dung
                WHERE id = ?
            `,
      [req.nguoiDung.id],
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Không tìm thấy tài khoản",
      });
    }

    if (!(await soKhopMatKhau(mat_khau_cu, rows[0].mat_khau)).hopLe) {
      return res.status(400).json({
        message: "Mật khẩu cũ không đúng",
      });
    }

    await db.query(
      `
                UPDATE nguoi_dung
                SET
                    mat_khau = ?,
                    ngay_sua = CURRENT_TIMESTAMP
                WHERE id = ?
            `,
      [await bamMatKhau(mat_khau_moi), req.nguoiDung.id],
    );

    // Đã đổi mật khẩu tạm thời: bỏ cờ và cấp token đăng nhập đầy đủ.
    await datPhaiDoiMatKhau(req.nguoiDung.id, false);
    const taiKhoan = rows[0];

    res.json({
      message: "Đổi mật khẩu thành công",
      ...(req.nguoiDung.phai_doi_mat_khau
        ? {
          token: taoToken(taiKhoan),
          nguoi_dung: {
            id: taiKhoan.id,
            ho_ten: taiKhoan.ho_ten,
            email: taiKhoan.email,
            vai_tro: taiKhoan.vai_tro,
          },
        }
        : {}),
    });
  } catch (error) {
    console.error("PUT /api/tai-khoan/mat-khau:", error);

    res.status(500).json({
      message: "Không đổi được mật khẩu",
      error: error.message,
    });
  }
});

/* Lấy danh sách người phỏng vấn */

module.exports = router;
