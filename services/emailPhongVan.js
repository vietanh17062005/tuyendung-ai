const nodemailer = require("nodemailer");

let transporter = null;

function layTransporter() {
  const email = String(process.env.GMAIL_USER || "").trim();
  const appPassword = String(process.env.GMAIL_APP_PASSWORD || "")
    .replace(/\s+/g, "");

  if (!email || !appPassword) {
    throw new Error(
      "Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD trong file .env.",
    );
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: email,
        pass: appPassword,
      },
    });
  }

  return transporter;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function formatDateTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Chưa xác định";
  }

  // Ví dụ: 08:30 Thứ Hai, 05/01/2026
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

async function guiThuMoiPhongVan({ lich, nguoiPhongVan = [] }) {
  const transporter = layTransporter();
  const emailNguoiGui = String(process.env.GMAIL_USER || "").trim();
  const emailUngVien = String(lich.email_ung_vien || "").trim();

  if (!emailUngVien) {
    throw new Error("Ứng viên chưa có địa chỉ email, chưa thể gửi thư mời.");
  }

  const thoiGian = formatDateTime(lich.thoi_gian || lich.bat_dau);
  const hinhThuc = lich.hinh_thuc === "offline" ? "Trực tiếp" : "Trực tuyến";
  // Chưa có địa điểm / link họp: không ghi "Sẽ được xác nhận…" vào bảng,
  // mà bỏ dòng đó và báo ứng viên sẽ nhận thông tin sau.
  const diaDiem = String(lich.dia_diem || "").trim();
  const loiHenDiaDiem = diaDiem
    ? ""
    : lich.hinh_thuc === "offline"
      ? "Địa chỉ phỏng vấn sẽ được chúng tôi gửi tới bạn sớm nhất."
      : "Đường dẫn tham gia phỏng vấn sẽ được chúng tôi gửi tới bạn sớm nhất.";
  const tenUngVien = lich.ten_ung_vien || "bạn";
  const tenNguoiPhongVan = nguoiPhongVan
    .map((person) => person.ho_ten)
    .filter(Boolean)
    .join(", ") || "Bộ phận tuyển dụng";
  const subject = `Thư mời phỏng vấn — ${tenUngVien}`;

  const plainText = [
    `Chào ${tenUngVien},`,
    "",
    "Cảm ơn bạn đã quan tâm đến cơ hội làm việc cùng chúng tôi.",
    "Chúng tôi trân trọng mời bạn tham gia buổi phỏng vấn với thông tin như sau:",
    "",
    `Thời gian: ${thoiGian}`,
    `Hình thức: ${hinhThuc}`,
    ...(diaDiem ? [`Địa điểm / đường dẫn: ${diaDiem}`] : []),
    `Người phỏng vấn: ${tenNguoiPhongVan}`,
    `Ghi chú: ${lich.ghi_chu || "Không có"}`,
    "",
    ...(loiHenDiaDiem ? [loiHenDiaDiem, ""] : []),
    "Trân trọng,",
    "Bộ phận Tuyển dụng",
  ].join("\n");

  const html = `
        <div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.7;max-width:680px;margin:0 auto">
            <h2 style="color:#1d4ed8;margin-bottom:20px">Thư mời phỏng vấn</h2>
            <p>Chào <strong>${escapeHtml(tenUngVien)}</strong>,</p>
            <p>Cảm ơn bạn đã quan tâm đến cơ hội làm việc cùng chúng tôi. Chúng tôi trân trọng mời bạn tham gia buổi phỏng vấn với thông tin sau:</p>
            <table style="border-collapse:collapse;width:100%;margin:20px 0">
                <tr><td style="padding:10px;border:1px solid #dbe3ef;background:#f8fafc"><strong>Thời gian</strong></td><td style="padding:10px;border:1px solid #dbe3ef">${escapeHtml(thoiGian)}</td></tr>
                <tr><td style="padding:10px;border:1px solid #dbe3ef;background:#f8fafc"><strong>Hình thức</strong></td><td style="padding:10px;border:1px solid #dbe3ef">${escapeHtml(hinhThuc)}</td></tr>
                ${diaDiem ? `<tr><td style="padding:10px;border:1px solid #dbe3ef;background:#f8fafc"><strong>Địa điểm / đường dẫn</strong></td><td style="padding:10px;border:1px solid #dbe3ef">${escapeHtml(diaDiem)}</td></tr>` : ""}
                <tr><td style="padding:10px;border:1px solid #dbe3ef;background:#f8fafc"><strong>Người phỏng vấn</strong></td><td style="padding:10px;border:1px solid #dbe3ef">${escapeHtml(tenNguoiPhongVan)}</td></tr>
            </table>
            ${loiHenDiaDiem ? `<p>${escapeHtml(loiHenDiaDiem)}</p>` : ""}
            ${lich.ghi_chu ? `<p>${escapeHtml(lich.ghi_chu)}</p>` : ""}
            <p>Trân trọng,<br><strong>Bộ phận Tuyển dụng</strong></p>
        </div>
    `;

  const cc = [...new Set(
    nguoiPhongVan
      .map((person) => String(person.email || "").trim())
      .filter((email) => email && email !== emailUngVien && email !== emailNguoiGui),
  )];

  const result = await transporter.sendMail({
    from: `AI Recruitment Hub <${emailNguoiGui}>`,
    to: emailUngVien,
    cc: cc.length ? cc : undefined,
    subject,
    text: plainText,
    html,
  });

  return {
    messageId: result.messageId,
  };
}

