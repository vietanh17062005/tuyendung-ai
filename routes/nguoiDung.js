const express = require("express");
const db = require("../database/db");

const { kiemTraDangNhap, kiemTraVaiTro, xoaBoNhoTaiKhoan } = require("../middleware/auth");
const { taoMatKhauNgauNhien, bamMatKhau } = require("../services/matKhau");
const { guiThuMatKhauMoi } = require("../services/emailPhongVan");
const { damBaoCotDoiMatKhau, datPhaiDoiMatKhau } = require("../services/doiMatKhauLanDau");

const MAU_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const router = express.Router();

// Trả về true nếu số điện thoại đã thuộc về một tài khoản khác.
// Số điện thoại Việt Nam (bắt buộc): 10 chữ số bắt đầu bằng 0, hoặc +84 / 84 kèm 9 chữ số.
function soDienThoaiHopLe(soDienThoai) {
  const so = String(soDienThoai || "").replace(/[\s.\-()]/g, "");
  return /^(0\d{9}|\+?84\d{9})$/.test(so);
}
const LOI_THIEU_SO_DIEN_THOAI = "Vui lòng nhập số điện thoại.";
const LOI_SO_DIEN_THOAI = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0 (ví dụ 0912345678).";

async function soDienThoaiDaTonTai(soDienThoai, boQuaId = 0) {
  // +84 912 345 678 và 0912345678 là cùng một số.
  const chuanHoaSo = v => String(v || "").replace(/[^0-9+]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
  const chuanHoa = chuanHoaSo(soDienThoai);
  if (!chuanHoa) return false;
  const [rows] = await db.query(
    "SELECT so_dien_thoai FROM nguoi_dung WHERE so_dien_thoai IS NOT NULL AND so_dien_thoai <> '' AND id <> ?",
    [boQuaId],
  );
  return rows.some(row => chuanHoaSo(row.so_dien_thoai) === chuanHoa);
}

async function capNhatSoDienThoai(nguoiDungId, soDienThoai) {
  await db.query(
    "UPDATE nguoi_dung SET so_dien_thoai = ? WHERE id = ?",
    [soDienThoai || null, nguoiDungId],
  );
}

// Danh sách người dùng
router.get(
  "/",
  kiemTraDangNhap,
  kiemTraVaiTro("admin"),
  async function(req, res) {
    try {
      const [columns] = await db.query("SHOW COLUMNS FROM nguoi_dung");
      const columnNames = new Set(columns.map(column => column.Field));
      const chooseColumn = candidates => candidates.find(name => columnNames.has(name));
      const nameColumn = chooseColumn(["ho_ten", "ten", "name"]);
      const emailColumn = chooseColumn(["email"]);
      const usernameColumn = chooseColumn(["ten_dang_nhap", "username", "user_name"]);
      const phoneColumn = chooseColumn(["sdt", "so_dien_thoai", "phone", "dien_thoai"]);
      const roleColumn = chooseColumn(["vai_tro"]);
      const statusColumn = chooseColumn(["trang_thai", "status", "trangthai"]);

      if (!columnNames.has("id") || !roleColumn) {
        return res.status(500).json({
          message: "Bảng nguoi_dung thiếu cột id hoặc vai_tro.",
        });
      }

      const phoneExpression = phoneColumn ? `nd.\`${phoneColumn}\`` : "NULL";
      const loginExpression = usernameColumn
        ? emailColumn
          ? `COALESCE(NULLIF(nd.\`${usernameColumn}\`, ''), nd.\`${emailColumn}\`)`
          : `nd.\`${usernameColumn}\``
        : emailColumn
          ? `nd.\`${emailColumn}\``
          : "CAST(nd.id AS CHAR)";

      const [rows] = await db.query(`
                SELECT nd.id,
                    ${loginExpression} AS ten_dang_nhap,
                    ${nameColumn ? `nd.\`${nameColumn}\`` : "CAST(nd.id AS CHAR)"} AS ho_ten,
                    ${phoneExpression} AS sdt,
                    ${emailColumn ? `nd.\`${emailColumn}\`` : "NULL"} AS email,
                    nd.\`${roleColumn}\` AS vai_tro,
                    ${statusColumn ? `nd.\`${statusColumn}\`` : "'hoat_dong'"} AS trang_thai,
                    ${columnNames.has("ngay_tao") ? "nd.ngay_tao" : "NULL"} AS ngay_tao,
                    ${columnNames.has("ngay_sua") ? "nd.ngay_sua" : "NULL"} AS ngay_sua
                FROM nguoi_dung nd
                ORDER BY nd.id DESC
            `);

      res.json(rows);
    } catch (error) {
      console.error("GET /api/nguoi-dung:", error);

      res.status(500).json({
        message: "Không lấy được danh sách người dùng",
      });
    }
  },
);

// Thêm người dùng
router.post(
  "/",
  kiemTraDangNhap,
  kiemTraVaiTro("admin"),
  async function(req, res) {
    try {
      // Mật khẩu không do admin nhập: hệ thống tự sinh và gửi về email đăng ký.
      const { vai_tro, trang_thai, sdt } = req.body;
      const ho_ten = String(req.body.ho_ten || "").trim();
      // Email lưu chữ thường để đăng nhập và kiểm tra trùng không phân biệt hoa/thường.
      const email = String(req.body.email || "").trim().toLowerCase();

      if (!ho_ten) {
        return res.status(400).json({ message: "Vui lòng nhập họ tên.", field: "ho_ten" });
      }
      if (!email) {
        return res.status(400).json({ message: "Vui lòng nhập email.", field: "email" });
      }
      if (!MAU_EMAIL.test(email)) {
        return res.status(400).json({ message: "Email không đúng định dạng.", field: "email" });
      }
      // Kiểm tra độ dài theo cột DB trước khi gửi thư, tránh gửi mật khẩu cho tài khoản không tạo được.
      if (ho_ten.length > 100) {
        return res.status(400).json({ message: "Họ tên tối đa 100 ký tự.", field: "ho_ten" });
      }
      if (email.length > 150) {
        return res.status(400).json({ message: "Email tối đa 150 ký tự.", field: "email" });
      }
      if (trang_thai && !["hoat_dong", "bi_khoa"].includes(trang_thai)) {
        return res.status(400).json({ message: "Trạng thái tài khoản không hợp lệ." });
      }
      if (!vai_tro) {
        return res.status(400).json({ message: "Vui lòng chọn vai trò.", field: "vai_tro" });
      }

      const vaiTroHopLe = ["admin", "manager", "hr", "interviewer"];

      if (!vaiTroHopLe.includes(vai_tro)) {
        return res.status(400).json({
          message: "Vai trò không hợp lệ",
        });
      }

      const [tonTai] = await db.query(
        "SELECT id FROM nguoi_dung WHERE LOWER(email) = ?",
        [email],
      );

      if (tonTai.length > 0) {
        return res.status(400).json({
          message: "Email đã tồn tại.",
          field: "email",
        });
      }

      if (!String(sdt || "").trim()) {
        return res.status(400).json({ message: LOI_THIEU_SO_DIEN_THOAI, field: "sdt" });
      }
      if (!soDienThoaiHopLe(sdt)) {
        return res.status(400).json({ message: LOI_SO_DIEN_THOAI, field: "sdt" });
      }

      if (await soDienThoaiDaTonTai(sdt)) {
        return res.status(400).json({ message: "Số điện thoại đã tồn tại.", field: "sdt" });
      }

      const mat_khau = taoMatKhauNgauNhien();

      // Có sẵn cột đánh dấu "phải đổi mật khẩu" trước khi gửi thư và tạo tài khoản.
      await damBaoCotDoiMatKhau();

      // Gửi thư trước; không gửi được thì không tạo tài khoản mà không ai biết mật khẩu.
      try {
        await guiThuMatKhauMoi({ email, hoTen: ho_ten, matKhau: mat_khau, taiKhoanMoi: true });
      } catch (error) {
        console.error("Gửi email tài khoản mới:", error);
        return res.status(502).json({
          message: "Không gửi được email chứa mật khẩu nên tài khoản chưa được tạo.",
          field: "email",
        });
      }

      const [result] = await db.query(
        `
                INSERT INTO nguoi_dung
                (
                    ho_ten,
                    email,
                    mat_khau,
                    vai_tro,
                    trang_thai
                )
                VALUES (?, ?, ?, ?, ?)
                `,
        [ho_ten, email, await bamMatKhau(mat_khau), vai_tro, trang_thai || "hoat_dong"],
      );

      if (sdt !== undefined) {
        await capNhatSoDienThoai(result.insertId, String(sdt).trim());
      }

      // Mật khẩu gửi qua email chỉ là tạm thời: bắt đổi ở lần đăng nhập đầu tiên.
      await datPhaiDoiMatKhau(result.insertId, true);

      res.json({
        message: `Đã tạo tài khoản và gửi mật khẩu về ${email}.`,
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Không thêm được người dùng",
      });
    }
  },
);

// Sửa người dùng
router.put(
  "/:id",
  kiemTraDangNhap,
  kiemTraVaiTro("admin"),
  async function(req, res) {
    try {
      const id = Number(req.params.id);

      // Không nhận mật khẩu ở đây: mỗi người tự đổi mật khẩu của mình trong mục Tài khoản,
      // quên mật khẩu thì admin dùng chức năng đặt lại để gửi mật khẩu mới về email.
      const { vai_tro, trang_thai, sdt } = req.body;
      const ho_ten = String(req.body.ho_ten || "").trim();
      const email = String(req.body.email || "").trim().toLowerCase();
      const trangThaiMoi = trang_thai || "hoat_dong";

      if (!Number.isSafeInteger(id) || id < 1 || !ho_ten || !email || !vai_tro) {
        return res.status(400).json({
          message: "Vui lòng nhập đầy đủ thông tin",
        });
      }

      if (!["hoat_dong", "bi_khoa"].includes(trangThaiMoi)) {
        return res.status(400).json({ message: "Trạng thái tài khoản không hợp lệ." });
      }
      if (!MAU_EMAIL.test(email)) {
        return res.status(400).json({ message: "Email không đúng định dạng.", field: "email" });
      }
      if (ho_ten.length > 100) {
        return res.status(400).json({ message: "Họ tên tối đa 100 ký tự.", field: "ho_ten" });
      }
      if (email.length > 150) {
        return res.status(400).json({ message: "Email tối đa 150 ký tự.", field: "email" });
      }

      const vaiTroHopLe = ["admin", "manager", "hr", "interviewer"];

      if (!vaiTroHopLe.includes(vai_tro)) {
        return res.status(400).json({
          message: "Vai trò không hợp lệ",
        });
      }

      const [taiKhoanHienTai] = await db.query(
        "SELECT id, vai_tro, trang_thai FROM nguoi_dung WHERE id = ?",
        [id],
      );
      if (!taiKhoanHienTai.length) {
        return res.status(404).json({ message: "Không tìm thấy tài khoản." });
      }

      if (id === Number(req.nguoiDung.id) && (vai_tro !== "admin" || trangThaiMoi !== "hoat_dong")) {
        return res.status(400).json({ message: "Bạn không thể tự hạ quyền hoặc khóa tài khoản đang đăng nhập." });
      }

      const adminHienTai = taiKhoanHienTai[0].vai_tro === "admin" &&
        taiKhoanHienTai[0].trang_thai === "hoat_dong";
      const adminSauCapNhat = vai_tro === "admin" && trangThaiMoi === "hoat_dong";
      if (adminHienTai && !adminSauCapNhat) {
        const [admins] = await db.query(
          "SELECT COUNT(*) AS so_luong FROM nguoi_dung WHERE vai_tro = 'admin' AND trang_thai = 'hoat_dong' AND id <> ?",
          [id],
        );
        if (Number(admins[0]?.so_luong || 0) === 0) {
          return res.status(400).json({ message: "Không thể hạ quyền hoặc khóa tài khoản admin hoạt động cuối cùng." });
        }
      }

      const [emailTrung] = await db.query(
        `
                SELECT id
                FROM nguoi_dung
                WHERE LOWER(email) = ?
                AND id <> ?
                `,
        [email, id],
      );

      if (emailTrung.length > 0) {
        return res.status(400).json({
          message: "Email đã tồn tại.",
          field: "email",
        });
      }

      if (!String(sdt || "").trim()) {
        return res.status(400).json({ message: LOI_THIEU_SO_DIEN_THOAI, field: "sdt" });
      }
      if (!soDienThoaiHopLe(sdt)) {
        return res.status(400).json({ message: LOI_SO_DIEN_THOAI, field: "sdt" });
      }

      if (await soDienThoaiDaTonTai(sdt, id)) {
        return res.status(400).json({ message: "Số điện thoại đã tồn tại.", field: "sdt" });
      }

      const [columns] = await db.query("SHOW COLUMNS FROM nguoi_dung");
      const columnNames = new Set(columns.map(column => column.Field));
      const updates = ["ho_ten = ?", "email = ?", "vai_tro = ?", "trang_thai = ?"];
      const values = [ho_ten, email, vai_tro, trangThaiMoi];

      if (columnNames.has("ngay_sua")) updates.push("ngay_sua = NOW()");

      await db.query(
        `UPDATE nguoi_dung SET ${updates.join(", ")} WHERE id = ?`,
        [...values, id],
      );
      xoaBoNhoTaiKhoan(id);

      if (sdt !== undefined) {
        await capNhatSoDienThoai(id, String(sdt).trim());
      }

      res.json({
        message: "Cập nhật người dùng thành công",
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Không cập nhật được người dùng",
      });
    }
  },
);

// Xóa tài khoản chưa được tham chiếu bởi dữ liệu tuyển dụng.
router.delete(
  "/:id",
  kiemTraDangNhap,
  kiemTraVaiTro("admin"),
  async function(req, res) {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ message: "Tài khoản không hợp lệ." });
      }
      if (id === Number(req.nguoiDung.id)) {
        return res.status(400).json({ message: "Bạn không thể xóa tài khoản đang đăng nhập." });
      }

      const [accounts] = await db.query(
        "SELECT id, vai_tro, trang_thai FROM nguoi_dung WHERE id = ?",
        [id],
      );
      if (!accounts.length) {
        return res.status(404).json({ message: "Không tìm thấy tài khoản." });
      }

      if (accounts[0].vai_tro === "admin" && accounts[0].trang_thai === "hoat_dong") {
        const [admins] = await db.query(
          "SELECT COUNT(*) AS so_luong FROM nguoi_dung WHERE vai_tro = 'admin' AND trang_thai = 'hoat_dong' AND id <> ?",
          [id],
        );
        if (Number(admins[0]?.so_luong || 0) === 0) {
          return res.status(400).json({ message: "Không thể xóa tài khoản admin hoạt động cuối cùng." });
        }
      }

      const [references] = await db.query(`
        SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name
        FROM information_schema.KEY_COLUMN_USAGE
        WHERE REFERENCED_TABLE_SCHEMA = DATABASE()
          AND REFERENCED_TABLE_NAME = 'nguoi_dung'
          AND REFERENCED_COLUMN_NAME = 'id'
      `);

      for (const reference of references) {
        const table = String(reference.table_name).replace(/`/g, "``");
        const column = String(reference.column_name).replace(/`/g, "``");
        const [rows] = await db.query(
          `SELECT COUNT(*) AS so_luong FROM \`${table}\` WHERE \`${column}\` = ?`,
          [id],
        );
        if (Number(rows[0]?.so_luong || 0) > 0) {
          return res.status(409).json({
            message: "Không thể xóa tài khoản này vì đã có dữ liệu tuyển dụng liên quan. Bạn có thể khóa tài khoản thay cho việc xóa.",
          });
        }
      }

      // Hai cột này không có khóa ngoại nhưng vẫn ghi người thao tác; id đã xóa có thể được cấp lại
      // cho tài khoản mới và "nhận" nhầm phiếu đánh giá / điều chỉnh điểm cũ.
      for (const [bang, cot] of [["danh_gia_phong_van", "nguoi_danh_gia_id"], ["ung_vien", "nguoi_ghi_de_id"]]) {
        const [rows] = await db.query(`SELECT COUNT(*) AS so_luong FROM ${bang} WHERE ${cot} = ?`, [id]);
        if (Number(rows[0]?.so_luong || 0) > 0) {
          return res.status(409).json({
            message: "Không thể xóa tài khoản này vì đã có dữ liệu tuyển dụng liên quan. Bạn có thể khóa tài khoản thay cho việc xóa.",
          });
        }
      }

      await db.query("DELETE FROM nguoi_dung WHERE id = ?", [id]);
      xoaBoNhoTaiKhoan(id);
      return res.json({ message: "Đã xóa tài khoản." });
    } catch (error) {
      console.error("DELETE /api/nguoi-dung/:id:", error);
      return res.status(500).json({ message: "Không xóa được tài khoản." });
    }
  },
);

