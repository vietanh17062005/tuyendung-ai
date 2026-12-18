const express = require("express");
const db = require("../database/db");
const { goiAI } = require("../services/ai");
const { kiemTraDangNhap } = require("../middleware/auth");

const router = express.Router();

// Trợ lý "Hỏi AI" dùng chung cho mọi trang: dựng ngữ cảnh theo quyền rồi hỏi AI.
function layThongBaoLoi(error) {

  return (

    error?.message ||

    error?.response?.data?.error?.message ||

    "Không thể kết nối Gemini AI"

  );

}

async function goiConfiguredAI(options) {

  const jsonMode = options.config?.responseMimeType === "application/json";

  const response = await goiAI(

    jsonMode

      ? "Bạn là trợ lý AI chuyên nghiệp cho tuyển dụng. Tuân thủ chính xác định dạng JSON được yêu cầu."

      : "Bạn là trợ lý AI chuyên nghiệp cho tuyển dụng. Trả lời ngắn gọn, rõ ràng và đúng ngữ cảnh.",

    String(options.contents || ""),

    8192,

    { jsonMode },

  );

  return { text: response.text, provider: response.provider };

}

router.post(

  "/chat",

  kiemTraDangNhap,

  async function(req, res) {

    try {

      const messages = req.body?.messages;

      if (

        !Array.isArray(messages) ||

        messages.length === 0 ||

        messages.length > 10 ||

        messages[messages.length - 1]?.role !== "user"

      ) {

        return res.status(400).json({

          message: "Vui lòng gửi tối đa 10 tin nhắn và kết thúc bằng câu hỏi.",

        });

      }

      const vaiTro = req.nguoiDung?.vai_tro;

      const nguoiDungId = Number(req.nguoiDung?.id);

      if (!["admin", "manager", "hr", "interviewer"].includes(vaiTro)) {

        return res.status(403).json({

          message: "Vai trò tài khoản không được phép sử dụng trợ lý tuyển dụng.",

        });

      }

      const chiXemUngVienDuocPhanCong = vaiTro === "interviewer";

      if (chiXemUngVienDuocPhanCong && (!Number.isInteger(nguoiDungId) || nguoiDungId <= 0)) {

        return res.status(403).json({

          message: "Không xác định được tài khoản phỏng vấn để giới hạn dữ liệu.",

        });

      }

      const dieuKienUngVien = chiXemUngVienDuocPhanCong

        ? `EXISTS (

            SELECT 1

            FROM phong_van pv

            INNER JOIN phong_van_nguoi_tham_gia pvt ON pvt.phong_van_id = pv.id

            WHERE pv.ung_vien_id = uv.id AND pvt.nguoi_dung_id = ?

          )`

        : "1 = 1";

      const thamSoUngVien = chiXemUngVienDuocPhanCong ? [nguoiDungId] : [];

      const [tongUngVienRows] = await db.query(

        `SELECT COUNT(*) AS so_luong FROM ung_vien uv WHERE ${dieuKienUngVien}`,

        thamSoUngVien,

      );

      const [ungVienTheoTrangThai] = await db.query(

        `SELECT uv.trang_thai, COUNT(*) AS so_luong

         FROM ung_vien uv

         WHERE ${dieuKienUngVien}

         GROUP BY uv.trang_thai`,

        thamSoUngVien,

      );

      const cotDotTuyen = await db.query("SHOW COLUMNS FROM dot_tuyen");

      const cacCotDotTuyen = cotDotTuyen[0].map((cot) => cot.Field);

      const cotTenDotTuyen = cacCotDotTuyen.includes("ten") ? "ten" : "ten_dot";

      const cotNgaySuaDotTuyen = cacCotDotTuyen.includes("ngay_cap_nhat")

        ? "ngay_cap_nhat"

        : cacCotDotTuyen.includes("ngay_sua")

          ? "ngay_sua"

          : "ngay_tao";

      const cotJD = await db.query("SHOW COLUMNS FROM jd");

      const cacCotJD = cotJD[0].map((cot) => cot.Field);

      const cotNgaySuaJD = cacCotJD.includes("ngay_cap_nhat")

        ? "ngay_cap_nhat"

        : cacCotJD.includes("ngay_sua")

          ? "ngay_sua"

          : "ngay_tao";

      const dieuKienViTriDuocGiao = chiXemUngVienDuocPhanCong

        ? `AND dt.id IN (

            SELECT DISTINCT uv.dot_tuyen_id

            FROM phong_van pv

            INNER JOIN ung_vien uv ON uv.id = pv.ung_vien_id

            INNER JOIN phong_van_nguoi_tham_gia pvt ON pvt.phong_van_id = pv.id

            WHERE pvt.nguoi_dung_id = ?

          )`

        : "";

      const thamSoViTri = chiXemUngVienDuocPhanCong ? [nguoiDungId] : [];

      const [viTriDangTuyen] = await db.query(

        `SELECT jd.tieu_de, jd.mo_ta, jd.yeu_cau, jd.tieu_chi,

                dt.${cotTenDotTuyen} AS ten_dot_tuyen,

                jd.trang_thai AS trang_thai_jd,

                jd.${cotNgaySuaJD} AS ngay_cap_nhat

         FROM jd

         INNER JOIN dot_tuyen dt ON dt.id = jd.dot_tuyen_id

         WHERE dt.trang_thai = 'dang_tuyen' AND jd.trang_thai = 'da_duyet'

           ${dieuKienViTriDuocGiao}

         ORDER BY dt.ngay_bat_dau DESC, jd.id DESC

         LIMIT 12`,

        thamSoViTri,

      );

      const [dotTuyenDangMo] = await db.query(

        `SELECT dt.${cotTenDotTuyen} AS ten_dot_tuyen, COUNT(jd.id) AS so_vi_tri

         FROM dot_tuyen dt

         LEFT JOIN jd ON jd.dot_tuyen_id = dt.id AND jd.trang_thai = 'da_duyet'

         WHERE dt.trang_thai = 'dang_tuyen'

           ${dieuKienViTriDuocGiao}

         GROUP BY dt.id, dt.${cotTenDotTuyen}

         ORDER BY MAX(dt.ngay_bat_dau) DESC, dt.id DESC

         LIMIT 12`,

        thamSoViTri,

      );

      // ----- Toàn bộ dữ liệu tuyển dụng để trợ lý AI trả lời được mọi nội dung trên mọi trang -----
      // Interviewer chỉ thấy đợt / ứng viên / lịch có phân công cho mình; danh sách tài khoản chỉ dành cho admin.
      const catChu = (giaTri, toiDa = 400) => {
        if (giaTri === null || giaTri === undefined) return null;
        const chu = typeof giaTri === "string" ? giaTri : JSON.stringify(giaTri);
        const gon = chu.replace(/\s+/g, " ").trim();
        if (!gon) return null;
        return gon.length > toiDa ? gon.slice(0, toiDa) + "…" : gon;
      };
      const ngayVN = (giaTri, coGio = false) => {
        if (!giaTri) return null;
        const d = new Date(giaTri);
        if (Number.isNaN(d.getTime())) return String(giaTri);
        return new Intl.DateTimeFormat("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          day: "2-digit", month: "2-digit", year: "numeric",
          ...(coGio ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
        }).format(d);
      };
      const dieuKienDotDuocGiao = chiXemUngVienDuocPhanCong
        ? `WHERE dt.id IN (
            SELECT DISTINCT uv.dot_tuyen_id FROM phong_van pv
            INNER JOIN ung_vien uv ON uv.id = pv.ung_vien_id
            INNER JOIN phong_van_nguoi_tham_gia pvt ON pvt.phong_van_id = pv.id
            WHERE pvt.nguoi_dung_id = ?)`
        : "";
      const [tatCaDotTuyen] = await db.query(
        `SELECT dt.id, dt.ten_dot, dt.mo_ta, dt.trang_thai, dt.ngay_bat_dau, dt.ngay_ket_thuc,
                (SELECT COUNT(*) FROM ung_vien u WHERE u.dot_tuyen_id = dt.id) AS so_ung_vien
         FROM dot_tuyen dt
         ${dieuKienDotDuocGiao}
         ORDER BY (dt.trang_thai = 'ket_thuc'), dt.ngay_bat_dau DESC, dt.id DESC
         LIMIT 60`,
        thamSoViTri,
      );
      const idDot = tatCaDotTuyen.map((dot) => dot.id);
      const [tatCaJD] = idDot.length
        ? await db.query(
          `SELECT dot_tuyen_id, tieu_de, trang_thai, bo_phan, dia_diem, loai_hinh, muc_luong,
                  ky_nang, mo_ta, yeu_cau, quyen_loi, tieu_chi
           FROM jd WHERE dot_tuyen_id IN (?) ORDER BY id DESC`,
          [idDot],
        )
        : [[]];
      const [tatCaUngVien] = await db.query(
        `SELECT uv.id, uv.ho_ten, uv.trang_thai, uv.ngay_tao,
                uv.diem_ghi_de, uv.de_xuat_ghi_de,
                dt.ten_dot,
                pt.diem_phu_hop, pt.tom_tat, pt.de_xuat AS de_xuat_ai, pt.diem_manh, pt.diem_yeu
         FROM ung_vien uv
         LEFT JOIN dot_tuyen dt ON dt.id = uv.dot_tuyen_id
         LEFT JOIN (
           SELECT ung_vien_id, MAX(id) AS id FROM phan_tich_ai GROUP BY ung_vien_id
         ) pt_moi ON pt_moi.ung_vien_id = uv.id
         LEFT JOIN phan_tich_ai pt ON pt.id = pt_moi.id
         WHERE ${dieuKienUngVien}
         ORDER BY uv.id DESC
         LIMIT 300`,
        thamSoUngVien,
      );
      const [tatCaPhongVan] = await db.query(
        `SELECT pv.id, pv.thoi_gian, pv.hinh_thuc, pv.dia_diem, pv.trang_thai, pv.ghi_chu,
                uv.ho_ten AS ung_vien, dt.ten_dot,
                (SELECT GROUP_CONCAT(nd.ho_ten ORDER BY nd.ho_ten SEPARATOR ', ')
                   FROM phong_van_nguoi_tham_gia pvt JOIN nguoi_dung nd ON nd.id = pvt.nguoi_dung_id
                  WHERE pvt.phong_van_id = pv.id) AS nguoi_phong_van,
                dg.diem_tong, dg.de_xuat AS ket_qua_danh_gia, dg.nhan_xet
         FROM phong_van pv
         INNER JOIN ung_vien uv ON uv.id = pv.ung_vien_id
         LEFT JOIN dot_tuyen dt ON dt.id = uv.dot_tuyen_id
         LEFT JOIN (
           SELECT phong_van_id, MAX(id) AS id FROM danh_gia_phong_van GROUP BY phong_van_id
         ) dg_moi ON dg_moi.phong_van_id = pv.id
         LEFT JOIN danh_gia_phong_van dg ON dg.id = dg_moi.id
         ${chiXemUngVienDuocPhanCong
          ? "WHERE EXISTS (SELECT 1 FROM phong_van_nguoi_tham_gia x WHERE x.phong_van_id = pv.id AND x.nguoi_dung_id = ?)"
          : ""}
         ORDER BY pv.thoi_gian DESC
         LIMIT 200`,
        chiXemUngVienDuocPhanCong ? [nguoiDungId] : [],
      );
      const [tatCaQuyetDinh] = await db.query(
        `SELECT uv.ho_ten AS ung_vien, dt.ten_dot, qd.ket_qua, qd.ghi_chu, qd.ngay_quyet_dinh
         FROM quyet_dinh qd
         INNER JOIN ung_vien uv ON uv.id = qd.ung_vien_id
         LEFT JOIN dot_tuyen dt ON dt.id = uv.dot_tuyen_id
         WHERE ${dieuKienUngVien}
         ORDER BY qd.id DESC
         LIMIT 100`,
        thamSoUngVien,
      );
      const [tatCaTaiKhoan] = vaiTro === "admin"
        ? await db.query(
          `SELECT ho_ten, email, vai_tro, trang_thai FROM nguoi_dung ORDER BY id`,
        )
        : [[]];
      const jdTheoDot = new Map();
      tatCaJD.forEach((jd) => {
        if (!jdTheoDot.has(jd.dot_tuyen_id)) jdTheoDot.set(jd.dot_tuyen_id, []);
        jdTheoDot.get(jd.dot_tuyen_id).push({
          tieuDe: jd.tieu_de,
          trangThai: jd.trang_thai,
          boPhan: jd.bo_phan,
          diaDiem: jd.dia_diem,
          loaiHinh: jd.loai_hinh,
          mucLuong: jd.muc_luong,
          kyNang: catChu(jd.ky_nang, 300),
          moTa: catChu(jd.mo_ta, 500),
          yeuCau: catChu(jd.yeu_cau, 500),
          quyenLoi: catChu(jd.quyen_loi, 300),
          tieuChi: catChu(jd.tieu_chi, 400),
        });
      });
      const duLieuChiTiet = {
        giaiThichMaTrangThai: {
          dotTuyen: { dang_tuyen: "Đang tuyển", tam_dung: "Tạm dừng", ket_thuc: "Đã kết thúc" },
          ungVien: {
            moi: "Mới tiếp nhận", da_phan_tich: "Đã phân tích", da_lien_he: "Đã liên hệ", da_xep_lich: "Đã xếp lịch",
            da_phong_van: "Đã phỏng vấn", offer: "Đã gửi đề nghị", da_tuyen: "Đã tuyển", tu_choi: "Từ chối / không phù hợp",
          },
          phongVan: { da_len_lich: "Đã lên lịch", da_xac_nhan: "Đã xác nhận", da_phong_van: "Đã phỏng vấn", huy: "Đã hủy" },
          ketQuaDanhGia: { dat: "Đậu", rot: "Trượt", can_nhac: "Cân nhắc (dữ liệu cũ)", vong_tiep: "Vào vòng tiếp (dữ liệu cũ)" },
        },
        dotTuyen: tatCaDotTuyen.map((dot) => ({
          ten: dot.ten_dot,
          trangThai: dot.trang_thai,
          ngayBatDau: ngayVN(dot.ngay_bat_dau),
          ngayKetThuc: ngayVN(dot.ngay_ket_thuc),
          soUngVien: Number(dot.so_ung_vien) || 0,
          moTa: catChu(dot.mo_ta, 300),
          jd: jdTheoDot.get(dot.id) || [],
        })),
        ungVien: tatCaUngVien.map((uv) => ({
          hoTen: uv.ho_ten,
          dotTuyen: uv.ten_dot,
          trangThai: uv.trang_thai,
          ngayNopHoSo: ngayVN(uv.ngay_tao),
          diemPhuHopAI: uv.diem_phu_hop === null ? null : Number(uv.diem_phu_hop),
          diemDieuChinhThuCong: uv.diem_ghi_de,
          deXuatDieuChinh: uv.de_xuat_ghi_de,
          tomTatAI: catChu(uv.tom_tat, 300),
          deXuatAI: catChu(uv.de_xuat_ai, 200),
          diemManh: catChu(uv.diem_manh, 200),
          diemYeu: catChu(uv.diem_yeu, 200),
        })),
        lichPhongVan: tatCaPhongVan.map((pv) => ({
          ungVien: pv.ung_vien,
          dotTuyen: pv.ten_dot,
          thoiGian: ngayVN(pv.thoi_gian, true),
          hinhThuc: pv.hinh_thuc === "offline" ? "Trực tiếp" : "Trực tuyến",
          diaDiem: pv.dia_diem,
          nguoiPhongVan: pv.nguoi_phong_van,
          trangThai: pv.trang_thai,
          ghiChu: catChu(pv.ghi_chu, 200),
          danhGia: pv.ket_qua_danh_gia
            ? { diemTong: Number(pv.diem_tong), ketQua: pv.ket_qua_danh_gia, nhanXet: catChu(pv.nhan_xet, 300) }
            : null,
        })),
        quyetDinhTuyenDung: tatCaQuyetDinh.map((qd) => ({
          ungVien: qd.ung_vien,
          dotTuyen: qd.ten_dot,
          ketQua: qd.ket_qua,
          ghiChu: catChu(qd.ghi_chu, 200),
          ngay: ngayVN(qd.ngay_quyet_dinh),
        })),
        ...(vaiTro === "admin"
          ? {
            taiKhoanHeThong: tatCaTaiKhoan.map((tk) => ({
              hoTen: tk.ho_ten, email: tk.email, vaiTro: tk.vai_tro, trangThai: tk.trang_thai,
            })),
          }
          : {}),
      };
      const thoiGianHienTaiVN = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        weekday: "long", day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: false,
      }).format(new Date());

      const duLieuHeThong = {
        thoiGianHienTaiVietNam: thoiGianHienTaiVN,
        muiGio: "Asia/Ho_Chi_Minh (UTC+7)",

        phamViUngVien:

          chiXemUngVienDuocPhanCong

            ? "Chỉ ứng viên có lịch phỏng vấn được giao cho interviewer đang đăng nhập."

            : "Tổng số liệu ứng viên trong hệ thống.",

        tongUngVien: Number(tongUngVienRows[0]?.so_luong) || 0,

        ungVienTheoTrangThai: ungVienTheoTrangThai.map((dong) => ({

          trangThai: dong.trang_thai,

          soLuong: Number(dong.so_luong) || 0,

        })),

        chienDichDangMo: dotTuyenDangMo,

        ...duLieuChiTiet,
        viTriDangTuyen: viTriDangTuyen.map((viTri) => ({

          chienDich: viTri.ten_dot_tuyen,

          tieuDe: String(viTri.tieu_de || "").slice(0, 300),

          moTa: String(viTri.mo_ta || "").slice(0, 800),

          yeuCau: String(viTri.yeu_cau || "").slice(0, 800),

          tieuChi:

            typeof viTri.tieu_chi === "string"

              ? viTri.tieu_chi.slice(0, 800)

              : JSON.stringify(viTri.tieu_chi || []).slice(0, 800),

        })),

      };

      const hopThoai = [];

      for (const message of messages) {

        const role = message?.role;

        let text = typeof message?.text === "string" ? message.text.trim() : "";
        // Câu trả lời cũ của trợ lý có thể rất dài: chỉ giữ 2.000 ký tự đầu làm ngữ cảnh thay vì từ chối cả lượt hỏi.
        if (role === "assistant") text = text.slice(0, 2000);

        if (!["user", "assistant"].includes(role) || !text || text.length > 2000) {

          return res.status(400).json({

            message: "Tin nhắn không hợp lệ hoặc vượt quá 2.000 ký tự.",

          });

        }

        hopThoai.push(`${role === "user" ? "Người dùng" : "Trợ lý"}: ${text}`);

      }

      const cauHoiCuoi = messages[messages.length - 1].text.trim();

      const cauHoiChuanHoa = cauHoiCuoi

        .toLocaleLowerCase("vi")

        .normalize("NFD")

        .replace(/\p{Diacritic}/gu, "")

        .replace(/đ/g, "d");

      // Câu hỏi ngày/giờ phải lấy từ đồng hồ máy chủ theo giờ Việt Nam, không hỏi Gemini.
      // Chỉ coi là hỏi ngày/giờ khi có ngữ cảnh thời gian rõ ràng.
      // Tránh nhầm câu "Việt Nam xếp thứ mấy trên FIFA" thành hỏi thứ trong tuần.
      const coNguCanhNgayGio =
        /\b(hom nay|ngay mai|hom qua|bay gio|hien tai|ngay nao|ngay may|may gio|gio hien tai|thu may)\b/.test(cauHoiChuanHoa);
      const dangHoiXepHang = /\b(xep hang|xep thu|thu hang|fifa|bang xep hang|ranking)\b/.test(cauHoiChuanHoa);
      // Hỏi giờ của một lịch / ứng viên / đợt tuyển (vd "lịch phỏng vấn lúc mấy giờ") thì để AI tra dữ liệu.
      const hoiVeDuLieuTuyenDung = /\b(lich|phong van|ung vien|dot|tuyen dung|jd|hen|danh gia)\b/.test(cauHoiChuanHoa);
      const laCauHoiNgayGio = coNguCanhNgayGio && !dangHoiXepHang && !hoiVeDuLieuTuyenDung;

      if (laCauHoiNgayGio) {
        const now = new Date();
        const ngayHoi = new Date(now.getTime());
        const hoiNgayMai = /\b(ngay mai|tomorrow)\b/.test(cauHoiChuanHoa);
        const hoiHomQua = /\b(hom qua|yesterday)\b/.test(cauHoiChuanHoa);
        if (hoiNgayMai) ngayHoi.setDate(ngayHoi.getDate() + 1);
        if (hoiHomQua) ngayHoi.setDate(ngayHoi.getDate() - 1);
        const ngayVN = new Intl.DateTimeFormat("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          weekday: "long",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(ngayHoi);
        const gioVN = new Intl.DateTimeFormat("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(now);
        const hoiNgay = /\b(thu may|ngay may|hom nay la thu|hom nay ngay|ngay nao)\b/.test(cauHoiChuanHoa);
        const hoiGio = /\b(may gio|bay gio|hien tai|gio hien tai)\b/.test(cauHoiChuanHoa);
        let reply = "";
        if (hoiNgay && hoiGio) reply = `Hiện tại ở Việt Nam là ${gioVN}, ${ngayVN}.`;
        else if (hoiGio) reply = `Bây giờ ở Việt Nam là ${gioVN}, ngày ${ngayVN}.`;
        else reply = `${hoiNgayMai ? "Ngày mai" : hoiHomQua ? "Hôm qua" : "Hôm nay"} là ${ngayVN}.`;
        return res.json({ reply, provider: "server-clock" });
      }

      // Không để mô hình lấy nhầm câu trả lời ngày/giờ trong lịch sử chat cho câu hỏi FIFA.
      if (cauHoiChuanHoa.includes("fifa") && /\b(xep|hang|thu hang|thu may|ranking|rank)\b/.test(cauHoiChuanHoa)) {
        return res.json({
          reply: "Mình không biết thứ hạng FIFA hiện tại của Việt Nam vì hệ thống chưa có dữ liệu cập nhật để xác minh.",
          provider: "unknown-current-data",
        });
      }

      const hoiTheoDotHoacViTri = /\b(dot|vi tri|chien dich|jd|nganh|bo phan|nguoi phong van|lich)\b/.test(cauHoiChuanHoa);
      const laCauHoiDemUngVien =
        /\b(bao nhieu|tong so|so luong|dem)\b/.test(cauHoiChuanHoa) &&
        /\b(ung vien|ho so)\b/.test(cauHoiChuanHoa) &&
        !hoiTheoDotHoacViTri;

      if (laCauHoiDemUngVien) {

        const dieuKienDem = [];

        const thamSoDem = [...thamSoUngVien];

        if (/\b(tuan nay|trong tuan|tuan)\b/.test(cauHoiChuanHoa)) {

          dieuKienDem.push(

            "uv.ngay_tao >= DATE_SUB(DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)), INTERVAL WEEKDAY(DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR))) DAY)",

          );

        } else if (/\b(thang nay|trong thang|thang)\b/.test(cauHoiChuanHoa)) {

          dieuKienDem.push("uv.ngay_tao >= DATE_FORMAT(DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)), '%Y-%m-01')");

        }

        const trangThaiDem = [

          { tuKhoa: ["da tuyen", "trung tuyen"], giaTri: "da_tuyen", nhan: "đã tuyển" },

          { tuKhoa: ["offer", "da gui de nghi"], giaTri: "offer", nhan: "đã gửi đề nghị (Offer)" },

          { tuKhoa: ["da phong van", "phong van"], giaTri: "da_phong_van", nhan: "đã phỏng vấn" },

          { tuKhoa: ["da phan tich"], giaTri: "da_phan_tich", nhan: "đã phân tích" },

          { tuKhoa: ["da lien he"], giaTri: "da_lien_he", nhan: "đã liên hệ" },

          { tuKhoa: ["da xep lich"], giaTri: "da_xep_lich", nhan: "đã xếp lịch" },

          { tuKhoa: ["tu choi", "khong phu hop"], giaTri: "tu_choi", nhan: "bị từ chối/không phù hợp" },

          { tuKhoa: ["moi tiep nhan", "trang thai moi"], giaTri: "moi", nhan: "mới tiếp nhận" },

        ].find((trangThai) =>

          trangThai.tuKhoa.some((tuKhoa) => cauHoiChuanHoa.includes(tuKhoa)),

        );

        if (trangThaiDem) {

          dieuKienDem.push("uv.trang_thai = ?");

          thamSoDem.push(trangThaiDem.giaTri);

        }

        const [ketQuaDem] = await db.query(

          `SELECT COUNT(*) AS so_luong

           FROM ung_vien uv

           WHERE ${dieuKienUngVien}

             ${dieuKienDem.length ? `AND ${dieuKienDem.join(" AND ")}` : ""}`,

          thamSoDem,

        );

        const khoangThoiGian = dieuKienDem.some((dieuKien) => dieuKien.includes("WEEKDAY"))

          ? "trong tuần này"

          : dieuKienDem.some((dieuKien) => dieuKien.includes("DATE_FORMAT"))

            ? "trong tháng này"

            : "tính đến hiện tại";

        const nhanTrangThai = trangThaiDem ? ` ${trangThaiDem.nhan}` : "";

        const phamVi = chiXemUngVienDuocPhanCong

          ? "trong số ứng viên được phân công phỏng vấn cho bạn"

          : "trong hệ thống";

        return res.json({

          reply: `Theo dữ liệu hệ thống, có ${Number(ketQuaDem[0]?.so_luong) || 0} ứng viên${nhanTrangThai} ${phamVi} ${khoangThoiGian}.`,

        });

      }

      const response = await goiConfiguredAI({

        contents: `

Bạn là trợ lý AI hỗ trợ tuyển dụng tại Việt Nam.

Trả lời bằng tiếng Việt tự nhiên, súc tích, đi thẳng vào câu hỏi MỚI NHẤT của người dùng. Không lặp lại câu trả lời cũ nếu nó không trả lời câu hỏi mới. Không được trả lời bằng ngày/giờ chỉ vì câu hỏi mới có cụm từ "thứ mấy"; hãy phân biệt hỏi thứ trong tuần với hỏi xếp hạng/thứ hạng.

Ưu tiên sự chính xác hơn việc cố trả lời: không bịa số liệu, vị trí tuyển, yêu cầu hoặc tiêu chí không có trong ngữ cảnh hệ thống. Nếu không biết hoặc không có dữ liệu để xác minh, hãy nói thẳng "Mình không biết thông tin này" hoặc "Mình chưa có dữ liệu để xác minh", không vòng vo, không đổi chủ đề và không tự tạo câu trả lời.

Thời gian hiện tại được cung cấp trong NGỮ CẢNH HỆ THỐNG và dùng múi giờ Việt Nam (UTC+7). Chỉ dùng thời gian này khi người dùng thực sự hỏi về ngày/giờ. Với thông tin thời sự, bảng xếp hạng FIFA, giá cả, lịch sự kiện hoặc dữ liệu bên ngoài cần cập nhật mà ngữ cảnh không có nguồn xác minh, phải nói rõ chưa biết/chưa thể xác minh trực tiếp; không khẳng định như sự thật. Không tự nhận đã tra cứu Internet.

NGỮ CẢNH HỆ THỐNG chứa toàn bộ dữ liệu người dùng được phép xem: tất cả đợt tuyển dụng (mọi trạng thái) kèm JD, danh sách ứng viên (điểm phù hợp, trạng thái, tóm tắt phân tích CV; không có email / số điện thoại ứng viên), lịch phỏng vấn kèm kết quả đánh giá, quyết định tuyển dụng và (với quản trị viên) danh sách tài khoản. Người dùng có thể hỏi bất kỳ nội dung nào trong đó dù đang ở trang nào; hãy tra cứu, lọc, đếm, so sánh, tổng hợp trực tiếp từ dữ liệu này. Khi đếm hoặc liệt kê, đếm cẩn thận từng mục trong dữ liệu. Dùng nhãn tiếng Việt trong giaiThichMaTrangThai thay cho mã trạng thái. Luôn viết ngày theo dạng dd/mm/yyyy (vd 05/01/2026). Nếu dữ liệu không có thì nói không tìm thấy.

Khi được hỏi kỹ năng của người dùng phù hợp công việc nào, chỉ so sánh với các vị trí đang tuyển trong ngữ cảnh. Nêu tối đa 3 vị trí theo mức phù hợp, mỗi vị trí gồm lý do khớp và 1-2 kỹ năng còn thiếu nếu có. Không tự tạo điểm phần trăm hoặc vị trí không có trong danh sách.

Khi được hỏi tiêu chí tuyển dụng, dùng tiêu chí/yêu cầu đã lưu trong JD nếu có. Nếu người dùng muốn gợi ý thêm, ghi rõ đó là đề xuất của AI, không phải dữ liệu trong JD.

Nếu câu hỏi mơ hồ, hỏi lại một câu ngắn thay vì suy diễn. Người dùng là nhân sự nội bộ nên được xem thông tin ứng viên có trong ngữ cảnh. Với Interviewer, chỉ dùng phạm vi đã được giới hạn ở ngữ cảnh.

NGỮ CẢNH HỆ THỐNG (dữ liệu hiện tại từ cơ sở dữ liệu):

${JSON.stringify(duLieuHeThong)}

HỘI THOẠI:

${hopThoai.join("\n")}

Trợ lý:

`,

        config: {

          temperature: 0.2,

        },

      });

      const reply = typeof response?.text === "string" ? response.text.trim() : "";

      if (!reply) {

        return res.status(502).json({

          message: "AI chưa trả về câu trả lời. Vui lòng thử lại.",

        });

      }

      res.json({ reply, provider: response.provider });

    } catch (error) {

      const status = Number(error?.status) === 429 ? 429 : Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500;
      const message = layThongBaoLoi(error);
      console.error("Lỗi chatbot AI:", status, message);

      res.status(status).json({
        message: status === 429
          ? message
          : `Không thể sử dụng AI: ${message}`,
      });

    }

  },

);

module.exports = router;
