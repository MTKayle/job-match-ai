import { CV } from "@/types";

/**
 * Normalize Vietnamese / Unicode text into clean WinAnsi-safe ASCII for standard PDF Type1 fonts.
 * Keeps all technical symbols, punctuation, numbers, emails, URLs, and line structure intact
 * so both browser PDF viewers and backend pypdf/pdfplumber extract clean ATS-friendly text.
 */
function toPdfSafeAscii(input: string): string {
  if (!input) return "";
  return input
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[•–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\n]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function escapePdfString(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapLines(text: string, maxChars: number): string[] {
  const safe = toPdfSafeAscii(text);
  if (!safe) return [];
  const paragraphs = safe.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += " " + word;
      } else {
        result.push(current);
        current = word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

interface PdfLine {
  text: string;
  size: number;
  bold?: boolean;
  spacingBefore?: number;
}

/**
 * Generates a genuine, standards-compliant multi-page PDF 1.4 File from CV Builder form data.
 */
export function generateCvPdfFile(cvTitle: string, data: CV["extractedData"]): File {
  const lines: PdfLine[] = [];

  const pushSection = (heading: string) => {
    lines.push({ text: heading.toUpperCase(), size: 11, bold: true, spacingBefore: 10 });
    lines.push({ text: "--------------------------------------------------------------------------------", size: 8 });
  };

  // Header
  lines.push({ text: toPdfSafeAscii(data.fullName || cvTitle || "Candidate CV"), size: 18, bold: true });
  if (data.title) {
    lines.push({ text: toPdfSafeAscii(data.title), size: 12, bold: true, spacingBefore: 2 });
  }
  const contactParts = [data.email, data.phone, data.location, data.website]
    .map((v) => toPdfSafeAscii(v || ""))
    .filter(Boolean);
  if (contactParts.length > 0) {
    for (const wrapped of wrapLines(contactParts.join(" | "), 88)) {
      lines.push({ text: wrapped, size: 9, spacingBefore: 2 });
    }
  }

  // Summary
  if (data.summary?.trim()) {
    pushSection("Professional Summary");
    for (const wrapped of wrapLines(data.summary, 86)) {
      lines.push({ text: wrapped, size: 10 });
    }
  }

  // Skills
  if (Array.isArray(data.skills) && data.skills.length > 0) {
    pushSection("Skills");
    for (const wrapped of wrapLines(data.skills.join(", "), 86)) {
      lines.push({ text: wrapped, size: 10 });
    }
  }

  // Work Experience
  if (Array.isArray(data.experience) && data.experience.length > 0) {
    pushSection("Work Experience");
    for (const exp of data.experience) {
      const header = [exp.role, exp.company].filter(Boolean).join(" - ");
      const headerLine = exp.duration ? `${header} (${exp.duration})` : header;
      for (const wrapped of wrapLines(headerLine, 82)) {
        lines.push({ text: wrapped, size: 10.5, bold: true, spacingBefore: 4 });
      }
      const bullets = Array.isArray(exp.description)
        ? exp.description
        : exp.description
        ? [String(exp.description)]
        : [];
      for (const b of bullets) {
        for (const wrapped of wrapLines(`- ${b}`, 84)) {
          lines.push({ text: wrapped, size: 9.5 });
        }
      }
    }
  }

  // Projects
  if (Array.isArray(data.projects) && data.projects.length > 0) {
    pushSection("Projects");
    for (const p of data.projects) {
      const pHeader = p.tech ? `${p.name} [${p.tech}]` : p.name;
      for (const wrapped of wrapLines(pHeader, 82)) {
        lines.push({ text: wrapped, size: 10.5, bold: true, spacingBefore: 4 });
      }
      if (p.description) {
        for (const wrapped of wrapLines(`- ${p.description}`, 84)) {
          lines.push({ text: wrapped, size: 9.5 });
        }
      }
    }
  }

  // Education
  if (Array.isArray(data.education) && data.education.length > 0) {
    pushSection("Education");
    for (const edu of data.education) {
      const eduTitle = [edu.degree, edu.institution].filter(Boolean).join(" - ");
      const eduMeta = [edu.year, edu.gpa ? `GPA: ${edu.gpa}` : ""].filter(Boolean).join(" | ");
      for (const wrapped of wrapLines(eduMeta ? `${eduTitle} (${eduMeta})` : eduTitle, 84)) {
        lines.push({ text: wrapped, size: 10, bold: true, spacingBefore: 3 });
      }
    }
  }

  // Certifications & Languages
  if (Array.isArray(data.certifications) && data.certifications.length > 0) {
    pushSection("Certifications");
    for (const cert of data.certifications) {
      for (const wrapped of wrapLines(`- ${cert}`, 84)) {
        lines.push({ text: wrapped, size: 9.5 });
      }
    }
  }
  if (Array.isArray(data.languages) && data.languages.length > 0) {
    pushSection("Languages");
    for (const wrapped of wrapLines(data.languages.join(", "), 86)) {
      lines.push({ text: wrapped, size: 10 });
    }
  }

  // Paginate onto A4 pages (595 x 842 pt)
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 48;
  const startY = 790;
  const minY = 54;

  const pages: string[][] = [[]];
  let currentY = startY;

  for (const line of lines) {
    const lineHeight = Math.round(line.size * 1.45);
    const gap = line.spacingBefore || 0;
    if (currentY - gap - lineHeight < minY) {
      pages.push([]);
      currentY = startY;
    } else {
      currentY -= gap;
    }

    const fontRef = line.bold ? "/F2" : "/F1";
    const escaped = escapePdfString(line.text);
    pages[pages.length - 1].push(
      `BT ${fontRef} ${line.size} Tf 1 0 0 1 ${marginX} ${currentY} Tm (${escaped}) Tj ET`
    );
    currentY -= lineHeight;
  }

  // Build PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica (/F1), 4: Helvetica-Bold (/F2),
  // 5.. : Page + Content stream pairs
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(""); // placeholder for object 2 (Pages)
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");

  let nextObjNum = 5;
  for (const cmds of pages) {
    const pageNum = nextObjNum++;
    const contentNum = nextObjNum++;
    pageObjNums.push(pageNum);

    const stream = cmds.join("\n");
    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjNums.length} >>\nendobj\n`;

  // Assemble PDF bytes and xref table
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const safeSlug =
    toPdfSafeAscii(cvTitle || data.fullName || "JobMatch_CV")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "JobMatch_CV";

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }

  return new File([bytes], `${safeSlug}.pdf`, { type: "application/pdf" });
}

function buildSearchableTextLines(cvTitle: string, data: CV["extractedData"]): string[] {
  const rawParts: string[] = [
    cvTitle || "",
    data.fullName || "",
    data.title || "",
    [data.email, data.phone, data.location, data.website].filter(Boolean).join(" | "),
    data.summary || "",
    ...(data.skills || []),
    ...(data.experience || []).flatMap((e) => [
      `${e.role} - ${e.company} (${e.duration})`,
      ...(Array.isArray(e.description) ? e.description : [String(e.description || "")]),
    ]),
    ...(data.education || []).map((ed) => `${ed.degree} - ${ed.institution} (${ed.year})`),
    ...(data.projects || []).map((p) => `${p.name} ${p.technologies || p.tech || ""} ${p.description || ""}`),
    ...(data.certifications || []),
    ...(data.languages || []),
  ];
  return rawParts.flatMap((part) => wrapLines(part, 96)).slice(0, 120);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Captures the rendered CV DOM node as a crisp visual A4 PDF (preserving Tailwind colors,
 * multi-column layout, avatar, and Vietnamese diacritics) plus an invisible ATS text layer.
 * Falls back cleanly to generateCvPdfFile if DOM capture fails.
 */
export async function generateVisualCvPdfFile(
  cvTitle: string,
  data: CV["extractedData"],
  element: HTMLElement | null
): Promise<File> {
  if (!element || typeof window === "undefined") {
    return generateCvPdfFile(cvTitle, data);
  }

  try {
    const { domToCanvas } = await import("modern-screenshot");
    const captureW = Math.max(element.scrollWidth, element.offsetWidth, 820);
    const captureH = Math.max(element.scrollHeight, element.offsetHeight);
    const canvas = await domToCanvas(element, {
      width: captureW,
      height: captureH,
      scale: 2,
      backgroundColor: "#ffffff",
      style: {
        transform: "none",
        margin: "0",
        boxShadow: "none",
        width: `${captureW}px`,
        height: `${captureH}px`,
        overflow: "visible",
      },
    });

    if (!canvas || canvas.width === 0 || canvas.height === 0) {
      return generateCvPdfFile(cvTitle, data);
    }

    const pageWidthPt = 595;
    const pageHeightPt = 842;
    const idealSliceHeightPx = Math.floor(canvas.width * (pageHeightPt / pageWidthPt));

    const pageSlices: Array<{ jpegBytes: Uint8Array; widthPx: number; heightPx: number; drawW: number; drawH: number }> = [];

    // Fit within 1 page if overflow is tiny (<= 8%), otherwise slice cleanly across A4 pages
    if (canvas.height <= Math.floor(idealSliceHeightPx * 1.08)) {
      const jpegBytes = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.92));
      const scaleToFit = Math.min(pageWidthPt / canvas.width, pageHeightPt / canvas.height);
      pageSlices.push({
        jpegBytes,
        widthPx: canvas.width,
        heightPx: canvas.height,
        drawW: canvas.width * scaleToFit,
        drawH: canvas.height * scaleToFit,
      });
    } else {
      let y = 0;
      while (y < canvas.height) {
        const remaining = canvas.height - y;
        if (y > 0 && remaining < 24) break;
        const sliceH = Math.min(idealSliceHeightPx, remaining);
        const sliceCanvas = document.createElement("canvas");
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceH;
        const ctx = sliceCanvas.getContext("2d");
        if (!ctx) break;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sliceCanvas.width, sliceH);
        ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
        const jpegBytes = dataUrlToBytes(sliceCanvas.toDataURL("image/jpeg", 0.92));
        pageSlices.push({
          jpegBytes,
          widthPx: canvas.width,
          heightPx: sliceH,
          drawW: pageWidthPt,
          drawH: (sliceH / canvas.width) * pageWidthPt,
        });
        y += sliceH;
      }
    }

    if (pageSlices.length === 0) {
      return generateCvPdfFile(cvTitle, data);
    }

    const encoder = new TextEncoder();
    const chunks: Uint8Array[] = [];
    let byteOffset = 0;
    const pushStr = (s: string) => {
      const b = encoder.encode(s);
      chunks.push(b);
      byteOffset += b.length;
    };
    const pushBytes = (b: Uint8Array) => {
      chunks.push(b);
      byteOffset += b.length;
    };

    // Object numbering:
    // 1: Catalog, 2: Pages, 3: Helvetica (/F1)
    // Per page i: pageObj, contentObj, imageObj
    const offsets: number[] = [0];
    const pageObjIds: number[] = [];
    const objTexts: Array<Uint8Array[]> = [];

    // Placeholder IDs computed dynamically
    let nextId = 4;
    const pageDefs = pageSlices.map((slice, idx) => {
      const pageId = nextId++;
      const contentId = nextId++;
      const imageId = nextId++;
      pageObjIds.push(pageId);
      return { idx, slice, pageId, contentId, imageId };
    });

    const totalObjs = nextId - 1;
    const objChunks: Map<number, Uint8Array[]> = new Map();

    objChunks.set(1, [encoder.encode("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")]);
    objChunks.set(
      2,
      [
        encoder.encode(
          `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>\nendobj\n`
        ),
      ]
    );
    objChunks.set(
      3,
      [encoder.encode("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n")]
    );

    const atsLines = buildSearchableTextLines(cvTitle, data);

    for (const def of pageDefs) {
      const { slice, pageId, contentId, imageId, idx } = def;
      const offsetX = ((pageWidthPt - slice.drawW) / 2).toFixed(2);
      const offsetY = (pageHeightPt - slice.drawH).toFixed(2);
      let streamCmds = "";
      if (idx === 0 && atsLines.length > 0) {
        const textOps = atsLines
          .map((line, lineIdx) => `BT /F1 1 Tf 3 Tr 1 0 0 1 18 ${Math.max(12, 820 - lineIdx * 6)} Tm (${escapePdfString(line)}) Tj ET`)
          .join("\n");
        streamCmds += textOps + "\n";
      }
      streamCmds += `q ${slice.drawW.toFixed(2)} 0 0 ${slice.drawH.toFixed(2)} ${offsetX} ${offsetY} cm /Im0 Do Q\n`;
      const streamBytes = encoder.encode(streamCmds);

      objChunks.set(pageId, [
        encoder.encode(
          `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /Font << /F1 3 0 R >> /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
        ),
      ]);
      objChunks.set(contentId, [
        encoder.encode(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`),
        streamBytes,
        encoder.encode("\nendstream\nendobj\n"),
      ]);
      objChunks.set(imageId, [
        encoder.encode(
          `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${slice.widthPx} /Height ${slice.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${slice.jpegBytes.length} >>\nstream\n`
        ),
        slice.jpegBytes,
        encoder.encode("\nendstream\nendobj\n"),
      ]);
    }

    void objTexts;
    pushStr("%PDF-1.4\n");
    for (let id = 1; id <= totalObjs; id++) {
      offsets.push(byteOffset);
      const parts = objChunks.get(id) || [];
      for (const p of parts) {
        pushBytes(p);
      }
    }

    const xrefOffset = byteOffset;
    pushStr(`xref\n0 ${totalObjs + 1}\n`);
    pushStr("0000000000 65535 f \n");
    for (let id = 1; id <= totalObjs; id++) {
      pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    const finalBytes = new Uint8Array(byteOffset);
    let cursor = 0;
    for (const c of chunks) {
      finalBytes.set(c, cursor);
      cursor += c.length;
    }

    const safeSlug =
      toPdfSafeAscii(cvTitle || data.fullName || "JobMatch_CV")
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 60) || "JobMatch_CV";

    return new File([finalBytes], `${safeSlug}.pdf`, { type: "application/pdf" });
  } catch (err) {
    console.warn("Visual PDF capture failed, falling back to text PDF:", err);
    return generateCvPdfFile(cvTitle, data);
  }
}
