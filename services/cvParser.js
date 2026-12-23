const fs = require("fs");
const os = require("os");
const path = require("path");
const pdfParse = require("pdf-parse");
const WordExtractor = require("word-extractor");
const { createWorker } = require("tesseract.js");
const yauzl = require("yauzl");

let ocrWorkerPromise;

async function layOcrWorker() {
  if (!ocrWorkerPromise) {
    const cacheRoot = process.env.VERCEL === "1"
      ? "/tmp"
      : path.join(os.homedir(), ".cache");
    const cachePath = path.join(cacheRoot, "tuyendung-ai", "tesseract");
    fs.mkdirSync(cachePath, { recursive: true });
    ocrWorkerPromise = createWorker("vie+eng", undefined, { cachePath }).then(async (worker) => {
      // Chế độ đọc chữ rời rạc (PSM 11): CV thường chia nhiều cột, có nền màu và chữ to ở tiêu đề;
      // chế độ tự chia trang mặc định hay bỏ sót cả dòng (ví dụ phần tên bị ngắt xuống dòng, số điện thoại).
      await worker.setParameters({ tessedit_pageseg_mode: "11" });
      return worker;
    }).catch((error) => {
      // Khởi tạo OCR lỗi (mạng, dữ liệu ngôn ngữ...) thì lần sau thử lại, không giữ lỗi đến khi khởi động lại.
      ocrWorkerPromise = null;
      throw error;
    });
  }

  return ocrWorkerPromise;
}

function layNoiDungDocx(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      { lazyEntries: true, validateEntrySizes: true },
      (error, zip) => {
        if (error) return reject(new Error("File DOCX không hợp lệ hoặc bị hỏng."));
        let settled = false;
        function fail(message) {
          if (settled) return;
          settled = true;
          zip.close();
          reject(new Error(message));
        }

        zip.on("error", () => fail("Không thể đọc nội dung file DOCX."));
        zip.on("end", () => {
          if (!settled) fail("DOCX không có nội dung văn bản chính.");
        });
        zip.on("entry", (entry) => {
          if (entry.fileName !== "word/document.xml") {
            zip.readEntry();
            return;
          }
          if (entry.uncompressedSize > 15 * 1024 * 1024) {
            fail("Nội dung DOCX vượt quá giới hạn xử lý.");
            return;
          }
          zip.openReadStream(entry, (streamError, stream) => {
            if (streamError) {
              fail("Không thể trích xuất văn bản từ DOCX.");
              return;
            }
            const chunks = [];
            let size = 0;
            stream.on("data", (chunk) => {
              size += chunk.length;
              if (size > 15 * 1024 * 1024) {
                stream.destroy(new Error("DOCX vượt quá giới hạn xử lý."));
                return;
              }
              chunks.push(chunk);
            });
            stream.on("error", () => fail("Không thể trích xuất văn bản từ DOCX."));
            stream.on("end", () => {
              if (settled) return;
              settled = true;
              zip.close();
              resolve(Buffer.concat(chunks).toString("utf8"));
            });
          });
        });
        zip.readEntry();
      },
    );
  });
}

