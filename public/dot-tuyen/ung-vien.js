// Trang Quản lý tuyển dụng — phần ứng viên: tải CV, danh sách & chi tiết ứng viên, xem CV, hẹn phỏng vấn, mở ứng viên từ trang Tổng quan.
// Dùng chung biến/hàm với dot-tuyen.js (nạp trước dot-tuyen.js).

function moUploadDotTuyen(dot) {
  if (laDotDaDong(dot)) { alert("Đợt tuyển dụng đã đóng, không thể thêm hoặc cập nhật CV."); return; }
  const section = document.querySelector(".danh-sach-cv-dot");
  if (!section) return;
  const old = section.querySelector(".upload-dot-inline");
  if (old) { old.remove(); return; }
  const panel = document.createElement("section");
  panel.className = "upload-dot-inline";
  panel.innerHTML = `<div class="upload-dot-inline-header"><strong>Thêm CV vào đợt tuyển dụng</strong><button type="button" class="btn-dong-upload-inline" aria-label="Đóng">×</button></div><p class="upload-dot-inline-caption">Chọn nhiều CV hoặc một file ZIP. CV sẽ được phân tích và lưu kết quả AI tự động.</p><form class="form-upload-dot-inline"><input type="hidden" name="dot_tuyen_id" value="${escapeHTML(dot.id)}" /><input type="file" name="files" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.zip" required /><p class="thong-bao upload-dot-inline-message" role="status"></p><progress class="candidate-upload-progress" max="1" value="0" hidden></progress><div class="upload-dot-inline-actions"><button type="button" class="btn-huy btn-huy-upload-inline">Hủy</button><button type="submit" class="btn-luu">Tải CV lên và phân tích</button></div></form>`;
  const table = section.querySelector(".cv-dot-table-wrap");
  section.insertBefore(panel, table || null);
  panel.querySelector(".btn-dong-upload-inline").addEventListener("click", () => huyUploadCVTheoDot(panel.querySelector("form")));
  panel.querySelector(".btn-huy-upload-inline").addEventListener("click", () => huyUploadCVTheoDot(panel.querySelector("form")));
  panel.querySelector("form").addEventListener("submit", batDauUploadCVTheoDot);
  panel.querySelector('input[type="file"]').focus();
}

function dongUploadDot() {
  const form = document.querySelector("#modalUploadDot form");
  if (form?._uploadState?.active) {
    huyUploadCVTheoDot(form);
    return;
  }
  $("modalUploadDot").classList.remove("hien");
}

function batDauUploadCVTheoDot(event) {
  const form = event.currentTarget;
  const promise = guiUploadCVTheoDot(event);
  if (form._uploadState) form._uploadState.runPromise = promise;
  return promise;
}

async function huyUploadCVTheoDot(form) {
  const state = form?._uploadState;
  if (!state?.active) {
    if (form?.closest("#modalUploadDot")) $("modalUploadDot").classList.remove("hien");
    else form?.closest(".upload-dot-inline")?.remove();
    return;
  }
  if (state.cancelPromise) return state.cancelPromise;
  state.cancelRequested = true;
  state.message.className = "thong-bao hien dang-xu-ly";
  state.message.textContent = "Đang hủy và xóa các CV vừa tải lên...";
  state.cancelButton.disabled = true;
  state.cancelButton.textContent = "Đang hủy...";
  state.submitButton.disabled = true;
  state.controller.abort();
  state.cancelPromise = (async () => {
    if (state.runPromise) await state.runPromise.catch(() => { });
    const created = state.candidates || [];
    for (const candidate of created) {
      if (!candidate?.id || !candidate?.cv_id) continue;
      try {
        await api(`${API}/ung-vien/${candidate.id}/cv/${candidate.cv_id}`, { method: "DELETE" });
      } catch (error) {
        console.error("Không xóa được CV đã hủy:", candidate, error);
      }
    }
    state.active = false;
    if (form.closest("#modalUploadDot")) $("modalUploadDot").classList.remove("hien");
    else form.closest(".upload-dot-inline")?.remove();
    await taiDuLieu().catch(() => { });
    const activeItem = danhSachGop.find((item) => Number(item.dot?.id) === Number(state.dotTuyenId));
    if (activeItem && Number(window.dotTuyenDangXem?.dot?.id) === Number(state.dotTuyenId)) await taiCVTheoDot(activeItem.dot).catch(() => { });
  })();
  return state.cancelPromise;
}

async function guiUploadCVTheoDot(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const filesInput = form.querySelector('input[type="file"]');
  const files = Array.from(filesInput?.files || []);
  if (!files.length) return;
  const idInput = form.querySelector('[name="dot_tuyen_id"]') || $("idDotUpload");
  const message = form.querySelector(".thong-bao") || $("thongBaoUploadDot");
  const progress = form.querySelector("progress") || $("progressUploadDot");
  const button = form.querySelector('[type="submit"]') || $("btnGuiUploadDot");
  const cancelButton = form.querySelector(".btn-huy-upload-inline") || $("btnHuyUploadDot");
  const data = new FormData();
  data.append("dot_tuyen_id", idInput.value);
  files.forEach((file) => data.append("files", file));
  const state = {
    active: true,
    cancelRequested: false,
    controller: new AbortController(),
    candidates: [],
    message,
    progress,
    submitButton: button,
    cancelButton,
    dotTuyenId: Number(idInput.value),
    runPromise: null,
  };
  form._uploadState = state;
  button.disabled = true;
  button.textContent = "Đang tải...";
  cancelButton.disabled = false;
  progress.hidden = true;
  progress.value = 0;
  message.className = "thong-bao hien dang-xu-ly";
  message.textContent = "Đang tải CV lên đợt tuyển dụng... Có thể nhấn Hủy để dừng và không lưu các CV của lần tải này.";
  try {
    const response = await fetch(`${API}/cv/upload-dot-tuyen`, {
      method: "POST",
      headers: layToken() ? { Authorization: `Bearer ${layToken()}` } : {},
      body: data,
      signal: state.controller.signal,
    });
    const result = await response.json().catch(() => ({}));
    if (state.cancelRequested) return;
    if (response.status === 401) { window.phienDangNhap.veDangNhap(); return; }
    if (!response.ok) throw new Error(result.message || `Lỗi máy chủ (${response.status})`);
    const candidates = Array.isArray(result.candidates) ? result.candidates : [];
    state.candidates = candidates;
    const failures = Array.isArray(result.errors) ? result.errors.map((item) => `${item.ten_file || "CV"}: ${item.message || "Tải CV thất bại"}`) : [];
    let successCount = 0;
    if (candidates.length) {
      progress.hidden = false;
      progress.max = candidates.length;
      button.textContent = "Đang phân tích...";
      for (let index = 0; index < candidates.length; index += 1) {
        if (state.cancelRequested) break;
        const candidate = candidates[index];
        message.textContent = `Đã tải CV. Đang phân tích và lưu ${index + 1}/${candidates.length}: ${candidate.ten_file || "CV"}...`;
        try {
          const authHeaders = { "Content-Type": "application/json", ...(layToken() ? { Authorization: `Bearer ${layToken()}` } : {}) };
          const analysisResponse = await fetch(`${API}/cv/review/${candidate.id}/analyze`, { method: "POST", headers: authHeaders, body: JSON.stringify({ cv_id: candidate.cv_id }), signal: state.controller.signal });
          const analysisResult = await analysisResponse.json().catch(() => ({}));
          if (state.cancelRequested) break;
          if (!analysisResponse.ok) {
            failures.push(`${candidate.ten_file || "CV"}: ${analysisResult.message || "Lỗi phân tích"}`);
            try { await api(`${API}/ung-vien/${candidate.id}/cv/${candidate.cv_id}`, { method: "DELETE" }); state.candidates = state.candidates.filter(item => Number(item.id) !== Number(candidate.id)); } catch { }
          } else {
            const duplicateByEmail = (analysisResult.ung_vien_trung_tiem_nang || []).find(item => item.exact && item.ly_do === "Trùng email");
            if (duplicateByEmail) {
              const duplicateMessage = `Email ${analysisResult.phan_tich?.extraction?.email || "này"} đã tồn tại trong đợt tuyển dụng bởi ${duplicateByEmail.ho_ten || `ứng viên #${duplicateByEmail.id}`}. CV trùng sẽ được xóa.`;
              // Dialog giữ nguyên trên trang; chỉ tiếp tục xóa khi người dùng bấm OK.
              await xacNhanEmailCVTrung(duplicateMessage);
              try {
                await api(`${API}/ung-vien/${candidate.id}/cv/${candidate.cv_id}`, { method: "DELETE" });
                state.candidates = state.candidates.filter(item => Number(item.id) !== Number(candidate.id));
                // Không đưa lỗi trùng vào thông báo tổng kết nữa: dialog vừa được người dùng xác nhận.
              } catch (deleteError) {
                failures.push(`${candidate.ten_file || "CV"}: Email đã tồn tại nhưng chưa xóa được CV trùng. ${deleteError.message || ""}`);
              }
            } else if (analysisResult.phan_tich && analysisResult.jd_id) {
              if (state.cancelRequested) break;
              const saveResponse = await fetch(`${API}/cv/review/${candidate.id}/confirm`, {
                method: "POST", headers: authHeaders,
                body: JSON.stringify({ cv_id: candidate.cv_id, jd_id: analysisResult.jd_id, phan_tich: analysisResult.phan_tich, diem: analysisResult.phan_tich.score?.tong, de_xuat: analysisResult.phan_tich.score?.de_xuat, ly_do: "Xác nhận tự động sau khi AI phân tích CV." }),
                signal: state.controller.signal,
              });
              const saveResult = await saveResponse.json().catch(() => ({}));
              if (state.cancelRequested) break;
              if (saveResponse.ok) successCount += 1;
              else {
                try { await api(`${API}/ung-vien/${candidate.id}/cv/${candidate.cv_id}`, { method: "DELETE" }); state.candidates = state.candidates.filter(item => Number(item.id) !== Number(candidate.id)); } catch { }
                failures.push(`${candidate.ten_file || "CV"}: ${saveResult.message || "Không lưu được kết quả AI"}; CV không được giữ lại.`);
              }
            } else {
              try { await api(`${API}/ung-vien/${candidate.id}/cv/${candidate.cv_id}`, { method: "DELETE" }); state.candidates = state.candidates.filter(item => Number(item.id) !== Number(candidate.id)); } catch { }
              failures.push(`${candidate.ten_file || "CV"}: AI chưa trả đủ dữ liệu; CV không được giữ lại.`);
            }
          }
        } catch (error) {
          if (state.cancelRequested || error.name === "AbortError") break;
          failures.push(`${candidate.ten_file || "CV"}: ${error.message || "Không kết nối được máy chủ AI"}`);
        }
        progress.value = index + 1;
      }
    }
    if (state.cancelRequested) return;
    const daXuLyNhungKhongLuu = candidates.length > 0 && successCount === 0 && failures.length === 0;
    if (daXuLyNhungKhongLuu) {
      // Tất cả CV trong lượt này đều bị bỏ do trùng email đã được xác nhận.
      // Không hiển thị thông báo xanh gây hiểu nhầm là đã phân tích/lưu thành công.
      message.className = "thong-bao";
      message.textContent = "";
    } else {
      message.className = failures.length ? "thong-bao hien" : "thong-bao hien thanh-cong";
      message.textContent = failures.length ? `Đã tải ${candidates.length} CV. Phân tích và lưu thành công ${successCount}/${candidates.length}. Có ${failures.length} lỗi: ${failures.slice(0, 3).join(" · ")}` : `${result.message || "Đã tải CV thành công."}${candidates.length ? ` Đã phân tích và lưu ${successCount}/${candidates.length} CV.` : ""}`;
    }
    const tomTatUpload = message.textContent;
    const uploadKhongLoi = !failures.length;
    await taiDuLieu();
    const activeItem = danhSachGop.find((item) => Number(item.dot?.id) === Number(idInput.value));
    // Chỉ vẽ lại bảng CV khi người dùng vẫn đang xem đúng đợt vừa tải CV lên.
    if (activeItem && Number(window.dotTuyenDangXem?.dot?.id) === Number(idInput.value)) await taiCVTheoDot(activeItem.dot);
    // Vẽ lại bảng CV sẽ gỡ khung tải lên (kèm dòng tóm tắt) nên báo kết quả bằng hộp thoại.
    if (tomTatUpload) hienThongBaoCVDot(tomTatUpload, uploadKhongLoi);
  } catch (error) {
    if (!state.cancelRequested && error.name !== "AbortError") {
      console.error(error);
      message.className = "thong-bao hien";
      message.textContent = error.message || "Không thể tải CV lên.";
    }
  } finally {
    state.active = false;
    button.disabled = false;
    button.textContent = "Tải CV lên và phân tích";
    cancelButton.disabled = false;
    cancelButton.textContent = "Hủy";
  }
}

// Lịch phỏng vấn đang hoạt động của ứng viên (dùng khi dòng CV chưa có sẵn mã lịch).
async function timLichPhongVanDangMo(candidate, interviewId) {
  if (interviewId) return interviewId;
  try {
    const schedules = await api(`${API}/phong-van`);
    const rows = Array.isArray(schedules) ? schedules : (schedules.data || []);
    const found = rows.find(item => Number(item.ung_vien_id) === Number(candidate.id) && String(item.trang_thai || "").toLowerCase() !== "huy");
    return found?.id || null;
  } catch (_) {
    return null;
  }
}

