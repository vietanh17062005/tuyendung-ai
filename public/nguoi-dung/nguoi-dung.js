const token = localStorage.getItem("token");
const nguoiDungJSON = localStorage.getItem("nguoi_dung");

if (!token || !nguoiDungJSON) {
  window.phienDangNhap.veDangNhap();
}

let nguoiDung = null;

try {
  nguoiDung = JSON.parse(nguoiDungJSON);
} catch (error) {
  localStorage.removeItem("token");
  localStorage.removeItem("nguoi_dung");

  window.phienDangNhap.veDangNhap();
}

/* Chỉ Admin được vào */

// Chưa đăng nhập thì đã chuyển về trang đăng nhập ở trên, không báo thêm lỗi quyền.
if (token && nguoiDung && nguoiDung.vai_tro !== "admin") {
  alert("Bạn không có quyền truy cập trang này.");

  window.location.href = "/dashboard/";
}

/* DOM */

const danhSachNguoiDung = document.getElementById("danhSachNguoiDung");

const khongCoDuLieu = document.getElementById("khongCoDuLieu");

const timKiem = document.getElementById("timKiem");

const modal = document.getElementById("modal");

const formNguoiDung = document.getElementById("formNguoiDung");

const tieuDeModal = document.getElementById("tieuDeModal");

const moTaModal = document.getElementById("moTaModal");

const idNguoiDung = document.getElementById("idNguoiDung");

const hoTen = document.getElementById("hoTen");

const soDienThoai = document.getElementById("soDienThoai");
// Ô số điện thoại chỉ nhận chữ số (và dấu + ở đầu cho mã quốc gia).
soDienThoai.addEventListener("input", () => {
  const sach = soDienThoai.value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  if (sach !== soDienThoai.value) soDienThoai.value = sach;
});

const email = document.getElementById("email");

const vaiTro = document.getElementById("vaiTro");

const trangThai = document.getElementById("trangThai");

const thongBao = document.getElementById("thongBao");

const btnHuy = document.getElementById("btnHuy");

const btnSuaTrongForm = document.getElementById("btnSuaTrongForm");

const btnLuuNguoiDung = document.getElementById("btnLuuNguoiDung");


const btnDatLaiMatKhau = document.getElementById("btnDatLaiMatKhau");

const loiTheoTruong = {
  ho_ten: { o: hoTen, loi: document.getElementById("loiHoTen") },
  email: { o: email, loi: document.getElementById("loiEmail") },
  sdt: { o: soDienThoai, loi: document.getElementById("loiSoDienThoai") },
};


let danhSach = [];
let nguoiDungDangXem = null;
let dangXemTaiKhoan = false;

/* Load */

async function layDanhSachNguoiDung() {
  try {
    const response = await fetch("/api/nguoi-dung", {
      headers: {
        Authorization: "Bearer " + token,
      },
    });

    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("nguoi_dung");

      window.phienDangNhap.veDangNhap();

      return;
    }

    if (response.status === 403) {
      window.location.href = "/dashboard/";

      return;
    }

    const data = await response.json();

    if (!response.ok) {
      baoLoiTaiDanhSach();
      alert(data.message || "Không lấy được danh sách người dùng.");

      return;
    }

    danhSach = data;

    hienThiDanhSach();
  } catch (error) {
    console.error(error);

    baoLoiTaiDanhSach();
    alert("Không thể kết nối đến máy chủ.");
  }
}

// Lần tải đầu bị lỗi: dòng "Đang tải…" đổi thành câu báo lỗi.
function baoLoiTaiDanhSach() {
  danhSachNguoiDung.querySelector(".dong-dang-tai td")?.replaceChildren("Không tải được danh sách tài khoản. Vui lòng tải lại trang.");
}

/* Hiển thị */

