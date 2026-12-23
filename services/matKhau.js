// Mật khẩu: kiểm tra độ mạnh, sinh mật khẩu tạm, băm/so khớp, cờ "phải đổi mật khẩu lần đầu".
const crypto = require("crypto");
const db = require("../database/db");

const DO_DAI_TOI_THIEU = 8;
const KY_TU_DAC_BIET = "!@#$%^&*?";

// Trả về thông báo lỗi nếu mật khẩu chưa đạt yêu cầu, hoặc null nếu hợp lệ.
function kiemTraMatKhau(matKhau) {
  const giaTri = String(matKhau ?? "");
  // Ô đăng nhập bỏ khoảng trắng đầu/cuối nên mật khẩu không được chứa chúng, tránh tự khóa mình.
  if (giaTri !== giaTri.trim()) return "Mật khẩu không được có khoảng trắng ở đầu hoặc cuối.";
  const thieu = [];
  if (giaTri.length < DO_DAI_TOI_THIEU) thieu.push(`ít nhất ${DO_DAI_TOI_THIEU} ký tự`);
  if (!/[A-Z]/.test(giaTri)) thieu.push("1 chữ hoa");
  if (!/[a-z]/.test(giaTri)) thieu.push("1 chữ thường");
  if (!/[0-9]/.test(giaTri)) thieu.push("1 chữ số");
  if (!/[^A-Za-z0-9\s]/.test(giaTri)) thieu.push("1 ký tự đặc biệt");
  return thieu.length ? `Mật khẩu phải có ${thieu.join(", ")}.` : null;
}

function chonNgauNhien(boKyTu) {
  return boKyTu[crypto.randomInt(boKyTu.length)];
}

// Sinh mật khẩu ngẫu nhiên luôn thỏa kiemTraMatKhau.
function taoMatKhauNgauNhien(doDai = DO_DAI_TOI_THIEU) {
  const hoa = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const thuong = "abcdefghijkmnpqrstuvwxyz";
  const so = "23456789";
  const kyTu = [chonNgauNhien(hoa), chonNgauNhien(thuong), chonNgauNhien(so), chonNgauNhien(KY_TU_DAC_BIET)];
  const tatCa = hoa + thuong + so + KY_TU_DAC_BIET;
  while (kyTu.length < Math.max(doDai, DO_DAI_TOI_THIEU)) kyTu.push(chonNgauNhien(tatCa));
  for (let i = kyTu.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [kyTu[i], kyTu[j]] = [kyTu[j], kyTu[i]];
  }
  return kyTu.join("");
}

// Băm mật khẩu bằng scrypt (có sẵn trong Node), lưu dạng "scrypt$<salt>$<hash>" (base64).
const TIEN_TO_BAM = "scrypt$";
const DO_DAI_KHOA = 64;

function scryptAsync(matKhau, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(matKhau, salt, DO_DAI_KHOA, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

async function bamMatKhau(matKhau) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(String(matKhau), salt);
  return `${TIEN_TO_BAM}${salt.toString("base64")}$${hash.toString("base64")}`;
}

function daBam(giaTriLuu) {
  return String(giaTriLuu || "").startsWith(TIEN_TO_BAM);
}

// So khớp mật khẩu nhập vào với giá trị trong DB.
// Dữ liệu cũ còn lưu chữ thường vẫn đăng nhập được; khi đó canBamLai = true để gọi nơi băm lại ngay.
async function soKhopMatKhau(matKhau, giaTriLuu) {
  const nhap = String(matKhau ?? "");
  const luu = String(giaTriLuu ?? "");
  if (!luu) return { hopLe: false, canBamLai: false };

  if (!daBam(luu)) {
    const a = Buffer.from(nhap);
    const b = Buffer.from(luu);
    const hopLe = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { hopLe, canBamLai: hopLe };
  }

  const [, saltB64, hashB64] = luu.split("$");
  if (!saltB64 || !hashB64) return { hopLe: false, canBamLai: false };
  const hashLuu = Buffer.from(hashB64, "base64");
  const hashNhap = await scryptAsync(nhap, Buffer.from(saltB64, "base64"));
  const hopLe = hashLuu.length === hashNhap.length && crypto.timingSafeEqual(hashLuu, hashNhap);
  return { hopLe, canBamLai: false };
}

// ---- Đổi mật khẩu lần đầu ----
// Tài khoản mới do admin tạo nhận mật khẩu tạm thời qua email: phải đổi mật khẩu
// ngay ở lần đăng nhập đầu tiên. Cờ lưu ở cột nguoi_dung.phai_doi_mat_khau (1 = phải đổi).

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
  kiemTraMatKhau, taoMatKhauNgauNhien, bamMatKhau, daBam, soKhopMatKhau,
  coCotDoiMatKhau, damBaoCotDoiMatKhau, datPhaiDoiMatKhau, laPhaiDoiMatKhau,
};