// Mở popup đánh giá phỏng vấn (khung nhúng). moEmail = true: chỉ mở thẳng form gửi mail kết quả.
async function moKhungDanhGiaNhanh(resolvedId, moEmail = false, xemKetQua = false) {
  const dialog = document.getElementById("modalDanhGiaNhanh");
  const frame = document.getElementById("iframeDanhGiaNhanh");
  if (!dialog || !frame) { alert("Không mở được biểu mẫu đánh giá. Hãy tải lại trang."); return; }
  const template = document.getElementById("scorecardEmbedTemplate");
  if (!template) { alert("Không tìm thấy biểu mẫu đánh giá. Hãy tải lại trang."); return; }
  let styles;
  try {
    styles = await layCSSScorecard();
  } catch (error) {
    alert(error.message || "Không tải được kiểu dáng biểu mẫu đánh giá.");
    return;
  }
  const tieuDe = moEmail ? "Gửi mail kết quả" : xemKetQua ? "Kết quả phỏng vấn" : "Đánh giá phỏng vấn";
  dialog.classList.toggle("la-email", moEmail);
  dialog.querySelector(".modal-danh-gia-nhanh-head strong").textContent = tieuDe;
  dialog.querySelector("[role=dialog]")?.setAttribute("aria-label", tieuDe);
  const bootstrap = `<script>window.__scorecardEmbedded = true; window.__scorecardScheduleId = ${JSON.stringify(Number(resolvedId))}; window.__scorecardParentOrigin = ${JSON.stringify(window.location.origin)}; window.__scorecardMoEmail = ${moEmail ? "true" : "false"};${moEmail ? " document.body.classList.add('chi-gui-email');" : ""}</script>`;
  frame.srcdoc = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Đánh giá phỏng vấn</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet"><style>${styles}</style><link rel="stylesheet" href="/shared/chung.css?v=20261223s"><link rel="stylesheet" href="/shared/giao-dien.css?v=20261223s"></head><body class="evaluation-embedded">${bootstrap}${template.innerHTML}<script>window.parent.initScorecardEmbed(window);</script></body></html>`;
  dialog.classList.add("show");
  dialog.setAttribute("aria-hidden", "false");
}

async function taiCVTheoDot(dot) {
  const container = $("jdThongTinNoiDung");
  let section = container.querySelector(".danh-sach-cv-dot");
  if (!section) {
    section = document.createElement("section");
    section.className = "danh-sach-cv-dot";
    container.appendChild(section);
  }
  section.replaceChildren();
  const heading = document.createElement("div");
  heading.className = "cv-dot-heading";
  const title = document.createElement("h3");
  title.textContent = "CV đã nhận";
  const dotDaDong = laDotDaDong(dot);
  heading.appendChild(title);
  if (!dotDaDong && ["admin", "manager", "hr"].includes(layVaiTro())) {
    const addCv = document.createElement("button");
    addCv.type = "button";
    addCv.className = "btn-them-cv-dot";
    addCv.textContent = "+ Thêm CV";
    addCv.addEventListener("click", () => moUploadDotTuyen(dot));
    heading.appendChild(addCv);
  }
  section.appendChild(heading);
  section.appendChild(taoChuDangTai("Đang tải danh sách CV..."));
  try {
    let result;
    try {
      result = await api(`${API}/cv/review/candidates?dot_tuyen_id=${encodeURIComponent(dot.id)}`);
    } catch (_) {
      result = await api(`${API}/ung-vien?dot_tuyen_id=${encodeURIComponent(dot.id)}`);
    }
    const candidates = (Array.isArray(result) ? result : (result.data || []))
      .sort((a, b) => (Number(b.diem_ai) || 0) - (Number(a.diem_ai) || 0));
    section.replaceChildren(); section.appendChild(heading);
    title.textContent = `CV đã nhận (${candidates.length})`;
    if (!candidates.length) {
      const empty = document.createElement("p"); empty.textContent = "Chưa nhận CV cho đợt tuyển dụng này.";
      section.appendChild(empty); return;
    }
    const rankingControls = document.createElement("div"); rankingControls.className = "cv-dot-ranking-controls";
    rankingControls.innerHTML = '<label>Lọc trạng thái<select data-filter="status"><option value="all">Tất cả trạng thái</option><option value="moi">Chưa hẹn</option><option value="scheduled">Đã hẹn</option><option value="interviewed">Đã phỏng vấn</option><option value="hired">Đã tuyển</option><option value="rejected">Đã từ chối</option></select></label><label>Sắp xếp<select data-filter="sort"><option value="score-desc">Điểm: cao đến thấp</option><option value="score-asc">Điểm: thấp đến cao</option><option value="name-asc">Tên A–Z</option></select></label>';
    section.appendChild(rankingControls);
    const table = document.createElement("div"); table.className = "cv-dot-table-wrap";
    const tableEl = document.createElement("table"); tableEl.className = "cv-dot-table";
    tableEl.innerHTML = "<thead><tr><th>STT</th><th>Ứng viên</th><th>Điểm tương thích</th><th>Trạng thái</th><th>Thời gian phỏng vấn</th><th>Thao tác</th></tr></thead>";
    const tbody = document.createElement("tbody");
    candidates.forEach((candidate, index) => {
      const tr = document.createElement("tr");
      const scoreForSort = [candidate.diem_ai, candidate.diem_ghi_de, candidate.phan_tich?.score?.tong, candidate.phan_tich?.score?.total, candidate.phan_tich?.diem_phu_hop, candidate.phan_tich?.diem].map(Number).find(Number.isFinite);
      const analysisForFilter = JSON.stringify(candidate.phan_tich || candidate.du_lieu_phan_tich || {});
      tr.dataset.score = Number.isFinite(scoreForSort) ? String(scoreForSort) : "-1";
      tr.dataset.name = String(candidate.ho_ten || "").toLocaleLowerCase("vi");
      const candidateStatus = String(candidate.trang_thai || "").toLowerCase();
      tr.dataset.status = ["tu_choi", "tu-choi", "rejected"].includes(candidateStatus) ? "rejected" : ["da_tuyen", "hired"].includes(candidateStatus) ? "hired" : ["da_phong_van", "da_phong_van_xong", "interviewed"].includes(candidateStatus) ? "interviewed" : [true, 1, "1", "true"].includes(candidate.co_lich_phong_van) ? "scheduled" : "moi";
      tr.dataset.skills = analysisForFilter.toLocaleLowerCase("vi");
      tr.dataset.experience = String(Number(candidate.so_nam_kinh_nghiem ?? candidate.phan_tich?.so_nam_kinh_nghiem ?? candidate.phan_tich?.years_of_experience ?? 0) || 0);
      const stt = document.createElement("td"); stt.textContent = String(index + 1);
      const details = document.createElement("td");
      const name = document.createElement("button");
      name.type = "button";
      name.className = "cv-dot-candidate-toggle";
      name.textContent = candidate.ho_ten || "Ứng viên";
      name.setAttribute("aria-expanded", "false");
      const contact = document.createElement("small"); contact.textContent = `${candidate.so_dien_thoai || candidate.sdt || "Chưa có SĐT"} · ${candidate.email || "Chưa có email"}`; contact.title = contact.textContent;
      const avatar = document.createElement("span"); avatar.className = `cv-avatar cv-avatar-${Number(candidate.id || index) % 5}`; avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = (() => { const words = String(candidate.ho_ten || "?").trim().split(/\s+/).filter(Boolean); return (words.length > 1 ? words[words.length - 2][0] + words[words.length - 1][0] : (words[0] || "?").slice(0, 2)).toLocaleUpperCase("vi"); })();
      const candidateText = document.createElement("span"); candidateText.className = "cv-dot-candidate-text"; candidateText.append(name, contact);
      const candidateWrap = document.createElement("div"); candidateWrap.className = "cv-dot-candidate-wrap"; candidateWrap.append(avatar, candidateText);
      details.classList.add("cv-dot-candidate-cell");
      details.append(candidateWrap);
      const score = document.createElement("td");
      const scoreCandidates = [candidate.diem_ai, candidate.diem_ghi_de, candidate.phan_tich?.score?.tong, candidate.phan_tich?.score?.total, candidate.phan_tich?.diem_phu_hop, candidate.phan_tich?.diem];
      const rawScore = scoreCandidates.find(value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)));
      const scoreValue = rawScore === undefined ? NaN : Number(rawScore);
      if (Number.isFinite(scoreValue)) {
        const rounded = Math.round(scoreValue * 10) / 10;
        const tier = scoreValue >= 80 ? "high" : scoreValue >= 60 ? "mid" : "low";
        score.innerHTML = `<span class="cv-score cv-score-${tier}" title="Điểm tương thích ${rounded}/100"><span class="cv-score-so">${rounded}<small>/100</small></span><span class="cv-score-bar"><i style="width:${Math.max(0, Math.min(100, scoreValue))}%"></i></span></span>`;
      } else {
        score.innerHTML = '<span class="cv-score-chua">Chưa phân tích</span>';
      }
      const statusCell = document.createElement("td");
      const statusValue = String(candidate.trang_thai || "moi").toLowerCase();
      let statusLabel = "Chưa hẹn";
      const hasActiveAppointment = [true, 1, "1", "true"].includes(candidate.co_lich_phong_van);
      if (["tu_choi", "tu-choi", "rejected"].includes(statusValue)) statusLabel = "Đã từ chối";
      else if (["da_tuyen", "hired"].includes(statusValue)) statusLabel = "Đã tuyển";
      else if (["da_phong_van", "da_phong_van_xong", "interviewed"].includes(statusValue)) statusLabel = "Đã phỏng vấn";
      else if (hasActiveAppointment) statusLabel = "Đã hẹn";
      // Đã tuyển / Đã từ chối sau buổi phỏng vấn có phiếu đánh giá: menu vẫn như "Đã phỏng vấn" (xem kết quả, gửi mail, hủy kết quả).
      const coPhieuDanhGia = [true, 1, "1", "true"].includes(candidate.co_danh_gia_phong_van);
      const nhanMenu = ["Đã tuyển", "Đã từ chối"].includes(statusLabel) && coPhieuDanhGia && candidate.phong_van_id ? "Đã phỏng vấn" : statusLabel;
      statusCell.textContent = "";
      if (statusLabel !== "Chưa hẹn") { const badge = document.createElement("span"); badge.className = "cv-status-badge"; badge.textContent = statusLabel; statusCell.appendChild(badge); }
      statusCell.className = `cv-dot-status-cell ${statusLabel === "Đã từ chối" ? "is-rejected" : statusLabel === "Đã tuyển" ? "is-hired" : statusLabel === "Đã hẹn" ? "is-scheduled" : statusLabel === "Đã phỏng vấn" ? "is-interviewed" : "is-unscheduled"}`;
      const appointmentCell = document.createElement("td");
      appointmentCell.className = "cv-dot-appointment-cell";
      if (["Đã hẹn", "Đã phỏng vấn"].includes(nhanMenu) && candidate.thoi_gian_phong_van) {
        const rawTime = String(candidate.thoi_gian_phong_van);
        const match = rawTime.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
        if (match && /Z$/i.test(rawTime)) {
          const date = new Date(rawTime);
          const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).reduce((out, part) => (out[part.type] = part.value, out), {});
          appointmentCell.textContent = `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}/${parts.year}`;
        } else {
          appointmentCell.textContent = match
            ? `${match[4] ? `${match[4]}:${match[5]} ` : ""}${match[3]}/${match[2]}/${match[1]}`
            : rawTime;
        }
      } else {
        appointmentCell.textContent = "";
      }
      const actionsCell = document.createElement("td"); const actions = document.createElement("div"); actions.className = "cv-dot-actions";
      const interviewId = candidate.phong_van_id || candidate.id_phong_van || candidate.id_lich_phong_van || null;
      const role = layVaiTro();
      const laNguoiPhongVan = ["interviewer", "interview", "nguoi_phong_van", "nguoiphongvan", "phong_van"].includes(role);
      const duocPhanCong = [true, 1, "1", "true"].includes(candidate.duoc_phan_cong);
      if (candidate.cv_id && !laNguoiPhongVan) {
        const deleteCv = document.createElement("button"); deleteCv.type = "button"; deleteCv.className = "btn-xoa-cv"; deleteCv.textContent = "Xóa CV";
        deleteCv.addEventListener("click", async () => {
          if (!(await hopThoai.xacNhan({ loai: "xoa", tieuDe: "Xóa CV của ứng viên?", noiDung: `CV, hồ sơ và dữ liệu liên quan của **${candidate.ho_ten || "ứng viên này"}** sẽ bị xóa. Hành động này không thể hoàn tác.`, nutDongY: "Xóa CV" }))) return;
          deleteCv.disabled = true; deleteCv.textContent = "Đang xóa…";
          try {
            await api(`${API}/ung-vien/${candidate.id}/cv/${candidate.cv_id}`, { method: "DELETE" });
            hienThongBaoCVDot("Đã xóa CV và ứng viên thành công.", true);
            await taiCVTheoDot(dot);
          } catch (error) {
            deleteCv.disabled = false; deleteCv.textContent = "Xóa CV";
            alert(error.message || "Không thể xóa CV. Có thể tài khoản chưa có quyền xóa.");
          }
        }); actions.appendChild(deleteCv);
      }
      if (!["Đã từ chối", "Đã tuyển"].includes(nhanMenu)) {
        if (["Đã hẹn", "Đã phỏng vấn"].includes(nhanMenu)) {
          if (nhanMenu === "Đã hẹn" && !laNguoiPhongVan) {
            const reschedule = document.createElement("button"); reschedule.type = "button"; reschedule.textContent = "Đổi lịch hẹn phỏng vấn";
            reschedule.addEventListener("click", async () => {
              let resolvedId = interviewId;
              if (!resolvedId) {
                try { const schedules = await api(`${API}/phong-van`); const rows = Array.isArray(schedules) ? schedules : (schedules.data || []); const found = rows.find(item => Number(item.ung_vien_id) === Number(candidate.id) && String(item.trang_thai || "").toLowerCase() !== "huy"); resolvedId = found?.id || null; } catch (_) { }
              }
              if (resolvedId) moFormHenPhongVan(candidate, dot, resolvedId);
              else alert("Không tìm thấy lịch phỏng vấn đang hoạt động. Hãy tải lại danh sách CV.");
            });
            actions.appendChild(reschedule);
            if (![true, 1, "1", "true"].includes(candidate.co_danh_gia_phong_van)) {
              const cancelAppointment = document.createElement("button"); cancelAppointment.type = "button"; cancelAppointment.className = "btn-xoa-cv"; cancelAppointment.textContent = "Hủy lịch";
              cancelAppointment.addEventListener("click", async () => {
                let resolvedId = interviewId;
                if (!resolvedId) {
                  try { const schedules = await api(`${API}/phong-van`); const rows = Array.isArray(schedules) ? schedules : (schedules.data || []); const found = rows.find(item => Number(item.ung_vien_id) === Number(candidate.id) && String(item.trang_thai || "").toLowerCase() !== "huy"); resolvedId = found?.id || null; } catch (_) { }
                }
                if (!resolvedId) { alert("Không tìm thấy lịch phỏng vấn đang hoạt động. Hãy tải lại danh sách."); return; }
                if (!(await hopThoai.xacNhan({ loai: "xoa", nhan: "Xác nhận hủy", tieuDe: "Hủy lịch phỏng vấn?", noiDung: `Lịch phỏng vấn của **${candidate.ho_ten || "ứng viên này"}** sẽ bị hủy.`, nutDongY: "Hủy lịch", nutHuy: "Giữ lịch" }))) return;
                cancelAppointment.disabled = true; cancelAppointment.textContent = "Đang hủy…";
                try {
                  await api(`${API}/phong-van/${resolvedId}/trang-thai`, { method: "PATCH", body: JSON.stringify({ trang_thai: "huy" }) });
                  hienThongBaoCVDot("Đã hủy lịch phỏng vấn.", true);
                  await taiCVTheoDot(dot);
                } catch (error) {
                  cancelAppointment.disabled = false; cancelAppointment.textContent = "Hủy lịch";
                  alert(error.message || "Không thể hủy lịch phỏng vấn.");
                }
              });
              actions.appendChild(cancelAppointment);
            }
          }
          // Đã phỏng vấn (có phiếu đánh giá): nút "Đánh giá" thành "Xem kết quả phỏng vấn".
          const coDanhGia = candidate.co_danh_gia_phong_van === undefined || [true, 1, "1", "true"].includes(candidate.co_danh_gia_phong_van);
          const xemKetQua = nhanMenu === "Đã phỏng vấn" && coDanhGia;
          // "Xem kết quả" ai có quyền xem đều thấy; "Đánh giá" chỉ Admin/Quản lý hoặc người phỏng vấn được phân công (HR không chấm điểm).
          if (xemKetQua ? (!laNguoiPhongVan || duocPhanCong) : (["admin", "manager"].includes(role) || (laNguoiPhongVan && duocPhanCong))) {
            const evaluate = document.createElement("button");
            evaluate.type = "button";
            evaluate.className = xemKetQua ? "btn-danh-gia-cv btn-xem-ket-qua-pv" : "btn-danh-gia-cv";
            evaluate.textContent = xemKetQua ? "Xem kết quả phỏng vấn" : "Đánh giá";
            evaluate.addEventListener("click", async () => {
              const resolvedId = await timLichPhongVanDangMo(candidate, interviewId);
              if (!resolvedId) { alert("Không tìm thấy lịch phỏng vấn đang hoạt động. Hãy tải lại danh sách CV."); return; }
              await moKhungDanhGiaNhanh(resolvedId, false, xemKetQua);
            });
            actions.appendChild(evaluate);
          }
          // Đã phỏng vấn (có phiếu đánh giá): nút gửi mail kết quả nằm ngay trong menu "…" của dòng.
          if (nhanMenu === "Đã phỏng vấn" && coDanhGia && ["admin", "manager", "hr"].includes(role)) {
            const sendMail = document.createElement("button");
            sendMail.type = "button";
            sendMail.className = "btn-gui-mail-cv";
            sendMail.textContent = "Gửi mail kết quả";
            sendMail.addEventListener("click", async () => {
              const resolvedId = await timLichPhongVanDangMo(candidate, interviewId);
              if (!resolvedId) { alert("Không tìm thấy lịch phỏng vấn của ứng viên này. Hãy tải lại danh sách CV."); return; }
              await moKhungDanhGiaNhanh(resolvedId, true);
            });
            actions.appendChild(sendMail);
          }
          // Hủy kết quả phỏng vấn (Admin / Quản lý): xóa phiếu đánh giá + kết quả, ứng viên về "Đã hẹn".
          if (nhanMenu === "Đã phỏng vấn" && ["admin", "manager"].includes(role)) {
            const huyKetQua = document.createElement("button");
            huyKetQua.type = "button";
            huyKetQua.className = "btn-xoa-cv btn-huy-ket-qua-pv";
            huyKetQua.textContent = "Hủy kết quả phỏng vấn";
            huyKetQua.addEventListener("click", async () => {
              const resolvedId = await timLichPhongVanDangMo(candidate, interviewId);
              if (!resolvedId) { alert("Không tìm thấy lịch phỏng vấn của ứng viên này. Hãy tải lại danh sách CV."); return; }
              if (!(await hopThoai.xacNhan({ loai: "xoa", nhan: "Hủy kết quả", tieuDe: "Hủy kết quả phỏng vấn?", noiDung: `Phiếu đánh giá và kết quả phỏng vấn của **${candidate.ho_ten || "ứng viên này"}** sẽ bị xóa, ứng viên trở về trạng thái Đã hẹn để đánh giá lại. Hành động này không thể hoàn tác.`, nutDongY: "Hủy kết quả", nutHuy: "Giữ kết quả" }))) return;
              huyKetQua.disabled = true; huyKetQua.textContent = "Đang hủy…";
              try {
                const ketQua = await api(`${API}/danh-gia/${encodeURIComponent(resolvedId)}/ket-qua`, { method: "DELETE" });
                hienThongBaoCVDot(ketQua?.message || "Đã hủy kết quả phỏng vấn.", true);
                await taiCVTheoDot(dot);
              } catch (error) {
                huyKetQua.disabled = false; huyKetQua.textContent = "Hủy kết quả phỏng vấn";
                alert(error.message || "Không hủy được kết quả phỏng vấn.");
              }
            });
            actions.appendChild(huyKetQua);
          }
        } else if (nhanMenu === "Chưa hẹn" && !laNguoiPhongVan) {
          const schedule = document.createElement("button"); schedule.type = "button"; schedule.textContent = "Hẹn phỏng vấn";
          schedule.addEventListener("click", () => moFormHenPhongVan(candidate, dot)); actions.appendChild(schedule);
        }
      }
      if (actions.children.length > 0) {
        const menuWrap = document.createElement("div"); menuWrap.className = "cv-more-wrap";
        const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "cv-more-toggle"; toggle.textContent = "…"; toggle.title = "Thao tác khác"; toggle.setAttribute("aria-label", "Thao tác khác"); toggle.setAttribute("aria-expanded", "false");
        const menu = document.createElement("div"); menu.className = "cv-more-menu";
        [...actions.children].forEach(button => menu.appendChild(button));
        toggle.addEventListener("click", event => {
          event.stopPropagation();
          document.querySelectorAll(".cv-more-wrap.open").forEach(el => { if (el !== menuWrap) { el.classList.remove("open"); el.querySelector(".cv-more-toggle")?.setAttribute("aria-expanded", "false"); } });
          const open = menuWrap.classList.toggle("open"); toggle.setAttribute("aria-expanded", String(open));
          if (open) {
            const rect = toggle.getBoundingClientRect();
            menu.style.position = "fixed";
            menu.style.left = Math.max(8, Math.min(rect.right - 190, window.innerWidth - 198)) + "px";
            menu.style.top = Math.max(8, Math.min(rect.bottom + 5, window.innerHeight - 260)) + "px";
          }
        });
        ganDongMenuCV();
        menuWrap.append(toggle, menu); actions.appendChild(menuWrap);
      }
      actionsCell.appendChild(actions);
      tr.append(stt, details, score, statusCell, appointmentCell, actionsCell); tbody.appendChild(tr);
      const moRecap = () => {
        if (document.querySelector(".cv-dot-modal-ai-review")) return;
        const { modal } = taoModalCV(candidate.ho_ten ? `Hồ sơ ứng viên · ${candidate.ho_ten}` : "Hồ sơ ứng viên", "cv-dot-modal-ai-review");
        const content = document.createElement("div");
        content.className = "cv-dot-review-content";
        content.appendChild(taoChuDangTai("Đang tải CV và kết quả phân tích..."));
        modal.appendChild(content);
        hienThiChiTietUngVien(content, candidate, dot).catch(error => {
          content.textContent = error.message || "Không tải được CV và kết quả đánh giá.";
        });
      };
      details.classList.add("cv-dot-candidate-click-area");
      details.setAttribute("role", "button");
      details.setAttribute("tabindex", "0");
      details.setAttribute("aria-label", `Mở CV và đánh giá của ${candidate.ho_ten || "ứng viên"}`);
      details.addEventListener("click", moRecap);
      // Cho phép mở thẳng CV / lịch phỏng vấn của ứng viên này từ liên kết ở trang Tổng quan.
      tr.dataset.ungVienId = String(candidate.id);
      tr.__moCV = moRecap;
      // Người phỏng vấn không được sửa lịch nên mở hồ sơ + phiếu đánh giá của ứng viên.
      tr.__moLich = () => { if (!laNguoiPhongVan && interviewId) moFormHenPhongVan(candidate, dot, interviewId); else moRecap(); };
      details.addEventListener("keydown", event => {
        if (event.target === details && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); moRecap(); }
      });
      tr.classList.add("cv-dot-row-clickable");
      tr.setAttribute("tabindex", "0");
      tr.setAttribute("aria-label", `Mở CV và đánh giá của ${candidate.ho_ten || "ứng viên"}`);
      tr.addEventListener("click", event => {
        if (event.target.closest("button, a, input, select, textarea, label, [role='button']")) return;
        moRecap();
      });
      tr.addEventListener("keydown", event => {
        if ((event.key === "Enter" || event.key === " ") && event.target === tr) { event.preventDefault(); moRecap(); }
      });
    });
    tableEl.appendChild(tbody); table.appendChild(tableEl); section.appendChild(table);
    const applyCandidateFilters = () => {
      const statusFilter = rankingControls.querySelector('[data-filter="status"]').value;
      const sortMode = rankingControls.querySelector('[data-filter="sort"]').value;
      const rows = [...tbody.querySelectorAll("tr")];
      rows.sort((a, b) => sortMode === "score-asc" ? Number(a.dataset.score) - Number(b.dataset.score) : sortMode === "name-asc" ? a.dataset.name.localeCompare(b.dataset.name, "vi") : Number(b.dataset.score) - Number(a.dataset.score));
      let visibleIndex = 0;
      rows.forEach(row => { const visible = statusFilter === "all" || row.dataset.status === statusFilter; row.hidden = !visible; if (visible) visibleIndex += 1; row.cells[0].textContent = String(visible ? visibleIndex : "—"); tbody.appendChild(row); });
    };
    rankingControls.addEventListener("input", applyCandidateFilters);
    rankingControls.addEventListener("change", applyCandidateFilters);
    applyCandidateFilters();
  } catch (error) {
    section.replaceChildren(); section.appendChild(heading);
    const message = document.createElement("p"); message.textContent = error.message || "Không tải được danh sách CV"; section.appendChild(message);
  }
}

