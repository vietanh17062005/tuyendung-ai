/* Mã dùng chung cho mọi trang: trạng thái nút đang xử lý, menu bên trái, phần đầu trang (Hỏi AI, chuông, tài khoản),
   phần hiển thị bản mô tả công việc JDXem (cuối file). */

/*
 * Phiên đăng nhập chỉ còn trong lần mở trình duyệt hiện tại.
 * Đăng nhập xong đặt cookie phiên "tcv_phien" (không đặt hạn → trình duyệt tự xóa khi đóng hẳn).
 * Mỗi lần mở trang (chạy trước mã của từng trang): còn token nhưng mất cookie (đã thoát trình duyệt)
 * hoặc token đã hết hạn → xóa phiên; trang quản lý tự chuyển về đăng nhập, trang chủ hiện nút "Đăng nhập".
 */
(function() {
  const TEN_COOKIE = 'tcv_phien';
  const duoiCookie = '; path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  const conCookie = () => document.cookie.split('; ').includes(TEN_COOKIE + '=1');

  function tokenHetHan(token) {
    try {
      const phan = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const han = JSON.parse(atob(phan)).exp;
      return !han || han * 1000 <= Date.now();
    } catch { return true; }
  }

  // Xóa phiên: token, thông tin tài khoản, lịch sử chat AI của tài khoản và cookie phiên.
  function xoa() {
    try {
      const nguoiDung = JSON.parse(localStorage.getItem('nguoi_dung') || 'null');
      const khoa = nguoiDung && (nguoiDung.id || nguoiDung.email);
      if (khoa) localStorage.removeItem(`lich_su_chat_ai_${khoa}`);
    } catch { /* dữ liệu hỏng: vẫn xóa phần dưới */ }
    localStorage.removeItem('token');
    localStorage.removeItem('nguoi_dung');
    document.cookie = TEN_COOKIE + '=' + duoiCookie + '; max-age=0';
  }

  const token = localStorage.getItem('token');
  const vuaHetPhien = Boolean(token && (!conCookie() || tokenHetHan(token)));
  if (vuaHetPhien) xoa();

  window.phienDangNhap = {
    batDau() { document.cookie = TEN_COOKIE + '=1' + duoiCookie; },
    xoa,
    // Chưa đăng nhập / hết phiên ở trang quản lý: xóa phiên rồi về trang chủ (đường dẫn gọn "/", không thêm đuôi).
    // Cookie ngắn hạn "tcv_mo_dang_nhap" báo trang chủ mở sẵn popup đăng nhập; trang chủ đọc xong xóa ngay.
    veDangNhap() {
      xoa();
      document.cookie = 'tcv_mo_dang_nhap=1' + duoiCookie + '; max-age=60';
      window.location.href = '/';
    },
    vuaHetPhien,   // true: lần mở trang này vừa xóa một phiên cũ (trang chủ mở sẵn popup đăng nhập)
  };
})();

/*
 * Khóa nút vừa bấm trong lúc yêu cầu lưu / tạo / sửa / xóa đang chạy:
 * nút bị vô hiệu, đổi chữ thành "Đang lưu..." (hoặc tương ứng) kèm vòng quay,
 * và tự trả lại như cũ khi máy chủ phản hồi. Áp dụng chung cho mọi trang.
 */
(function() {
  if (window.__nutDangXuLy) return;

  const CSS = [
    ".nut-dang-xu-ly{cursor:wait !important;opacity:.85}",
    ".nut-quay{display:inline-block;width:14px;height:14px;margin-right:8px;border:2px solid currentColor;",
    "border-right-color:transparent;border-radius:50%;vertical-align:-2px;animation:nut-quay .7s linear infinite}",
    ".nut-quay:only-child{margin-right:0}",
    "@keyframes nut-quay{to{transform:rotate(360deg)}}",
  ].join("");

  let nutVuaBam = null;   // nút người dùng vừa bấm, chưa chắc có gửi yêu cầu
  let dangTrongLuotBam = false;
  let nutDangKhoa = null; // nút đang hiện trạng thái "đang xử lý"
  let soYeuCau = 0;
  let henMoKhoa = null;

  function themKieu(doc) {
    if (!doc || !doc.head || doc.getElementById("kieuNutDangXuLy")) return;
    const style = doc.createElement("style");
    style.id = "kieuNutDangXuLy";
    style.textContent = CSS;
    doc.head.appendChild(style);
  }

  function nhanDangXuLy(chu) {
    const text = String(chu || "").trim();
    if (!text) return "";
    if (/^đang\s/i.test(text)) return text;
    if (/đăng nhập/i.test(text)) return "Đang đăng nhập...";
    if (/soạn.*(jd|mô tả)|jd.*soạn/i.test(text)) return "Đang soạn JD...";
    if (/đặt câu hỏi|tạo câu hỏi/i.test(text)) return "AI đang tạo câu hỏi...";
    if (/sửa.*ai|ai.*chỉnh/i.test(text)) return "AI đang chỉnh sửa...";
    if (/xóa|xoá/i.test(text)) return "Đang xóa...";
    if (/gửi/i.test(text)) return "Đang gửi...";
    if (/phân tích/i.test(text)) return "Đang phân tích...";
    if (/thêm|tạo|mở đợt|tải lên/i.test(text)) return "Đang tạo...";
    if (/sửa|cập nhật|đổi|đặt lại|khóa/i.test(text)) return "Đang sửa...";
    if (/lưu|xác nhận/i.test(text)) return "Đang lưu...";
    return "Đang xử lý...";
  }

  function ghiNhoNut(nut) {
    if (!nut || (nutDangKhoa && nutDangKhoa.nut === nut)) return;
    nutVuaBam = { nut, html: nut.innerHTML, chu: nut.textContent, disabled: nut.disabled, luc: Date.now() };
    dangTrongLuotBam = true;
    setTimeout(function() { dangTrongLuotBam = false; }, 0);
  }

  function khoaNut() {
    if (nutDangKhoa || !nutVuaBam) return;
    // Chỉ nhận nút vừa bấm ngay trước yêu cầu này, tránh khóa nhầm vì yêu cầu chạy nền.
    if (!dangTrongLuotBam && Date.now() - nutVuaBam.luc > 1500) return;
    const muc = nutVuaBam;
    nutVuaBam = null;
    const nut = muc.nut;
    if (!nut.isConnected) return;

    themKieu(nut.ownerDocument);
    const nhan = nhanDangXuLy(nut.textContent.trim() ? nut.textContent : muc.chu);
    muc.minWidth = nut.style.minWidth;
    nut.style.minWidth = nut.offsetWidth + "px";
    nut.disabled = true;
    nut.setAttribute("aria-busy", "true");
    nut.classList.add("nut-dang-xu-ly");
    nutDangKhoa = muc;
    // Đổi nội dung nút sang vòng quay ở nhịp sau: nếu đổi ngay, phần tử vừa bấm (icon trong nút)
    // bị tách khỏi nút khi sự kiện click còn đang lan lên dòng bảng, khiến dòng tưởng là bấm vào dòng.
    setTimeout(function() {
      if (nutDangKhoa !== muc || !nut.isConnected) return;
      nut.textContent = "";
      const quay = nut.ownerDocument.createElement("span");
      quay.className = "nut-quay";
      quay.setAttribute("aria-hidden", "true");
      nut.appendChild(quay);
      if (nhan) {
        const chu = nut.ownerDocument.createElement("span");
        chu.textContent = nhan;
        nut.appendChild(chu);
      }
    }, 0);
  }

  function moKhoaNut() {
    const muc = nutDangKhoa;
    nutDangKhoa = null;
    if (!muc) return;
    const nut = muc.nut;
    nut.classList.remove("nut-dang-xu-ly");
    nut.removeAttribute("aria-busy");
    nut.style.minWidth = muc.minWidth || "";
    // Nếu trang đã tự đặt lại chữ cho nút thì giữ nguyên, không ghi đè.
    if (nut.querySelector(".nut-quay")) {
      nut.innerHTML = muc.html;
      nut.disabled = muc.disabled;
    }
  }

  function theoDoi(doc) {
    if (!doc || doc.__nutDangXuLyDaGan) return;
    doc.__nutDangXuLyDaGan = true;
    themKieu(doc);
    doc.addEventListener("click", function(event) {
      const nut = event.target && event.target.closest
        ? event.target.closest("button, input[type=submit], input[type=button]")
        : null;
      if (nut && !nut.disabled) ghiNhoNut(nut);
    }, true);
    doc.addEventListener("submit", function(event) {
      const nut = event.submitter ||
        (event.target.querySelector && event.target.querySelector("button[type=submit], button:not([type])"));
      if (nut && !(nutVuaBam && nutVuaBam.nut === nut)) ghiNhoNut(nut);
    }, true);
  }

  const fetchGoc = window.fetch;
  window.fetch = function(input, init) {
    const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
    if (method === "GET" || method === "HEAD") return fetchGoc.apply(this, arguments);

    soYeuCau += 1;
    clearTimeout(henMoKhoa);
    khoaNut();
    const ketThuc = function() {
      soYeuCau = Math.max(0, soYeuCau - 1);
      // Chờ một nhịp ngắn để chuỗi nhiều yêu cầu liên tiếp không làm nút nhấp nháy.
      if (!soYeuCau) henMoKhoa = setTimeout(moKhoaNut, 250);
    };
    const promise = fetchGoc.apply(this, arguments);
    promise.then(ketThuc, ketThuc);
    return promise;
  };

  window.__nutDangXuLy = { theoDoi };
  theoDoi(document);
})();

