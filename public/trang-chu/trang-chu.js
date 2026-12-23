/* Trang chủ công khai: xem danh sách đợt tuyển dụng (không cần đăng nhập) + popup đăng nhập. */
(function() {
  const $ = id => document.getElementById(id);
  const SO_MOI_TRANG = 9;

  let danhSach = [];
  let locTrangThai = "";
  let sapXep = "moi";
  let trang = 1;
  let topUngVien = new Set();

  /* ---------- Tiện ích ---------- */
  const boDau = chu => String(chu || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const dinhDangNgay = iso => {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  };
  const homNay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const ngayTu = iso => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const soNgayGiua = (a, b) => Math.round((b - a) / 86400000);
  const dangTuyen = dot => dot.trang_thai !== "ket_thuc";
  const soNgayCon = dot => { const kt = ngayTu(dot.ngay_ket_thuc); return kt ? soNgayGiua(homNay(), kt) : Infinity; };
  const soNgayDaMo = dot => { const bd = ngayTu(dot.ngay_bat_dau); return bd ? soNgayGiua(bd, homNay()) : Infinity; };
  const tenGon = ten => String(ten || "Đợt tuyển dụng").replace(/^tuyển dụng\s+/i, "").trim() || "Đợt tuyển dụng";
  const soVN = n => Number(n || 0).toLocaleString("vi-VN");

  // Điều kiện của từng mục lọc (danh mục, tab, menu, ô chọn trạng thái).
  const DIEU_KIEN = {
    "": () => true,
    dang_tuyen: dangTuyen,
    sap_het_han: dot => dangTuyen(dot) && soNgayCon(dot) >= 0 && soNgayCon(dot) <= 7,
    moi_mo: dot => dangTuyen(dot) && soNgayDaMo(dot) >= 0 && soNgayDaMo(dot) <= 14,
    ket_thuc: dot => !dangTuyen(dot),
  };
  const MO_TA_LOC = { "": "", dang_tuyen: "đang tuyển", sap_het_han: "sắp hết hạn", moi_mo: "mới mở", ket_thuc: "đã kết thúc" };

  function nhanThoiGian(dot) {
    if (!dangTuyen(dot)) return { chu: "Đã kết thúc", lop: "het" };
    const batDau = ngayTu(dot.ngay_bat_dau), nay = homNay();
    if (batDau && batDau > nay) return { chu: `Mở sau ${soNgayGiua(nay, batDau)} ngày`, lop: "sap" };
    const con = soNgayCon(dot);
    if (con === Infinity) return { chu: "Đang nhận hồ sơ", lop: "con" };
    if (con <= 0) return { chu: "Hạn cuối hôm nay", lop: "gap" };
    return { chu: `Còn ${con} ngày`, lop: con <= 7 ? "gap" : "con" };
  }

  function nhanNoiBat(dot) {
    if (!dangTuyen(dot)) return null;
    const con = soNgayCon(dot);
    if (con >= 0 && con <= 7) return { chu: "GẤP", lop: "gap" };
    if (topUngVien.has(dot.id)) return { chu: "HOT", lop: "hot" };
    if (soNgayDaMo(dot) >= 0 && soNgayDaMo(dot) <= 7) return { chu: "MỚI", lop: "moi" };
    return null;
  }

  function chuVietTat(ten) {
    const tu = tenGon(ten).split(/\s+/).filter(t => /[\p{L}\p{N}]/u.test(t));
    return ((tu[0] || "?")[0] + (tu[1] ? tu[1][0] : "")).toLocaleUpperCase("vi");
  }

  /* ---------- Danh sách đợt tuyển ---------- */
  function locDanhSach() {
    const tuKhoa = boDau($("oTim").value.trim());
    const dieuKien = DIEU_KIEN[locTrangThai] || DIEU_KIEN[""];
    const ketQua = danhSach.filter(dot => dieuKien(dot) && (!tuKhoa || boDau(dot.ten_dot).includes(tuKhoa)));
    const theoNgay = (a, b) => String(b.ngay_bat_dau || "").localeCompare(String(a.ngay_bat_dau || "")) || b.id - a.id;
    if (sapXep === "ung_vien") ketQua.sort((a, b) => b.so_ung_vien - a.so_ung_vien || theoNgay(a, b));
    else if (sapXep === "han") ketQua.sort((a, b) => (dangTuyen(b) - dangTuyen(a)) || (soNgayCon(a) - soNgayCon(b)) || theoNgay(a, b));
    else ketQua.sort((a, b) => (dangTuyen(b) - dangTuyen(a)) || theoNgay(a, b));
    return ketQua;
  }

  function taoThe(dot) {
    const the = document.createElement("article");
    the.className = `tc-the ${dangTuyen(dot) ? "" : "la-het"}`;
    const tg = nhanThoiGian(dot);
    const nhan = nhanNoiBat(dot);
    const thoiGian = [dinhDangNgay(dot.ngay_bat_dau), dinhDangNgay(dot.ngay_ket_thuc)].filter(Boolean).join(" – ") || "Chưa có thời gian";
    the.innerHTML = `
      <span class="tc-the-icon mau-${dot.id % 5}" aria-hidden="true"></span>
      <div class="tc-the-chinh">
        <h3 class="tc-the-ten">${nhan ? `<span class="tc-nhan la-${nhan.lop}">${nhan.chu}</span>` : ""}<span class="ten"></span></h3>
        <p class="tc-the-phu"><b class="so"></b> ứng viên đã ứng tuyển</p>
      </div>
      <div class="tc-the-chan"><span class="tg"></span><span class="tc-han la-${tg.lop}"></span></div>`;
    the.querySelector(".tc-the-icon").textContent = chuVietTat(dot.ten_dot);
    the.querySelector(".ten").textContent = dot.ten_dot || "Đợt tuyển dụng";
    the.querySelector(".tc-the-ten").title = dot.ten_dot || "";
    the.querySelector(".so").textContent = soVN(dot.so_ung_vien);
    the.querySelector(".tg").textContent = thoiGian;
    the.querySelector(".tc-han").textContent = tg.chu;
    the.tabIndex = 0;
    the.setAttribute("role", "button");
    the.setAttribute("aria-label", `Xem bản mô tả công việc: ${dot.ten_dot || "Đợt tuyển dụng"}`);
    the.addEventListener("click", () => moJD(dot));
    the.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); moJD(dot); } });
    return the;
  }

  function hienThi() {
    const ketQua = locDanhSach();
    const soTrang = Math.max(1, Math.ceil(ketQua.length / SO_MOI_TRANG));
    trang = Math.min(Math.max(1, trang), soTrang);
    $("luoiDot").replaceChildren(...ketQua.slice((trang - 1) * SO_MOI_TRANG, trang * SO_MOI_TRANG).map(taoThe));
    $("khongCoKetQua").hidden = ketQua.length > 0;
    $("phanTrang").hidden = soTrang <= 1;
    $("soTrang").innerHTML = `<b>${trang}</b> / ${soTrang} trang`;
    $("trangTruoc").disabled = trang <= 1;
    $("trangSau").disabled = trang >= soTrang;

    const moTa = MO_TA_LOC[locTrangThai];
    const dang = ketQua.filter(dangTuyen).length;
    $("moTaKetQua").textContent = ketQua.length
      ? `${ketQua.length} đợt tuyển dụng${moTa ? " " + moTa : ""}${!locTrangThai && dang ? ` · ${dang} đợt đang nhận hồ sơ` : ""}`
      : "Không có đợt tuyển dụng phù hợp";

    document.querySelectorAll("[data-tab]").forEach(nut => {
      const chon = nut.dataset.tab === locTrangThai;
      nut.classList.toggle("dang-chon", chon);
      nut.setAttribute("aria-selected", String(chon));
    });
    document.querySelectorAll("[data-loc-nhanh]").forEach(nut => nut.classList.toggle("dang-chon", nut.dataset.locNhanh === locTrangThai));
    document.querySelectorAll("[data-sap-xep]").forEach(nut => nut.classList.toggle("dang-chon", nut.dataset.sapXep === sapXep));
  }

  function hienSoLieu() {
    const ungVien = danhSach.reduce((tong, d) => tong + d.so_ung_vien, 0);
    $("soDangTuyen").textContent = soVN(danhSach.filter(dangTuyen).length);
    $("soTongDot").textContent = soVN(danhSach.length);
    $("soUngVien").textContent = soVN(ungVien);
    document.querySelectorAll("[data-dem]").forEach(o => {
      o.textContent = soVN(danhSach.filter(DIEU_KIEN[o.dataset.dem] || DIEU_KIEN[""]).length);
    });
  }

  function hienKhungCho() {
    $("luoiDot").replaceChildren(...Array.from({ length: 6 }, () => {
      const o = document.createElement("div");
      o.className = "tc-the tc-the-cho";
      return o;
    }));
  }

  /* ---------- Banner: các đợt đang tuyển nổi bật, tự chuyển ---------- */
  let dsBanner = [], viTriBanner = 0, henGioBanner = null;

  function veBanner(chuyen) {
    const dot = dsBanner[viTriBanner];
    if (!dot) return;
    const noiDung = $("bannerNoiDung");
    noiDung.querySelector(".tc-banner-nhan").textContent = dangTuyen(dot) ? "Đang tuyển dụng" : "Đợt tuyển dụng gần đây";
    $("bannerTen").textContent = dot.ten_dot || "Đợt tuyển dụng";
    $("bannerUngVien").textContent = `${soVN(dot.so_ung_vien)} ứng viên đã ứng tuyển`;
    $("bannerThoiGian").textContent = [dinhDangNgay(dot.ngay_bat_dau), dinhDangNgay(dot.ngay_ket_thuc)].filter(Boolean).join(" – ") || "Chưa có thời gian";
    $("bannerHan").textContent = dangTuyen(dot) ? nhanThoiGian(dot).chu : "";
    $("bannerCham").querySelectorAll("button").forEach((nut, i) => nut.classList.toggle("dang-chon", i === viTriBanner));
    if (chuyen) { noiDung.classList.remove("la-chuyen"); void noiDung.offsetWidth; noiDung.classList.add("la-chuyen"); }
  }

  function chuyenBanner(buoc) {
    if (dsBanner.length < 2) return;
    viTriBanner = (viTriBanner + buoc + dsBanner.length) % dsBanner.length;
    veBanner(true);
    batDauTuChuyen();
  }

  function batDauTuChuyen() {
    clearInterval(henGioBanner);
    if (dsBanner.length > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) henGioBanner = setInterval(() => chuyenBanner(1), 6000);
  }

  function khoiTaoBanner() {
    const dang = danhSach.filter(dangTuyen).sort((a, b) => b.so_ung_vien - a.so_ung_vien || soNgayCon(a) - soNgayCon(b));
    dsBanner = (dang.length ? dang : [...danhSach].sort((a, b) => String(b.ngay_bat_dau || "").localeCompare(String(a.ngay_bat_dau || "")))).slice(0, 5);
    viTriBanner = 0;
    if (!dsBanner.length) { $("bannerTen").textContent = "Chưa có đợt tuyển dụng nào"; return; }
    $("bannerCham").replaceChildren(...dsBanner.map((dot, i) => {
      const nut = document.createElement("button");
      nut.type = "button";
      nut.setAttribute("aria-label", `Xem đợt ${i + 1}`);
      nut.addEventListener("click", () => { viTriBanner = i; veBanner(true); batDauTuChuyen(); });
      return nut;
    }));
    $("bannerTruoc").hidden = $("bannerSau").hidden = dsBanner.length < 2;
    veBanner(false);
    batDauTuChuyen();
  }

  $("bannerTen").setAttribute("role", "button");
  $("bannerTen").tabIndex = 0;
  const moJDBanner = () => { if (dsBanner[viTriBanner]) moJD(dsBanner[viTriBanner]); };
  $("bannerTen").addEventListener("click", moJDBanner);
  $("bannerTen").addEventListener("keydown", event => { if (event.key === "Enter") moJDBanner(); });
  $("bannerXem").addEventListener("click", moJDBanner);
  $("bannerTruoc").addEventListener("click", () => chuyenBanner(-1));
  $("bannerSau").addEventListener("click", () => chuyenBanner(1));
  $("banner").addEventListener("mouseenter", () => clearInterval(henGioBanner));
  $("banner").addEventListener("mouseleave", batDauTuChuyen);

  async function taiDanhSach() {
    hienKhungCho();
    try {
      const phanHoi = await fetch("/api/cong-khai/dot-tuyen");
      const duLieu = await phanHoi.json().catch(() => null);
      if (!phanHoi.ok || !Array.isArray(duLieu)) throw new Error(duLieu?.message || "Không tải được danh sách.");
      danhSach = duLieu.map(d => ({ ...d, so_ung_vien: Number(d.so_ung_vien) || 0 }));
      topUngVien = new Set(danhSach.filter(d => d.so_ung_vien > 0).sort((a, b) => b.so_ung_vien - a.so_ung_vien).slice(0, 3).map(d => d.id));
      hienSoLieu();
      khoiTaoBanner();
      hienThi();
    } catch (loi) {
      console.error(loi);
      $("luoiDot").replaceChildren();
      $("bannerTen").textContent = "Chưa tải được dữ liệu";
      $("moTaKetQua").textContent = "Chưa tải được danh sách đợt tuyển dụng. Vui lòng thử lại sau.";
    }
  }

  function datLoc(giaTri, cuonXuong) {
    locTrangThai = giaTri in DIEU_KIEN ? giaTri : "";
    trang = 1;
    hienThi();
    if (cuonXuong) $("dot-tuyen").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("formTim").addEventListener("submit", event => {
    event.preventDefault();
    trang = 1;
    hienThi();
    $("dot-tuyen").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("oTim").addEventListener("input", () => { trang = 1; hienThi(); });
  document.querySelectorAll("[data-tab]").forEach(nut => nut.addEventListener("click", () => datLoc(nut.dataset.tab, false)));
  document.querySelectorAll("[data-loc-nhanh]").forEach(nut => nut.addEventListener("click", event => {
    event.preventDefault();
    datLoc(nut.dataset.locNhanh, true);
  }));
  document.querySelectorAll("[data-sap-xep]").forEach(nut => nut.addEventListener("click", () => { sapXep = nut.dataset.sapXep; trang = 1; hienThi(); }));
  const sangTrang = buoc => { trang += buoc; hienThi(); $("dot-tuyen").scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("trangTruoc").addEventListener("click", () => sangTrang(-1));
  $("trangSau").addEventListener("click", () => sangTrang(1));

  /* ---------- Popup bản mô tả công việc (JD) ---------- */
  const popupJD = $("popupJD");
  let nutTruocJD = null, yeuCauJD = 0;

  // Phần nội dung (ô tóm tắt + các mục JD) dùng chung với popup ở trang Quản lý tuyển dụng: JDXem trong /shared/chung.js
  function veJD(dot, chiTiet) {
    const jd = chiTiet?.jd || null;
    $("jdViTri").textContent = jd?.tieu_de && boDau(jd.tieu_de) !== boDau(dot.ten_dot) ? `Vị trí: ${jd.tieu_de}` : "";
    $("jdTomTat").replaceChildren(...JDXem.taoTomTat(dot, jd, !dangTuyen(dot)));
    $("jdNoiDung").replaceChildren(...JDXem.taoNoiDung(jd, { moTaDot: chiTiet?.mo_ta_dot, dangTai: !chiTiet }));
    $("jdGhiChu").textContent = dangTuyen(dot) ? "Đợt tuyển dụng đang nhận hồ sơ" : "Đợt tuyển dụng đã kết thúc";
  }

  async function moJD(dot) {
    nutTruocJD = document.activeElement;
    clearInterval(henGioBanner);
    $("jdIcon").className = `tc-the-icon tc-jd-icon mau-${dot.id % 5}`;
    $("jdIcon").textContent = chuVietTat(dot.ten_dot);
    $("jdTen").textContent = dot.ten_dot || "Đợt tuyển dụng";
    veJD(dot, null);
    $("jdThan").scrollTop = 0;
    popupJD.hidden = false;
    document.body.classList.add("tc-khoa-cuon");
    requestAnimationFrame(() => popupJD.classList.add("hien"));
    setTimeout(() => $("nutDongJD").focus(), 60);
    const lan = ++yeuCauJD;
    try {
      const phanHoi = await fetch(`/api/cong-khai/dot-tuyen/${encodeURIComponent(dot.id)}`);
      const duLieu = await phanHoi.json().catch(() => null);
      if (!phanHoi.ok || !duLieu) throw new Error(duLieu?.message || "Không tải được bản mô tả công việc.");
      if (lan === yeuCauJD) veJD(dot, duLieu);
    } catch (loi) {
      console.error(loi);
      if (lan !== yeuCauJD) return;
      $("jdNoiDung").replaceChildren(JDXem.oTrong(loi.message || "Không tải được bản mô tả công việc."));
    }
  }

  function dongJD() {
    if (popupJD.hidden) return;
    yeuCauJD++;
    popupJD.classList.remove("hien");
    document.body.classList.remove("tc-khoa-cuon");
    setTimeout(() => { popupJD.hidden = true; }, 180);
    batDauTuChuyen();
    if (nutTruocJD && nutTruocJD.focus) nutTruocJD.focus();
  }

  $("nutDongJD").addEventListener("click", dongJD);
  $("nutDongJD2").addEventListener("click", dongJD);
  let nhanXuongNenJD = false;
  popupJD.addEventListener("pointerdown", event => { nhanXuongNenJD = event.target === popupJD; });
  popupJD.addEventListener("click", event => { if (event.target === popupJD && nhanXuongNenJD) dongJD(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !popupJD.hidden) dongJD(); });

  /* ---------- Tài khoản: nút "Đăng nhập" hoặc nút "Vào trang quản lý" ---------- */
  function nguoiDungDaLuu() {
    try { return localStorage.getItem("token") ? JSON.parse(localStorage.getItem("nguoi_dung") || "null") : null; }
    catch { return null; }
  }

  function capNhatTaiKhoan() {
    const daDangNhap = Boolean(nguoiDungDaLuu());
    $("nutMoDangNhap").hidden = daDangNhap;
    $("nutVaoHeThong").hidden = !daDangNhap;
    $("nutDangXuat").hidden = !daDangNhap;
  }

  // Đăng xuất ngay tại trang chủ: xóa phiên đăng nhập (và lịch sử chat AI của tài khoản như ở các trang quản lý).
  $("nutDangXuat").addEventListener("click", async () => {
    if (window.hopThoai) {
      const dongY = await hopThoai.xacNhan({
        loai: "thong-tin",
        nhan: "",
        tieuDe: "Đăng xuất?",
        noiDung: "Bạn sẽ cần đăng nhập lại để vào trang quản lý.",
        nutDongY: "Đăng xuất",
      });
      if (!dongY) return;
    }
    window.phienDangNhap.xoa();
    capNhatTaiKhoan();
    $("nutMoDangNhap").focus();
    window.hopThoai?.nhanh("Bạn đã đăng xuất.");
  });

  /* ---------- Popup đăng nhập ---------- */
  const popup = $("popupDangNhap");
  let nutTruocDo = null;

  function moDangNhap() {
    nutTruocDo = document.activeElement;
    popup.hidden = false;
    document.body.classList.add("tc-khoa-cuon");
    requestAnimationFrame(() => popup.classList.add("hien"));
    setTimeout(() => $("email").focus(), 60);
  }

  function dongDangNhap() {
    popup.classList.remove("hien");
    document.body.classList.remove("tc-khoa-cuon");
    setTimeout(() => { popup.hidden = true; veBuocDangNhap(); }, 180);
    xoaLoi();
    if (nutTruocDo && nutTruocDo.focus) nutTruocDo.focus();
  }

  function baoLoi(noiDung) { $("loiDangNhap").textContent = noiDung; $("loiDangNhap").hidden = false; }
  function xoaLoi() { $("loiDangNhap").textContent = ""; $("loiDangNhap").hidden = true; }

  $("nutMoDangNhap").addEventListener("click", moDangNhap);
  $("nutDongDangNhap").addEventListener("click", dongDangNhap);
  let nhanXuongNen = false;
  popup.addEventListener("pointerdown", event => { nhanXuongNen = event.target === popup; });
  popup.addEventListener("click", event => { if (event.target === popup && nhanXuongNen) dongDangNhap(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !popup.hidden) dongDangNhap(); });
  ["email", "matKhau"].forEach(id => $(id).addEventListener("input", xoaLoi));

  $("nutHienMatKhau").addEventListener("click", () => {
    const hien = $("matKhau").type === "password";
    $("matKhau").type = hien ? "text" : "password";
    $("nutHienMatKhau").setAttribute("aria-label", hien ? "Ẩn mật khẩu" : "Hiện mật khẩu");
    $("nutHienMatKhau").classList.toggle("dang-hien", hien);
  });

  $("formDangNhap").addEventListener("submit", async event => {
    event.preventDefault();
    xoaLoi();
    const email = $("email").value.trim();
    const matKhau = $("matKhau").value;
    if (!email || !matKhau.trim()) { baoLoi("Vui lòng nhập đầy đủ email và mật khẩu."); return; }

    const nut = $("nutDangNhap");
    nut.disabled = true;
    nut.textContent = "Đang đăng nhập...";
    try {
      const phanHoi = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, mat_khau: matKhau.trim() }),
      });
      const duLieu = await phanHoi.json().catch(() => ({}));
      if (!phanHoi.ok || !duLieu.token) {
        let loi = duLieu.message || "Đăng nhập thất bại.";
        // Máy chủ cũ chỉ trả "Tài khoản đang bị khóa": bổ sung hướng dẫn liên hệ.
        if (/bị khóa/i.test(loi) && !/liên hệ/i.test(loi)) loi = loi.replace(/\.?$/, ". Vui lòng liên hệ quản trị viên để được mở khóa.");
        baoLoi(loi);
        return;
      }
      // Tài khoản mới: chưa lưu phiên đăng nhập, bắt đổi mật khẩu tạm thời trước.
      if (duLieu.phai_doi_mat_khau) { hienBuocDoiMatKhau(duLieu.token, matKhau.trim()); return; }
      window.phienDangNhap.batDau();
      localStorage.setItem("token", duLieu.token);
      localStorage.setItem("nguoi_dung", JSON.stringify(duLieu.nguoi_dung));
      const ten = duLieu.nguoi_dung?.ho_ten || duLieu.nguoi_dung?.email || "";
      window.hopThoai?.baoSauKhiChuyenTrang(ten ? `Đăng nhập thành công. Xin chào, ${ten}!` : "Đăng nhập thành công.");
      window.location.href = "/dashboard/";
    } catch (loi) {
      console.error(loi);
      baoLoi("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
    } finally {
      nut.disabled = false;
      nut.textContent = "Đăng nhập";
    }
  });

  /* ---------- Lần đăng nhập đầu: đổi mật khẩu tạm thời ---------- */
  // Token tạm chỉ giữ trong bộ nhớ (không lưu localStorage) nên chưa đổi mật khẩu thì chưa vào được hệ thống.
  let phienDoiMatKhau = null;
  const tieuDePopup = $("tieuDeDangNhap");
  const phuDePopup = document.querySelector(".tc-dn-phu");
  const ghiChuPopup = document.querySelector(".tc-dn-ghi-chu");
  const iconPopup = document.querySelector(".tc-dn-icon");
  const chuGoc = { tieuDe: tieuDePopup.textContent, phuDe: phuDePopup.textContent, icon: iconPopup.innerHTML };

  function baoLoiDoiMatKhau(noiDung) { $("loiDoiMatKhauDau").textContent = noiDung; $("loiDoiMatKhauDau").hidden = false; }
  function xoaLoiDoiMatKhau() { $("loiDoiMatKhauDau").textContent = ""; $("loiDoiMatKhauDau").hidden = true; }

  function hienBuocDoiMatKhau(token, matKhauTam) {
    phienDoiMatKhau = { token, matKhauTam };
    $("formDangNhap").hidden = true;
    ghiChuPopup.hidden = true;
    tieuDePopup.textContent = "Đổi mật khẩu";
    iconPopup.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>';
    phuDePopup.textContent = "Đây là lần đăng nhập đầu tiên. Vui lòng đổi mật khẩu tạm thời trước khi tiếp tục.";
    $("formDoiMatKhauDau").reset();
    $("formDoiMatKhauDau").querySelectorAll("[data-hien-mk]").forEach(nut => datHienMatKhau(nut, false));
    $("formDoiMatKhauDau").hidden = false;
    xoaLoiDoiMatKhau();
    setTimeout(() => $("matKhauMoiDau").focus(), 60);
  }

  function veBuocDangNhap() {
    if (!phienDoiMatKhau && $("formDoiMatKhauDau").hidden) return;
    phienDoiMatKhau = null;
    $("formDoiMatKhauDau").hidden = true;
    $("formDangNhap").hidden = false;
    ghiChuPopup.hidden = false;
    tieuDePopup.textContent = chuGoc.tieuDe;
    iconPopup.innerHTML = chuGoc.icon;
    phuDePopup.textContent = chuGoc.phuDe;
    $("matKhau").value = "";
  }

  function datHienMatKhau(nut, hien) {
    $(nut.dataset.hienMk).type = hien ? "text" : "password";
    nut.setAttribute("aria-label", hien ? "Ẩn mật khẩu" : "Hiện mật khẩu");
    nut.classList.toggle("dang-hien", hien);
  }
  document.querySelectorAll("[data-hien-mk]").forEach(nut => {
    nut.addEventListener("click", () => datHienMatKhau(nut, $(nut.dataset.hienMk).type === "password"));
  });
  ["matKhauMoiDau", "xacNhanMatKhauDau"].forEach(id => $(id).addEventListener("input", xoaLoiDoiMatKhau));

  $("formDoiMatKhauDau").addEventListener("submit", async event => {
    event.preventDefault();
    xoaLoiDoiMatKhau();
    if (!phienDoiMatKhau) { veBuocDangNhap(); return; }
    const matKhauMoi = $("matKhauMoiDau").value;
    const xacNhan = $("xacNhanMatKhauDau").value;
    if (!matKhauMoi) { baoLoiDoiMatKhau("Vui lòng nhập mật khẩu mới."); $("matKhauMoiDau").focus(); return; }
    if (matKhauMoi !== matKhauMoi.trim()) { baoLoiDoiMatKhau("Mật khẩu không được có khoảng trắng ở đầu hoặc cuối."); $("matKhauMoiDau").focus(); return; }
    const thieu = [];
    if (matKhauMoi.length < 8) thieu.push("ít nhất 8 ký tự");
    if (!/[A-Z]/.test(matKhauMoi)) thieu.push("1 chữ hoa");
    if (!/[a-z]/.test(matKhauMoi)) thieu.push("1 chữ thường");
    if (!/[0-9]/.test(matKhauMoi)) thieu.push("1 chữ số");
    if (!/[^A-Za-z0-9\s]/.test(matKhauMoi)) thieu.push("1 ký tự đặc biệt");
    if (thieu.length) { baoLoiDoiMatKhau(`Mật khẩu mới phải có ${thieu.join(", ")}.`); $("matKhauMoiDau").focus(); return; }
    if (matKhauMoi === phienDoiMatKhau.matKhauTam) { baoLoiDoiMatKhau("Mật khẩu mới phải khác mật khẩu tạm thời."); $("matKhauMoiDau").focus(); return; }
    if (!xacNhan) { baoLoiDoiMatKhau("Vui lòng nhập lại mật khẩu mới."); $("xacNhanMatKhauDau").focus(); return; }
    if (xacNhan !== matKhauMoi) { baoLoiDoiMatKhau("Mật khẩu xác nhận không khớp."); $("xacNhanMatKhauDau").focus(); return; }

    const nut = $("nutDoiMatKhauDau");
    nut.disabled = true;
    nut.textContent = "Đang đổi mật khẩu...";
    try {
      const phanHoi = await fetch("/api/tai-khoan/mat-khau", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${phienDoiMatKhau.token}` },
        body: JSON.stringify({ mat_khau_cu: phienDoiMatKhau.matKhauTam, mat_khau_moi: matKhauMoi }),
      });
      const duLieu = await phanHoi.json().catch(() => ({}));
      if (phanHoi.status === 401) {
        veBuocDangNhap();
        baoLoi("Phiên đổi mật khẩu đã hết hạn. Vui lòng đăng nhập lại bằng mật khẩu tạm thời.");
        return;
      }
      if (!phanHoi.ok || !duLieu.token) { baoLoiDoiMatKhau(duLieu.message || "Không đổi được mật khẩu. Vui lòng thử lại."); return; }
      window.phienDangNhap.batDau();
      localStorage.setItem("token", duLieu.token);
      localStorage.setItem("nguoi_dung", JSON.stringify(duLieu.nguoi_dung));
      const ten = duLieu.nguoi_dung?.ho_ten || duLieu.nguoi_dung?.email || "";
      window.hopThoai?.baoSauKhiChuyenTrang(ten ? `Đổi mật khẩu thành công. Xin chào, ${ten}!` : "Đổi mật khẩu thành công.");
      window.location.href = "/dashboard/";
    } catch (loi) {
      console.error(loi);
      baoLoiDoiMatKhau("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
    } finally {
      nut.disabled = false;
      nut.textContent = "Đổi mật khẩu và tiếp tục";
    }
  });

  // Hỏi lại máy chủ phiên đã lưu còn dùng được không (tài khoản bị khóa / bị xóa, token không hợp lệ...).
  // Không còn → xóa phiên, đổi nút "Vào trang quản lý" thành "Đăng nhập" và mở popup đăng nhập.
  async function kiemTraPhienVoiMayChu() {
    const token = localStorage.getItem("token");
    if (!token) return;
    try {
      const phanHoi = await fetch("/api/tai-khoan", { headers: { Authorization: `Bearer ${token}` } });
      if (phanHoi.status !== 401) return;
    } catch { return; }
    window.phienDangNhap.xoa();
    capNhatTaiKhoan();
    moDangNhap();
  }

  /* ---------- Khởi động ---------- */
  capNhatTaiKhoan();
  taiDanhSach();
  kiemTraPhienVoiMayChu();
  // Chưa đăng nhập: mở sẵn popup đăng nhập ở lần đầu vào trang (mỗi lần mở trình duyệt), khi phiên cũ vừa hết
  // hoặc khi được trang khác chuyển về (cookie ngắn hạn "tcv_mo_dang_nhap"). Đóng popup thì vẫn xem được trang chủ.
  const DA_MOI_DANG_NHAP = "tcv_da_moi_dang_nhap=1";
  const duoiCookie = "; path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
  const thamSo = new URLSearchParams(window.location.search);
  let duocChuyenToi = document.cookie.split("; ").includes("tcv_mo_dang_nhap=1");
  if (duocChuyenToi) document.cookie = "tcv_mo_dang_nhap=" + duoiCookie + "; max-age=0";
  // Liên kết cũ còn đuôi "?dang-nhap=1": vẫn mở popup nhưng bỏ đuôi khỏi thanh địa chỉ.
  if (thamSo.has("dang-nhap")) {
    duocChuyenToi = duocChuyenToi || thamSo.get("dang-nhap") === "1";
    thamSo.delete("dang-nhap");
    history.replaceState(history.state, "", window.location.pathname + (thamSo.toString() ? "?" + thamSo : "") + window.location.hash);
  }
  if (!nguoiDungDaLuu() && (duocChuyenToi || window.phienDangNhap.vuaHetPhien || !document.cookie.split("; ").includes(DA_MOI_DANG_NHAP))) {
    document.cookie = DA_MOI_DANG_NHAP + duoiCookie;
    moDangNhap();
  }
})();