// Một trình nghe duy nhất đóng mọi menu "…" của bảng CV khi bấm ra ngoài (không gắn thêm mỗi lần vẽ lại bảng).
function ganDongMenuCV() {
  if (window.__dongMenuCVDaGan) return;
  window.__dongMenuCVDaGan = true;
  document.addEventListener("click", event => {
    document.querySelectorAll(".cv-more-wrap.open").forEach(wrap => {
      if (wrap.contains(event.target)) return;
      wrap.classList.remove("open");
      wrap.querySelector(".cv-more-toggle")?.setAttribute("aria-expanded", "false");
      const menu = wrap.querySelector(".cv-more-menu");
      if (menu) { menu.style.left = ""; menu.style.top = ""; }
    });
  });
}

// Chữ "Đang tải…" căn giữa khung chứa (kiểu .gd-dang-tai trong giao-dien.css); bị thay khi nội dung tải xong.
function taoChuDangTai(chu) {
  const p = document.createElement("p"); p.className = "gd-dang-tai"; p.textContent = chu;
  return p;
}

async function hienThiChiTietUngVien(container, candidate, dot) {
  container.replaceChildren();
  const panel = document.createElement("div"); panel.className = "cv-dot-candidate-detail";
  const info = document.createElement("section"); info.className = "cv-dot-detail-section cv-dot-candidate-info-strip";
  const infoGrid = document.createElement("div"); infoGrid.className = "cv-dot-detail-grid"; info.appendChild(infoGrid); panel.appendChild(info);
  const addInfo = (label, value) => { if (value === null || value === undefined || String(value).trim() === "") return; const item = document.createElement("div"); item.className = "cv-dot-detail-item"; const key = document.createElement("strong"); key.textContent = label; const val = document.createElement("span"); val.textContent = String(value); item.append(key, val); infoGrid.appendChild(item); };
  const cvSection = document.createElement("section"); cvSection.className = "cv-dot-detail-section cv-dot-cv-section";
  const cvTitleRow = document.createElement("div"); cvTitleRow.className = "cv-dot-cv-title-row";
  const cvTitle = document.createElement("h4"); cvTitle.textContent = "CV ứng viên";
  const reanalyzeButton = document.createElement("button"); reanalyzeButton.type = "button"; reanalyzeButton.className = "cv-dot-reanalyze-button"; reanalyzeButton.textContent = "Phân tích lại"; reanalyzeButton.hidden = true;
  cvTitleRow.append(cvTitle, reanalyzeButton); cvSection.appendChild(cvTitleRow);
  const cvContent = document.createElement("div"); cvContent.className = "cv-dot-inline-preview"; cvContent.appendChild(taoChuDangTai("Đang tải tệp CV...")); cvSection.appendChild(cvContent); panel.appendChild(cvSection);
  const analysisSection = document.createElement("section"); analysisSection.className = "cv-dot-detail-section cv-dot-ai-section";
  const analysisHeader = document.createElement("div"); analysisHeader.className = "cv-dot-analysis-header";
  const analysisTitle = document.createElement("h4"); analysisTitle.textContent = "Phân tích và đánh giá"; analysisHeader.appendChild(analysisTitle);
  const editButton = document.createElement("button"); editButton.type = "button"; editButton.className = "cv-dot-edit-ai-button"; editButton.textContent = "Sửa"; analysisSection.appendChild(analysisHeader);
  const analysisContent = document.createElement("div"); analysisContent.className = "cv-dot-ai-detail"; analysisContent.appendChild(taoChuDangTai("Đang tải kết quả phân tích...")); analysisSection.appendChild(analysisContent); panel.appendChild(analysisSection);
  container.appendChild(panel);
  let detail = null;
  let detailLoadError = null;
  try { detail = await api(`${API}/cv/review/${candidate.id}`); } catch (error) { detailLoadError = error; }
  const profile = detail?.ung_vien || candidate;
  if (detailLoadError) {
    const note = document.createElement("p");
    note.className = "cv-dot-detail-error";
    note.textContent = `Không tải được toàn bộ dữ liệu chi tiết: ${detailLoadError.message || "Lỗi máy chủ"}. Đang hiển thị dữ liệu có sẵn trong danh sách.`;
    container.insertBefore(note, panel);
  }
  infoGrid.replaceChildren();
  addInfo("Họ và tên", profile.ho_ten); addInfo("Email", profile.email); addInfo("Số điện thoại", profile.so_dien_thoai || profile.sdt); 
  const cvList = Array.isArray(detail?.cv) ? detail.cv : [];
  const cv = cvList[0] || null;
  const jds = Array.isArray(detail?.jd) ? detail.jd : [];
  const selectedJd = jds.find(item => Number(item.dot_tuyen_id || item.dot_tuyen?.id) === Number(dot.id)) || jds[0] || null;
  const analysisExists = Boolean(detail?.phan_tich?.id || detail?.phan_tich?.du_lieu_phan_tich || detail?.phan_tich?.du_lieu || candidate.phan_tich);
  reanalyzeButton.hidden = !cv?.id || !selectedJd?.id || !["admin", "manager", "hr"].includes(layVaiTro());
  reanalyzeButton.textContent = analysisExists ? "Phân tích lại" : "Phân tích CV";
  reanalyzeButton.addEventListener("click", async () => {
    if (!cv?.id || !selectedJd?.id) return;
    reanalyzeButton.disabled = true; reanalyzeButton.textContent = "Đang phân tích...";
    const error = document.createElement("p"); error.className = "cv-dot-detail-error"; error.textContent = "AI đang phân tích CV, vui lòng chờ..."; cvContent.replaceChildren(error);
    try {
      const analyzed = await api(`${API}/cv/review/${profile.id}/analyze`, { method: "POST", body: JSON.stringify({ cv_id: cv.id, jd_id: selectedJd.id }) });
      const analysisResult = analyzed?.phan_tich;
      const total = Number(analysisResult?.score?.tong ?? analysisResult?.score?.total ?? analysisResult?.diem_phu_hop);
      if (!analysisResult || !Number.isFinite(total)) throw new Error("AI chưa trả đủ kết quả để lưu.");
      const confirmResult = await api(`${API}/cv/review/${profile.id}/confirm`, { method: "POST", body: JSON.stringify({ cv_id: cv.id, jd_id: selectedJd.id, phan_tich: analysisResult, diem: total, de_xuat: analysisResult?.score?.de_xuat || (total < 60 ? "chua_phu_hop" : total < 80 ? "can_nhac" : "nen_phong_van"), ly_do: "Phân tích từ form CV ứng viên." }) });
      hienThongBaoCVDot(confirmResult?.message || "Đã phân tích và lưu CV thành công.", true);
      await hienThiChiTietUngVien(container, candidate, dot);
    } catch (error) {
      cvContent.textContent = error.message || "Không thể phân tích CV.";
      reanalyzeButton.disabled = false; reanalyzeButton.textContent = analysisExists ? "Phân tích lại" : "Phân tích CV";
    }
  });
  addInfo("Tệp CV", cv?.ten_file || candidate.ten_file);
  if (cv?.loai_file) addInfo("Định dạng", cv.loai_file);
  if (cv?.ngay_tai_len) addInfo("Ngày tải lên", dinhDangNgay(cv.ngay_tai_len));
  const rawAnalysis = detail?.phan_tich?.du_lieu_phan_tich || detail?.phan_tich?.du_lieu || candidate.phan_tich?.du_lieu_phan_tich || candidate.phan_tich;
  let analysis = typeof rawAnalysis === "string" ? (() => { try { return JSON.parse(rawAnalysis); } catch { return null; } })() : rawAnalysis;
  const storedAnalysis = detail?.phan_tich || candidate.phan_tich || {};
  if (!analysis || typeof analysis !== "object") analysis = {};
  const storedFields = { tom_tat: storedAnalysis.tom_tat, diem_manh: storedAnalysis.diem_manh, diem_yeu: storedAnalysis.diem_yeu, canh_bao: storedAnalysis.canh_bao, giai_thich: storedAnalysis.giai_thich, goi_y: storedAnalysis.goi_y };
  for (const [key, value] of Object.entries(storedFields)) {
    if ((analysis[key] === undefined || analysis[key] === null || analysis[key] === "") && value !== undefined && value !== null && value !== "") {
      if (typeof value === "string" && /^[\[{]/.test(value.trim())) { try { analysis[key] = JSON.parse(value); } catch { analysis[key] = value; } }
      else analysis[key] = value;
    }
  }
  let scoreRaw = detail?.phan_tich?.diem_phu_hop ?? detail?.phan_tich?.diem ?? candidate.diem_ai ?? candidate.diem_ghi_de ?? analysis?.score?.tong ?? analysis?.score?.total;
  analysisContent.replaceChildren();
  const preferredLabels = {
    summary: "Tóm tắt", tom_tat: "Tóm tắt", summary_candidate: "Tóm tắt ứng viên", strengths: "Điểm mạnh", diem_manh: "Điểm mạnh", weaknesses: "Điểm yếu", diem_yeu: "Điểm yếu", matched_skills: "Kỹ năng phù hợp", ky_nang_phu_hop: "Kỹ năng phù hợp", missing_skills: "Kỹ năng còn thiếu", ky_nang_thieu: "Kỹ năng còn thiếu", recommendation: "Đề xuất", de_xuat: "Đề xuất", explanation: "Giải thích điểm số", ly_do: "Lý do đánh giá", flags: "Lưu ý", canh_bao: "Lưu ý", experience: "Kinh nghiệm", kinh_nghiem: "Kinh nghiệm", education: "Học vấn", hoc_van: "Học vấn", skills: "Kỹ năng", ky_nang: "Kỹ năng", certifications: "Chứng chỉ", projects: "Dự án", languages: "Ngoại ngữ", achievements: "Thành tựu", work_experience: "Kinh nghiệm làm việc", education_level: "Trình độ học vấn", contact: "Thông tin liên hệ", overall: "Đánh giá tổng quan", criteria: "Tiêu chí đánh giá", match_reason: "Mức độ phù hợp", details: "Chi tiết đánh giá"
  };
  const normalizeKey = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[_-]+/g, " ").trim();
  const extraLabels = { "chung chi": "Chứng chỉ", "hoc van": "Học vấn", "ung vien trung tiem nang": "", "can nhac": "Cân nhắc", "nen phong van": "Nên phỏng vấn", "chua phu hop": "Chưa phù hợp", "extraction": "", "score": "Điểm", "recommendation": "Đề xuất", "linkedin": "LinkedIn", "github": "GitHub", "portfolio": "Portfolio", "school": "Trường học", "major": "Ngành học", "degree": "Bằng cấp", "year": "Năm", "company": "Công ty", "position": "Chức danh", "duration": "Thời gian", "description": "Mô tả", "matched skills": "Kỹ năng khớp", "missing skills": "Kỹ năng còn thiếu", "soft skills": "Kỹ năng mềm", "gap": "Khoảng trống công việc", "job hopping": "Nhảy việc nhiều", "contact missing": "Thiếu thông tin liên hệ", "flags": "Cờ cảnh báo" };
  const labels = value => preferredLabels[value] || extraLabels[normalizeKey(value)] || String(value).replace(/[_-]+/g, " ").replace(/\b\w/g, char => char.toUpperCase());
  const hiddenKeys = new Set(["score", "tong", "total", "cv_id", "jd_id", "ung_vien_id", "ly_do_xac_nhan", "ly_do_xac_nhan_ai", "reason", "nha_cung_cap", "provider", "model", "cham_diem", "trich_xuat", "extraction", "metadata", "ung vien trung tiem nang"]);
  const displayFieldOrder = ["diem manh", "strengths", "diem yeu", "weaknesses", "chung chi", "certifications", "kinh nghiem", "experience", "work experience", "ky nang", "skills", "matched skills", "missing skills", "ngoai ngu", "languages", "so nam kinh nghiem", "years of experience", "skill scores", "cham diem ky nang", "criteria scores", "tom tat", "summary"];
  const displayRank = key => { const normalized = normalizeKey(key); const index = displayFieldOrder.indexOf(normalized); return index < 0 ? 99 : index; };
  const displaySpecs = [
    { label: "Họ tên", aliases: ["ho ten", "name", "full name", "candidate name"], fallback: profile.ho_ten },
    { label: "SĐT", aliases: ["so dien thoai", "sdt", "phone", "phone number", "mobile"], fallback: profile.so_dien_thoai || profile.sdt },
    { label: "Email", aliases: ["email", "email address"], fallback: profile.email },
    { label: "Học vấn", aliases: ["hoc van", "education", "education history"] },
    { label: "Điểm mạnh", aliases: ["diem manh", "strengths", "strength", "strength points"], fallback: storedAnalysis.diem_manh },
    { label: "Điểm yếu", aliases: ["diem yeu", "diem can cai thien", "weaknesses", "weakness", "areas to improve"], fallback: storedAnalysis.diem_yeu },
    { label: "Chứng chỉ", aliases: ["chung chi", "certifications", "certificates", "certificate"] },
    { label: "Kỹ năng", aliases: ["ky nang", "skills", "skill"] },
    { label: "Số năm kinh nghiệm", aliases: ["so nam kinh nghiem", "years of experience", "experience years", "years experience"] },
    { label: "Kỹ năng còn thiếu", aliases: ["missing skills", "ky nang thieu", "ky nang con thieu"] },
    { label: "Cờ cảnh báo", aliases: ["co canh bao", "flags", "warning flags", "warnings", "canh bao"], fallback: storedAnalysis.canh_bao },
    { label: "Tóm tắt", aliases: ["tom tat", "summary", "summary candidate", "overall summary"], fallback: storedAnalysis.tom_tat },
    { label: "Điểm thành phần", aliases: ["diem thanh phan", "component scores", "criteria scores", "skill scores"] },
    { label: "Điểm tương thích", aliases: ["compatibility score", "diem tuong thich", "match score"], fallback: scoreRaw },
    { label: "Đề xuất", aliases: ["de xuat", "recommendation"], fallback: analysis?.score?.de_xuat || storedAnalysis.de_xuat },
    { label: "Ghi chú", aliases: ["ghi chu", "ly do", "reason", "explanation", "giai thich", "ly do danh gia"], fallback: storedAnalysis.ly_do_ghi_de || storedAnalysis.ly_do || storedAnalysis.giai_thich }
  ];
  const findAnalysisValue = aliases => {
    let found;
    let objectFallback;
    const visit = obj => {
      if (found !== undefined || !obj || typeof obj !== "object") return;
      for (const [key, value] of Object.entries(obj)) {
        if (aliases.includes(normalizeKey(key)) && value !== null && value !== undefined && value !== "") {
          if (value && typeof value === "object" && !Array.isArray(value)) objectFallback ??= value;
          else { found = value; return; }
        }
        if (value && typeof value === "object") visit(value);
        if (found !== undefined) return;
      }
    };
    visit(analysis);
    return found !== undefined ? found : objectFallback;
  };
  const displayText = value => {
    const flattenObject = (object, prefix = "") => Object.entries(object).flatMap(([key, child]) => {
      const label = labels(key);
      const nextPrefix = prefix ? `${prefix} / ${label}` : label;
      if (child && typeof child === "object" && !Array.isArray(child)) return flattenObject(child, nextPrefix);
      if (Array.isArray(child)) return child.map(item => `- ${nextPrefix}: ${item && typeof item === "object" ? displayText(item) : String(item ?? "")}`);
      return [`- ${nextPrefix}: ${String(child ?? "")}`];
    }).join("\n");
    if (Array.isArray(value)) return value.map(item => item && typeof item === "object" ? displayText(item) : `- ${String(item ?? "")}`).filter(line => line && line !== "- [object Object]").join("\n");
    if (value && typeof value === "object") return flattenObject(value).split("\n").filter(line => !line.includes("[object Object]")).join("\n");
    if (typeof value === "string" && value.includes("\n")) return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => line.startsWith("-") ? line : `- ${line}`).join("\n");
    const normalized = normalizeKey(value);
    if (normalized === "can nhac") return "Cân nhắc";
    if (normalized === "nen phong van") return "Nên phỏng vấn";
    if (normalized === "chua phu hop") return "Chưa phù hợp";
    return String(value ?? "");
  };
  // Gắn nhãn trường (data-field) để CSS trình bày riêng từng loại; danh sách "- ..." hiển thị thành <ul>.
  const fieldSlug = label => normalizeKey(label).replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const fillReviewText = (element, value) => {
    const textValue = String(value ?? "");
    const lines = textValue.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (lines.length && lines.every(line => /^[-•]\s*/.test(line))) {
      const list = document.createElement("ul"); list.className = "cv-ai-list";
      lines.forEach(line => { const li = document.createElement("li"); li.textContent = line.replace(/^[-•]\s*/, ""); list.appendChild(li); });
      element.replaceChildren(list);
    } else element.textContent = textValue;
  };
  const renderAnalysisDisplay = () => {
    analysisContent.replaceChildren();
    const componentSpecs = [
      { key: "skill_score", label: "Kỹ năng", aliases: ["skill score", "skills score", "diem ky nang", "ky nang", "skill", "skills", "skill_score"] },
      { key: "experience_score", label: "Kinh nghiệm", aliases: ["experience score", "diem kinh nghiem", "kinh nghiem", "experience", "experience_score"] },
      { key: "education_score", label: "Học vấn", aliases: ["education score", "diem hoc van", "hoc van", "education", "education_score"] },
      { key: "soft_skills_score", label: "Kĩ năng mềm", aliases: ["soft skills score", "diem ky nang mem", "ky nang mem", "soft skills", "soft_skills", "soft_skills_score"] }
    ];
    for (const spec of displaySpecs) {
      let value = findAnalysisValue(spec.aliases);
      if (value === undefined || value === null || value === "") value = spec.fallback;
      if (spec.label === "Điểm thành phần") {
        const scoreRoot = analysis?.score && typeof analysis.score === "object" ? analysis.score : {};
        const componentRoot = findAnalysisValue(["component scores", "criteria scores", "skill scores", "diem thanh phan", "cham diem ky nang"]);
        const rows = componentSpecs.map(part => {
          let point = scoreRoot[part.key];
          if (point === undefined) point = Object.entries(scoreRoot).find(([key]) => part.aliases.includes(normalizeKey(key)))?.[1];
          if (point === undefined && componentRoot && typeof componentRoot === "object") point = Object.entries(componentRoot).find(([key]) => part.aliases.includes(normalizeKey(key)))?.[1];
          return { label: part.label, value: point };
        });
        const item = document.createElement("div"); item.className = "cv-dot-ai-item"; item.dataset.field = fieldSlug(spec.label);
        const title = document.createElement("strong"); title.textContent = "Điểm thành phần"; item.appendChild(title);
        const text = document.createElement("div"); text.className = "cv-dot-ai-review-text cv-ai-diem-thanh-phan";
        rows.forEach(row => {
          const empty = row.value === undefined || row.value === null || row.value === "";
          const number = Number(String(row.value ?? "").split("/")[0]);
          const line = document.createElement("div"); line.className = "cv-ai-diem-dong";
          const name = document.createElement("span"); name.className = "cv-ai-diem-ten"; name.textContent = row.label;
          const bar = document.createElement("span"); bar.className = "cv-ai-diem-thanh"; const fill = document.createElement("i"); fill.style.width = `${Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0}%`; bar.appendChild(fill);
          const val = document.createElement("span"); val.className = "cv-ai-diem-so"; val.textContent = empty ? "—" : `${displayText(row.value)}${String(row.value).includes("/") ? "" : "/100"}`;
          line.append(name, bar, val); text.appendChild(line);
        });
        item.appendChild(text); analysisContent.appendChild(item); continue;
      }
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0) || (typeof value === "object" && !Array.isArray(value) && (Object.keys(value).length === 0 || !Object.values(value).some(item => item !== null && item !== undefined && item !== "" && (!Array.isArray(item) || item.length))))) continue;
      if (spec.label === "Học vấn") {
        const flattenedEducation = displayText(value).split("\n").map(line => line.replace(/^[-•]\s*/, "").trim()).filter(line => line && line !== "[object Object]").join(" · ").trim();
        if (!flattenedEducation) continue;
        value = flattenedEducation;
      }
      if (spec.label === "Cờ cảnh báo") {
        const warningText = Array.isArray(value) ? value.map(item => typeof item === "object" ? JSON.stringify(item) : String(item)).join(" ") : typeof value === "object" ? JSON.stringify(value) : String(value);
        if (!warningText.trim() || /một số trích dẫn|some citations|no specific flags|không có cảnh báo|không có cờ cảnh báo|không nhảy việc nhiều|không có dấu hiệu nhảy việc|no warning|no job hopping|job[_ ]hopping.{0,15}(false|no|none)/i.test(warningText)) continue;
        if (/^(false|no|none|không|không có|n\/a|null|\[\])$/i.test(warningText.trim())) continue;
      }
      const item = document.createElement("div"); item.className = "cv-dot-ai-item"; item.dataset.field = fieldSlug(spec.label);
      const title = document.createElement("strong"); title.textContent = spec.label;
      const text = document.createElement("div"); text.className = "cv-dot-ai-review-text";
      if (spec.label === "Điểm tương thích") {
        const number = Number(value);
        text.textContent = `${Math.round(number * 10) / 10}/100`;
        if (Number.isFinite(number)) item.classList.add(number >= 80 ? "cv-score-high" : number >= 60 ? "cv-score-mid" : "cv-score-low");
      } else {
        fillReviewText(text, displayText(value));
      }
      item.append(title, text); analysisContent.appendChild(item);
    }
    if (!analysisContent.childElementCount) { const noAnalysis = document.createElement("p"); noAnalysis.textContent = "Chưa có kết quả phân tích được lưu cho ứng viên này."; analysisContent.appendChild(noAnalysis); }
  };
  renderAnalysisDisplay();
  const editForm = document.createElement("form"); editForm.className = "cv-dot-edit-ai-form"; editForm.hidden = true;
  const editFields = [];
  const fieldAliases = [
    { key: "ho_ten", label: "Họ tên", type: "profile", aliases: ["ho ten", "name", "full name", "candidate name"] },
    { key: "so_dien_thoai", label: "SĐT", type: "profile", aliases: ["so dien thoai", "sdt", "phone", "phone number", "mobile"] },
    { key: "email", label: "Email", type: "profile", aliases: ["email", "email address"] },
    { label: "Học vấn", aliases: ["hoc van", "education", "education history"] },
    { label: "Điểm mạnh", aliases: ["diem manh", "strengths", "strength", "strength points"] },
    { label: "Điểm yếu", aliases: ["diem yeu", "diem can cai thien", "weaknesses", "weakness", "areas to improve"] },
    { label: "Chứng chỉ", aliases: ["chung chi", "certifications", "certificates", "certificate"] },
    { label: "Kỹ năng", aliases: ["ky nang", "skills", "skill"] },
    { label: "Số năm kinh nghiệm", aliases: ["so nam kinh nghiem", "years of experience", "experience years", "years experience"] },
    { label: "Kỹ năng còn thiếu", aliases: ["missing skills", "ky nang thieu", "ky nang con thieu"] },
    { label: "Cờ cảnh báo", aliases: ["co canh bao", "flags", "warning flags", "warnings", "canh bao"] },
    { label: "Tóm tắt", aliases: ["tom tat", "summary", "summary candidate", "overall summary"] },
    { label: "Điểm thành phần", aliases: ["cham diem ky nang", "skill scores", "skills score", "skill ratings", "diem ky nang", "criteria scores", "component scores", "diem thanh phan"] }
  ];
  const labelOverrides = { "chung chi": "Chứng chỉ", "hoc van": "Học vấn", "can nhac": "Cân nhắc", "nen phong van": "Nên phỏng vấn", "chua phu hop": "Chưa phù hợp", "diem manh": "Điểm mạnh", "diem yeu": "Điểm yếu", "ky nang": "Kỹ năng", "ngoai ngu": "Ngoại ngữ", "tom tat": "Tóm tắt", "so nam kinh nghiem": "Số năm kinh nghiệm", "de xuat": "Đề xuất", "ghi chu": "Ghi chú", "ly do": "Ghi chú" };
  const editHiddenKeys = new Set(["nha cung cap", "provider", "model", "metadata", "extraction", "trich xuat", "ung vien trung tiem nang", "cv id", "jd id", "ung vien id", "ly do xac nhan", "ly do xac nhan ai"]);
  const editLabels = value => labelOverrides[normalizeKey(value)] || String(value ?? "").replace(/[_-]+/g, " ").replace(/\b\w/g, char => char.toUpperCase());
  const aliasFor = key => fieldAliases.find(item => item.aliases.includes(normalizeKey(key)));
  const orderedRank = key => { const found = aliasFor(key); return found ? fieldAliases.indexOf(found) : 99; };
  const profileInputs = {};
  const profileRow = document.createElement("div"); profileRow.className = "cv-dot-edit-ai-profile-row";
  for (const field of fieldAliases.filter(item => item.type === "profile")) {
    const control = document.createElement("input"); control.type = field.key === "email" ? "email" : "text"; control.name = field.key;
    const currentValue = field.key === "ho_ten" ? profile.ho_ten : field.key === "email" ? profile.email : (profile.so_dien_thoai || profile.sdt);
    control.value = currentValue || ""; control.dataset.profileField = field.key;
    const wrap = document.createElement("label"); wrap.className = "cv-dot-edit-ai-field";
    const title = document.createElement("span"); title.textContent = `${field.label}:`; wrap.append(title, control); profileRow.appendChild(wrap); profileInputs[field.key] = control;
  }
  editForm.appendChild(profileRow);
  const candidatesToEdit = [];
  const collectEditableFields = (value, path = []) => {
    if (value === null || value === undefined || editHiddenKeys.has(normalizeKey(path[path.length - 1]))) return;
    if (typeof value === "object" && !Array.isArray(value)) {
      const entries = Object.entries(value).sort(([a], [b]) => orderedRank(a) - orderedRank(b));
      entries.forEach(([key, child]) => collectEditableFields(child, [...path, key]));
      return;
    }
    const key = normalizeKey(path[path.length - 1]);
    if (["score", "tong", "total", "de xuat", "recommendation", "ghi chu", "ly do", "reason"].includes(key)) return;
    const matched = aliasFor(path[path.length - 1]);
    const normalizedPath = path.map(normalizeKey);
    if (normalizedPath[0] === "score") return;
    const parentIsScoredSkills = normalizedPath.some(part => part.includes("skill score") || part.includes("cham diem ky nang") || part.includes("diem ky nang") || part.includes("criteria score")) || (typeof value === "number" && normalizedPath.slice(0, -1).includes("score"));
    const allowed = Boolean(matched && matched.type !== "profile") || parentIsScoredSkills;
    if (!allowed) return;
    const labelText = matched?.label || editLabels(path[path.length - 1]);
    const isNumber = parentIsScoredSkills || (typeof value === "number" && /(^| )(score|diem|tong|total)( |$)/i.test(key)) || /(^| )(score|diem so|tong diem|years|so nam|year)( |$)/i.test(key) && !["diem manh", "diem yeu", "diem can cai thien"].includes(key);
    candidatesToEdit.push({ path, value, labelText, isNumber, rank: matched ? fieldAliases.indexOf(matched) : 10 });
  };
  collectEditableFields(analysis);
  const editDefaults = [
    { key: "hoc_van", label: "Học vấn", aliases: ["hoc van", "education", "education history"] },
    { key: "diem_manh", label: "Điểm mạnh", aliases: ["diem manh", "strengths", "strength", "strength points"] },
    { key: "diem_yeu", label: "Điểm yếu", aliases: ["diem yeu", "diem can cai thien", "weaknesses", "weakness", "areas to improve"] },
    { key: "chung_chi", label: "Chứng chỉ", aliases: ["chung chi", "certifications", "certificates", "certificate"] },
    { key: "ky_nang", label: "Kỹ năng", aliases: ["ky nang", "skills", "skill"] },
    { key: "so_nam_kinh_nghiem", label: "Số năm kinh nghiệm", aliases: ["so nam kinh nghiem", "years of experience", "experience years", "years experience"] },
    { key: "ky_nang_thieu", label: "Kỹ năng còn thiếu", aliases: ["missing skills", "ky nang thieu", "ky nang con thieu"] },
    { key: "canh_bao", label: "Cờ cảnh báo", aliases: ["co canh bao", "flags", "warning flags", "warnings", "canh bao"] },
    { key: "tom_tat", label: "Tóm tắt", aliases: ["tom tat", "summary", "summary candidate", "overall summary"] }
  ];
  for (const field of editDefaults) {
    let existingValue = findAnalysisValue(field.aliases);
    if (field.label === "Cờ cảnh báo" && existingValue !== undefined) {
      const warningText = typeof existingValue === "object" ? JSON.stringify(existingValue) : String(existingValue ?? "");
      if (!warningText.trim() || /một số trích dẫn|some citations|no specific flags|không có cảnh báo|không có cờ cảnh báo|không nhảy việc nhiều|không có dấu hiệu nhảy việc|no warning|no job hopping|job[_ ]hopping.{0,15}(false|no|none)/i.test(warningText) || /^(false|no|none|không|không có|n\/a|null|\[\])$/i.test(warningText.trim())) existingValue = "";
    }
    if (existingValue === undefined || existingValue === "" || (existingValue && typeof existingValue === "object" && !Array.isArray(existingValue))) {
      const initialValue = existingValue && typeof existingValue === "object" ? displayText(existingValue) : (existingValue ?? "");
      candidatesToEdit.push({ path: [field.key], value: initialValue, labelText: field.label, isNumber: false, rank: fieldAliases.findIndex(item => item.label === field.label) });
    }
  }
  candidatesToEdit.sort((a, b) => a.rank - b.rank);
  const seenFieldNames = new Set();
  for (const field of candidatesToEdit) {
    const fieldKey = normalizeKey(field.path[field.path.length - 1]);
    if (seenFieldNames.has(fieldKey) && field.rank < 99) continue;
    seenFieldNames.add(fieldKey);
    const wrap = document.createElement("label"); wrap.className = field.isNumber ? "cv-dot-edit-ai-field cv-dot-edit-ai-score-field" : "cv-dot-edit-ai-field";
    const title = document.createElement("span"); title.textContent = `${field.labelText}:`;
    const control = document.createElement(field.isNumber ? "input" : "textarea");
    if (field.isNumber) { control.type = "number"; control.min = "0"; control.max = "100"; control.step = "0.1"; control.className = "cv-dot-edit-ai-score-input"; }
    else control.rows = Array.isArray(field.value) || String(field.value).length > 110 ? 3 : 2;
    control.value = Array.isArray(field.value) ? field.value.map(item => typeof item === "object" ? displayText(item) : String(item)).join("\n") : String(field.value ?? "");
    control.dataset.valueType = Array.isArray(field.value) ? "array" : typeof field.value; control.dataset.path = JSON.stringify(field.path);
    wrap.append(title, control); editForm.appendChild(wrap); editFields.push(control);
  }
  const scoreRootForEdit = analysis?.score && typeof analysis.score === "object" ? analysis.score : {};
  const componentRootForEdit = findAnalysisValue(["component scores", "criteria scores", "skill scores", "diem thanh phan", "cham diem ky nang"]);
  const componentEditSpecs = [
    { key: "skill_score", label: "Kỹ năng", aliases: ["skill score", "skills score", "diem ky nang", "ky nang", "skill", "skills", "skill_score"] },
    { key: "experience_score", label: "Kinh nghiệm", aliases: ["experience score", "diem kinh nghiem", "kinh nghiem", "experience", "experience_score"] },
    { key: "education_score", label: "Học vấn", aliases: ["education score", "diem hoc van", "hoc van", "education", "education_score"] },
    { key: "soft_skills_score", label: "Kĩ năng mềm", aliases: ["soft skills score", "diem ky nang mem", "ky nang mem", "soft skills", "soft_skills", "soft_skills_score"] }
  ];
  const componentEditGroup = document.createElement("div"); componentEditGroup.className = "cv-dot-edit-ai-component-group";
  const componentTitle = document.createElement("strong"); componentTitle.textContent = "Điểm thành phần:"; componentEditGroup.appendChild(componentTitle);
  for (const part of componentEditSpecs) {
    let value = scoreRootForEdit[part.key];
    if (value === undefined) value = Object.entries(scoreRootForEdit).find(([key]) => part.aliases.includes(normalizeKey(key)))?.[1];
    if (value === undefined && componentRootForEdit && typeof componentRootForEdit === "object") value = Object.entries(componentRootForEdit).find(([key]) => part.aliases.includes(normalizeKey(key)))?.[1];
    const row = document.createElement("label"); row.className = "cv-dot-edit-ai-component-row";
    const title = document.createElement("span"); title.textContent = `- ${part.label}:`;
    const control = document.createElement("input"); control.type = "number"; control.min = "0"; control.max = "100"; control.step = "0.1"; control.className = "cv-dot-edit-ai-score-input"; control.value = value === undefined || value === null ? "" : String(value).replace(/\/100$/, ""); control.placeholder = "0–100";
    control.dataset.valueType = "number"; control.dataset.path = JSON.stringify(["score", part.key]);
    row.append(title, control); componentEditGroup.appendChild(row); editFields.push(control);
  }
  editForm.appendChild(componentEditGroup);
  const scoreInput = document.createElement("input"); scoreInput.type = "number"; scoreInput.name = "diem"; scoreInput.min = "0"; scoreInput.max = "100"; scoreInput.step = "0.1"; scoreInput.required = true; scoreInput.value = Number.isFinite(Number(scoreRaw)) ? String(Number(scoreRaw)) : String(Number(analysis?.score?.tong) || 0);
  const recommendation = document.createElement("select"); recommendation.name = "de_xuat"; recommendation.innerHTML = '<option value="nen_phong_van">Nên phỏng vấn</option><option value="can_nhac">Cân nhắc</option><option value="chua_phu_hop">Chưa phù hợp</option>';
  const scoreForRecommendation = Number(scoreInput.value);
  recommendation.value = Number.isFinite(scoreForRecommendation)
    ? (scoreForRecommendation < 60 ? "chua_phu_hop" : scoreForRecommendation < 80 ? "can_nhac" : "nen_phong_van")
    : "can_nhac";
  const reasonInput = document.createElement("textarea"); reasonInput.name = "ly_do"; reasonInput.rows = 2; reasonInput.placeholder = "Nhập lý do đánh giá của người phụ trách"; reasonInput.value = storedAnalysis.ly_do_ghi_de || storedAnalysis.ly_do || storedAnalysis.giai_thich || findAnalysisValue(["ghi chu", "ly do", "reason", "explanation", "giai thich"]) || "";
  const createEditField = (label, control) => { const wrap = document.createElement("label"); wrap.className = "cv-dot-edit-ai-field"; const title = document.createElement("span"); title.textContent = `${label}:`; wrap.append(title, control); return wrap; };
  scoreInput.addEventListener("input", () => {
    const value = Number(scoreInput.value);
    if (!Number.isFinite(value)) return;
    recommendation.value = value < 60 ? "chua_phu_hop" : value < 80 ? "can_nhac" : "nen_phong_van";
  });
  const scoreRecommendationRow = document.createElement("div"); scoreRecommendationRow.className = "cv-dot-edit-ai-meta-row";
  scoreRecommendationRow.append(createEditField("Điểm tương thích", scoreInput), createEditField("Đề xuất", recommendation));
  editForm.appendChild(scoreRecommendationRow); editForm.appendChild(createEditField("Ghi chú", reasonInput));
  const editActions = document.createElement("div"); editActions.className = "cv-dot-edit-ai-actions";
  const cancelEdit = document.createElement("button"); cancelEdit.type = "button"; cancelEdit.textContent = "Hủy"; cancelEdit.className = "cv-dot-edit-cancel";
  const saveEdit = document.createElement("button"); saveEdit.type = "submit"; saveEdit.textContent = "Lưu toàn bộ nội dung"; saveEdit.className = "cv-dot-edit-save";
  editActions.append(cancelEdit, saveEdit); editForm.appendChild(editActions); analysisSection.insertBefore(editForm, analysisContent);
  editButton.addEventListener("click", () => { editForm.hidden = !editForm.hidden; analysisContent.hidden = !editForm.hidden; editButton.textContent = editForm.hidden ? "Sửa" : "Hủy sửa"; if (!editForm.hidden) editFields[0]?.focus(); });
  cancelEdit.addEventListener("click", () => { editForm.hidden = true; analysisContent.hidden = false; editButton.textContent = "Sửa"; });
  editForm.addEventListener("submit", async event => {
    event.preventDefault(); saveEdit.disabled = true; saveEdit.textContent = "Đang lưu...";
    try {
      const editedAnalysis = JSON.parse(JSON.stringify(analysis || {}));
      for (const control of editFields) {
        const path = JSON.parse(control.dataset.path);
        let target = editedAnalysis;
        for (let index = 0; index < path.length - 1; index += 1) {
          const part = path[index];
          if (target[part] === null || typeof target[part] !== "object") target[part] = typeof path[index + 1] === "number" ? [] : {};
          target = target[part];
        }
        const key = path[path.length - 1];
        let value = control.value.trim();
        if (control.dataset.valueType === "array") value = value ? value.split(/\r?\n/).map(item => item.trim()).filter(Boolean).map(item => { try { return JSON.parse(item); } catch { return item; } }) : [];
        else if (control.dataset.valueType === "number" && value !== "") value = Number(value);
        else if (control.dataset.valueType === "boolean") value = value.toLowerCase() === "true" || value.toLowerCase() === "có";
        target[key] = value;
      }
      const savedNote = reasonInput.value.trim();
      const noteAliases = new Set(["ghi chu", "ly do", "reason", "explanation", "giai thich", "ly do danh gia", "ly do ghi de"]);
      const updateExistingNotes = value => {
        if (!value || typeof value !== "object") return;
        for (const [key, child] of Object.entries(value)) {
          if (noteAliases.has(normalizeKey(key))) value[key] = savedNote;
          else if (child && typeof child === "object") updateExistingNotes(child);
        }
      };
      updateExistingNotes(editedAnalysis);
      editedAnalysis.ghi_chu = savedNote;
      editedAnalysis.score = editedAnalysis.score && typeof editedAnalysis.score === "object" ? editedAnalysis.score : {};
      editedAnalysis.score.tong = Number(scoreInput.value);
      editedAnalysis.score.de_xuat = recommendation.value;
      const profilePayload = { ho_ten: profileInputs.ho_ten.value.trim(), email: profileInputs.email.value.trim(), so_dien_thoai: profileInputs.so_dien_thoai.value.trim() };
      if (!profilePayload.ho_ten) throw new Error("Họ và tên không được để trống.");
      await api(`${API}/ung-vien/${candidate.id}`, { method: "PUT", body: JSON.stringify(profilePayload) });
      const payload = { du_lieu_phan_tich: editedAnalysis, diem: Number(scoreInput.value), de_xuat: recommendation.value, ly_do: reasonInput.value.trim() || "Đã chỉnh sửa nội dung đánh giá." };
      await api(`${API}/cv/review/${candidate.id}/override`, { method: "PUT", body: JSON.stringify(payload) });
      analysis = editedAnalysis;
      scoreRaw = Number(scoreInput.value);
      profile.ho_ten = profilePayload.ho_ten; profile.email = profilePayload.email; profile.so_dien_thoai = profilePayload.so_dien_thoai; profile.sdt = profilePayload.so_dien_thoai;
      storedAnalysis.de_xuat = recommendation.value;
      storedAnalysis.ly_do_ghi_de = reasonInput.value.trim();
      storedAnalysis.ly_do = reasonInput.value.trim();
      infoGrid.replaceChildren();
      addInfo("Họ và tên", profile.ho_ten); addInfo("Email", profile.email); addInfo("Số điện thoại", profile.so_dien_thoai);  addInfo("Tệp CV", cv?.ten_file || candidate.ten_file); if (cv?.loai_file) addInfo("Định dạng", cv.loai_file); if (cv?.ngay_tai_len) addInfo("Ngày tải lên", dinhDangNgay(cv.ngay_tai_len));
      renderAnalysisDisplay();
      editForm.hidden = true; analysisContent.hidden = false; editButton.textContent = "Sửa"; hienThongBaoCVDot("Đã lưu toàn bộ nội dung đánh giá ứng viên.", true);
    } catch (error) { alert(error.message || "Không lưu được đánh giá."); }
    finally { saveEdit.disabled = false; saveEdit.textContent = "Lưu toàn bộ nội dung"; }
  });
  cvContent.replaceChildren();
  const cvId = cv?.id || candidate.cv_id;
  if (cvId) {
    try {
      const response = await fetch(`${API}/ung-vien/${candidate.id}/cv/${cvId}`, { headers: layToken() ? { Authorization: `Bearer ${layToken()}` } : {} });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || `Không tải được CV (${response.status})`); }
      let blob = await response.blob(); const disposition = response.headers.get("content-disposition") || "";
      const fileName = cv?.ten_file || candidate.ten_file || "";
      const isPdf = blob.type === "application/pdf" || /\.pdf(?:[";]|$)/i.test(disposition) || /\.pdf$/i.test(fileName);
      const imageExt = (fileName.match(/\.(jpe?g|png|webp|gif)$/i) || [])[1]?.toLowerCase();
      const isImage = /^image\/(jpeg|png|webp|gif)$/i.test(blob.type) || Boolean(imageExt);
      if (isPdf && blob.type !== "application/pdf") blob = new Blob([blob], { type: "application/pdf" });
      if (isImage && !/^image\//i.test(blob.type)) {
        const imageMime = imageExt === "jpg" || imageExt === "jpeg" ? "image/jpeg" : `image/${imageExt || "png"}`;
        blob = new Blob([blob], { type: imageMime });
      }
      const objectUrl = URL.createObjectURL(blob);
      if (isPdf) {
        const frame = document.createElement("div"); frame.className = "cv-dot-inline-frame cv-pdf-canvas-pages"; frame.setAttribute("aria-label", `CV PDF của ${profile.ho_ten || "ứng viên"}`);
        cvContent.appendChild(frame);
        await dungPDFBangCanvas(frame, blob);
        taoCongCuPhongToCV(cvContent, frame, "pdf");
      } else if (isImage) {
        const image = document.createElement("img"); image.className = "cv-dot-inline-image"; image.alt = `CV của ${profile.ho_ten || "ứng viên"}`; image.src = objectUrl;
        taoCongCuPhongToCV(cvContent, image, "image");
      }
      const revoke = () => URL.revokeObjectURL(objectUrl);
      const download = document.createElement("a"); download.href = objectUrl; download.download = fileName || "CV"; download.textContent = "Tải CV về máy"; download.className = "cv-dot-download-link"; cvContent.appendChild(download);
      const observer = new MutationObserver(() => { if (!cvContent.isConnected) { revoke(); observer.disconnect(); } }); observer.observe(container, { childList: true, subtree: true });
    } catch (error) { cvContent.textContent = error.message || "Không thể hiển thị tệp CV."; }
  } else cvContent.textContent = "Ứng viên chưa có tệp CV đính kèm.";
}

