import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { BusinessSettings, Invoice } from '../types/domain';
import { formatCurrency, formatDate, labelPaymentMethod } from './format';

export function exportToCsv<T extends Record<string, string | number | boolean | null | undefined>>(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  void (undefined as unknown as T);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const data = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportTableToPdf(options: {
  title: string;
  subtitle?: string;
  settings: BusinessSettings;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  summaryLine?: string;
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const { title, subtitle, settings, headers, rows, filename, summaryLine } = options;

  // Header band - Midnight Purple
  doc.setFillColor(22, 11, 46);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 62, 'F');
  // Aqua accent rule
  doc.setFillColor(6, 182, 212);
  doc.rect(0, 62, doc.internal.pageSize.getWidth(), 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('LEO Subscribe360', 32, 28);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(186, 230, 253);
  doc.text(`${settings.companyName} • ${settings.tagline}`, 32, 46);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(title, doc.internal.pageSize.getWidth() - 32, 30, { align: 'right' });
  if (subtitle) {
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(subtitle, doc.internal.pageSize.getWidth() - 32, 46, { align: 'right' });
  }

  autoTable(doc, {
    startY: 84,
    head: [headers],
    body: rows,
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [26, 16, 51] },
    headStyles: { fillColor: [52, 28, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 244, 250] },
    margin: { left: 32, right: 32 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  if (summaryLine) {
    doc.setFontSize(9);
    doc.setTextColor(26, 16, 51);
    doc.setFont('helvetica', 'bold');
    doc.text(summaryLine, 32, finalY + 20);
  }

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(118, 106, 148);
  doc.text(
    `Powered by Legendary One • Demonstration Document (No real billing or tax compliance claim) • Generated ${new Date().toLocaleString('en-IN')}`,
    32,
    doc.internal.pageSize.getHeight() - 18
  );

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportInvoicePdf(
  invoice: Invoice,
  customerLabel: string,
  customerAddress: string,
  subscriptionRef: string,
  settings: BusinessSettings
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(22, 11, 46);
  doc.rect(0, 0, w, 78, 'F');
  doc.setFillColor(6, 182, 212);
  doc.rect(0, 78, w, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('LEO Subscribe360', 36, 34);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(200, 238, 250);
  doc.text(`${settings.companyName} | ${settings.address}, ${settings.city}`, 36, 50);
  doc.text(`${settings.email} | ${settings.phone} | ${settings.gstDemoLabel}`, 36, 63);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('LOCAL DEMO INVOICE', w - 36, 34, { align: 'right' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.invoiceNumber, w - 36, 50, { align: 'right' });
  doc.setFontSize(8.5);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, w - 36, 63, { align: 'right' });

  // Meta
  doc.setTextColor(26, 16, 51);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('BILLED TO (SYNTHETIC DEMO ACCOUNT)', 36, 108);
  doc.setFont('helvetica', 'normal');
  doc.text(customerLabel, 36, 123);
  doc.text(customerAddress, 36, 136);
  doc.text(`Subscription: ${subscriptionRef}`, 36, 149);

  doc.setFont('helvetica', 'bold');
  doc.text('BILLING CYCLE DETAILS', w - 36, 108, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(`Period: ${invoice.periodKey} (${formatDate(invoice.periodStart, settings.dateFormat)} – ${formatDate(invoice.periodEnd, settings.dateFormat)})`, w - 36, 123, { align: 'right' });
  doc.text(`Issue Date: ${formatDate(invoice.issueDate, settings.dateFormat)}`, w - 36, 136, { align: 'right' });
  doc.text(`Due Date: ${formatDate(invoice.dueDate, settings.dateFormat)}`, w - 36, 149, { align: 'right' });

  autoTable(doc, {
    startY: 170,
    head: [['Description', 'Type', 'Qty', 'Unit Rate', 'Amount']],
    body: invoice.lineItems.map((li) => [
      li.label,
      li.kind.toUpperCase(),
      String(li.quantity),
      formatCurrency(li.unitPrice, invoice.currency, settings.locale),
      formatCurrency(li.amount, invoice.currency, settings.locale),
    ]),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [52, 28, 105], textColor: 255 },
    margin: { left: 36, right: 36 },
  });

  const yAfter = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;

  // Totals box
  const boxX = w - 236;
  doc.setFillColor(245, 244, 250);
  doc.roundedRect(boxX, yAfter + 16, 200, 82, 4, 4, 'F');
  doc.setFontSize(9.5);
  doc.setTextColor(78, 66, 107);
  doc.text('Subtotal:', boxX + 12, yAfter + 34);
  doc.text(formatCurrency(invoice.subtotal, invoice.currency, settings.locale), w - 48, yAfter + 34, { align: 'right' });
  doc.text('Discount:', boxX + 12, yAfter + 50);
  doc.text(`- ${formatCurrency(invoice.discountAmount, invoice.currency, settings.locale)}`, w - 48, yAfter + 50, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(26, 16, 51);
  doc.text('Total Due:', boxX + 12, yAfter + 68);
  doc.text(formatCurrency(invoice.totalAmount, invoice.currency, settings.locale), w - 48, yAfter + 68, { align: 'right' });
  doc.setTextColor(8, 145, 178);
  doc.text('Balance Remaining:', boxX + 12, yAfter + 86);
  doc.text(formatCurrency(invoice.balanceAmount, invoice.currency, settings.locale), w - 48, yAfter + 86, { align: 'right' });

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(78, 66, 107);
  doc.text(`Proration rule: ${invoice.prorationRule} — ${invoice.prorationNote}`, 36, yAfter + 34);

  if (invoice.payments.length > 0) {
    autoTable(doc, {
      startY: yAfter + 114,
      head: [['Payment Ref', 'Date', 'Method (Simulated)', 'Reference Note', 'Status', 'Amount']],
      body: invoice.payments.map((p) => [
        p.refId,
        formatDate(p.paymentDate, settings.dateFormat),
        labelPaymentMethod(p.method),
        p.referenceNote,
        p.reversed ? 'Reversed' : 'Recorded',
        formatCurrency(p.amount, invoice.currency, settings.locale),
      ]),
      styles: { fontSize: 8.5, cellPadding: 5 },
      headStyles: { fillColor: [8, 145, 178], textColor: 255 },
      margin: { left: 36, right: 36 },
    });
  }

  doc.setFontSize(8);
  doc.setTextColor(118, 106, 148);
  doc.text(settings.invoiceFooterNote, 36, doc.internal.pageSize.getHeight() - 32);
  doc.text(
    'Powered by Legendary One • Local demonstration record — not a tax invoice or payment receipt.',
    36,
    doc.internal.pageSize.getHeight() - 18
  );

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
