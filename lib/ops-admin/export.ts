import ExcelJS from "exceljs";

const PHONE_KEYS = /전화|휴대폰|phone|mobile/i;

function isPhoneColumn(key: string, label?: string) {
  return PHONE_KEYS.test(key) || PHONE_KEYS.test(label || "");
}

function normalizePhoneText(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits;
}

export function buildCsv(params: {
  columns: string[];
  columnLabels?: Record<string, string>;
  rows: Record<string, unknown>[];
}): string {
  const { columns, columnLabels, rows } = params;
  const header = columns.map((c) => columnLabels?.[c] || c);
  const lines = [header.map(escapeCsv).join(",")];
  for (const row of rows) {
    const cells = columns.map((c) => {
      let v = row[c];
      if (isPhoneColumn(c, columnLabels?.[c])) {
        v = normalizePhoneText(v);
      }
      return escapeCsv(String(v ?? ""));
    });
    lines.push(cells.join(","));
  }
  // UTF-8 BOM
  return `\uFEFF${lines.join("\r\n")}`;
}

function escapeCsv(value: string) {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export async function buildXlsxBuffer(params: {
  sheetName: string;
  columns: string[];
  columnLabels?: Record<string, string>;
  rows: Record<string, unknown>[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SWIMIT Ops";
  const ws = wb.addWorksheet(params.sheetName.slice(0, 31) || "data");
  ws.addRow(params.columns.map((c) => params.columnLabels?.[c] || c));
  for (const row of params.rows) {
    const values = params.columns.map((c) => {
      if (isPhoneColumn(c, params.columnLabels?.[c])) {
        return normalizePhoneText(row[c]);
      }
      return row[c] == null ? "" : String(row[c]);
    });
    const excelRow = ws.addRow(values);
    params.columns.forEach((c, i) => {
      if (isPhoneColumn(c, params.columnLabels?.[c])) {
        excelRow.getCell(i + 1).numFmt = "@";
        // 텍스트 강제: 앞에 보이지 않는 처리 — ExcelJS는 문자열이면 보통 텍스트
        const phone = normalizePhoneText(row[c]);
        excelRow.getCell(i + 1).value = phone ? String(phone) : "";
      }
    });
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export function buildDownloadFilename(parts: {
  kind: string;
  center?: string;
  month?: string;
  dateFrom?: string;
  dateTo?: string;
  ext: "csv" | "xlsx";
}) {
  const bits = ["swimit", parts.kind];
  if (parts.center) bits.push(parts.center.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40));
  if (parts.month) bits.push(parts.month);
  if (parts.dateFrom) bits.push(parts.dateFrom);
  if (parts.dateTo && parts.dateTo !== parts.dateFrom) bits.push(parts.dateTo);
  bits.push(new Date().toISOString().slice(0, 10));
  return `${bits.filter(Boolean).join("_")}.${parts.ext}`;
}
