import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Company,
  CompanyExpense,
  Employee,
  Attendance,
  AdvanceRequest,
} from '../types';
import {
  calculateEmployeeSalary,
  formatCurrency as baseFormatCurrency,
  format24hTo12h,
  formatAdvanceDateTime,
} from '../utils';

export interface PdfCurrencyOptions {
  currencySymbol: string;
  currencyCode: string;
}

// jsPDF default Helvetica font cannot render non-ASCII currency glyphs like ৳, ₹, ﷼, ₱ cleanly.
// Fallback to ASCII currency code prefix (e.g. "BDT 50.00") when symbol contains non-Latin-1 chars.
function formatPdfMoney(amount: number, opts: PdfCurrencyOptions): string {
  const sym = opts.currencySymbol || '$';
  const isLatin1 = /^[\x20-\x7E\xA0-\xFF]+$/.test(sym);
  if (isLatin1) {
    return baseFormatCurrency(amount, sym, opts.currencyCode);
  }
  const safeVal = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeVal * 100) / 100;
  const formatted = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-${opts.currencyCode} ${formatted}` : `${opts.currencyCode} ${formatted}`;
}

function addDocumentHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  company?: Company,
  periodLabel?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  // Dark slate banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(company?.name || 'ChronosPay', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(199, 210, 254);
  doc.text(title, 14, 22);

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(subtitle, 14, 28);

  // Right-aligned metadata
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8);
  if (company?.companyUserId) {
    doc.text(`Company ID: ${company.companyUserId}`, pageWidth - 14, 13, { align: 'right' });
  }
  if (periodLabel) {
    doc.text(`Period: ${periodLabel}`, pageWidth - 14, 20, { align: 'right' });
  }
  doc.text(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, pageWidth - 14, 27, {
    align: 'right',
  });

  doc.setTextColor(15, 23, 42);
  return 42;
}

function addPageFooters(doc: jsPDF, companyName?: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${companyName || 'ChronosPay'} • Official PDF Report`, 14, pageHeight - 7);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }
}

export interface ExpenseSummaryByManager {
  paidById: string;
  paidByName: string;
  paidByEmail: string;
  paidByRole: 'manager' | 'boss';
  count: number;
  total: number;
}