/* ===== Ô chọn (select) tùy biến =====
   Danh sách thả xuống gốc của trình duyệt hiện lệch chỗ khi trang thu phóng / giả lập điện thoại,
   và mỗi trình duyệt một kiểu. Ở đây vẫn giữ nguyên thẻ <select> (giá trị, sự kiện change,
   kiểm tra required không đổi), chỉ thay phần danh sách bật ra:
   - <select> nhận pointer-events: none nên trình duyệt không mở danh sách gốc;
   - cú bấm vào vùng của ô được bắt ở cấp document rồi mở bảng chọn riêng ngay dưới ô;
   - trên màn hình hẹp, bảng chọn hiện thành tấm trượt từ đáy màn hình;
   - danh sách dài có ô tìm nhanh. */
(function() {
  const SO_MUC_CO_TIM = 10;

  function hopLe(select) {
    return select && select.tagName === "SELECT" && !select.multiple && Number(select.size || 0) <= 1 &&
      !select.classList.contains("cv-select-an") && !select.closest("[data-chon-goc]");
  }

  function boDauTiengViet(text) {
    return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  }

  function layNhanO(select) {
    const doc = select.ownerDocument;
    const theoFor = select.id ? doc.querySelector(`label[for="${CSS.escape(select.id)}"]`) : null;
    const nhanCanh = select.parentElement && [...select.parentElement.children].find(el => el.tagName === "LABEL" && !el.contains(select));
    const nhan = theoFor || select.closest("label") || nhanCanh;
    const chu = nhan ? [...nhan.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && n.tagName !== "SELECT" && !n.matches("small, .muted"))).map(n => n.textContent).join(" ") : "";
    return (chu.replace(/\*/g, "").replace(/\s+/g, " ").trim()) || select.getAttribute("aria-label") || "Chọn";
  }

  function theoDoi(doc) {
    if (!doc || doc.__oChonDaGan) return;
    doc.__oChonDaGan = true;
    const win = doc.defaultView;
    let dangMo = null;
    let nuotCuBam = false; // cú bấm ra ngoài để đóng bảng thì không kích hoạt thứ nằm bên dưới

    const danhDau = goc => {
      if (goc.nodeType !== 1) return;
      const ds = goc.tagName === "SELECT" ? [goc] : goc.querySelectorAll ? goc.querySelectorAll("select") : [];
      ds.forEach(select => { if (hopLe(select)) select.setAttribute("data-gd-chon", ""); });
    };
    const ganLan = () => {
      danhDau(doc.documentElement);
      new win.MutationObserver(list => list.forEach(m => m.addedNodes.forEach(danhDau)))
        .observe(doc.documentElement, { childList: true, subtree: true });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", ganLan); else ganLan();

    function dong(traFocus) {
      if (!dangMo) return;
      const { select, nen, bang } = dangMo;
      dangMo = null;
      nen.remove(); bang.remove();
      select.classList.remove("gd-chon-dang-mo");
      win.removeEventListener("resize", dongKhiDoiCo);
      doc.removeEventListener("scroll", canhLai, true);
      if (traFocus) select.focus({ preventScroll: true });
    }
    const dongKhiDoiCo = () => dong(false);

    function canhLai() {
      if (!dangMo || dangMo.dangLaTamTruot) return;
      const { select, bang } = dangMo;
      const r = select.getBoundingClientRect();
      if (r.bottom < 0 || r.top > win.innerHeight) { dong(false); return; }
      const rong = Math.max(r.width, 200);
      const left = Math.min(Math.max(8, r.left), win.innerWidth - rong - 8);
      bang.style.width = rong + "px";
      bang.style.left = left + "px";
      const conDuoi = win.innerHeight - r.bottom - 12;
      const conTren = r.top - 12;
      const cao = Math.min(bang.scrollHeight, 320);
      if (conDuoi >= Math.min(cao, 220) || conDuoi >= conTren) {
        bang.style.top = (r.bottom + 6) + "px"; bang.style.bottom = "";
        bang.style.maxHeight = Math.max(160, Math.min(320, conDuoi)) + "px";
      } else {
        bang.style.top = ""; bang.style.bottom = (win.innerHeight - r.top + 6) + "px";
        bang.style.maxHeight = Math.max(160, Math.min(320, conTren)) + "px";
      }
    }

    function chon(select, option) {
      if (option.disabled) return;
      const doi = select.value !== option.value || select.selectedIndex !== option.index;
      select.selectedIndex = option.index;
      dong(true);
      if (doi) {
        select.dispatchEvent(new win.Event("input", { bubbles: true }));
        select.dispatchEvent(new win.Event("change", { bubbles: true }));
      }
    }

    function mo(select) {
      dong(false);
      if (select.disabled) return;
      const tamTruot = win.matchMedia("(max-width: 640px)").matches;
      const nen = doc.createElement("div");
      nen.className = "gd-chon-nen" + (tamTruot ? " la-tam-truot" : "");
      const bang = doc.createElement("div");
      bang.className = "gd-chon-bang" + (tamTruot ? " la-tam-truot" : "");
      bang.setAttribute("role", "listbox");
      if (tamTruot) {
        const dau = doc.createElement("div");
        dau.className = "gd-chon-dau";
        const tieuDe = doc.createElement("strong");
        tieuDe.textContent = layNhanO(select);
        const nutDong = doc.createElement("button");
        nutDong.type = "button"; nutDong.className = "gd-chon-dong"; nutDong.setAttribute("aria-label", "Đóng");
        nutDong.addEventListener("click", () => dong(true));
        dau.append(tieuDe, nutDong);
        bang.appendChild(dau);
      }
      const options = [...select.options].filter(o => !o.hidden);
      let oTim = null;
      if (options.length > SO_MUC_CO_TIM) {
        oTim = doc.createElement("input");
        oTim.type = "search"; oTim.className = "gd-chon-tim"; oTim.placeholder = "Tìm nhanh...";
        oTim.setAttribute("aria-label", "Tìm trong danh sách");
        bang.appendChild(oTim);
      }
      const ds = doc.createElement("div");
      ds.className = "gd-chon-ds";
      let nhomTruoc = null;
      options.forEach(option => {
        const nhom = option.parentElement && option.parentElement.tagName === "OPTGROUP" ? option.parentElement : null;
        if (nhom && nhom !== nhomTruoc) {
          const h = doc.createElement("div"); h.className = "gd-chon-nhom"; h.textContent = nhom.label; ds.appendChild(h);
        }
        nhomTruoc = nhom;
        const muc = doc.createElement("button");
        muc.type = "button";
        muc.className = "gd-chon-muc";
        muc.setAttribute("role", "option");
        muc.textContent = option.textContent.trim() || " ";
        muc.dataset.tim = boDauTiengViet(option.textContent);
        if (option.value === "" && option.index === 0) muc.classList.add("la-goi-y");
        if (option.index === select.selectedIndex) { muc.classList.add("dang-chon"); muc.setAttribute("aria-selected", "true"); }
        if (option.disabled) { muc.disabled = true; }
        muc.addEventListener("click", () => chon(select, option));
        ds.appendChild(muc);
      });
      bang.appendChild(ds);
      nen.addEventListener("pointerdown", e => { e.preventDefault(); nuotCuBam = true; setTimeout(() => { nuotCuBam = false; }, 400); dong(false); });
      doc.body.append(nen, bang);
      select.classList.add("gd-chon-dang-mo");
      dangMo = { select, nen, bang, dangLaTamTruot: tamTruot };
      canhLai();
      win.addEventListener("resize", dongKhiDoiCo);
      doc.addEventListener("scroll", canhLai, true);
      const dangChon = ds.querySelector(".dang-chon");
      if (dangChon) dangChon.scrollIntoView({ block: "nearest" });
      if (oTim) {
        oTim.addEventListener("input", () => {
          const q = boDauTiengViet(oTim.value.trim());
          ds.querySelectorAll(".gd-chon-muc").forEach(m => { m.hidden = Boolean(q) && !m.dataset.tim.includes(q); });
          ds.querySelectorAll(".gd-chon-nhom").forEach(h => { h.hidden = Boolean(q); });
        });
        if (!tamTruot) oTim.focus({ preventScroll: true });
      } else {
        (dangChon || ds.querySelector(".gd-chon-muc:not(:disabled)"))?.focus({ preventScroll: true });
      }
    }

    // Bấm vào vùng của một ô chọn (ô có pointer-events: none nên cú bấm rơi xuống phần tử bên dưới).
    doc.addEventListener("click", event => {
      if (nuotCuBam) { nuotCuBam = false; event.preventDefault(); event.stopPropagation(); return; }
      if (event.button !== 0 || dangMo) return;
      const x = event.clientX, y = event.clientY;
      const select = [...doc.querySelectorAll("select[data-gd-chon]")].find(s => {
        if (s.disabled) return false;
        // Chỉ nhận khi cú bấm rơi đúng xuống khung chứa ô chọn; nếu có popup khác che phía trên
        // (ví dụ hộp xác nhận) thì phần tử nhận cú bấm nằm trong popup đó, không phải khung này.
        const t = event.target;
        if (!t || !(t === s || (t.contains && t.contains(s)))) return false;
        if (t.closest && t.closest("button, a, input, textarea, .gd-hop-thoai-nen")) return false;
        const r = s.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      });
      if (!select) return;
      event.preventDefault();
      event.stopPropagation();
      mo(select);
    }, true);

    // Bàn phím: Enter / Space / Alt+↓ / F4 mở bảng; trong bảng: ↑ ↓ di chuyển, Esc đóng.
    doc.addEventListener("keydown", event => {
      const t = event.target;
      if (!dangMo && t && t.matches && t.matches("select[data-gd-chon]")) {
        if (event.key === "Enter" || event.key === " " || event.key === "F4" || (event.altKey && event.key === "ArrowDown")) {
          event.preventDefault(); mo(t);
        }
        return;
      }
      if (!dangMo) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); dong(true); return; }
      if (event.key === "Tab") { dong(false); return; }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const muc = [...dangMo.bang.querySelectorAll(".gd-chon-muc:not(:disabled):not([hidden])")];
        if (!muc.length) return;
        const i = muc.indexOf(doc.activeElement);
        const j = i < 0 ? 0 : Math.min(muc.length - 1, Math.max(0, i + (event.key === "ArrowDown" ? 1 : -1)));
        muc[j].focus();
      }
    }, true);
  }

  window.__oChon = { theoDoi };
  theoDoi(document);
})();

