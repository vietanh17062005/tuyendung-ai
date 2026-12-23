const token = localStorage.getItem("token");
const nguoiDungJSON = localStorage.getItem("nguoi_dung");

if (!token || !nguoiDungJSON) {
  window.phienDangNhap.veDangNhap();
}

let nguoiDung;

try {
  nguoiDung = JSON.parse(nguoiDungJSON);
} catch (error) {
  localStorage.removeItem("token");
  localStorage.removeItem("nguoi_dung");

  window.phienDangNhap.veDangNhap();
}

if (!nguoiDung) {
  localStorage.removeItem("token");
  localStorage.removeItem("nguoi_dung");

  window.phienDangNhap.veDangNhap();
}

// Đang chuyển về trang đăng nhập: dùng đối tượng rỗng để phần còn lại của trang không báo lỗi.
nguoiDung = nguoiDung || {};

/* DOM */

const xinChao = document.getElementById("xinChao");

const moTaVaiTro = document.getElementById("moTaVaiTro");

const locThoiGianUngVien = document.getElementById("locThoiGianUngVien");

/* Hiển thị tài khoản */

xinChao.textContent = "Xin chào, " + nguoiDung.ho_ten;
// Đổi tên trong hộp thoại tài khoản (phần đầu trang dùng chung) thì cập nhật lời chào.
window.addEventListener("tai-khoan-cap-nhat", (event) => {
  xinChao.textContent = "Xin chào, " + (event.detail?.ho_ten || nguoiDung.ho_ten);
});

moTaVaiTro.textContent = layMoTaVaiTro(nguoiDung.vai_tro);

if (!["admin", "manager"].includes(nguoiDung.vai_tro)) {
  // Dùng hidden: kiểu nút có display:…!important nên style.display không ẩn được.
  const nutTaoDot = document.getElementById("btnTaoDotTuyen");
  if (nutTaoDot) nutTaoDot.hidden = true;
}

// Bấm vào một thẻ trên Tổng quan để mở CV / lịch phỏng vấn của ứng viên ngay tại trang này (popup).
function ganLienKetUngVien(phanTu, dotTuyenId, ungVienId, xem, nhan) {
  if (!dotTuyenId || !ungVienId) return;
  ganBamDuoc(phanTu, nhan, () => moPopupUngVien(dotTuyenId, ungVienId, xem));
}

function ganBamDuoc(phanTu, nhan, mo) {
  phanTu.classList.add("the-bam-duoc");
  phanTu.setAttribute("role", "button");
  phanTu.tabIndex = 0;
  phanTu.setAttribute("aria-label", nhan);
  phanTu.addEventListener("click", mo);
  phanTu.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      mo();
    }
  });
}

/* Xem lịch phỏng vấn (chỉ xem) */
const modalXemLich = document.getElementById("modalXemLich");
let lichDangXem = null;

function moXemLichPhongVan(lichTomTat) {
  lichDangXem = lichTomTat;
  const trangThai = document.getElementById("trangThaiXemLich");
  const chiTiet = document.getElementById("chiTietXemLich");
  document.getElementById("phuDeXemLich").textContent = lichTomTat.ten_ung_vien || "";
  trangThai.textContent = "Đang tải lịch phỏng vấn...";
  trangThai.classList.remove("xem-lich-canh-bao");
  trangThai.classList.add("gd-dang-tai");
  trangThai.hidden = false;
  chiTiet.hidden = true;
  chiTiet.replaceChildren();
  document.getElementById("btnXemCVTuLich").hidden = !(lichTomTat.dot_tuyen_id && lichTomTat.ung_vien_id);
  modalXemLich.classList.add("hien");
  modalXemLich.setAttribute("aria-hidden", "false");
  taiChiTietLich(lichTomTat);
}

