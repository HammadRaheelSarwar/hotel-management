import ExcelJS from 'exceljs';

export async function generateExcelBuffer(
  sheetName: string,
  columns: Array<{ header: string; key: string; width?: number }>,
  rows: Array<Record<string, unknown>>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Grand Horizon Luxury Hotel ERP';
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((c) => ({ ...c, width: c.width || 20 }));

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF292522' },
  };

  for (const row of rows) {
    sheet.addRow(row);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function generateCsvString(
  columns: Array<{ header: string; key: string }>,
  rows: Array<Record<string, unknown>>
): string {
  const escape = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  };
  const headerLine = columns.map((c) => escape(c.header)).join(',');
  const dataLines = rows.map((r) => columns.map((c) => escape(r[c.key])).join(','));
  return [headerLine, ...dataLines].join('\n');
}