/* ===== Hộp thoại thông báo / xác nhận dùng chung ===== */
/*
 * Thay hộp alert / confirm mặc định của trình duyệt bằng popup cùng kiểu với "Xóa đợt tuyển dụng":
 *   await hopThoai.xacNhan({ tieuDe, noiDung, nutDongY, loai })  -> true / false
 *   hopThoai.thongBao(noiDung, { tieuDe, loai })                -> Promise khi người dùng bấm Đóng
 *   hopThoai.nhanh(noiDung, loai)                                -> dòng báo nhỏ tự ẩn (ví dụ "Đã lưu")
 * loai: "xoa" | "canh-bao" | "thanh-cong" | "thong-tin" | "email".
 * Bọc tên người / email trong **...** để in đậm và giữ trên một dòng (không bị ngắt giữa tên).
 * window.alert cũng được đổi sang popup này, nên mọi thông báo cũ tự có giao diện mới.
 */
(function() {
  if (window.hopThoai) return;

  const svg = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const BIEU_TUONG = {
    "xoa": svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>'),
    "canh-bao": svg('<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
    "thanh-cong": svg('<path d="M20 6 9 17l-5-5"/>'),
    "thong-tin": svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'),
    "email": svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    "khoa": svg('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  };
  const NHAN = { "xoa": "Xác nhận xóa", "canh-bao": "Lưu ý", "thanh-cong": "Hoàn tất", "thong-tin": "Thông báo", "email": "Gửi email", "khoa": "Xác nhận" };

  // Đoán loại thông báo từ nội dung để chọn biểu tượng và màu cho alert cũ.
  function doanLoai(noiDung) {
    const chu = String(noiDung || "").toLowerCase();
    if (/không (thể|được|tìm|mở|lưu|tải|gửi|kết nối)|lỗi|thất bại|hết hạn|bị chặn|không có quyền/.test(chu)) return "canh-bao";
    if (/thành công|^đã /.test(chu)) return "thanh-cong";
    if (/vui lòng|hãy |chưa /.test(chu)) return "canh-bao";
    return "thong-tin";
  }

  function doanTieuDe(loai) {
    return { "thanh-cong": "Thành công", "canh-bao": "Chưa thực hiện được", "xoa": "Xác nhận xóa", "email": "Gửi email", "thong-tin": "Thông báo", "khoa": "Xác nhận" }[loai] || "Thông báo";
  }

  // Ghi chữ an toàn (không dùng innerHTML); đoạn **...** thành chữ đậm không ngắt dòng.
  function ganChu(el, chu) {
    el.textContent = "";
    String(chu ?? "").split(/\*\*(.+?)\*\*/s).forEach((doan, i) => {
      if (!doan) return;
      if (i % 2) {
        const dam = document.createElement("strong");
        dam.className = "gd-hop-thoai-ten";
        dam.textContent = doan;
        dam.title = doan;
        el.appendChild(dam);
      } else el.appendChild(document.createTextNode(doan));
    });
  }

  function moHop({ loai = "thong-tin", nhan, tieuDe, noiDung = "", nutDongY = "Đóng", nutHuy = "", nguyHiem = false }) {
    return new Promise(resolve => {
      const daFocus = document.activeElement;
      const nen = document.createElement("div");
      nen.className = "gd-hop-thoai-nen";
      const hop = document.createElement("section");
      hop.className = `gd-hop-thoai la-${loai}`;
      hop.setAttribute("role", nutHuy ? "alertdialog" : "dialog");
      hop.setAttribute("aria-modal", "true");
      hop.innerHTML = `
        <div class="gd-hop-thoai-icon">${BIEU_TUONG[loai] || BIEU_TUONG["thong-tin"]}</div>
        <p class="gd-hop-thoai-nhan"></p>
        <h2 class="gd-hop-thoai-tieu-de"></h2>
        <p class="gd-hop-thoai-noi-dung"></p>
        <div class="gd-hop-thoai-nut"></div>`;
      hop.querySelector(".gd-hop-thoai-nhan").textContent = nhan === undefined ? NHAN[loai] || "" : nhan;
      hop.querySelector(".gd-hop-thoai-nhan").hidden = !hop.querySelector(".gd-hop-thoai-nhan").textContent;
      ganChu(hop.querySelector(".gd-hop-thoai-tieu-de"), tieuDe || doanTieuDe(loai));
      const doan = hop.querySelector(".gd-hop-thoai-noi-dung");
      ganChu(doan, String(noiDung));
      doan.hidden = !doan.textContent;
      const idTieuDe = "gdHopThoai" + Date.now();
      hop.querySelector("h2").id = idTieuDe;
      hop.setAttribute("aria-labelledby", idTieuDe);

      const hangNut = hop.querySelector(".gd-hop-thoai-nut");
      let nutKhongBtn = null;
      if (nutHuy) {
        nutKhongBtn = document.createElement("button");
        nutKhongBtn.type = "button";
        nutKhongBtn.className = "gd-hop-thoai-huy";
        nutKhongBtn.textContent = nutHuy;
        hangNut.appendChild(nutKhongBtn);
      }
      const nutCo = document.createElement("button");
      nutCo.type = "button";
      nutCo.className = "gd-hop-thoai-dong-y" + (nguyHiem ? " la-nguy-hiem" : "");
      nutCo.textContent = nutDongY;
      hangNut.appendChild(nutCo);

      nen.appendChild(hop);
      document.body.appendChild(nen);
      requestAnimationFrame(() => nen.classList.add("hien"));

      const ketThuc = ketQua => {
        document.removeEventListener("keydown", phim, true);
        nen.classList.remove("hien");
        setTimeout(() => nen.remove(), 160);
        if (daFocus && daFocus.isConnected && typeof daFocus.focus === "function") {
          try { daFocus.focus({ preventScroll: true }); } catch {}
        }
        resolve(ketQua);
      };
      const phim = event => {
        if (!nen.isConnected) return;
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); ketThuc(false); }
        if (event.key === "Tab") {
          const cacNut = [...hangNut.querySelectorAll("button")];
          const i = cacNut.indexOf(document.activeElement);
          event.preventDefault();
          cacNut[(i + (event.shiftKey ? -1 : 1) + cacNut.length) % cacNut.length].focus();
        }
      };
      document.addEventListener("keydown", phim, true);
      nutCo.addEventListener("click", () => ketThuc(true));
      if (nutKhongBtn) nutKhongBtn.addEventListener("click", () => ketThuc(false));
      nen.addEventListener("mousedown", event => { if (event.target === nen) ketThuc(false); });
      // Thao tác nguy hiểm (xóa) để sẵn con trỏ ở nút Hủy, tránh lỡ tay bấm Enter.
      (nguyHiem && nutKhongBtn ? nutKhongBtn : nutCo).focus({ preventScroll: true });
    });
  }

  function xacNhan(tuyChon) {
    const o = typeof tuyChon === "string" ? { noiDung: tuyChon } : (tuyChon || {});
    const loai = o.loai || "canh-bao";
    return moHop({
      loai,
      nhan: o.nhan,
      tieuDe: o.tieuDe || "Bạn có chắc chắn?",
      noiDung: o.noiDung,
      nutDongY: o.nutDongY || "Xác nhận",
      nutHuy: o.nutHuy || "Hủy",
      nguyHiem: o.nguyHiem ?? loai === "xoa",
    });
  }

  function thongBao(noiDung, tuyChon = {}) {
    const loai = tuyChon.loai || doanLoai(noiDung);
    return moHop({ loai, nhan: tuyChon.nhan ?? "", tieuDe: tuyChon.tieuDe, noiDung, nutDongY: tuyChon.nutDongY || "Đã hiểu" });
  }

  let khayNhanh = null;
  function nhanh(noiDung, loai = "thanh-cong") {
    if (!khayNhanh || !khayNhanh.isConnected) {
      khayNhanh = document.createElement("div");
      khayNhanh.className = "gd-bao-nhanh-khay";
      khayNhanh.setAttribute("role", "status");
      khayNhanh.setAttribute("aria-live", "polite");
      document.body.appendChild(khayNhanh);
    }
    const dong = document.createElement("div");
    dong.className = `gd-bao-nhanh la-${loai}`;
    dong.innerHTML = `<span class="gd-bao-nhanh-icon">${BIEU_TUONG[loai] || BIEU_TUONG["thong-tin"]}</span><span></span>`;
    dong.lastElementChild.textContent = noiDung;
    khayNhanh.appendChild(dong);
    requestAnimationFrame(() => dong.classList.add("hien"));
    setTimeout(() => { dong.classList.remove("hien"); setTimeout(() => dong.remove(), 250); }, 2800);
  }

  // Thông báo nhanh hiện ở trang tiếp theo (ví dụ sau khi đăng nhập / đăng xuất rồi chuyển trang).
  const KHOA_BAO_SAU = 'tuyencv_bao_sau_chuyen_trang';
  function baoSauKhiChuyenTrang(noiDung, loai = 'thanh-cong') {
    try { sessionStorage.setItem(KHOA_BAO_SAU, JSON.stringify({ noiDung, loai })); } catch {}
  }
  function hienBaoSauChuyenTrang() {
    let bao = null;
    try { bao = JSON.parse(sessionStorage.getItem(KHOA_BAO_SAU) || 'null'); sessionStorage.removeItem(KHOA_BAO_SAU); } catch {}
    if (bao && bao.noiDung) setTimeout(() => nhanh(bao.noiDung, bao.loai), 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hienBaoSauChuyenTrang);
  else hienBaoSauChuyenTrang();

  window.hopThoai = { xacNhan, thongBao, nhanh, baoSauKhiChuyenTrang };
  window.alert = function(noiDung) { thongBao(noiDung); };
})();

/* ===== Bấm ra ngoài popup thì đóng popup (máy tính và điện thoại) ===== */
/*
 * Chạy sau xử lý riêng của từng trang (lắng nghe ở document, pha nổi bọt): nếu popup vẫn còn mở
 * thì bấm nút đóng của chính popup đó, để trang tự dọn dữ liệu như khi người dùng bấm ×.
 * Chỉ đóng khi cả lúc nhấn xuống và lúc nhả chuột đều ở vùng nền tối (tránh đóng nhầm khi kéo chọn chữ).
 */
(function() {
  const NUT_DONG = "#btnDong, .btn-dong, .cv-dot-modal-close, .shared-modal-close, .shared-ai-close, [data-close], #btnKhongXoa, #btnHuyXoaNhieuDot, .btn-huy, #btnHuy";
  let nhanXuongTai = null;
  document.addEventListener("pointerdown", event => { nhanXuongTai = event.target; }, true);
  document.addEventListener("click", event => {
    const nen = event.target;
    if (!nen || nen !== nhanXuongTai || !nen.classList) return;
    const laNen = nen.classList.contains("modal") || nen.classList.contains("cv-dot-modal-overlay");
    if (!laNen || !nen.isConnected) return;
    if (nen.classList.contains("modal") && !nen.classList.contains("hien") && !nen.classList.contains("show")) return;
    const nut = [...nen.querySelectorAll(NUT_DONG)].find(b => b.offsetParent !== null && !b.disabled);
    if (nut) nut.click();
    else { nen.classList.remove("hien", "show"); nen.setAttribute("aria-hidden", "true"); }
  });
})();

/* ===== Khóa cuộn trang nền khi đang mở popup (máy tính và điện thoại) =====
 * Popup = lớp phủ position: fixed che gần hết màn hình (modal, hộp xác nhận, khung đánh giá, menu...).
 * Còn popup đang hiện thì trang phía sau đứng yên, kể cả khi lướt hết nội dung trong popup;
 * vùng cuộn bên trong popup vẫn cuộn bình thường. Đóng hết popup thì trả lại như cũ, giữ nguyên vị trí cuộn.
 */
(function() {
  if (window.__khoaCuonPopup) return;
  window.__khoaCuonPopup = true;
  const style = document.createElement("style");
  style.textContent = "html.gd-khoa-cuon{overflow:hidden !important;overscroll-behavior:none}"
    + "html.gd-khoa-cuon.gd-giu-cho-thanh-cuon{scrollbar-gutter:stable}"
    + "html.gd-khoa-cuon :is(.modal,[class*=modal],[class*=popup],[class*=overlay],[class*=hop-thoai]){overscroll-behavior:contain}";
  document.head.appendChild(style);
  const html = document.documentElement;
  const UNG_VIEN = '.modal, [class*="modal"], [class*="popup"], [class*="overlay"], [class*="hop-thoai"], [class*="lop-phu"], [id$="Modal"], [id$="Overlay"], .menu-mobile-nen';
  const dangHien = el => {
    const s = getComputedStyle(el);
    if (s.position !== "fixed" || s.display === "none" || s.visibility === "hidden" || s.pointerEvents === "none" || Number(s.opacity) < 0.05) return false;
    // Phải đang phủ kín màn hình (popup trượt ra ngoài màn hình để ẩn thì không tính).
    const r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    return r.left <= W * 0.1 && r.right >= W * 0.9 && r.top <= H * 0.1 && r.bottom >= H * 0.9;
  };
  function kiemTra() {
    const coPopup = [...document.querySelectorAll(UNG_VIEN)].some(dangHien);
    if (coPopup === html.classList.contains("gd-khoa-cuon")) return;
    if (coPopup) {
      // Máy tính có thanh cuộn chiếm chỗ: giữ chỗ để nội dung không bị xô ngang khi khóa.
      html.classList.toggle("gd-giu-cho-thanh-cuon", window.innerWidth - html.clientWidth > 0);
      html.classList.add("gd-khoa-cuon");
    } else {
      html.classList.remove("gd-khoa-cuon", "gd-giu-cho-thanh-cuon");
    }
  }
  let choKhung = 0, choTre = 0;
  function henKiemTra() {
    if (!choKhung) choKhung = requestAnimationFrame(() => { choKhung = 0; kiemTra(); });
    // Popup hiện/ẩn có hiệu ứng mờ dần: kiểm tra lại khi hiệu ứng xong.
    clearTimeout(choTre); choTre = setTimeout(kiemTra, 400);
  }
  new MutationObserver(ds => {
    if (ds.every(m => m.target === html)) return;
    henKiemTra();
  }).observe(html, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "aria-hidden"] });
  window.addEventListener("resize", henKiemTra);
  henKiemTra();
})();