function hienThongBaoCVDot(message, success = false) {
  // Thông báo kết quả (xóa, hủy lịch, gửi email...) hiện thành popup giống "Xóa đợt tuyển dụng".
  if (window.hopThoai) { hopThoai.thongBao(message, { loai: success ? "thanh-cong" : "canh-bao" }); return; }
  const box = $("thongBao");
  if (!box) { alert(message); return; }
  box.className = success ? "thong-bao hien thanh-cong" : "thong-bao hien";
  box.textContent = message;
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function taoModalCV(title, contentClass = "") {
  const old = document.querySelector(".cv-dot-modal-overlay");
  if (old) old.remove();
  const overlay = document.createElement("div");
  overlay.className = "cv-dot-modal-overlay";
  const modal = document.createElement("section");
  modal.className = `cv-dot-modal ${contentClass}`.trim();
  const header = document.createElement("div");
  header.className = "cv-dot-modal-header";
  const heading = document.createElement("strong"); heading.textContent = title; if (!title) heading.hidden = true;
  const close = document.createElement("button"); close.type = "button"; close.className = "cv-dot-modal-close"; close.textContent = "×"; close.setAttribute("aria-label", "Đóng");
  const dong = () => { overlay.remove(); document.removeEventListener("keydown", esc); };
  const esc = (event) => { if (event.key === "Escape") dong(); };
  close.addEventListener("click", dong);
  overlay.addEventListener("click", (event) => { if (event.target === overlay) dong(); });
  header.append(heading, close); modal.appendChild(header); overlay.appendChild(modal); document.body.appendChild(overlay);
  document.addEventListener("keydown", esc);
  return { overlay, modal, dong };
}

let thuVienPDFJS = null;
async function layThuVienPDFJS() {
  if (!thuVienPDFJS) {
    thuVienPDFJS = import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs").then(pdfjs => {
      pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
      return pdfjs;
    });
  }
  return thuVienPDFJS;
}
async function dungPDFBangCanvas(container, blob) {
  const pdfjs = await layThuVienPDFJS();
  const bytes = await blob.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: bytes }).promise;
  container.classList.add("cv-pdf-canvas-pages");
  container._pdfDocument = pdf;
  let renderVersion = 0;
  container._renderPdfAtZoom = async (zoom) => {
    const thisRender = ++renderVersion;
    const fragment = document.createDocumentFragment();
    const width = container._pdfBaseWidth || (container._pdfBaseWidth = Math.max(320, container.parentElement?.clientWidth || 700) - 24);
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
    for (let i = 1; i <= pdf.numPages; i++) {
      if (thisRender !== renderVersion) return;
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = (width / base.width) * zoom;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.className = "cv-pdf-rendered-page";
      canvas.dataset.renderZoom = String(zoom);
      canvas.width = Math.ceil(viewport.width * dpr);
      canvas.height = Math.ceil(viewport.height * dpr);
      canvas.style.width = `${Math.ceil(viewport.width)}px`;
      canvas.style.height = `${Math.ceil(viewport.height)}px`;
      fragment.appendChild(canvas);
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
    }
    if (thisRender === renderVersion) {
      container.replaceChildren(fragment);
      container._renderedZoom = zoom;
    }
  };
  await container._renderPdfAtZoom(1);
}

