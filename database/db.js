const mysql = require("mysql2/promise");

const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 4000),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: "utf8mb4",
  // Ngày giờ trong DB là giờ Việt Nam; cố định +07:00 để máy chủ chạy ở múi giờ nào (vd Vercel = UTC) cũng đọc/ghi đúng.
  timezone: "+07:00",
  ssl: {
    minVersion: "TLSv1.2",
  },
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
  connectTimeout: 15000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});

let daBaoKetNoi = false; // chỉ in thông báo kết nối một lần, không in lại mỗi khi pool mở kết nối mới
db.on("connection", function(ketNoi) {
  // Phiên DB mặc định theo múi giờ máy chủ TiDB (UTC) nên NOW(), CURRENT_TIMESTAMP, CURRENT_DATE (cả giá trị mặc định
  // của cột ngày tạo / ngày sửa) bị chậm 7 tiếng. Đặt phiên về giờ Việt Nam cho khớp với timezone "+07:00" ở trên.
  // Lệnh này vào hàng đợi đầu tiên của kết nối mới nên chạy trước mọi truy vấn khác.
  ketNoi.query("SET time_zone = '+07:00'", function(loi) {
    if (loi) console.error("Không đặt được múi giờ +07:00 cho kết nối DB:", loi.message);
  });
  if (!daBaoKetNoi) {
    daBaoKetNoi = true;
    console.log("Đã kết nối tới TiDB Cloud.");
  }
});

/*
 * Cấp id tăng đúng 1 đơn vị.
 *
 * TiDB Cloud Serverless giữ sẵn một lô id tự tăng trong bộ nhớ; mỗi lần máy chủ TiDB
 * khởi động lại, phần id chưa dùng bị bỏ nên id nhảy hàng nghìn (vd 19 → 4018).
 * Vì vậy ứng dụng tự cấp id = MAX(id) + 1 cho mọi lệnh INSERT vào bảng có cột id tự tăng
 * (nếu lệnh không tự ghi id), và trả lại insertId như bình thường.
 */
const BANG_ID_TU_TANG_TTL = 10 * 60 * 1000;
let bangIdTuTang = null;
let lucNapBang = 0;
const idDaCapGanNhat = new Map(); // tránh trùng id giữa các lệnh chạy đồng thời trong cùng tiến trình
const hangDoiTheoBang = new Map();

async function layBangIdTuTang(queryGoc) {
  if (bangIdTuTang && Date.now() - lucNapBang < BANG_ID_TU_TANG_TTL) return bangIdTuTang;
  const [rows] = await queryGoc(
    `SELECT TABLE_NAME AS ten FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'id' AND EXTRA LIKE '%auto_increment%'`,
  );
  bangIdTuTang = new Set(rows.map((row) => String(row.ten).toLowerCase()));
  lucNapBang = Date.now();
  return bangIdTuTang;
}

// Chạy tuần tự theo từng bảng trong tiến trình này để hai lệnh không lấy cùng một MAX(id).
function chayTheoBang(bang, viec) {
  const truoc = hangDoiTheoBang.get(bang) || Promise.resolve();
  const sau = truoc.catch(() => {}).then(viec);
  hangDoiTheoBang.set(bang, sau.catch(() => {}));
  return sau;
}