async function taiChiTietLich(lichTomTat) {
  const trangThai = document.getElementById("trangThaiXemLich");
  let lich = lichTomTat;
  try {
    const response = await fetch(`/api/phong-van/${encodeURIComponent(lichTomTat.id)}?xem=1`, {
      headers: { Authorization: "Bearer " + token },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { dangXuat(); return; }
    if (!response.ok) throw new Error(data.message || "Không tải được lịch phỏng vấn.");
    lich = { ...lichTomTat, ...data };
  } catch (error) {
    console.error(error);
    trangThai.classList.remove("gd-dang-tai");
    trangThai.textContent = error.message || "Không thể kết nối đến máy chủ.";
    return;
  }
  if (lichDangXem?.id !== lichTomTat.id) return;
  hienChiTietLich(lich);
}

function hienChiTietLich(lich) {
  const chiTiet = document.getElementById("chiTietXemLich");
  const ngay = new Date(lich.thoi_gian || lich.bat_dau);
  const thoiGian = Number.isNaN(ngay.getTime())
    ? "Chưa xác định"
    : ngay.toLocaleString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const TRANG_THAI = { da_len_lich: "Đã lên lịch", da_xac_nhan: "Đã xác nhận", da_phong_van: "Đã phỏng vấn", huy: "Đã hủy" };
  const dong = [
    ["Ứng viên", lich.ten_ung_vien],
    ["Đợt tuyển dụng", lich.ten_dot_tuyen],
    ["Thời gian", thoiGian],
    ["Hình thức", layTenHinhThuc(lich.hinh_thuc)],
    ["Địa điểm / Link", lich.dia_diem],
    ["Người phỏng vấn", lich.ten_nguoi_phong_van],
    ["Trạng thái", TRANG_THAI[lich.trang_thai] || lich.trang_thai],
    ["Ghi chú", lich.ghi_chu],
  ];
  chiTiet.replaceChildren();
  dong.forEach(([nhan, giaTri]) => {
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = nhan;
    const chu = String(giaTri ?? "").trim();
    if (/^https?:\/\/\S+$/i.test(chu)) {
      const a = document.createElement("a");
      a.href = chu; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = chu;
      dd.appendChild(a);
    } else {
      dd.textContent = chu || "Chưa cập nhật";
      if (!chu) dd.className = "xem-lich-trong";
    }
    chiTiet.append(dt, dd);
  });
  const trangThai = document.getElementById("trangThaiXemLich");
  // Người phỏng vấn xem lịch không được giao cho mình: vẫn xem đủ thông tin, kèm lời nhắc.
  const khongDuocPhanCong = lich.duoc_phan_cong === false;
  trangThai.classList.remove("gd-dang-tai");
  trangThai.textContent = "Bạn không được phân công phỏng vấn ứng viên này.";
  trangThai.classList.toggle("xem-lich-canh-bao", khongDuocPhanCong);
  trangThai.hidden = !khongDuocPhanCong;
  chiTiet.hidden = false;
}

function dongXemLich() {
  lichDangXem = null;
  modalXemLich.classList.remove("hien");
  modalXemLich.setAttribute("aria-hidden", "true");
}

document.getElementById("btnDongXemLich").addEventListener("click", dongXemLich);
document.getElementById("btnDongXemLich2").addEventListener("click", dongXemLich);
modalXemLich.addEventListener("click", (event) => { if (event.target === modalXemLich) dongXemLich(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && modalXemLich.classList.contains("hien")) dongXemLich(); });
document.getElementById("btnXemCVTuLich").addEventListener("click", () => {
  const lich = lichDangXem;
  if (!lich) return;
  dongXemLich();
  moPopupUngVien(lich.dot_tuyen_id, lich.ung_vien_id, "cv");
});

/* Popup CV / lịch phỏng vấn: dùng lại đúng popup của trang Quản lý tuyển dụng qua khung nhúng */
const modalUngVienDashboard = document.getElementById("modalUngVienDashboard");
const iframeUngVienDashboard = document.getElementById("iframeUngVienDashboard");
let popupUngVienSanSang = false;
let yeuCauMoUngVien = null;

function napPopupUngVien() {
  if (iframeUngVienDashboard.dataset.daNap) return;
  iframeUngVienDashboard.dataset.daNap = "1";
  iframeUngVienDashboard.src = "/dot-tuyen/?embed=1&popup=ung_vien";
}

function moPopupUngVien(dotTuyenId, ungVienId, xem) {
  napPopupUngVien();
  modalUngVienDashboard.classList.remove("da-mo");
  modalUngVienDashboard.classList.add("hien");
  modalUngVienDashboard.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  const yeuCau = { type: "tuyendung-ai-open-candidate", dot: Number(dotTuyenId), ung_vien: Number(ungVienId), xem };
  if (popupUngVienSanSang) iframeUngVienDashboard.contentWindow.postMessage(yeuCau, window.location.origin);
  else yeuCauMoUngVien = yeuCau;
}

function dongPopupUngVien() {
  modalUngVienDashboard.classList.remove("hien", "da-mo");
  modalUngVienDashboard.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin || event.source !== iframeUngVienDashboard.contentWindow) return;
  const loai = event.data?.type;
  if (loai === "tuyendung-ai-candidate-popup-ready") {
    popupUngVienSanSang = true;
    if (yeuCauMoUngVien) {
      iframeUngVienDashboard.contentWindow.postMessage(yeuCauMoUngVien, window.location.origin);
      yeuCauMoUngVien = null;
    }
  } else if (loai === "tuyendung-ai-candidate-popup-opened") {
    modalUngVienDashboard.classList.add("da-mo");
    iframeUngVienDashboard.focus();
  } else if (loai === "tuyendung-ai-close-candidate-popup") {
    dongPopupUngVien();
    layDuLieuDashboard();
  }
});

