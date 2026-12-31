import React, { useState, useMemo, useRef } from 'react';
import {
  Download,
  FileText,
  BarChart3,
  PieChart,
  TrendingUp,
  Users,
  User,
  Calendar,
  Clock,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  Award,
  Briefcase,
  Moon,
  Sun,
  Check,
  Filter,
  Coffee,
  Receipt,
} from 'lucide-react';
import { Employee, Attendance, AdvanceRequest, AssignedManager, AssignedBoss, CompanyExpense } from '../types';
import {
  calculateEmployeeSalary,
  calculateFullTimeShiftMetrics,
  calculateShiftBreakAndPaidHours,
  detectAutoAbsences,
  formatCurrency as baseFormatCurrency,
  formatAdvanceDateTime,
} from '../utils';
import {
  generateMasterCompanyPdfReport,
  generateExpensesPdfReport,
  generateSingleEmployeePdfReport,
  summarizeExpensesByManager,
} from '../utils/pdfReportGenerator';

interface ReportsCenterProps {
  employees: Employee[];
  attendances: Attendance[];
  advances: AdvanceRequest[];
  expenses?: CompanyExpense[];
  managers?: AssignedManager[];
  bosses?: AssignedBoss[];
  company?: import('../types').Company;
  currencySymbol?: string;
  currencyCode?: string;
  selectedMonth: string;
  availableMonths: string[];
  onSelectMonth: (month: string) => void;
  initialReportMode?: 'all' | 'single' | 'expenses';
  initialEmployeeId?: string;
  formatMonthDisplay: (monthKey: string) => string;
}