/* Tắt biểu tượng của tiện ích kiểm tra chính tả (Grammarly, LanguageTool...) chèn vào ô nhập */
(function() {
  const tat = goc => goc.querySelectorAll && goc.querySelectorAll("textarea, input[type=text], input[type=search], input:not([type])").forEach(o => {
    o.setAttribute("data-gramm", "false");
    o.setAttribute("data-gramm_editor", "false");
    o.setAttribute("data-enable-grammarly", "false");
    o.setAttribute("data-lt-active", "false");
  });
  tat(document);
  new MutationObserver(ds => ds.forEach(d => d.addedNodes.forEach(n => { if (n.nodeType === 1) { tat(n); if (n.matches && n.matches("textarea, input")) tat(n.parentNode || n); } })))
    .observe(document.documentElement, { childList: true, subtree: true });
})();

/* ===== Menu bên trái ===== */
(function() {
  const menuChung = `
    <button type="button" class="nut-menu-mobile" aria-label="Mở menu" aria-expanded="false">
      <svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
    <a class="logo" href="/" title="Về trang chủ" aria-label="TuyenCV – Về trang chủ">
      <div class="logo-icon"><img class="logo-anh" src="/shared/logo-tuyencv.png" alt="" width="40" height="40"></div>
      <div>
        <div class="logo-title">Tuyen<span class="logo-cv">CV</span></div>
      </div>
    </a>
    <nav class="menu-list">
      <a href="/dashboard/" data-menu-path="/dashboard/"><span><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg></span>Tổng quan</a>
      <a href="/dot-tuyen/" data-menu-path="/dot-tuyen/"><span><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/></svg></span>Quản lý tuyển dụng</a>
      <a href="/nguoi-dung/" data-menu-path="/nguoi-dung/"><span><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>Quản lý tài khoản</a>
    </nav>
  `;
  document.querySelectorAll('[data-shared-menu]').forEach(sidebar => {
    sidebar.innerHTML = menuChung;
    ganMenuMobile(sidebar);
  });

  // Điện thoại: menu thu vào nút ☰ ở góc trái, bấm để mở ngăn menu trượt từ trái sang.
  function ganMenuMobile(sidebar) {
    const nut = sidebar.querySelector('.nut-menu-mobile');
    const danhSach = sidebar.querySelector('.menu-list');
    if (!nut || !danhSach) return;
    const nen = document.createElement('div');
    nen.className = 'menu-mobile-nen';
    sidebar.appendChild(nen);
    const dau = document.createElement('div');
    dau.className = 'menu-mobile-dau';
    dau.innerHTML = '<span>Menu</span><button type="button" class="menu-mobile-dong" aria-label="Đóng menu"><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
    danhSach.prepend(dau);
    const datTrangThai = mo => {
      sidebar.classList.toggle('menu-mo', mo);
      document.body.classList.toggle('menu-mobile-dang-mo', mo);
      nut.setAttribute('aria-expanded', String(mo));
    };
    nut.addEventListener('click', () => datTrangThai(!sidebar.classList.contains('menu-mo')));
    nen.addEventListener('click', () => datTrangThai(false));
    dau.querySelector('.menu-mobile-dong').addEventListener('click', () => datTrangThai(false));
    danhSach.addEventListener('click', event => { if (event.target.closest('a')) datTrangThai(false); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && sidebar.classList.contains('menu-mo')) datTrangThai(false); });
    window.matchMedia('(min-width: 751px)').addEventListener('change', event => { if (event.matches) datTrangThai(false); });
  }

  const path = window.location.pathname
    .replace(/\/$/, '')
    .replace(/^\/(dashboard|dot-tuyen|nguoi-dung)\/\1\.html$/, '/$1');
  document.querySelectorAll('[data-menu-path]').forEach(a => {
    const target = (a.getAttribute('data-menu-path') || '').replace(/\/$/, '');
    a.classList.toggle('active', path === target);
    if (path === target) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });

  const user = (() => { try { return JSON.parse(localStorage.getItem('nguoi_dung') || 'null'); } catch { return null; } })();
  const role = String(user?.vai_tro || user?.role || '').toLowerCase();
  const userLink = document.querySelector('[data-menu-path="/nguoi-dung/"]');
  const isAdmin = ['admin', 'quan_tri', 'quan_tri_vien', 'administrator'].includes(role);
  if (userLink && !isAdmin) { userLink.style.display = 'none'; userLink.hidden = true; }
})();

