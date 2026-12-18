// Tài khoản mới do admin tạo nhận mật khẩu tạm thời qua email: phải đổi mật khẩu
// ngay ở lần đăng nhập đầu tiên. Cờ lưu ở cột nguoi_dung.phai_doi_mat_khau (1 = phải đổi).
const db = require("../database/db");

const TEN_COT = "phai_doi_mat_khau";
let daCoCot = false;

// Cơ sở dữ liệu cũ chưa có cột này: coi như mọi tài khoản không phải đổi.
async function coCotDoiMatKhau() {
  if (daCoCot) return true;
  const [rows] = await db.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'nguoi_dung' AND COLUMN_NAME = ?
     LIMIT 1`,
    [TEN_COT],
  );
  daCoCot = rows.length > 0;
  return daCoCot;
}

// Thêm cột (mặc định 0 → tài khoản đang có không bị bắt đổi). Chỉ gọi khi tạo tài khoản mới.
async function damBaoCotDoiMatKhau() {
  if (await coCotDoiMatKhau()) return;
  try {
    await db.query(`ALTER TABLE nguoi_dung ADD COLUMN ${TEN_COT} TINYINT(1) NOT NULL DEFAULT 0`);
  } catch (error) {
    // Lệnh khác vừa thêm cột cùng lúc.
    if (error?.code !== "ER_DUP_FIELDNAME") throw error;
  }
  daCoCot = true;
}

async function datPhaiDoiMatKhau(idNguoiDung, phaiDoi) {
  if (!phaiDoi && !(await coCotDoiMatKhau())) return;
  if (phaiDoi) await damBaoCotDoiMatKhau();
  await db.query(`UPDATE nguoi_dung SET ${TEN_COT} = ? WHERE id = ?`, [phaiDoi ? 1 : 0, idNguoiDung]);
}

function laPhaiDoiMatKhau(nguoiDung) {
  return Number(nguoiDung?.[TEN_COT]) === 1;
}

module.exports = {
  coCotDoiMatKhau,
  damBaoCotDoiMatKhau,
  datPhaiDoiMatKhau,
  laPhaiDoiMatKhau,
};