// Nạp sẵn khung nhúng sau khi Tổng quan đã hiển thị để lần bấm đầu tiên mở nhanh.
window.addEventListener("load", () => setTimeout(napPopupUngVien, 1500));

/* Mở đợt tuyển dụng ngay trên Dashboard bằng đúng biểu mẫu hiện có */
const modalTaoDotDashboard = document.getElementById("modalTaoDotDashboard");
const iframeTaoDotDashboard = document.getElementById("iframeTaoDotDashboard");
let formDotDashboardDaSanSang = false;
// Nạp sẵn biểu mẫu khi Dashboard mở để tránh hiện nền tối trong lúc iframe tải.
// Chỉ Admin/Quản lý mới mở được đợt tuyển dụng mới nên chỉ nạp khung này cho hai vai trò đó.
if (["admin", "manager"].includes(nguoiDung?.vai_tro)) {
  iframeTaoDotDashboard.src = "/dot-tuyen/?tao=1&embed=1";
  iframeTaoDotDashboard.style.visibility = "visible";
}
function moTaoDotDashboard() {
  modalTaoDotDashboard.classList.add("hien");
  modalTaoDotDashboard.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  if (formDotDashboardDaSanSang) {
    iframeTaoDotDashboard.contentWindow.postMessage({ type: "tuyendung-ai-open-create-campaign" }, window.location.origin);
  }
}
function dongTaoDotDashboard() {
  modalTaoDotDashboard.classList.remove("hien");
  modalTaoDotDashboard.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}
document.getElementById("btnTaoDotTuyen")?.addEventListener("click", moTaoDotDashboard);
modalTaoDotDashboard?.addEventListener("click", (event) => {
  if (event.target === modalTaoDotDashboard) dongTaoDotDashboard();
});
window.addEventListener("message", (event) => {
  if (event.origin === window.location.origin && event.data?.type === "tuyendung-ai-campaign-form-ready") {
    formDotDashboardDaSanSang = true;
  }
  if (event.origin === window.location.origin && event.data?.type === "tuyendung-ai-close-create-campaign") {
    dongTaoDotDashboard();
    layDuLieuDashboard();
  }
});

/* Vai trò */