function taoCongCuPhongToCV(parent, target, kind) {
  const toolbar = document.createElement("div");
  toolbar.className = "cv-zoom-toolbar";
  const minus = document.createElement("button"); minus.type = "button"; minus.textContent = "−"; minus.title = "Thu nhỏ"; minus.setAttribute("aria-label", "Thu nhỏ CV");
  const percent = document.createElement("span"); percent.className = "cv-zoom-percent"; percent.textContent = "100%";
  const plus = document.createElement("button"); plus.type = "button"; plus.textContent = "+"; plus.title = "Phóng to"; plus.setAttribute("aria-label", "Phóng to CV");
  const reset = document.createElement("button"); reset.type = "button"; reset.className = "cv-zoom-reset"; reset.textContent = "↶"; reset.title = "Trở về 100%"; reset.setAttribute("aria-label", "Trở về kích thước 100%");
  toolbar.append(minus, percent, plus, reset);
  const viewport = document.createElement("div"); viewport.className = "cv-zoom-viewport";
  const stage = document.createElement("div"); stage.className = "cv-zoom-stage";
  const originalParent = target.parentNode;
  if (originalParent) originalParent.removeChild(target);
  stage.appendChild(target); viewport.appendChild(stage); parent.append(toolbar, viewport);
  target.classList.add("cv-zoom-target");
  if (kind === "pdf") target.style.pointerEvents = "none";
  let zoom = 1, baseWidth = 0, baseHeight = 0;
  const measure = () => {
    baseWidth = Math.max(320, viewport.clientWidth - 2);
    if (kind === "image") {
      const ratio = target.naturalWidth && target.naturalHeight ? target.naturalHeight / target.naturalWidth : 1.414;
      baseHeight = Math.max(200, baseWidth * ratio);
    } else {
      baseHeight = Math.max(450, Math.min(window.innerHeight * 0.68, 760));
    }
    if (kind !== "pdf") { target.style.width = `${baseWidth}px`; target.style.height = `${baseHeight}px`; }
    render();
  };
  let pdfZoomTimer = null;
  const render = () => {
    stage.style.width = `${baseWidth * zoom}px`; stage.style.height = `${baseHeight * zoom}px`;
    if (kind === "pdf" && typeof target._renderPdfAtZoom === "function") {
      const renderedZoom = Number(target._renderedZoom || 1);
      target.style.transformOrigin = "top left";
      target.style.transform = `scale(${zoom / renderedZoom})`;
      clearTimeout(pdfZoomTimer);
      pdfZoomTimer = setTimeout(() => {
        target._renderPdfAtZoom(zoom).then(() => {
          if (Math.abs(zoom - Number(target._renderedZoom || 1)) < 0.001) {
            target.style.transform = "none";
            stage.style.height = `${Math.max(baseHeight * zoom, target.scrollHeight)}px`;
            stage.style.width = `${Math.max(baseWidth * zoom, target.scrollWidth)}px`;
          }
        }).catch(error => console.error("Không thể dựng PDF:", error));
      }, 110);
    } else { target.style.transform = `scale(${zoom})`; }
    percent.textContent = `${Math.round(zoom * 100)}%`;
    minus.disabled = zoom <= 0.5; plus.disabled = zoom >= 3;
  };
  const setZoom = (next, resetPosition = false) => {
    zoom = Math.max(0.5, Math.min(3, Math.round(next * 10) / 10)); render();
    if (resetPosition) { viewport.scrollLeft = 0; viewport.scrollTop = 0; }
  };
  minus.addEventListener("click", () => setZoom(zoom - 0.1));
  plus.addEventListener("click", () => setZoom(zoom + 0.1));
  reset.addEventListener("click", () => setZoom(1, true));
  let dragging = false, startX = 0, startY = 0, scrollX = 0, scrollY = 0;
  viewport.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    dragging = true; startX = event.clientX; startY = event.clientY; scrollX = viewport.scrollLeft; scrollY = viewport.scrollTop;
    viewport.classList.add("is-dragging"); viewport.setPointerCapture?.(event.pointerId); event.preventDefault();
  });
  viewport.addEventListener("pointermove", event => {
    if (!dragging) return;
    viewport.scrollLeft = scrollX - (event.clientX - startX); viewport.scrollTop = scrollY - (event.clientY - startY);
  });
  const stopDrag = () => { dragging = false; viewport.classList.remove("is-dragging"); };
  viewport.addEventListener("pointerup", stopDrag); viewport.addEventListener("pointercancel", stopDrag); viewport.addEventListener("lostpointercapture", stopDrag);
  requestAnimationFrame(measure);
  if (kind === "image") target.addEventListener("load", measure, { once: true });
  if (typeof ResizeObserver !== "undefined") { const observer = new ResizeObserver(measure); observer.observe(viewport); }
  return { viewport, setZoom };
}

