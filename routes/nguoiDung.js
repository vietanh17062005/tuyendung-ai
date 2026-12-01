const express = require("express");
const db = require("../database/db");

const { kiemTraDangNhap, kiemTraVaiTro } = require("../middleware/auth");

const router = express.Router();

async function capNhatSoDienThoai(nguoiDungId, soDienThoai) {
  const [columns] = await db.query("SHOW COLUMNS FROM nguoi_dung");
  const columnNames = new Set(columns.map(column => column.Field));
  const phoneColumn = ["sdt", "so_dien_thoai", "phone", "dien_thoai"]
    .find(name => columnNames.has(name));

  if (phoneColumn) {
    const updatedAt = columnNames.has("ngay_sua") ? ", ngay_sua = NOW()" : "";
    await db.query(
      `UPDATE nguoi_dung SET \`${phoneColumn}\` = ?${updatedAt} WHERE id = ?`,
      [soDienThoai || null, nguoiDungId],
    );
    return;
  }

  const [phoneTables] = await db.query("SHOW TABLES LIKE 'nguoi_phong_van'");
  if (!phoneTables.length) {
    await db.query(`
      CREATE TABLE IF NOT EXISTS nguoi_phong_van (
        id INT NOT NULL AUTO_INCREMENT,
        nguoi_dung_id INT NOT NULL,
        so_dien_thoai VARCHAR(30) NULL,
        bo_phan VARCHAR(150) NULL,
        chuc_danh VARCHAR(150) NULL,
        ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_nguoi_phong_van_nguoi_dung (nguoi_dung_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  await db.query(`
    INSERT INTO nguoi_phong_van (nguoi_dung_id, so_dien_thoai)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE so_dien_thoai = VALUES(so_dien_thoai)
  `, [nguoiDungId, soDienThoai || null]);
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

      let phoneExpression = phoneColumn ? `nd.\`${phoneColumn}\`` : "NULL";
      let phoneJoin = "";
      if (!phoneColumn) {
        const [phoneTable] = await db.query("SHOW TABLES LIKE 'nguoi_phong_van'");
        if (phoneTable.length) {
          phoneExpression = "npv.so_dien_thoai";
          phoneJoin = "LEFT JOIN nguoi_phong_van npv ON npv.nguoi_dung_id = nd.id";
        }
      }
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
                ${phoneJoin}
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
      const { ho_ten, email, mat_khau, vai_tro, trang_thai, sdt } = req.body;

      if (!ho_ten || !email || !mat_khau || !vai_tro) {
        return res.status(400).json({
          message: "Vui lòng nhập đầy đủ thông tin",
        });
      }

      const vaiTroHopLe = ["admin", "manager", "hr", "interviewer", "viewer"];

      if (!vaiTroHopLe.includes(vai_tro)) {
        return res.status(400).json({
          message: "Vai trò không hợp lệ",
        });
      }

      const [tonTai] = await db.query(
        "SELECT id FROM nguoi_dung WHERE email = ?",
        [email],
      );

      if (tonTai.length > 0) {
        return res.status(400).json({
          message: "Email đã tồn tại",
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
        [ho_ten, email, mat_khau, vai_tro, trang_thai || "hoat_dong"],
      );

      if (sdt !== undefined) {
        await capNhatSoDienThoai(result.insertId, String(sdt).trim());
      }

      res.json({
        message: "Thêm người dùng thành công",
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

      const { ho_ten, email, mat_khau, vai_tro, trang_thai, sdt } = req.body;
      const trangThaiMoi = trang_thai || "hoat_dong";

      if (!Number.isSafeInteger(id) || id < 1 || !ho_ten || !email || !vai_tro) {
        return res.status(400).json({
          message: "Vui lòng nhập đầy đủ thông tin",
        });
      }

      if (!["hoat_dong", "bi_khoa"].includes(trangThaiMoi)) {
        return res.status(400).json({ message: "Trạng thái tài khoản không hợp lệ." });
      }

      const vaiTroHopLe = ["admin", "manager", "hr", "interviewer", "viewer"];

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
                WHERE email = ?
                AND id <> ?
                `,
        [email, id],
      );

      if (emailTrung.length > 0) {
        return res.status(400).json({
          message: "Email đã được sử dụng",
        });
      }

      const [columns] = await db.query("SHOW COLUMNS FROM nguoi_dung");
      const columnNames = new Set(columns.map(column => column.Field));
      const updates = ["ho_ten = ?", "email = ?", "vai_tro = ?", "trang_thai = ?"];
      const values = [ho_ten, email, vai_tro, trangThaiMoi];

      if (mat_khau && mat_khau.trim() !== "") {
        updates.splice(2, 0, "mat_khau = ?");
        values.splice(2, 0, mat_khau);
      }
      if (columnNames.has("ngay_sua")) updates.push("ngay_sua = NOW()");

      await db.query(
        `UPDATE nguoi_dung SET ${updates.join(", ")} WHERE id = ?`,
        [...values, id],
      );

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
        if (reference.table_name === "nguoi_phong_van") continue;
        const table = String(reference.table_name).replace(/`/g, "``");
        const column = String(reference.column_name).replace(/`/g, "``");
        const [rows] = await db.query(
          `SELECT COUNT(*) AS so_luong FROM \`${table}\` WHERE \`${column}\` = ?`,
          [id],
        );
        if (Number(rows[0]?.so_luong || 0) > 0) {
          return res.status(409).json({
            message: "Tài khoản đang được dữ liệu tuyển dụng tham chiếu; hãy khóa tài khoản để giữ nguyên lịch sử.",
          });
        }
      }

      const [phoneTables] = await db.query("SHOW TABLES LIKE 'nguoi_phong_van'");
      if (phoneTables.length) {
        await db.query("DELETE FROM nguoi_phong_van WHERE nguoi_dung_id = ?", [id]);
      }
      await db.query("DELETE FROM nguoi_dung WHERE id = ?", [id]);
      return res.json({ message: "Đã xóa tài khoản." });
    } catch (error) {
      console.error("DELETE /api/nguoi-dung/:id:", error);
      return res.status(500).json({ message: "Không xóa được tài khoản." });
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
