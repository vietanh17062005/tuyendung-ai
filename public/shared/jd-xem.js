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