/* ===== Phần đầu trang ===== */
/*
 * Phần đầu trang dùng chung cho mọi trang (Tổng quan, Quản lý tuyển dụng, Quản lý tài khoản).
 * Giao diện nằm trong /shared/header.html; file này tải giao diện đó, chèn vào
 * <header data-shared-header> của trang rồi gắn xử lý: Hỏi AI, chuông thông báo, menu tài khoản.
 *
 * Trang khai báo:
 *   <header class="topbar" data-shared-header data-tieu-de-nho="..." data-tieu-de="...">
 *     <label class="tim-kiem">...ô tìm kiếm riêng của trang (nếu có)...</label>
 *   </header>
 * Trợ lý AI dùng chung cho mọi trang, hỏi được về toàn bộ dữ liệu tuyển dụng; lịch sử chat giữ nguyên khi chuyển trang.
 */
(function() {
  const header = document.querySelector('[data-shared-header]');
  if (!header || header.classList.contains('header-chung')) return;
  // Trang được nhúng trong popup (iframe) thì không cần phần đầu trang.
  if (new URLSearchParams(window.location.search).get('embed') === '1') return;

  const account = (() => { try { return JSON.parse(localStorage.getItem('nguoi_dung') || 'null') || {}; } catch { return {}; } })();
  const TEN_VAI_TRO = { admin: 'Quản trị viên', manager: 'Quản lý', hr: 'Nhân sự', interviewer: 'Người phỏng vấn' };
  const accountKey = account.id || account.email;

  // Hiện ngay tiêu đề trang trong lúc chờ tải phần còn lại để đầu trang không bị trống.
  const search = header.querySelector('.tim-kiem, .tim-kiem-topbar');
  const tieuDe = header.dataset.tieuDe || document.title;
  header.classList.add('header-chung');
  const tieuDeTam = document.createElement('div');
  tieuDeTam.className = 'header-chung-title';
  // Chỉ hiện tiêu đề chính; dòng chữ nhỏ màu xanh phía trên (data-tieu-de-nho) đã bỏ cho gọn.
  tieuDeTam.innerHTML = '<h1></h1>';
  tieuDeTam.querySelector('h1').textContent = tieuDe;
  header.prepend(tieuDeTam);

  fetch('/shared/header.html')
    .then(response => {
      if (!response.ok) throw new Error('Không tải được phần đầu trang.');
      return response.text();
    })
    .then(dungHeader)
    .catch(error => console.error(error));

  function dungHeader(html) {
    const mau = new DOMParser().parseFromString(html, 'text/html');
    const noiDungHeader = mau.getElementById('mauHeaderChung').content.cloneNode(true);
    const hopThoai = mau.getElementById('mauHopThoaiChung').content.cloneNode(true);
    const q = name => header.querySelector(`[data-header="${name}"]`);

    header.replaceChildren(document.importNode(noiDungHeader, true));
    q('tieu-de-nho')?.remove();
    q('tieu-de').textContent = tieuDe;
    if (search) q('tim-kiem').appendChild(search); else q('tim-kiem').remove();
    if (!document.getElementById('sharedAccountModal')) document.body.appendChild(document.importNode(hopThoai, true));

    khungTaiKhoan = header.querySelector('.shared-account-wrap');
    hienThongTinTaiKhoan(account);
    ganHoiAI();
    ganThongBao();
    ganTaiKhoan();
    q('nut-dang-xuat')?.addEventListener('click', () => dangXuat(true));
    ganHopThoaiTaiKhoan();
    ganTroLyAIChung();
    chuyenTaiKhoanXuongMenuTrai();

    document.addEventListener('click', () => { dongMenuTaiKhoan(); dongBangThongBao(); });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      dongMenuTaiKhoan(); dongBangThongBao(); dongTaiKhoan(); closeAI();
    });

    // Liên kết dạng ?account=info / ?account=password mở thẳng hộp thoại tài khoản.
    const params = new URLSearchParams(window.location.search);
    const thaoTac = params.get('account');
    if (thaoTac) {
      params.delete('account');
      history.replaceState({}, '', window.location.pathname + (params.toString() ? '?' + params : '') + window.location.hash);
      if (thaoTac === 'info' || thaoTac === 'password') moTaiKhoan(thaoTac);
    }
  }

  // Ô tài khoản (ảnh đại diện + menu) nằm ở đáy thanh menu bên trái; trên điện thoại nằm cuối ngăn menu ☰.
  let khungTaiKhoan = null;
  function chuyenTaiKhoanXuongMenuTrai() {
    const danhSachMenu = document.querySelector('.menu[data-shared-menu] .menu-list');
    if (!khungTaiKhoan || !danhSachMenu) return;
    khungTaiKhoan.classList.add('tai-khoan-menu-trai');
    danhSachMenu.appendChild(khungTaiKhoan);
  }

  function hienThongTinTaiKhoan(tk) {
    const ten = tk.ho_ten || tk.ten || tk.email || 'Tài khoản';
    const q = name => (khungTaiKhoan || header).querySelector(`[data-header="${name}"]`);
    q('avatar').textContent = ten.trim().charAt(0).toUpperCase() || 'U';
    q('ten').textContent = ten;
    q('vai-tro').textContent = TEN_VAI_TRO[String(tk.vai_tro || tk.role || '').toLowerCase()] || 'Tài khoản';
    q('ten-menu').textContent = ten;
    q('email-menu').textContent = tk.email || '';
  }

  // ----- Hỏi AI -----
  function ganHoiAI() {
    header.querySelector('[data-header="nut-ai"]').addEventListener('click', openAI);
  }

  // ----- Chuông thông báo: cập nhật ứng viên (từ máy chủ) + cập nhật đợt tuyển dụng (lưu trên trình duyệt) -----
  const notificationStorageKey = `thong_bao_da_xem_${accountKey || 'nguoi_dung'}`;
  const dotNoticeStorageKey = `thong_bao_dot_${accountKey || 'tai-khoan'}`;
  let candidateNotices = [];
  let notifications = [];
  let notificationError = '';
  let bell = null, notificationPanel = null;

  function ganThongBao() {
    bell = header.querySelector('[data-header="nut-chuong"]');
    notificationPanel = header.querySelector('[data-header="bang-thong-bao"]');
    bell.addEventListener('click', async event => {
      event.stopPropagation();
      dongMenuTaiKhoan();
      const opening = notificationPanel.hidden;
      notificationPanel.hidden = !opening;
      bell.setAttribute('aria-expanded', String(opening));
      if (opening) {
        await loadNotifications();
        try {
          const seen = new Set(readSeen());
          notifications.forEach(item => seen.add(item.key));
          localStorage.setItem(notificationStorageKey, JSON.stringify([...seen].slice(-150)));
        } catch { }
        updateNotificationBadge();
      }
    });
    notificationPanel.addEventListener('click', event => event.stopPropagation());
    loadNotifications();
    // Trang khác gọi lại khi vừa ghi thêm thông báo đợt tuyển dụng vào trình duyệt.
    window.headerChung = { capNhatThongBao: renderNotifications, taiLaiThongBao: loadNotifications };
  }
  function dongBangThongBao() {
    if (!notificationPanel) return;
    notificationPanel.hidden = true;
    bell.setAttribute('aria-expanded', 'false');
  }
  function readSeen() {
    try { const seen = JSON.parse(localStorage.getItem(notificationStorageKey) || '[]'); return Array.isArray(seen) ? seen : []; } catch { return []; }
  }
  function readDotNotices() {
    try {
      const list = JSON.parse(localStorage.getItem(dotNoticeStorageKey) || '[]');
      return (Array.isArray(list) ? list : []).slice(0, 10).map(item => ({ key: `dot:${item.id}:${item.thoiGian}`, title: item.noiDung || 'Đợt tuyển dụng vừa được cập nhật', time: item.thoiGian, link: '/dot-tuyen/' }));
    } catch { return []; }
  }
  function noticeTime(value) {
    const date = value ? new Date(String(value).replace(' ', 'T')) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  }
  function renderNotifications() {
    if (!notificationPanel) return;
    const list = header.querySelector('[data-header="danh-sach-thong-bao"]');
    notifications = candidateNotices.concat(readDotNotices())
      .sort((a, b) => (noticeTime(b.time)?.getTime() || 0) - (noticeTime(a.time)?.getTime() || 0));
    list.replaceChildren();
    if (!notifications.length) {
      const empty = document.createElement('p'); empty.className = 'shared-notification-empty';
      empty.textContent = notificationError || 'Chưa có cập nhật gần đây.';
      list.appendChild(empty);
    } else {
      notifications.forEach(item => {
        const row = document.createElement('article'); row.className = 'shared-notification-item';
        const titleEl = document.createElement('strong'); titleEl.textContent = item.title;
        const time = document.createElement('span');
        const date = noticeTime(item.time);
        // Cột chỉ có ngày (không có giờ) thì chỉ hiện ngày, tránh hiện giờ sai do múi giờ.
        const coGio = /\d:\d/.test(String(item.time)) && !/T00:00:00(\.0+)?Z$/.test(String(item.time));
        time.textContent = !date ? '' : (coGio ? date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }));
        row.append(titleEl, time);
        if (item.link) {
          row.tabIndex = 0; row.setAttribute('role', 'link'); row.style.cursor = 'pointer';
          const mo = () => { window.location.href = item.link; };
          row.addEventListener('click', mo);
          row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mo(); } });
        }
        list.appendChild(row);
      });
    }
    updateNotificationBadge();
  }
  async function loadNotifications() {
    try {
      const response = await fetch('/api/dashboard?period=all', { headers: { Authorization: 'Bearer ' + (localStorage.getItem('token') || '') } });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn.');
      if (!response.ok) throw new Error(data.message || 'Không tải được thông báo.');
      candidateNotices = (Array.isArray(data.thong_bao) ? data.thong_bao : []).map(item => ({
        key: `${item.id}:${item.loai}:${item.thoi_gian}`,
        title: item.loai === 'updated' ? `${item.ho_ten || 'Ứng viên'} có hồ sơ vừa được cập nhật` : `${item.ho_ten || 'Ứng viên'} vừa được thêm`,
        time: item.thoi_gian,
        link: '/dot-tuyen/',
      }));
      notificationError = '';
    } catch (error) {
      notificationError = error.message || 'Không thể tải thông báo.';
    }
    renderNotifications();
  }
  function updateNotificationBadge() {
    const badge = header.querySelector('[data-header="so-thong-bao"]');
    const seen = readSeen();
    const unseen = notifications.filter(item => !seen.includes(item.key)).length;
    badge.textContent = unseen > 9 ? '9+' : String(unseen);
    badge.hidden = unseen === 0;
  }

  // ----- Menu tài khoản -----
  let toggle = null, menu = null;
  function ganTaiKhoan() {
    toggle = khungTaiKhoan.querySelector('[data-header="nut-tai-khoan"]');
    menu = khungTaiKhoan.querySelector('[data-header="menu-tai-khoan"]');
    toggle.addEventListener('click', event => {
      event.stopPropagation();
      dongBangThongBao();
      const opening = menu.hidden;
      menu.hidden = !opening;
      toggle.setAttribute('aria-expanded', String(opening));
    });
    menu.addEventListener('click', event => event.stopPropagation());
    menu.querySelector('[data-account-action="info"]').addEventListener('click', () => { dongMenuTaiKhoan(); moTaiKhoan('info'); });
    menu.querySelector('[data-account-action="password"]').addEventListener('click', () => { dongMenuTaiKhoan(); moTaiKhoan('password'); });
  }
  function dongMenuTaiKhoan() {
    if (!menu) return;
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }
  // chuDong = người dùng tự bấm "Đăng xuất" (khác với phiên hết hạn): hỏi lại rồi báo ở trang chủ.
  async function dangXuat(chuDong) {
    if (chuDong === true) {
      const dongY = await hopThoai.xacNhan({
        loai: 'thong-tin',
        nhan: '',
        tieuDe: 'Đăng xuất?',
        noiDung: 'Bạn sẽ cần đăng nhập lại để tiếp tục làm việc.',
        nutDongY: 'Đăng xuất',
      });
      if (!dongY) return;
      hopThoai.baoSauKhiChuyenTrang('Bạn đã đăng xuất.');
    }
    window.phienDangNhap.xoa();
    window.location.href = '/';
  }

  // ----- Hộp thoại thông tin tài khoản / đổi mật khẩu -----
  function ganHopThoaiTaiKhoan() {
    const modal = document.getElementById('sharedAccountModal');
    modal.querySelector('.shared-modal-close').addEventListener('click', dongTaiKhoan);
    modal.querySelectorAll('.shared-modal-cancel').forEach(btn => btn.addEventListener('click', dongTaiKhoan));
    modal.addEventListener('click', e => { if (e.target === modal) dongTaiKhoan(); });
    modal.querySelector('#sharedInfoForm').addEventListener('submit', saveAccountInfo);
    modal.querySelector('#sharedPasswordForm').addEventListener('submit', saveAccountPassword);
    modal.querySelectorAll('input[type="password"]').forEach(themNutHienMatKhau);
  }
  // Nút con mắt riêng cho ô mật khẩu: luôn hiện (nút có sẵn của Edge tự ẩn khi rời ô).
  const MAT_MO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const MAT_DONG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.4 17.4 0 0 0 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  function themNutHienMatKhau(input) {
    if (input.parentElement.classList.contains('gd-o-mat-khau')) return;
    const khung = document.createElement('span');
    khung.className = 'gd-o-mat-khau';
    input.before(khung);
    khung.appendChild(input);
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.className = 'gd-nut-mat';
    khung.appendChild(nut);
    const dat = hien => {
      input.type = hien ? 'text' : 'password';
      nut.innerHTML = hien ? MAT_DONG : MAT_MO;
      nut.setAttribute('aria-label', hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
      nut.title = hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';
      nut.classList.toggle('dang-hien', hien);
    };
    dat(false);
    nut.addEventListener('click', () => { dat(input.type === 'password'); input.focus(); });
    input.form?.addEventListener('reset', () => dat(false));
  }
  function moTaiKhoan(kind) {
    const modal = document.getElementById('sharedAccountModal');
    if (!modal) return;
    modal.querySelectorAll('[data-account-panel]').forEach(panel => panel.hidden = panel.dataset.accountPanel !== kind);
    modal.classList.add('open');
    if (kind === 'info') loadAccountInfo();
    else { modal.querySelector('#sharedPasswordForm').reset(); setAccountMessage('password', ''); }
  }
  function dongTaiKhoan() { document.getElementById('sharedAccountModal')?.classList.remove('open'); }
  function setAccountMessage(kind, message, success = false, dangTai = false) {
    const el = document.getElementById(kind === 'info' ? 'sharedInfoMessage' : 'sharedPasswordMessage');
    if (el) { el.textContent = message; el.classList.toggle('success', success); el.classList.toggle('gd-dang-tai', dangTai); }
  }
  async function accountRequest(url, options = {}) {
    const token = localStorage.getItem('token');
    const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { dangXuat(); throw new Error('Phiên đăng nhập đã hết hạn.'); }
    if (!response.ok) throw new Error(data.message || 'Không thể thực hiện yêu cầu.');
    return data;
  }
  async function loadAccountInfo() {
    setAccountMessage('info', 'Đang tải thông tin...', false, true);
    try {
      const data = await accountRequest('/api/tai-khoan');
      document.getElementById('sharedInfoName').value = data.ho_ten || '';
      document.getElementById('sharedInfoEmail').value = data.email || '';
      document.getElementById('sharedInfoRole').value = TEN_VAI_TRO[data.vai_tro] || data.vai_tro || '';
      setAccountMessage('info', '');
    } catch (error) { setAccountMessage('info', error.message); }
  }
  async function saveAccountInfo(event) {
    event.preventDefault(); setAccountMessage('info', '');
    try {
      const hoTen = document.getElementById('sharedInfoName').value.trim();
      const email = document.getElementById('sharedInfoEmail').value.trim();
      const data = await accountRequest('/api/tai-khoan', { method: 'PUT', body: JSON.stringify({ ho_ten: hoTen, email }) });
      Object.assign(account, { ho_ten: hoTen, email });
      localStorage.setItem('nguoi_dung', JSON.stringify(account));
      hienThongTinTaiKhoan(account);
      setAccountMessage('info', data.message || 'Cập nhật thông tin thành công.', true);
      // Báo cho trang hiện tại (ví dụ lời chào trên Tổng quan) cập nhật theo tên mới.
      window.dispatchEvent(new CustomEvent('tai-khoan-cap-nhat', { detail: { ...account } }));
    } catch (error) { setAccountMessage('info', error.message); }
  }
  async function saveAccountPassword(event) {
    event.preventDefault();
    const oldPassword = document.getElementById('sharedOldPassword').value;
    const newPassword = document.getElementById('sharedNewPassword').value;
    const confirmPassword = document.getElementById('sharedConfirmPassword').value;
    if (newPassword !== confirmPassword) return setAccountMessage('password', 'Mật khẩu xác nhận không khớp.');
    if (newPassword !== newPassword.trim()) return setAccountMessage('password', 'Mật khẩu không được có khoảng trắng ở đầu hoặc cuối.');
    const thieu = [];
    if (newPassword.length < 8) thieu.push('ít nhất 8 ký tự');
    if (!/[A-Z]/.test(newPassword)) thieu.push('1 chữ hoa');
    if (!/[a-z]/.test(newPassword)) thieu.push('1 chữ thường');
    if (!/[0-9]/.test(newPassword)) thieu.push('1 chữ số');
    if (!/[^A-Za-z0-9\s]/.test(newPassword)) thieu.push('1 ký tự đặc biệt');
    if (thieu.length) return setAccountMessage('password', 'Mật khẩu mới phải có ' + thieu.join(', ') + '.');
    setAccountMessage('password', '');
    try {
      const data = await accountRequest('/api/tai-khoan/mat-khau', { method: 'PUT', body: JSON.stringify({ mat_khau_cu: oldPassword, mat_khau_moi: newPassword }) });
      setAccountMessage('password', data.message || 'Đổi mật khẩu thành công.', true);
      document.getElementById('sharedPasswordForm').reset();
    } catch (error) { setAccountMessage('password', error.message); }
  }

  // ----- Trợ lý AI dùng chung cho mọi trang -----
  const aiHistoryKey = `lich_su_chat_ai_${accountKey || 'nguoi_dung'}`;
  const AI_LOI_CHAO = 'Xin chào! Tôi có thể trả lời về đợt tuyển dụng, JD, ứng viên, lịch phỏng vấn, đánh giá và số liệu tuyển dụng. Bạn cần hỗ trợ gì?';
  function readAIHistory() {
    try {
      const list = JSON.parse(localStorage.getItem(aiHistoryKey) || '[]');
      return Array.isArray(list) ? list.filter(m => ['user', 'assistant'].includes(m?.role) && typeof m?.text === 'string').slice(-20) : [];
    } catch { return []; }
  }
  function saveAIHistory(list) {
    try { localStorage.setItem(aiHistoryKey, JSON.stringify(list.slice(-20))); } catch { }
  }
  function ganTroLyAIChung() {
    const overlay = document.getElementById('sharedAiOverlay');
    overlay.querySelector('.shared-ai-close').addEventListener('click', closeAI);
    overlay.addEventListener('click', e => { if (e.target === overlay) closeAI(); });
    overlay.querySelector('#sharedAiForm').addEventListener('submit', sendAI);
    // Enter để gửi, Shift + Enter để xuống dòng.
    overlay.querySelector('#sharedAiInput').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); overlay.querySelector('#sharedAiForm').requestSubmit(); }
    });
  }
  function renderAIHistory() {
    const list = document.getElementById('sharedAiMessages');
    list.replaceChildren();
    addMessage(AI_LOI_CHAO, 'assistant');
    readAIHistory().forEach(m => addMessage(m.text, m.role));
  }
  function openAI() {
    const overlay = document.getElementById('sharedAiOverlay');
    if (!overlay) return;
    renderAIHistory();
    overlay.classList.add('open');
    setTimeout(() => document.getElementById('sharedAiInput')?.focus(), 50);
  }
  function closeAI() { document.getElementById('sharedAiOverlay')?.classList.remove('open'); }
  function addMessage(text, who) {
    const p = document.createElement('p');
    p.className = 'shared-ai-message' + (who === 'user' ? ' user' : '');
    p.textContent = text;
    const list = document.getElementById('sharedAiMessages');
    list.appendChild(p); list.scrollTop = list.scrollHeight;
  }
  async function sendAI(event) {
    event.preventDefault();
    const input = document.getElementById('sharedAiInput');
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const errorBox = document.getElementById('sharedAiError');
    const question = input.value.trim();
    if (!question || button.disabled) return;
    const token = localStorage.getItem('token');
    const history = readAIHistory();
    history.push({ role: 'user', text: question });
    saveAIHistory(history);
    addMessage(question, 'user'); input.value = ''; errorBox.textContent = '';
    button.disabled = true;
    try {
      const response = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ messages: history.slice(-10) }) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) { dangXuat(); return; }
      if (!response.ok) throw new Error(data.message || 'Không thể gửi câu hỏi đến AI.');
      const reply = data.reply || 'AI chưa có câu trả lời.';
      history.push({ role: 'assistant', text: reply });
      saveAIHistory(history);
      addMessage(reply, 'assistant');
    } catch (error) { errorBox.textContent = error.message || 'Không thể kết nối đến AI.'; }
    finally { button.disabled = false; input.focus(); }
  }
})();

