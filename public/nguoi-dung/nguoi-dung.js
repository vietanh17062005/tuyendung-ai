const token = localStorage.getItem("token");
const nguoiDungJSON = localStorage.getItem("nguoi_dung");

if (!token || !nguoiDungJSON) {
  window.location.href = "/login/";
}

let nguoiDung = null;

try {
  nguoiDung = JSON.parse(nguoiDungJSON);
} catch (error) {
  localStorage.removeItem("token");
  localStorage.removeItem("nguoi_dung");

  window.location.href = "/login/";
}

/* Chỉ Admin được vào */

if (!nguoiDung || nguoiDung.vai_tro !== "admin") {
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

const email = document.getElementById("email");

const matKhau = document.getElementById("matKhau");

const vaiTro = document.getElementById("vaiTro");

const trangThai = document.getElementById("trangThai");

const thongBao = document.getElementById("thongBao");

const btnHuy = document.getElementById("btnHuy");

const btnSuaTrongForm = document.getElementById("btnSuaTrongForm");

const btnLuuNguoiDung = document.getElementById("btnLuuNguoiDung");

const nhomMatKhau = matKhau.closest(".form-group");

const ghiChuMatKhau = nhomMatKhau.querySelector("small");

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

      window.location.href = "/login/";

      return;
    }

    if (response.status === 403) {
      window.location.href = "/dashboard/";

      return;
    }

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Không lấy được danh sách người dùng.");

      return;
    }

    danhSach = data;

    hienThiDanhSach();
  } catch (error) {
    console.error(error);

    alert("Không thể kết nối đến máy chủ.");
  }
}

/* Hiển thị */

function hienThiDanhSach() {
  const tuKhoa = timKiem.value.trim().toLowerCase();

  const ketQua = danhSach.filter(function(nguoi) {
    return [nguoi.ten_dang_nhap, nguoi.ho_ten, nguoi.sdt, nguoi.email]
      .some(value => String(value || "").toLowerCase().includes(tuKhoa));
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
      if (event.target.closest("button")) return;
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
      : `<button class="btn-khoa ${dangHoatDong ? "" : "btn-mo"}"
          onclick="doiTrangThai(${Number(nguoi.id)}, '${trangThaiChuanHoa}')">
          ${dangHoatDong ? "Khóa" : "Mở khóa"}
        </button>`;
    const nutXoa = laTaiKhoanDangDangNhap
      ? ""
      : `<button class="btn-xoa" onclick="xoaNguoiDung(${Number(nguoi.id)})">Xóa</button>`;

    tr.innerHTML = `

            <td style="text-align:center;">
                ${index + 1}
            </td>

            <td>
                <div class="ten-dang-nhap">
                    ${escapeHTML(nguoi.ten_dang_nhap || nguoi.email || "—")}
                </div>
            </td>

            <td>
                <div class="ten">
                    ${escapeHTML(nguoi.ho_ten || "—")}
                </div>
            </td>

            <td class="cot-so-dien-thoai">
                <div class="sdt">
                    ${escapeHTML(nguoi.sdt || "—")}
                </div>
            </td>

            <td style="text-align:center;">

                <span class="badge ${badgeVaiTro}">
                    ${escapeHTML(tenVaiTro)}
                </span>

            </td>

            <td style="text-align:center;">

                <span class="badge ${dangHoatDong ? "badge-active" : "badge-locked"
      }">

                    ${dangHoatDong ? "Hoạt động" : "Bị khóa"}

                </span>

            </td>

            <td style="text-align:center;">

                <button
                    class="btn-sua"
                    onclick="suaNguoiDung(${nguoi.id})"
                >
                    Sửa
                </button>

                ${nutKhoa}

                ${nutXoa}

            </td>
        `;

    danhSachNguoiDung.appendChild(tr);
  });
}

/* Tên vai trò */

function layTenVaiTro(vaiTro) {
  const danhSachVaiTro = {
    admin: "Admin",

    manager: "Manager",

    hr: "HR",

    interviewer: "Interviewer",

    viewer: "Viewer",
  };

  return danhSachVaiTro[vaiTro] || vaiTro;
}