// Tìm vị trí từ khóa ở cấp ngoài cùng (không nằm trong chuỗi / ngoặc).
function duyetSQL(sql, tuVitri, moiKyTu) {
  let doSau = 0;
  let trongChuoi = null;
  for (let i = tuVitri; i < sql.length; i += 1) {
    const ch = sql[i];
    if (trongChuoi) {
      if (ch === "\\") { i += 1; continue; }
      if (ch === trongChuoi) trongChuoi = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { trongChuoi = ch; continue; }
    if (moiKyTu(ch, i, doSau) === false) return;
    if (ch === "(") doSau += 1;
    else if (ch === ")") doSau -= 1;
  }
}

// Phân tích "INSERT [IGNORE] INTO bang (cot...) VALUES (...)[, (...)] | SELECT ..."
function phanTichInsert(sql) {
  const m = /^\s*INSERT\s+(?:IGNORE\s+)?INTO\s+`?(\w+)`?\s*\(([^()]*)\)\s*(VALUES|SELECT)\b/i.exec(sql);
  if (!m) return null;
  const cot = m[2].split(",").map((c) => c.replace(/`/g, "").trim().toLowerCase());
  if (cot.includes("id")) return null; // lệnh đã tự ghi id
  const viTriDanhSachCot = m.index + m[0].indexOf("(", m[0].indexOf(m[1]) + m[1].length);
  const viTriSauTuKhoa = m.index + m[0].length;
  const kieu = m[3].toUpperCase();
  let soDong = 1;
  const viTriChenGiaTri = [];
  if (kieu === "VALUES") {
    // Mỗi bộ giá trị "( ... )" ở cấp ngoài cùng là một dòng; dừng ở ON DUPLICATE KEY UPDATE.
    const conLai = sql.slice(viTriSauTuKhoa);
    const onDup = /\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i.exec(conLai);
    const ketThuc = onDup ? viTriSauTuKhoa + onDup.index : sql.length;
    duyetSQL(sql, viTriSauTuKhoa, (ch, i, doSau) => {
      if (i >= ketThuc) return false;
      if (ch === "(" && doSau === 0) viTriChenGiaTri.push(i + 1);
      return true;
    });
    soDong = viTriChenGiaTri.length;
    if (!soDong) return null;
  } else {
    viTriChenGiaTri.push(viTriSauTuKhoa);
  }
  return { bang: m[1].toLowerCase(), kieu, soDong, viTriDanhSachCot, viTriChenGiaTri };
}

function chenId(sql, thongTin, idDau) {
  // Chèn từ cuối lên đầu để các vị trí phía trước không bị lệch.
  let ketQua = sql;
  for (let k = thongTin.viTriChenGiaTri.length - 1; k >= 0; k -= 1) {
    const viTri = thongTin.viTriChenGiaTri[k];
    const chen = thongTin.kieu === "SELECT" ? ` ${idDau} AS id,` : `${idDau + k}, `;
    ketQua = ketQua.slice(0, viTri) + chen + ketQua.slice(viTri);
  }
  const viTriCot = thongTin.viTriDanhSachCot + 1;
  return ketQua.slice(0, viTriCot) + "id, " + ketQua.slice(viTriCot);
}

function laLoiTrungKhoaChinh(error) {
  return error && error.code === "ER_DUP_ENTRY" && /PRIMARY/i.test(String(error.message || ""));
}

// Bọc hàm query/execute để tự cấp id cho lệnh INSERT.
function bocHamTruyVan(hamGoc, queryGoc) {
  return async function(sqlHoacTuyChon, ...thamSo) {
    const sql = typeof sqlHoacTuyChon === "string" ? sqlHoacTuyChon : sqlHoacTuyChon?.sql;
    if (typeof sql !== "string" || !/^\s*INSERT\b/i.test(sql)) return hamGoc(sqlHoacTuyChon, ...thamSo);
    const thongTin = phanTichInsert(sql);
    if (!thongTin) return hamGoc(sqlHoacTuyChon, ...thamSo);
    const bang = await layBangIdTuTang(queryGoc).catch(() => null);
    if (!bang || !bang.has(thongTin.bang)) return hamGoc(sqlHoacTuyChon, ...thamSo);
    const coOnDuplicate = /\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i.test(sql);

    return chayTheoBang(thongTin.bang, async () => {
      for (let lanThu = 0; ; lanThu += 1) {
        const [rows] = await queryGoc(`SELECT COALESCE(MAX(id), 0) AS max_id FROM \`${thongTin.bang}\``);
        const idDau = Math.max(Number(rows[0]?.max_id) || 0, idDaCapGanNhat.get(thongTin.bang) || 0) + 1;
        const sqlMoi = chenId(sql, thongTin, idDau);
        const tuyChon = typeof sqlHoacTuyChon === "string" ? sqlMoi : { ...sqlHoacTuyChon, sql: sqlMoi };
        try {
          const ketQua = await hamGoc(tuyChon, ...thamSo);
          const header = Array.isArray(ketQua) ? ketQua[0] : null;
          // Có dòng mới được thêm (ON DUPLICATE mà chỉ cập nhật dòng cũ thì không dùng id vừa cấp).
          const daThemDong = header && typeof header === "object" && header.affectedRows > 0 &&
            !(coOnDuplicate && header.affectedRows !== thongTin.soDong);
          if (daThemDong) {
            const soDongThem = thongTin.kieu === "SELECT" ? header.affectedRows : thongTin.soDong;
            idDaCapGanNhat.set(thongTin.bang, idDau + soDongThem - 1);
            try { header.insertId = idDau; } catch { /* bỏ qua nếu không ghi được */ }
          }
          return ketQua;
        } catch (error) {
          // Hai máy chủ cùng lấy một id: thử lại với id kế tiếp.
          if (laLoiTrungKhoaChinh(error) && lanThu < 4) {
            idDaCapGanNhat.set(thongTin.bang, Math.max(idDaCapGanNhat.get(thongTin.bang) || 0, idDau));
            continue;
          }
          throw error;
        }
      }
    });
  };
}

function bocKetNoi(ketNoi) {
  if (!ketNoi || ketNoi.__daBocCapId) return ketNoi;
  const queryGoc = ketNoi.query.bind(ketNoi);
  const executeGoc = ketNoi.execute.bind(ketNoi);
  ketNoi.query = bocHamTruyVan(queryGoc, queryGoc);
  ketNoi.execute = bocHamTruyVan(executeGoc, queryGoc);
  ketNoi.__daBocCapId = true;
  return ketNoi;
}

const poolQueryGoc = db.query.bind(db);
const poolExecuteGoc = db.execute.bind(db);
const getConnectionGoc = db.getConnection.bind(db);
db.query = bocHamTruyVan(poolQueryGoc, poolQueryGoc);
db.execute = bocHamTruyVan(poolExecuteGoc, poolQueryGoc);
db.getConnection = async function(...args) {
  return bocKetNoi(await getConnectionGoc(...args));
};

module.exports = db;
module.exports.__capId = { phanTichInsert, chenId };