// Menu chuot phai tren tung dong CV: dung lai dung cac thao tac cua nut ba cham.
let menuChuotPhaiCV = null;
function dongMenuChuotPhaiCV() {
  menuChuotPhaiCV?.remove();
  menuChuotPhaiCV = null;
}
document.addEventListener("contextmenu", (event) => {
  const row = event.target.closest(".cv-dot-table tbody tr");
  const sourceMenu = row?.querySelector(".cv-more-menu");
  if (!row || !sourceMenu) return;
  event.preventDefault();
  dongMenuChuotPhaiCV();
  const sourceButtons = [...sourceMenu.querySelectorAll("button")];
  if (!sourceButtons.length) return;
  const portal = sourceMenu.cloneNode(false);
  portal.classList.add("cv-context-menu-portal");
  portal.style.cssText = "display:block!important;visibility:visible!important;opacity:1!important;position:fixed!important;left:8px;top:8px;right:auto;bottom:auto;z-index:30000;min-width:180px;max-width:min(260px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;pointer-events:auto;";
  sourceButtons.forEach((sourceButton) => {
    const button = sourceButton.cloneNode(true);
    button.style.display = "block";
    button.style.width = "100%";
    button.addEventListener("click", (clickEvent) => {
      clickEvent.preventDefault();
      clickEvent.stopPropagation();
      dongMenuChuotPhaiCV();
      sourceButton.click();
    });
    portal.appendChild(button);
  });
  document.body.appendChild(portal);
  menuChuotPhaiCV = portal;
  const rect = portal.getBoundingClientRect();
  portal.style.left = `${Math.max(8, Math.min(event.clientX, window.innerWidth - rect.width - 8))}px`;
  portal.style.top = `${Math.max(8, Math.min(event.clientY, window.innerHeight - rect.height - 8))}px`;
});
document.addEventListener("click", (event) => {
  if (menuChuotPhaiCV && !event.target.closest(".cv-context-menu-portal")) dongMenuChuotPhaiCV();
});
window.addEventListener("scroll", dongMenuChuotPhaiCV, true);
window.addEventListener("resize", dongMenuChuotPhaiCV);