function layMoTaVaiTro(vaiTro) {
  const danhSach = {
    admin: "Bạn có toàn quyền quản lý hệ thống và người dùng.",

    manager: "Bạn có quyền quản lý tuyển dụng và đưa ra quyết định tuyển dụng.",

    hr: "Bạn có quyền quản lý ứng viên, CV và quá trình tuyển dụng.",

    interviewer: "Bạn có quyền quản lý lịch phỏng vấn và đánh giá ứng viên.",
  };

  return danhSach[vaiTro] || "Chào mừng bạn quay trở lại hệ thống.";
}

/* Dashboard */

async function layDuLieuDashboard() {
  try {
    const thamSo = new URLSearchParams({ period: locThoiGianUngVien.value });
    const response = await fetch(`/api/dashboard?${thamSo}`, {
      headers: {
        Authorization: "Bearer " + token,
      },
    });

    if (response.status === 401) {
      dangXuat();

      return;
    }

    const data = await response.json();

    if (!response.ok) {
      console.error(data.message);

      return;
    }

    document.getElementById("soDotDangTuyen").textContent = dinhDangSo(data.so_dot_dang_tuyen);
    document.getElementById("soUngVien").textContent = dinhDangSo(data.so_ung_vien);
    document.getElementById("soPhongVan").textContent = dinhDangSo(data.so_phong_van);
    document.getElementById("soDaTuyen").textContent = dinhDangSo(data.so_da_tuyen);
    document.getElementById("nhanKhoangThoiGian").textContent =
      locThoiGianUngVien.selectedOptions[0].textContent === "Tất cả"
        ? "Tất cả thời gian"
        : locThoiGianUngVien.selectedOptions[0].textContent;

    const tongUngVien = Number(data.so_ung_vien) || 0;
    const tongDaTuyen = Number(data.so_da_tuyen) || 0;
    document.getElementById("tyLeTuyen").textContent = `${tongUngVien ? Math.round((tongDaTuyen / tongUngVien) * 100) : 0
      }%`;

    hienThiPheuTuyenDung(data);
    hienThiPhongVanSapToi(data.phong_van_sap_toi || []);
    hienThiUngVienMoi(data.ung_vien_moi || []);
    // Danh sách vừa vẽ lại (tự làm mới mỗi phút / đổi bộ lọc): áp lại từ khóa đang tìm.
    locDanhSachTongQuan(document.getElementById("timKiemTongQuan").value);
  } catch (error) {
    console.error(error);
    hienThiLoiDashboard();
  }
}

locThoiGianUngVien.addEventListener("change", layDuLieuDashboard);
setInterval(layDuLieuDashboard, 60 * 1000);

function dinhDangSo(value) {
  return (Number(value) || 0).toLocaleString("vi-VN");
}

function taoTrangThaiUngVienMap(data) {
  return Object.fromEntries(
    (data.ung_vien_theo_trang_thai || []).map((item) => [
      String(item.trang_thai || "").toLowerCase(),
      Number(item.so_luong) || 0,
    ]),
  );
}