// Đặt lại mật khẩu: sinh mật khẩu mới và gửi về email đăng ký của tài khoản.
router.post(
  "/:id/dat-lai-mat-khau",
  kiemTraDangNhap,
  kiemTraVaiTro("admin"),
  async function(req, res) {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ message: "Tài khoản không hợp lệ." });
      }
      if (id === Number(req.nguoiDung.id)) {
        return res.status(400).json({ message: "Hãy đổi mật khẩu của bạn trong mục Tài khoản." });
      }

      const [accounts] = await db.query(
        "SELECT id, ho_ten, email FROM nguoi_dung WHERE id = ?",
        [id],
      );
      if (!accounts.length) {
        return res.status(404).json({ message: "Không tìm thấy tài khoản." });
      }
      const taiKhoan = accounts[0];
      if (!String(taiKhoan.email || "").trim()) {
        return res.status(400).json({ message: "Tài khoản chưa có email đăng ký để nhận mật khẩu mới." });
      }

      const matKhauMoi = taoMatKhauNgauNhien();

      // Gửi thư trước; chỉ đổi mật khẩu khi thư đã gửi được để người dùng không bị khóa ngoài.
      try {
        await guiThuMatKhauMoi({ email: taiKhoan.email, hoTen: taiKhoan.ho_ten, matKhau: matKhauMoi });
      } catch (error) {
        console.error("Gửi email đặt lại mật khẩu:", error);
        return res.status(502).json({ message: "Không gửi được email nên mật khẩu chưa bị thay đổi." });
      }

      await db.query(
        "UPDATE nguoi_dung SET mat_khau = ?, ngay_sua = NOW() WHERE id = ?",
        [await bamMatKhau(matKhauMoi), id],
      );

      return res.json({ message: `Đã gửi mật khẩu mới về ${taiKhoan.email}.` });
    } catch (error) {
      console.error("POST /api/nguoi-dung/:id/dat-lai-mat-khau:", error);
      return res.status(500).json({ message: "Không đặt lại được mật khẩu." });
    }
  },
);