// Hiển thị danh sách người phỏng vấn dạng thẻ bấm chọn (thay cho ô chọn nhiều phải giữ Ctrl).
// Ô <select> gốc vẫn giữ nguyên (ẩn khỏi mắt) để phần lưu lịch đọc giá trị như cũ.
function taoThePhongVanVien(select) {
  if (!select) return;
  const options = [...select.options].filter(option => option.value && !option.disabled);
  if (!options.length) return;
  select.closest("label")?.querySelector("small")?.remove();
  select.classList.add("cv-select-an");
  const list = document.createElement("div"); list.className = "cv-nguoi-pv-list"; list.setAttribute("role", "group"); list.setAttribute("aria-label", "Chọn người phỏng vấn");
  options.forEach(option => {
    const [ten, vaiTroGoc] = option.textContent.split(" — ");
    const vaiTro = { admin: "Quản trị viên", manager: "Quản lý", hr: "Nhân sự (HR)", interviewer: "Người phỏng vấn" }[String(vaiTroGoc || "").trim().toLowerCase()] || vaiTroGoc;
    const chip = document.createElement("label"); chip.className = "cv-nguoi-pv-chip";
    const box = document.createElement("input"); box.type = "checkbox"; box.checked = option.selected;
    const words = String(ten || "?").trim().split(/\s+/).filter(Boolean);
    const avatar = document.createElement("span"); avatar.className = `cv-avatar cv-avatar-${Number(option.value) % 5}`; avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = (words.length > 1 ? words[words.length - 2][0] + words[words.length - 1][0] : (words[0] || "?").slice(0, 2)).toLocaleUpperCase("vi");
    const text = document.createElement("span"); text.className = "cv-nguoi-pv-chu";
    const name = document.createElement("strong"); name.textContent = ten || "";
    const role = document.createElement("small"); role.textContent = vaiTro || "";
    text.append(name, role);
    const tick = document.createElement("span"); tick.className = "cv-nguoi-pv-tick"; tick.setAttribute("aria-hidden", "true");
    chip.append(box, avatar, text, tick);
    chip.classList.toggle("is-checked", box.checked);
    box.addEventListener("change", () => {
      option.selected = box.checked;
      chip.classList.toggle("is-checked", box.checked);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    list.appendChild(chip);
  });
  select.insertAdjacentElement("afterend", list);
}

async function moFormHenPhongVan(candidate, dot, interviewId = null) {
  const dangSuaLich = Boolean(interviewId);
  const { modal, dong } = taoModalCV(dangSuaLich ? "Đổi lịch hẹn phỏng vấn" : "Hẹn phỏng vấn", "cv-dot-modal-interview");
  const form = document.createElement("form"); form.className = "cv-dot-interview-form";
  form.innerHTML = `
    <p class="cv-dot-modal-subtitle"></p>
    <label><span class="cv-dot-label-title">Thời gian phỏng vấn <b>*</b></span><div class="cv-dot-datetime-fields"><div class="date-control"><input name="ngay_phong_van" type="text" inputmode="numeric" pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}" placeholder="dd/mm/yyyy" title="Nhập ngày theo dạng dd/mm/yyyy" autocomplete="off" aria-label="Ngày phỏng vấn" required><button type="button" class="date-picker-button" data-chon-ngay-pv aria-label="Chọn ngày phỏng vấn"><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></button><input type="date" class="date-native-picker" data-lich-ngay-pv tabindex="-1" aria-hidden="true"></div><div class="time-control"><input name="gio_phong_van" type="text" inputmode="numeric" maxlength="5" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" placeholder="HH:mm" title="Nhập giờ dạng 24h, ví dụ 14:30" autocomplete="off" aria-label="Giờ phỏng vấn" required><button type="button" class="date-picker-button" data-chon-gio-pv aria-label="Chọn giờ phỏng vấn"><svg class="gd-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button><div class="time-picker-popup" data-bang-gio-pv hidden></div></div></div></label>
    <label><span class="cv-dot-label-title">Người phỏng vấn <b>*</b></span><select name="nguoi_phong_van_ids" multiple size="4" required><option value="">Đang tải danh sách...</option></select><small>Giữ Ctrl (Windows) hoặc Command (Mac) để chọn nhiều người.</small></label>
    <label><span class="cv-dot-label-title">Hình thức <b>*</b></span><select name="hinh_thuc" required><option value="online">Trực tuyến (Online)</option><option value="offline">Trực tiếp (Offline)</option></select></label>
    <label>Địa điểm / Link phỏng vấn<input name="dia_diem" maxlength="500" placeholder="Ví dụ: Google Meet hoặc Phòng phỏng vấn 02"></label>
    <label>Ghi chú<textarea name="ghi_chu" rows="3" maxlength="5000" placeholder="Nội dung cần chuẩn bị..."></textarea></label>
    <label class="cv-gui-email-moi"><input type="checkbox" name="gui_email" checked><span><strong>${dangSuaLich ? "Gửi email báo lịch mới" : "Gửi email mời phỏng vấn"}</strong><small>Gửi thư cho ứng viên và người phỏng vấn ngay sau khi lưu lịch.</small></span></label>
    <p class="cv-dot-interview-error" role="alert"></p>
    <div class="cv-dot-modal-actions"><button type="button" class="cv-dot-cancel">Đóng</button><button type="submit" class="cv-dot-save">${dangSuaLich ? "Lưu thay đổi lịch" : "Lưu lịch phỏng vấn"}</button></div>`;
  form.querySelector(".cv-dot-modal-subtitle").textContent = `${candidate.ho_ten || "Ứng viên"} · ${dot.ten_dot || dot.ten || dot.ten_dot_tuyen || "Đợt tuyển dụng"}`;
  modal.appendChild(form);
  form.querySelector(".cv-dot-cancel").addEventListener("click", dong);
  const dateInput = form.elements.ngay_phong_van;
  const timeInput = form.elements.gio_phong_van;
  ganOChonNgay(dateInput, form.querySelector("[data-lich-ngay-pv]"), form.querySelector("[data-chon-ngay-pv]"));
  ganOChonGio(timeInput, form.querySelector("[data-bang-gio-pv]"), form.querySelector("[data-chon-gio-pv]"));
  const now = new Date(Date.now() + 60 * 60 * 1000); now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
  if (dangSuaLich) {
    // Khi đổi lịch, chờ tải lịch hiện tại để không hiện nhầm ngày giờ mặc định.
    dateInput.value = "";
    timeInput.value = "";
    dateInput.disabled = true;
    timeInput.disabled = true;
  } else {
    dateInput.value = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
    timeInput.value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }
  const interviewerSelect = form.elements.nguoi_phong_van_ids;
  try {
    const result = await api(`${API}/phong-van/nguoi-phong-van`);
    const people = (Array.isArray(result) ? result : (result.data || result.danhSach || [])).slice().sort((a, b) =>
      String(a.ho_ten || a.ten || a.email || "").localeCompare(String(b.ho_ten || b.ten || b.email || ""), "vi", { sensitivity: "base" })
    );
    interviewerSelect.replaceChildren();
    people.forEach(person => {
      const option = document.createElement("option"); option.value = String(person.id);
      option.textContent = `${person.ho_ten || person.ten || person.email || `Tài khoản #${person.id}`} — ${person.vai_tro || person.role || "Người phỏng vấn"}`;
      interviewerSelect.appendChild(option);
    });
    if (!people.length) interviewerSelect.insertAdjacentHTML("beforeend", '<option value="" disabled>Chưa có người phỏng vấn khả dụng</option>');
  } catch (error) {
    interviewerSelect.innerHTML = '<option value="">Không tải được danh sách</option>';
    form.querySelector(".cv-dot-interview-error").textContent = error.message || "Không tải được người phỏng vấn.";
  }
  if (dangSuaLich) {
    try {
      const response = await api(`${API}/phong-van/${interviewId}`);
      const lich = response?.data || response?.lich || response;
      const rawDate = String(lich.thoi_gian || lich.thoi_gian_phong_van || lich.bat_dau || lich.ngay_phong_van || "").trim();
      let dateMatch = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
      // Dữ liệu có múi giờ phải hiển thị cùng múi giờ Việt Nam như cột Ngày hẹn PV.
      if (dateMatch && /(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawDate)) {
        const dateObj = new Date(rawDate);
        if (!Number.isNaN(dateObj.getTime())) {
          const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(dateObj).reduce((out, part) => (out[part.type] = part.value, out), {});
          dateMatch = [rawDate, parts.year, parts.month, parts.day, parts.hour, parts.minute];
        }
      }
      if (dateMatch) {
        dateInput.value = `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}`;
        timeInput.value = `${dateMatch[4]}:${dateMatch[5]}`;
        dateInput.disabled = false;
        timeInput.disabled = false;
      } else {
        throw new Error("Không đọc được ngày giờ của lịch hiện tại. Hãy tải lại lịch trước khi đổi hẹn.");
      }
      form.elements.hinh_thuc.value = lich.hinh_thuc || "online";
      form.elements.dia_diem.value = lich.dia_diem || "";
      form.elements.ghi_chu.value = lich.ghi_chu || "";
      const selectedIds = String(lich.nguoi_phong_van_ids || lich.nguoi_phong_van_id || "").split(",").map(value => value.trim());
      [...interviewerSelect.options].forEach(option => { option.selected = selectedIds.includes(option.value); });
    } catch (error) {
      form.querySelector(".cv-dot-interview-error").textContent = error.message || "Không tải được lịch hiện tại.";
    }
  }
  taoThePhongVanVien(interviewerSelect);
  // Tự kiểm tra và báo lỗi ngay dưới ô bị sai, thay cho bong bóng "Please select an item" của trình duyệt.
  form.noValidate = true;
  const oThoiGian = form.querySelector(".cv-dot-datetime-fields");
  const oNguoiPV = () => form.querySelector(".cv-nguoi-pv-list") || interviewerSelect;
  const baoLoiTruong = (o, noiDung) => {
    if (!o) return;
    o.classList.add("co-loi-truong");
    let loi = o.nextElementSibling;
    if (!loi || !loi.classList.contains("cv-loi-truong")) {
      loi = document.createElement("p"); loi.className = "cv-loi-truong"; loi.setAttribute("role", "alert");
      o.insertAdjacentElement("afterend", loi);
    }
    loi.textContent = noiDung;
    o.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const xoaLoiTruong = o => {
    if (!o) return;
    o.classList.remove("co-loi-truong");
    if (o.nextElementSibling?.classList.contains("cv-loi-truong")) o.nextElementSibling.remove();
  };
  interviewerSelect.addEventListener("change", () => { if (interviewerSelect.selectedOptions.length) xoaLoiTruong(oNguoiPV()); });
  [dateInput, timeInput].forEach(o => o.addEventListener("input", () => xoaLoiTruong(oThoiGian)));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const errorBox = form.querySelector(".cv-dot-interview-error");
    const save = form.querySelector(".cv-dot-save");
    errorBox.textContent = "";
    xoaLoiTruong(oThoiGian); xoaLoiTruong(oNguoiPV());
    const interviewerIds = [...interviewerSelect.selectedOptions].map(option => Number(option.value)).filter(Boolean);
    const matchDate = dateInput.value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    let loiThoiGian = "";
    if (!matchDate || !timeInput.value) loiThoiGian = "Vui lòng nhập đúng ngày giờ phỏng vấn.";
    else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeInput.value.trim())) loiThoiGian = "Vui lòng nhập đúng ngày giờ phỏng vấn.";
    let startTime = "";
    if (!loiThoiGian) {
      timeInput.value = timeInput.value.trim();
      const [, dd, mm, yyyy] = matchDate;
      const day = Number(dd), month = Number(mm), year = Number(yyyy);
      const parsedDate = new Date(year, month - 1, day);
      // Giờ Việt Nam (+07:00) để máy chủ ở múi giờ nào cũng hiểu đúng.
      startTime = `${yyyy}-${mm}-${dd}T${timeInput.value}:00+07:00`;
      if (parsedDate.getFullYear() !== year || parsedDate.getMonth() !== month - 1 || parsedDate.getDate() !== day) loiThoiGian = "Vui lòng nhập đúng ngày giờ phỏng vấn.";
      else if (new Date(startTime).getTime() < Date.now() - 60000) loiThoiGian = "Thời gian phỏng vấn đã qua, vui lòng chọn lại.";
    }
    const loiNguoiPV = interviewerIds.length ? "" : "Vui lòng chọn ít nhất một người phỏng vấn.";
    if (loiNguoiPV) baoLoiTruong(oNguoiPV(), loiNguoiPV);
    if (loiThoiGian) baoLoiTruong(oThoiGian, loiThoiGian);
    if (loiThoiGian || loiNguoiPV) return;
    save.disabled = true; save.textContent = "Đang lưu...";
    try {
      const payload = { gui_email: Boolean(form.elements.gui_email?.checked), ung_vien_id: Number(candidate.id), dot_tuyen_id: Number(dot.id), nguoi_phong_van_ids: interviewerIds, thoi_gian: startTime, hinh_thuc: form.elements.hinh_thuc.value, dia_diem: form.elements.dia_diem.value.trim() || null, ghi_chu: form.elements.ghi_chu.value.trim() || null };
      const result = dangSuaLich
        ? await api(`${API}/phong-van/${interviewId}`, { method: "PUT", body: JSON.stringify(payload) })
        : await api(`${API}/phong-van`, { method: "POST", body: JSON.stringify(payload) });
      dong();
      if (result.email_trang_thai === "that_bai") {
        hienThongBaoCVDot(`Đã lưu lịch phỏng vấn nhưng chưa gửi được email: ${result.email_loi || "lỗi không xác định"}.`, false);
      } else {
        hienThongBaoCVDot(result.message || (dangSuaLich ? "Đã đổi lịch phỏng vấn." : "Đã lưu lịch phỏng vấn."), true);
      }
      await taiCVTheoDot(dot);
    } catch (error) { errorBox.textContent = error.message || "Không thể lưu lịch phỏng vấn."; save.disabled = false; save.textContent = dangSuaLich ? "Lưu thay đổi lịch" : "Lưu lịch phỏng vấn"; }
  });
}