/* =========================================================
   Ô ngày (dd/mm/yyyy) và ô giờ (HH:mm): sửa từng phần.
   Bấm vào ngày / tháng / năm / giờ / phút → phần đó được bôi đậm, gõ số mới để thay
   (ví dụ bấm vào 18 rồi gõ 19 → ngày 19). Gõ đủ 2 số tự sang phần kế tiếp.
   Mũi tên trái / phải: chuyển phần · Mũi tên lên / xuống: tăng / giảm · Xóa lùi: xóa cả ô để nhập lại.
   Ô chưa nhập đủ thì vẫn gõ bình thường như trước.
   ========================================================= */
(function ganSuaTungPhanNgayGio() {
  const CHON = 'input[placeholder="dd/mm/yyyy"], input[placeholder="HH:mm"]';
  const KIEU = {
    ngay: { mau: /^\d{2}\/\d{2}\/\d{4}$/, phan: [[0, 2], [3, 5], [6, 10]], min: [1, 1, 1900], max: [31, 12, 2100], dauToiDa: [3, 1, 9] },
    gio: { mau: /^\d{2}:\d{2}$/, phan: [[0, 2], [3, 5]], min: [0, 0], max: [23, 59], dauToiDa: [2, 5] },
  };
  const layO = target => (target instanceof HTMLInputElement && target.matches(CHON) && !target.disabled && !target.readOnly ? target : null);
  const kieuCua = o => KIEU[o.placeholder === 'HH:mm' ? 'gio' : 'ngay'];
  const duNgay = o => kieuCua(o).mau.test(o.value);
  const trangThai = o => (o.__phanNgayGio ||= { i: 0, dem: '', daSua: false });

  // Phần đang đứng: phần chứa vùng chọn; -1 nếu vùng chọn trùm qua nhiều phần.
  function phanDangChon(o) {
    const { phan } = kieuCua(o);
    const dau = o.selectionStart ?? 0, cuoi = o.selectionEnd ?? dau;
    return phan.findIndex(([a, b]) => dau >= a && cuoi <= b);
  }

  function chonPhan(o, i) {
    const { phan } = kieuCua(o);
    const [a, b] = phan[Math.max(0, Math.min(i, phan.length - 1))];
    try { o.setSelectionRange(a, b); } catch { /* ô bị ẩn */ }
  }

  function ghiPhan(o, i, chuoiSo) {
    const [a, b] = kieuCua(o).phan[i];
    const moi = o.value.slice(0, a) + chuoiSo.padStart(b - a, '0').slice(-(b - a)) + o.value.slice(b);
    if (moi !== o.value) {
      o.value = moi;
      trangThai(o).daSua = true;
      o.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function kepGiaTri(o, i, so) {
    const k = kieuCua(o);
    return Math.min(k.max[i], Math.max(k.min[i], so));
  }

  // Chốt phần đang gõ dở (ví dụ mới gõ "0" cho ngày → 01).
  function chotDangGo(o) {
    const tt = trangThai(o);
    if (!tt.dem || !duNgay(o)) { tt.dem = ''; return; }
    ghiPhan(o, tt.i, String(kepGiaTri(o, tt.i, Number(tt.dem))));
    tt.dem = '';
  }

  function sangPhan(o, i) {
    chotDangGo(o);
    const tt = trangThai(o);
    tt.i = Math.max(0, Math.min(i, kieuCua(o).phan.length - 1));
    chonPhan(o, tt.i);
  }

  function goSo(o, chuSo) {
    const k = kieuCua(o);
    const tt = trangThai(o);
    const i = phanDangChon(o);
    if (i !== tt.i) { tt.i = i; tt.dem = ''; }
    const [a, b] = k.phan[i];
    const doDai = b - a;
    tt.dem += chuSo;
    const cuoiCung = i === k.phan.length - 1;
    const xongPhan = tt.dem.length >= doDai || (tt.dem.length === 1 && Number(chuSo) > k.dauToiDa[i]);
    if (!xongPhan) {
      ghiPhan(o, i, tt.dem);
      chonPhan(o, i);
      return;
    }
    ghiPhan(o, i, String(kepGiaTri(o, i, Number(tt.dem))));
    tt.dem = '';
    if (!cuoiCung) tt.i = i + 1;
    chonPhan(o, tt.i);
  }

  let dangBamChuot = false;
  document.addEventListener('pointerdown', event => { if (layO(event.target)) dangBamChuot = true; }, true);
  document.addEventListener('pointerup', () => setTimeout(() => { dangBamChuot = false; }, 0), true);

  document.addEventListener('focusin', event => {
    const o = layO(event.target);
    if (!o) return;
    const tt = trangThai(o);
    tt.dem = ''; tt.daSua = false;
    if (dangBamChuot) return; // bấm chuột: để sự kiện click chọn đúng phần được bấm
    setTimeout(() => { if (document.activeElement === o && duNgay(o)) { tt.i = 0; chonPhan(o, 0); } }, 0);
  }, true);

  document.addEventListener('click', event => {
    dangBamChuot = false;
    const o = layO(event.target);
    if (!o || !duNgay(o)) return;
    if (o.selectionStart !== o.selectionEnd && phanDangChon(o) < 0) return; // đang kéo chọn nhiều phần
    const { phan } = kieuCua(o);
    const viTri = o.selectionStart ?? 0;
    let i = phan.findIndex(([, b]) => viTri <= b);
    if (i < 0) i = phan.length - 1;
    chotDangGo(o);
    const tt = trangThai(o);
    tt.i = i; tt.dem = '';
    chonPhan(o, i);
  }, true);

  document.addEventListener('beforeinput', event => {
    const o = layO(event.target);
    if (!o || !duNgay(o) || phanDangChon(o) < 0) return; // ô chưa đủ hoặc đang chọn cả ô: gõ như bình thường
    const loai = event.inputType || '';
    if (loai === 'insertText' && event.data) {
      event.preventDefault();
      const kyTu = event.data.slice(-1);
      if (/\d/.test(kyTu)) goSo(o, kyTu);
      else if ('/:.- '.includes(kyTu)) sangPhan(o, trangThai(o).i + 1);
      return;
    }
    if (loai.startsWith('delete')) {
      event.preventDefault();
      trangThai(o).dem = '';
      o.value = '';
      trangThai(o).daSua = true;
      o.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, true);

  document.addEventListener('keydown', event => {
    const o = layO(event.target);
    if (!o || !duNgay(o) || event.altKey || event.ctrlKey || event.metaKey) return;
    const k = kieuCua(o);
    const tt = trangThai(o);
    const hienTai = phanDangChon(o) < 0 ? tt.i : phanDangChon(o);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (event.shiftKey) return;
      event.preventDefault();
      sangPhan(o, hienTai + (event.key === 'ArrowRight' ? 1 : -1));
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      chotDangGo(o);
      const [a, b] = k.phan[hienTai];
      const buoc = event.key === 'ArrowUp' ? 1 : -1;
      let so = Number(o.value.slice(a, b)) + buoc;
      if (so > k.max[hienTai]) so = k.min[hienTai];
      if (so < k.min[hienTai]) so = k.max[hienTai];
      ghiPhan(o, hienTai, String(so));
      tt.i = hienTai;
      chonPhan(o, hienTai);
    }
  }, true);

  document.addEventListener('focusout', event => {
    const o = layO(event.target);
    if (!o) return;
    chotDangGo(o);
    const tt = trangThai(o);
    if (tt.daSua) {
      tt.daSua = false;
      o.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, true);
})();

/*
 * Phần hiển thị bản mô tả công việc (JD) dùng chung cho:
 *   - popup JD ở trang chủ (/trang-chu/trang-chu.js)
 *   - popup "Thông tin đợt tuyển dụng" ở trang Quản lý tuyển dụng (/dot-tuyen/dot-tuyen.js)
 * Giao diện (lớp .tc-jd-*, .tc-the-icon) nằm trong /shared/giao-dien.css.
 * Nội dung JD chỉ được gán bằng textContent, không chèn HTML từ dữ liệu.
 */
(function() {
  const ICON = {
    bo_phan: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    dia_diem: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    loai_hinh: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    muc_luong: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    thoi_gian: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    ung_vien: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    han: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 5-5"/>',
  };

  const dinhDangNgay = iso => {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  };
  const ngayTu = iso => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const homNay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const soNgayGiua = (a, b) => Math.round((b - a) / 86400000);
  const tenGon = ten => String(ten || "Đợt tuyển dụng").replace(/^tuyển dụng\s+/i, "").trim() || "Đợt tuyển dụng";

  // Chữ viết tắt của đợt (bỏ chữ "Tuyển dụng" ở đầu): "Tuyển dụng Thực tập sinh" -> "TT".
  function chuVietTat(ten) {
    const tu = tenGon(ten).split(/\s+/).filter(t => /[\p{L}\p{N}]/u.test(t));
    return ((tu[0] || "?")[0] + (tu[1] ? tu[1][0] : "")).toLocaleUpperCase("vi");
  }

  // Nhãn thời gian: "Còn 15 ngày", "Đã kết thúc"... daDong: đợt đã kết thúc hay chưa.
  function nhanThoiGian(dot, daDong) {
    if (daDong) return { chu: "Đã kết thúc", lop: "het" };
    const batDau = ngayTu(dot.ngay_bat_dau), ketThuc = ngayTu(dot.ngay_ket_thuc), nay = homNay();
    if (batDau && batDau > nay) return { chu: `Mở sau ${soNgayGiua(nay, batDau)} ngày`, lop: "sap" };
    if (!ketThuc) return { chu: "Đang nhận hồ sơ", lop: "con" };
    const con = soNgayGiua(nay, ketThuc);
    if (con <= 0) return { chu: "Hạn cuối hôm nay", lop: "gap" };
    return { chu: `Còn ${con} ngày`, lop: con <= 7 ? "gap" : "con" };
  }

  function oTomTat(icon, nhan, giaTri, lop) {
    const o = document.createElement("div");
    o.className = "tc-jd-o" + (lop ? " la-" + lop : "");
    o.innerHTML = `<svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg><span><small></small><b></b></span>`;
    o.querySelector("small").textContent = nhan;
    o.querySelector("b").textContent = giaTri;
    o.querySelector("b").title = giaTri;
    return o;
  }

  // Các ô tóm tắt: trạng thái, bộ phận, địa điểm, hình thức, lương, thời gian tuyển, số ứng viên.
  function taoTomTat(dot, jd, daDong) {
    const tg = nhanThoiGian(dot, daDong);
    const bd = dinhDangNgay(dot.ngay_bat_dau), kt = dinhDangNgay(dot.ngay_ket_thuc);
    const thoiGian = bd && kt ? `${bd} – ${kt}` : (bd || kt || "Chưa có thời gian");
    const o = [oTomTat("han", "Trạng thái", tg.chu, daDong ? "het" : (tg.lop === "gap" ? "gap" : "dang"))];
    if (jd?.bo_phan) o.push(oTomTat("bo_phan", "Bộ phận", jd.bo_phan));
    if (jd?.dia_diem) o.push(oTomTat("dia_diem", "Địa điểm", jd.dia_diem));
    if (jd?.loai_hinh) o.push(oTomTat("loai_hinh", "Hình thức", jd.loai_hinh));
    if (jd?.muc_luong) o.push(oTomTat("muc_luong", "Mức lương", jd.muc_luong));
    o.push(oTomTat("thoi_gian", "Thời gian tuyển", thoiGian, "thoi-gian"));
    o.push(oTomTat("ung_vien", "Đã ứng tuyển", `${Number(dot.so_ung_vien || 0).toLocaleString("vi-VN")} ứng viên`));
    return o;
  }

  // Văn bản JD -> đoạn văn + danh sách gạch đầu dòng.
  function taoNoiDungVanBan(vanBan) {
    const khung = document.createDocumentFragment();
    let ds = null;
    String(vanBan || "").replace(/\r/g, "").split("\n").forEach(dong => {
      const chu = dong.trim();
      if (!chu) { ds = null; return; }
      const gach = chu.match(/^([-•*+●▪]|\d+[.)])\s+(.*)$/);
      if (gach) {
        if (!ds) { ds = document.createElement("ul"); khung.appendChild(ds); }
        const li = document.createElement("li"); li.textContent = gach[2]; ds.appendChild(li);
        return;
      }
      ds = null;
      const p = document.createElement("p");
      if (/:$/.test(chu) && chu.length < 80) { const b = document.createElement("strong"); b.textContent = chu; p.appendChild(b); }
      else p.textContent = chu;
      khung.appendChild(p);
    });
    return khung;
  }

  function mucJD(tieuDe, noiDung) {
    const muc = document.createElement("section");
    muc.className = "tc-jd-muc";
    const h = document.createElement("h3"); h.textContent = tieuDe;
    muc.append(h, noiDung);
    return muc;
  }

  function oTrong(chu) {
    const p = document.createElement("p"); p.className = "tc-jd-trong"; p.textContent = chu;
    return p;
  }

  // Các mục: Mô tả công việc, Yêu cầu ứng viên, Quyền lợi, Kỹ năng.
  // tuyChon: { moTaDot: mô tả đợt (dùng khi chưa có JD), dangTai: đang chờ tải, chuTrong: câu khi chưa có JD }
  function taoNoiDung(jd, tuyChon = {}) {
    const noiDung = [];
    if (jd?.mo_ta) noiDung.push(mucJD("Mô tả công việc", taoNoiDungVanBan(jd.mo_ta)));
    if (jd?.yeu_cau) noiDung.push(mucJD("Yêu cầu ứng viên", taoNoiDungVanBan(jd.yeu_cau)));
    if (jd?.quyen_loi) noiDung.push(mucJD("Quyền lợi", taoNoiDungVanBan(jd.quyen_loi)));
    if (jd?.ky_nang) {
      const the = document.createElement("div"); the.className = "tc-jd-ky-nang";
      String(jd.ky_nang).split(/[,;\n]/).map(t => t.trim()).filter(Boolean).forEach(t => {
        const sp = document.createElement("span"); sp.textContent = t; the.appendChild(sp);
      });
      noiDung.push(mucJD("Kỹ năng", the));
    }
    if (!noiDung.length && tuyChon.moTaDot) noiDung.push(mucJD("Giới thiệu đợt tuyển dụng", taoNoiDungVanBan(tuyChon.moTaDot)));
    if (!noiDung.length) {
      noiDung.push(oTrong(tuyChon.dangTai ? "Đang tải bản mô tả công việc..." : (tuyChon.chuTrong || "Đợt tuyển dụng này chưa có bản mô tả công việc.")));
    }
    return noiDung;
  }

  window.JDXem = { chuVietTat, nhanThoiGian, taoTomTat, taoNoiDung, oTrong, dinhDangNgay, tenGon };
})();
