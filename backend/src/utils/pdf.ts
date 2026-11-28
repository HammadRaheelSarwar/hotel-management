import PDFDocument from 'pdfkit';

export interface InvoicePdfData {
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  status: string;
  guestName: string;
  guestEmail: string;
  reservationNumber?: string;
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    taxAmount: number;
    totalAmount: number;
  }>;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
}

export function generateInvoicePdfBuffer(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fillColor('#292522').fontSize(22).font('Times-Bold').text(data.hotelName.toUpperCase());
    doc.fillColor('#8D8983').fontSize(9).font('Helvetica').text(data.hotelAddress);
    doc.text(`${data.hotelPhone}  |  ${data.hotelEmail}`);
    doc.moveDown(0.5);
    doc.strokeColor('#C4A16A').lineWidth(1.2).moveTo(50, doc.y).lineTo(545, doc.y).stroke();
    doc.moveDown(1);

    // Invoice meta
    doc.fillColor('#292522').fontSize(16).font('Times-Bold').text(`INVOICE ${data.invoiceNumber}`);
    doc.fontSize(10).font('Helvetica').fillColor('#514238');
    doc.text(`Issue Date: ${data.issueDate}    |    Due Date: ${data.dueDate}    |    Status: ${data.status.toUpperCase()}`);
    if (data.reservationNumber) {
      doc.text(`Reservation Reference: ${data.reservationNumber}`);
    }
    doc.moveDown(0.75);

    doc.fillColor('#292522').font('Helvetica-Bold').text('Billed To:');
    doc.font('Helvetica').text(`${data.guestName} (${data.guestEmail})`);
    doc.moveDown(1.2);

    // Table Header
    const startY = doc.y;
    doc.rect(50, startY, 495, 22).fill('#292522');
    doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
    doc.text('DESCRIPTION', 58, startY + 7, { width: 230 });
    doc.text('QTY', 295, startY + 7, { width: 45, align: 'right' });
    doc.text('RATE', 345, startY + 7, { width: 65, align: 'right' });
    doc.text('TAX', 415, startY + 7, { width: 55, align: 'right' });
    doc.text('TOTAL', 475, startY + 7, { width: 62, align: 'right' });

    let y = startY + 28;
    doc.fillColor('#292522').font('Helvetica').fontSize(9);
    for (const item of data.items) {
      if (y > 720) {
        doc.addPage();
        y = 50;
      }
      doc.text(item.description, 58, y, { width: 230 });
      doc.text(String(item.quantity), 295, y, { width: 45, align: 'right' });
      doc.text(`$${item.unitPrice.toFixed(2)}`, 345, y, { width: 65, align: 'right' });
      doc.text(`$${item.taxAmount.toFixed(2)}`, 415, y, { width: 55, align: 'right' });
      doc.text(`$${item.totalAmount.toFixed(2)}`, 475, y, { width: 62, align: 'right' });
      y += 20;
      doc.strokeColor('#E8DFD1').lineWidth(0.5).moveTo(50, y - 4).lineTo(545, y - 4).stroke();
    }

    y += 12;
    const summaryX = 350;
    const printRow = (label: string, val: string, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 9.5).fillColor('#292522');
      doc.text(label, summaryX, y, { width: 115 });
      doc.text(val, summaryX + 115, y, { width: 80, align: 'right' });
      y += 18;
    };

    printRow('Subtotal', `$${data.subtotal.toFixed(2)}`);
    printRow('Discounts', `-$${data.discountAmount.toFixed(2)}`);
    printRow('Taxes', `$${data.taxAmount.toFixed(2)}`);
    printRow('Total Amount', `$${data.totalAmount.toFixed(2)}`, true);
    printRow('Paid Amount', `$${data.paidAmount.toFixed(2)}`);
    printRow('Balance Due', `$${data.balanceDue.toFixed(2)}`, true);

    doc.moveDown(2);
    doc.fontSize(8.5).fillColor('#8D8983').font('Helvetica').text(
      'Thank you for choosing Grand Horizon Luxury Hotel. Please retain this folio statement for your records.',
      50,
      760,
      { align: 'center', width: 495 }
    );

    doc.end();
  });
}

export function generateReportPdfBuffer(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fillColor('#292522').font('Times-Bold').fontSize(18).text('GRAND HORIZON LUXURY HOTEL');
    doc.font('Times-Bold').fontSize(14).text(title);
    doc.fillColor('#8D8983').font('Helvetica').fontSize(9).text(subtitle);
    doc.moveDown(0.8);

    const colWidth = Math.floor(740 / Math.max(columns.length, 1));
    let y = doc.y;
    doc.rect(40, y, 760, 20).fill('#292522');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    columns.forEach((col, i) => {
      doc.text(col.toUpperCase(), 45 + i * colWidth, y + 6, { width: colWidth - 8 });
    });

    y += 26;
    doc.fillColor('#292522').font('Helvetica').fontSize(8.5);
    for (const row of rows) {
      if (y > 530) {
        doc.addPage();
        y = 40;
      }
      row.forEach((cell, i) => {
        doc.text(String(cell ?? ''), 45 + i * colWidth, y, { width: colWidth - 8 });
      });
      y += 18;
      doc.strokeColor('#E8DFD1').lineWidth(0.5).moveTo(40, y - 3).lineTo(800, y - 3).stroke();
    }

    doc.end();
  });
}