function giaiMaXML(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

async function trichXuatPdfScanBangOCR(buffer) {
  // PDF scan thường chỉ chứa ảnh, vì vậy cần render từng trang thành ảnh rồi OCR.
  // Giới hạn 5 trang đầu để tránh xử lý CV quá dài gây tốn tài nguyên.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = require("@napi-rs/canvas");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  });
  const pdf = await loadingTask.promise;
  const worker = await layOcrWorker();
  const pages = [];
  try {
    const soTrang = Math.min(Number(pdf.numPages) || 0, 5);
    for (let pageNumber = 1; pageNumber <= soTrang; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const context = canvas.getContext("2d");
      await page.render({ canvasContext: context, viewport }).promise;
      const result = await worker.recognize(canvas.toBuffer("image/png"));
      const text = String(result?.data?.text || "").replace(/\n\s*\n/g, "\n").trim();
      if (text) pages.push(text);
    }
  } finally {
    await pdf.destroy().catch(() => { });
  }
  return pages.join("\n\n");
}

// PNG có khối dữ liệu phụ lạ (ví dụ "caBX" – chứng nhận nội dung của ảnh tạo bằng AI) khiến thư viện vẽ
// không đọc được ảnh: chỉ giữ các khối cần để hiển thị.
function boKhoiPhuPNG(buffer) {
  const GIU = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS"]);
  const phan = [buffer.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buffer.length) {
    const ket = i + 12 + buffer.readUInt32BE(i);
    if (ket > buffer.length) break;
    if (GIU.has(buffer.toString("latin1", i + 4, i + 8))) phan.push(buffer.subarray(i, ket));
    i = ket;
  }
  return Buffer.concat(phan);
}

// Ảnh CV nhỏ (chữ bé) đọc kém: phóng to để bề ngang khoảng 2000px (tối đa gấp đôi) trước khi OCR.
// Không đọc được ảnh thì dùng nguyên ảnh gốc.
async function chuanBiAnhChoOCR(buffer) {
  try {
    const { createCanvas, loadImage } = require("@napi-rs/canvas");
    const img = await loadImage(loaiAnh(buffer) === "image/png" ? boKhoiPhuPNG(buffer) : buffer);
    const tiLe = Math.min(2, 2000 / img.width);
    if (!(tiLe > 1.05)) return buffer;
    const canvas = createCanvas(Math.round(img.width * tiLe), Math.round(img.height * tiLe));
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toBuffer("image/png");
  } catch (error) {
    return buffer;
  }
}

// Nhận dạng ảnh theo mấy byte đầu tệp (đuôi .jpg có thể là ảnh PNG và ngược lại).
function loaiAnh(buffer) {
  if (buffer?.[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "image/png";
  if (buffer?.[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  return null;
}

// Thử đọc chữ bằng AI (docBangAI); lỗi hoặc đọc được quá ít chữ thì trả "" để dùng OCR như cũ.
async function thuDocBangAI(docBangAI, buffer, mimeType) {
  if (typeof docBangAI !== "function" || !mimeType) return "";
  try {
    const text = String(await docBangAI(buffer, mimeType) || "").trim();
    return text.length >= 30 ? text : "";
  } catch (error) {
    console.error("AI chưa đọc được chữ trong CV, chuyển sang OCR:", error.message || error);
    return "";
  }
}

// docBangAI (tùy chọn): hàm (buffer, mimeType) → chữ, dùng cho CV dạng ảnh và PDF scan trước khi thử OCR.
async function trichXuatNoiDungCV(buffer, tenFile, mimeType, docBangAI) {
  let extension = path.extname(tenFile || "").toLowerCase();
  if (!extension) {
    const extensionByMime = {
      "application/pdf": ".pdf",
      "application/msword": ".doc",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
      "image/jpeg": ".jpg",
      "image/png": ".png",
    };
    extension = extensionByMime[String(mimeType || "").split(";")[0].trim().toLowerCase()] || "";
  }
  let text;

  if (extension === ".pdf") {
    try {
      const result = await pdfParse(buffer);
      text = result.text;
    } catch (error) {
      text = "";
    }
    if (String(text || "").trim().length < 30) {
      text = await thuDocBangAI(docBangAI, buffer, "application/pdf");
      if (!text) {
        try {
          text = await trichXuatPdfScanBangOCR(buffer);
        } catch (error) {
          console.error("Không thể OCR PDF scan:", error.message || error);
        }
      }
    }
  } else if (extension === ".docx") {
    const xml = await layNoiDungDocx(buffer);
    text = giaiMaXML(xml
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:br\b[^>]*\/>/g, "\n")
      .replace(/<[^>]*>/g, " "));
  } else if (extension === ".doc") {
    const extractor = new WordExtractor();
    const document = await extractor.extract(buffer);
    text = document.getBody();
  } else if ([".jpg", ".jpeg", ".png"].includes(extension)) {
    text = await thuDocBangAI(docBangAI, buffer, loaiAnh(buffer));
    if (!text) {
      const worker = await layOcrWorker();
      const result = await worker.recognize(await chuanBiAnhChoOCR(buffer));
      // Chế độ chữ rời rạc chèn dòng trống giữa mọi dòng: bỏ bớt cho gọn.
      text = String(result.data.text || "").replace(/\n\s*\n/g, "\n");
    }
  } else {
    throw new Error("Định dạng CV không được hỗ trợ để trích xuất nội dung.");
  }

  const cleanedText = String(text || "")
    .replace(/\u0000/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (cleanedText.length < 30) {
    if (extension === ".pdf") {
      throw new Error("PDF không có đủ văn bản để đọc. Hệ thống đã thử OCR cho PDF scan nhưng chưa trích xuất được. Hãy chạy npm install để cài thư viện OCR, bảo đảm kết nối Internet ở lần chạy OCR đầu tiên, hoặc tải CV dạng DOCX/PDF có thể bôi đen và sao chép chữ.");
    }
    if ([".doc", ".docx"].includes(extension)) {
      throw new Error("Không trích xuất được nội dung Word. Hãy mở file và lưu lại dưới dạng DOCX mới rồi tải lên.");
    }
    throw new Error("Không trích xuất được đủ nội dung từ CV. Hãy kiểm tra file hoặc bổ sung thông tin bằng tay.");
  }

  return cleanedText.slice(0, 30000);
}

// Họ tên lấy từ CV: gộp phần bị ngắt dòng thành một dòng; từ viết IN HOA hoặc viết thường toàn bộ thì viết hoa
// chữ cái đầu (NGUYỄN VĂN A → Nguyễn Văn A). Từ viết hoa xen kẽ (ví dụ McDonald) giữ nguyên.
function chuanHoaHoTen(value) {
  return String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim()
    .split(" ")
    .map((tu) => {
      const thuong = tu.toLocaleLowerCase("vi");
      if (tu !== thuong && tu !== tu.toLocaleUpperCase("vi")) return tu;
      return thuong.charAt(0).toLocaleUpperCase("vi") + thuong.slice(1);
    })
    .join(" ")
    .slice(0, 150);
}

// Số điện thoại Việt Nam: bỏ dấu cách / chấm / gạch / ngoặc; dạng +84, 84, (+84) 0… đổi về 10 chữ số bắt đầu bằng 0
// (đúng định dạng form sửa hồ sơ ứng viên yêu cầu).
// Số không nhận ra (nước ngoài, thiếu số) giữ nguyên để HR tự kiểm tra.
function chuanHoaSoDienThoai(value) {
  const raw = String(value ?? "").trim();
  const gon = raw.replace(/[\s.\-()]/g, "");
  const dauQuocTe = gon.match(/^\+?840?(\d{9})$/);
  if (dauQuocTe) return "0" + dauQuocTe[1];
  if (/^0\d{9}$/.test(gon)) return gon;
  return raw.slice(0, 30);
}

module.exports = { trichXuatNoiDungCV, chuanHoaHoTen, chuanHoaSoDienThoai };