function hienThiDanhSach() {
  const tuKhoa = timKiem.value.trim().toLowerCase();

  capNhatThongKe();

  const ketQua = danhSach.filter(function(nguoi) {
    const khopTuKhoa = [nguoi.ten_dang_nhap, nguoi.ho_ten, nguoi.sdt, nguoi.email]
      .some(value => String(value || "").toLowerCase().includes(tuKhoa));
    const trangThaiNguoi = nguoi.trang_thai === "hoat_dong" ? "hoat_dong" : "bi_khoa";
    return khopTuKhoa && (!locTrangThai || trangThaiNguoi === locTrangThai);
  });

  danhSachNguoiDung.innerHTML = "";

  if (ketQua.length === 0) {
    khongCoDuLieu.style.display = "block";

    return;
  }

  khongCoDuLieu.style.display = "none";

  ketQua.forEach(function(nguoi, index) {
    const tr = document.createElement("tr");
    tr.className = "account-row";
    tr.tabIndex = 0;
    tr.setAttribute("aria-label", `Xem thông tin tài khoản ${nguoi.ten_dang_nhap || nguoi.email || ""}`);
    tr.addEventListener("click", function(event) {
      // composedPath giữ đường đi gốc của cú bấm, kể cả khi nội dung nút vừa bị thay.
      if (event.composedPath().some(el => el.tagName === "BUTTON")) return;
      window.xemThongTinNguoiDung(nguoi.id);
    });
    tr.addEventListener("keydown", function(event) {
      if (event.target !== tr || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      window.xemThongTinNguoiDung(nguoi.id);
    });

    const tenVaiTro = layTenVaiTro(nguoi.vai_tro);

    const badgeVaiTro = layClassVaiTro(nguoi.vai_tro);

    const dangHoatDong = nguoi.trang_thai === "hoat_dong";
    const laTaiKhoanDangDangNhap = Number(nguoi.id) === Number(nguoiDung.id);
    const trangThaiChuanHoa = dangHoatDong ? "hoat_dong" : "bi_khoa";
    const nutKhoa = laTaiKhoanDangDangNhap
      ? ""
      : `<button type="button" class="btn-icon btn-khoa ${dangHoatDong ? "" : "btn-mo"}"
          title="${dangHoatDong ? "Khóa tài khoản" : "Mở khóa tài khoản"}"
          aria-label="${dangHoatDong ? "Khóa" : "Mở khóa"} tài khoản ${escapeHTML(nguoi.ho_ten || "")}"
          onclick="doiTrangThai(${Number(nguoi.id)}, '${trangThaiChuanHoa}')">
          ${dangHoatDong ? ICON_KHOA : ICON_MO_KHOA}
        </button>`;
    const nutXoa = laTaiKhoanDangDangNhap
      ? ""
      : `<button type="button" class="btn-icon btn-xoa" title="Xóa tài khoản"
          aria-label="Xóa tài khoản ${escapeHTML(nguoi.ho_ten || "")}"
          onclick="xoaNguoiDung(${Number(nguoi.id)})">${ICON_XOA}</button>`;

    const tenDangNhap = nguoi.ten_dang_nhap || "";
    const dongPhu = [tenDangNhap, nguoi.email && nguoi.email !== tenDangNhap ? nguoi.email : ""]
      .filter(Boolean).join(" · ") || "—";

    tr.innerHTML = `
            <td class="cot-stt">${index + 1}</td>

            <td>
                <div class="nguoi-dung-o">
                    <span class="avatar-chu avatar-mau-${layMauAvatar(nguoi)}" aria-hidden="true">${escapeHTML(layChuVietTat(nguoi.ho_ten || tenDangNhap))}</span>
                    <div class="nguoi-dung-chu">
                        <div class="ten">${escapeHTML(nguoi.ho_ten || "—")}${laTaiKhoanDangDangNhap ? ' <span class="nhan-ban">Bạn</span>' : ""}</div>
                        <div class="ten-dang-nhap">${escapeHTML(dongPhu)}</div>
                    </div>
                </div>
            </td>

            <td class="cot-so-dien-thoai"><span class="sdt">${escapeHTML(nguoi.sdt || "—")}</span></td>

            <td class="cot-vai-tro"><span class="badge ${badgeVaiTro}">${escapeHTML(tenVaiTro)}</span></td>

            <td class="cot-trang-thai">
                <span class="badge badge-trang-thai ${dangHoatDong ? "badge-active" : "badge-locked"}">${dangHoatDong ? "Hoạt động" : "Bị khóa"}</span>
            </td>

            <td class="cot-thao-tac">
                <div class="nhom-thao-tac">
                    ${laTaiKhoanDangDangNhap
                      ? ""
                      : `<button type="button" class="btn-icon btn-sua" title="Sửa thông tin"
                        aria-label="Sửa tài khoản ${escapeHTML(nguoi.ho_ten || "")}"
                        onclick="suaNguoiDung(${Number(nguoi.id)})">${ICON_SUA}</button>`}
                    ${nutKhoa}
                    ${nutXoa}
                </div>
            </td>
        `;

    danhSachNguoiDung.appendChild(tr);
  });
}

/* Thống kê + lọc trạng thái */

let locTrangThai = "";

const ICON = body => `<svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICON_SUA = ICON('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>');
const ICON_KHOA = ICON('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>');
const ICON_MO_KHOA = ICON('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.9-1"/>');
const ICON_XOA = ICON('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>');

function capNhatThongKe() {
  const tong = danhSach.length;
  const hoatDong = danhSach.filter(nguoi => nguoi.trang_thai === "hoat_dong").length;
  const ganSo = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = String(value); };
  ganSo("demTatCa", tong);
  ganSo("demHoatDong", hoatDong);
  ganSo("demBiKhoa", tong - hoatDong);
}

function layChuVietTat(ten) {
  const tu = String(ten || "").trim().split(/\s+/).filter(Boolean);
  if (!tu.length) return "?";
  const chu = tu.length === 1 ? tu[0].slice(0, 2) : tu[tu.length - 2][0] + tu[tu.length - 1][0];
  return chu.toLocaleUpperCase("vi");
}

function layMauAvatar(nguoi) {
  const chuoi = String(nguoi.id ?? nguoi.ho_ten ?? "");
  let tong = 0;
  for (const kyTu of chuoi) tong += kyTu.charCodeAt(0);
  return tong % 5;
}

document.querySelectorAll("[data-loc-trang-thai]").forEach(function(nut) {
  nut.addEventListener("click", function() {
    locTrangThai = nut.dataset.locTrangThai || "";
    document.querySelectorAll("[data-loc-trang-thai]").forEach(function(khac) {
      khac.classList.toggle("active", khac === nut);
      khac.setAttribute("aria-selected", String(khac === nut));
    });
    hienThiDanhSach();
  });
});

/* Tên vai trò */

function layTenVaiTro(vaiTro) {
  const danhSachVaiTro = {
    admin: "Admin",

    manager: "Manager",

    hr: "HR",

    interviewer: "Interviewer",
  };

  return danhSachVaiTro[vaiTro] || vaiTro;
}

/* Class vai trò */

function layClassVaiTro(vaiTro) {
  return ["admin", "manager", "hr", "interviewer"].includes(vaiTro)
    ? "badge-" + vaiTro
    : "badge-interviewer";
}

/* Mở modal thêm */

document.getElementById("btnThem").addEventListener("click", function() {
  tieuDeModal.textContent = "Thêm người dùng";
  moTaModal.textContent = "Nhập thông tin tài khoản";

  formNguoiDung.reset();

  formNguoiDung.hidden = false;
  nguoiDungDangXem = null;
  datCheDoForm(false);
  idNguoiDung.value = "";
  soDienThoai.value = "";

  modal.classList.add("hien");

  xoaThongBao();
});

/* Đóng */

document.getElementById("btnDong").addEventListener("click", dongModal);

document.getElementById("btnHuy").addEventListener("click", dongModal);

function dongModal() {
  modal.classList.remove("hien");

  formNguoiDung.reset();

  formNguoiDung.hidden = true;
  nguoiDungDangXem = null;
  datCheDoForm(false);
  idNguoiDung.value = "";
  soDienThoai.value = "";

  xoaThongBao();
}

window.xemThongTinNguoiDung = function(id) {
  const nguoi = danhSach.find(function(item) {
    return Number(item.id) === Number(id);
  });

  if (!nguoi) return;

  nguoiDungDangXem = nguoi;
  tieuDeModal.textContent = "Thông tin tài khoản";
  moTaModal.textContent = "Thông tin chi tiết của tài khoản";
  dienThongTinForm(nguoi);
  datCheDoForm(true, nguoi);
  formNguoiDung.hidden = false;
  xoaThongBao();
  modal.classList.add("hien");
};

btnSuaTrongForm.addEventListener("click", function() {
  if (nguoiDungDangXem) window.suaNguoiDung(nguoiDungDangXem.id);
});

function dienThongTinForm(nguoi) {
  formNguoiDung.reset();
  idNguoiDung.value = nguoi.id;
  hoTen.value = nguoi.ho_ten || "";
  soDienThoai.value = nguoi.sdt || "";
  email.value = nguoi.email || "";
  vaiTro.value = nguoi.vai_tro;
  trangThai.value = nguoi.trang_thai;
}

function datCheDoForm(chiDoc, nguoi) {
  dangXemTaiKhoan = chiDoc;
  formNguoiDung.classList.toggle("che-do-xem", chiDoc);
  hoTen.disabled = chiDoc;
  soDienThoai.disabled = chiDoc;
  email.disabled = chiDoc;
  // Không có ô mật khẩu: thêm mới thì hệ thống tự sinh mật khẩu và gửi về email,
  // quên mật khẩu thì dùng nút "Đặt lại mật khẩu" để gửi mật khẩu mới về email.
  const dangThemMoi = !nguoi;
  btnLuuNguoiDung.textContent = dangThemMoi ? "Thêm người dùng" : "Lưu người dùng";
  btnDatLaiMatKhau.hidden = dangThemMoi || Number(nguoi.id) === Number(nguoiDung.id);
  xoaLoiTruong();
  vaiTro.disabled = chiDoc || (nguoi && Number(nguoi.id) === Number(nguoiDung.id));
  trangThai.disabled = chiDoc || (nguoi && Number(nguoi.id) === Number(nguoiDung.id));
  btnHuy.textContent = chiDoc ? "Đóng" : "Hủy";
  // Tài khoản đang đăng nhập chỉ được xem ở đây (tự sửa ở mục Tài khoản trên đầu trang).
  btnSuaTrongForm.hidden = !chiDoc || laTaiKhoanCuaToi(nguoi);
  btnLuuNguoiDung.hidden = chiDoc;
}

/* Sửa */

function laTaiKhoanCuaToi(nguoi) {
  return Boolean(nguoi) && Number(nguoi.id) === Number(nguoiDung.id);
}

window.suaNguoiDung = function(id) {
  const nguoi = danhSach.find(function(item) {
    return Number(item.id) === Number(id);
  });

  if (!nguoi) {
    return;
  }

  if (laTaiKhoanCuaToi(nguoi)) {
    window.xemThongTinNguoiDung(id);
    return;
  }

  tieuDeModal.textContent = "Chỉnh sửa người dùng";
  moTaModal.textContent = "Cập nhật thông tin tài khoản";

  dienThongTinForm(nguoi);
  datCheDoForm(false, nguoi);
  formNguoiDung.hidden = false;
  xoaThongBao();

  modal.classList.add("hien");
};

/* Lưu */

formNguoiDung.addEventListener("submit", async function(event) {
  event.preventDefault();

  if (dangXemTaiKhoan) return;

  xoaThongBao();

  const id = idNguoiDung.value;

  const duLieu = {
    ho_ten: hoTen.value.trim(),

    sdt: soDienThoai.value.trim(),

    email: email.value.trim(),

    vai_tro: vaiTro.value,

    trang_thai: trangThai.value,
  };

  xoaLoiTruong();
  const loi = {};
  if (!duLieu.ho_ten) loi.ho_ten = "Vui lòng nhập họ tên.";
  if (!duLieu.email) loi.email = "Vui lòng nhập email.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(duLieu.email)) loi.email = "Email không đúng định dạng.";
  else if (emailDaTonTai(duLieu.email, id)) loi.email = "Email đã tồn tại.";
  if (!duLieu.sdt) loi.sdt = "Vui lòng nhập số điện thoại.";
  else if (!/^(0\d{9}|\+?84\d{9})$/.test(duLieu.sdt.replace(/[\s.\-()]/g, ""))) loi.sdt = "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0 (ví dụ 0912345678).";
  else if (soDienThoaiDaTonTai(duLieu.sdt, id)) loi.sdt = "Số điện thoại đã tồn tại.";

  if (Object.keys(loi).length) {
    Object.entries(loi).forEach(([truong, noiDung]) => hienLoiTruong(truong, noiDung));
    // Giữ nguyên dữ liệu đã nhập, chỉ đưa con trỏ vào ô đang lỗi.
    const truongDauTien = ["ho_ten", "sdt", "email"].find(truong => loi[truong]);
    loiTheoTruong[truongDauTien].o.focus();
    return;
  }

  // Chặn bấm lưu lần hai khi yêu cầu trước chưa xong (tránh tạo trùng tài khoản).
  if (btnLuuNguoiDung.dataset.dangLuu === "1") return;
  btnLuuNguoiDung.dataset.dangLuu = "1";
  btnLuuNguoiDung.disabled = true;
  btnLuuNguoiDung.textContent = id ? "Đang lưu..." : "Đang tạo và gửi email...";

  try {
    let response;

    if (id) {
      response = await fetch("/api/nguoi-dung/" + id, {
        method: "PUT",

        headers: {
          "Content-Type": "application/json",

          Authorization: "Bearer " + token,
        },

        body: JSON.stringify(duLieu),
      });
    } else {
      response = await fetch("/api/nguoi-dung", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          Authorization: "Bearer " + token,
        },

        body: JSON.stringify(duLieu),
      });
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const noiDungLoi = data.message || "Không thể lưu người dùng.";
      if (data.field && loiTheoTruong[data.field]) {
        hienLoiTruong(data.field, noiDungLoi);
        // Nút lưu đang bị khóa trong lúc gửi nên phải chờ mở lại mới đặt được con trỏ.
        setTimeout(() => loiTheoTruong[data.field].o.focus(), 0);
      } else hienThiThongBao(noiDungLoi);

      return;
    }

    // Lưu xong: popup vẫn mở, hiện kết quả ngay trong popup; người dùng tự bấm Đóng / × để tắt.
    await layDanhSachNguoiDung();
    if (id) {
      window.xemThongTinNguoiDung(id);
      hienThiThongBao("Đã lưu thay đổi thông tin tài khoản.", true);
    } else {
      // Tạo xong: giữ nguyên thông tin vừa nhập, chuyển popup sang xem tài khoản mới tạo (không xóa trắng form).
      const taiKhoanMoi = danhSach.find(item => String(item.email || "").toLowerCase() === duLieu.email.toLowerCase());
      if (taiKhoanMoi) window.xemThongTinNguoiDung(taiKhoanMoi.id);
      else datCheDoForm(true);
      hienThiThongBao(data.message || "Đã tạo tài khoản và gửi mật khẩu về email.", true);
    }
  } catch (error) {
    console.error(error);

    hienThiThongBao("Không thể kết nối đến máy chủ.");
  } finally {
    delete btnLuuNguoiDung.dataset.dangLuu;
    btnLuuNguoiDung.disabled = false;
    btnLuuNguoiDung.textContent = id ? "Lưu người dùng" : "Thêm người dùng";
  }
});

/* Đặt lại mật khẩu: gửi mật khẩu mới về email đăng ký */

btnDatLaiMatKhau.addEventListener("click", async function() {
  const nguoi = danhSach.find(item => Number(item.id) === Number(idNguoiDung.value));
  if (!nguoi) return;

  if (!nguoi.email) {
    hienThiThongBao("Tài khoản chưa có email đăng ký để nhận mật khẩu mới.");
    return;
  }
  const dongY = await hopThoai.xacNhan({
    loai: "email",
    nhan: "",
    tieuDe: "Đặt lại mật khẩu?",
    noiDung: `Mật khẩu mới của **${nguoi.ho_ten || nguoi.email}** sẽ được tạo và gửi về **${nguoi.email}**.`,
    nutDongY: "Gửi mật khẩu mới",
  });
  if (!dongY) return;

  xoaThongBao();
  btnDatLaiMatKhau.disabled = true;
  btnDatLaiMatKhau.textContent = "Đang gửi...";

  try {
    const response = await fetch(`/api/nguoi-dung/${nguoi.id}/dat-lai-mat-khau`, {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      hopThoai.thongBao(data.message || "Đã gửi mật khẩu mới.", { loai: "thanh-cong", tieuDe: "Đã gửi mật khẩu mới" });
    } else {
      hienThiThongBao(data.message || "Không đặt lại được mật khẩu.");
    }
  } catch (error) {
    console.error("Không đặt lại được mật khẩu:", error);
    hienThiThongBao("Không thể kết nối đến máy chủ.");
  } finally {
    btnDatLaiMatKhau.disabled = false;
    btnDatLaiMatKhau.textContent = "Đặt lại mật khẩu";
  }
});

/* Đổi trạng thái */

window.doiTrangThai = async function(id, trangThaiHienTai) {
  const trangThaiMoi =
    trangThaiHienTai === "hoat_dong" ? "bi_khoa" : "hoat_dong";
  const khoa = trangThaiMoi === "bi_khoa";
  const nguoi = danhSach.find(item => Number(item.id) === Number(id));
  const ten = nguoi ? (nguoi.ho_ten || nguoi.ten_dang_nhap || nguoi.email) : "này";

  const dongY = await hopThoai.xacNhan({
    loai: "khoa",
    tieuDe: khoa ? "Khóa tài khoản?" : "Mở khóa tài khoản?",
    noiDung: khoa
      ? `Tài khoản **${ten}** sẽ không đăng nhập được cho đến khi được mở khóa lại.`
      : `Tài khoản **${ten}** sẽ đăng nhập và sử dụng hệ thống trở lại.`,
    nutDongY: khoa ? "Khóa tài khoản" : "Mở khóa",
    nguyHiem: khoa,
  });
  if (!dongY) return;

  try {
    const response = await fetch("/api/nguoi-dung/" + id + "/trang-thai", {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",

        Authorization: "Bearer " + token,
      },

      body: JSON.stringify({
        trang_thai: trangThaiMoi,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      alert(data.message || "Không thể cập nhật trạng thái.");

      return;
    }

    await layDanhSachNguoiDung();
    hopThoai.thongBao(
      khoa
        ? `Tài khoản **${ten}** đã bị khóa.`
        : `Tài khoản **${ten}** đã được mở khóa và có thể đăng nhập lại.`,
      { loai: "thanh-cong", tieuDe: khoa ? "Đã khóa tài khoản" : "Đã mở khóa tài khoản" }
    );
  } catch (error) {
    console.error(error);

    alert("Không thể kết nối đến máy chủ.");
  }
};

window.xoaNguoiDung = async function(id) {
  const nguoi = danhSach.find(item => Number(item.id) === Number(id));
  if (!nguoi) return;

  const ten = nguoi.ho_ten || nguoi.ten_dang_nhap || nguoi.email;
  const dongY = await hopThoai.xacNhan({
    loai: "xoa",
    tieuDe: "Xóa tài khoản?",
    noiDung: `Tài khoản **${ten}** sẽ bị xóa vĩnh viễn. Hành động này không thể hoàn tác.`,
    nutDongY: "Xóa tài khoản",
  });
  if (!dongY) return;

  try {
    const response = await fetch(`/api/nguoi-dung/${id}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token },
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      alert(data.message || "Không thể xóa tài khoản.");
      return;
    }

    await layDanhSachNguoiDung();
  } catch (error) {
    console.error("Không thể xóa tài khoản:", error);
    alert("Không thể kết nối đến máy chủ.");
  }
};

