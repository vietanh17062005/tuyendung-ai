const API = "/api";
const cheDoEmbed = new URLSearchParams(window.location.search).get("embed") === "1";
if (cheDoEmbed) document.body.classList.add("embed-mode");
// Trang Tổng quan nhúng trang này để mở popup CV / lịch phỏng vấn của một ứng viên ngay tại chỗ.
const cheDoPopupUngVien = cheDoEmbed && new URLSearchParams(window.location.search).get("popup") === "ung_vien";
if (cheDoPopupUngVien) document.body.classList.add("popup-ung-vien");

let danhSachDotTuyen = [];
let danhSachJD = [];
let danhSachGop = [];
let dangSua = null;
let dangXoa = null;
let dangXem = false;
let dotTuyenJDId = null;
let yTuongJD = "";
let cauHoiJD = [];
let trangHienTaiDot = 1;
const dotTuyenDaChon = new Set();
let dangXoaHangLoatDot = false;
const SO_DOT_MOI_TRANG = 10;

const $ = (id) => document.getElementById(id);

function xacNhanEmailCVTrung(message) {
  const modal = $("modalEmailCVTrung");
  const content = $("noiDungEmailCVTrung");
  const ok = $("btnXacNhanEmailCVTrung");
  if (!modal || !content || !ok) return Promise.resolve(window.confirm(`${message}\n\nNhấn OK để xác nhận và xóa CV trùng.`));
  content.textContent = `${message} Nhấn OK để xác nhận xóa CV trùng.`;
  modal.classList.add("hien");
  modal.setAttribute("aria-hidden", "false");
  return new Promise((resolve) => {
    const close = () => {
      modal.classList.remove("hien");
      modal.setAttribute("aria-hidden", "true");
      ok.removeEventListener("click", accept);
      resolve(true);
    };
    const accept = () => close();
    ok.addEventListener("click", accept, { once: true });
  });
}

function layToken() {
  return (
    localStorage.getItem("token") ||
    localStorage.getItem("accessToken") ||
    ""
  );
}

function layNguoiDung() {
  try {
    return JSON.parse(
      localStorage.getItem("nguoi_dung") ||
      localStorage.getItem("nguoiDung") ||
      localStorage.getItem("user") ||
      "null"
    );
  } catch {
    return null;
  }
}

function layVaiTro() {
  const user = layNguoiDung();

  return (
    user?.vai_tro ||
    user?.vaiTro ||
    user?.role ||
    user?.ten_vai_tro ||
    ""
  )
    .toString()
    .toLowerCase();
}

function coQuyenQuanLy() {
  return ["admin", "manager"].includes(layVaiTro());
}

function coQuyenTaoJD() {
  return ["admin", "manager", "hr"].includes(layVaiTro());
}

function taoHeaders() {
  const token = layToken();

  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function api(url, options = {}) {
  const controller = new AbortController();
  // Đọc dữ liệu (GET) chờ tối đa 20 giây; thao tác ghi có thể gọi AI hoặc gửi email nên chờ tới 150 giây.
  const phuongThuc = String(options.method || "GET").toUpperCase();
  const timeout = window.setTimeout(() => controller.abort(), options.timeout || (phuongThuc === "GET" ? 20000 : 150000));
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: options.signal || controller.signal,
      headers: {
        ...taoHeaders(),
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`Máy chủ phản hồi quá lâu khi tải ${url}. Kiểm tra kết nối cơ sở dữ liệu và log máy chủ.`);
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }

  let data = null;

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.error ||
      `Lỗi máy chủ (${response.status})`
    );
  }

  return data;
}

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function dinhDangNgay(value) {
  if (!value) return "-";

  const dateText = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    const [, year, month, day] = dateText.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

function dinhDangNgayInput(value) {
  if (!value) return "";

  return dinhDangNgay(value) === "-" ? "" : dinhDangNgay(value);
}

function ngaySangISO(value) {
  const text = String(value || "").trim();

  if (!text) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (!match) return "";

  const [, day, month, year] = match;

  return `${year}-${month}-${day}`;
}

function chonDiaDiem(select, value) {
  const diaDiem = String(value || "").trim();
  if (!diaDiem) {
    select.value = "";
    return;
  }

  const tenCu = diaDiem.split(/\s*[·,|]\s*/)[0].trim();
  const chuanHoa = (ten) => ten
    .toLocaleLowerCase("vi")
    .replace(/^(thành phố|tp\.?)\s*/i, "")
    .trim();
  const options = Array.from(select.options);
  const exact = options.find((option) => option.value === diaDiem)
    || options.find((option) => chuanHoa(option.value) === chuanHoa(tenCu));
  if (exact) {
    select.value = exact.value;
  } else {
    const option = document.createElement("option");
    option.value = diaDiem;
    option.textContent = diaDiem;
    select.appendChild(option);
    select.value = diaDiem;
  }
}

function hienThiTrangThai(value) {
  const map = {
    dang_tuyen: "Đang tuyển",
    tam_dung: "Đang tuyển",
    ket_thuc: "Đã đóng",
    da_dong: "Đã đóng",
    dong: "Đã đóng",
    closed: "Đã đóng",
  };

  return map[value] || value || "-";
}

function layClassTrangThai(value) {
  return String(value || "dang_tuyen")
    .trim()
    .replace(/\s+/g, "_");
}

function parseTieuChi(value) {
  if (!value) return [];

  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "object") {
    return Array.isArray(value.tieu_chi)
      ? value.tieu_chi
      : [];
  }

  try {
    const parsed = JSON.parse(value);

    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (Array.isArray(parsed?.tieu_chi)) {
      return parsed.tieu_chi;
    }

    return [];
  } catch {
    return [];
  }
}

async function taiDuLieu() {
  const tbody = $("danhSach");
  if (tbody) {
    tbody.innerHTML = '<tr class="dong-dang-tai"><td colspan="7"><span class="vong-tai-nho" aria-hidden="true"></span>Đang tải danh sách đợt tuyển dụng…</td></tr>';
    $("khongCoDuLieu").style.display = "none";
  }
  try {
    const [dotTuyenResponse, jdResponse] = await Promise.all([
      api(`${API}/dot-tuyen`),
      api(`${API}/jd`),
    ]);

    danhSachDotTuyen =
      dotTuyenResponse?.data ||
      dotTuyenResponse?.dot_tuyen ||
      dotTuyenResponse ||
      [];

    danhSachJD =
      jdResponse?.data ||
      jdResponse?.jd ||
      jdResponse ||
      [];

    if (!Array.isArray(danhSachDotTuyen)) {
      danhSachDotTuyen = [];
    }

    if (!Array.isArray(danhSachJD)) {
      danhSachJD = [];
    }

    const idsDotHienCo = new Set(danhSachDotTuyen.map((dot) => String(dot.id)));
    for (const id of dotTuyenDaChon) {
      if (!idsDotHienCo.has(String(id))) dotTuyenDaChon.delete(id);
    }

    danhSachGop = danhSachDotTuyen.map((dot) => {
      const jd = danhSachJD.find(
        (item) => Number(item.dot_tuyen_id) === Number(dot.id)
      );

      return {
        dot,
        jd: jd || null,
        jds: danhSachJD.filter(
          (item) => Number(item.dot_tuyen_id) === Number(dot.id)
        ),
      };
    });

    capNhatThongKeDotTuyen();
    capNhatThongBaoDotTuyen();
    hienThiDanhSach();
  } catch (error) {
    console.error(error);

    if (
      error.message.toLowerCase().includes("chưa đăng nhập")
    ) {
      alert("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.");
      window.phienDangNhap.veDangNhap();
      return;
    }

    $("danhSach").innerHTML = "";
    $("khongCoDuLieu").style.display = "block";
    $("khongCoDuLieu").textContent =
      error.message || "Không thể tải dữ liệu.";
  }
}

function capNhatThongKeDotTuyen() {
  const so = (value) => Number(value || 0).toLocaleString("vi-VN");
  const ketThuc = danhSachDotTuyen.filter((dot) => laDotDaDong(dot)).length;
  const dangTuyen = danhSachDotTuyen.length - ketThuc;
  $("demTatCa").textContent = so(danhSachDotTuyen.length);
  $("demDangTuyen").textContent = so(dangTuyen);
  $("demKetThuc").textContent = so(ketThuc);
}

function khoaDuLieuDotTuyen(loai) {
  const user = layNguoiDung();
  return `${loai}_${user?.id || user?.email || "tai-khoan"}`;
}

function layDanhSachThongBaoDot() {
  try {
    const value = JSON.parse(localStorage.getItem(khoaDuLieuDotTuyen("thong_bao_dot")) || "[]");
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.error("Không thể đọc thông báo đợt tuyển dụng:", error);
    return [];
  }
}

function capNhatThongBaoDotTuyen() {
  const khoaSnapshot = khoaDuLieuDotTuyen("snapshot_dot_tuyen");
  let snapshotCu = {};
  try {
    snapshotCu = JSON.parse(localStorage.getItem(khoaSnapshot) || "{}");
  } catch (error) {
    console.error("Không thể đọc trạng thái đợt tuyển dụng đã lưu:", error);
  }

  const snapshotMoi = {};
  const thongBaoMoi = [];
  danhSachDotTuyen.forEach((dot) => {
    const id = String(dot.id);
    const stamp = [
      dot.ngay_cap_nhat || dot.ngay_sua || dot.ngay_tao || "",
      dot.trang_thai || "",
      dot.ten_dot || dot.ten || "",
      dot.so_ung_vien || 0,
    ].join("|");
    snapshotMoi[id] = stamp;
    if (snapshotCu[id] === undefined) {
      if (Object.keys(snapshotCu).length) {
        thongBaoMoi.push({ id, noiDung: `Đợt tuyển dụng “${dot.ten_dot || dot.ten}” vừa được tạo`, thoiGian: dot.ngay_tao });
      }
    } else if (snapshotCu[id] !== stamp) {
      thongBaoMoi.push({ id, noiDung: `Đợt tuyển dụng “${dot.ten_dot || dot.ten}” vừa được cập nhật`, thoiGian: dot.ngay_cap_nhat || dot.ngay_sua });
    }
  });

  try {
    localStorage.setItem(khoaSnapshot, JSON.stringify(snapshotMoi));
    if (thongBaoMoi.length) {
      localStorage.setItem(
        khoaDuLieuDotTuyen("thong_bao_dot"),
        JSON.stringify([...thongBaoMoi, ...layDanhSachThongBaoDot()].slice(0, 30)),
      );
    }
  } catch (error) {
    console.error("Không thể lưu thông báo đợt tuyển dụng:", error);
  }
  hienThiThongBaoDot();
}

// Thông báo đợt tuyển dụng hiển thị ở chuông của phần đầu trang dùng chung (/shared/chung.js).
function hienThiThongBaoDot() {
  window.headerChung?.capNhatThongBao();
}

function layNgayHienTaiVietNam() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function ngayKetThucDaQua(dot) {
  const raw = dot?.ngay_ket_thuc;
  if (!raw) return false;
  const dateOnly = String(raw).slice(0, 10);
  return dateOnly < layNgayHienTaiVietNam();
}

function laDotDaDong(dot) {
  // Đã chủ động kết thúc (nút trạng thái) thì là đã đóng, kể cả khi ngày kết thúc chưa tới.
  if (["ket_thuc", "da_dong", "dong", "closed"].includes(String(dot?.trang_thai || "").toLowerCase())) return true;
  // Ngày kết thúc vẫn còn hiệu lực trong toàn bộ ngày đó.
  return dot?.ngay_ket_thuc ? ngayKetThucDaQua(dot) : false;
}

function hienThiDanhSach() {
  const tuKhoa = $("oTimKiem").value.trim().toLowerCase();
  const trangThai = $("locTrangThai").value;

  const danhSachLoc = danhSachGop.filter((item) => {
    const dot = item.dot;
    const jd = item.jd;

    const text = [
      dot?.ten_dot,
      dot?.ten,
      dot?.mo_ta,
      jd?.tieu_de,
      jd?.mo_ta,
    ]
      .join(" ")
      .toLowerCase();

    const dungTuKhoa = !tuKhoa || text.includes(tuKhoa);
    const dungTrangThai =
      !trangThai ||
      (trangThai === "ket_thuc" ? laDotDaDong(dot) : trangThai === "dang_tuyen" ? !laDotDaDong(dot) : true);

    return dungTuKhoa && dungTrangThai;
  });
  // Đợt còn mở xếp trên, đợt đã kết thúc xếp dưới; trong mỗi nhóm ngày bắt đầu mới hơn lên trước.
  danhSachLoc.sort((a, b) => {
    const dongA = laDotDaDong(a.dot) ? 1 : 0;
    const dongB = laDotDaDong(b.dot) ? 1 : 0;
    if (dongA !== dongB) return dongA - dongB;
    const ngayA = new Date(String(a.dot?.ngay_bat_dau || "").slice(0, 10)).getTime() || 0;
    const ngayB = new Date(String(b.dot?.ngay_bat_dau || "").slice(0, 10)).getTime() || 0;
    return ngayB - ngayA || Number(b.dot?.id || 0) - Number(a.dot?.id || 0);
  });

  const tbody = $("danhSach");
  tbody.innerHTML = "";
  const soTrang = Math.max(1, Math.ceil(danhSachLoc.length / SO_DOT_MOI_TRANG));
  trangHienTaiDot = Math.min(trangHienTaiDot, soTrang);
  const batDau = (trangHienTaiDot - 1) * SO_DOT_MOI_TRANG;
  const danhSachTrang = danhSachLoc.slice(batDau, batDau + SO_DOT_MOI_TRANG);
  $("tongSo").textContent = `${danhSachLoc.length.toLocaleString("vi-VN")} đợt tuyển dụng`;
  capNhatPhanTrangDot(danhSachLoc.length, soTrang, batDau);

  if (!danhSachLoc.length) {
    $("khongCoDuLieu").style.display = "block";
    capNhatNutXoaDotDaChon();
    return;
  }

  $("khongCoDuLieu").style.display = "none";

  danhSachTrang.forEach((item, index) => {
    const dot = item.dot;

    const tenDot =
      dot?.ten_dot ||
      dot?.ten ||
      "-";

    const trangThai = laDotDaDong(dot) ? "ket_thuc" : "dang_tuyen";
    const soUngVien = Number(dot?.so_ung_vien) || 0;
    const ungVienHopTieuChi = Number(dot?.so_ung_vien_hop_tieu_chi) || 0;

    const row = document.createElement("tr");
    row.dataset.dotId = String(dot.id);
    row.classList.add("dot-tuyen-row-clickable");
    if (dotTuyenDaChon.has(String(dot.id))) row.classList.add("dot-tuyen-row-selected");

    row.innerHTML = `
      <td class="cot-chon-dot"><input type="checkbox" class="tick-chon-dot" data-action="chon-dot" data-id="${escapeHTML(dot.id)}" aria-label="Chọn đợt tuyển dụng ${escapeHTML(tenDot)}" ${dotTuyenDaChon.has(String(dot.id)) ? "checked" : ""}></td>
      <td class="cot-stt">${batDau + index + 1}</td>
      <td>
        <div class="chien-dich-ten">
          <span class="chien-dich-thong-tin">
            <strong class="ten-dot"><button type="button" class="ten-dot-link" data-action="xem" data-id="${dot.id}" title="${escapeHTML(tenDot)}">${escapeHTML(tenDot)}</button></strong>
          </span>
        </div>
      </td>

      <td><span class="so-ung-vien-dot"><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg> ${escapeHTML(soUngVien.toLocaleString("vi-VN"))}</span></td>
      <td><span class="so-hop-tieu-chi">${escapeHTML(ungVienHopTieuChi.toLocaleString("vi-VN"))}</span></td>

      <td>
        <span class="badge ${layClassTrangThai(trangThai)}">
          ${escapeHTML(hienThiTrangThai(trangThai))}
        </span>
      </td>

      <td><span class="thoi-gian-dot">${escapeHTML(`${dinhDangNgay(dot?.ngay_bat_dau)} - ${dinhDangNgay(dot?.ngay_ket_thuc)}`)}</span></td>

    `;

    // Gắn sự kiện trực tiếp để tên đợt luôn mở được form chi tiết,
    // không phụ thuộc vào sự kiện click ủy quyền ở tbody.
    const titleButton = row.querySelector('.ten-dot-link');
    if (titleButton) {
      titleButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        // Dùng đúng bản ghi đã được render cho hàng này, tránh lỗi tìm kiếm ID
        // khi API trả ID khác kiểu dữ liệu hoặc dữ liệu vừa được cập nhật.
        try {
          moFormXem(item);
        } catch (error) {
          console.error('Không mở được thông tin đợt tuyển dụng:', dot?.id, error);
          alert('Không mở được thông tin đợt tuyển dụng này. Vui lòng tải lại trang; nếu vẫn lỗi, mở F12 > Console để xem chi tiết.');
        }
      });
    }
    row.addEventListener('click', (event) => {
      // Bấm vào phần viền/nền của ô checkbox cũng chỉ chọn hàng, không mở chi tiết JD.
      const checkboxCell = event.target.closest('td.cot-chon-dot');
      if (checkboxCell) {
        const checkbox = checkboxCell.querySelector('.tick-chon-dot');
        if (checkbox && event.target !== checkbox) {
          checkbox.checked = !checkbox.checked;
          checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
      if (event.target.closest('button, a, input, select, textarea')) return;
      try {
        moFormXem(item);
      } catch (error) {
        console.error('Không mở được thông tin đợt tuyển dụng:', dot?.id, error);
        alert('Không mở được thông tin đợt tuyển dụng này. Vui lòng tải lại trang; nếu vẫn lỗi, mở F12 > Console để xem chi tiết.');
      }
    });
    tbody.appendChild(row);
  });
  capNhatNutXoaDotDaChon();
}

function capNhatNutXoaDotDaChon() {
  const deleteButton = $("btnXoaDotDaChon");
  if (!deleteButton) return;
  const count = dotTuyenDaChon.size;
  // Giữ nguyên thanh tìm kiếm; chỉ bật nút xóa khi đã chọn ít nhất một đợt.
  deleteButton.hidden = !coQuyenQuanLy();
  // Khi chưa chọn, vẫn cho bấm để hiện hướng dẫn thay vì khóa nút.
  deleteButton.disabled = dangXoaHangLoatDot;
  deleteButton.innerHTML = dangXoaHangLoatDot
    ? '<span class="vong-tai-nho" aria-hidden="true"></span><span>Đang xóa...</span>'
    : "Xóa đợt tuyển dụng";
  deleteButton.setAttribute("aria-label", dangXoaHangLoatDot ? "Đang xóa đợt tuyển dụng" : "Xóa đợt tuyển dụng");
}

// Biểu tượng + màu của popup xóa nhiều đợt theo từng trạng thái (cùng kiểu hộp thoại chung).
const BIEU_TUONG_XAC_NHAN = {
  "xoa": '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  "canh-bao": '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  "thanh-cong": '<path d="M20 6 9 17l-5-5"/>',
  "thong-tin": '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
};