// Ô ngày dạng dd/mm/yyyy (không phụ thuộc ngôn ngữ trình duyệt): ô chữ + nút mở lịch của trình duyệt.
// Ô giờ 24h: nhập tay HH:mm hoặc bấm nút để chọn giờ/phút trong 2 cột cuộn.
function ganOChonGio(input, bang, nut) {
  if (!input || !bang || !nut) return;
  const hai = n => String(n).padStart(2, "0");
  bang.innerHTML = `<div class="time-picker-cols"><div class="time-picker-head">Giờ</div><div class="time-picker-head">Phút</div><div class="time-picker-col" data-cot="gio">${Array.from({ length: 24 }, (_, i) => `<button type="button" data-gia-tri="${hai(i)}">${hai(i)}</button>`).join("")}</div><div class="time-picker-col" data-cot="phut">${Array.from({ length: 60 }, (_, i) => `<button type="button" data-gia-tri="${hai(i)}">${hai(i)}</button>`).join("")}</div></div><div class="time-picker-actions"><button type="button" data-xong-gio>Xong</button></div>`;
  const cot = ten => bang.querySelector(`[data-cot="${ten}"]`);
  const tachGio = () => {
    const m = input.value.trim().match(/^(\d{1,2}):?(\d{0,2})$/);
    const gio = m && Number(m[1]) <= 23 ? hai(m[1]) : null;
    const phut = m && m[2] !== "" && Number(m[2]) <= 59 ? hai(m[2]) : null;
    return { gio, phut };
  };
  const danhDau = (cuon) => {
    const { gio, phut } = tachGio();
    [["gio", gio], ["phut", phut]].forEach(([ten, gt]) => {
      const c = cot(ten);
      c.querySelectorAll("button").forEach(b => b.classList.toggle("dang-chon", b.dataset.giaTri === gt));
      const chon = c.querySelector(".dang-chon");
      if (cuon && chon) c.scrollTop = chon.offsetTop - c.clientHeight / 2 + chon.offsetHeight / 2;
    });
  };
  const mo = () => { if (input.disabled) return; bang.hidden = false; danhDau(true); };
  const dong = () => { bang.hidden = true; };
  nut.addEventListener("click", event => { event.preventDefault(); bang.hidden ? mo() : dong(); });
  // Bảng nằm trong <label>: chặn hành vi mặc định để click không nhảy focus sang ô ngày.
  bang.addEventListener("click", event => {
    event.preventDefault();
    const nutChon = event.target.closest("button");
    if (!nutChon) return;
    if (nutChon.hasAttribute("data-xong-gio")) { dong(); return; }
    const { gio, phut } = tachGio();
    const laGio = nutChon.closest("[data-cot]").dataset.cot === "gio";
    input.value = laGio ? `${nutChon.dataset.giaTri}:${phut || "00"}` : `${gio || "08"}:${nutChon.dataset.giaTri}`;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    danhDau(false);
  });
  const dongKhiBamNgoai = event => {
    // Form đã đóng (bảng giờ bị gỡ khỏi trang) thì tự bỏ trình nghe để không tích tụ.
    if (!bang.isConnected) { document.removeEventListener("mousedown", dongKhiBamNgoai); return; }
    if (!bang.hidden && !bang.contains(event.target) && event.target !== nut && event.target !== input) dong();
  };
  document.addEventListener("mousedown", dongKhiBamNgoai);
  input.addEventListener("keydown", event => { if (event.key === "Escape" && !bang.hidden) { event.stopPropagation(); dong(); } });
  input.addEventListener("input", () => {
    const so = input.value.replace(/\D/g, "").slice(0, 4);
    input.value = so.length > 2 ? `${so.slice(0, 2)}:${so.slice(2)}` : so;
    if (!bang.hidden) danhDau(true);
  });
}

let scorecardCssPromise = null;
// Mở đợt tuyển và ứng viên theo liên kết /dot-tuyen/?dot=<id>&ung_vien=<id>&xem=cv|lich.
async function moTheoLienKet() {
  const params = new URLSearchParams(window.location.search);
  const dotId = Number(params.get("dot")), ungVienId = Number(params.get("ung_vien")), xem = params.get("xem");
  if (!dotId) return;
  window.history.replaceState(null, "", window.location.pathname);
  await moUngVienTrongDot(dotId, ungVienId, xem);
}

// Mở đợt tuyển dụng, tìm dòng của ứng viên rồi mở CV (xem = "cv") hoặc lịch phỏng vấn (xem = "lich").
// Trả về true nếu đã mở được popup của ứng viên.
async function moUngVienTrongDot(dotId, ungVienId, xem) {
  const item = danhSachGop.find(muc => Number(muc.dot?.id) === Number(dotId));
  if (!item) { alert("Không tìm thấy đợt tuyển dụng tương ứng hoặc bạn không có quyền xem."); return false; }
  moFormXem(item);
  if (!ungVienId) return false;

  // Danh sách CV của đợt tải bất đồng bộ nên chờ tới khi dòng của ứng viên xuất hiện.
  let dong = null;
  for (let lan = 0; lan < 60 && !dong; lan += 1) {
    dong = document.querySelector(`.danh-sach-cv-dot tr[data-ung-vien-id="${ungVienId}"]`);
    if (!dong) await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!dong) { alert("Không tìm thấy hồ sơ của ứng viên này trong đợt tuyển dụng."); return false; }
  dong.scrollIntoView({ block: "center" });
  dong.classList.add("cv-dot-dong-noi-bat");
  setTimeout(() => dong.classList.remove("cv-dot-dong-noi-bat"), 4000);
  if (xem === "cv") dong.__moCV?.();
  else if (xem === "lich") dong.__moLich?.();
  return true;
}

// ----- Chế độ popup cho trang Tổng quan -----
function coPopupUngVienDangMo() {
  return Boolean(document.querySelector(".cv-dot-modal-overlay")) || $("modalDanhGiaNhanh")?.classList.contains("show");
}

function baoTongQuan(type, extra = {}) {
  if (window.parent !== window) window.parent.postMessage({ type, ...extra }, window.location.origin);
}

let dangMoPopupUngVien = false;
async function moPopupUngVienChoTongQuan({ dot, ung_vien: ungVienId, xem }) {
  if (dangMoPopupUngVien) return;
  dangMoPopupUngVien = true;
  const ketThuc = () => {
    dangMoPopupUngVien = false;
    if ($("modal").classList.contains("hien")) dongModal();
    baoTongQuan("tuyendung-ai-close-candidate-popup");
  };
  try {
    const daMo = await moUngVienTrongDot(dot, ungVienId, xem);
    // Chờ popup thật sự hiện (CV / lịch có thể cần tải dữ liệu trước).
    let lan = 0;
    while (daMo && !coPopupUngVienDangMo() && lan < 40) { await new Promise(r => setTimeout(r, 150)); lan += 1; }
    if (!daMo || !coPopupUngVienDangMo()) { ketThuc(); return; }
    baoTongQuan("tuyendung-ai-candidate-popup-opened");
    // Khi người dùng đóng hết popup thì báo trang Tổng quan đóng khung nhúng.
    let hen = null;
    const theoDoi = new MutationObserver(() => {
      clearTimeout(hen);
      hen = setTimeout(() => {
        if (coPopupUngVienDangMo()) return;
        theoDoi.disconnect();
        ketThuc();
      }, 250);
    });
    theoDoi.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  } catch (error) {
    console.error("Không mở được hồ sơ ứng viên:", error);
    ketThuc();
  }
}

async function layCSSScorecard() {
  if (!scorecardCssPromise) {
    scorecardCssPromise = fetch('/dot-tuyen/dot-tuyen.css?v=20261223s-scorecard')
      .then(response => {
        if (!response.ok) throw new Error('Không tải được kiểu dáng biểu mẫu đánh giá.');
        return response.text();
      })
      .then(source => {
        const startMarker = '/* SCORECARD_EMBED_STYLES_BEGIN */';
        const endMarker = '/* SCORECARD_EMBED_STYLES_END */';
        const start = source.indexOf(startMarker);
        const end = source.indexOf(endMarker, start + startMarker.length);
        if (start < 0 || end < 0) throw new Error('Không tìm thấy kiểu dáng scorecard trong dot-tuyen.css.');
        return source.slice(start + startMarker.length, end).trim();
      })
      .catch(error => { scorecardCssPromise = null; throw error; });
  }
  return scorecardCssPromise;
}