/* Class vai trò */

function layClassVaiTro(vaiTro) {
  return ["admin", "manager", "hr", "interviewer", "viewer"].includes(vaiTro)
    ? "badge-" + vaiTro
    : "badge-viewer";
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
  matKhau.value = "";
  vaiTro.value = nguoi.vai_tro;
  trangThai.value = nguoi.trang_thai;
}

function datCheDoForm(chiDoc, nguoi) {
  dangXemTaiKhoan = chiDoc;
  formNguoiDung.classList.toggle("che-do-xem", chiDoc);
  hoTen.disabled = chiDoc;
  soDienThoai.disabled = chiDoc;
  email.disabled = chiDoc;
  matKhau.disabled = chiDoc;
  matKhau.placeholder = chiDoc ? "Không hiển thị" : "Nhập mật khẩu";
  ghiChuMatKhau.textContent = chiDoc
    ? "Mật khẩu được bảo vệ và không thể xem."
    : "Để trống nếu không muốn đổi mật khẩu.";
  vaiTro.disabled = chiDoc || (nguoi && Number(nguoi.id) === Number(nguoiDung.id));
  trangThai.disabled = chiDoc || (nguoi && Number(nguoi.id) === Number(nguoiDung.id));
  btnHuy.textContent = chiDoc ? "Đóng" : "Hủy";
  btnSuaTrongForm.hidden = !chiDoc;
  btnLuuNguoiDung.hidden = chiDoc;
}

/* Sửa */

window.suaNguoiDung = function(id) {
  const nguoi = danhSach.find(function(item) {
    return Number(item.id) === Number(id);
  });

  if (!nguoi) {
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

    mat_khau: matKhau.value.trim(),

    vai_tro: vaiTro.value,

    trang_thai: trangThai.value,
  };

  if (!duLieu.ho_ten || !duLieu.email) {
    hienThiThongBao("Vui lòng nhập đầy đủ họ tên và email.");

    return;
  }

  if (!id && !duLieu.mat_khau) {
    hienThiThongBao("Vui lòng nhập mật khẩu.");

    return;
  }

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

    const data = await response.json();

    if (!response.ok) {
      hienThiThongBao(data.message || "Không thể lưu người dùng.");

      return;
    }

    dongModal();

    await layDanhSachNguoiDung();
  } catch (error) {
    console.error(error);

    hienThiThongBao("Không thể kết nối đến máy chủ.");
  }
});

/* Đổi trạng thái */

window.doiTrangThai = async function(id, trangThaiHienTai) {
  const trangThaiMoi =
    trangThaiHienTai === "hoat_dong" ? "bi_khoa" : "hoat_dong";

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

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Không thể cập nhật trạng thái.");

      return;
    }

    await layDanhSachNguoiDung();
  } catch (error) {
    console.error(error);

    alert("Không thể kết nối đến máy chủ.");
  }
};

window.xoaNguoiDung = async function(id) {
  const nguoi = danhSach.find(item => Number(item.id) === Number(id));
  if (!nguoi) return;

  const ten = nguoi.ho_ten || nguoi.ten_dang_nhap || nguoi.email;
  if (!confirm(`Xóa tài khoản "${ten}"? Thao tác này không thể hoàn tác.`)) return;

  try {
    const response = await fetch(`/api/nguoi-dung/${id}`, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token },
    });
    const data = await response.json();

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

/* Đăng xuất */

document.getElementById("btnDangXuat")?.addEventListener("click", function() {
  localStorage.removeItem("token");
  localStorage.removeItem("nguoi_dung");

  window.location.href = "/login/";
});

/* Thông báo */

function hienThiThongBao(noiDung) {
  thongBao.textContent = noiDung;

  thongBao.classList.add("hien");
}

function xoaThongBao() {
  thongBao.textContent = "";

  thongBao.classList.remove("hien");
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
