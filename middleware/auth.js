const jwt = require("jsonwebtoken");
const db = require("../database/db");

// Token chỉ chứng minh danh tính; vai trò và trạng thái lấy lại từ DB (nhớ tạm 15 giây)
// để khóa / xóa / đổi vai trò tài khoản có hiệu lực ngay, không đợi token hết hạn.
const THOI_GIAN_NHO_TAI_KHOAN = 15 * 1000;
const boNhoTaiKhoan = new Map();

async function layTaiKhoanHienTai(id) {
  const daNho = boNhoTaiKhoan.get(id);
  if (daNho && Date.now() - daNho.luc < THOI_GIAN_NHO_TAI_KHOAN) return daNho.taiKhoan;
  const [rows] = await db.query(
    "SELECT id, ho_ten, email, vai_tro, trang_thai FROM nguoi_dung WHERE id = ? LIMIT 1",
    [id],
  );
  const taiKhoan = rows[0] || null;
  if (boNhoTaiKhoan.size > 1000) boNhoTaiKhoan.clear();
  boNhoTaiKhoan.set(id, { taiKhoan, luc: Date.now() });
  return taiKhoan;
}

// Gọi sau khi sửa / khóa / xóa tài khoản để lần kiểm tra sau đọc lại DB ngay.
function xoaBoNhoTaiKhoan(id) {
  boNhoTaiKhoan.delete(Number(id));
}

async function kiemTraDangNhap(req, res, next) {
  const token = req.headers.authorization;

  if (!token) {
    return res.status(401).json({
      message: "Chưa đăng nhập",
    });
  }

  try {
    const chuoiToken = token.split(" ")[1];
    const nguoiDung = jwt.verify(chuoiToken, process.env.JWT_SECRET);

    req.nguoiDung = nguoiDung;
  } catch (error) {
    return res.status(401).json({
      message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn",
    });
  }

  try {
    const taiKhoan = await layTaiKhoanHienTai(Number(req.nguoiDung.id));
    if (!taiKhoan) {
      return res.status(401).json({ message: "Tài khoản không còn tồn tại. Vui lòng đăng nhập lại." });
    }
    if (taiKhoan.trang_thai !== "hoat_dong") {
      return res.status(401).json({ message: "Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên." });
    }
    req.nguoiDung.ho_ten = taiKhoan.ho_ten;
    req.nguoiDung.email = taiKhoan.email;
    req.nguoiDung.vai_tro = taiKhoan.vai_tro;
  } catch (error) {
    console.error("Không kiểm tra được tài khoản đăng nhập:", error.message);
    return res.status(503).json({ message: "Không kiểm tra được phiên đăng nhập. Vui lòng thử lại." });
  }

  // Tài khoản mới chưa đổi mật khẩu tạm thời: chỉ được xem / đổi mật khẩu của mình.
  if (req.nguoiDung.phai_doi_mat_khau) {
    const duongDan = String(req.originalUrl || "").split("?")[0].replace(/\/+$/, "");
    const duocPhep =
      (req.method === "PUT" && duongDan === "/api/tai-khoan/mat-khau") ||
      (req.method === "GET" && duongDan === "/api/tai-khoan");
    if (!duocPhep) {
      return res.status(403).json({
        message: "Vui lòng đổi mật khẩu tạm thời trước khi sử dụng hệ thống.",
        ma_loi: "PHAI_DOI_MAT_KHAU",
      });
    }
  }

  next();
}

// Token đăng nhập; phaiDoiMatKhau = true thì token chỉ dùng được để đổi mật khẩu.
function taoToken(nguoiDung, { phaiDoiMatKhau = false } = {}) {
  return jwt.sign(
    {
      id: nguoiDung.id,
      ho_ten: nguoiDung.ho_ten,
      email: nguoiDung.email,
      vai_tro: nguoiDung.vai_tro,
      ...(phaiDoiMatKhau ? { phai_doi_mat_khau: true } : {}),
    },
    process.env.JWT_SECRET,
    { expiresIn: phaiDoiMatKhau ? "30m" : "1d" },
  );
}

function kiemTraVaiTro(...vaiTroChoPhep) {
  return function(req, res, next) {
    if (!vaiTroChoPhep.includes(req.nguoiDung.vai_tro)) {
      return res.status(403).json({
        message: "Bạn không có quyền thực hiện thao tác này",
      });
    }

    next();
  };
}

module.exports = {
  kiemTraDangNhap,
  kiemTraVaiTro,
  taoToken,
  xoaBoNhoTaiKhoan,
};
