require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json({ limit: "5mb" }));
// Trang đăng nhập riêng đã bỏ: đăng nhập bằng popup ở trang chủ. /login chuyển về "/" (không thêm đuôi),
// cookie ngắn hạn "tcv_mo_dang_nhap" báo trang chủ mở sẵn popup. Dùng 302 để trình duyệt không ghi nhớ chuyển hướng.
app.get(/^\/login(\/.*)?$/, function(req, res) {
  res.cookie("tcv_mo_dang_nhap", "1", { maxAge: 60 * 1000, path: "/", sameSite: "lax", secure: req.secure });
  res.redirect(302, "/");
});
// Đường dẫn gọn, không đuôi .html: /trang-chu/trang-chu.html → /, /dashboard/dashboard.html → /dashboard/ ...
app.get(["/trang-chu", "/trang-chu/", "/index.html", /^\/([a-z-]+)\/\1\.html$/], function(req, res, next) {
  const thuMuc = (req.path.match(/^\/([a-z-]+)\//) || [])[1];
  const dich = !thuMuc || thuMuc === "trang-chu" ? "/" : `/${thuMuc}/`;
  const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
  res.redirect(301, dich + query);
});
app.use(express.static(path.join(__dirname, "public"), { index: false }));

// Các trang giao diện
const trangHTML = {
  "/": "trang-chu/trang-chu.html",
  "/dashboard/": "dashboard/dashboard.html",
  "/dot-tuyen/": "dot-tuyen/dot-tuyen.html",
  "/nguoi-dung/": "nguoi-dung/nguoi-dung.html",
};

Object.entries(trangHTML).forEach(function([route, file]) {
  app.get(route, function(req, res) {
    res.sendFile(path.join(__dirname, "public", file));
  });
});

app.get("/danh-gia/", function(req, res) {
  res.redirect("/dot-tuyen/");
});

// API
app.use("/api/auth", require("./routes/auth"));
app.use("/api/tai-khoan", require("./routes/taiKhoan"));
app.use("/api/nguoi-dung", require("./routes/nguoiDung"));
app.use("/api/dot-tuyen", require("./routes/dotTuyen"));
app.use("/api/jd", require("./routes/jd"));
app.use("/api/ung-vien", require("./routes/ungVien"));
app.use("/api/cv", require("./routes/cv"));
app.use("/api/phong-van", require("./routes/phongVan"));
app.use("/api/danh-gia", require("./routes/danhGia"));
app.use("/api/ai", require("./routes/ai"));
app.use("/api/dashboard", require("./routes/dashboard"));
// Trang chủ công khai: danh sách đợt tuyển dụng, không cần đăng nhập.
app.use("/api/cong-khai", require("./routes/congKhai"));

app.use("/api", function(req, res) {
  res.status(404).json({
    message: `Không tìm thấy API ${req.method} ${req.originalUrl}. Hãy kiểm tra phiên bản máy chủ đang chạy.`,
  });
});

app.use(function(error, req, res, next) {
  // Lỗi do dữ liệu gửi lên (JSON sai cú pháp: 400, quá 5 MB: 413) trả đúng mã thay vì 500.
  const status = Number(error?.status || error?.statusCode) || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({
    message: status === 413 ? "Dữ liệu gửi lên quá lớn." : status < 500 ? "Dữ liệu gửi lên không hợp lệ." : "Lỗi máy chủ",
  });
});

if (process.env.NODE_ENV !== "production") {
  app.listen(process.env.PORT || 3000, function() {
    console.log(`Máy chủ đang chạy tại http://localhost:${process.env.PORT || 3000}`);
  });
}

module.exports = app;
