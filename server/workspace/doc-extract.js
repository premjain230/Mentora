/**
 * Learning Allied — Zero-Dependency Document Text Extractor (.docx & .pdf)
 *
 * Uses Node.js built-in zlib to extract readable text from standard DOCX
 * (ZIP + word/document.xml) and text-based PDFs (FlateDecode streams + Tj/TJ).
 * Scanned/image-only PDFs return a clear error without fabricating content.
 */

const zlib = require("zlib");

const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB base64-decoded ceiling
const MAX_EXTRACTED_CHARS = 36_000;

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Extracts text from a .docx Buffer by locating `word/document.xml` in the ZIP.
 */
function extractDocxText(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 30) {
    throw new Error("Invalid DOCX file.");
  }

  let offset = 0;
  while (offset + 30 <= buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break; // Local file header signature

    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);

    const nameStart = offset + 30;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > buffer.length) break;

    const fileName = buffer.slice(nameStart, nameEnd).toString("utf8");
    const dataStart = nameEnd + extraLen;

    // Handle data descriptor (size == 0 in header when bit 3 is set) by scanning for next PK header if needed
    let dataEnd = dataStart + compressedSize;
    if (compressedSize === 0 && (buffer.readUInt16LE(offset + 6) & 0x08) !== 0) {
      const nextPk = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
      const nextCd = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), dataStart);
      const candidate = [nextPk, nextCd].filter((i) => i > dataStart).sort((a, b) => a - b)[0];
      dataEnd = candidate ? candidate : buffer.length;
    }

    if (fileName === "word/document.xml") {
      const slice = buffer.slice(dataStart, Math.min(dataEnd, buffer.length));
      let xml = "";
      if (compression === 0) {
        xml = slice.toString("utf8");
      } else if (compression === 8) {
        xml = zlib.inflateRawSync(slice).toString("utf8");
      } else {
        throw new Error("Unsupported DOCX compression method.");
      }

      const withBreaks = xml
        .replace(/<\/w:p>/g, "\n")
        .replace(/<w:tab\/>/g, " ")
        .replace(/<w:br[^>]*\/>/g, "\n");
      const plain = decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, ""))
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      return plain.slice(0, MAX_EXTRACTED_CHARS);
    }

    if (dataEnd <= offset) break;
    offset = dataEnd;
  }

  throw new Error("Could not locate document body inside DOCX.");
}

function unescapePdfLiteral(str) {
  return str
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextFromPdfStream(raw) {
  const chunks = [];
  // Match (...) Tj
  const tjRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m;
  while ((m = tjRe.exec(raw)) !== null) {
    chunks.push(unescapePdfLiteral(m[1]));
  }
  // Match [...] TJ
  const tjArrRe = /\[([\s\S]*?)\]\s*TJ/g;
  while ((m = tjArrRe.exec(raw)) !== null) {
    const inner = m[1];
    const partRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let p;
    const lineParts = [];
    while ((p = partRe.exec(inner)) !== null) {
      lineParts.push(unescapePdfLiteral(p[1]));
    }
    if (lineParts.length) chunks.push(lineParts.join(""));
  }
  return chunks.join(" ");
}

/**
 * Extracts text from a .pdf Buffer (supports uncompressed & FlateDecode streams).
 */
function extractPdfText(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16 || !buffer.slice(0, 5).toString("ascii").startsWith("%PDF-")) {
    throw new Error("Invalid PDF file.");
  }

  const rawLatin = buffer.toString("latin1");
  const collected = [];

  const streamRe = /stream\s*[\r\n]+([\s\S]*?)[\r\n]*endstream/g;
  let match;
  while ((match = streamRe.exec(rawLatin)) !== null) {
    const streamStr = match[1];
    const streamBuf = Buffer.from(streamStr, "latin1");
    let decoded = "";

    try {
      decoded = zlib.inflateSync(streamBuf).toString("latin1");
    } catch {
      // May be uncompressed or another filter; inspect raw if it contains text operators
      if (streamStr.includes("Tj") || streamStr.includes("TJ")) {
        decoded = streamStr;
      }
    }

    if (decoded && (decoded.includes("Tj") || decoded.includes("TJ"))) {
      const text = extractTextFromPdfStream(decoded);
      if (text.trim()) collected.push(text.trim());
    }

    if (collected.join("\n").length >= MAX_EXTRACTED_CHARS) break;
  }

  const combined = collected
    .join("\n")
    .replace(/[^\x20-\x7E\n\r\t\u00A0-\u024F]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (combined.length < 20) {
    throw new Error(
      "This PDF appears to be scanned/image-only or uses unsupported font encoding. Please paste the text directly."
    );
  }

  return combined.slice(0, MAX_EXTRACTED_CHARS);
}

function extractDocumentText({ fileName, base64 }) {
  const cleanName = String(fileName || "").trim();
  const ext = cleanName.split(".").pop()?.toLowerCase() || "";
  if (!["pdf", "docx"].includes(ext)) {
    throw new Error("Only .pdf and .docx binary documents are supported by this extractor.");
  }

  const rawB64 = String(base64 || "").replace(/^data:[^;]+;base64,/, "").trim();
  if (!rawB64) throw new Error("Empty file payload.");

  const buffer = Buffer.from(rawB64, "base64");
  if (buffer.length > MAX_DOC_BYTES) {
    throw new Error("Document exceeds the 5 MB extraction limit.");
  }

  return ext === "docx" ? extractDocxText(buffer) : extractPdfText(buffer);
}

module.exports = {
  extractDocumentText,
  extractDocxText,
  extractPdfText,
};