function hienThiPheuTuyenDung(data) {
  const container = document.getElementById("pheuTuyenDung");
  const trangThai = taoTrangThaiUngVienMap(data);
  const tongUngVien = Number(data.so_ung_vien) || 0;
  const cacBuoc = [
    { ten: "Đã tiếp nhận", trangThai: null, mau: "dam" },
    {
      ten: "Đã sàng lọc",
      trangThai: ["da_phan_tich", "da_chon", "da_lien_he", "da_xep_lich", "da_phong_van", "offer", "da_tuyen"],
      mau: "dam",
    },
    { ten: "Đã phỏng vấn", trangThai: ["da_phong_van", "offer", "da_tuyen"], mau: "vua" },
    { ten: "Đã gửi đề nghị", trangThai: ["offer", "da_tuyen"], mau: "nhat" },
    { ten: "Đã tuyển", trangThai: ["da_tuyen"], mau: "sang" },
  ];
  let buocTruoc = tongUngVien;

  container.replaceChildren();
  if (tongUngVien === 0) {
    container.appendChild(taoThongBaoTrong("Chưa có dữ liệu ứng viên để hiển thị."));
    return;
  }

  cacBuoc.forEach((buoc, index) => {
    const soLuong = buoc.trangThai
      ? buoc.trangThai.reduce((tong, trangThaiUngVien) => tong + (trangThai[trangThaiUngVien] || 0), 0)
      : tongUngVien;
    const tiLe = index === 0 ? 100 : buocTruoc ? Math.round((soLuong / buocTruoc) * 100) : 0;
    const hang = document.createElement("div");
    const ten = document.createElement("span");
    const thanh = document.createElement("div");
    const giaTri = document.createElement("strong");
    const phanTram = document.createElement("span");
    const doRong = Math.max(8, Math.round((soLuong / tongUngVien) * 100));

    hang.className = "pheu-hang";
    ten.className = "pheu-ten";
    ten.textContent = buoc.ten;
    thanh.className = `pheu-thanh pheu-thanh-${buoc.mau}`;
    thanh.style.width = `${doRong}%`;
    thanh.textContent = dinhDangSo(soLuong);
    giaTri.className = "pheu-so";
    giaTri.textContent = dinhDangSo(soLuong);
    phanTram.className = "pheu-ti-le";
    phanTram.textContent = index === 0 ? "tổng số" : `${tiLe}% chuyển đổi`;
    hang.append(ten, thanh, giaTri, phanTram);
    container.appendChild(hang);
    buocTruoc = soLuong;
  });
}

function hienThiPhongVanSapToi(dsPhongVan) {
  const container = document.getElementById("danhSachPhongVan");
  container.replaceChildren();
  if (!dsPhongVan.length) {
    container.appendChild(taoThongBaoTrong("Hiện chưa có lịch phỏng vấn sắp tới."));
    return;
  }

  dsPhongVan.forEach((lich) => {
    const hang = document.createElement("article");
    const avatarUngVien = document.createElement("span");
    const thongTin = document.createElement("div");
    const ten = document.createElement("strong");
    const thoiGian = document.createElement("span");
    const hinhThuc = document.createElement("span");
    const ngay = new Date(lich.bat_dau);
    const ngayGio = Number.isNaN(ngay.getTime())
      ? "Chưa xác định thời gian"
      : `${ngay.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} · ${ngay.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}`;

    hang.className = "phong-van-item";
    avatarUngVien.className = "avatar-ung-vien";
    avatarUngVien.textContent = layChuVietTat(lich.ten_ung_vien);
    thongTin.className = "phong-van-thong-tin";
    ten.textContent = lich.ten_ung_vien || "Ứng viên";
    thoiGian.textContent = `${ngayGio}${lich.ten_nguoi_phong_van ? ` · ${lich.ten_nguoi_phong_van}` : ""}`;
    hinhThuc.className = "nhan-hinh-thuc";
    hinhThuc.textContent = layTenHinhThuc(lich.hinh_thuc);
    thongTin.append(ten, thoiGian);
    hang.append(avatarUngVien, thongTin, hinhThuc);
    ganBamDuoc(hang, `Xem lịch phỏng vấn của ${lich.ten_ung_vien || "ứng viên"}`, () => moXemLichPhongVan(lich));
    container.appendChild(hang);
  });
}