function datKieuXoaNhieuDot(loai) {
  const icon = $("bieuTuongXoaNhieuDot");
  const hop = icon.closest(".xac-nhan-box");
  hop.classList.remove("la-xoa", "la-canh-bao", "la-thanh-cong", "la-thong-tin");
  hop.classList.add(`la-${loai}`);
  icon.classList.toggle("dang-quay", loai === "thong-tin");
  icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BIEU_TUONG_XAC_NHAN[loai]}</svg>`;
}

function moModalXoaNhieuDot() {
  if (dangXoaHangLoatDot || !coQuyenQuanLy()) return;
  const modal = $("modalXoaNhieuDot");
  if (dotTuyenDaChon.size === 0) {
    $("nhanXoaNhieuDot").textContent = "CHƯA CHỌN ĐỢT TUYỂN DỤNG";
    $("tieuDeXoaNhieuDot").textContent = "Vui lòng chọn đợt tuyển dụng để xóa";
    $("noiDungXoaNhieuDot").textContent = "";
    datKieuXoaNhieuDot("canh-bao");
    $("hanhDongXoaNhieuDot").innerHTML = '<button type="button" class="btn-luu" id="btnDongKetQuaXoaNhieuDot">Đã hiểu</button>';
    $("btnDongKetQuaXoaNhieuDot").addEventListener("click", () => {
      modal.classList.remove("hien");
      modal.setAttribute("aria-hidden", "true");
    }, { once: true });
    modal.classList.add("hien");
    modal.setAttribute("aria-hidden", "false");
    return;
  }
  $("nhanXoaNhieuDot").textContent = "XÁC NHẬN XÓA";
  $("tieuDeXoaNhieuDot").textContent = `Xóa ${dotTuyenDaChon.size} đợt tuyển dụng đã chọn?`;
  $("noiDungXoaNhieuDot").textContent = "Các đợt tuyển dụng đã chọn cùng những JD liên quan sẽ bị xóa. Hành động này không thể hoàn tác.";
  datKieuXoaNhieuDot("xoa");
  $("hanhDongXoaNhieuDot").innerHTML = '<button type="button" class="btn-huy" id="btnHuyXoaNhieuDot">Hủy</button><button type="button" class="btn-xoa-confirm" id="btnXacNhanXoaNhieuDot">Xóa đợt tuyển dụng</button>';
  $("btnHuyXoaNhieuDot").addEventListener("click", dongModalXoaNhieuDot, { once: true });
  $("btnXacNhanXoaNhieuDot").addEventListener("click", xoaDotTuyenDaChon, { once: true });
  modal.classList.add("hien");
  modal.setAttribute("aria-hidden", "false");
}

function dongModalXoaNhieuDot() {
  if (dangXoaHangLoatDot) return;
  const modal = $("modalXoaNhieuDot");
  modal.classList.remove("hien");
  modal.setAttribute("aria-hidden", "true");
}

async function xoaDotTuyenDaChon() {
  if (dangXoaHangLoatDot || dotTuyenDaChon.size === 0 || !coQuyenQuanLy()) return;
  const ids = [...dotTuyenDaChon];
  dangXoaHangLoatDot = true;
  capNhatNutXoaDotDaChon();

  // Giữ form ở phía trước màn hình trong suốt quá trình xóa để chặn thao tác khác.
  $("nhanXoaNhieuDot").textContent = "ĐANG XỬ LÝ";
  $("tieuDeXoaNhieuDot").innerHTML = '<span class="vong-tai-nho" aria-hidden="true"></span> Đang xóa đợt tuyển dụng...';
  $("noiDungXoaNhieuDot").textContent = `Đang xóa ${ids.length} đợt tuyển dụng cùng các JD liên quan. Vui lòng không đóng biểu mẫu hoặc thao tác trên trang.`;
  datKieuXoaNhieuDot("thong-tin");
  $("hanhDongXoaNhieuDot").innerHTML = '<button type="button" class="btn-xoa-confirm" disabled>Đang xóa...</button>';

  let daXoa = 0;
  const loi = [];
  try {
    // Cho người dùng nhìn thấy trạng thái loading trước khi bắt đầu gọi API.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    for (const id of ids) {
      try {
        await api(`${API}/dot-tuyen/${encodeURIComponent(id)}`, { method: "DELETE" });
        dotTuyenDaChon.delete(String(id));
        daXoa += 1;
      } catch (error) {
        loi.push(`ID ${id}: ${error.message || "Không xóa được"}`);
      }
    }
    await taiDuLieu();
    $("nhanXoaNhieuDot").textContent = loi.length ? "XÓA CHƯA HOÀN TẤT" : "HOÀN TẤT";
    $("tieuDeXoaNhieuDot").textContent = loi.length ? "Đã xử lý một phần" : "Xóa đợt tuyển dụng thành công";
    $("noiDungXoaNhieuDot").textContent = loi.length
      ? `Đã xóa ${daXoa}/${ids.length} đợt tuyển dụng. Các mục chưa xóa được: ${loi.join("; ")}`
      : `Đã xóa ${daXoa} đợt tuyển dụng cùng các JD liên quan.`;
    datKieuXoaNhieuDot(loi.length ? "canh-bao" : "thanh-cong");
    $("hanhDongXoaNhieuDot").innerHTML = '<button type="button" class="btn-luu" id="btnDongKetQuaXoaNhieuDot">Đóng</button>';
    $("btnDongKetQuaXoaNhieuDot").addEventListener("click", () => {
      $("modalXoaNhieuDot").classList.remove("hien");
      $("modalXoaNhieuDot").setAttribute("aria-hidden", "true");
    }, { once: true });
  } catch (error) {
    console.error("Lỗi khi xóa nhiều đợt tuyển dụng:", error);
    $("nhanXoaNhieuDot").textContent = "KHÔNG THỂ HOÀN TẤT";
    $("tieuDeXoaNhieuDot").textContent = "Không thể tải lại danh sách";
    $("noiDungXoaNhieuDot").textContent = error.message || "Đã xảy ra lỗi khi cập nhật danh sách sau khi xóa.";
    datKieuXoaNhieuDot("canh-bao");
    $("hanhDongXoaNhieuDot").innerHTML = '<button type="button" class="btn-luu" id="btnDongKetQuaXoaNhieuDot">Đóng</button>';
    $("btnDongKetQuaXoaNhieuDot").addEventListener("click", () => {
      $("modalXoaNhieuDot").classList.remove("hien");
      $("modalXoaNhieuDot").setAttribute("aria-hidden", "true");
    }, { once: true });
  } finally {
    dangXoaHangLoatDot = false;
    capNhatNutXoaDotDaChon();
  }
}

function capNhatPhanTrangDot(tongSo, soTrang, batDau) {
  const container = $("cacTrangDot");
  container.replaceChildren();
  $("phanTrangDot").hidden = tongSo === 0;
  $("thongTinPhanTrangDot").textContent = tongSo
    ? `Hiển thị ${batDau + 1}–${Math.min(batDau + SO_DOT_MOI_TRANG, tongSo)} trong ${tongSo}`
    : "Không có đợt tuyển dụng";
  $("btnTrangTruocDot").disabled = trangHienTaiDot <= 1;
  $("btnTrangSauDot").disabled = trangHienTaiDot >= soTrang;

  const dauTrang = Math.max(1, Math.min(trangHienTaiDot - 2, soTrang - 4));
  const cuoiTrang = Math.min(soTrang, dauTrang + 4);
  for (let page = dauTrang; page <= cuoiTrang; page += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String(page);
    button.className = page === trangHienTaiDot ? "active" : "";
    button.setAttribute("aria-label", `Trang ${page}`);
    button.setAttribute("aria-current", page === trangHienTaiDot ? "page" : "false");
    button.addEventListener("click", () => {
      trangHienTaiDot = page;
      hienThiDanhSach();
    });
    container.appendChild(button);
  }
}

function moModal() {
  $("modal").classList.add("hien");
}

function dongModal() {
  $("modal").classList.remove("hien");
  if ($("hanhDongChiTiet")) $("hanhDongChiTiet").hidden = true;
  dangSua = null;
  dangXem = false;

  $("form").reset();
  $("id").value = "";

  $("danhSachTieuChi").innerHTML = "";
  $("tongTrongSo").textContent = "Tổng: 0%";
  $("tongTrongSo").classList.remove("lech");

  $("thongBao").className = "thong-bao";
  $("thongBao").textContent = "";
  $("jdThongTin").hidden = true;
  $("jdThongTinNoiDung").replaceChildren();
  $("jdChinhSua").hidden = true;
  $("danhSachTieuChiSua").replaceChildren();
  $("tongTrongSoSua").textContent = "Tổng: 0%";

  moKhoaForm();
}

function moFormMoi() {
  dangSua = null;
  dangXem = false;
  $("hanhDongChiTiet").hidden = true;
  dongModal();

  $("tieuDeModal").textContent = "Thêm đợt tuyển dụng";
  $("tieuDeModal").nextElementSibling.textContent =
    "Nhập thông tin và thời gian tuyển dụng. AI sẽ hỗ trợ đề xuất tên phù hợp.";
  $("form").querySelector('[type="submit"]').textContent = "Lưu đợt tuyển dụng";
  $("trangThai").value = "dang_tuyen";
  $("id").value = "";
  $("ten").value = "";
  delete $("ten").dataset.generated;
  $("nhomTenDot").hidden = true;
  $("nhomMoTaDot").hidden = false;
  $("moTa").required = true;
  $("moTa").value = "";
  $("jdChinhSua").hidden = true;
  $("jdThongTin").hidden = true;
  moModal();
}

function moFormSua(item) {
  $("hanhDongChiTiet").hidden = true;
  dongModal();

  dangSua = item;

  $("tieuDeModal").textContent = "Chỉnh sửa đợt tuyển dụng";
  $("tieuDeModal").nextElementSibling.textContent =
    "Cập nhật thông tin chiến dịch và bản mô tả công việc.";
  $("form").querySelector('[type="submit"]').textContent = "Lưu đợt tuyển dụng";
  $("nhomTenDot").hidden = false;
  $("nhomMoTaDot").hidden = true;
  $("moTa").required = false;

  const dot = item.dot;
  $("id").value = dot.id || "";
  $("ten").value = dot.ten_dot || dot.ten || "";
  $("ten").dataset.edited = "true";
  $("moTa").value = dot.mo_ta || "";
  $("ngayBatDau").value = dinhDangNgayInput(dot.ngay_bat_dau);
  $("ngayKetThuc").value = dinhDangNgayInput(dot.ngay_ket_thuc);
  $("trangThai").value = laDotDaDong(dot) ? "ket_thuc" : "dang_tuyen";

  $("yeuCauSuaJD").value = "";
  $("thongBaoSuaJD").className = "thong-bao";
  $("thongBaoSuaJD").textContent = "";
  $("jdChinhSua").hidden = false;
  const jd = item.jd || {};
  $("jdSuaBoPhan").value = jd.bo_phan || "";
  chonDiaDiem($("jdSuaDiaDiem"), jd.dia_diem || "");
  $("jdSuaLoaiHinh").value = jd.loai_hinh || "";
  $("jdSuaMucLuong").value = jd.muc_luong || "";
  $("jdSuaKyNang").value = jd.ky_nang || "";
  $("jdSuaMoTa").value = jd.mo_ta || "";
  $("jdSuaYeuCau").value = jd.yeu_cau || "";
  $("jdSuaQuyenLoi").value = jd.quyen_loi || "";
  $("danhSachTieuChiSua").replaceChildren();
  parseTieuChi(jd.tieu_chi).forEach((criterion) => {
    themTieuChiSua(criterion.ten || "", criterion.trong_so ?? 0);
  });
  if (!parseTieuChi(jd.tieu_chi).length) themTieuChiSua();
  capNhatTongTrongSoSua();

  moModal();
}

function moFormXem(item) {
  dongModal();

  dangXem = true;
  window.dotTuyenDangXem = item;
  $("hanhDongChiTiet").hidden = false;
  $("btnSuaTrongXem").hidden = !coQuyenQuanLy();
  $("btnXoaTrongXem").hidden = !coQuyenQuanLy();
  const statusButton = $("btnDoiTrangThaiDot");
  if (statusButton) {
    statusButton.hidden = !coQuyenQuanLy();
    statusButton.textContent = laDotDaDong(item.dot) ? "Đã kết thúc" : "Đang tuyển";
    statusButton.classList.toggle("da-dong", laDotDaDong(item.dot));
  }

  // Đầu popup giống popup JD ở trang chủ: ô chữ viết tắt + tên đợt (+ "Vị trí: ..." nếu khác tên đợt).
  $("tieuDeModal").textContent = item.dot.ten_dot || item.dot.ten || "Đợt tuyển dụng";
  $("tieuDeModal").nextElementSibling.textContent = "";
  const dauModal = $("modal").querySelector(".modal-header");
  dauModal.dataset.chu = JDXem.chuVietTat(item.dot.ten_dot || item.dot.ten);
  dauModal.dataset.mau = String(Number(item.dot.id) % 5 || 0);
  $("modal").classList.add("xem-jd");
  $("nhomTenDot").hidden = false;
  $("nhomMoTaDot").hidden = true;
  $("moTa").required = false;

  const dot = item.dot;
  $("id").value = dot.id || "";
  $("ten").value = dot.ten_dot || dot.ten || "";
  $("moTa").value = dot.mo_ta || "";
  $("ngayBatDau").value = dinhDangNgayInput(dot.ngay_bat_dau);
  $("ngayKetThuc").value = dinhDangNgayInput(dot.ngay_ket_thuc);
  $("trangThai").value = laDotDaDong(dot) ? "ket_thuc" : "dang_tuyen";

  hienThiThongTinJD(item);
  khoaFormXem();
  moModal();
  taiCVTheoDot(item.dot).catch(error => {
    console.error("Không tải được CV của đợt tuyển dụng:", error);
    if (dangXem && window.dotTuyenDangXem === item) {
      $("tieuDeModal").nextElementSibling.textContent = "Không thể tải đầy đủ thông tin. Vui lòng thử lại.";
    }
  });
}

// JD chính của đợt: bỏ JD bị từ chối/hủy, ưu tiên JD có nội dung, đã duyệt, mới nhất (giống trang chủ).
function chonJDChinh(item) {
  const jds = (Array.isArray(item.jds) ? item.jds : (item.jd ? [item.jd] : []))
    .filter((jd) => jd && !["tu_choi", "huy"].includes(jd.trang_thai));
  const coNoiDung = (jd) => Boolean(jd.mo_ta || jd.yeu_cau || jd.quyen_loi);
  return jds.sort((a, b) =>
    coNoiDung(b) - coNoiDung(a) ||
    (b.trang_thai === "da_duyet") - (a.trang_thai === "da_duyet") ||
    Number(b.id) - Number(a.id)
  )[0] || null;
}

// Nội dung xem: ô tóm tắt + các mục JD, dùng chung giao diện với popup JD ở trang chủ (JDXem trong /shared/chung.js).
function hienThiThongTinJD(item) {
  const container = $("jdThongTinNoiDung");
  const jd = chonJDChinh(item);
  const dot = item.dot;
  $("jdThongTin").hidden = false;

  const tieuDeJD = String(jd?.tieu_de || "").trim();
  const tenDot = String(dot.ten_dot || dot.ten || "").trim();
  $("tieuDeModal").nextElementSibling.textContent =
    tieuDeJD && tieuDeJD.toLowerCase() !== tenDot.toLowerCase() ? `Vị trí: ${tieuDeJD}` : "";

  const tomTat = document.createElement("div");
  tomTat.className = "tc-jd-tom-tat";
  tomTat.append(...JDXem.taoTomTat(dot, jd, laDotDaDong(dot)));
  container.replaceChildren(tomTat, ...JDXem.taoNoiDung(jd, {
    moTaDot: dot.mo_ta,
    chuTrong: "Đợt tuyển dụng này chưa có bản mô tả công việc. Dùng nút “Tạo bản mô tả” trong danh sách để bắt đầu.",
  }));
}

function khoaFormXem() {
  $("form").classList.add("che-do-xem");
  const fields = document.querySelectorAll(
    "#form input, #form textarea, #form select"
  );

  fields.forEach((field) => {
    field.disabled = true;
  });

  $("form").querySelector('[type="submit"]').style.display = "none";
  $("btnHuy").textContent = "Đóng";
}

function moKhoaForm() {
  $("form").classList.remove("che-do-xem");
  $("modal").classList.remove("xem-jd");
  const fields = document.querySelectorAll(
    "#form input, #form textarea, #form select"
  );

  fields.forEach((field) => {
    field.disabled = false;
  });

  $("form").querySelector('[type="submit"]').style.display = "";
  $("btnHuy").textContent = "Hủy";
}

function themTieuChi(ten = "", trongSo = "") {
  const row = document.createElement("div");

  row.className = "tieu-chi-hang";

  row.innerHTML = `
    <input
      type="text"
      class="o-ten-tieu-chi"
      placeholder="Ví dụ: Kỹ năng Java"
      value="${escapeHTML(ten)}"
    />

    <input
      type="number"
      class="o-trong-so"
      min="0"
      max="100"
      step="1"
      placeholder="%"
      value="${trongSo}"
    />

    <button
      type="button"
      class="btn-xoa-tieu-chi"
      title="Xóa tiêu chí"
    >
      ×
    </button>
  `;

  $("danhSachTieuChi").appendChild(row);

  const inputTrongSo = row.querySelector(".o-trong-so");

  inputTrongSo.addEventListener("input", capNhatTongTrongSo);

  row
    .querySelector(".btn-xoa-tieu-chi")
    .addEventListener("click", () => {
      row.remove();
      capNhatTongTrongSo();
    });

  capNhatTongTrongSo();
}

function themTieuChiSua(ten = "", trongSo = "") {
  const row = document.createElement("div");
  row.className = "tieu-chi-hang tieu-chi-sua";
  row.innerHTML = `
    <input type="text" class="o-ten-tieu-chi" placeholder="Tên tiêu chí" value="${escapeHTML(ten)}" />
    <label class="trong-so-control">
      <input type="number" class="o-trong-so" min="0" max="100" step="1" placeholder="0" value="${escapeHTML(trongSo)}" />
      <span>%</span>
    </label>
    <button type="button" class="btn-xoa-tieu-chi" title="Xóa tiêu chí" aria-label="Xóa tiêu chí">×</button>
  `;

  $("danhSachTieuChiSua").appendChild(row);
  row.querySelector(".o-trong-so").addEventListener("input", capNhatTongTrongSoSua);
  row.querySelector(".btn-xoa-tieu-chi").addEventListener("click", () => {
    row.remove();
    capNhatTongTrongSoSua();
  });
  capNhatTongTrongSoSua();
}

function layDanhSachTieuChiSua() {
  return Array.from($("danhSachTieuChiSua").querySelectorAll(".tieu-chi-hang"))
    .map((row) => ({
      ten: row.querySelector(".o-ten-tieu-chi").value.trim(),
      trong_so: Number(row.querySelector(".o-trong-so").value || 0),
    }))
    .filter((item) => item.ten);
}

function capNhatTongTrongSoSua() {
  const total = layDanhSachTieuChiSua().reduce(
    (sum, item) => sum + item.trong_so,
    0
  );
  const label = $("tongTrongSoSua");
  label.textContent = `Tổng trọng số: ${total}%`;
  label.classList.toggle("lech", total !== 100);
  return total;
}

function capNhatTongTrongSo() {
  const rows = document.querySelectorAll(".tieu-chi-hang");

  let tong = 0;

  rows.forEach((row) => {
    const value = Number(
      row.querySelector(".o-trong-so")?.value || 0
    );

    if (Number.isFinite(value) && value > 0) {
      tong += value;
    }
  });

  $("tongTrongSo").textContent = `Tổng: ${tong}%`;

  if (tong > 100) {
    $("tongTrongSo").classList.add("lech");
  } else {
    $("tongTrongSo").classList.remove("lech");
  }

  return tong;
}

function layDanhSachTieuChi() {
  const rows = document.querySelectorAll(".tieu-chi-hang");

  return Array.from(rows)
    .map((row) => ({
      ten: row.querySelector(".o-ten-tieu-chi")?.value.trim() || "",
      trong_so: Number(
        row.querySelector(".o-trong-so")?.value || 0
      ),
    }))
    .filter((item) => item.ten);
}

function kiemTraForm() {
  if (!dangSua?.dot?.id && !$("moTa").value.trim()) {
    alert("Vui lòng nhập mô tả đợt tuyển dụng.");
    $("moTa").focus();
    return false;
  }

  if (!$("ngayBatDau").value.trim()) {
    alert("Vui lòng nhập ngày bắt đầu.");
    $("ngayBatDau").focus();
    return false;
  }

  if (!$("ngayKetThuc").value.trim()) {
    alert("Vui lòng nhập ngày kết thúc.");
    $("ngayKetThuc").focus();
    return false;
  }

  const ngayBatDau = ngaySangISO(
    $("ngayBatDau").value
  );

  const ngayKetThuc = ngaySangISO(
    $("ngayKetThuc").value
  );

  if (!ngayBatDau) {
    alert(
      "Ngày bắt đầu không đúng định dạng. Vui lòng nhập dd/mm/yyyy."
    );

    $("ngayBatDau").focus();

    return false;
  }

  if (!ngayKetThuc) {
    alert(
      "Ngày kết thúc không đúng định dạng. Vui lòng nhập dd/mm/yyyy."
    );

    $("ngayKetThuc").focus();

    return false;
  }

  if (ngayKetThuc < ngayBatDau) {
    alert(
      "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu."
    );

    $("ngayKetThuc").focus();

    return false;
  }

  return true;
}

function taoTenDotTuMoTa(moTa) {
  let text = String(moTa || "").trim().replace(/\s+/g, " ");
  if (!text) return "";
  text = text.replace(/^(?:tôi\s+muốn\s+)?(?:tuyển\s+dụng|tuyển|cần\s+tuyển|tìm\s+kiếm|đang\s+tìm)\s+/i, "");
  text = text.replace(/^(?:vị trí|nhân sự cho vị trí)\s+/i, "");
  text = text.replace(/^(?:vị trí\s+)?/i, "");
  const first = text.split(/[.!?\n;]/)[0].trim();
  const normalized = first.replace(/^(?:là|một)\s+/i, "").replace(/[,.]+$/, "");
  const short = normalized.length > 65 ? normalized.slice(0, 62).trimEnd() + "…" : normalized;
  // Tên đợt dạng "Tuyển nhân viên …" (không dùng "Tuyển dụng …"): viết thường chữ đầu của vị trí,
  // trừ từ viết tắt / tên riêng có chữ hoa bên trong như IT, QA, iOS, ReactJS.
  if (!short) return "Tuyển vị trí mới";
  const tuDau = short.split(/\s+/)[0];
  const giuChuHoa = /\p{Lu}/u.test(tuDau.slice(1));
  const viTri = giuChuHoa ? short : short.charAt(0).toLocaleLowerCase("vi-VN") + short.slice(1);
  return `Tuyển ${viTri}`;
}

async function luuDotTuyen() {
  if (!kiemTraForm()) {
    return false;
  }

  const tenTuMoTa = dangSua?.dot?.id ? ($("ten").value.trim() || dangSua.dot.ten_dot || dangSua.dot.ten || "") : taoTenDotTuMoTa($("moTa").value);
  $("ten").value = tenTuMoTa;
  const dotPayload = {
    ten_dot: tenTuMoTa,
    ten: tenTuMoTa,
    mo_ta: $("moTa").value.trim(),
    trang_thai: dangSua?.dot?.id ? $("trangThai").value : "dang_tuyen",
    ngay_bat_dau: ngaySangISO(
      $("ngayBatDau").value
    ),
    ngay_ket_thuc: ngaySangISO(
      $("ngayKetThuc").value
    ),
  };

  if (dangSua?.dot?.id) {
    await api(`${API}/dot-tuyen/${dangSua.dot.id}`, {
      method: "PUT",
      body: JSON.stringify(dotPayload),
    });
    return dangSua.dot.id;
  }

  const result = await api(`${API}/dot-tuyen`, {
    method: "POST",
    body: JSON.stringify(dotPayload),
  });
  const dotId = result?.data?.id || result?.id || result?.insertId;

  if (!dotId) {
    throw new Error("Không lấy được ID đợt tuyển dụng sau khi lưu.");
  }

  return dotId;
}

async function suaJDVoiAI() {
  const request = $("yeuCauSuaJD").value.trim();
  if (!request) {
    $("thongBaoSuaJD").className = "thong-bao hien";
    $("thongBaoSuaJD").textContent = "Hãy nhập nội dung bạn muốn AI chỉnh sửa.";
    $("yeuCauSuaJD").focus();
    return;
  }
  const button = $("btnSuaJDVoiAI");
  button.disabled = true;
  button.textContent = "AI đang chỉnh sửa...";
  $("thongBaoSuaJD").className = "thong-bao hien dang-xu-ly";
  $("thongBaoSuaJD").textContent = "AI đang chỉnh phần được yêu cầu và giữ nguyên các phần còn lại...";
  try {
    const current = {
      tieu_de: dangSua?.jd?.tieu_de || "",
      bo_phan: $("jdSuaBoPhan").value.trim(),
      dia_diem: $("jdSuaDiaDiem").value,
      loai_hinh: $("jdSuaLoaiHinh").value,
      muc_luong: $("jdSuaMucLuong").value.trim(),
      ky_nang: $("jdSuaKyNang").value.trim(),
      mo_ta: $("jdSuaMoTa").value.trim(),
      yeu_cau: $("jdSuaYeuCau").value.trim(),
      quyen_loi: $("jdSuaQuyenLoi").value.trim(),
      tieu_chi: layDanhSachTieuChiSua(),
    };
    const prompt = `YÊU CẦU CHỈNH SỬA CỦA NGƯỜI DÙNG:\n${request}\n\nJD HIỆN TẠI (dùng làm bản gốc):\n${JSON.stringify(current, null, 2)}\n\nChỉ thay đổi nội dung liên quan trực tiếp đến yêu cầu. Giữ nguyên những phần không được nhắc tới, đặc biệt địa điểm, hình thức làm việc, lương, kỹ năng và các tiêu chí không liên quan.`;
    const result = await api(`${API}/jd/ai/soan`, {
      method: "POST",
      body: JSON.stringify({
        dot_tuyen_id: dangSua?.dot?.id || dotTuyenJDId,
        y_tuong: prompt,
        hoi_dap: [{ ma: "__sua_jd", noi_dung: "Yêu cầu chỉnh sửa JD", tra_loi: request }],
        ngon_ngu: "vi",
      }),
    });
    const jd = result?.data || {};
    if (jd.bo_phan) $("jdSuaBoPhan").value = jd.bo_phan;
    if (jd.dia_diem) chonDiaDiem($("jdSuaDiaDiem"), jd.dia_diem);
    if (jd.loai_hinh) $("jdSuaLoaiHinh").value = jd.loai_hinh;
    if (jd.muc_luong) $("jdSuaMucLuong").value = jd.muc_luong;
    if (jd.ky_nang) $("jdSuaKyNang").value = jd.ky_nang;
    const moTaMoi = [jd.gioi_thieu, jd.mo_ta_cong_viec].filter(Boolean).join("\n\n");
    if (moTaMoi) $("jdSuaMoTa").value = moTaMoi;
    const yeuCauMoi = [
      jd.yeu_cau_bat_buoc && `Bắt buộc:\n${jd.yeu_cau_bat_buoc}`,
      jd.yeu_cau_uu_tien && `Ưu tiên:\n${jd.yeu_cau_uu_tien}`,
    ].filter(Boolean).join("\n\n");
    if (yeuCauMoi) $("jdSuaYeuCau").value = yeuCauMoi;
    if (jd.quyen_loi) $("jdSuaQuyenLoi").value = jd.quyen_loi;
    if (Array.isArray(jd.tieu_chi) && jd.tieu_chi.length) {
      $("danhSachTieuChiSua").replaceChildren();
      jd.tieu_chi.forEach((item) => themTieuChiSua(item.ten || "", item.trong_so ?? 0));
      capNhatTongTrongSoSua();
    }
    $("thongBaoSuaJD").className = "thong-bao hien thanh-cong";
    $("thongBaoSuaJD").textContent = "AI đã cập nhật nội dung. Kiểm tra lại rồi bấm “Lưu đợt tuyển dụng” để lưu.";
  } catch (error) {
    $("thongBaoSuaJD").className = "thong-bao hien";
    $("thongBaoSuaJD").textContent = error.message || "AI chưa chỉnh sửa được JD.";
  } finally {
    button.disabled = false;
    button.textContent = "Sửa JD với AI";
  }
}

async function luuTuyenDung(event) {
  event.preventDefault();

  if (dangXem) {
    dongModal();
    return;
  }

  const button = $("form").querySelector('[type="submit"]');
  const nhanNutLuu = button.textContent;
  button.disabled = true;
  button.textContent = "Đang lưu...";
  $("thongBao").className = "thong-bao hien dang-xu-ly";
  $("thongBao").textContent = "Đang lưu đợt tuyển dụng...";

  try {
    let rubric = null;
    const jdFields = () => ({
      dot_tuyen_id: Number(dangSua?.dot?.id || dotTuyenJDId),
      bo_phan: $("jdSuaBoPhan").value.trim(),
      dia_diem: $("jdSuaDiaDiem").value.trim(),
      loai_hinh: $("jdSuaLoaiHinh").value,
      muc_luong: $("jdSuaMucLuong").value.trim(),
      ky_nang: $("jdSuaKyNang").value.trim(),
      tieu_de: dangSua?.jd?.tieu_de || $("ten").value.trim() || dangSua?.dot?.ten_dot || dangSua?.dot?.ten || "Vị trí tuyển dụng",
      mo_ta: $("jdSuaMoTa").value.trim(),
      yeu_cau: $("jdSuaYeuCau").value.trim(),
      quyen_loi: $("jdSuaQuyenLoi").value.trim(),
      tieu_chi: layDanhSachTieuChiSua(),
    });
    const coNoiDungJD = () => ["jdSuaBoPhan", "jdSuaDiaDiem", "jdSuaLoaiHinh", "jdSuaMucLuong", "jdSuaKyNang", "jdSuaMoTa", "jdSuaYeuCau", "jdSuaQuyenLoi"].some(id => $(id).value.trim());
    if (dangSua?.jd?.id) {
      rubric = layDanhSachTieuChiSua();
      if (!rubric.length || capNhatTongTrongSoSua() !== 100) {
        throw new Error("Bộ tiêu chí cần có ít nhất một mục và tổng trọng số bằng 100%.");
      }
    }

    const dotId = await luuDotTuyen();
    if (!dotId) return;
    if (dangSua?.jd?.id || (dangSua?.dot?.id && coNoiDungJD())) {
      try {
        const payload = jdFields();
        payload.dot_tuyen_id = Number(dotId);
        if (dangSua?.jd?.id) {
          await api(`${API}/jd/${dangSua.jd.id}`, { method: "PUT", body: JSON.stringify(payload) });
        } else {
          await api(`${API}/jd`, { method: "POST", body: JSON.stringify(payload) });
        }
      } catch (error) {
        throw new Error(`Đợt tuyển dụng đã lưu nhưng bản mô tả chưa cập nhật được: ${error.message}`);
      }
    }
    $("thongBao").className = "thong-bao hien thanh-cong";
    $("thongBao").textContent = (dangSua?.jd?.id || (dangSua?.dot?.id && coNoiDungJD()))
      ? "Đã cập nhật đợt tuyển dụng và bản mô tả."
      : "Đã lưu đợt tuyển dụng. Đang chuyển sang bước làm rõ thông tin với AI...";
    const wasEditingExisting = Boolean(dangSua?.dot?.id);
    await taiDuLieu();
    if (!wasEditingExisting) {
      dotTuyenJDId = dotId;
      const dotMoi = danhSachGop.find((item) => Number(item.dot?.id) === Number(dotId));
      // Dù tạo từ Dashboard hay trang quản lý, luôn đi qua bước làm rõ thông tin
      // và soạn/duyệt nội dung JD trước; chỉ mở thông tin đợt tuyển sau khi lưu JD.
      dongModal();
      moWizardJD(dotMoi || { dot: { id: dotId, ten_dot: $("ten").value.trim(), mo_ta: $("moTa").value } });
    } else {
      const refreshed = danhSachGop.find((item) => Number(item.dot?.id) === Number(dotId)) || window.dotTuyenDangXem;
      if (refreshed) moFormXem(refreshed);
      else dongModal();
    }
  } catch (error) {
    console.error(error);
    $("thongBao").className = "thong-bao hien";
    $("thongBao").textContent = error.message || "Không thể lưu đợt tuyển dụng.";
  } finally {
    button.disabled = false;
    button.textContent = nhanNutLuu;
  }
}

function chuyenBuocJD(buoc) {
  [1, 2, 3].forEach((numero) => {
    const panel = $(`jdBuoc${numero}`);
    if (panel) panel.classList.toggle("hien", numero === buoc);
    if (panel) panel.hidden = numero === 1;
    const stepIndex = numero - 2;
    if (stepIndex >= 0) $("jdChiBao").children[stepIndex]?.classList.toggle("dang", numero === buoc);
  });
  $("thongBaoJD").className = "thong-bao";
  $("thongBaoJD").textContent = "";
}

function moWizardJD(item = null) {
  yTuongJD = "";
  cauHoiJD = [];
  const dot = item?.dot || danhSachDotTuyen.find(
    (entry) => Number(entry.id) === Number(dotTuyenJDId)
  );
  if (dot?.id) dotTuyenJDId = dot.id;
  $("jdTenDot").value = dot?.ten_dot || dot?.ten || $("ten").value.trim() || "";
  $("jdTenDot").dataset.savedValue = $("jdTenDot").value;
  // Mô tả đã nhập ở bước tạo đợt được đưa thẳng sang bước làm rõ, không hỏi nhập ý tưởng lần nữa.
  yTuongJD = String(dot?.mo_ta || $("moTa").value || dot?.ten_dot || dot?.ten || "").trim();
  $("jdYTuong").value = yTuongJD;
  $("jdTemplate").value = "";
  $("jdNgonNgu").value = "vi";
  const jd = item?.jd || item?.jds?.[0] || {};
  $("jdBoPhan").value = jd.bo_phan || "";
  chonDiaDiem($("jdDiaDiem"), jd.dia_diem);
  $("jdLoaiHinh").value = jd.loai_hinh || "";
  $("jdMucLuong").value = jd.muc_luong || "";
  $("jdKyNang").value = jd.ky_nang || "";
  $("khungCauHoi").innerHTML = "";
  $("modalJD").classList.add("hien");
  chuyenBuocJD(2);
  if (yTuongJD) taoCauHoiJD().catch((error) => console.error("Không tạo được câu hỏi làm rõ:", error));
}

function dongWizardJD() {
  $("modalJD").classList.remove("hien");
}

function thuThapTraLoiJD() {
  return Array.from($("khungCauHoi").querySelectorAll("[data-cau-hoi]")).map((el) => {
    const cauHoi = cauHoiJD.find((item) => item.id === el.dataset.cauHoi);
    const inputs = Array.from(el.querySelectorAll("input, textarea"));
    const daChon = inputs.filter((input) => input.type === "checkbox" || input.type === "radio")
      .filter((input) => input.checked)
      .map((input) => input.value);
    const text = inputs.find((input) => input.type === "text" || input.tagName === "TEXTAREA")?.value.trim();

    return {
      ...cauHoi,
      tra_loi: daChon.length ? daChon.join(", ") : (text || ""),
    };
  });
}

function hienThiCauHoiJD(cauHoi) {
  cauHoiJD = cauHoi;
  $("khungCauHoi").innerHTML = "";
  const groups = new Map();
  cauHoi.forEach((question) => {
    const group = question.nhom || "Thông tin bổ sung";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(question);
  });

  let questionNumber = 0;
  groups.forEach((questions, groupName) => {
    const group = document.createElement("section");
    group.className = "nhom-cau-hoi";
    group.innerHTML = `
      <div class="nhom-cau-hoi-tieu-de">
        <span class="nhom-cau-hoi-icon">✦</span>
        <h3>${escapeHTML(groupName)}</h3>
        <span class="nhom-cau-hoi-so">${questions.length} câu</span>
      </div>
    `;

    questions.forEach((question) => {
      const number = ++questionNumber;
      const card = document.createElement("article");
      card.className = "cau-hoi-card";
      card.dataset.cauHoi = question.id;
      const choices = Array.isArray(question.lua_chon) ? question.lua_chon : [];
      const type = question.loai === "chon_nhieu" ? "checkbox" : "radio";

      card.innerHTML = `
        <div class="cau-hoi-noi-dung">
          <span class="cau-hoi-so">${number}</span>
          <p>${escapeHTML(question.noi_dung)}</p>
          <span class="cau-hoi-loai">${question.loai === "chon_nhieu" ? "Chọn nhiều" : question.loai === "nhap" ? "Tự nhập" : "Chọn một"}</span>
        </div>
        ${question.loai === "nhap"
          ? `<textarea class="cau-hoi-tu-nhap" rows="2" placeholder="Nhập câu trả lời của bạn"></textarea>`
          : `<div class="lua-chon">
              ${choices.map((choice) => `
                <label class="lua-chon-item">
                  <input type="${type}" name="jd-cau-${number}" value="${escapeHTML(choice)}">
                  <span>${escapeHTML(choice)}</span>
                </label>
              `).join("")}
            </div>
            <input class="cau-hoi-tu-nhap" type="text" placeholder="Hoặc nhập câu trả lời khác">`}
      `;
      group.appendChild(card);
    });
    $("khungCauHoi").appendChild(group);
  });
}

async function goiAIHoiCau() {
  const yTuong = $("jdYTuong").value.trim();
  if (!yTuong) {
    $("jdYTuong").focus();
    $("thongBaoJD").className = "thong-bao hien";
    $("thongBaoJD").textContent = "Vui lòng nhập ý tưởng vị trí cần tuyển.";
    return;
  }

  yTuongJD = yTuong;
  await taoCauHoiJD();
}

function taoCauHoiMacDinh() {
  return [
    { id: "mac_dinh_dia_diem", nhom: "Thông tin công việc", noi_dung: "Địa điểm làm việc cụ thể ở đâu?", loai: "nhap", lua_chon: [] },
    { id: "mac_dinh_hinh_thuc", nhom: "Thông tin công việc", noi_dung: "Hình thức làm việc nào phù hợp?", loai: "chon_mot", lua_chon: ["Toàn thời gian", "Bán thời gian", "Thực tập", "Làm từ xa", "Linh hoạt"] },
    { id: "mac_dinh_lich", nhom: "Thông tin công việc", noi_dung: "Lịch làm việc hoặc ca làm mong muốn?", loai: "nhap", lua_chon: [] },
    { id: "mac_dinh_luong", nhom: "Điều kiện tuyển dụng", noi_dung: "Mức lương hoặc khoảng lương dự kiến?", loai: "nhap", lua_chon: [] },
    { id: "mac_dinh_kinh_nghiem", nhom: "Yêu cầu ứng viên", noi_dung: "Yêu cầu kinh nghiệm và kỹ năng bắt buộc là gì?", loai: "nhap", lua_chon: [] },
  ];
}

async function taoCauHoiJD() {
  const button = $("btnJDHoiAI");
  button.disabled = true;
  $("thongBaoJD").className = "thong-bao hien dang-xu-ly";
  $("thongBaoJD").textContent = "AI đang tạo câu hỏi làm rõ...";

  try {
    const result = await api(`${API}/jd/ai/cau-hoi`, {
      method: "POST",
      body: JSON.stringify({
        y_tuong: yTuongJD,
        dot_tuyen_id: dotTuyenJDId,
        template: $("jdTemplate").value || null,
      }),
    });
    const questions = result?.data?.cau_hoi;
    if (Array.isArray(questions) && questions.length) {
      hienThiCauHoiJD(questions);
      chuyenBuocJD(2);
    } else {
      hienThiCauHoiJD(taoCauHoiMacDinh());
      chuyenBuocJD(2);
      $("thongBaoJD").className = "thong-bao hien";
      $("thongBaoJD").textContent = "AI chưa trả về câu hỏi. Bạn có thể trả lời các câu hỏi gợi ý bên dưới.";
    }
  } catch (error) {
    hienThiCauHoiJD(taoCauHoiMacDinh());
    chuyenBuocJD(2);
    $("thongBaoJD").className = "thong-bao hien";
    $("thongBaoJD").textContent = `Chưa kết nối được AI để tạo câu hỏi (${error.message || "lỗi kết nối"}). Đang hiển thị câu hỏi gợi ý để bạn tiếp tục.`;
  } finally {
    button.disabled = false;
  }
}

function chuanBiJDDeNhapTay(yTuong) {
  const firstLine = yTuong
    .split(/[\n.!?]/)
    .map((line) => line.trim())
    .find(Boolean);

  $("jdTieuDe").value = firstLine?.slice(0, 200) || "";
  $("jdGioiThieu").value = "";
  $("jdMoTaCV").value = yTuong;
  $("jdYeuCauBB").value = "";
  $("jdYeuCauUT").value = "";
  $("jdQuyenLoi").value = "";
  $("danhSachTieuChi").innerHTML = "";
  themTieuChi("Kỹ năng liên quan đến vị trí", 50, "Mức độ đáp ứng kỹ năng trong mô tả tuyển dụng");
  themTieuChi("Kinh nghiệm liên quan", 30, "Mức độ phù hợp của kinh nghiệm với công việc");
  themTieuChi("Năng lực và phối hợp", 20, "Năng lực giải quyết vấn đề và phối hợp công việc");
}

async function soanJDTheoWizard(boQuaCauHoi = false) {
  if (!yTuongJD.trim()) {
    yTuongJD = $("jdYTuong").value.trim();
  }
  if (!yTuongJD) {
    chuyenBuocJD(1);
    $("jdYTuong").focus();
    return;
  }

  const button = boQuaCauHoi ? $("btnJDBoQua") : $("btnJDSoan");
  button.disabled = true;
  $("thongBaoJD").className = "thong-bao hien dang-xu-ly";
  $("thongBaoJD").textContent = boQuaCauHoi
    ? "Đang soạn bản mô tả, có thể nhập tay nếu AI chưa phản hồi..."
    : "AI đang soạn bản mô tả và bộ tiêu chí...";

  try {
    const hoiDap = boQuaCauHoi ? [] : thuThapTraLoiJD();
    const result = await api(`${API}/jd/ai/soan`, {
      method: "POST",
      body: JSON.stringify({
        y_tuong: yTuongJD,
        hoi_dap: hoiDap,
        ngon_ngu: $("jdNgonNgu").value,
        dot_tuyen_id: dotTuyenJDId,
      }),
    });
    const jd = result?.data || {};
    $("jdTieuDe").value = jd.tieu_de || "";
    $("jdGioiThieu").value = jd.gioi_thieu || "";
    $("jdMoTaCV").value = jd.mo_ta_cong_viec || "";
    $("jdYeuCauBB").value = jd.yeu_cau_bat_buoc || "";
    $("jdYeuCauUT").value = jd.yeu_cau_uu_tien || "";
    $("jdQuyenLoi").value = jd.quyen_loi || "";
    if (jd.dia_diem) chonDiaDiem($("jdDiaDiem"), jd.dia_diem);
    if (jd.loai_hinh) $("jdLoaiHinh").value = jd.loai_hinh;
    if (jd.muc_luong) $("jdMucLuong").value = jd.muc_luong;
    if (jd.ky_nang) $("jdKyNang").value = jd.ky_nang;
    if (jd.bo_phan) $("jdBoPhan").value = jd.bo_phan;
    $("danhSachTieuChi").innerHTML = "";
    (jd.tieu_chi || []).forEach((item) => themTieuChi(item.ten, item.trong_so));
    chuyenBuocJD(3);
  } catch (error) {
    if (boQuaCauHoi) {
      chuanBiJDDeNhapTay(yTuongJD);
      chuyenBuocJD(3);
      $("thongBaoJD").className = "thong-bao hien";
      $("thongBaoJD").textContent =
        `AI chưa soạn được JD (${error.message || "lỗi kết nối"}). Bạn có thể tiếp tục nhập và chỉnh sửa nội dung bên dưới.`;
    } else {
      $("thongBaoJD").className = "thong-bao hien";
      $("thongBaoJD").textContent = error.message || "Không soạn được bản mô tả.";
    }
  } finally {
    button.disabled = false;
  }
}

function chonMauJD() {
  const templates = {
    backend: "Tuyển backend developer phụ trách thiết kế, phát triển và duy trì API, dịch vụ backend và tích hợp dữ liệu.",
    frontend: "Tuyển frontend developer xây dựng giao diện web, tối ưu trải nghiệm người dùng và phối hợp với backend.",
    fullstack: "Tuyển fullstack developer phát triển cả giao diện frontend và dịch vụ backend cho sản phẩm web.",
    qa: "Tuyển QA Engineer kiểm thử chức năng, xây dựng test case và cải thiện chất lượng phần mềm.",
    data: "Tuyển Data Analyst phân tích dữ liệu, xây dựng báo cáo và cung cấp thông tin hỗ trợ quyết định.",
  };
  const templateId = $("jdTemplate").value;
  if (templateId && templates[templateId]) {
    $("jdYTuong").value = templates[templateId];
  }
}

async function luuJDWizard() {
  const tieuDe = $("jdTieuDe").value.trim();
  if (!dotTuyenJDId || !tieuDe) {
    $("thongBaoJD").className = "thong-bao hien";
    $("thongBaoJD").textContent = "Vui lòng nhập tiêu đề bản mô tả.";
    return;
  }

  const tieuChi = layDanhSachTieuChi();
  const tong = tieuChi.reduce((sum, item) => sum + item.trong_so, 0);
  if (tong !== 100) {
    $("thongBaoJD").className = "thong-bao hien";
    $("thongBaoJD").textContent = `Tổng trọng số bộ tiêu chí phải bằng 100% (hiện tại ${tong}%).`;
    return;
  }

  const button = $("btnJDLuu");
  button.disabled = true;
  try {
    const result = await api(`${API}/jd`, {
      method: "POST",
      body: JSON.stringify({
        dot_tuyen_id: dotTuyenJDId,
        tieu_de: tieuDe,
        bo_phan: $("jdBoPhan").value.trim(),
        dia_diem: $("jdDiaDiem").value.trim(),
        loai_hinh: $("jdLoaiHinh").value,
        muc_luong: $("jdMucLuong").value.trim(),
        ky_nang: $("jdKyNang").value.trim(),
        mo_ta: [$("jdGioiThieu").value.trim(), $("jdMoTaCV").value.trim()].filter(Boolean).join("\n\n"),
        yeu_cau: [
          $("jdYeuCauBB").value.trim() && `Bắt buộc:\n${$("jdYeuCauBB").value.trim()}`,
          $("jdYeuCauUT").value.trim() && `Ưu tiên:\n${$("jdYeuCauUT").value.trim()}`,
        ].filter(Boolean).join("\n\n"),
        quyen_loi: $("jdQuyenLoi").value.trim(),
        tieu_chi: tieuChi,
      }),
    });
    const jdId = result?.data?.id || result?.id;
    if (!jdId) throw new Error("Đã lưu bản mô tả nhưng máy chủ không trả về mã nhận diện.");

    await api(`${API}/jd/ai/luu`, {
      method: "POST",
      body: JSON.stringify({
        jd_id: jdId,
        y_tuong: yTuongJD,
        hoi_dap: thuThapTraLoiJD(),
      }),
    });
    await taiDuLieu();
    dongWizardJD();
    const dotDaLuu = danhSachGop.find((item) => Number(item.dot?.id) === Number(dotTuyenJDId));
    if (dotDaLuu) {
      moFormXem(dotDaLuu);
    } else {
      dongModal();
      if (cheDoEmbed && window.parent !== window) {
        window.parent.postMessage({ type: "tuyendung-ai-close-create-campaign" }, window.location.origin);
      }
    }
  } catch (error) {
    $("thongBaoJD").className = "thong-bao hien";
    $("thongBaoJD").textContent = error.message || "Không lưu được bản mô tả.";
  } finally {
    button.disabled = false;
  }
}

function moXacNhanXoa(item) {
  dangXoa = item;

  const tenDot =
    item?.dot?.ten_dot ||
    item?.dot?.ten ||
    "đợt tuyển dụng này";

  const noiDung = $("noiDungXacNhan");
  const ten = document.createElement("strong");
  ten.className = "gd-hop-thoai-ten";
  ten.textContent = tenDot;
  noiDung.replaceChildren("Đợt tuyển dụng ", ten, " cùng các bản mô tả công việc liên quan sẽ bị xóa. Hành động này không thể hoàn tác.");

  $("modalXacNhan").classList.add("hien");
  // Thao tác xóa: để sẵn con trỏ ở nút Hủy, tránh lỡ tay bấm Enter.
  requestAnimationFrame(() => $("btnKhongXoa")?.focus({ preventScroll: true }));
}

function dongXacNhanXoa() {
  $("modalXacNhan").classList.remove("hien");
  dangXoa = null;
}

async function xacNhanXoa() {
  if (!dangXoa?.dot?.id) {
    return;
  }

  const button = $("btnXacNhanXoa");

  button.disabled = true;
  button.textContent = "Đang xóa...";

  try {
    if (dangXoa.jd?.id) {
      await api(`${API}/jd/${dangXoa.jd.id}`, {
        method: "DELETE",
      });
    }

    await api(
      `${API}/dot-tuyen/${dangXoa.dot.id}`,
      {
        method: "DELETE",
      }
    );

    dongXacNhanXoa();

    await taiDuLieu();

    alert("Đã xóa đợt tuyển dụng thành công.");
  } catch (error) {
    console.error(error);

    alert(
      error.message || "Không thể xóa đợt tuyển dụng."
    );
  } finally {
    button.disabled = false;
    button.textContent = "Xóa đợt tuyển dụng";
  }
}

function xuLyClickDanhSach(event) {
  // Bất kỳ thao tác nào trong ô checkbox (kể cả vùng đệm/viền xung quanh)
  // chỉ dùng để chọn hoặc bỏ chọn đợt tuyển dụng, tuyệt đối không mở form chi tiết.
  if (event.target.closest("td.cot-chon-dot")) return;

  const rowClick = event.target.closest("tr[data-dot-id]");
  const isControl = event.target.closest("button[data-action], a, input, select, textarea, [data-toggle-menu]");
  // Bấm vào hàng: mỗi hàng đã có sự kiện mở chi tiết riêng (hienThiDanhSach), không mở lần thứ hai ở đây.
  if (rowClick && !isControl) return;
  const toggle = event.target.closest("[data-toggle-menu]");
  if (toggle) {
    const menu = toggle.nextElementSibling;
    document.querySelectorAll(".menu-hanh-dong-noi").forEach((item) => {
      if (item !== menu) item.hidden = true;
    });
    const opening = menu.hidden;
    menu.hidden = !opening;
    if (opening) {
      const buttonRect = toggle.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const left = Math.max(
        8,
        Math.min(buttonRect.right - menuRect.width, window.innerWidth - menuRect.width - 8),
      );
      const top = Math.max(8, buttonRect.top - menuRect.height - 5);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }
    return;
  }

  const button = event.target.closest("button[data-action]");

  if (!button) return;
  document.querySelectorAll(".menu-hanh-dong-noi").forEach((menu) => {
    menu.hidden = true;
  });

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  const item = danhSachGop.find(
    (row) => Number(row.dot.id) === id
  );

  if (!item) {
    alert("Không tìm thấy dữ liệu tuyển dụng.");
    return;
  }

  if (action === "xem") {
    moFormXem(item);
    return;
  }

  if (action === "tao-jd") {
    if (!coQuyenTaoJD()) return;
    dotTuyenJDId = item.dot.id;
    moWizardJD(item);
    return;
  }

  if (action === "upload") {
    if (!["admin", "manager", "hr"].includes(layVaiTro())) return;
    moUploadDotTuyen(item.dot);
    return;
  }

  if (action === "sua") {
    if (!coQuyenQuanLy()) {
      alert("Bạn không có quyền chỉnh sửa.");
      return;
    }

    moFormSua(item);
    return;
  }

  if (action === "xoa") {
    if (!coQuyenQuanLy()) {
      alert("Bạn không có quyền xóa.");
      return;
    }

    moXacNhanXoa(item);
  }
}

function ganDatePicker(inputId, pickerId, buttonId) {
  ganOChonNgay($(inputId), $(pickerId), $(buttonId), () => {
    if (inputId === "ngayBatDau") capNhatNgayKetThucTuNgayBatDau();
  });
}

function ganOChonNgay(input, picker, button, khiDoi) {
  if (!input || !picker || !button) return;

  button.addEventListener("click", () => {
    const iso = ngaySangISO(input.value);
    if (iso) picker.value = iso;
    if (typeof picker.showPicker === "function") picker.showPicker();
    else picker.click();
  });

  picker.addEventListener("change", () => {
    input.value = dinhDangNgayInput(picker.value);
    khiDoi?.();
  });
  input.addEventListener("change", () => khiDoi?.());

  input.addEventListener("input", () => {
    let value = input.value.replace(/\D/g, "").slice(0, 8);
    if (value.length >= 5) value = `${value.slice(0, 2)}/${value.slice(2, 4)}/${value.slice(4)}`;
    else if (value.length >= 3) value = `${value.slice(0, 2)}/${value.slice(2)}`;
    input.value = value;
  });
}

// Ô nội dung JD tự giãn theo nội dung để hiện hết chữ (không cuộn bên trong ô):
// khi gõ, khi được điền bằng code (AI soạn / mở form sửa) và khi popup vừa hiện ra.
const O_JD_TU_GIAN = ["jdSuaMoTa", "jdSuaYeuCau", "jdSuaQuyenLoi", "jdGioiThieu", "jdMoTaCV", "jdYeuCauBB", "jdYeuCauUT", "jdQuyenLoi"];
function tuGianOJD(o) {
  if (!o || !o.isConnected || o.offsetParent === null) return;
  o.style.height = "auto";
  const cao = `${o.scrollHeight + 2}px`;
  o.style.height = cao;
}
(function ganTuGianOJD() {
  const moTaGiaTri = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  const quanSat = typeof ResizeObserver === "function"
    ? new ResizeObserver(entries => entries.forEach(entry => {
      const o = entry.target;
      if (o.__beRongCu !== o.clientWidth) { o.__beRongCu = o.clientWidth; tuGianOJD(o); }
    }))
    : null;
  O_JD_TU_GIAN.forEach(id => {
    const o = document.getElementById(id);
    if (!o) return;
    o.addEventListener("input", () => tuGianOJD(o));
    Object.defineProperty(o, "value", {
      configurable: true,
      get() { return moTaGiaTri.get.call(this); },
      set(giaTri) { moTaGiaTri.set.call(this, giaTri); requestAnimationFrame(() => tuGianOJD(this)); },
    });
    quanSat?.observe(o);
  });
})();

function sapXepTinhThanhAZ() {
  const collator = new Intl.Collator("vi", { sensitivity: "base" });
  [$("jdDiaDiem"), $("jdSuaDiaDiem")].filter(Boolean).forEach((select) => {
    const placeholder = Array.from(select.options).find((option) => !option.value);
    const options = Array.from(select.options).filter((option) => option.value);
    options.sort((a, b) => collator.compare(a.textContent.trim(), b.textContent.trim()));
    select.replaceChildren(...(placeholder ? [placeholder] : []), ...options);
  });
}

function chuyenNgayISO(iso, soNgay) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "";
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + soNgay);
  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
}

function capNhatNgayKetThucTuNgayBatDau() {
  const ngayBatDau = ngaySangISO($("ngayBatDau")?.value);
  if (!ngayBatDau) return;
  // Tính cả ngày bắt đầu là ngày thứ nhất: 01/10 -> 30/10.
  const ngayKetThuc = chuyenNgayISO(ngayBatDau, 29);
  if (ngayKetThuc) $("ngayKetThuc").value = ngayKetThuc;
}

function ganSuKien() {
  $("btnThem").addEventListener(
    "click",
    moFormMoi
  );

  $("btnDong").addEventListener("click", () => {
    dongModal();
    if (cheDoEmbed && window.parent !== window) {
      window.parent.postMessage({ type: "tuyendung-ai-close-create-campaign" }, window.location.origin);
    }
  });
  $("btnSuaTrongXem").addEventListener("click", () => {
    const item = window.dotTuyenDangXem;
    if (!item || !coQuyenQuanLy()) return;
    dangSua = item;
    dangXem = false;
    moKhoaForm();
    $("tieuDeModal").textContent = "Chỉnh sửa đợt tuyển dụng";
    $("tieuDeModal").nextElementSibling.textContent = "Chỉnh sửa thông tin ngay trong cửa sổ này.";
    $("form").querySelector('[type="submit"]').textContent = "Lưu đợt tuyển dụng";
    $("hanhDongChiTiet").hidden = true;
    $("jdThongTin").hidden = true;
    $("jdChinhSua").hidden = false;
    const jd = item.jd || {};
    $("jdSuaBoPhan").value = jd.bo_phan || "";
    chonDiaDiem($("jdSuaDiaDiem"), jd.dia_diem || "");
    $("jdSuaLoaiHinh").value = jd.loai_hinh || "";
    $("jdSuaMucLuong").value = jd.muc_luong || "";
    $("jdSuaKyNang").value = jd.ky_nang || "";
    $("jdSuaMoTa").value = jd.mo_ta || "";
    $("jdSuaYeuCau").value = jd.yeu_cau || "";
    $("jdSuaQuyenLoi").value = jd.quyen_loi || "";
    $("danhSachTieuChiSua").replaceChildren();
    parseTieuChi(jd.tieu_chi).forEach((criterion) => {
      themTieuChiSua(criterion.ten || "", criterion.trong_so ?? 0);
    });
    if (!parseTieuChi(jd.tieu_chi).length) themTieuChiSua();
    capNhatTongTrongSoSua();
    $("thongBaoSuaJD").className = "thong-bao";
    $("thongBaoSuaJD").textContent = "";
    $("thongBao").className = "thong-bao";
    $("thongBao").textContent = "";
    $("yeuCauSuaJD").value = "";
  });
  $("btnDoiTrangThaiDot").addEventListener("click", async () => {
    const item = window.dotTuyenDangXem;
    if (!item?.dot?.id || !coQuyenQuanLy()) return;
    const button = $("btnDoiTrangThaiDot");
    const dangDong = laDotDaDong(item.dot);
    if (dangDong && ngayKetThucDaQua(item.dot)) {
      alert("Ngày kết thúc đã qua. Hãy sửa ngày kết thúc thành hôm nay hoặc ngày tương lai trước khi mở lại đợt tuyển dụng.");
      return;
    }
    const nextStatus = dangDong ? "dang_tuyen" : "ket_thuc";
    button.disabled = true;
    try {
      await api(`${API}/dot-tuyen/${item.dot.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ten_dot: item.dot.ten_dot || item.dot.ten,
          ten: item.dot.ten_dot || item.dot.ten,
          mo_ta: item.dot.mo_ta || "",
          trang_thai: nextStatus,
          force_trang_thai: true,
          ngay_bat_dau: ngaySangISO(dinhDangNgayInput(item.dot.ngay_bat_dau)),
          ngay_ket_thuc: ngaySangISO(dinhDangNgayInput(item.dot.ngay_ket_thuc)),
        }),
      });
      await taiDuLieu();
      const refreshed = danhSachGop.find((entry) => Number(entry.dot.id) === Number(item.dot.id));
      if (refreshed) moFormXem(refreshed);
    } catch (error) {
      alert(error.message || "Không cập nhật được trạng thái đợt tuyển dụng.");
    } finally {
      button.disabled = false;
    }
  });

  $("btnXoaTrongXem").addEventListener("click", () => {
    const item = window.dotTuyenDangXem;
    if (!item || !coQuyenQuanLy()) return;
    dongModal();
    moXacNhanXoa(item);
  });

  $("btnHuy").addEventListener("click", () => {
    if (!dangXem && window.dotTuyenDangXem && dangSua?.dot?.id) {
      moFormXem(window.dotTuyenDangXem);
      return;
    }
    dongModal();
    // Khi form được mở từ Dashboard, Hủy phải đóng cả lớp phủ bên ngoài.
    if (cheDoEmbed && window.parent !== window) {
      window.parent.postMessage({ type: "tuyendung-ai-close-create-campaign" }, window.location.origin);
    }
  });

  $("form").addEventListener(
    "submit",
    luuTuyenDung
  );
  $("moTa").addEventListener("input", () => {
    if (!$('ten').dataset.edited) $('ten').value = taoTenDotTuMoTa($("moTa").value);
  });
  $("ten").addEventListener("input", () => { $("ten").dataset.edited = "true"; });

  $("jdTenDot").addEventListener("change", async () => {
    const input = $("jdTenDot");
    const tenMoi = input.value.trim();
    const dot = danhSachDotTuyen.find((entry) => Number(entry.id) === Number(dotTuyenJDId));
    if (!dot || !tenMoi || tenMoi === input.dataset.savedValue) return;
    try {
      await api(`${API}/dot-tuyen/${dot.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ten_dot: tenMoi,
          ten: tenMoi,
          mo_ta: dot.mo_ta || "",
          trang_thai: dot.trang_thai || "dang_tuyen",
          ngay_bat_dau: ngaySangISO(dinhDangNgayInput(dot.ngay_bat_dau)),
          ngay_ket_thuc: ngaySangISO(dinhDangNgayInput(dot.ngay_ket_thuc)),
        }),
      });
      input.dataset.savedValue = tenMoi;
      await taiDuLieu();
      $("jdTenDot").value = tenMoi;
    } catch (error) {
      alert(error.message || "Không lưu được tên đợt tuyển dụng.");
      input.value = input.dataset.savedValue || dot.ten_dot || dot.ten || "";
    }
  });

  $("btnDongJD").addEventListener("click", dongWizardJD);
  $("btnJDHuy").addEventListener("click", dongWizardJD);
  $("btnJDHoiAI").addEventListener("click", goiAIHoiCau);
  $("btnJDBoQua").addEventListener("click", () => soanJDTheoWizard(true));
  $("btnJDQuayLai1").addEventListener("click", () => chuyenBuocJD(1));
  $("btnJDSoan").addEventListener("click", () => soanJDTheoWizard(false));
  $("btnJDQuayLai2").addEventListener("click", () => chuyenBuocJD(2));
  $("btnJDSoanLai").addEventListener("click", () => soanJDTheoWizard(false));
  $("btnJDLuu").addEventListener("click", luuJDWizard);
  $("jdTemplate").addEventListener("change", chonMauJD);
  $("btnThemTieuChi").addEventListener("click", () => themTieuChi());
  $("btnThemTieuChiSua").addEventListener("click", () => themTieuChiSua());
  $("btnSuaJDVoiAI").addEventListener("click", suaJDVoiAI);
  $("btnChonDotTaoJD").addEventListener("click", () => {
    if (!danhSachDotTuyen.length) {
      moFormMoi();
      return;
    }

    const select = $("dotTuyenJDChon");
    select.replaceChildren();
    danhSachDotTuyen.forEach((dot) => {
      const option = document.createElement("option");
      option.value = dot.id;
      option.textContent = `${dot.ten_dot || dot.ten || "Đợt tuyển dụng"} · ${hienThiTrangThai(dot.trang_thai)}`;
      select.appendChild(option);
    });
    $("modalChonJD").classList.add("hien");
  });

  const dongModalChonJD = () => $("modalChonJD").classList.remove("hien");
  $("btnDongChonJD").addEventListener("click", dongModalChonJD);
  $("btnHuyChonJD").addEventListener("click", dongModalChonJD);
  $("btnTiepTucJD").addEventListener("click", () => {
    const dot = danhSachDotTuyen.find((item) => Number(item.id) === Number($("dotTuyenJDChon").value));
    if (!dot) return;
    dotTuyenJDId = dot.id;
    dongModalChonJD();
    moWizardJD({ dot });
  });

  $("danhSach").addEventListener("change", (event) => {
    const checkbox = event.target.closest(".tick-chon-dot[data-action=\"chon-dot\"]");
    if (!checkbox) return;
    const id = String(checkbox.dataset.id || "");
    if (!id) return;
    if (checkbox.checked) dotTuyenDaChon.add(id);
    else dotTuyenDaChon.delete(id);
    const row = checkbox.closest("tr[data-dot-id]");
    if (row) row.classList.toggle("dot-tuyen-row-selected", checkbox.checked);
    capNhatNutXoaDotDaChon();
  });

  $("btnXoaDotDaChon").addEventListener("click", moModalXoaNhieuDot);

  $("danhSach").addEventListener(
    "click",
    xuLyClickDanhSach
  );

  $("oTimKiem").addEventListener(
    "input",
    (event) => {
      trangHienTaiDot = 1;
      $("timKiemToanCuc").value = event.target.value;
      hienThiDanhSach();
    }
  );

  $("timKiemToanCuc").addEventListener("input", (event) => {
    trangHienTaiDot = 1;
    $("oTimKiem").value = event.target.value;
    hienThiDanhSach();
  });

  $("locTrangThai").addEventListener(
    "change",
    () => {
      trangHienTaiDot = 1;
      hienThiDanhSach();
    }
  );

  document.querySelector(".tab-trang-thai").addEventListener("click", (event) => {
    const button = event.target.closest("[data-status]");
    if (!button) return;
    $("locTrangThai").value = button.dataset.status;
    trangHienTaiDot = 1;
    document.querySelectorAll(".tab-trang-thai-nut").forEach((tab) => {
      tab.classList.toggle("active", tab === button);
      tab.setAttribute("aria-selected", tab === button ? "true" : "false");
    });
    hienThiDanhSach();
  });

  $("btnTrangTruocDot").addEventListener("click", () => {
    if (trangHienTaiDot > 1) {
      trangHienTaiDot -= 1;
      hienThiDanhSach();
    }
  });
  $("btnTrangSauDot").addEventListener("click", () => {
    trangHienTaiDot += 1;
    hienThiDanhSach();
  });

  $("btnDongUploadDot").addEventListener("click", dongUploadDot);
  $("btnHuyUploadDot").addEventListener("click", dongUploadDot);
  $("formUploadDot").addEventListener("submit", batDauUploadCVTheoDot);
  $("modalUploadDot").addEventListener("click", (event) => {
    if (event.target === $("modalUploadDot")) dongUploadDot();
  });

  $("btnKhongXoa").addEventListener(
    "click",
    dongXacNhanXoa
  );

  $("btnXacNhanXoa").addEventListener(
    "click",
    xacNhanXoa
  );

  $("modal").addEventListener(
    "click",
    (event) => {
      if (event.target === $("modal")) {
        dongModal();
        if (cheDoEmbed && window.parent !== window) {
          window.parent.postMessage({ type: "tuyendung-ai-close-create-campaign" }, window.location.origin);
        }
      }
    }
  );

  $("modalXoaNhieuDot").addEventListener("click", (event) => {
    if (event.target === $("modalXoaNhieuDot")) dongModalXoaNhieuDot();
  });

  $("modalXacNhan").addEventListener(
    "click",
    (event) => {
      if (event.target === $("modalXacNhan")) {
        dongXacNhanXoa();
      }
    }
  );

  $("modalJD").addEventListener("click", (event) => {
    if (event.target === $("modalJD")) dongWizardJD();
  });
  $("modalChonJD").addEventListener("click", (event) => {
    if (event.target === $("modalChonJD")) $("modalChonJD").classList.remove("hien");
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".menu-hanh-dong-dot")) {
      document.querySelectorAll(".menu-hanh-dong-noi").forEach((menu) => {
        menu.hidden = true;
      });
    }
  });

  ganDatePicker(
    "ngayBatDau",
    "pickerNgayBatDau",
    "btnPickerNgayBatDau"
  );

  ganDatePicker(
    "ngayKetThuc",
    "pickerNgayKetThuc",
    "btnPickerNgayKetThuc"
  );
}

document.addEventListener("DOMContentLoaded", async () => {
  sapXepTinhThanhAZ();
  ganSuKien();
  $("btnXuatBaoCaoPDF")?.addEventListener("click", () => xuatBaoCaoDot());

  const modalDanhGiaNhanh = $("modalDanhGiaNhanh");
  const iframeDanhGiaNhanh = $("iframeDanhGiaNhanh");
  const dongModalDanhGiaNhanh = () => {
    modalDanhGiaNhanh.classList.remove("show", "co-hop-thoai-con");
    modalDanhGiaNhanh.setAttribute("aria-hidden", "true");
    iframeDanhGiaNhanh.removeAttribute("srcdoc");
    iframeDanhGiaNhanh.src = "about:blank";
  };
  $("btnDongDanhGiaNhanh")?.addEventListener("click", dongModalDanhGiaNhanh);
  modalDanhGiaNhanh.addEventListener("click", event => {
    if (event.target === modalDanhGiaNhanh) dongModalDanhGiaNhanh();
  });
  window.addEventListener("message", async event => {
    // Mã của form đánh giá chạy từ trang này (initScorecardEmbed) nên trình duyệt ghi nguồn
    // của postMessage là chính cửa sổ này, không phải iframe; phải chấp nhận cả hai.
    const fromEvaluationFrame = event.source === iframeDanhGiaNhanh.contentWindow || event.source === window;
    const validOrigin = event.origin === window.location.origin || event.origin === "null";
    if (!fromEvaluationFrame || !validOrigin || !["tuyendung-ai-close-evaluation", "tuyendung-ai-feedback-saved"].includes(event.data?.type)) return;
    if (event.data?.type === "tuyendung-ai-feedback-saved") {
      try {
        await api(`/api/danh-gia/mark-interviewed/${encodeURIComponent(event.data.phong_van_id)}`, { method: "POST", body: JSON.stringify({}) });
      } catch (error) {
        console.error("Không cập nhật được trạng thái ứng viên sau khi lưu đánh giá:", error);
      }
      await taiDuLieu();
      await taiLaiCVDotDangXem();
      alert(`Lưu kết quả đánh giá ứng viên ${event.data.ten_ung_vien || ""} thành công.`.replace(/\s+/g, " "));
      return;
    }
    dongModalDanhGiaNhanh();
    await taiDuLieu();
    await taiLaiCVDotDangXem();
  });

  // Bảng "CV đã nhận" của đợt đang mở: vẽ lại để trạng thái (Đã hẹn → Đã phỏng vấn) và
  // menu thao tác cập nhật ngay sau khi đánh giá, giữ nguyên vị trí đang cuộn.
  async function taiLaiCVDotDangXem() {
    const dangMo = window.dotTuyenDangXem;
    if (!dangXem || !dangMo?.dot || typeof taiCVTheoDot !== "function") return;
    const dot = danhSachGop.find(item => Number(item.dot?.id) === Number(dangMo.dot.id))?.dot || dangMo.dot;
    const cuonDuoc = el => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight;
    let khungCuon = document.querySelector("#jdThongTinNoiDung .danh-sach-cv-dot")?.parentElement || null;
    while (khungCuon && khungCuon !== document.body && !cuonDuoc(khungCuon)) khungCuon = khungCuon.parentElement;
    if (khungCuon === document.body) khungCuon = document.scrollingElement;
    const viTriCuon = khungCuon ? khungCuon.scrollTop : 0;
    await taiCVTheoDot(dot).catch(error => console.error("Không tải lại được danh sách CV:", error));
    if (khungCuon) khungCuon.scrollTop = viTriCuon;
  }

  if (!layToken()) {
    window.phienDangNhap.veDangNhap();
    return;
  }

  // Ẩn theo quyền bằng thuộc tính hidden: kiểu nút trong giao-dien.css có display:…!important
  // nên style.display = "none" không đủ để ẩn.
  if (!coQuyenQuanLy()) {
    $("btnThem").hidden = true;
    // Không phải Admin/Quản lý (HR, người phỏng vấn): chỉ xem đợt tuyển dụng, không có ô chọn để xóa hàng loạt.
    document.body.classList.add("chi-xem-dot-tuyen");
  }
  if (!coQuyenTaoJD()) {
    $("btnChonDotTaoJD").hidden = true;
  }

  // Chỉ tải danh sách khi mở trang hoặc sau thao tác thay đổi dữ liệu.
  // Không tự gọi lại /api/dot-tuyen và /api/jd mỗi phút.
  await taiDuLieu();

  await moTheoLienKet();
  if (cheDoPopupUngVien) baoTongQuan("tuyendung-ai-candidate-popup-ready");

  const thaoTac = new URLSearchParams(window.location.search).get("tao");
  if (thaoTac === "1" && coQuyenQuanLy()) {
    moFormMoi();
    window.history.replaceState(null, "", window.location.pathname);
    if (cheDoEmbed && window.parent !== window) {
      requestAnimationFrame(() => window.parent.postMessage({ type: "tuyendung-ai-campaign-form-ready" }, window.location.origin));
    }
  }
});

window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin || !cheDoEmbed) return;
  if (event.data?.type === "tuyendung-ai-open-create-campaign") moFormMoi();
  if (event.data?.type === "tuyendung-ai-open-candidate" && cheDoPopupUngVien) moPopupUngVienChoTongQuan(event.data);
});

window.initScorecardEmbed = function (scorecardWindow) {
  const window = scorecardWindow;
  const document = window.document;
  const localStorage = window.localStorage;
  const postToParent = message => window.parent.postMessage(message, window.__scorecardParentOrigin || window.location.origin);
  const $ = id => document.getElementById(id);
  const embeddedEvaluation = window.__scorecardEmbedded === true || new URLSearchParams(window.location.search).get('embed') === '1';
  // Mở từ nút "Gửi mail kết quả" ở danh sách CV: chỉ hiện form email, đóng form email là đóng cả popup.
  const chiGuiEmail = embeddedEvaluation && window.__scorecardMoEmail === true;
  let daMoEmailRieng = false;
  if (embeddedEvaluation) document.body.classList.add('evaluation-embedded');
  // Khi hộp thoại con (email kết quả, quyết định, tiêu chí) mở trong khung, ẩn tiêu đề "Đánh giá phỏng vấn"
  // của popup ngoài để không lộ hai hàng tiêu đề và hai nút đóng chồng nhau.
  const khungDanhGiaNgoai = globalThis.document.getElementById('modalDanhGiaNhanh');
  if (embeddedEvaluation && khungDanhGiaNgoai) {
    const capNhatKhungNgoai = () => khungDanhGiaNgoai.classList.toggle('co-hop-thoai-con', Boolean(document.querySelector('.modal.show:not(#feedbackModal)')));
    new window.MutationObserver(capNhatKhungNgoai).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    capNhatKhungNgoai();
  }
  if (globalThis.__nutDangXuLy) globalThis.__nutDangXuLy.theoDoi(document);
  if (globalThis.__oChon) globalThis.__oChon.theoDoi(document);
  const resultLabels = { dat: 'Đậu', rot: 'Trượt' };
  const DIEM_DAU = 8; // Chỉ còn Đậu (từ 8.0) hoặc Trượt (dưới 8.0)
  let storedUser = {}; try { storedUser = JSON.parse(localStorage.getItem('nguoi_dung') || '{}'); } catch { }
  const user = window.appUser || storedUser || {};
  const role = String(user.vai_tro || user.role || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s-]+/g, '_');
  const isManager = ['admin', 'administrator', 'manager', 'quan_ly', 'leader', 'team_leader'].includes(role);
  const isHR = isManager || ['hr', 'recruiter', 'nhan_su', 'nhan_su_tuyen_dung'].includes(role);
  const isInterviewer = ['interviewer', 'interview', 'nguoi_phong_van', 'nguoiphongvan', 'phong_van'].includes(role);
  let feedbacks = [], schedules = [], criteria = [], campaigns = [], selectedCampaignId = 0, deXuatDaChonThuCong = false;
  // Khung iframe không có hàm escape riêng: dùng escapeHTML của trang cha để chặn chèn mã (XSS) từ dữ liệu ứng viên.
  const esc = v => escapeHTML(v);
  const rowsFrom = window.rowsFrom || (v => Array.isArray(v) ? v : v?.data || []);
  const api = window.api || (async (url, options = {}) => {
    const token = localStorage.getItem('token');
    const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(options.headers || {}) } });
    const raw = await response.text(); let data = {}; try { data = raw ? JSON.parse(raw) : {} } catch { throw new Error('Máy chủ trả về dữ liệu không hợp lệ'); }
    if (!response.ok) throw new Error(data.message || 'Yêu cầu không thành công'); return data;
  });
  const label = value => resultLabels[value] || value || '—';
  const suggestionForScore = score => score >= DIEM_DAU ? 'dat' : 'rot';
  const date = value => { if (!value) return ''; const d = new Date(String(value).replace(' ', 'T')); return Number.isNaN(d.getTime()) ? esc(value) : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); };
  function notice(message, type = 'error', id = 'notice') { if (type === 'success' && globalThis.hopThoai) { globalThis.hopThoai.thongBao(message, { loai: 'thanh-cong' }); return; } const el = $(id); el.textContent = message; el.className = 'notice ' + type; el.hidden = false; }
  function clearNotice(id) { const el = $(id); el.hidden = true; el.textContent = ''; }
  // Đánh giá đã lưu chỉ mở ở chế độ xem; bấm "Sửa" mới cho chỉnh ngay trong form.
  let feedbackLocked = false;
  const lockStyle = document.createElement('style');
  lockStyle.textContent = '#feedbackForm.feedback-locked [data-score-id]:disabled,#feedbackForm.feedback-locked #de_xuat:disabled,#feedbackForm.feedback-locked #nhan_xet:disabled{background:#f8fafc;color:#0f172a;-webkit-text-fill-color:#0f172a;opacity:1;cursor:default}';
  document.head.appendChild(lockStyle);
  function setFeedbackLocked(locked) {
    feedbackLocked = Boolean(locked);
    const form = $('feedbackForm');
    form.classList.toggle('feedback-locked', feedbackLocked);
    // Popup ngoài: đang xem phiếu đã lưu → "Kết quả phỏng vấn", đang nhập / sửa → "Đánh giá phỏng vấn".
    if (embeddedEvaluation && !chiGuiEmail && khungDanhGiaNgoai) {
      const tieuDeNgoai = feedbackLocked ? 'Kết quả phỏng vấn' : 'Đánh giá phỏng vấn';
      const chuTieuDe = khungDanhGiaNgoai.querySelector('.modal-danh-gia-nhanh-head strong');
      if (chuTieuDe) chuTieuDe.textContent = tieuDeNgoai;
      khungDanhGiaNgoai.querySelector('[role=dialog]')?.setAttribute('aria-label', tieuDeNgoai);
    }
    for (const el of form.querySelectorAll('[data-score-id], #de_xuat, #nhan_xet')) el.disabled = feedbackLocked;
    // Dùng display vì kiểu .btn đè lên thuộc tính hidden.
    form.querySelector('button[type="submit"]').style.display = feedbackLocked ? 'none' : '';
    $('editFeedback').hidden = !feedbackLocked;
    $('editFeedback').style.display = feedbackLocked ? '' : 'none';
    capNhatNutKetLuan();
    dongBoDeXuat();
  }
  // Sau khi đã lưu đánh giá: hiện nút "Gửi mail kết quả" ngay trong popup đánh giá.
  // Kết quả gửi cho ứng viên lấy theo "Đề xuất" của phiếu đánh giá (không cần bước quyết định riêng).
  function capNhatNutKetLuan() {
    const nutMail = $('btnGuiMailKetQua');
    if (!nutMail) return;
    const id = Number($('phong_van_id').value || 0);
    const g = id ? grouped().find(x => x.phong_van_id === id) : null;
    const coDanhGia = Boolean(g && g.feedbacks.length);
    const hienMail = feedbackLocked && coDanhGia && (isManager || (isHR && Boolean(g.quyet_dinh_cuoi)));
    nutMail.style.display = hienMail ? '' : 'none';
    nutMail.hidden = !hienMail;
    nutMail.disabled = false;
    nutMail.textContent = g?.email_trang_thai === 'da_gui' ? 'Gửi lại mail kết quả' : 'Gửi mail kết quả';
  }
  function moQuyetDinh(id) {
    const g = grouped().find(x => x.phong_van_id === id);
    $('decisionScheduleId').value = id; $('decisionResult').value = g?.quyet_dinh_cuoi || (Number.isFinite(g?.diem_trung_binh) ? suggestionForScore(g.diem_trung_binh) : 'dat'); $('decisionNote').value = g?.ghi_chu_quyet_dinh || '';
    clearNotice('decisionNotice'); openModal('decisionModal');
  }
  // Máy chủ cần có kết quả cuối trước khi soạn mail: lấy theo đề xuất của phiếu đánh giá đang xem.
  async function dongBoKetQuaTheoDeXuat(id) {
    if (!isManager) return;
    const g = grouped().find(x => x.phong_van_id === id);
    const cuaToi = findExistingFeedback(id);
    const diem = Number(cuaToi?.diem_tong ?? g?.diem_trung_binh);
    const deXuat = ['dat', 'rot'].includes($('de_xuat').value) ? $('de_xuat').value
      : ['dat', 'rot'].includes(cuaToi?.de_xuat) ? cuaToi.de_xuat
      : Number.isFinite(diem) ? suggestionForScore(diem) : '';
    if (!deXuat || g?.quyet_dinh_cuoi === deXuat) return;
    await api(`/api/danh-gia/${id}/quyet-dinh`, { method: 'POST', body: JSON.stringify({ ket_qua: deXuat, ghi_chu: g?.ghi_chu_quyet_dinh || '' }) });
    for (const f of feedbacks) if (Number(f.phong_van_id) === id) { f.quyet_dinh_cuoi = deXuat; f.email_trang_thai = 'chua_gui'; }
  }
  // Thẻ "Thư kết quả" bên trái popup email: kết quả, ứng viên, điểm, đợt tuyển dụng.
  function dienTomTatEmail(id, draft) {
    const g = grouped().find(x => x.phong_van_id === Number(id));
    const s = schedules.find(x => Number(x.phong_van_id) === Number(id));
    const ketQua = draft?.label === 'Đậu' || (!draft?.label && g?.quyet_dinh_cuoi === 'dat') ? 'dat' : 'rot';
    const ten = String(draft?.ten_ung_vien || g?.ten_ung_vien || s?.ten_ung_vien || '').trim();
    const diem = Number(g?.diem_trung_binh);
    const coDiem = g?.diem_trung_binh !== null && g?.diem_trung_binh !== undefined && Number.isFinite(diem);
    $('emailDraftTomTat').dataset.ketQua = ketQua;
    $('emailDraftKetQua').textContent = draft?.label || label(ketQua);
    $('emailDraftLoiNhan').textContent = ketQua === 'dat' ? 'Thư chúc mừng ứng viên vượt qua phỏng vấn' : 'Thư cảm ơn ứng viên đã tham gia phỏng vấn';
    $('emailDraftAvatar').textContent = ten.split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase() || 'UV';
    $('emailDraftTen').textContent = ten || '—';
    $('emailDraftEmail').textContent = draft?.to || '';
    $('emailDraftDiem').textContent = coDiem ? diem.toFixed(2) : '—';
    $('emailDraftThanh').style.width = coDiem ? `${Math.max(0, Math.min(100, diem * 10))}%` : '0%';
    $('emailDraftDot').textContent = s?.ten_dot_tuyen || g?.ten_dot_tuyen || '—';
  }
  async function moEmailKetQua(id, nut) {
    if (nut) nut.disabled = true; clearNotice('emailDraftNotice');
    try {
      await dongBoKetQuaTheoDeXuat(id);
      const draft = await api(`/api/danh-gia/${id}/email-ket-qua`);
      $('emailDraftScheduleId').value = String(id); $('emailDraftMode').value = 'decision'; $('emailDraftTo').value = draft.to || ''; $('emailDraftSubject').value = draft.subject || ''; $('emailDraftBody').value = draft.body || '';
      dienTomTatEmail(id, draft);
      openModal('emailDraftModal');
    } catch (err) {
      if (globalThis.hopThoai) globalThis.hopThoai.thongBao(err.message || 'Không tạo được bản nháp email.', { loai: 'canh-bao' }); else notice(err.message || 'Không tạo được bản nháp email.');
    } finally { if (nut) nut.disabled = false; }
  }
  function renderInterviewReadonly(schedule) {
    const box = $('interviewReadonly'); if (!box) return;
    if (!schedule) { box.textContent = 'Chưa chọn lịch phỏng vấn'; return; }
    const mode = String(schedule.hinh_thuc || '').toLowerCase(); const modeLabel = mode === 'online' || mode.includes('truc_tuyen') || mode.includes('trực tuyến') ? 'Trực tuyến (Online)' : mode === 'offline' || mode.includes('truc_tiep') || mode.includes('trực tiếp') ? 'Trực tiếp (Offline)' : (schedule.hinh_thuc || ''); const items = [['Ứng viên', schedule.ten_ung_vien || ''], ['Đợt tuyển dụng', schedule.ten_dot_tuyen || ''], ['Thời gian phỏng vấn', date(schedule.thoi_gian)], ['Hình thức phỏng vấn', modeLabel], ['Địa điểm / Link phỏng vấn', schedule.dia_diem || '']];
    // Thẻ tóm tắt: ứng viên + đợt tuyển ở trên, thời gian / hình thức / địa điểm dạng nhãn thông tin.
    const ten = String(schedule.ten_ung_vien || '').trim();
    const chuCai = ten.split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase() || 'UV';
    const diaDiem = String(schedule.dia_diem || '').trim();
    const laLink = /^https?:\/\//i.test(diaDiem);
    const icon = d => `<svg class="pv-icon" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const thongTin = [
      [icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'), 'Thời gian', esc(date(schedule.thoi_gian)) || '—'],
      [icon(mode === 'online' || modeLabel.startsWith('Trực tuyến') ? '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3"/>' : '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>'), 'Hình thức', esc(modeLabel) || '—'],
      [icon('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'), laLink ? 'Link phỏng vấn' : (mode === 'online' || modeLabel.startsWith('Trực tuyến') ? 'Địa điểm / Link phỏng vấn' : 'Địa điểm'), diaDiem ? (laLink ? `<a href="${esc(diaDiem)}" target="_blank" rel="noopener">${esc(diaDiem)}</a>` : esc(diaDiem)) : '<span class="pv-trong">Chưa có</span>'],
      [icon('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>'), 'Người phỏng vấn', String(schedule.ten_nguoi_phong_van || '').trim() ? esc(String(schedule.ten_nguoi_phong_van).trim()) : '<span class="pv-trong">Chưa phân công</span>'],
    ];
    box.innerHTML = `<div class="pv-tom-tat">
      <div class="pv-ung-vien"><span class="pv-avatar">${esc(chuCai)}</span><div><strong>${esc(ten) || '—'}</strong><small>${esc(schedule.ten_dot_tuyen || '')}</small></div></div>
      <dl class="pv-thong-tin">${thongTin.map(([ic, k, v]) => `<div><dt>${ic}${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
    </div>`;
  }
  function openModal(id) { $(id).classList.add('show'); $(id).setAttribute('aria-hidden', 'false'); }
  function closeModal(id) { $(id).classList.remove('show'); $(id).setAttribute('aria-hidden', 'true'); if (embeddedEvaluation && (id === 'feedbackModal' || (chiGuiEmail && id === 'emailDraftModal')) && window.parent !== window) postToParent({ type: 'tuyendung-ai-close-evaluation' }); }
  function grouped() {
    const map = new Map();
    for (const f of feedbacks) { const id = Number(f.phong_van_id); if (!map.has(id)) map.set(id, { ...f, phong_van_id: id, feedbacks: [] }); const g = map.get(id); g.feedbacks.push(f); g.ten_ung_vien = g.ten_ung_vien || f.ten_ung_vien; g.quyet_dinh_cuoi = g.quyet_dinh_cuoi || f.quyet_dinh_cuoi; g.ghi_chu_quyet_dinh = g.ghi_chu_quyet_dinh || f.ghi_chu_quyet_dinh; g.email_trang_thai = g.email_trang_thai || f.email_trang_thai; g.email_da_gui_luc = g.email_da_gui_luc || f.email_da_gui_luc; }
    return [...map.values()].map(g => { const scores = g.feedbacks.map(f => Number(f.diem_tong)).filter(Number.isFinite); g.diem_trung_binh = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null; g.ten_nguoi_danh_gia_tong = g.feedbacks.map(f => f.ten_nguoi_danh_gia || ('Tài khoản #' + f.nguoi_danh_gia_id)).join(', '); g.de_xuat_tong = g.diem_trung_binh === null ? [] : [suggestionForScore(Math.round(g.diem_trung_binh * 100) / 100)]; return g; });
  }
  function render() {
    const q = $('q').value.trim().toLocaleLowerCase('vi'), proposal = $('locDeXuat').value, decision = $('locQuyetDinh').value;
    const all = grouped();
    const data = all.filter(g => {
      const text = [g.ten_ung_vien, g.email_ung_vien, g.ten_nguoi_danh_gia_tong].join(' ').toLocaleLowerCase('vi');
      return (!q || text.includes(q)) && (!proposal || g.de_xuat_tong.includes(proposal)) && (!decision || (decision === 'chua' ? !g.quyet_dinh_cuoi : g.quyet_dinh_cuoi === decision));
    });
    $('rows').innerHTML = data.map(g => {
      const suggestions = g.de_xuat_tong.map(v => `<span class="badge ${v === 'dat' ? 'green' : v === 'rot' ? 'red' : 'amber'}">${esc(label(v))}</span>`).join(' ');
      const decisionBadge = g.quyet_dinh_cuoi ? `<span class="badge ${g.quyet_dinh_cuoi === 'dat' ? 'green' : g.quyet_dinh_cuoi === 'rot' ? 'red' : 'amber'}">${esc(label(g.quyet_dinh_cuoi))}</span>` : '<span class="badge">Chưa quyết định</span>';
      const emailBadge = g.email_trang_thai === 'da_gui' ? `<span class="badge green">Đã gửi</span><div class="muted">${esc(date(g.email_da_gui_luc))}</div>` : g.email_trang_thai === 'loi' ? '<span class="badge red">Gửi lỗi</span>' : '<span class="badge">Chưa gửi</span>';
      const actions = [];
      if (isInterviewer || isManager) actions.push(`<button class="btn mini" data-feedback="${g.phong_van_id}">Feedback</button>`);
      if (isManager) actions.push(`<button class="btn mini" data-decision="${g.phong_van_id}">Quyết định</button>`);
      if (isHR && g.quyet_dinh_cuoi) actions.push(`<button class="btn mini primary" data-email="${g.phong_van_id}">${g.email_trang_thai === 'da_gui' ? 'Gửi lại email' : 'Gửi kết quả'}</button>`);
      return `<tr><td><div class="candidate">${esc(g.ten_ung_vien || ('Ứng viên #' + g.ung_vien_id))}</div><div class="muted">Lịch #${g.phong_van_id}</div><div class="muted">${g.feedbacks.length} lượt đánh giá</div></td><td>${esc(g.ten_nguoi_danh_gia_tong || '—')}</td><td><strong>${g.diem_trung_binh === null ? '—' : g.diem_trung_binh.toFixed(2) + '/10'}</strong>${g.feedbacks.length ? `<div class="muted">${g.feedbacks.map(f => esc((f.ten_nguoi_danh_gia || 'Người đánh giá') + ': ' + Number(f.diem_tong).toFixed(1))).join('<br>')}</div>` : ''}</td><td>${suggestions || '—'}</td><td>${decisionBadge}${g.ghi_chu_quyet_dinh ? `<div class="muted">${esc(g.ghi_chu_quyet_dinh)}</div>` : ''}</td><td>${emailBadge}</td><td><div class="row-actions">${actions.join('') || '—'}</div></td></tr>`;
    }).join('');
    $('empty').hidden = data.length > 0;
    $('statFeedback').textContent = feedbacks.length;
    $('statSchedules').textContent = all.length;
    $('statPending').textContent = all.filter(g => !g.quyet_dinh_cuoi).length;
    $('statSent').textContent = all.filter(g => g.email_trang_thai === 'da_gui').length;
  }
  function renderCriteria() {
    $('criteriaList').innerHTML = criteria.filter(c => Number(c.dang_dung) !== 0).map(c => `<div class="criteria-item"><b>${esc(c.ten)}</b><span class="criteria-status">Đang áp dụng</span><p class="criteria-desc">${esc(c.mo_ta || 'Tiêu chí đánh giá phỏng vấn')}</p><span>Trọng số ${Number(c.trong_so)}% · Tối đa ${Number(c.diem_toi_da)}/10</span></div>`).join('') || '<p class="muted">Chưa có tiêu chí.</p>';
    const activeCriteria = criteria.filter(c => Number(c.dang_dung) !== 0); const total = activeCriteria.reduce((sum, c) => sum + Number(c.trong_so || 0), 0);
    $('criteriaSummary').innerHTML = `<span class="summary-chip"><strong>${activeCriteria.length}</strong> tiêu chí đang dùng</span><span class="summary-chip"><strong>${Number(total.toFixed(2))}%</strong> tổng trọng số</span>`;
    $('btnCriteria').hidden = !isManager;
    $('scoreFields').innerHTML = criteria.filter(c => Number(c.dang_dung) !== 0).map(c => `<div class="score-field"><div class="score-field-head"><label for="score_${c.id}">${esc(c.ten)} <em>*</em></label><span class="score-weight">${Number(c.trong_so)}%</span></div><small>${esc(c.mo_ta || 'Tiêu chí đánh giá')}</small><div class="score-row"><input id="score_${c.id}" data-score-id="${c.id}" type="number" min="0" max="${Number(c.diem_toi_da)}" step="any" value="" placeholder="" aria-label="Điểm ${esc(c.ten)} (0 – ${Number(c.diem_toi_da)})" required><span class="score-max">/${Number(c.diem_toi_da)}</span><span class="score-buoc"><button type="button" data-buoc-diem="1" tabindex="-1" aria-label="Tăng 1 điểm"></button><button type="button" data-buoc-diem="-1" tabindex="-1" aria-label="Giảm 1 điểm"></button></span></div></div>`).join('');
    let totalBox = $('interviewScoreTotal');
    if (!totalBox) { totalBox = document.createElement('div'); totalBox.id = 'interviewScoreTotal'; totalBox.className = 'interview-score-total'; $('scoreFields').insertAdjacentElement('afterend', totalBox); }
    updateInterviewScore();
    setFeedbackLocked(feedbackLocked);
  }
  function updateInterviewScore() {
    const active = criteria.filter(c => Number(c.dang_dung) !== 0);
    const activeWeightTotal = active.reduce((sum, c) => sum + (Number(c.trong_so) || 0), 0);
    let weighted = 0, complete = active.length > 0;
    for (const c of active) {
      const input = document.querySelector(`[data-score-id="${c.id}"]`);
      const raw = input?.value?.trim() ?? '';
      const weight = Number(c.trong_so) || 0, max = Number(c.diem_toi_da) || 10;
      if (raw === '' || !Number.isFinite(Number(raw))) { complete = false; continue; }
      const score = Number(raw);
      if (score < 0 || score > max) { complete = false; continue; }
      weighted += (score / max) * 10 * weight;
    }
    const total = activeWeightTotal ? Math.round(weighted / activeWeightTotal * 100) / 100 : null;
    const box = $('interviewScoreTotal');
    if (box) {
      const muc = total === null ? 'chua' : total >= DIEM_DAU ? 'dat' : 'rot';
      box.className = `interview-score-total pv-ket-qua pv-ket-qua-${complete ? muc : 'chua'}`;
      // Thanh điểm có vạch mốc đậu (8.0); không còn nhãn "Đạt mốc / Dưới mốc" bên phải.
      box.innerHTML = `<div class="pv-ket-qua-so"><span>${!complete && total !== null ? 'Điểm tạm tính' : 'Điểm phỏng vấn'}</span><strong>${total === null ? '—' : total.toFixed(2)}<small>/10</small></strong></div>
        <div class="pv-ket-qua-thanh-khung"><div class="pv-ket-qua-thanh"><i style="width:${total === null ? 0 : Math.min(100, total * 10)}%"></i><b class="pv-moc" style="left:${DIEM_DAU * 10}%" aria-hidden="true"></b></div><div class="pv-ket-qua-truc" aria-hidden="true"><span>0</span><span class="pv-moc-chu" style="left:${DIEM_DAU * 10}%">Mốc đậu ${DIEM_DAU.toFixed(1)}</span><span>10</span></div></div>`;
    }
    if (!deXuatDaChonThuCong) {
      $('de_xuat').value = complete && total !== null
        ? suggestionForScore(total)
        : '';
    }
    $('de_xuat').classList.toggle('is-placeholder', !$('de_xuat').value);
    dongBoDeXuat();
  }
  // Hai thẻ "Đậu" / "Trượt" thay cho ô chọn: luôn khớp với giá trị và trạng thái khóa của #de_xuat.
  function dongBoDeXuat() {
    const chon = $('de_xuat');
    if (!chon) return;
    document.querySelectorAll('[data-de-xuat]').forEach(nut => {
      const dangChon = chon.value === nut.dataset.deXuat;
      nut.classList.toggle('is-active', dangChon);
      nut.setAttribute('aria-checked', String(dangChon));
      nut.disabled = chon.disabled;
    });
  }
  function findExistingFeedback(scheduleId) {
    const matches = feedbacks.filter(f => Number(f.phong_van_id) === Number(scheduleId));
    const cuaToi = matches.find(f => Number(f.nguoi_danh_gia_id) === Number(user.id));
    // Người phỏng vấn chỉ xem/sửa phiếu của chính mình; quản lý/HR xem được phiếu đã có.
    if (cuaToi || (isInterviewer && !isHR)) return cuaToi || null;
    return matches[0] || null;
  }
  function restoreFeedback(existing) {
    setFeedbackLocked(Boolean(existing));
    if (!existing) return;
    const saved = existing.diem_json && typeof existing.diem_json === 'object' ? existing.diem_json : {};
    for (const input of document.querySelectorAll('[data-score-id]')) {
      const item = saved[input.dataset.scoreId];
      const value = item && typeof item === 'object' ? item.diem : item;
      input.value = value === undefined || value === null ? '' : String(value);
    }
    $('nhan_xet').value = existing.nhan_xet || '';
    if (['dat', 'rot'].includes(existing.de_xuat)) {
      $('de_xuat').value = existing.de_xuat;
      deXuatDaChonThuCong = true;
    }
    updateInterviewScore();
  }
  function criterionRow(c = {}) {
    const active = c.active !== false && Number(c.dang_dung) !== 0;
    return `<div class="criteria-editor-row ${active ? '' : 'inactive'}" data-criterion-row data-id="${c.id || ''}" data-active="${active ? '1' : '0'}"><div class="criterion-main"><input data-criterion-name maxlength="150" placeholder="Tên tiêu chí, ví dụ: Giao tiếp" value="${esc(c.ten || '')}" ${active ? 'required' : ''}><textarea data-criterion-desc maxlength="500" rows="2" placeholder="Mô tả cách đánh giá">${esc(c.mo_ta || '')}</textarea></div><div class="field"><label>Trọng số (%)</label><input data-criterion-weight type="number" min="0.1" max="100" step="0.1" value="${Number(c.trong_so ?? 10)}" ${active ? 'required' : ''}></div><div class="field"><label>Điểm tối đa</label><input data-criterion-max type="number" min="0.1" max="10" step="0.1" value="${Number(c.diem_toi_da ?? 10)}" ${active ? 'required' : ''}></div><div class="criterion-state"><span class="state-label">${active ? 'Đang dùng' : 'Ngừng dùng'}</span><button type="button" class="btn mini" data-toggle-criterion>${active ? 'Ngừng dùng' : 'Khôi phục'}</button></div></div>`;
  }
  function renderCriteriaEditor() {
    $('criteriaEditorList').innerHTML = criteria.map(c => criterionRow(c)).join('');
    updateWeightTotal();
  }
  function updateWeightTotal() {
    const total = [...document.querySelectorAll('[data-criterion-row]')].filter(row => row.dataset.active === '1').reduce((sum, row) => sum + Number(row.querySelector('[data-criterion-weight]').value || 0), 0);
    $('criteriaWeightTotal').textContent = `Tổng trọng số tiêu chí đang dùng: ${Number(total.toFixed(2))}%`;
    $('criteriaWeightTotal').style.color = Math.abs(total - 100) < 0.001 ? '#087443' : '#b42318';
  }
  function campaignOptions() {
    campaigns = campaigns.map(c => ({ id: Number(c.id), name: c.ten || c.name || ('Đợt tuyển dụng #' + c.id) }));
    const options = '<option value="">-- Chọn đợt tuyển dụng --</option>' + campaigns.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    for (const id of ['criteriaCampaign', 'editorCampaign']) { const el = $(id); if (!el) continue; const old = el.value; el.innerHTML = options; el.value = campaigns.some(c => String(c.id) === String(old)) ? old : (campaigns.some(c => c.id === selectedCampaignId) ? String(selectedCampaignId) : (campaigns[0] ? String(campaigns[0].id) : '')); }
    selectedCampaignId = Number($('criteriaCampaign')?.value || $('editorCampaign')?.value || 0);
    return campaigns;
  }
  async function loadCriteria(campaignId) {
    selectedCampaignId = Number(campaignId || 0);
    if (!selectedCampaignId) { criteria = []; renderCriteria(); return; }
    criteria = rowsFrom(await api('/api/danh-gia/tieu-chi?dot_tuyen_id=' + selectedCampaignId)).map(c => ({ ...c, diem_toi_da: Number(c.diem_toi_da) === 9.6 ? 10 : c.diem_toi_da }));
    renderCriteria();
  }
  async function load() {
    clearNotice('notice');
    try {
      const values = await Promise.all([api('/api/danh-gia'), api('/api/danh-gia/lich'), api('/api/danh-gia/dot-tuyen')]); feedbacks = rowsFrom(values[0]); schedules = rowsFrom(values[1]); campaigns = rowsFrom(values[2]);
      const requestedScheduleId = Number(window.__scorecardScheduleId || new URLSearchParams(window.location.search).get('phong_van_id') || 0);
      const select = $('phong_van_id'), old = select.value; select.innerHTML = '<option value="">-- Chọn lịch phỏng vấn --</option>' + schedules.map(s => `<option value="${s.phong_van_id}">${esc(s.ten_ung_vien || ('Ứng viên #' + s.ung_vien_id))} · ${esc(s.ten_dot_tuyen || 'Đợt tuyển dụng')} · ${esc(date(s.thoi_gian))} · #${s.phong_van_id}</option>`).join('');
      if (requestedScheduleId && schedules.some(s => Number(s.phong_van_id) === requestedScheduleId)) select.value = String(requestedScheduleId);
      else if (old) select.value = old;
      const selectedSchedule = schedules.find(s => Number(s.phong_van_id) === Number(select.value));
      if (selectedSchedule) renderInterviewReadonly(selectedSchedule);
      else if (!requestedScheduleId) renderInterviewReadonly(null);
      campaignOptions(); await loadCriteria(selectedCampaignId); render();
      if (requestedScheduleId) {
        $('feedbackForm').reset(); deXuatDaChonThuCong = false; clearNotice('formNotice');
        let selectedSchedule = schedules.find(s => Number(s.phong_van_id) === requestedScheduleId);
        if (!selectedSchedule) {
          const response = await api(`/api/phong-van/${requestedScheduleId}`);
          const schedule = response?.data || response?.lich || response;
          if (!schedule || Number(schedule.id || schedule.phong_van_id) !== requestedScheduleId) {
            throw new Error('Không tìm thấy lịch phỏng vấn được chọn.');
          }
          selectedSchedule = { ...schedule, phong_van_id: requestedScheduleId };
          schedules.push(selectedSchedule);
          const option = document.createElement('option');
          option.value = String(requestedScheduleId);
          option.textContent = `${selectedSchedule.ten_ung_vien || ('Ứng viên #' + selectedSchedule.ung_vien_id)} · ${selectedSchedule.ten_dot_tuyen || 'Đợt tuyển dụng'} · ${date(selectedSchedule.thoi_gian)} · #${requestedScheduleId}`;
          select.add(option);
        }
        $('phong_van_id').value = String(requestedScheduleId);
        renderInterviewReadonly(selectedSchedule);
        await loadCriteria(selectedSchedule.dot_tuyen_id);
        restoreFeedback(findExistingFeedback(requestedScheduleId));
        if (!chiGuiEmail) openModal('feedbackModal');
        else if (!daMoEmailRieng) {
          daMoEmailRieng = true;
          await moEmailKetQua(requestedScheduleId);
          // Không tạo được bản nháp (đã báo lỗi): đóng popup thay vì để khung trống.
          if (!$('emailDraftModal').classList.contains('show') && window.parent !== window) postToParent({ type: 'tuyendung-ai-close-evaluation' });
        }
      }
    } catch (e) {
      const interviewInfo = $('interviewReadonly');
      if (interviewInfo?.querySelector('.gd-dang-tai')) {
        interviewInfo.textContent = 'Không tải được thông tin lịch phỏng vấn.';
      }
      notice(e.message || 'Không tải được dữ liệu.');
    }
  }
  $('btnTao').hidden = !(isInterviewer || isManager);
  $('btnTao').addEventListener('click', () => { if (!schedules.length) { notice('Không có lịch phỏng vấn khả dụng để đánh giá.'); return; } $('feedbackForm').reset(); deXuatDaChonThuCong = false; clearNotice('formNotice'); setFeedbackLocked(false); renderInterviewReadonly(schedules.find(s => Number(s.phong_van_id) === Number($('phong_van_id').value))); renderCriteria(); openModal('feedbackModal'); });
  $('phong_van_id').addEventListener('change', async () => { const schedule = schedules.find(s => Number(s.phong_van_id) === Number($('phong_van_id').value)); renderInterviewReadonly(schedule); if (schedule) try { await loadCriteria(schedule.dot_tuyen_id); } catch (err) { notice(err.message || 'Không tải được tiêu chí của đợt tuyển dụng.', 'error', 'formNotice'); } });
  $('criteriaCampaign').addEventListener('change', async () => { selectedCampaignId = Number($('criteriaCampaign').value || 0); $('editorCampaign').value = String(selectedCampaignId || ''); try { await loadCriteria(selectedCampaignId); } catch (err) { notice(err.message || 'Không tải được tiêu chí.'); } });
  $('editorCampaign').addEventListener('change', async () => { selectedCampaignId = Number($('editorCampaign').value || 0); $('criteriaCampaign').value = String(selectedCampaignId || ''); try { await loadCriteria(selectedCampaignId); renderCriteriaEditor(); } catch (err) { notice(err.message || 'Không tải được tiêu chí.', 'error', 'criteriaNotice'); } });
  $('q').addEventListener('input', render); $('locDeXuat').addEventListener('change', render); $('locQuyetDinh').addEventListener('change', render);
  document.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.close)));
  document.querySelectorAll('.modal').forEach(modal => modal.addEventListener('click', e => { if (e.target === modal) closeModal(modal.id) }));
  $('feedbackForm').addEventListener('input', e => {
    if (e.target.matches('[data-score-id]')) {
      deXuatDaChonThuCong = false;
      updateInterviewScore();
    }
  });
  // Mũi tên tăng / giảm 1 điểm cạnh ô điểm (giữ trong khoảng 0 – điểm tối đa).
  $('feedbackForm').addEventListener('click', e => {
    const nut = e.target.closest('[data-buoc-diem]');
    if (!nut) return;
    e.preventDefault();
    const input = nut.closest('.score-row')?.querySelector('[data-score-id]');
    if (!input || input.disabled) return;
    const max = Number(input.max) || 10;
    const hienTai = input.value.trim() === '' ? null : Number(input.value);
    let moi = hienTai === null || !Number.isFinite(hienTai)
      ? (Number(nut.dataset.buocDiem) > 0 ? 1 : 0)
      : hienTai + Number(nut.dataset.buocDiem);
    moi = Math.min(max, Math.max(0, Math.round(moi * 100) / 100));
    input.value = String(moi);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus({ preventScroll: true });
  });
  $('editFeedback').addEventListener('click', () => { setFeedbackLocked(false); document.querySelector('[data-score-id]')?.focus(); });
  $('feedbackForm').addEventListener('click', e => {
    const nut = e.target.closest('[data-de-xuat]');
    if (!nut || feedbackLocked || $('de_xuat').disabled) return;
    $('de_xuat').value = nut.dataset.deXuat;
    $('de_xuat').dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  $('de_xuat').addEventListener('change', () => {
    deXuatDaChonThuCong = Boolean($('de_xuat').value);
    $('de_xuat').classList.toggle('is-placeholder', !$('de_xuat').value);
    dongBoDeXuat();
  });
  $('feedbackForm').addEventListener('submit', async e => { e.preventDefault(); clearNotice('formNotice'); const scores = {}; for (const input of document.querySelectorAll('[data-score-id]')) { const raw = input.value.trim(), score = Number(raw); if (raw === '' || !Number.isFinite(score) || score < Number(input.min) || score > Number(input.max)) { notice('Vui lòng nhập điểm cho tất cả tiêu chí trong khoảng 0–' + input.max + '.', 'error', 'formNotice'); input.focus(); return; } scores[input.dataset.scoreId] = score; } const body = { phong_van_id: Number($('phong_van_id').value), diem: scores, de_xuat: $('de_xuat').value, nhan_xet: $('nhan_xet').value.trim() }; try { const saveBtn = $('feedbackForm').querySelector('button[type="submit"]'); saveBtn.disabled = true; const r = await api('/api/danh-gia', { method: 'POST', body: JSON.stringify(body) }); setFeedbackLocked(true); if (embeddedEvaluation && window.parent !== window) { const savedSchedule = schedules.find(s => Number(s.phong_van_id) === body.phong_van_id); postToParent({ type: 'tuyendung-ai-feedback-saved', phong_van_id: body.phong_van_id, ten_ung_vien: savedSchedule?.ten_ung_vien || '' }); } await load(); saveBtn.disabled = false; } catch (err) { notice(err.message || 'Không lưu được đánh giá.', 'error', 'formNotice'); $('feedbackForm').querySelector('button[type="submit"]').disabled = false; } });
  $('emailDraftForm').addEventListener('submit', async e => {
    e.preventDefault(); clearNotice('emailDraftNotice');
    const id = Number($('emailDraftScheduleId').value), subject = $('emailDraftSubject').value.trim(), body = $('emailDraftBody').value.trim(), btn = $('confirmSendDraft');
    if (!subject || !body) { notice('Vui lòng nhập tiêu đề và nội dung email.', 'error', 'emailDraftNotice'); return; }
    btn.disabled = true; btn.textContent = 'Đang gửi…';
    try { const r = await api(`/api/danh-gia/${id}/gui-ket-qua`, { method: 'POST', body: JSON.stringify({ subject, body }) }); closeModal('emailDraftModal'); notice(r.message || 'Đã gửi mail kết quả.', 'success', 'formNotice'); await load(); }
    catch (err) { notice(err.message || 'Gửi mail kết quả thất bại.', 'error', 'emailDraftNotice'); }
    finally { btn.disabled = false; btn.textContent = 'Gửi email'; }
  });
  $('rows').addEventListener('click', async e => {
    const feedbackBtn = e.target.closest('[data-feedback]'); const decisionBtn = e.target.closest('[data-decision]'); const emailBtn = e.target.closest('[data-email]');
    if (feedbackBtn) { $('feedbackForm').reset(); deXuatDaChonThuCong = false; clearNotice('formNotice'); $('phong_van_id').value = feedbackBtn.dataset.feedback; const selectedSchedule = schedules.find(s => Number(s.phong_van_id) === Number(feedbackBtn.dataset.feedback)); renderInterviewReadonly(selectedSchedule); if (selectedSchedule) await loadCriteria(selectedSchedule.dot_tuyen_id); restoreFeedback(findExistingFeedback(feedbackBtn.dataset.feedback)); updateInterviewScore(); openModal('feedbackModal'); return; }
    if (decisionBtn) { moQuyetDinh(Number(decisionBtn.dataset.decision)); return; }
    if (emailBtn) { const id = Number(emailBtn.dataset.email); emailBtn.disabled = true; clearNotice('emailDraftNotice'); try { const draft = await api(`/api/danh-gia/${id}/email-ket-qua`); $('emailDraftScheduleId').value = String(id); $('emailDraftMode').value = 'decision'; $('emailDraftTo').value = draft.to || ''; $('emailDraftSubject').value = draft.subject || ''; $('emailDraftBody').value = draft.body || ''; dienTomTatEmail(id, draft); openModal('emailDraftModal'); } catch (err) { notice(err.message || 'Không tạo được bản nháp email.'); emailBtn.disabled = false; } }
  });
  $('btnGuiMailKetQua')?.addEventListener('click', e => { const id = Number($('phong_van_id').value || 0); if (id) moEmailKetQua(id, e.currentTarget); });
  $('decisionForm').addEventListener('submit', async e => { e.preventDefault(); clearNotice('decisionNotice'); const id = Number($('decisionScheduleId').value); try { const r = await api(`/api/danh-gia/${id}/quyet-dinh`, { method: 'POST', body: JSON.stringify({ ket_qua: $('decisionResult').value, ghi_chu: $('decisionNote').value.trim() }) }); closeModal('decisionModal'); notice(r.message || 'Đã lưu quyết định.', 'success'); await load(); } catch (err) { notice(err.message || 'Không lưu được quyết định.', 'error', 'decisionNotice'); } });
  $('btnCriteria').addEventListener('click', () => { if (!isManager) return; if (!selectedCampaignId) { notice('Hãy chọn đợt tuyển dụng trước khi chỉnh sửa tiêu chí.'); return; } clearNotice('criteriaNotice'); $('editorCampaign').value = String(selectedCampaignId); renderCriteriaEditor(); openModal('criteriaModal'); });
  $('btnAddCriterion').addEventListener('click', () => { $('criteriaEditorList').insertAdjacentHTML('beforeend', criterionRow({ ten: '', mo_ta: '', trong_so: 10, diem_toi_da: 10, active: true })); updateWeightTotal(); });
  $('criteriaEditorList').addEventListener('input', e => { if (e.target.matches('[data-criterion-weight]')) updateWeightTotal(); });
  $('criteriaEditorList').addEventListener('click', e => {
    const toggle = e.target.closest('[data-toggle-criterion]'); if (!toggle) return;
    const row = toggle.closest('[data-criterion-row]'); row.dataset.active = row.dataset.active === '1' ? '0' : '1';
    row.classList.toggle('inactive', row.dataset.active !== '1'); row.querySelector('.state-label').textContent = row.dataset.active === '1' ? 'Đang dùng' : 'Ngừng dùng'; toggle.textContent = row.dataset.active === '1' ? 'Ngừng dùng' : 'Khôi phục';
    row.querySelectorAll('[data-criterion-name],[data-criterion-weight],[data-criterion-max]').forEach(input => { input.required = row.dataset.active === '1'; }); updateWeightTotal();
  });
  $('criteriaForm').addEventListener('submit', async e => {
    e.preventDefault(); clearNotice('criteriaNotice');
    const rows = [...document.querySelectorAll('[data-criterion-row]')];
    const active = rows.filter(row => row.dataset.active === '1');
    if (!active.length) { notice('Cần có ít nhất một tiêu chí đang sử dụng.', 'error', 'criteriaNotice'); return; }
    const total = active.reduce((sum, row) => sum + Number(row.querySelector('[data-criterion-weight]').value || 0), 0);
    if (Math.abs(total - 100) > 0.001) { notice(`Tổng trọng số hiện là ${Number(total.toFixed(2))}%. Hãy điều chỉnh để tổng bằng 100%.`, 'error', 'criteriaNotice'); return; }
    for (const row of active) { const name = row.querySelector('[data-criterion-name]').value.trim(), weight = Number(row.querySelector('[data-criterion-weight]').value), max = Number(row.querySelector('[data-criterion-max]').value); if (!name || !Number.isFinite(weight) || weight <= 0 || weight > 100 || !Number.isFinite(max) || max <= 0 || max > 10) { notice('Kiểm tra lại tên tiêu chí, trọng số (0–100%) và điểm tối đa (0–10).', 'error', 'criteriaNotice'); return; } }
    const submit = e.submitter; if (submit) submit.disabled = true;
    try {
      for (const row of rows) {
        const id = Number(row.dataset.id || 0), activeNow = row.dataset.active === '1';
        if (!activeNow) { if (id) await api('/api/danh-gia/tieu-chi/' + id + '?dot_tuyen_id=' + selectedCampaignId, { method: 'DELETE' }); continue; }
        const body = { dot_tuyen_id: selectedCampaignId, ten: row.querySelector('[data-criterion-name]').value.trim(), mo_ta: row.querySelector('[data-criterion-desc]').value.trim(), trong_so: Number(row.querySelector('[data-criterion-weight]').value), diem_toi_da: Number(row.querySelector('[data-criterion-max]').value) };
        await api(id ? '/api/danh-gia/tieu-chi/' + id : '/api/danh-gia/tieu-chi', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
      }
      closeModal('criteriaModal'); notice('Đã lưu cấu hình scorecard.', 'success'); await load();
    } catch (err) { notice(err.message || 'Không lưu được cấu hình tiêu chí.', 'error', 'criteriaNotice'); }
    finally { if (submit) submit.disabled = false; }
  });
  if (!localStorage.getItem('token') && !window.appToken) { notice('Chưa tìm thấy phiên đăng nhập. Vui lòng đăng nhập lại.'); } else load();

};

/* ================= Xuất báo cáo đợt tuyển dụng ra file PDF (nút "⇩ Xuất PDF") ================= */
// Dùng chung biến/hàm với dot-tuyen.js (nạp trước dot-tuyen.js).

// Ô chưa có thông tin trong bảng ứng viên của báo cáo (chưa có SĐT / email, chưa phân tích, chưa hẹn): để trống.
const BAO_CAO_O_TRONG = "";

function baoCaoNgay(value) {
  if (!value) return "Chưa cập nhật";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
}

function baoCaoDiem(candidate) {
  const values = [candidate.diem_ai, candidate.diem_ghi_de, candidate.phan_tich?.score?.tong,
  candidate.phan_tich?.score?.total, candidate.phan_tich?.diem_phu_hop, candidate.phan_tich?.diem];
  const raw = values.find((value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)));
  return raw === undefined ? BAO_CAO_O_TRONG : `${Math.round(Number(raw) * 10) / 10}/100`;
}

// Trạng thái ứng viên trong báo cáo: giống cột "Trạng thái" ở danh sách CV trên web (Đã tuyển / Đã từ chối /
// Đã phỏng vấn); chưa có kết quả thì theo lịch phỏng vấn: còn lịch là "Đã hẹn", lịch đã hủy hoặc chưa có lịch là "Chưa hẹn".
function baoCaoTrangThai(candidate) {
  const trangThai = String(candidate.trang_thai || "").toLowerCase();
  if (["tu_choi", "tu-choi", "rejected"].includes(trangThai)) return "Đã từ chối";
  if (["da_tuyen", "hired"].includes(trangThai)) return "Đã tuyển";
  if (["da_phong_van", "da_phong_van_xong", "interviewed"].includes(trangThai)) return "Đã phỏng vấn";
  const lich = candidate.bao_cao_lich_pv;
  return lich?.trang_thai === "Đã hẹn" || [true, 1, "1", "true"].includes(candidate.co_lich_phong_van) ? "Đã hẹn" : "Chưa hẹn";
}

function baoCaoSoDienThoai(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return BAO_CAO_O_TRONG;
  const digits = raw.replace(/\D/g, "");
  // Định dạng số di động Việt Nam 10 chữ số: 0xxx.xxx.xxx.
  if (digits.length === 10 && digits.startsWith("0")) return `${digits.slice(0, 4)}.${digits.slice(4, 7)}.${digits.slice(7)}`;
  return raw;
}

async function layDuLieuBaoCao(item) {
  const dot = item?.dot || item;
  if (!dot?.id) throw new Error("Không xác định được đợt tuyển dụng cần xuất báo cáo.");
  let result;
  try {
    result = await api(`${API}/cv/review/candidates?dot_tuyen_id=${encodeURIComponent(dot.id)}`);
  } catch (_) {
    result = await api(`${API}/ung-vien?dot_tuyen_id=${encodeURIComponent(dot.id)}`);
  }
  const candidates = (Array.isArray(result) ? result : (result?.data || [])).slice();
  // Lấy lịch phỏng vấn để báo cáo phân biệt lịch đã hẹn và lịch đã hủy.
  try {
    const scheduleResult = await api(`${API}/phong-van`);
    const schedules = Array.isArray(scheduleResult) ? scheduleResult : (scheduleResult?.data || []);
    candidates.forEach((candidate) => {
      const candidateSchedules = schedules.filter((schedule) =>
        Number(schedule.ung_vien_id) === Number(candidate.id) &&
        (!schedule.dot_tuyen_id || Number(schedule.dot_tuyen_id) === Number(dot.id))
      ).sort((a, b) => String(b.thoi_gian || b.thoi_gian_phong_van || b.created_at || b.ngay_tao || "")
        .localeCompare(String(a.thoi_gian || a.thoi_gian_phong_van || a.created_at || a.ngay_tao || "")));
      const active = candidateSchedules.find((schedule) => !["huy", "da_huy", "cancelled", "canceled"].includes(String(schedule.trang_thai || "").toLowerCase()));
      const latest = active || candidateSchedules[0] || null;
      candidate.bao_cao_lich_pv = latest ? {
        trang_thai: ["huy", "da_huy", "cancelled", "canceled"].includes(String(latest.trang_thai || "").toLowerCase()) ? "Đã hủy" : "Đã hẹn",
        thoi_gian: latest.thoi_gian || latest.thoi_gian_phong_van || latest.bat_dau || latest.ngay_phong_van || candidate.thoi_gian_phong_van || ""
      } : null;
    });
  } catch (_) {
    candidates.forEach((candidate) => {
      candidate.bao_cao_lich_pv = candidate.thoi_gian_phong_van
        ? { trang_thai: [true, 1, "1", "true"].includes(candidate.co_lich_phong_van) ? "Đã hẹn" : "Chưa hẹn", thoi_gian: candidate.thoi_gian_phong_van }
        : null;
    });
  }
  const score = (candidate) => {
    const value = [candidate.diem_ai, candidate.diem_ghi_de, candidate.phan_tich?.score?.tong,
    candidate.phan_tich?.score?.total, candidate.phan_tich?.diem_phu_hop, candidate.phan_tich?.diem]
      .find((entry) => entry !== null && entry !== undefined && entry !== "" && Number.isFinite(Number(entry)));
    return value === undefined ? -1 : Number(value);
  };
  candidates.sort((a, b) => score(b) - score(a));
  const jds = Array.isArray(item?.jds) ? item.jds : (item?.jd ? [item.jd] : (Array.isArray(dot.jds) ? dot.jds : (dot.jd ? [dot.jd] : [])));
  return { dot, candidates, jds };
}

// Ngày giờ hẹn phỏng vấn dạng "HH:MM\nDD/MM/YYYY" (giờ Việt Nam).
function baoCaoNgayHen(value) {
  if (!value || value === "—") return "—";
  const raw = String(value).trim();
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) {
      const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(date).reduce((out, part) => (out[part.type] = part.value, out), {});
      return `${p.hour}:${p.minute}\n${p.day}/${p.month}/${p.year}`;
    }
  }
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (match) return match[4] ? `${match[4]}:${match[5]}\n${match[3]}/${match[2]}/${match[1]}` : `${match[3]}/${match[2]}/${match[1]}`;
  return raw;
}