/* Tìm kiếm */

timKiem.addEventListener("input", hienThiDanhSach);

/* Thông báo */

function hienThiThongBao(noiDung, thanhCong = false) {
  thongBao.textContent = noiDung;

  thongBao.classList.toggle("thanh-cong", thanhCong);
  thongBao.classList.add("hien");
}

function xoaThongBao() {
  thongBao.textContent = "";

  thongBao.classList.remove("hien", "thanh-cong");
}

/* Kiểm tra trùng email / số điện thoại với các tài khoản đã có (khi bấm nút) */

function emailDaTonTai(giaTri, boQuaId) {
  const canTim = String(giaTri || "").trim().toLowerCase();
  if (!canTim) return false;
  return danhSach.some(function(nguoi) {
    return Number(nguoi.id) !== Number(boQuaId) &&
      String(nguoi.email || "").trim().toLowerCase() === canTim;
  });
}

function chuanHoaSoDienThoai(giaTri) {
  // +84 912 345 678 và 0912345678 là cùng một số.
  return String(giaTri || "").replace(/[^0-9+]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
}

function soDienThoaiDaTonTai(giaTri, boQuaId) {
  const canTim = chuanHoaSoDienThoai(giaTri);
  if (!canTim) return false;
  return danhSach.some(function(nguoi) {
    return Number(nguoi.id) !== Number(boQuaId) && chuanHoaSoDienThoai(nguoi.sdt) === canTim;
  });
}

/* Lỗi hiện ngay dưới ô nhập */

function hienLoiTruong(truong, noiDung) {
  const muc = loiTheoTruong[truong];
  if (!muc) return;
  muc.loi.textContent = noiDung;
  muc.loi.hidden = false;
  muc.o.classList.add("co-loi");
}

function xoaLoiTruong() {
  Object.values(loiTheoTruong).forEach(function(muc) {
    muc.loi.textContent = "";
    muc.loi.hidden = true;
    muc.o.classList.remove("co-loi");
  });
}

/* Escape HTML */

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* Chạy */

layDanhSachNguoiDung();