export default function ReportsCenter({
  employees,
  attendances,
  advances,
  expenses = [],
  managers = [],
  bosses = [],
  company,
  currencySymbol,
  currencyCode,
  selectedMonth,
  availableMonths,
  onSelectMonth,
  initialReportMode = 'all',
  initialEmployeeId,
  formatMonthDisplay,
}: ReportsCenterProps) {
  const activeCurrencySymbol = currencySymbol || company?.currencySymbol || '$';
  const activeCurrencyCode = currencyCode || company?.currencyCode || 'USD';
  const formatCurrency = (amount: number) => baseFormatCurrency(amount, activeCurrencySymbol, activeCurrencyCode);
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.isApproved !== false),
    [employees]
  );
  const pendingEmployees = useMemo(
    () => employees.filter((e) => e.isApproved === false),
    [employees]
  );

  const [reportMode, setReportMode] = useState<'all' | 'single' | 'expenses'>(initialReportMode);
  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    initialEmployeeId && activeEmployees.some((e) => e.id === initialEmployeeId)
      ? initialEmployeeId
      : activeEmployees[0]?.id || ''
  );

  const lastInitialEmployeeIdRef = useRef<string | undefined>(initialEmployeeId);
  const lastInitialModeRef = useRef<'all' | 'single' | 'expenses' | undefined>(initialReportMode);

  // Sync when parent passes a new initialEmployeeId or mode
  React.useEffect(() => {
    if (initialReportMode && initialReportMode !== lastInitialModeRef.current) {
      lastInitialModeRef.current = initialReportMode;
      setReportMode(initialReportMode);
    }
  }, [initialReportMode]);

  React.useEffect(() => {
    if (initialEmployeeId && initialEmployeeId !== lastInitialEmployeeIdRef.current) {
      lastInitialEmployeeIdRef.current = initialEmployeeId;
      if (activeEmployees.some((e) => e.id === initialEmployeeId)) {
        setSelectedEmpId(initialEmployeeId);
      }
    }
  }, [initialEmployeeId, activeEmployees]);

  React.useEffect(() => {
    if (!selectedEmpId && activeEmployees.length > 0) {
      setSelectedEmpId(activeEmployees[0].id);
    }
  }, [selectedEmpId, activeEmployees]);

  // Section filters for "All Things" report
  const [includeSections, setIncludeSections] = useState({
    charts: true,
    payroll: true,
    expenses: true,
    directory: true,
    shifts: true,
    advances: true,
    absences: true,
  });

  const [exportFeedback, setExportFeedback] = useState<string>('');
  const printableAreaRef = useRef<HTMLDivElement>(null);

  const triggerFeedback = (msg: string) => {
    setExportFeedback(msg);
    setTimeout(() => setExportFeedback(''), 3500);
  };

  // Filter valid attendances and advances for existing employees
  const existingEmpIds = useMemo(() => new Set(employees.map((e) => e.id)), [employees]);
  const validAttendances = useMemo(
    () => attendances.filter((a) => existingEmpIds.has(a.employeeId)),
    [attendances, existingEmpIds]
  );
  const validAdvances = useMemo(
    () => advances.filter((ad) => existingEmpIds.has(ad.employeeId)),
    [advances, existingEmpIds]
  );

  const periodAttendances = useMemo(() => {
    if (selectedMonth === 'all') return validAttendances;
    return validAttendances.filter((a) => a.date.startsWith(selectedMonth));
  }, [validAttendances, selectedMonth]);

  const periodAdvances = useMemo(() => {
    if (selectedMonth === 'all') return validAdvances;
    return validAdvances.filter((ad) => ad.date.startsWith(selectedMonth));
  }, [validAdvances, selectedMonth]);

  const periodExpenses = useMemo(() => {
    if (selectedMonth === 'all') return expenses;
    return expenses.filter((ex) => ex.date?.startsWith(selectedMonth));
  }, [expenses, selectedMonth]);

  const totalOtherCosts = useMemo(
    () => Math.round(periodExpenses.reduce((sum, ex) => sum + ex.amount, 0) * 100) / 100,
    [periodExpenses]
  );

  const expensesByManager = useMemo(
    () => summarizeExpensesByManager(periodExpenses),
    [periodExpenses]
  );

  const autoAbsences = useMemo(
    () => detectAutoAbsences(employees, attendances, '2026-07-12'),
    [employees, attendances]
  );

  // Compute summaries for all active employees
  const employeeReportRows = useMemo(() => {
    return activeEmployees.map((emp) => {
      const summary = calculateEmployeeSalary(emp, periodAttendances, periodAdvances);
      const empShifts = periodAttendances
        .filter((a) => a.employeeId === emp.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const empAdvances = periodAdvances
        .filter((ad) => ad.employeeId === emp.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const lateCount = empShifts.filter((s) => s.isLate).length;
      const dayShiftsCount = empShifts.filter(
        (s) => (s.shiftType || '').toLowerCase() !== 'night'
      ).length;
      const regularHours = Math.max(
        0,
        Math.round((summary.totalHours - summary.overtimeHours) * 100) / 100
      );
      const regularPay =
        emp.employeeType === 'full-time'
          ? emp.fixedSalary || 0
          : Math.round(regularHours * emp.hourlyRate * 100) / 100;

      return {
        employee: emp,
        summary,
        shifts: empShifts,
        advances: empAdvances,
        lateCount,
        dayShiftsCount,
        regularHours,
        regularPay,
      };
    });
  }, [activeEmployees, periodAttendances, periodAdvances]);

  // Company-wide totals
  const companyTotals = useMemo(() => {
    let gross = 0;
    let net = 0;
    let approvedAdvances = 0;
    let pendingAdvancesAmt = 0;
    let totalHours = 0;
    let regularHours = 0;
    let overtimeHours = 0;
    let overtimePay = 0;
    let nightBonusTotal = 0;
    let baseRegularPay = 0;
    let totalShifts = periodAttendances.length;
    let nightShifts = 0;
    let dayShifts = 0;
    let lateShifts = 0;
    let manualAbsences = 0;

    employeeReportRows.forEach((row) => {
      gross += row.summary.grossSalary;
      net += row.summary.netSalary;
      approvedAdvances += row.summary.approvedAdvances;
      totalHours += row.summary.totalHours;
      regularHours += row.regularHours;
      overtimeHours += row.summary.overtimeHours;
      overtimePay += row.summary.overtimePay;
      nightBonusTotal += row.summary.nightBonusTotal;
      baseRegularPay += row.regularPay;
      nightShifts += row.summary.nightShiftsCount;
      dayShifts += row.dayShiftsCount;
      lateShifts += row.lateCount;
      manualAbsences += row.employee.unauthorizedAbsences?.length || 0;
    });

    periodAdvances
      .filter((a) => a.status === 'pending')
      .forEach((a) => {
        pendingAdvancesAmt += a.amount;
      });

    return {
      gross: Math.round(gross * 100) / 100,
      net: Math.round(net * 100) / 100,
      approvedAdvances: Math.round(approvedAdvances * 100) / 100,
      pendingAdvancesAmt: Math.round(pendingAdvancesAmt * 100) / 100,
      totalHours: Math.round(totalHours * 100) / 100,
      regularHours: Math.round(regularHours * 100) / 100,
      overtimeHours: Math.round(overtimeHours * 100) / 100,
      overtimePay: Math.round(overtimePay * 100) / 100,
      nightBonusTotal: Math.round(nightBonusTotal * 100) / 100,
      baseRegularPay: Math.round(baseRegularPay * 100) / 100,
      totalShifts,
      nightShifts,
      dayShifts,
      lateShifts,
      onTimeShifts: Math.max(0, totalShifts - lateShifts),
      manualAbsences,
      autoAbsencesCount: autoAbsences.length,
    };
  }, [employeeReportRows, periodAttendances, periodAdvances, autoAbsences]);

  // Focused Single Employee Data
  const targetEmployeeRow = useMemo(() => {
    return (
      employeeReportRows.find((r) => r.employee.id === selectedEmpId) ||
      employeeReportRows[0] ||
      null
    );
  }, [employeeReportRows, selectedEmpId]);

  // Detailed shift metrics for single employee
  const singleEmployeeDetailedShifts = useMemo(() => {
    if (!targetEmployeeRow) return [];
    const emp = targetEmployeeRow.employee;
    let runningHours = 0;
    let runningEarnings = emp.employeeType === 'full-time' ? emp.fixedSalary || 0 : 0;

    return targetEmployeeRow.shifts.map((att) => {
      const metrics = calculateFullTimeShiftMetrics(att, emp);
      const breakInfo =
        emp.employeeType === 'part-time'
          ? calculateShiftBreakAndPaidHours(att.clockIn, att.clockOut, emp, att.breakTaken)
          : null;
      const effectivePaidHours = breakInfo ? breakInfo.paidHours : att.hoursWorked;
      const regHours = Math.max(
        0,
        Math.round((effectivePaidHours - metrics.overtimeHours) * 100) / 100
      );
      const shiftEarned =
        emp.employeeType === 'full-time'
          ? metrics.totalAdditionalPay
          : Math.round(
              (effectivePaidHours * emp.hourlyRate +
                ((att.shiftType || '').toLowerCase() === 'night' ? emp.nightBonus : 0)) *
                100
            ) / 100;

      runningHours = Math.round((runningHours + effectivePaidHours) * 100) / 100;
      runningEarnings = Math.round((runningEarnings + shiftEarned) * 100) / 100;

      return {
        attendance: att,
        metrics,
        breakInfo,
        effectivePaidHours,
        regHours,
        shiftEarned,
        cumulativeHours: runningHours,
        cumulativeEarnings: runningEarnings,
      };
    });
  }, [targetEmployeeRow]);

  // Scheduled daily hours helper for reference line
  const scheduledDailyHours = useMemo(() => {
    if (!targetEmployeeRow) return 9;
    const emp = targetEmployeeRow.employee;
    const [sH, sM] = (emp.dutyStartTime || '09:00').split(':').map(Number);
    const [eH, eM] = (emp.dutyEndTime || '18:00').split(':').map(Number);
    if (isNaN(sH) || isNaN(eH)) return 9;
    let diff = eH + (eM || 0) / 60 - (sH + (sM || 0) / 60);
    if (diff <= 0) diff += 24;
    return Math.round(diff * 10) / 10;
  }, [targetEmployeeRow]);

  // Single PDF Export Handler (PDF format only)
  const handleDownloadPdf = () => {
    const currencyOpts = {
      currencySymbol: activeCurrencySymbol,
      currencyCode: activeCurrencyCode,
    };
    const periodLabel = formatMonthDisplay(selectedMonth);

    if (reportMode === 'expenses') {
      generateExpensesPdfReport({
        expenses: periodExpenses,
        company,
        periodLabel,
        selectedMonth,
        currency: currencyOpts,
        totalPayrollCost: companyTotals.net,
      });
      triggerFeedback('Downloaded Other Costs PDF report.');
      return;
    }

    if (reportMode === 'single') {
      const targetEmp = targetEmployeeRow?.employee;
      if (!targetEmp) {
        triggerFeedback('Select an employee to export a PDF report.');
        return;
      }
      generateSingleEmployeePdfReport({
        employee: targetEmp,
        attendances: periodAttendances,
        advances: periodAdvances,
        company,
        periodLabel,
        selectedMonth,
        currency: currencyOpts,
      });
      triggerFeedback(`Downloaded PDF report for ${targetEmp.name}.`);
      return;
    }

    generateMasterCompanyPdfReport({
      company,
      employees,
      attendances: periodAttendances,
      advances: periodAdvances,
      expenses: periodExpenses,
      periodLabel,
      selectedMonth,
      currency: currencyOpts,
      includeSections: {
        payroll: includeSections.payroll,
        shifts: includeSections.shifts,
        advances: includeSections.advances,
        expenses: includeSections.expenses,
        absences: includeSections.absences,
      },
    });
    triggerFeedback('Downloaded complete company PDF report.');
  };


  return (
    <div className="space-y-6" id="reports-center-wrapper">
      {/* Top Action & Configuration Bar (Hidden when printing) */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Reports & Graphical Analytics Center
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {formatMonthDisplay(selectedMonth)}
              </span>
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 mt-1">
              Download Complete PDF Reports
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Export clean PDF reports for all company operations, Other Costs & manager expenses, or a single employee.
            </p>
          </div>

          {/* PDF-Only Download Action */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              id="btn-download-pdf-report"
              onClick={handleDownloadPdf}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-indigo-400" />
              <span>Download PDF Report</span>
            </button>
          </div>
        </div>

        {exportFeedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{exportFeedback}</span>
          </div>
        )}

        {/* Mode Switcher: All Things vs Single Employee + Period Selector */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          {/* Report Type Segmented Control */}
          <div className="md:col-span-5">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
              Report Scope
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                id="mode-all-things-report"
                onClick={() => setReportMode('all')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  reportMode === 'all'
                    ? 'bg-white text-indigo-950 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-indigo-600" />
                <span>Full Report</span>
              </button>
              <button
                type="button"
                id="mode-expenses-report"
                onClick={() => setReportMode('expenses')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  reportMode === 'expenses'
                    ? 'bg-white text-teal-950 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5 text-teal-600" />
                <span>Other Costs</span>
              </button>
              <button
                type="button"
                id="mode-single-employee-report"
                onClick={() => setReportMode('single')}
                className={`py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  reportMode === 'single'
                    ? 'bg-white text-indigo-950 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-3.5 h-3.5 text-emerald-600" />
                <span>Employee</span>
              </button>
            </div>
          </div>

          {/* Employee Selector (when Single Employee mode is active) OR Section Filter (when All Things mode is active) */}
          {reportMode === 'single' ? (
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                Select Employee for PDF Report
              </label>
              <select
                id="report-employee-selector"
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} —{' '}
                    {emp.designation ||
                      (emp.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff')}{' '}
                    ({emp.employeeType === 'full-time' ? 'Full-Time' : 'Part-Time'})
                  </option>
                ))}
              </select>
            </div>
          ) : reportMode === 'expenses' ? (
            <div className="md:col-span-4">
              <div className="px-3.5 py-2.5 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-900 font-bold flex items-center justify-between gap-2">
                <span>Other Costs ({periodExpenses.length} items)</span>
                <span className="font-black">{formatCurrency(totalOtherCosts)}</span>
              </div>
            </div>
          ) : (
            <div className="md:col-span-4">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                Included Report Modules (All Things)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'charts', label: 'Charts' },
                    { key: 'payroll', label: 'Payroll' },
                    { key: 'expenses', label: 'Other Costs' },
                    { key: 'directory', label: 'Directory' },
                    { key: 'shifts', label: 'Shifts' },
                    { key: 'advances', label: 'Advances' },
                    { key: 'absences', label: 'Absences' },
                  ] as const
                ).map((item) => {
                  const active = includeSections[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() =>
                        setIncludeSections((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 text-indigo-600" />}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Month / Period Selector */}
          <div className="md:col-span-3">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
              Reporting Period
            </label>
            <select
              id="report-period-selector"
              value={selectedMonth}
              onChange={(e) => onSelectMonth(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthDisplay(m)}
                </option>
              ))}
              <option value="all">All Months (Cumulative)</option>
            </select>
          </div>
        </div>

        {/* Quick Employee Switcher Bar when in Single Employee Mode */}
        {reportMode === 'single' && activeEmployees.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
              Quick Select:
            </span>
            {activeEmployees.map((emp) => {
              const isSelected = emp.id === targetEmployeeRow?.employee.id;
              return (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => setSelectedEmpId(emp.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 border ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{emp.name}</span>
                  <span
                    className={`text-[10px] font-medium ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    ·{' '}
                    {emp.designation ||
                      (emp.employeeType === 'full-time' ? 'Full-Time' : 'Part-Time')}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* =====================================================================
          PRINTABLE & DOWNLOADABLE REPORT CANVAS
         ===================================================================== */}
      <div
        ref={printableAreaRef}
        id="printable-report-area"
        className="space-y-6 print:space-y-4"
      >
        {/* Official Report Document Header */}
        <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider">
              <BarChart3 className="w-4 h-4" />
              <span>
                {reportMode === 'single'
                  ? 'Official Single Employee Audit & Graphical Report'
                  : reportMode === 'expenses'
                  ? 'Official Other Costs & Manager Expenses Report'
                  : 'Official Organization Master Report — All Operations & Payroll'}
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight mt-1">
              {reportMode === 'single' && targetEmployeeRow
                ? `${targetEmployeeRow.employee.name} (${
                    targetEmployeeRow.employee.designation ||
                    (targetEmployeeRow.employee.employeeType === 'full-time'
                      ? 'Full-Time Staff'
                      : 'Part-Time Staff')
                  })`
                : reportMode === 'expenses'
                ? 'Company Expenses & Paid-By Manager Ledger'
                : 'Complete Operations, Attendance, Overtime & Payroll Report'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mt-1.5">
              <span>Period: {formatMonthDisplay(selectedMonth)}</span>
              <span aria-hidden="true">·</span>
              <span>Generated: {new Date().toLocaleDateString()}</span>
              {reportMode === 'single' && targetEmployeeRow && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Type:{' '}
                    {targetEmployeeRow.employee.employeeType === 'full-time'
                      ? 'Full-Time (Fixed Salary + OT)'
                      : 'Part-Time (Hourly + Fixed OT Window)'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Fixed Attendance / OT Window:{' '}
                    {targetEmployeeRow.employee.dutyStartTime || '09:00'} –{' '}
                    {targetEmployeeRow.employee.dutyEndTime || '18:00'}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700 px-4 py-3 rounded-xl text-left sm:text-right shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              {reportMode === 'single'
                ? 'Employee Net Payable'
                : reportMode === 'expenses'
                ? 'Total Other Costs'
                : 'Total Company Cost (Payroll + Other)'}
            </span>
            <span className="text-2xl font-black font-mono tabular-nums text-emerald-400">
              {reportMode === 'single' && targetEmployeeRow
                ? formatCurrency(targetEmployeeRow.summary.netSalary)
                : reportMode === 'expenses'
                ? formatCurrency(totalOtherCosts)
                : formatCurrency(companyTotals.net + totalOtherCosts)}
            </span>
            <span className="text-[11px] text-slate-400 block font-mono tabular-nums">
              {reportMode === 'single' && targetEmployeeRow
                ? `Gross: ${activeCurrencySymbol}${targetEmployeeRow.summary.grossSalary} · Adv: -${activeCurrencySymbol}${targetEmployeeRow.summary.approvedAdvances}`
                : reportMode === 'expenses'
                ? `Payroll: ${formatCurrency(companyTotals.net)} · Combined: ${formatCurrency(companyTotals.net + totalOtherCosts)}`
                : `Payroll: ${formatCurrency(companyTotals.net)} · Other: ${formatCurrency(totalOtherCosts)}`}
            </span>
          </div>
        </div>

        {/* ===================================================================
            SINGLE EMPLOYEE REPORT WITH GRAPHICAL CHARTS
           =================================================================== */}
        {reportMode === 'single' && targetEmployeeRow && (
          <div className="space-y-6" id="single-employee-report-content">
            {/* Employee Profile & Designation Metadata Strip */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
                    Employee Profile & Compensation Terms
                  </span>
                  <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                    {targetEmployeeRow.employee.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-1">
                    <span className="font-bold text-slate-900">
                      Designation:{' '}
                      {targetEmployeeRow.employee.designation ||
                        (targetEmployeeRow.employee.employeeType === 'full-time'
                          ? 'Full-Time Staff'
                          : 'Part-Time Staff')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Status:{' '}
                      {targetEmployeeRow.employee.status === 'suspended'
                        ? 'Suspended'
                        : 'Running (Active)'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Email: {targetEmployeeRow.employee.email}</span>
                    <span aria-hidden="true">·</span>
                    <span>ID: {targetEmployeeRow.employee.id}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs bg-slate-50 px-4 py-3 rounded-xl border border-slate-200 font-mono tabular-nums">
                  {targetEmployeeRow.employee.employeeType === 'full-time' ? (
                    <div>
                      <span className="text-slate-400 block text-[10px] font-sans font-bold uppercase">
                        Fixed Base Salary
                      </span>
                      <span className="font-extrabold text-slate-900 text-sm">
                        ${targetEmployeeRow.employee.fixedSalary || 0}/mo
                      </span>
                    </div>
                  ) : (
                    <div>
                      <span className="text-slate-400 block text-[10px] font-sans font-bold uppercase">
                        Hourly Wage Rate
                      </span>
                      <span className="font-extrabold text-slate-900 text-sm">
                        ${targetEmployeeRow.employee.hourlyRate}/hr
                      </span>
                    </div>
                  )}
                  <div className="h-7 w-px bg-slate-200" />
                  <div>
                    <span className="text-slate-400 block text-[10px] font-sans font-bold uppercase">
                      {targetEmployeeRow.employee.employeeType === 'full-time'
                        ? 'Duty Hours'
                        : 'Fixed Time (For OT Only)'}
                    </span>
                    <span className="font-extrabold text-indigo-700 text-sm">
                      {targetEmployeeRow.employee.dutyStartTime || '09:00'} –{' '}
                      {targetEmployeeRow.employee.dutyEndTime || '18:00'}
                    </span>
                  </div>
                  <div className="h-7 w-px bg-slate-200" />
                  <div>
                    <span className="text-slate-400 block text-[10px] font-sans font-bold uppercase">
                      OT Rate & Night Bonus
                    </span>
                    <span className="font-extrabold text-slate-900 text-sm">
                      ${targetEmployeeRow.employee.hourlyRate}/hr · +$
                      {targetEmployeeRow.employee.nightBonus} Night
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 KPI Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Total Hours Logged
                  </span>
                  <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
                    {targetEmployeeRow.summary.totalHours} hrs
                  </div>
                  <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                    Regular: {targetEmployeeRow.regularHours}h · OT: +
                    {targetEmployeeRow.summary.overtimeHours}h
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200">
                  <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                    Overtime & Night Bonus
                  </span>
                  <div className="text-2xl font-black text-emerald-900 font-mono tabular-nums mt-1">
                    +$
                    {Math.round(
                      (targetEmployeeRow.summary.overtimePay +
                        targetEmployeeRow.summary.nightBonusTotal) *
                        100
                    ) / 100}
                  </div>
                  <div className="text-xs text-emerald-800 mt-1 font-mono tabular-nums">
                    OT Pay: +{activeCurrencySymbol}{targetEmployeeRow.summary.overtimePay} · Night: +{activeCurrencySymbol}
                    {targetEmployeeRow.summary.nightBonusTotal} (
                    {targetEmployeeRow.summary.nightShiftsCount})
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200">
                  <span className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider block">
                    Gross vs. Advances
                  </span>
                  <div className="text-2xl font-black text-indigo-950 font-mono tabular-nums mt-1">
                    {activeCurrencySymbol}{targetEmployeeRow.summary.grossSalary}
                  </div>
                  <div className="text-xs text-indigo-800 mt-1 font-mono tabular-nums">
                    Approved Advances: -{activeCurrencySymbol}{targetEmployeeRow.summary.approvedAdvances}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200">
                  <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider block">
                    Attendance & Punctuality
                  </span>
                  <div className="text-2xl font-black text-amber-950 font-mono tabular-nums mt-1">
                    {targetEmployeeRow.shifts.length} Shifts
                  </div>
                  <div className="text-xs text-amber-900 mt-1 font-mono tabular-nums">
                    {targetEmployeeRow.lateCount} Late ·{' '}
                    {targetEmployeeRow.employee.unauthorizedAbsences?.length || 0} Absences
                  </div>
                </div>
              </div>
            </div>

            {/* GRAPHICAL CHARTS GRID FOR SINGLE EMPLOYEE */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* CHART 1: Shift-by-Shift Hours & Overtime Graphical Bar Chart */}
              <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between">
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block">
                        Graphical Chart 01 · Daily Shift Performance
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900">
                        Daily Regular Hours vs. Overtime Hours Worked
                      </h4>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" />
                        Regular Hours
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
                        Overtime Hours
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-dashed border-amber-500 inline-block" />
                        Fixed Window ({scheduledDailyHours}h)
                      </span>
                    </div>
                  </div>

                  {singleEmployeeDetailedShifts.length === 0 ? (
                    <div className="h-64 flex flex-col items-center justify-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400 text-xs">
                      <BarChart3 className="w-8 h-8 mb-2 text-slate-300" />
                      <span>No shift logs recorded for {formatMonthDisplay(selectedMonth)}.</span>
                    </div>
                  ) : (
                    <div className="w-full overflow-x-auto">
                      {(() => {
                        const data = singleEmployeeDetailedShifts.slice(-14);
                        const maxHours = Math.max(
                          12,
                          scheduledDailyHours + 2,
                          ...data.map((d) => d.attendance.hoursWorked)
                        );
                        const svgWidth = 620;
                        const svgHeight = 250;
                        const padLeft = 42;
                        const padRight = 20;
                        const padTop = 24;
                        const padBottom = 42;
                        const plotW = svgWidth - padLeft - padRight;
                        const plotH = svgHeight - padTop - padBottom;
                        const slotW = plotW / data.length;
                        const barW = Math.min(34, Math.max(14, slotW * 0.62));
                        const refY = padTop + plotH - (scheduledDailyHours / maxHours) * plotH;

                        return (
                          <svg
                            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                            className="w-full h-auto min-w-[480px]"
                            role="img"
                            aria-label="Daily Regular and Overtime Hours Bar Chart"
                          >
                            {/* Horizontal Y-Axis Grid Lines */}
                            {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                              const y = padTop + plotH - ratio * plotH;
                              const labelVal = Math.round(ratio * maxHours * 10) / 10;
                              return (
                                <g key={idx}>
                                  <line
                                    x1={padLeft}
                                    y1={y}
                                    x2={svgWidth - padRight}
                                    y2={y}
                                    stroke="#e2e8f0"
                                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                                  />
                                  <text
                                    x={padLeft - 8}
                                    y={y + 4}
                                    textAnchor="end"
                                    className="fill-slate-400 text-[10px] font-mono"
                                  >
                                    {labelVal}h
                                  </text>
                                </g>
                              );
                            })}

                            {/* Scheduled Fixed Window Reference Line */}
                            <line
                              x1={padLeft}
                              y1={refY}
                              x2={svgWidth - padRight}
                              y2={refY}
                              stroke="#f59e0b"
                              strokeWidth="1.5"
                              strokeDasharray="5 4"
                            />

                            {/* Stacked Bars per Shift */}
                            {data.map((item, idx) => {
                              const x = padLeft + idx * slotW + (slotW - barW) / 2;
                              const regH = (item.regHours / maxHours) * plotH;
                              const otH = (item.metrics.overtimeHours / maxHours) * plotH;
                              const regY = padTop + plotH - regH;
                              const otY = regY - otH;

                              return (
                                <g key={item.attendance.id}>
                                  {/* Regular Hours Bar */}
                                  <rect
                                    x={x}
                                    y={regY}
                                    width={barW}
                                    height={Math.max(0, regH)}
                                    rx={3}
                                    fill="#4f46e5"
                                  />
                                  {/* Overtime Hours Bar */}
                                  {otH > 0 && (
                                    <rect
                                      x={x}
                                      y={otY}
                                      width={barW}
                                      height={Math.max(0, otH)}
                                      rx={3}
                                      fill="#10b981"
                                    />
                                  )}
                                  {/* Total Hours Top Label */}
                                  <text
                                    x={x + barW / 2}
                                    y={Math.min(regY, otY) - 6}
                                    textAnchor="middle"
                                    className="fill-slate-800 text-[10px] font-bold font-mono"
                                  >
                                    {item.attendance.hoursWorked}h
                                  </text>
                                  {/* Late Indicator Dot */}
                                  {item.attendance.isLate && (
                                    <circle
                                      cx={x + barW / 2}
                                      cy={padTop + plotH + 10}
                                      r={3}
                                      fill="#e11d48"
                                    />
                                  )}
                                  {/* Date X-Axis Label */}
                                  <text
                                    x={x + barW / 2}
                                    y={padTop + plotH + 24}
                                    textAnchor="middle"
                                    className="fill-slate-500 text-[10px] font-mono"
                                  >
                                    {item.attendance.date.slice(5)}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        );
                      })()}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500">
                  <span>
                    Fixed Attendance Window:{' '}
                    <strong className="text-slate-800 font-mono">
                      {targetEmployeeRow.employee.dutyStartTime || '09:00'} –{' '}
                      {targetEmployeeRow.employee.dutyEndTime || '18:00'}
                    </strong>{' '}
                    ({targetEmployeeRow.employee.employeeType === 'part-time'
                      ? 'Used strictly for Overtime calculation'
                      : 'Full-Time Duty Schedule'})
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    Total Overtime: +{targetEmployeeRow.summary.overtimeHours} hrs (+$
                    {targetEmployeeRow.summary.overtimePay})
                  </span>
                </div>
              </div>

              {/* CHART 2: Earnings & Deductions Donut + Horizontal Breakdown Chart */}
              <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between">
                <div>
                  <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block">
                    Graphical Chart 02 · Financial Composition
                  </span>
                  <h4 className="text-base font-extrabold text-slate-900 mb-4">
                    Compensation & Deductions Breakdown
                  </h4>

                  {(() => {
                    const basePay = targetEmployeeRow.regularPay;
                    const otPay = targetEmployeeRow.summary.overtimePay;
                    const nightPay = targetEmployeeRow.summary.nightBonusTotal;
                    const advDed = targetEmployeeRow.summary.approvedAdvances;
                    const totalPie = Math.max(1, basePay + otPay + nightPay + advDed);

                    const slices = [
                      {
                        label:
                          targetEmployeeRow.employee.employeeType === 'full-time'
                            ? 'Fixed Base Salary'
                            : 'Regular Hourly Pay',
                        value: basePay,
                        color: '#4f46e5',
                      },
                      { label: 'Overtime Pay', value: otPay, color: '#10b981' },
                      { label: 'Night Shift Bonus', value: nightPay, color: '#8b5cf6' },
                      { label: 'Salary Advances', value: advDed, color: '#f43f5e' },
                    ];

                    const radius = 54;
                    const circumference = 2 * Math.PI * radius;
                    let accumulatedPercent = 0;

                    return (
                      <div className="space-y-5">
                        <div className="flex items-center gap-6">
                          <div className="relative w-36 h-36 shrink-0">
                            <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                              <circle
                                cx="70"
                                cy="70"
                                r={radius}
                                fill="transparent"
                                stroke="#f1f5f9"
                                strokeWidth="18"
                              />
                              {slices.map((s, idx) => {
                                const pct = s.value / totalPie;
                                const strokeDasharray = `${pct * circumference} ${circumference}`;
                                const strokeDashoffset = -accumulatedPercent * circumference;
                                accumulatedPercent += pct;
                                if (s.value <= 0) return null;
                                return (
                                  <circle
                                    key={idx}
                                    cx="70"
                                    cy="70"
                                    r={radius}
                                    fill="transparent"
                                    stroke={s.color}
                                    strokeWidth="18"
                                    strokeDasharray={strokeDasharray}
                                    strokeDashoffset={strokeDashoffset}
                                  />
                                );
                              })}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                              <span className="text-[10px] font-bold uppercase text-slate-400">
                                Gross Pay
                              </span>
                              <span className="text-sm font-black text-slate-900 font-mono tabular-nums">
                                ${targetEmployeeRow.summary.grossSalary}
                              </span>
                            </div>
                          </div>

                          <div className="flex-1 space-y-2.5 text-xs">
                            {slices.map((s, idx) => {
                              const pct = Math.round((s.value / totalPie) * 100);
                              return (
                                <div key={idx} className="space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                                      <span
                                        className="w-2.5 h-2.5 rounded-xs inline-block"
                                        style={{ backgroundColor: s.color }}
                                      />
                                      {s.label}
                                    </span>
                                    <span className="font-bold text-slate-900 font-mono tabular-nums">
                                      ${s.value.toFixed(2)} ({pct}%)
                                    </span>
                                  </div>
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${Math.max(2, pct)}%`,
                                        backgroundColor: s.color,
                                      }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Punctuality & Shift Mix Mini Gauges */}
                        <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-2.5 text-center">
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              On-Time Rate
                            </span>
                            <span className="text-sm font-black text-emerald-700 font-mono tabular-nums">
                              {targetEmployeeRow.shifts.length > 0
                                ? `${Math.round(
                                    ((targetEmployeeRow.shifts.length -
                                      targetEmployeeRow.lateCount) /
                                      targetEmployeeRow.shifts.length) *
                                      100
                                  )}%`
                                : '100%'}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              Day / Night Mix
                            </span>
                            <span className="text-sm font-black text-slate-900 font-mono tabular-nums">
                              {targetEmployeeRow.dayShiftsCount}D /{' '}
                              {targetEmployeeRow.summary.nightShiftsCount}N
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">
                              Net Balance
                            </span>
                            <span className="text-sm font-black text-indigo-700 font-mono tabular-nums">
                              {formatCurrency(targetEmployeeRow.summary.netSalary)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* CHART 3: Cumulative Earnings & Hours Progression Curve */}
            {singleEmployeeDetailedShifts.length > 1 && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block">
                      Graphical Chart 03 · Cumulative Trajectory
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900">
                      Cumulative Earnings & Hours Progression Across Shifts
                    </h4>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    Final Cumulative Gross: {activeCurrencySymbol}{targetEmployeeRow.summary.grossSalary} · Total Hours:{' '}
                    {targetEmployeeRow.summary.totalHours}h
                  </span>
                </div>

                {(() => {
                  const pts = singleEmployeeDetailedShifts;
                  const maxEarn = Math.max(100, ...pts.map((p) => p.cumulativeEarnings));
                  const svgW = 900;
                  const svgH = 180;
                  const padL = 55;
                  const padR = 30;
                  const padT = 20;
                  const padB = 34;
                  const pW = svgW - padL - padR;
                  const pH = svgH - padT - padB;

                  const coords = pts.map((p, idx) => {
                    const x = padL + (idx / Math.max(1, pts.length - 1)) * pW;
                    const y = padT + pH - (p.cumulativeEarnings / maxEarn) * pH;
                    return { x, y, item: p };
                  });

                  const linePath = coords
                    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                    .join(' ');
                  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${
                    padT + pH
                  } L ${coords[0].x} ${padT + pH} Z`;

                  return (
                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="w-full h-auto min-w-[540px]"
                        role="img"
                        aria-label="Cumulative Earnings Line Chart"
                      >
                        {[0, 0.5, 1].map((r, i) => {
                          const y = padT + pH - r * pH;
                          return (
                            <g key={i}>
                              <line
                                x1={padL}
                                y1={y}
                                x2={svgW - padR}
                                y2={y}
                                stroke="#f1f5f9"
                              />
                              <text
                                x={padL - 8}
                                y={y + 4}
                                textAnchor="end"
                                className="fill-slate-400 text-[10px] font-mono"
                              >
                                ${Math.round(r * maxEarn)}
                              </text>
                            </g>
                          );
                        })}
                        <path d={areaPath} fill="rgba(79, 70, 229, 0.1)" />
                        <path d={linePath} fill="none" stroke="#4f46e5" strokeWidth="2.5" />
                        {coords.map((c, idx) => (
                          <g key={idx}>
                            <circle
                              cx={c.x}
                              cy={c.y}
                              r={4}
                              fill="#ffffff"
                              stroke="#4f46e5"
                              strokeWidth="2.5"
                            />
                            <text
                              x={c.x}
                              y={c.y - 8}
                              textAnchor="middle"
                              className="fill-slate-800 text-[9px] font-bold font-mono"
                            >
                              ${c.item.cumulativeEarnings}
                            </text>
                            <text
                              x={c.x}
                              y={padT + pH + 18}
                              textAnchor="middle"
                              className="fill-slate-500 text-[9px] font-mono"
                            >
                              {c.item.attendance.date.slice(5)}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Single Employee Shift Attendance Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Complete Shift Attendance & Overtime Breakdown ({targetEmployeeRow.employee.name})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Chronological log of all clocked shifts, regular hours, and overtime calculated from fixed schedule ({targetEmployeeRow.employee.dutyStartTime || '09:00'} – {targetEmployeeRow.employee.dutyEndTime || '18:00'}).
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-600">
                  {singleEmployeeDetailedShifts.length} Shift(s)
                </span>
              </div>

              {singleEmployeeDetailedShifts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No shifts logged for this employee in {formatMonthDisplay(selectedMonth)}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Shift Type</th>
                        <th className="py-3 px-4">Clock In – Out</th>
                        <th className="py-3 px-4 text-right">Regular Hrs</th>
                        <th className="py-3 px-4 text-right">Overtime Hrs</th>
                        <th className="py-3 px-4 text-right">Total Hrs</th>
                        <th className="py-3 px-4 text-right">Overtime Pay</th>
                        <th className="py-3 px-4 text-right">Punctuality</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {singleEmployeeDetailedShifts.map(({ attendance: att, metrics, regHours, breakInfo, effectivePaidHours }) => (
                        <tr key={att.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4 font-bold text-slate-900">{att.date}</td>
                          <td className="py-3 px-4 font-sans font-semibold text-slate-700 capitalize">
                            {att.shiftType} Shift
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {att.clockIn} – {att.clockOut}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700">{regHours}h</td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-700">
                            {metrics.overtimeHours > 0 ? `+${metrics.overtimeHours}h` : '0h'}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            {breakInfo?.breakApplied ? (
                              <div>
                                <span>{effectivePaidHours}h paid</span>
                                <span className="text-[10px] text-amber-800 font-semibold block">
                                  (-{breakInfo.breakDeductedHours}h break)
                                </span>
                              </div>
                            ) : (
                              `${att.hoursWorked}h`
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-700">
                            +{activeCurrencySymbol}{metrics.overtimePay.toFixed(2)}
                          </td>
                          <td className="py-3 px-4 text-right font-sans">
                            {att.isLate ? (
                              <span className="text-rose-600 font-bold">Late Arrival</span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">On Time</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Single Employee Advances & Absences Dual Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-900 text-sm">
                    Salary Advance Requests ({targetEmployeeRow.advances.length})
                  </h4>
                  <span className="text-xs font-mono font-bold text-rose-600">
                    Approved: -{activeCurrencySymbol}{targetEmployeeRow.summary.approvedAdvances}
                  </span>
                </div>
                {targetEmployeeRow.advances.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No advance requests submitted in this period.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-4">Date & Time</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                        <th className="py-2.5 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {targetEmployeeRow.advances.map((adv) => {
                        const { dateFormatted, timeFormatted } = formatAdvanceDateTime(
                          adv.date,
                          adv.time,
                          adv.createdAt
                        );
                        return (
                          <tr key={adv.id}>
                            <td className="py-2.5 px-4 text-slate-700">
                              {dateFormatted} · {timeFormatted}
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                              <div>${adv.amount.toFixed(2)}</div>
                              {adv.reason && (
                                <div className="text-[10px] font-normal text-slate-500 italic mt-0.5 font-sans">
                                  “{adv.reason}”
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right font-sans font-bold capitalize">
                              <span
                                className={
                                  adv.status === 'approved'
                                    ? 'text-emerald-700'
                                    : adv.status === 'rejected'
                                    ? 'text-rose-600'
                                    : 'text-amber-700'
                                }
                              >
                                {adv.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h4 className="font-extrabold text-slate-900 text-sm border-b border-slate-100 pb-2.5">
                  Unauthorized Absences & Official Notices
                </h4>
                <div>
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Logged Unauthorized Absence Dates (
                    {targetEmployeeRow.employee.unauthorizedAbsences?.length || 0})
                  </span>
                  {(targetEmployeeRow.employee.unauthorizedAbsences?.length || 0) === 0 ? (
                    <p className="text-xs text-emerald-700 font-semibold">
                      Zero unauthorized absences on record.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2 font-mono text-xs text-rose-700">
                      {targetEmployeeRow.employee.unauthorizedAbsences.map((d) => (
                        <span
                          key={d}
                          className="underline decoration-rose-300 font-bold"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Manager Warnings / Notices ({targetEmployeeRow.employee.warnings?.length || 0})
                  </span>
                  {(targetEmployeeRow.employee.warnings?.length || 0) === 0 ? (
                    <p className="text-xs text-slate-400">No manager warnings issued.</p>
                  ) : (
                    <ul className="space-y-1 text-xs text-slate-700 list-disc list-inside">
                      {targetEmployeeRow.employee.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            ALL THINGS MASTER REPORT (COMPANY-WIDE + GRAPHICAL CHARTS)
           =================================================================== */}
        {reportMode === 'all' && (
          <div className="space-y-6" id="all-things-master-report-content">
            {/* Master Executive KPI Summary Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Company Net Payroll Liability
                </span>
                <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
                  {formatCurrency(companyTotals.net)}
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  Gross: {activeCurrencySymbol}{companyTotals.gross} · Advances: -{activeCurrencySymbol}{companyTotals.approvedAdvances}
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Total Hours & Overtime
                </span>
                <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums mt-1">
                  {companyTotals.totalHours} hrs
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  Regular: {companyTotals.regularHours}h · OT: +{companyTotals.overtimeHours}h ($
                  {companyTotals.overtimePay})
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Personnel & Shift Volume
                </span>
                <div className="text-2xl font-black text-indigo-700 font-mono tabular-nums mt-1">
                  {activeEmployees.length} Staff · {companyTotals.totalShifts} Shifts
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  {companyTotals.dayShifts} Day · {companyTotals.nightShifts} Night (+$
                  {companyTotals.nightBonusTotal})
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Punctuality & Absences Audit
                </span>
                <div className="text-2xl font-black text-rose-600 font-mono tabular-nums mt-1">
                  {companyTotals.lateShifts} Late ·{' '}
                  {companyTotals.manualAbsences + companyTotals.autoAbsencesCount} Absences
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  {companyTotals.manualAbsences} Manual · {companyTotals.autoAbsencesCount} Auto-Detected
                </div>
              </div>
            </div>

            {/* 1. COMPANY-WIDE GRAPHICAL CHARTS */}
            {includeSections.charts && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Chart: Employee Payroll & Overtime Stacked Bar Comparison */}
                <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div>
                      <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block">
                        Master Chart 01 · Staff Earnings & Overtime Comparison
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900">
                        Payroll Breakdown by Employee (Base vs. Overtime vs. Night Bonus)
                      </h4>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                      <span className="flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block" /> Base/Reg
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Overtime
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-xs bg-purple-500 inline-block" /> Night
                      </span>
                    </div>
                  </div>

                  {employeeReportRows.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No active employees to chart.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {(() => {
                        const maxEmpGross = Math.max(
                          100,
                          ...employeeReportRows.map((r) => r.summary.grossSalary)
                        );
                        return employeeReportRows.map((row) => {
                          const emp = row.employee;
                          const sum = row.summary;
                          const regPct = (row.regularPay / maxEmpGross) * 100;
                          const otPct = (sum.overtimePay / maxEmpGross) * 100;
                          const nightPct = (sum.nightBonusTotal / maxEmpGross) * 100;
                          return (
                            <div key={emp.id} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900">{emp.name}</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="text-slate-600 font-medium">
                                    {emp.designation ||
                                      (emp.employeeType === 'full-time'
                                        ? 'Full-Time Staff'
                                        : 'Part-Time Staff')}
                                  </span>
                                </div>
                                <div className="font-mono tabular-nums text-xs">
                                  <span className="text-slate-500">
                                    {sum.totalHours}h (+{sum.overtimeHours}h OT) ·{' '}
                                  </span>
                                  <span className="font-bold text-slate-900">
                                    Gross: {activeCurrencySymbol}{sum.grossSalary}
                                  </span>
                                  <span className="text-slate-400"> / </span>
                                  <span className="font-extrabold text-indigo-700">
                                    Net: {formatCurrency(sum.netSalary)}
                                  </span>
                                </div>
                              </div>
                              <div className="w-full h-3 bg-slate-100 rounded-md overflow-hidden flex">
                                {regPct > 0 && (
                                  <div
                                    className="h-full bg-indigo-600"
                                    style={{ width: `${regPct}%` }}
                                    title={`Base/Regular: $${row.regularPay}`}
                                  />
                                )}
                                {otPct > 0 && (
                                  <div
                                    className="h-full bg-emerald-500"
                                    style={{ width: `${otPct}%` }}
                                    title={`Overtime Pay: $${sum.overtimePay}`}
                                  />
                                )}
                                {nightPct > 0 && (
                                  <div
                                    className="h-full bg-purple-500"
                                    style={{ width: `${nightPct}%` }}
                                    title={`Night Bonus: $${sum.nightBonusTotal}`}
                                  />
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>

                {/* Right Chart: Hours & Overtime Vertical Column Chart */}
                <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block">
                      Master Chart 02 · Workforce Hours & Punctuality
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900 mb-4">
                      Hours Logged & Attendance Distribution
                    </h4>

                    {(() => {
                      const maxH = Math.max(
                        10,
                        ...employeeReportRows.map((r) => r.summary.totalHours)
                      );
                      const svgW = 420;
                      const svgH = 200;
                      const padL = 36;
                      const padR = 16;
                      const padT = 20;
                      const padB = 38;
                      const pW = svgW - padL - padR;
                      const pH = svgH - padT - padB;
                      const slotW = pW / Math.max(1, employeeReportRows.length);
                      const barW = Math.min(32, Math.max(14, slotW * 0.6));

                      return (
                        <svg
                          viewBox={`0 0 ${svgW} ${svgH}`}
                          className="w-full h-auto"
                          role="img"
                          aria-label="Employee Hours Column Chart"
                        >
                          {[0, 0.5, 1].map((r, i) => {
                            const y = padT + pH - r * pH;
                            return (
                              <g key={i}>
                                <line
                                  x1={padL}
                                  y1={y}
                                  x2={svgW - padR}
                                  y2={y}
                                  stroke="#e2e8f0"
                                  strokeDasharray={r === 0 ? undefined : '3 3'}
                                />
                                <text
                                  x={padL - 6}
                                  y={y + 4}
                                  textAnchor="end"
                                  className="fill-slate-400 text-[10px] font-mono"
                                >
                                  {Math.round(r * maxH)}h
                                </text>
                              </g>
                            );
                          })}
                          {employeeReportRows.map((row, idx) => {
                            const x = padL + idx * slotW + (slotW - barW) / 2;
                            const regH = (row.regularHours / maxH) * pH;
                            const otH = (row.summary.overtimeHours / maxH) * pH;
                            const regY = padT + pH - regH;
                            const otY = regY - otH;
                            return (
                              <g key={row.employee.id}>
                                <rect
                                  x={x}
                                  y={regY}
                                  width={barW}
                                  height={Math.max(0, regH)}
                                  rx={3}
                                  fill="#4f46e5"
                                />
                                {otH > 0 && (
                                  <rect
                                    x={x}
                                    y={otY}
                                    width={barW}
                                    height={Math.max(0, otH)}
                                    rx={3}
                                    fill="#10b981"
                                  />
                                )}
                                <text
                                  x={x + barW / 2}
                                  y={Math.min(regY, otY) - 5}
                                  textAnchor="middle"
                                  className="fill-slate-800 text-[9px] font-bold font-mono"
                                >
                                  {row.summary.totalHours}h
                                </text>
                                <text
                                  x={x + barW / 2}
                                  y={padT + pH + 18}
                                  textAnchor="middle"
                                  className="fill-slate-600 text-[10px] font-semibold"
                                >
                                  {row.employee.name.split(' ')[0]}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2 rounded-lg bg-slate-50">
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">
                        Regular Pay
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        ${companyTotals.baseRegularPay}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-emerald-50/70">
                      <span className="text-[10px] text-emerald-700 font-bold uppercase block">
                        Total OT Pay
                      </span>
                      <span className="font-mono font-bold text-emerald-800">
                        +{activeCurrencySymbol}{companyTotals.overtimePay}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-purple-50/70">
                      <span className="text-[10px] text-purple-700 font-bold uppercase block">
                        Night Bonuses
                      </span>
                      <span className="font-mono font-bold text-purple-800">
                        +{activeCurrencySymbol}{companyTotals.nightBonusTotal}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. ALL EMPLOYEES PAYROLL & DIRECTORY TABLE */}
            {(includeSections.payroll || includeSections.directory) && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm">
                      01. Complete Personnel Directory, Designations & Payroll Ledger
                    </h4>
                    <p className="text-xs text-slate-500">
                      Includes manager-assigned designations, fixed attendance / overtime windows, hours worked, overtime pay, advances, and net salary.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {employeeReportRows.length} Active Staff
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <th className="py-3 px-4">Employee & Designation</th>
                        <th className="py-3 px-4">Type & Status</th>
                        <th className="py-3 px-4">Fixed / OT Window</th>
                        <th className="py-3 px-4 text-right">Rates</th>
                        <th className="py-3 px-4 text-right">Reg / OT Hrs</th>
                        <th className="py-3 px-4 text-right">OT & Night Pay</th>
                        <th className="py-3 px-4 text-right">Gross Pay</th>
                        <th className="py-3 px-4 text-right">Advances</th>
                        <th className="py-3 px-4 text-right">Net Payable</th>
                        <th className="py-3 px-4 text-right no-print">Chart Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {employeeReportRows.map((row) => {
                        const emp = row.employee;
                        const sum = row.summary;
                        const desig =
                          emp.designation ||
                          (emp.employeeType === 'full-time'
                            ? 'Full-Time Staff'
                            : 'Part-Time Staff');
                        return (
                          <tr key={emp.id} className="hover:bg-slate-50/80">
                            <td className="py-3 px-4 font-sans">
                              <div className="font-bold text-slate-900">{emp.name}</div>
                              <div className="text-[11px] text-indigo-700 font-semibold">
                                {desig}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-sans">
                              <span className="font-semibold text-slate-800 capitalize">
                                {emp.employeeType || 'part-time'}
                              </span>
                              <span className="text-slate-400"> · </span>
                              <span
                                className={
                                  emp.status === 'suspended'
                                    ? 'text-amber-700 font-bold'
                                    : 'text-emerald-700 font-semibold'
                                }
                              >
                                {emp.status === 'suspended' ? 'Suspended' : 'Running'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              {emp.dutyStartTime || '09:00'} – {emp.dutyEndTime || '18:00'}
                            </td>
                            <td className="py-3 px-4 text-right text-slate-700">
                              {emp.employeeType === 'full-time'
                                ? `${activeCurrencySymbol}${emp.fixedSalary}/mo + ${activeCurrencySymbol}${emp.hourlyRate}/hr OT`
                                : `${activeCurrencySymbol}${emp.hourlyRate}/hr`}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <span className="text-slate-800">{row.regularHours}h</span>
                              <span className="text-emerald-700 font-bold">
                                {' '}
                                / +{sum.overtimeHours}h
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right text-emerald-700 font-bold">
                              +${(sum.overtimePay + sum.nightBonusTotal).toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-slate-900">
                              ${sum.grossSalary.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right text-rose-600 font-bold">
                              -${sum.approvedAdvances.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right font-extrabold text-slate-900">
                              {formatCurrency(sum.netSalary)}
                            </td>
                            <td className="py-3 px-4 text-right font-sans no-print">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedEmpId(emp.id);
                                  setReportMode('single');
                                }}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                              >
                                View Chart Report
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. ALL SHIFT ATTENDANCE LOGS TABLE */}
            {includeSections.shifts && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm">
                      02. Complete Shift Attendance & Overtime Audit Log
                    </h4>
                    <p className="text-xs text-slate-500">
                      Every logged shift across all staff members for {formatMonthDisplay(selectedMonth)}.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {periodAttendances.length} Total Shifts
                  </span>
                </div>

                {periodAttendances.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No shifts recorded in this period.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">Designation</th>
                          <th className="py-3 px-4">Shift</th>
                          <th className="py-3 px-4">Clock In – Out</th>
                          <th className="py-3 px-4 text-right">Total Hours</th>
                          <th className="py-3 px-4 text-right">Overtime</th>
                          <th className="py-3 px-4 text-right">Punctuality</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {periodAttendances
                          .slice()
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((att) => {
                            const emp = employees.find((e) => e.id === att.employeeId);
                            const metrics = emp ? calculateFullTimeShiftMetrics(att, emp) : null;
                            const desig = emp
                              ? emp.designation ||
                                (emp.employeeType === 'full-time'
                                  ? 'Full-Time Staff'
                                  : 'Part-Time Staff')
                              : 'Staff';
                            return (
                              <tr key={att.id} className="hover:bg-slate-50/80">
                                <td className="py-2.5 px-4 font-bold text-slate-900">{att.date}</td>
                                <td className="py-2.5 px-4 font-sans font-bold text-slate-900">
                                  {emp?.name || 'Staff'}
                                </td>
                                <td className="py-2.5 px-4 font-sans text-slate-600">{desig}</td>
                                <td className="py-2.5 px-4 font-sans capitalize text-slate-700">
                                  {att.shiftType}
                                </td>
                                <td className="py-2.5 px-4 text-slate-600">
                                  {att.clockIn} – {att.clockOut}
                                </td>
                                <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                                  {att.hoursWorked}h
                                </td>
                                <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                                  {metrics && metrics.overtimeHours > 0
                                    ? `+${metrics.overtimeHours}h (${activeCurrencySymbol}${metrics.overtimePay})`
                                    : '0h'}
                                </td>
                                <td className="py-2.5 px-4 text-right font-sans">
                                  {att.isLate ? (
                                    <span className="text-rose-600 font-bold">LATE</span>
                                  ) : (
                                    <span className="text-emerald-700 font-semibold">On Time</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 4. ALL SALARY ADVANCES & ABSENCES TABLES */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {includeSections.advances && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">
                        03. Salary Advance Requests Ledger
                      </h4>
                      <p className="text-xs text-slate-500">
                        All advance requests for {formatMonthDisplay(selectedMonth)}.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold text-rose-600">
                      Approved: ${companyTotals.approvedAdvances}
                    </span>
                  </div>

                  {periodAdvances.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No advance requests in this period.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                            <th className="py-2.5 px-4">Employee</th>
                            <th className="py-2.5 px-4">Date & Time</th>
                            <th className="py-2.5 px-4 text-right">Amount</th>
                            <th className="py-2.5 px-4 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {periodAdvances
                            .slice()
                            .sort((a, b) => b.date.localeCompare(a.date))
                            .map((adv) => {
                              const emp = employees.find((e) => e.id === adv.employeeId);
                              return (
                                <tr key={adv.id}>
                                  <td className="py-2.5 px-4 font-sans font-bold text-slate-900">
                                    {emp?.name || 'Staff'}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-600">
                                    {adv.date} {adv.time ? `· ${adv.time}` : ''}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                                    ${adv.amount.toFixed(2)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-sans font-bold capitalize">
                                    <span
                                      className={
                                        adv.status === 'approved'
                                          ? 'text-emerald-700'
                                          : adv.status === 'rejected'
                                          ? 'text-rose-600'
                                          : 'text-amber-700'
                                      }
                                    >
                                      {adv.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {includeSections.absences && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">
                        04. Unauthorized & Auto-Detected Absences
                      </h4>
                      <p className="text-xs text-slate-500">
                        Combined audit of manually marked and system-detected absences.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold text-rose-600">
                      {companyTotals.manualAbsences + companyTotals.autoAbsencesCount} Total
                    </span>
                  </div>

                  {companyTotals.manualAbsences + companyTotals.autoAbsencesCount === 0 ? (
                    <div className="p-8 text-center text-xs text-emerald-700 font-semibold">
                      Zero absences recorded across all personnel.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                            <th className="py-2.5 px-4">Employee</th>
                            <th className="py-2.5 px-4">Date</th>
                            <th className="py-2.5 px-4">Audit Category</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {activeEmployees.flatMap((emp) =>
                            (emp.unauthorizedAbsences || []).map((dateStr) => (
                              <tr key={`manual-${emp.id}-${dateStr}`}>
                                <td className="py-2.5 px-4 font-sans font-bold text-slate-900">
                                  {emp.name}
                                </td>
                                <td className="py-2.5 px-4 text-rose-700 font-bold">{dateStr}</td>
                                <td className="py-2.5 px-4 font-sans text-rose-700 font-semibold">
                                  Manual Unauthorized Absence
                                </td>
                              </tr>
                            ))
                          )}
                          {autoAbsences.map((aa, i) => (
                            <tr key={`auto-${aa.employeeId}-${aa.date}-${i}`}>
                              <td className="py-2.5 px-4 font-sans font-bold text-slate-900">
                                {aa.employeeName}
                              </td>
                              <td className="py-2.5 px-4 text-amber-800 font-bold">{aa.date}</td>
                              <td className="py-2.5 px-4 font-sans text-amber-800 font-semibold">
                                Auto-Detected Missed Workday ({aa.dayOfWeek})
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        )}

        {/* ===================================================================
            OTHER COSTS & MANAGER EXPENSES (Standalone & Master Report Section)
           =================================================================== */}
        {((reportMode === 'all' && includeSections.expenses) || reportMode === 'expenses') && (
          <div className="space-y-4" id="other-costs-report-section">
            {reportMode === 'expenses' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-teal-200">
                  <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider block">
                    Other Costs (Separate)
                  </span>
                  <div className="text-2xl font-black text-teal-800 font-mono tabular-nums mt-1">
                    {formatCurrency(totalOtherCosts)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {periodExpenses.length} expense item(s) recorded
                  </div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Net Payroll (Separate)
                  </span>
                  <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
                    {formatCurrency(companyTotals.net)}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {activeEmployees.length} active employee(s)
                  </div>
                </div>
                <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 text-white">
                  <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider block">
                    Grand Total Company Cost
                  </span>
                  <div className="text-2xl font-black text-emerald-400 font-mono tabular-nums mt-1">
                    {formatCurrency(companyTotals.net + totalOtherCosts)}
                  </div>
                  <div className="text-xs text-slate-300 mt-1">
                    Net Payroll + Other Costs combined
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-teal-50/50">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-teal-600" />
                    Other Costs & Manager Expenses ({periodExpenses.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Separate expense ledger and combined total company cost.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-3 py-1 rounded-lg bg-teal-700 text-white font-bold">
                    Other Costs: {formatCurrency(totalOtherCosts)}
                  </span>
                  <span className="px-3 py-1 rounded-lg bg-slate-900 text-white font-extrabold">
                    Grand Total (Payroll + Other): {formatCurrency(companyTotals.net + totalOtherCosts)}
                  </span>
                </div>
              </div>

              {expensesByManager.length > 0 && (
                <div className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 bg-slate-50/60">
                  {expensesByManager.map((m) => (
                    <div
                      key={m.paidByEmail || m.paidById}
                      className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{m.paidByName}</p>
                        <p className="text-[11px] text-slate-500">{m.count} item(s)</p>
                      </div>
                      <span className="font-black text-teal-700">{formatCurrency(m.total)}</span>
                    </div>
                  ))}
                </div>
              )}

              {periodExpenses.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 font-semibold">
                  No other costs recorded for {formatMonthDisplay(selectedMonth)}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Cost Item</th>
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4">Paid By</th>
                        <th className="py-2.5 px-4">Notes</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...periodExpenses]
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .map((exp) => (
                          <tr key={exp.id}>
                            <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">{exp.date}</td>
                            <td className="py-2.5 px-4 font-bold text-slate-900">{exp.title}</td>
                            <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">{exp.category}</td>
                            <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                              {exp.paidByName} ({exp.paidByRole === 'boss' ? 'Owner' : 'Manager'})
                            </td>
                            <td className="py-2.5 px-4 text-slate-500">{exp.notes || '—'}</td>
                            <td className="py-2.5 px-4 text-right font-black text-teal-700 whitespace-nowrap">
                              {formatCurrency(exp.amount)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
