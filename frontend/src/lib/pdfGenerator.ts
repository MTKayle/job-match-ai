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
