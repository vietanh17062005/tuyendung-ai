const express = require("express");
const db = require("../database/db");
const { bamMatKhau, soKhopMatKhau } = require("../services/matKhau");
const { taoToken } = require("../middleware/auth");
const { laPhaiDoiMatKhau } = require("../services/doiMatKhauLanDau");

const router = express.Router();

router.post("/login", async function(req, res) {
  try {
    const { email, mat_khau } = req.body;

    if (!email || !mat_khau) {
      return res.status(400).json({
        message: "Vui lòng nhập email và mật khẩu",
      });
    }

    // Email không phân biệt chữ hoa/thường (cột dùng collation _bin nên phải tự hạ chữ).
    const [rows] = await db.query("SELECT * FROM nguoi_dung WHERE LOWER(email) = ? LIMIT 1", [
      String(email).trim().toLowerCase(),
    ]);

    if (rows.length === 0) {
      return res.status(401).json({
        message: "Email hoặc mật khẩu không đúng",
      });
    }

    const nguoiDung = rows[0];

    const { hopLe, canBamLai } = await soKhopMatKhau(mat_khau, nguoiDung.mat_khau);
    if (!hopLe) {
      return res.status(401).json({
        message: "Email hoặc mật khẩu không đúng",
      });
    }

    // Tài khoản cũ còn lưu mật khẩu dạng chữ thường: băm lại ngay khi đăng nhập đúng.
    if (canBamLai) {
      await db.query("UPDATE nguoi_dung SET mat_khau = ? WHERE id = ?", [await bamMatKhau(mat_khau), nguoiDung.id]);
    }

    if (nguoiDung.trang_thai !== "hoat_dong") {
      return res.status(403).json({
        message: "Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên để được mở khóa.",
      });
    }

    // Tài khoản mới đăng nhập lần đầu bằng mật khẩu tạm thời: phải đổi mật khẩu trước.
    const phaiDoiMatKhau = laPhaiDoiMatKhau(nguoiDung);
    const token = taoToken(nguoiDung, { phaiDoiMatKhau });

    res.json({
      message: phaiDoiMatKhau ? "Vui lòng đổi mật khẩu tạm thời để tiếp tục." : "Đăng nhập thành công",
      token: token,
      ...(phaiDoiMatKhau ? { phai_doi_mat_khau: true } : {}),
      nguoi_dung: {
        id: nguoiDung.id,
        ho_ten: nguoiDung.ho_ten,
        email: nguoiDung.email,
        vai_tro: nguoiDung.vai_tro,
      },
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Lỗi máy chủ",
    });
  }
});

module.exports = router;