function hienThiUngVienMoi(dsUngVien) {
  const container = document.getElementById("danhSachUngVienMoi");
  container.replaceChildren();
  if (!dsUngVien.length) {
    container.appendChild(taoThongBaoTrong("Chưa có hồ sơ ứng viên mới."));
    return;
  }

  dsUngVien.forEach((ungVien) => {
    const the = document.createElement("article");
    const avatarUngVien = document.createElement("span");
    const thongTin = document.createElement("div");
    const ten = document.createElement("strong");
    const trangThai = document.createElement("span");
    const ngayTao = document.createElement("span");
    const ngay = new Date(ungVien.ngay_tao);

    the.className = "ung-vien-moi-item";
    avatarUngVien.className = "avatar-ung-vien";
    avatarUngVien.textContent = layChuVietTat(ungVien.ho_ten);
    thongTin.className = "ung-vien-moi-thong-tin";
    ten.textContent = ungVien.ho_ten || "Ứng viên";
    trangThai.className = `nhan-trang-thai trang-thai-${String(ungVien.trang_thai || "moi").toLowerCase()}`;
    trangThai.textContent = layTenTrangThaiUngVien(ungVien.trang_thai);
    ngayTao.className = "ung-vien-moi-ngay";
    ngayTao.textContent = Number.isNaN(ngay.getTime()) ? "" : ngay.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
    thongTin.append(ten, trangThai);
    the.append(avatarUngVien, thongTin, ngayTao);
    ganLienKetUngVien(the, ungVien.dot_tuyen_id, ungVien.id, "cv", `Mở CV của ${ungVien.ho_ten || "ứng viên"}`);
    container.appendChild(the);
  });
}

function layChuVietTat(ten) {
  return String(ten || "?")
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((tu) => tu.charAt(0).toLocaleUpperCase("vi-VN"))
    .join("");
}

function layTenTrangThaiUngVien(trangThai) {
  const tenTrangThai = {
    moi: "Mới tiếp nhận",
    da_phan_tich: "Đã phân tích",
    da_chon: "Đã chọn",
    da_lien_he: "Đã liên hệ",
    da_xep_lich: "Đã xếp lịch",
    da_phong_van: "Đã phỏng vấn",
    offer: "Đã gửi đề nghị",
    da_tuyen: "Đã tuyển",
    tu_choi: "Không phù hợp",
    talent_pool: "Nguồn tiềm năng",
  };
  return tenTrangThai[String(trangThai || "").toLowerCase()] || "Chưa cập nhật";
}

function layTenHinhThuc(hinhThuc) {
  const tenHinhThuc = {
    online: "Trực tuyến",
    onsite: "Tại văn phòng",
    offline: "Trực tiếp",
    remote: "Từ xa",
    hybrid: "Kết hợp",
  };
  return tenHinhThuc[String(hinhThuc || "").toLowerCase()] || hinhThuc || "Đã lên lịch";
}

function taoThongBaoTrong(noiDung) {
  const thongBao = document.createElement("p");
  thongBao.className = "trang-thai-trong";
  thongBao.textContent = noiDung;
  return thongBao;
}

function hienThiLoiDashboard() {
  document.getElementById("pheuTuyenDung").replaceChildren(
    taoThongBaoTrong("Không thể tải dữ liệu phễu tuyển dụng."),
  );
  document.getElementById("danhSachPhongVan").replaceChildren(
    taoThongBaoTrong("Không thể tải lịch phỏng vấn."),
  );
  document.getElementById("danhSachUngVienMoi").replaceChildren(
    taoThongBaoTrong("Không thể tải danh sách ứng viên."),
  );
}

function locDanhSachTongQuan(tuKhoa) {
  const tuKhoaChuanHoa = tuKhoa.trim().toLocaleLowerCase("vi");
  document.querySelectorAll(".phong-van-item").forEach((item) => {
    item.hidden = Boolean(tuKhoaChuanHoa) && !item.textContent.toLocaleLowerCase("vi").includes(tuKhoaChuanHoa);
  });
  document.querySelectorAll(".ung-vien-moi-item").forEach((item) => {
    item.hidden = Boolean(tuKhoaChuanHoa) && !item.textContent.toLocaleLowerCase("vi").includes(tuKhoaChuanHoa);
  });
}

document.getElementById("timKiemTongQuan").addEventListener("input", (event) => {
  locDanhSachTongQuan(event.target.value);
});

/* Đăng xuất */

function dangXuat() {
  localStorage.removeItem(`lich_su_chat_ai_${nguoiDung.id || nguoiDung.email}`);
  localStorage.removeItem("token");

  localStorage.removeItem("nguoi_dung");

  window.location.href = "/";
}

/* Chạy */

layDuLieuDashboard();