// ---- Xuất PDF: tạo file ngay trên trình duyệt rồi tải thẳng về máy (không mở hộp thoại in) ----
const BAO_CAO_THU_VIEN_PDF = [
  { src: "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js", integrity: "sha384-en/ztfPSRkGfME4KIm05joYXynqzUgbsG5nMrj/xEFAHXkeZfO3yMK8QQ+mP7p1/" },
  { src: "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js", integrity: "sha384-Xl/CUCfJbzsngMp0CFxkmF0VW/8C160IsGujqeQlIhaGxKz2+JsIGORFqtCPeldF" },
];
// Font Liberation Serif (cùng kích thước chữ với Times New Roman, đủ dấu tiếng Việt, giấy phép OFL).
const BAO_CAO_FONT_PDF = { normal: "/shared/fonts/LiberationSerif-Regular.ttf", bold: "/shared/fonts/LiberationSerif-Bold.ttf" };
let baoCaoNapPDF = null;

function baoCaoNapScript({ src, integrity }) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src; script.integrity = integrity; script.crossOrigin = "anonymous";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Không tải được thư viện xuất PDF. Hãy kiểm tra kết nối mạng rồi thử lại."));
    document.head.appendChild(script);
  });
}

async function baoCaoTaiFont(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Không tải được phông chữ cho file PDF.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function baoCaoChuanBiPDF() {
  if (!baoCaoNapPDF) {
    baoCaoNapPDF = (async () => {
      if (!window.jspdf?.jsPDF) await baoCaoNapScript(BAO_CAO_THU_VIEN_PDF[0]);
      if (!window.jspdf?.jsPDF?.API?.autoTable) await baoCaoNapScript(BAO_CAO_THU_VIEN_PDF[1]);
      const [normal, bold] = await Promise.all([baoCaoTaiFont(BAO_CAO_FONT_PDF.normal), baoCaoTaiFont(BAO_CAO_FONT_PDF.bold)]);
      return { normal, bold };
    })().catch((error) => { baoCaoNapPDF = null; throw error; });
  }
  return baoCaoNapPDF;
}

async function taoPDFBaoCao(data) {
  const fonts = await baoCaoChuanBiPDF();
  const { dot, candidates, jds } = data;
  // jsPDF không tự ghép dấu: chữ tiếng Việt dạng tổ hợp (NFD, hay gặp khi đọc CV) phải đổi về dạng dựng sẵn.
  const nfc = (v) => String(v ?? "").normalize("NFC");
  const tenDot = nfc(dot.ten_dot || dot.ten || `Đợt tuyển dụng #${dot.id}`);
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  doc.addFileToVFS("LiberationSerif-Regular.ttf", fonts.normal);
  doc.addFileToVFS("LiberationSerif-Bold.ttf", fonts.bold);
  doc.addFont("LiberationSerif-Regular.ttf", "BaoCao", "normal");
  doc.addFont("LiberationSerif-Bold.ttf", "BaoCao", "bold");
  doc.setProperties({ title: `Báo cáo ${tenDot}` });

  const LE = { top: 12, bottom: 14, left: 11, right: 11 };
  const pageW = doc.internal.pageSize.getWidth(), pageH = doc.internal.pageSize.getHeight();
  const w = pageW - LE.left - LE.right;
  const PT = 0.3528; // 1pt = 0.3528 mm
  const kieuBang = { font: "BaoCao", textColor: 0, lineColor: 0, lineWidth: 0.2, fillColor: false, overflow: "linebreak" };
  let y = LE.top;
  const xuongTrangNeuCan = (h) => { if (y + h > pageH - LE.bottom) { doc.addPage(); y = LE.top; } };
  const tieuDeMuc = (text) => {
    xuongTrangNeuCan(12);
    doc.setFont("BaoCao", "bold"); doc.setFontSize(12);
    y += 3; doc.text(text, LE.left, y + 12 * PT); y += 12 * PT + 3;
  };

  // Tiêu đề + gạch chân
  doc.setFont("BaoCao", "bold"); doc.setFontSize(16);
  doc.text("BÁO CÁO ĐỢT TUYỂN DỤNG", pageW / 2, y + 16 * PT, { align: "center" });
  y += 16 * PT + 3;
  doc.setLineWidth(0.26); doc.line(LE.left, y, pageW - LE.right, y);
  y += 5;

  // Thông tin chung của đợt
  const ngayXuat = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const thongTin = [["Tên đợt tuyển dụng:", tenDot], ["Ngày bắt đầu:", baoCaoNgay(dot.ngay_bat_dau)], ["Ngày kết thúc:", baoCaoNgay(dot.ngay_ket_thuc)],
    ["Trạng thái:", laDotDaDong(dot) ? "Đã đóng" : "Đang tuyển"], ["Tổng số ứng viên:", String(candidates.length)],
    ["Số người đã tuyển:", String(candidates.filter((c) => baoCaoTrangThai(c) === "Đã tuyển").length)], ["Ngày xuất báo cáo:", ngayXuat]];
  doc.setFontSize(11);
  const dongCao = 11 * PT * 1.5;
  thongTin.forEach(([nhan, giaTri], i) => {
    doc.setFont("BaoCao", "normal");
    const xNhan = LE.left + 5, xGiaTri = xNhan + doc.getTextWidth(nhan) + 1.5;
    const dong = doc.splitTextToSize(String(giaTri ?? ""), pageW - LE.right - xGiaTri);
    xuongTrangNeuCan(dong.length * dongCao);
    doc.text(`${i + 1}.`, LE.left, y + 11 * PT);
    doc.text(nhan, xNhan, y + 11 * PT);
    doc.text(dong, xGiaTri, y + 11 * PT, { lineHeightFactor: 1.5 });
    y += dong.length * dongCao + 1.2;
  });

  // 1. Bản mô tả công việc
  tieuDeMuc("1. Thông tin bản mô tả công việc (JD)");
  const giaTri = (v) => nfc(v).trim() || "Chưa cập nhật";
  if (!jds.length) {
    doc.setFont("BaoCao", "normal"); doc.setFontSize(11);
    doc.text("Đợt tuyển dụng chưa có bản mô tả công việc.", LE.left, y + 11 * PT); y += 8;
  }
  // Giãn dòng trong bảng cho thoáng (autotable đọc hệ số này để tính chiều cao ô).
  // Lề trên nhỉnh hơn lề dưới để khoảng trắng nhìn cân giữa chữ và đường kẻ.
  doc.setLineHeightFactor(1.45);
  jds.forEach((jd) => {
    const nhan = (text) => ({ content: text, styles: { fontStyle: "bold" } });
    doc.autoTable({
      startY: y, margin: LE, theme: "grid", rowPageBreak: "avoid",
      styles: { ...kieuBang, fontSize: 11, cellPadding: { top: 2.6, bottom: 1.7, left: 2.4, right: 2.4 }, valign: "top" },
      columnStyles: { 0: { cellWidth: w * 0.2 }, 1: { cellWidth: w * 0.3 }, 2: { cellWidth: w * 0.18 }, 3: { cellWidth: w * 0.32 } },
      body: [
        [nhan("Bộ phận"), giaTri(jd.bo_phan), nhan("Địa điểm"), giaTri(jd.dia_diem)],
        [nhan("Hình thức"), giaTri(jd.loai_hinh), nhan("Mức lương"), giaTri(jd.muc_luong)],
        [nhan("Kỹ năng"), { content: giaTri(jd.ky_nang), colSpan: 3 }],
        [nhan("Mô tả công việc"), { content: giaTri(jd.mo_ta), colSpan: 3 }],
        [nhan("Yêu cầu"), { content: giaTri(jd.yeu_cau), colSpan: 3 }],
        [nhan("Quyền lợi"), { content: giaTri(jd.quyen_loi), colSpan: 3 }],
      ],
    });
    y = doc.lastAutoTable.finalY + 6;
  });

  // 2. Danh sách ứng viên (sang trang mới như bản in cũ)
  doc.addPage(); y = LE.top - 3;
  tieuDeMuc("2. Danh sách hồ sơ ứng viên");
  const tiLe = [0.05, 0.16, 0.13, 0.28, 0.11, 0.15, 0.12];
  const columnStyles = Object.fromEntries(tiLe.map((t, i) => [i, { cellWidth: w * t, halign: [1, 3].includes(i) ? "left" : "center" }]));
  const body = candidates.length ? candidates.map((c, i) => {
    const lich = c.bao_cao_lich_pv;
    const trangThai = baoCaoTrangThai(c);
    // Người đã tuyển: in đậm trạng thái để dễ nhìn thấy trong danh sách.
    const oTrangThai = trangThai === "Đã tuyển" ? { content: trangThai, styles: { fontStyle: "bold" } } : trangThai === "Chưa hẹn" ? BAO_CAO_O_TRONG : trangThai;
    // Thời gian phỏng vấn: lấy lịch còn hiệu lực giống cột "Thời gian phỏng vấn" trên web; lịch đã hủy (chưa đặt lại)
    // để trống như ứng viên chưa hẹn, không in giờ của buổi đã hủy.
    const ngayPV = [true, 1, "1", "true"].includes(c.co_lich_phong_van) && c.thoi_gian_phong_van ? baoCaoNgayHen(c.thoi_gian_phong_van)
      : lich?.trang_thai === "Đã hẹn" ? baoCaoNgayHen(lich.thoi_gian) : BAO_CAO_O_TRONG;
    return [String(i + 1), nfc(c.ho_ten || "Chưa có tên"), nfc(baoCaoSoDienThoai(c.so_dien_thoai || c.sdt)), nfc(c.email || BAO_CAO_O_TRONG),
      baoCaoDiem(c), oTrangThai, ngayPV];
  }) : [[{ content: "Chưa có ứng viên trong đợt tuyển dụng này.", colSpan: 7, styles: { halign: "center" } }]];
  doc.setLineHeightFactor(1.3);
  doc.autoTable({
    startY: y, margin: LE, theme: "grid", rowPageBreak: "avoid",
    styles: { ...kieuBang, fontSize: 8.6, cellPadding: { top: 1.9, bottom: 1.5, left: 1.6, right: 1.6 }, valign: "middle", minCellHeight: 9 },
    headStyles: { fontStyle: "bold", halign: "center", valign: "middle", fillColor: false, textColor: 0 },
    columnStyles,
    head: [["STT", "Họ và tên", "Số điện thoại", "Email", "Điểm tương thích", "Trạng thái", "Thời gian phỏng vấn"]],
    body,
  });

  // Số trang ở chân trang
  const soTrang = doc.getNumberOfPages();
  doc.setFont("BaoCao", "normal"); doc.setFontSize(9);
  for (let i = 1; i <= soTrang; i += 1) {
    doc.setPage(i);
    doc.text(`Trang ${i}/${soTrang}`, pageW / 2, pageH - 6, { align: "center" });
  }
  return doc;
}

function tenFileBaoCao(dot, extension) {
  const base = String(dot?.ten_dot || dot?.ten || `dot-tuyen-${dot?.id || "bao-cao"}`)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "bao-cao-dot-tuyen";
  return `${base}.${extension}`;
}

async function xuatBaoCaoDot() {
  const itemDangXem = window.dotTuyenDangXem;
  const dotDangXem = itemDangXem?.dot || itemDangXem;
  if (!dotDangXem?.id) {
    alert("Vui lòng mở thông tin một đợt tuyển dụng trước khi xuất báo cáo.");
    return;
  }
  const button = $("btnXuatBaoCaoPDF");
  const buttonText = button.textContent;
  button.disabled = true;
  button.textContent = "Đang tạo PDF…";
  try {
    const data = await layDuLieuBaoCao(itemDangXem);
    const doc = await taoPDFBaoCao(data);
    doc.save(tenFileBaoCao(dotDangXem, "pdf"));
    window.hopThoai?.nhanh("Đã tải file PDF về máy.");
  } catch (error) {
    console.error("Xuất báo cáo thất bại:", error);
    alert(error.message || "Không thể tạo báo cáo. Vui lòng thử lại.");
  } finally {
    button.disabled = false;
    button.textContent = buttonText;
  }
}