// Khóa / mở khóa
router.put(
  "/:id/trang-thai",
  kiemTraDangNhap,
  kiemTraVaiTro("admin"),
  async function(req, res) {
    try {
      const id = Number(req.params.id);
      const { trang_thai } = req.body;

      if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({ message: "Tài khoản không hợp lệ." });
      }

      if (trang_thai !== "hoat_dong" && trang_thai !== "bi_khoa") {
        return res.status(400).json({
          message: "Trạng thái không hợp lệ",
        });
      }

      if (id === Number(req.nguoiDung.id) && trang_thai === "bi_khoa") {
        return res.status(400).json({ message: "Bạn không thể khóa tài khoản đang đăng nhập." });
      }

      const [accounts] = await db.query(
        "SELECT id, vai_tro, trang_thai FROM nguoi_dung WHERE id = ?",
        [id],
      );
      if (!accounts.length) {
        return res.status(404).json({ message: "Không tìm thấy tài khoản." });
      }

      if (accounts[0].vai_tro === "admin" &&
          accounts[0].trang_thai === "hoat_dong" &&
          trang_thai === "bi_khoa") {
        const [admins] = await db.query(
          "SELECT COUNT(*) AS so_luong FROM nguoi_dung WHERE vai_tro = 'admin' AND trang_thai = 'hoat_dong' AND id <> ?",
          [id],
        );
        if (Number(admins[0]?.so_luong || 0) === 0) {
          return res.status(400).json({ message: "Không thể khóa tài khoản admin hoạt động cuối cùng." });
        }
      }

      await db.query(
        `
                UPDATE nguoi_dung
                SET
                    trang_thai = ?,
                    ngay_sua = NOW()
                WHERE id = ?
                `,
        [trang_thai, id],
      );
      xoaBoNhoTaiKhoan(id);

      res.json({
        message: "Cập nhật trạng thái thành công",
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Không cập nhật được trạng thái",
      });
    }
  },
);

module.exports = router;