async function guiThuMatKhauMoi({ email, hoTen, matKhau, taiKhoanMoi = false }) {
  const emailNhan = String(email || "").trim();
  if (!emailNhan) throw new Error("Tài khoản chưa có email đăng ký.");

  const transporter = layTransporter();
  const emailNguoiGui = String(process.env.GMAIL_USER || "").trim();
  const ten = String(hoTen || "").trim() || "bạn";

  // Tài khoản mới: thư theo mẫu "Thông tin tài khoản đăng nhập hệ thống".
  if (taiKhoanMoi) {
    const camOn = "Quản trị viên đã khởi tạo thành công tài khoản của bạn trên hệ thống. Dưới đây là thông tin dùng để đăng nhập:";
    const doiMatKhau = "Để đảm bảo an toàn bảo mật, bạn vui lòng đăng nhập và đổi mật khẩu ngay trong mục Tài khoản ở lần truy cập đầu tiên.";
    const hoTro = "Nếu gặp bất kỳ khó khăn nào trong quá trình đăng nhập, vui lòng phản hồi trực tiếp qua email này để được hỗ trợ.";
    const result = await transporter.sendMail({
      from: `AI Recruitment Hub <${emailNguoiGui}>`,
      to: emailNhan,
      subject: "Thông tin tài khoản đăng nhập hệ thống",
      text: [
        `Chào ${ten},`,
        "",
        camOn,
        "",
        `Email đăng nhập: ${emailNhan}`,
        "",
        `Mật khẩu tạm thời: ${matKhau}`,
        "",
        doiMatKhau,
        "",
        hoTro,
        "",
        "Trân trọng,",
        "",
        "Ban Quản trị Hệ thống",
      ].join("\n"),
      html: `
        <div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.7;max-width:560px;margin:0 auto">
            <p>Chào <strong>${escapeHtml(ten)}</strong>,</p>
            <p>${escapeHtml(camOn)}</p>
            <p>Email đăng nhập: <strong>${escapeHtml(emailNhan)}</strong></p>
            <p>Mật khẩu tạm thời: <strong style="font-family:monospace;font-size:16px">${escapeHtml(matKhau)}</strong></p>
            <p>${escapeHtml(doiMatKhau)}</p>
            <p>${escapeHtml(hoTro)}</p>
            <p>Trân trọng,<br><strong>Ban Quản trị Hệ thống</strong></p>
        </div>
    `,
    });
    return { messageId: result.messageId };
  }

  const moDau = taiKhoanMoi
    ? "Quản trị viên vừa tạo cho bạn một tài khoản trên AI Recruitment Hub."
    : "Mật khẩu tài khoản của bạn vừa được quản trị viên đặt lại.";
  const nhanMatKhau = taiKhoanMoi ? "Mật khẩu" : "Mật khẩu mới";

  const result = await transporter.sendMail({
    from: `AI Recruitment Hub <${emailNguoiGui}>`,
    to: emailNhan,
    subject: taiKhoanMoi
      ? "Tài khoản AI Recruitment Hub của bạn đã được tạo"
      : "Mật khẩu mới cho tài khoản AI Recruitment Hub",
    text: [
      `Chào ${ten},`,
      "",
      moDau,
      ...(taiKhoanMoi ? [`Email đăng nhập: ${emailNhan}`] : []),
      `${nhanMatKhau}: ${matKhau}`,
      "",
      "Hãy đăng nhập và đổi mật khẩu ngay trong mục Tài khoản.",
      "",
      "Trân trọng,",
      "AI Recruitment Hub",
    ].join("\n"),
    html: `
        <div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.7;max-width:560px;margin:0 auto">
            <h2 style="color:#1d4ed8;margin-bottom:16px">${taiKhoanMoi ? "Tài khoản mới" : "Mật khẩu mới"}</h2>
            <p>Chào <strong>${escapeHtml(ten)}</strong>,</p>
            <p>${escapeHtml(moDau)}</p>
            ${taiKhoanMoi ? `<p>Email đăng nhập: <strong>${escapeHtml(emailNhan)}</strong></p>` : ""}
            <p>${nhanMatKhau}: <strong style="font-family:monospace;font-size:16px">${escapeHtml(matKhau)}</strong></p>
            <p>Hãy đăng nhập và đổi mật khẩu ngay trong mục Tài khoản.</p>
            <p>Trân trọng,<br><strong>AI Recruitment Hub</strong></p>
        </div>
    `,
  });

  return { messageId: result.messageId };
}

module.exports = {
  guiThuMoiPhongVan,
  guiThuMatKhauMoi,
};