export function summarizeExpensesByManager(expenses: CompanyExpense[]): ExpenseSummaryByManager[] {
  const map = new Map<string, ExpenseSummaryByManager>();
  for (const exp of expenses) {
    const key = exp.paidByEmail?.toLowerCase() || exp.paidById || exp.paidByName;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.total = Math.round((existing.total + exp.amount) * 100) / 100;
    } else {
      map.set(key, {
        paidById: exp.paidById,
        paidByName: exp.paidByName,
        paidByEmail: exp.paidByEmail,
        paidByRole: exp.paidByRole,
        count: 1,
        total: Math.round(exp.amount * 100) / 100,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export function summarizeExpensesByCategory(expenses: CompanyExpense[]): { category: string; count: number; total: number }[] {
  const map = new Map<string, { category: string; count: number; total: number }>();
  for (const exp of expenses) {
    const existing = map.get(exp.category);
    if (existing) {
      existing.count += 1;
      existing.total = Math.round((existing.total + exp.amount) * 100) / 100;
    } else {
      map.set(exp.category, {
        category: exp.category,
        count: 1,
        total: Math.round(exp.amount * 100) / 100,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export function generateExpensesPdfReport(params: {
  expenses: CompanyExpense[];
  company?: Company;
  periodLabel: string;
  selectedMonth: string;
  currency: PdfCurrencyOptions;
  totalPayrollCost?: number;
}) {
  const { expenses, company, periodLabel, selectedMonth, currency, totalPayrollCost } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fmt = (val: number) => formatPdfMoney(val, currency);

  let y = addDocumentHeader(
    doc,
    'Other Costs & Manager Expenses Report',
    'Separate & combined summary of manager-paid company expenses',
    company,
    periodLabel
  );

  const totalOtherCosts = expenses.reduce((sum, e) => sum + e.amount, 0);
  const byManager = summarizeExpensesByManager(expenses);
  const byCategory = summarizeExpensesByCategory(expenses);

  // Executive Cost Summary Table
  const summaryRows: string[][] = [
    ['Total Other Costs (Expenses)', fmt(totalOtherCosts), `${expenses.length} recorded item(s)`],
    ['Unique Payers (Managers/Owners)', `${byManager.length}`, 'Eligible for tracking / reimbursement'],
  ];
  if (typeof totalPayrollCost === 'number') {
    summaryRows.push(['Total Payroll Cost (Net)', fmt(totalPayrollCost), 'Employee salary liability']);
    summaryRows.push([
      'GRAND TOTAL COMPANY COST',
      fmt(totalPayrollCost + totalOtherCosts),
      'Payroll + Other Costs combined',
    ]);
  }

  autoTable(doc, {
    startY: y,
    head: [['Summary Metric', 'Amount', 'Notes']],
    body: summaryRows,
    theme: 'grid',
    headStyles: { fillColor: [79, 70, 229], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.raw && String((hookData.row.raw as string[])[0]).startsWith('GRAND TOTAL')) {
        hookData.cell.styles.fillColor = [238, 242, 255];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = [15, 23, 42];
      }
    },
    margin: { left: 14, right: 14 },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // Paid by Manager Breakdown
  if (byManager.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Breakdown by Manager / Payer', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Paid By', 'Role', 'Email', 'Items', 'Total Paid']],
      body: byManager.map((m) => [
        m.paidByName,
        m.paidByRole === 'boss' ? 'Owner / Boss' : 'Manager',
        m.paidByEmail,
        String(m.count),
        fmt(m.total),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });

    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // Category Breakdown
  if (byCategory.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Breakdown by Category', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Category', 'Items', 'Total Amount', 'Share']],
      body: byCategory.map((c) => [
        c.category,
        String(c.count),
        fmt(c.total),
        totalOtherCosts > 0 ? `${Math.round((c.total / totalOtherCosts) * 100)}%` : '0%',
      ]),
      theme: 'striped',
      headStyles: { fillColor: [15, 118, 110], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });

    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // Itemized Other Costs Ledger
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Itemized Other Costs Ledger', 14, y);
  y += 3;

  const sortedExpenses = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
  autoTable(doc, {
    startY: y,
    head: [['Date', 'Cost Item / Description', 'Category', 'Paid By', 'Notes', 'Amount']],
    body:
      sortedExpenses.length > 0
        ? sortedExpenses.map((exp) => [
            exp.date,
            exp.title,
            exp.category,
            `${exp.paidByName} (${exp.paidByRole === 'boss' ? 'Owner' : 'Manager'})`,
            exp.notes || '—',
            fmt(exp.amount),
          ])
        : [['—', 'No other costs recorded for this period.', '—', '—', '—', fmt(0)]],
    foot: [['', '', '', '', 'TOTAL OTHER COSTS', fmt(totalOtherCosts)]],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], fontSize: 7.5 },
    bodyStyles: { fontSize: 7.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      5: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  addPageFooters(doc, company?.name);
  const safeCompany = (company?.name || 'Company').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeCompany}_Other_Costs_Report_${selectedMonth}.pdf`);
}

export function generateMasterCompanyPdfReport(params: {
  company?: Company;
  employees: Employee[];
  attendances: Attendance[];
  advances: AdvanceRequest[];
  expenses: CompanyExpense[];
  periodLabel: string;
  selectedMonth: string;
  currency: PdfCurrencyOptions;
  includeSections: {
    payroll: boolean;
    shifts: boolean;
    advances: boolean;
    expenses: boolean;
    absences: boolean;
  };
}) {
  const {
    company,
    employees,
    attendances,
    advances,
    expenses,
    periodLabel,
    selectedMonth,
    currency,
    includeSections,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fmt = (val: number) => formatPdfMoney(val, currency);

  const activeEmployees = employees.filter((e) => e.isApproved !== false);
  const empMap = new Map(employees.map((e) => [e.id, e]));

  const payrollRows = activeEmployees.map((emp) => {
    const sum = calculateEmployeeSalary(emp, attendances, advances);
    return { emp, sum };
  });

  const totalGross = payrollRows.reduce((s, r) => s + r.sum.grossSalary, 0);
  const totalAdvances = payrollRows.reduce((s, r) => s + r.sum.approvedAdvances, 0);
  const totalNetPayroll = payrollRows.reduce((s, r) => s + r.sum.netSalary, 0);
  const totalOtherCosts = expenses.reduce((s, e) => s + e.amount, 0);
  const grandTotalCost = totalNetPayroll + totalOtherCosts;
  const totalShifts = attendances.filter((a) => empMap.has(a.employeeId)).length;
  const totalHours = payrollRows.reduce((s, r) => s + r.sum.totalHours, 0);

  let y = addDocumentHeader(
    doc,
    'Comprehensive Company Payroll & Cost Report',
    company?.description || 'Complete payroll, attendance, advances, and other operational costs summary',
    company,
    periodLabel
  );

  // Combined Grand Total & Separate Cost Overview
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('01. Executive Cost Summary (Payroll + Other Costs)', 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    head: [['Cost Component', 'Amount', 'Details']],
    body: [
      ['Gross Staff Payroll', fmt(totalGross), `${activeEmployees.length} staff • ${Math.round(totalHours * 100) / 100} paid hrs • ${totalShifts} shifts`],
      ['Approved Salary Advances', `-${fmt(totalAdvances)}`, 'Deducted from gross earnings'],
      ['Net Payroll Cost (Separate)', fmt(totalNetPayroll), 'Remaining payable to staff'],
      ['Other Costs / Manager Expenses (Separate)', fmt(totalOtherCosts), `${expenses.length} manager-paid item(s)`],
      ['GRAND TOTAL COMPANY COST', fmt(grandTotalCost), 'Net Payroll + Other Costs combined'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === 4) {
        hookData.cell.styles.fillColor = [238, 242, 255];
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.textColor = [15, 23, 42];
      }
    },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  y = (doc as any).lastAutoTable.finalY + 9;

  // Payroll Breakdown Table
  if (includeSections.payroll) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('02. Employee Payroll Breakdown', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Employee', 'Type', 'Paid Hrs', 'OT Hrs', 'Gross', 'Advances', 'Net Payable']],
      body:
        payrollRows.length > 0
          ? payrollRows.map(({ emp, sum }) => [
              emp.name,
              emp.employeeType === 'full-time' ? 'Full-Time' : 'Part-Time',
              String(sum.totalHours),
              String(sum.overtimeHours),
              fmt(sum.grossSalary),
              fmt(sum.approvedAdvances),
              fmt(sum.netSalary),
            ])
          : [['No approved employees', '—', '0', '0', fmt(0), fmt(0), fmt(0)]],
      foot: [['TOTAL PAYROLL', '', `${Math.round(totalHours * 100) / 100}`, '', fmt(totalGross), fmt(totalAdvances), fmt(totalNetPayroll)]],
      theme: 'striped',
      headStyles: { fillColor: [79, 70, 229], fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5 },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
      margin: { left: 14, right: 14 },
    });

    y = (doc as any).lastAutoTable.finalY + 9;
  }

  // Other Costs / Manager Expenses Section
  if (includeSections.expenses) {
    if (y > 235) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('03. Other Costs & Manager Expenses (Separate Breakdown)', 14, y);
    y += 3;

    const byManager = summarizeExpensesByManager(expenses);
    if (byManager.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['Manager / Owner Paid', 'Role', 'Items', 'Total Paid']],
        body: byManager.map((m) => [
          m.paidByName,
          m.paidByRole === 'boss' ? 'Owner' : 'Manager',
          String(m.count),
          fmt(m.total),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 118, 110], fontSize: 7.5 },
        bodyStyles: { fontSize: 7.5 },
        columnStyles: { 3: { halign: 'right', fontStyle: 'bold' } },
        margin: { left: 14, right: 14 },
      });
      y = (doc as any).lastAutoTable.finalY + 5;
    }

    const sortedExpenses = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Item / Cost', 'Category', 'Paid By', 'Notes', 'Amount']],
      body:
        sortedExpenses.length > 0
          ? sortedExpenses.map((exp) => [
              exp.date,
              exp.title,
              exp.category,
              exp.paidByName,
              exp.notes || '—',
              fmt(exp.amount),
            ])
          : [['—', 'No other costs recorded for this period.', '—', '—', '—', fmt(0)]],
      foot: [['', '', '', '', 'TOTAL OTHER COSTS', fmt(totalOtherCosts)]],
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5 },
      footStyles: { fillColor: [240, 253, 250], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 },
      columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
      margin: { left: 14, right: 14 },
    });

    y = (doc as any).lastAutoTable.finalY + 9;
  }

  // Advances Section
  if (includeSections.advances) {
    const validAdvances = advances
      .filter((a) => empMap.has(a.employeeId))
      .sort((a, b) => b.date.localeCompare(a.date));
    if (y > 235) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('04. Salary Advances Ledger', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Date', 'Employee', 'Reason', 'Status', 'Amount']],
      body:
        validAdvances.length > 0
          ? validAdvances.map((adv) => [
              formatAdvanceDateTime(adv.date, adv.time, adv.createdAt).dateFormatted,
              empMap.get(adv.employeeId)?.name || 'Unknown',
              adv.reason || '—',
              adv.status.toUpperCase(),
              fmt(adv.amount),
            ])
          : [['—', 'No advance requests in this period.', '—', '—', fmt(0)]],
      theme: 'striped',
      headStyles: { fillColor: [71, 85, 105], fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: { 4: { halign: 'right' } },
      margin: { left: 14, right: 14 },
    });

    y = (doc as any).lastAutoTable.finalY + 9;
  }

  // Shift Log Section
  if (includeSections.shifts) {
    const validShifts = attendances
      .filter((a) => empMap.has(a.employeeId))
      .sort((a, b) => b.date.localeCompare(a.date));
    if (y > 235) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('05. Attendance & Shift Log', 14, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Date', 'Employee', 'Clock In', 'Clock Out', 'Shift', 'Hours', 'Late']],
      body:
        validShifts.length > 0
          ? validShifts.map((att) => [
              att.date,
              empMap.get(att.employeeId)?.name || 'Unknown',
              format24hTo12h(att.clockIn),
              format24hTo12h(att.clockOut),
              att.shiftType,
              `${att.hoursWorked}h`,
              att.isLate ? 'Yes' : 'No',
            ])
          : [['—', 'No shifts logged in this period.', '—', '—', '—', '0h', '—']],
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5 },
      margin: { left: 14, right: 14 },
    });
  }

  addPageFooters(doc, company?.name);
  const safeCompany = (company?.name || 'Company').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${safeCompany}_Full_Report_${selectedMonth}.pdf`);
}

export function generateSingleEmployeePdfReport(params: {
  employee: Employee;
  attendances: Attendance[];
  advances: AdvanceRequest[];
  company?: Company;
  periodLabel: string;
  selectedMonth: string;
  currency: PdfCurrencyOptions;
}) {
  const { employee, attendances, advances, company, periodLabel, selectedMonth, currency } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fmt = (val: number) => formatPdfMoney(val, currency);

  const empAtts = attendances
    .filter((a) => a.employeeId === employee.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const empAdvs = advances
    .filter((a) => a.employeeId === employee.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const summary = calculateEmployeeSalary(employee, attendances, advances);

  let y = addDocumentHeader(
    doc,
    `Employee Payroll Report — ${employee.name}`,
    `${employee.designation || (employee.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff')} • ${employee.email}`,
    company,
    periodLabel
  );

  // Employee Summary
  autoTable(doc, {
    startY: y,
    head: [['Metric', 'Value']],
    body: [
      ['Employment Type', employee.employeeType === 'full-time' ? 'Full-Time (Fixed Salary)' : 'Part-Time (Hourly)'],
      ['Scheduled Shift Window', `${format24hTo12h(employee.dutyStartTime || '09:00')} – ${format24hTo12h(employee.dutyEndTime || '18:00')}`],
      ['Paid Hours / Raw Hours', `${summary.totalHours}h / ${summary.rawTotalHours}h`],
      ['Overtime Hours / Pay', `${summary.overtimeHours}h (${fmt(summary.overtimePay)})`],
      ['Night Shifts / Bonus', `${summary.nightShiftsCount} (${fmt(summary.nightBonusTotal)})`],
      ['Gross Salary', fmt(summary.grossSalary)],
      ['Approved Salary Advances', `-${fmt(summary.approvedAdvances)}`],
      ['NET PAYABLE SALARY', fmt(summary.netSalary)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [79, 70, 229], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === 7) {
        hookData.cell.styles.fillColor = [238, 242, 255];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
    margin: { left: 14, right: 14 },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // Shift log
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Shift Attendance History', 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    head: [['Date', 'Clock In', 'Clock Out', 'Shift', 'Raw Hours', 'Late']],
    body:
      empAtts.length > 0
        ? empAtts.map((a) => [
            a.date,
            format24hTo12h(a.clockIn),
            format24hTo12h(a.clockOut),
            a.shiftType,
            `${a.hoursWorked}h`,
            a.isLate ? 'Yes' : 'No',
          ])
        : [['—', 'No shifts logged.', '—', '—', '0h', '—']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    margin: { left: 14, right: 14 },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // Advances
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Salary Advances', 14, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    head: [['Date', 'Reason', 'Status', 'Amount']],
    body:
      empAdvs.length > 0
        ? empAdvs.map((adv) => [
            formatAdvanceDateTime(adv.date, adv.time, adv.createdAt).dateFormatted,
            adv.reason || '—',
            adv.status.toUpperCase(),
            fmt(adv.amount),
          ])
        : [['—', 'No advance requests.', '—', fmt(0)]],
    theme: 'striped',
    headStyles: { fillColor: [71, 85, 105], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 3: { halign: 'right' } },
    margin: { left: 14, right: 14 },
  });

  addPageFooters(doc, company?.name);
  const safeName = employee.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Employee_Report_${safeName}_${selectedMonth}.pdf`);
}
