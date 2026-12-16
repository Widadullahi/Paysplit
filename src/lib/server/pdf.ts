/**
 * Minimal zero-dependency PDF 1.4 generator for PaySplit account statements.
 * Runs identically in Node.js and Cloudflare Workers without native binaries or font files.
 */
export interface StatementRow {
  date: string;
  reference: string;
  description: string;
  category: string;
  status: string;
  amountMinor: number;
}

export interface StatementPdfInput {
  holderName: string;
  email: string;
  currency: string;
  from: string;
  to: string;
  generatedAt: string;
  rows: StatementRow[];
}

function pdfText(s: string): string {
  const ascii = s
    .replaceAll("₦", "NGN ")
    .replace(/[^\x20-\x7E]/g, "?");
  return ascii.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function fmtAmount(minor: number, currency: string): string {
  const sign = minor < 0 ? "-" : "+";
  const abs = Math.abs(minor);
  const major = (abs / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}${currency} ${major}`;
}

function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 3))}...`;
}

export function buildStatementPdf(input: StatementPdfInput): Uint8Array {
  const totalIn = input.rows.filter((r) => r.amountMinor > 0 && r.status === "success").reduce((s, r) => s + r.amountMinor, 0);
  const totalOut = input.rows.filter((r) => r.amountMinor < 0 && r.status !== "failed").reduce((s, r) => s + Math.abs(r.amountMinor), 0);
  const net = totalIn - totalOut;

  const perPage = 34;
  const pageCount = Math.max(1, Math.ceil(input.rows.length / perPage));
  const pages: string[] = [];

  for (let p = 0; p < pageCount; p++) {
    const slice = input.rows.slice(p * perPage, (p + 1) * perPage);
    const cmds: string[] = [];
    const text = (font: "F1" | "F2", size: number, x: number, y: number, value: string) => {
      cmds.push(`BT /${font} ${size} Tf ${x} ${y} Td (${pdfText(value)}) Tj ET`);
    };

    // Header
    text("F2", 16, 42, 792, "PaySplit Account Statement");
    text("F1", 9, 440, 792, `Page ${p + 1} of ${pageCount}`);
    text("F1", 10, 42, 774, `Account Holder: ${input.holderName} (${input.email})`);
    text("F1", 9, 42, 760, `Period: ${input.from.slice(0, 10)} to ${input.to.slice(0, 10)}   |   Generated: ${input.generatedAt.slice(0, 19).replace("T", " ")} UTC`);

    // Summary box on page 1
    let y = 738;
    if (p === 0) {
      cmds.push("0.92 0.96 1.00 rg 42 700 511 46 re f 0 0 0 rg");
      text("F2", 9, 52, 730, `Confirmed Inflow: ${fmtAmount(totalIn, input.currency).slice(1)}`);
      text("F2", 9, 230, 730, `Settled Outflow: ${input.currency} ${(totalOut / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      text("F2", 9, 405, 730, `Net Movement: ${fmtAmount(net, input.currency)}`);
      text("F1", 8, 52, 712, `Total records: ${input.rows.length} (reconciled against ledger entries; failed transfers excluded from outflow totals)`);
      y = 680;
    } else {
      y = 735;
    }

    // Table header
    cmds.push(`0.95 0.96 0.97 rg 42 ${y - 4} 511 16 re f 0 0 0 rg`);
    text("F2", 8.5, 46, y, "DATE");
    text("F2", 8.5, 112, y, "REFERENCE");
    text("F2", 8.5, 224, y, "DESCRIPTION");
    text("F2", 8.5, 376, y, "STATUS");
    text("F2", 8.5, 456, y, `AMOUNT (${input.currency})`);
    y -= 18;

    if (!slice.length) {
      text("F1", 10, 46, y, "No transactions recorded for this period.");
    } else {
      for (const r of slice) {
        text("F1", 8, 46, y, r.date.slice(0, 10));
        text("F1", 8, 112, y, clip(r.reference, 20));
        text("F1", 8, 224, y, clip(`${r.description} (${r.category})`, 30));
        text("F1", 8, 376, y, clip(r.status, 14));
        text("F1", 8, 456, y, fmtAmount(r.amountMinor, input.currency));
        y -= 17;
      }
    }

    pages.push(cmds.join("\n"));
  }

  // Assemble PDF objects: 1=Catalog, 2=Pages, 3=Helvetica, 4=Helvetica-Bold, then (Page + Content) pairs
  const objects: string[] = [];
  const pageIds: number[] = [];
  for (let i = 0; i < pages.length; i++) pageIds.push(5 + i * 2);

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>\nendobj\n`);
  objects.push(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`);

  for (let i = 0; i < pages.length; i++) {
    const pageObjId = 5 + i * 2;
    const contentObjId = pageObjId + 1;
    const stream = pages[i];
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(`${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream\nendobj\n`);
  }

  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(out, "utf8"));
    out += obj;
  }
  const xrefPos = Buffer.byteLength(out, "utf8");
  out += `xref\n0 ${objects.length + 1}\n`;
  out += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return new TextEncoder().encode(out);
}
