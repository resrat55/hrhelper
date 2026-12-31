import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Trash2,
  AlertTriangle,
  Check,
  X,
  DollarSign,
  Clock,
  MessageSquare,
  UserPlus,
  Calendar,
  Sliders,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  TrendingDown,
  Percent,
  Search,
  CalendarX,
  CheckCircle2,
  CheckCircle,
  PauseCircle,
  Lock,
  Unlock,
  Crown,
  Send,
  Mail,
  LayoutList,
  History,
  ShieldCheck,
  UserX,
  AtSign,
  UserCheck,
  AlertCircle,
  KeyRound,
  Printer,
  Download,
  BarChart3,
  CalendarOff,
  Coffee,
  Sun,
  Moon,
  Receipt,
  Megaphone,
} from 'lucide-react';
import { Employee, Attendance, AdvanceRequest, AuthUser, DirectMessage, MessageCategory, AssignedManager, AssignedBoss, ShiftType, BreakMode, Company, CompanyExpense, CompanyAnnouncement, AnnouncementPriority } from '../types';
import {
  calculateEmployeeSalary,
  calculateFullTimeShiftMetrics,
  calculateShiftBreakAndPaidHours,
  getEmployeeBreakWindow,
  detectShiftType,
  detectAutoAbsences,
  formatCurrency as baseFormatCurrency,
  formatAdvanceDateTime,
  getAdvanceTimestamp,
  getLocalTodayDateStr,
  getDayName,
  format24hTo12h,
  isEmployeeWorkingOnDate,
} from '../utils';
import MessagingCenter from './MessagingCenter';
import ReportsCenter from './ReportsCenter';
import ExpensesPanel from './ExpensesPanel';
import AnnouncementsPanel from './AnnouncementsPanel';

interface AdminViewProps {
  employees: Employee[];
  attendances: Attendance[];
  advances: AdvanceRequest[];
  isBossView?: boolean;
  currentUser?: AuthUser;
  messages?: DirectMessage[];
  onSendMessage?: (msg: {
    senderId: string;
    senderName: string;
    senderRole: 'boss' | 'manager' | 'employee';
    recipientRole: 'manager' | 'boss' | 'employee';
    recipientId?: string;
    subject: string;
    content: string;
    category: MessageCategory;
  }) => void;
  onMarkMessagesRead?: (role: 'boss' | 'manager' | 'employee', filterId?: string) => void;
  onAddEmployee: (
    name: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff?: string[],
    employeeType?: 'part-time' | 'full-time',
    fixedSalary?: number,
    email?: string,
    password?: string,
    dutyStartTime?: string,
    dutyEndTime?: string,
    designation?: string,
    breakTimeMinutes?: number,
    assignedShiftType?: ShiftType,
    breakStartTime?: string,
    breakEndTime?: string,
    breakMode?: BreakMode
  ) => void;
  onApproveEmployee: (
    id: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[],
    welcomeMessage?: string,
    employeeType?: 'part-time' | 'full-time',
    fixedSalary?: number,
    dutyStartTime?: string,
    dutyEndTime?: string,
    designation?: string,
    breakTimeMinutes?: number,
    assignedShiftType?: ShiftType,
    breakStartTime?: string,
    breakEndTime?: string,
    breakMode?: BreakMode
  ) => Promise<any> | void;
  onDeleteEmployee: (id: string) => void;
  onUpdateRates: (
    id: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[],
    employeeType?: 'part-time' | 'full-time',
    fixedSalary?: number,
    dutyStartTime?: string,
    dutyEndTime?: string,
    designation?: string,
    breakTimeMinutes?: number,
    assignedShiftType?: ShiftType,
    breakStartTime?: string,
    breakEndTime?: string,
    breakMode?: BreakMode
  ) => void;
  onApproveAdvance: (id: string) => void;
  onRejectAdvance: (id: string) => void;
  onAddUnauthorizedAbsence: (employeeId: string, date: string) => void;
  onRemoveUnauthorizedAbsence: (employeeId: string, date: string) => void;
  onSendWarning: (employeeId: string, message: string) => void;
  onClearWarning: (employeeId: string, index: number) => void;
  onResetToDefaults: () => void;
  onToggleLate?: (id: string) => void;
  onToggleEmployeeStatus?: (id: string, newStatus: 'active' | 'suspended') => void;
  onToggleAttendanceEditLock?: (id: string, unlocked?: boolean) => void;
  managers?: AssignedManager[];
  onAssignManager?: (email: string, name?: string, password?: string) => Promise<any> | void;
  onRemoveManager?: (managerId: string) => void;
  bosses?: AssignedBoss[];
  company?: Company;
  currencySymbol?: string;
  currencyCode?: string;
  onAddBoss?: (email: string, name?: string, password?: string) => Promise<any> | void;
  onRemoveBoss?: (bossId: string) => Promise<any> | void;
  expenses?: CompanyExpense[];
  onAddExpense?: (expense: Omit<CompanyExpense, 'id' | 'companyId' | 'createdAt'>) => Promise<void> | void;
  onUpdateExpense?: (expense: CompanyExpense) => Promise<void> | void;
  onDeleteExpense?: (expenseId: string) => Promise<void> | void;
  onSendInvitationLink?: (
    email: string,
    password?: string,
    displayName?: string
  ) => Promise<{ status: string; emailSent: boolean; message: string }>;
  announcements?: CompanyAnnouncement[];
  onCreateAnnouncement?: (data: {
    title: string;
    content: string;
    priority: AnnouncementPriority;
    pinned: boolean;
  }) => Promise<void> | void;
  onUpdateAnnouncement?: (announcement: CompanyAnnouncement) => Promise<void> | void;
  onDeleteAnnouncement?: (announcementId: string) => Promise<void> | void;
  onAddAnnouncementComment?: (announcementId: string, content: string) => Promise<void> | void;
  onDeleteAnnouncementComment?: (announcementId: string, commentId: string) => Promise<void> | void;
}

export default function AdminView({
  employees,
  attendances,
  advances,
  isBossView = false,
  currentUser,
  messages = [],
  managers = [],
  bosses = [],
  company,
  currencySymbol,
  currencyCode,
  onSendMessage,
  onMarkMessagesRead,
  onAddEmployee,
  onApproveEmployee,
  onDeleteEmployee,
  onUpdateRates,
  onApproveAdvance,
  onRejectAdvance,
  onAddUnauthorizedAbsence,
  onRemoveUnauthorizedAbsence,
  onSendWarning,
  onClearWarning,
  onResetToDefaults,
  onToggleLate,
  onToggleEmployeeStatus,
  onToggleAttendanceEditLock,
  onAssignManager,
  onRemoveManager,
  onAddBoss,
  onRemoveBoss,
  expenses = [],
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onSendInvitationLink,
  announcements = [],
  onCreateAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
  onAddAnnouncementComment,
  onDeleteAnnouncementComment,
}: AdminViewProps) {
  const activeCurrencySymbol = currencySymbol || company?.currencySymbol || '$';
  const activeCurrencyCode = currencyCode || company?.currencyCode || 'USD';
  const formatCurrency = (amount: number) => baseFormatCurrency(amount, activeCurrencySymbol, activeCurrencyCode);
  const [activeSubTab, setActiveSubTab] = useState<'employees' | 'pending-approvals' | 'advances' | 'expenses' | 'absences' | 'communications' | 'announcements' | 'managers' | 'bosses' | 'reports'>('employees');
  const [reportInitMode, setReportInitMode] = useState<'all' | 'single' | 'expenses'>('all');
  const [reportInitEmployeeId, setReportInitEmployeeId] = useState<string | undefined>(undefined);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [targetCommsEmployeeId, setTargetCommsEmployeeId] = useState<string | undefined>(undefined);

  // Manager Assignment State (Boss only)
  const [assignManagerEmail, setAssignManagerEmail] = useState('');
  const [assignManagerName, setAssignManagerName] = useState('');
  const [assignManagerPassword, setAssignManagerPassword] = useState('');
  const [assignSuccessMsg, setAssignSuccessMsg] = useState('');
  const [assignErrorMsg, setAssignErrorMsg] = useState('');
  const [managerToRemoveId, setManagerToRemoveId] = useState<string>('');

  // Boss Assignment State (Boss only)
  const [assignBossEmail, setAssignBossEmail] = useState('');
  const [assignBossName, setAssignBossName] = useState('');
  const [assignBossPassword, setAssignBossPassword] = useState('');
  const [assignBossSuccessMsg, setAssignBossSuccessMsg] = useState('');
  const [assignBossErrorMsg, setAssignBossErrorMsg] = useState('');
  const [bossToRemoveId, setBossToRemoveId] = useState<string>('');

  // Reset Password Link state
  const [sendingInviteEmail, setSendingInviteEmail] = useState<string | null>(null);
  const [inviteToast, setInviteToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleSendInviteLink = async (targetEmail: string, displayName?: string) => {
    if (!onSendInvitationLink || !targetEmail) return;
    setSendingInviteEmail(targetEmail);
    try {
      const res = await onSendInvitationLink(targetEmail, undefined, displayName);
      setInviteToast({
        type: res.emailSent ? 'success' : 'error',
        message: res.message || `Password reset link sent to ${targetEmail}.`,
      });
    } catch (err: any) {
      setInviteToast({
        type: 'error',
        message: err?.message || `Could not send password reset link to ${targetEmail}.`,
      });
    } finally {
      setSendingInviteEmail(null);
      setTimeout(() => setInviteToast(null), 4500);
    }
  };

  // Advance Requests Time-based sorting, filtering & view mode
  const [advanceTimeSort, setAdvanceTimeSort] = useState<'newest' | 'oldest' | 'amount-high' | 'amount-low'>('newest');
  const [advancePeriodFilter, setAdvancePeriodFilter] = useState<'all' | 'today' | 'recent'>('all');
  const [advanceStatusFilter, setAdvanceStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [advanceViewMode, setAdvanceViewMode] = useState<'table' | 'timeline'>('table');
  const [advanceSearchQuery, setAdvanceSearchQuery] = useState('');

  const activeEmployees = employees.filter((e) => e.isApproved !== false);
  const pendingEmployees = employees.filter((e) => e.isApproved === false);
  const [selectedEmpId, setSelectedEmpId] = useState<string>('');

  // Deduplicated unique managers and bosses to guarantee zero React duplicate key warnings
  const uniqueBosses = useMemo(() => {
    const seenIds = new Set<string>();
    const seenEmails = new Set<string>();
    return bosses.filter((b) => {
      if (!b) return false;
      const id = b.id || '';
      const email = (b.email || '').toLowerCase().trim();
      if ((id && seenIds.has(id)) || (email && seenEmails.has(email))) {
        return false;
      }
      if (id) seenIds.add(id);
      if (email) seenEmails.add(email);
      return true;
    });
  }, [bosses]);

  const uniqueManagers = useMemo(() => {
    const seenIds = new Set<string>();
    const seenEmails = new Set<string>();
    return managers.filter((m) => {
      if (!m) return false;
      const id = m.id || '';
      const email = (m.email || '').toLowerCase().trim();
      if ((id && seenIds.has(id)) || (email && seenEmails.has(email))) {
        return false;
      }
      if (id) seenIds.add(id);
      if (email) seenEmails.add(email);
      return true;
    });
  }, [managers]);

  // Add Employee Form State
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpDesignation, setNewEmpDesignation] = useState('');
  const [newEmpEmail, setNewEmpEmail] = useState('');
  const [newEmpPassword, setNewEmpPassword] = useState('');
  const [addEmpErrorMsg, setAddEmpErrorMsg] = useState('');
  const [addEmpSuccessMsg, setAddEmpSuccessMsg] = useState('');
  const [newEmpRate, setNewEmpRate] = useState('20');
  const [newEmpBonus, setNewEmpBonus] = useState('50');
  const [newEmpDaysOff, setNewEmpDaysOff] = useState<string[]>(['Saturday', 'Sunday']);
  const [showAddEmployeeForm, setShowAddEmployeeForm] = useState(false);
  const [newEmpType, setNewEmpType] = useState<'part-time' | 'full-time'>('part-time');
  const [newEmpFixedSalary, setNewEmpFixedSalary] = useState('1500');
  const [newEmpDutyStartTime, setNewEmpDutyStartTime] = useState('09:00');
  const [newEmpDutyEndTime, setNewEmpDutyEndTime] = useState('18:00');
  const [newEmpAssignedShift, setNewEmpAssignedShift] = useState<ShiftType>('Day');
  const [newEmpBreakHours, setNewEmpBreakHours] = useState('1');
  const [newEmpBreakMinutes, setNewEmpBreakMinutes] = useState('0');
  const [newEmpBreakStart, setNewEmpBreakStart] = useState('12:00');
  const [newEmpBreakEnd, setNewEmpBreakEnd] = useState('14:00');
  const [newEmpBreakMode, setNewEmpBreakMode] = useState<BreakMode>('scheduled');
  const [showNewEmpAdvBreak, setShowNewEmpAdvBreak] = useState(false);

  // Pending State
  const [pendingEmpType, setPendingEmpType] = useState<'part-time' | 'full-time'>('part-time');
  const [pendingEmpDesignation, setPendingEmpDesignation] = useState('');
  const [pendingEmpFixedSalary, setPendingEmpFixedSalary] = useState('1500');
  const [selectedPendingId, setSelectedPendingId] = useState<string>('');
  const [showApproveForm, setShowApproveForm] = useState(false);
  const [pendingEmpRate, setPendingEmpRate] = useState('20');
  const [pendingEmpBonus, setPendingEmpBonus] = useState('50');
  const [pendingEmpDaysOff, setPendingEmpDaysOff] = useState<string[]>(['Saturday', 'Sunday']);
  const [pendingEmpWelcome, setPendingEmpWelcome] = useState('');
  const [pendingEmpDutyStartTime, setPendingEmpDutyStartTime] = useState('09:00');
  const [pendingEmpDutyEndTime, setPendingEmpDutyEndTime] = useState('18:00');
  const [pendingEmpAssignedShift, setPendingEmpAssignedShift] = useState<ShiftType>('Day');
  const [pendingEmpBreakHours, setPendingEmpBreakHours] = useState('1');
  const [pendingEmpBreakMinutes, setPendingEmpBreakMinutes] = useState('0');
  const [pendingEmpBreakStart, setPendingEmpBreakStart] = useState('12:00');
  const [pendingEmpBreakEnd, setPendingEmpBreakEnd] = useState('14:00');
  const [pendingEmpBreakMode, setPendingEmpBreakMode] = useState<BreakMode>('scheduled');
  const [showPendingEmpAdvBreak, setShowPendingEmpAdvBreak] = useState(false);

  // Override States
  const [overrideEmpType, setOverrideEmpType] = useState<'part-time' | 'full-time'>('part-time');
  const [overrideDesignation, setOverrideDesignation] = useState('');
  const [overrideFixedSalary, setOverrideFixedSalary] = useState('1500');
  const [overrideRate, setOverrideRate] = useState('');
  const [overrideBonus, setOverrideBonus] = useState('');
  const [overrideDaysOff, setOverrideDaysOff] = useState<string[]>([]);
  const [overrideDutyStartTime, setOverrideDutyStartTime] = useState('09:00');
  const [overrideDutyEndTime, setOverrideDutyEndTime] = useState('18:00');
  const [overrideAssignedShift, setOverrideAssignedShift] = useState<ShiftType>('Day');
  const [overrideBreakHours, setOverrideBreakHours] = useState('1');
  const [overrideBreakMinutes, setOverrideBreakMinutes] = useState('0');
  const [overrideBreakStart, setOverrideBreakStart] = useState('12:00');
  const [overrideBreakEnd, setOverrideBreakEnd] = useState('14:00');
  const [overrideBreakMode, setOverrideBreakMode] = useState<BreakMode>('scheduled');
  const [showOverrideAdvBreak, setShowOverrideAdvBreak] = useState(false);
  const [promotionMessage, setPromotionMessage] = useState('');

  // Delete Confirmations
  const [empToDeleteId, setEmpToDeleteId] = useState<string>('');
  const [pendingToDeleteId, setPendingToDeleteId] = useState<string>('');

  // Collapsible Employee Directory Panels (hidden by default until toggled)
  const [showOverridePanel, setShowOverridePanel] = useState(false);
  const [showAbsencePanel, setShowAbsencePanel] = useState(false);

  // Warnings & Absences States
  const [warningMessage, setWarningMessage] = useState('');
  const [warningSuccess, setWarningSuccess] = useState('');
  const [absenceDate, setAbsenceDate] = useState(getLocalTodayDateStr());
  const [absenceError, setAbsenceError] = useState('');
  const [absenceSuccess, setAbsenceSuccess] = useState('');

  const focusedEmployee = activeEmployees.find((e) => e.id === selectedEmpId) || activeEmployees[0];

  useEffect(() => {
    if (focusedEmployee) {
      setOverrideDesignation(
        focusedEmployee.designation ||
          (focusedEmployee.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff')
      );
      setOverrideRate(focusedEmployee.hourlyRate.toString());
      setOverrideBonus(focusedEmployee.nightBonus.toString());
      setOverrideDaysOff(focusedEmployee.daysOff || ['Saturday', 'Sunday']);
      setOverrideEmpType(focusedEmployee.employeeType || 'part-time');
      setOverrideFixedSalary((focusedEmployee.fixedSalary || 1500).toString());
      setOverrideDutyStartTime(focusedEmployee.dutyStartTime || '09:00');
      setOverrideDutyEndTime(focusedEmployee.dutyEndTime || '18:00');
      const defaultShift: ShiftType = focusedEmployee.assignedShiftType || detectShiftType(focusedEmployee.dutyStartTime || '09:00', focusedEmployee.dutyEndTime || '18:00');
      setOverrideAssignedShift(defaultShift);
      const breakMins = typeof focusedEmployee.breakTimeMinutes === 'number' ? focusedEmployee.breakTimeMinutes : 60;
      setOverrideBreakHours(Math.floor(breakMins / 60).toString());
      setOverrideBreakMinutes((breakMins % 60).toString());
      const bw = getEmployeeBreakWindow(focusedEmployee);
      setOverrideBreakStart(focusedEmployee.breakStartTime || bw.breakWindowStart);
      setOverrideBreakEnd(focusedEmployee.breakEndTime || bw.breakWindowEnd);
      setOverrideBreakMode(focusedEmployee.breakMode || 'scheduled');
      setWarningMessage('');
      setWarningSuccess('');
      setAbsenceError('');
      setAbsenceSuccess('');
    }
  }, [selectedEmpId, focusedEmployee]);

  useEffect(() => {
    setShowOverridePanel(false);
    setShowAbsencePanel(false);
  }, [selectedEmpId]);

  useEffect(() => {
    if (activeEmployees.length > 0) {
      const exists = activeEmployees.some((e) => e.id === selectedEmpId);
      if (!exists) {
        setSelectedEmpId(activeEmployees[0].id);
      }
    } else {
      setSelectedEmpId('');
    }
  }, [activeEmployees, selectedEmpId]);

  // Helper to format YYYY-MM to e.g. "September 2026"
  const formatMonthDisplay = (monthKey: string): string => {
    if (monthKey === 'all') return 'All Months (Cumulative)';
    const parts = monthKey.split('-');
    if (parts.length < 2) return monthKey;
    const year = parseInt(parts[0], 10);
    const monthIdx = parseInt(parts[1], 10) - 1;
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    if (!isNaN(year) && monthIdx >= 0 && monthIdx < 12) {
      return `${monthNames[monthIdx]} ${year}`;
    }
    return monthKey;
  };

  // Helper to extract only the month name (e.g. "September")
  const getMonthNameOnly = (monthKey: string): string => {
    if (monthKey === 'all') return 'All Months';
    const parts = monthKey.split('-');
    if (parts.length < 2) return monthKey;
    const monthIdx = parseInt(parts[1], 10) - 1;
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    if (monthIdx >= 0 && monthIdx < 12) {
      return monthNames[monthIdx];
    }
    return monthKey;
  };

  // Helper to extract only the year (e.g. "2026")
  const getYearOnly = (monthKey: string): string => {
    if (monthKey === 'all') return '';
    const parts = monthKey.split('-');
    return parts[0] || '';
  };

  // Staff Directory status filter: 'all' | 'running' | 'suspended'
  const [staffStatusFilter, setStaffStatusFilter] = useState<'all' | 'running' | 'suspended'>('all');

  // Strict validation: exclude any attendances or advances belonging to deleted employees
  const existingEmployeeMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const validAttendances = useMemo(
    () => attendances.filter((a) => existingEmployeeMap.has(a.employeeId)),
    [attendances, existingEmployeeMap]
  );
  const validAdvances = useMemo(
    () => advances.filter((ad) => existingEmployeeMap.has(ad.employeeId)),
    [advances, existingEmployeeMap]
  );

  // Classify active employees into Running (Active) vs Suspended
  const runningEmployees = useMemo(
    () => activeEmployees.filter((e) => (e.status || 'active') !== 'suspended'),
    [activeEmployees]
  );
  const suspendedEmployees = useMemo(
    () => activeEmployees.filter((e) => e.status === 'suspended'),
    [activeEmployees]
  );
  const runningEmployeeIds = useMemo(
    () => new Set(runningEmployees.map((e) => e.id)),
    [runningEmployees]
  );
  const suspendedEmployeeIds = useMemo(
    () => new Set(suspendedEmployees.map((e) => e.id)),
    [suspendedEmployees]
  );

  // Month navigation & storage (local timezone to match shift/expense entry dates)
  const currentMonthKey = getLocalTodayDateStr().slice(0, 7);
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    set.add(currentMonthKey);
    // Add demo month if records exist
    set.add('2026-07');
    validAttendances.forEach((a) => {
      if (a.date && a.date.length >= 7) set.add(a.date.slice(0, 7));
    });
    validAdvances.forEach((ad) => {
      if (ad.date && ad.date.length >= 7) set.add(ad.date.slice(0, 7));
    });
    expenses.forEach((ex) => {
      if (ex.date && ex.date.length >= 7) set.add(ex.date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [currentMonthKey, validAttendances, validAdvances, expenses]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    return getLocalTodayDateStr().slice(0, 7);
  });

  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const monthPickerRef = useRef<HTMLDivElement>(null);

  const monthAttendances = useMemo(() => {
    if (selectedMonth === 'all') return validAttendances;
    return validAttendances.filter((a) => a.date.startsWith(selectedMonth));
  }, [validAttendances, selectedMonth]);

  const monthAdvances = useMemo(() => {
    if (selectedMonth === 'all') return validAdvances;
    return validAdvances.filter((ad) => ad.date.startsWith(selectedMonth));
  }, [validAdvances, selectedMonth]);

  const monthExpenses = useMemo(() => {
    if (selectedMonth === 'all') return expenses;
    return expenses.filter((ex) => ex.date?.startsWith(selectedMonth));
  }, [expenses, selectedMonth]);

  const totalOtherCosts = useMemo(
    () => Math.round(monthExpenses.reduce((sum, ex) => sum + ex.amount, 0) * 100) / 100,
    [monthExpenses]
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(event.target as Node)) {
        setIsMonthPickerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMonthPickerOpen(false);
      }
    };

    if (isMonthPickerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMonthPickerOpen]);

  // Office Overview KPIs
  const totalEmployees = activeEmployees.length;

  // Running employee shift count vs Suspended employee shift count
  const runningShiftsCount = useMemo(
    () => monthAttendances.filter((a) => runningEmployeeIds.has(a.employeeId)).length,
    [monthAttendances, runningEmployeeIds]
  );
  const suspendedShiftsCount = useMemo(
    () => monthAttendances.filter((a) => suspendedEmployeeIds.has(a.employeeId)).length,
    [monthAttendances, suspendedEmployeeIds]
  );
  // Total valid shifts logged in the selected month (deleted employees are completely excluded!)
  const totalShiftsLogged = runningShiftsCount + suspendedShiftsCount;

  const todayStr = getLocalTodayDateStr();
  const employeesWorkingToday = useMemo(
    () =>
      runningEmployees.filter((emp) =>
        isEmployeeWorkingOnDate(emp, validAttendances, todayStr)
      ),
    [runningEmployees, validAttendances, todayStr]
  );
  const liveCheckedInEmployeesToday = useMemo(
    () =>
      runningEmployees.filter(
        (emp) => emp.activeCheckIn && emp.activeCheckIn.date === todayStr
      ),
    [runningEmployees, todayStr]
  );
  const workingTodayCount = employeesWorkingToday.length;

  let totalOfficeGross = 0;
  let totalOfficeApprovedAdvances = 0;
  let totalOfficeNetLiability = 0;

  const employeeSummaries = activeEmployees.map((emp) => {
    const summary = calculateEmployeeSalary(emp, monthAttendances, monthAdvances);
    totalOfficeGross += summary.grossSalary;
    totalOfficeApprovedAdvances += summary.approvedAdvances;
    totalOfficeNetLiability += summary.netSalary;
    return {
      employee: emp,
      summary,
    };
  });

  const filteredSummaries = employeeSummaries.filter((item) => {
    const emp = item?.employee;
    if (!emp) return false;
    const isSuspended = emp.status === 'suspended';
    if (staffStatusFilter === 'running' && isSuspended) return false;
    if (staffStatusFilter === 'suspended' && !isSuspended) return false;
    return (emp.name || '').toLowerCase().includes((employeeSearch || '').toLowerCase());
  });

  const pendingAdvances = monthAdvances.filter((a) => a.status === 'pending');
  const pendingAdvancesCount = pendingAdvances.length;

  // Sorted and filtered advances by time/date/status
  const sortedAndFilteredAdvances = validAdvances
    .filter((adv) => {
      if (advanceStatusFilter !== 'all' && adv.status !== advanceStatusFilter) return false;
      if (advancePeriodFilter === 'today') {
        const demoToday = '2026-07-12';
        const realTodayStr = getLocalTodayDateStr();
        if (adv.date !== demoToday && adv.date !== realTodayStr) return false;
      } else if (advancePeriodFilter === 'recent') {
        const threeDaysAgoDate = new Date();
        threeDaysAgoDate.setDate(threeDaysAgoDate.getDate() - 3);
        const threeDaysAgoReal = `${threeDaysAgoDate.getFullYear()}-${String(threeDaysAgoDate.getMonth() + 1).padStart(2, '0')}-${String(threeDaysAgoDate.getDate()).padStart(2, '0')}`;
        if (adv.date < '2026-07-10' && adv.date < threeDaysAgoReal) return false;
      } else if (selectedMonth !== 'all') {
        if (!adv.date.startsWith(selectedMonth)) return false;
      }
      if (advanceSearchQuery.trim()) {
        const emp = employees.find((e) => e.id === adv.employeeId);
        const name = (emp?.name || '').toLowerCase();
        const id = (adv.employeeId || '').toLowerCase();
        const query = advanceSearchQuery.toLowerCase();
        if (!name.includes(query) && !id.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (advanceTimeSort === 'newest') {
        return getAdvanceTimestamp(b) - getAdvanceTimestamp(a);
      }
      if (advanceTimeSort === 'oldest') {
        return getAdvanceTimestamp(a) - getAdvanceTimestamp(b);
      }
      if (advanceTimeSort === 'amount-high') {
        return b.amount - a.amount;
      }
      if (advanceTimeSort === 'amount-low') {
        return a.amount - b.amount;
      }
      return 0;
    });

  const latestAdvance = [...advances].sort((a, b) => getAdvanceTimestamp(b) - getAdvanceTimestamp(a))[0];
  const latestAdvanceEmp = latestAdvance ? employees.find((e) => e.id === latestAdvance.employeeId) : null;
  const oldestPendingAdvance = [...pendingAdvances].sort((a, b) => getAdvanceTimestamp(a) - getAdvanceTimestamp(b))[0];

  // Automatic Absence Tracker interactive filter states
  const [absenceWindowMode, setAbsenceWindowMode] = useState<'7d' | '14d' | '30d' | 'month'>('14d');
  const [absenceEmpFilter, setAbsenceEmpFilter] = useState<string>('all');
  const [absenceTypeFilter, setAbsenceTypeFilter] = useState<'all' | 'detected' | 'confirmed' | 'today'>('all');
  const [absenceRespectJoinDate, setAbsenceRespectJoinDate] = useState<boolean>(false);
  const [absenceIncludeToday, setAbsenceIncludeToday] = useState<boolean>(true);
  const [absenceTrackerFeedback, setAbsenceTrackerFeedback] = useState<string>('');

  const triggerAbsenceFeedback = (msg: string) => {
    setAbsenceTrackerFeedback(msg);
    setTimeout(() => setAbsenceTrackerFeedback(''), 4000);
  };

  const autoAbsences = useMemo(
    () =>
      detectAutoAbsences(employees, validAttendances, todayStr, {
        lookbackDays:
          absenceWindowMode === '7d' ? 7 : absenceWindowMode === '30d' ? 30 : 14,
        monthFilter: absenceWindowMode === 'month' ? selectedMonth : undefined,
        respectJoinDate: absenceRespectJoinDate,
        includeToday: absenceIncludeToday,
      }),
    [
      employees,
      validAttendances,
      todayStr,
      absenceWindowMode,
      selectedMonth,
      absenceRespectJoinDate,
      absenceIncludeToday,
    ]
  );
  const autoAbsencesCount = autoAbsences.length;

  // All confirmed unauthorized absences across active running employees
  const confirmedUnauthorizedList = useMemo(() => {
    const list: {
      employeeId: string;
      employeeName: string;
      designation: string;
      employeeType: 'part-time' | 'full-time';
      dutyStartTime: string;
      dutyEndTime: string;
      date: string;
      dayOfWeek: string;
    }[] = [];
    runningEmployees.forEach((emp) => {
      (emp.unauthorizedAbsences || []).forEach((dateStr) => {
        list.push({
          employeeId: emp.id,
          employeeName: emp.name,
          designation:
            emp.designation ||
            (emp.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff'),
          employeeType: emp.employeeType || 'part-time',
          dutyStartTime: emp.dutyStartTime || '09:00',
          dutyEndTime: emp.dutyEndTime || '18:00',
          date: dateStr,
          dayOfWeek: getDayName(dateStr),
        });
      });
    });
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [runningEmployees]);

  const handleAddEmployeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddEmpErrorMsg('');
    setAddEmpSuccessMsg('');
    const rate = parseFloat(newEmpRate);
    const bonus = parseFloat(newEmpBonus);
    const fixedSalary = parseFloat(newEmpFixedSalary);
    const trimmedEmail = newEmpEmail.trim().toLowerCase();
    const trimmedPassword = newEmpPassword.trim();

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAddEmpErrorMsg('A valid work email address is required to send the email verification link.');
      return;
    }
    if (trimmedPassword.length < 6) {
      setAddEmpErrorMsg('Initial password is required and must be at least 6 characters.');
      return;
    }

    if (newEmpName.trim() && !isNaN(rate) && !isNaN(bonus) && rate >= 0 && bonus >= 0) {
      const breakMins = Math.max(0, (parseInt(newEmpBreakHours, 10) || 0) * 60 + (parseInt(newEmpBreakMinutes, 10) || 0));
      try {
        const res: any = await onAddEmployee(
          newEmpName.trim(),
          rate,
          bonus,
          newEmpDaysOff,
          newEmpType,
          newEmpType === 'full-time' ? fixedSalary : 0,
          trimmedEmail,
          trimmedPassword,
          newEmpDutyStartTime,
          newEmpDutyEndTime,
          newEmpDesignation.trim() || (newEmpType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff'),
          breakMins,
          newEmpAssignedShift,
          newEmpBreakMode === 'scheduled' ? newEmpBreakStart : undefined,
          newEmpBreakMode === 'scheduled' ? newEmpBreakEnd : undefined,
          newEmpBreakMode
        );
        setAddEmpSuccessMsg(
          res?.message || `Created ${newEmpName.trim()} and sent an invitation link to ${trimmedEmail}.`
        );
        setTimeout(() => setAddEmpSuccessMsg(''), 6000);
        setNewEmpName('');
        setNewEmpDesignation('');
        setNewEmpEmail('');
        setNewEmpPassword('');
        setNewEmpRate('20');
        setNewEmpBonus('50');
        setNewEmpDaysOff(['Saturday', 'Sunday']);
        setNewEmpType('part-time');
        setNewEmpFixedSalary('1500');
        setNewEmpDutyStartTime('09:00');
        setNewEmpDutyEndTime('18:00');
        setNewEmpAssignedShift('Day');
        setNewEmpBreakHours('1');
        setNewEmpBreakMinutes('0');
        setNewEmpBreakStart('12:00');
        setNewEmpBreakEnd('14:00');
        setNewEmpBreakMode('scheduled');
        setShowAddEmployeeForm(false);
      } catch (err: any) {
        setAddEmpErrorMsg(err?.message || 'Failed to add employee.');
      }
    }
  };

  const handleOverrideRatesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedEmployee) return;
    const rate = parseFloat(overrideRate);
    const bonus = parseFloat(overrideBonus);
    const fixedSalary = parseFloat(overrideFixedSalary);
    if (!isNaN(rate) && !isNaN(bonus) && rate >= 0 && bonus >= 0) {
      const breakMins = Math.max(0, (parseInt(overrideBreakHours, 10) || 0) * 60 + (parseInt(overrideBreakMinutes, 10) || 0));
      onUpdateRates(
        focusedEmployee.id,
        rate,
        bonus,
        overrideDaysOff,
        overrideEmpType,
        overrideEmpType === 'full-time' ? fixedSalary : 0,
        overrideDutyStartTime,
        overrideDutyEndTime,
        overrideDesignation.trim() || (overrideEmpType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff'),
        breakMins,
        overrideAssignedShift,
        overrideBreakMode === 'scheduled' ? overrideBreakStart : undefined,
        overrideBreakMode === 'scheduled' ? overrideBreakEnd : undefined,
        overrideBreakMode
      );
      if (promotionMessage.trim()) {
        onSendWarning(focusedEmployee.id, promotionMessage.trim());
        setPromotionMessage('');
      }
    }
  };

  const handleApproveEmployeeSubmit = (e: React.FormEvent, pendingId: string) => {
    e.preventDefault();
    const rate = parseFloat(pendingEmpRate);
    const bonus = parseFloat(pendingEmpBonus);
    const fixedSalary = parseFloat(pendingEmpFixedSalary);
    if (pendingId && !isNaN(rate) && !isNaN(bonus) && rate >= 0 && bonus >= 0) {
      const breakMins = Math.max(0, (parseInt(pendingEmpBreakHours, 10) || 0) * 60 + (parseInt(pendingEmpBreakMinutes, 10) || 0));
      onApproveEmployee(
        pendingId,
        rate,
        bonus,
        pendingEmpDaysOff,
        pendingEmpWelcome.trim() || undefined,
        pendingEmpType,
        pendingEmpType === 'full-time' ? fixedSalary : 0,
        pendingEmpDutyStartTime,
        pendingEmpDutyEndTime,
        pendingEmpDesignation.trim() || (pendingEmpType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff'),
        breakMins,
        pendingEmpAssignedShift,
        pendingEmpBreakMode === 'scheduled' ? pendingEmpBreakStart : undefined,
        pendingEmpBreakMode === 'scheduled' ? pendingEmpBreakEnd : undefined,
        pendingEmpBreakMode
      );
      setPendingEmpDesignation('');
      setPendingEmpRate('20');
      setPendingEmpBonus('50');
      setPendingEmpDaysOff(['Saturday', 'Sunday']);
      setPendingEmpWelcome('');
      setPendingEmpType('part-time');
      setPendingEmpFixedSalary('1500');
      setPendingEmpDutyStartTime('09:00');
      setPendingEmpDutyEndTime('18:00');
      setPendingEmpAssignedShift('Day');
      setPendingEmpBreakHours('1');
      setPendingEmpBreakMinutes('0');
      setPendingEmpBreakStart('12:00');
      setPendingEmpBreakEnd('14:00');
      setPendingEmpBreakMode('scheduled');
      setShowApproveForm(false);
    }
  };

  const handleSendWarningSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedEmployee || !warningMessage.trim()) return;
    onSendWarning(focusedEmployee.id, warningMessage.trim());
    setWarningMessage('');
    setWarningSuccess('Notification sent to employee!');
    setTimeout(() => setWarningSuccess(''), 3000);
  };

  const handleMarkAbsenceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedEmployee || !absenceDate) return;
    const hasAttendance = attendances.some(
      (a) => a.employeeId === focusedEmployee.id && a.date === absenceDate
    );
    if (hasAttendance) {
      setAbsenceError(`Cannot mark absence. Employee has a logged shift on ${absenceDate}.`);
      setAbsenceSuccess('');
      return;
    }
    if (focusedEmployee.unauthorizedAbsences.includes(absenceDate)) {
      setAbsenceError(`Already marked as unauthorized absence for ${absenceDate}.`);
      setAbsenceSuccess('');
      return;
    }
    onAddUnauthorizedAbsence(focusedEmployee.id, absenceDate);
    setAbsenceError('');
    setAbsenceSuccess(`Marked ${absenceDate} as unauthorized absence.`);
    setTimeout(() => setAbsenceSuccess(''), 4000);
  };

  const unreadMessagesCount = isBossView
    ? messages.filter((m) => m.recipientRole === 'boss' && !m.read).length
    : messages.filter((m) => m.recipientRole === 'manager' && !m.read).length;

  return (
    <div className="space-y-8" id="admin-dashboard-container">
    
      {/* Top Header / Corner Month Selector */}
      <div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print"
        id="payroll-month-selector"
      >
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {isBossView ? 'Executive Audit Overview' : 'Operations & Payroll Overview'}
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {isBossView
              ? 'Auditing company payroll liability, attendance metrics, and advance disbursements'
              : 'Audit shifts, track employee wages, manage approvals, and print or download graphical reports'}
          </p>
        </div>

        {/* Report Actions + Current Month Selector in Top Corner*/ }
        <div className="flex flex-wrap items-center gap-2.5 self-end lg:self-auto">
          

          <div className="relative" ref={monthPickerRef}>
          <button
            type="button"
            id="payroll-month-selector-btn"
            onClick={() => setIsMonthPickerOpen((prev) => !prev)}
            className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl shadow-2xs text-xs font-bold text-slate-800 flex items-center gap-2.5 transition cursor-pointer group focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            aria-expanded={isMonthPickerOpen}
            aria-haspopup="listbox"
            title="Click to change payroll month"
          >
            <div className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-100 transition shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </div>

            <div className="flex items-baseline gap-1.5 text-left">
              <span className="text-sm font-black text-slate-900 tracking-tight capitalize">
                {getMonthNameOnly(selectedMonth)}
              </span>
              {getYearOnly(selectedMonth) && (
                <span className="text-xs font-semibold text-slate-400">
                  {getYearOnly(selectedMonth)}
                </span>
              )}
            </div>

            {selectedMonth === currentMonthKey && (
              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                Current
              </span>
            )}

            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                isMonthPickerOpen ? 'rotate-180 text-indigo-600' : 'group-hover:text-slate-600'
              }`}
            />
          </button>

          {/* Month Selection Dropdown List */}
          {isMonthPickerOpen && (
            <div
              className="absolute right-0 top-full mt-2 z-40 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 space-y-1 origin-top-right animate-in fade-in-50 zoom-in-95"
              role="listbox"
              id="payroll-month-dropdown-list"
            >
              <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-100 mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Select Payroll Month
                </span>
                {selectedMonth !== currentMonthKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth(currentMonthKey);
                      setIsMonthPickerOpen(false);
                    }}
                    className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-800 transition cursor-pointer"
                  >
                    Jump to Current
                  </button>
                )}
              </div>

              <div className="max-h-60 overflow-y-auto space-y-0.5 custom-scrollbar">
                {availableMonths.map((m) => {
                  const isSelected = selectedMonth === m;
                  const isCurrent = m === currentMonthKey;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setSelectedMonth(m);
                        setIsMonthPickerOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition cursor-pointer text-left ${
                        isSelected
                          ? 'bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-2xs'
                          : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                      }`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <div className="flex items-center gap-2.5">
                        <Calendar
                          className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-indigo-600' : 'text-slate-400'}`}
                        />
                        <span className="truncate">{formatMonthDisplay(m)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCurrent && (
                          <span className="text-[9px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                            Current
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                      </div>
                    </button>
                  );
                })}

                <div className="pt-1 mt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth('all');
                      setIsMonthPickerOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition cursor-pointer text-left ${
                      selectedMonth === 'all'
                        ? 'bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-2xs'
                        : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                    }`}
                    role="option"
                    aria-selected={selectedMonth === 'all'}
                  >
                    <div className="flex items-center gap-2.5">
                      <History
                        className={`w-3.5 h-3.5 shrink-0 ${
                          selectedMonth === 'all' ? 'text-indigo-600' : 'text-slate-400'
                        }`}
                      />
                      <span>All Months (Cumulative)</span>
                    </div>
                    {selectedMonth === 'all' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Office Overview KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 no-print" id="admin-kpis">
        {/* KPI 1: Combined Total Company Cost (Payroll + Other Costs) */}
        <div
          onClick={() => setActiveSubTab('expenses')}
          className="bg-slate-900 text-white p-6 rounded-2xl shadow-md border border-slate-950 relative overflow-hidden cursor-pointer hover:border-teal-500/60 transition"
          title="Click to manage Other Costs & Expenses"
        >
          <div className="absolute right-0 bottom-0 translate-x-4 translate-y-4 opacity-10">
            <DollarSign className="w-36 h-36" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">
              Total Company Cost
            </span>
            <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
              {selectedMonth === 'all' ? 'All Time' : selectedMonth}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-3xl font-extrabold" id="total-payroll-liability">
              {formatCurrency(totalOfficeNetLiability + totalOtherCosts)}
            </span>
            <span className="text-slate-400 text-xs font-semibold">{activeCurrencyCode}</span>
          </div>
          <p className="text-xs text-slate-300 mt-2">
            Payroll: <span className="font-bold text-white">{formatCurrency(totalOfficeNetLiability)}</span>
            {' · '}
            Other Costs: <span className="font-bold text-teal-300">{formatCurrency(totalOtherCosts)}</span>
          </p>
        </div>

        {/* KPI 2: Employees Working Today */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
          <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5">
            <Users className="w-24 h-24 text-slate-800" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">
              Currently Working Today
            </span>
            {liveCheckedInEmployeesToday.length > 0 && (
              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                {liveCheckedInEmployeesToday.length} Live Checked-In
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1 mt-2">
            <span className="text-3xl font-extrabold text-slate-900" id="total-employees-count">
              {workingTodayCount}
            </span>
            <span className="text-slate-500 text-xs font-semibold">
              / {runningEmployees.length} running
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2 truncate" title={employeesWorkingToday.map((e) => e.activeCheckIn?.date === todayStr ? `${e.name} (Checked In ${e.activeCheckIn.clockIn})` : `${e.name} (Shift Logged)`).join(', ')}>
            {workingTodayCount > 0
              ? `Working today: ${employeesWorkingToday
                  .map((e) =>
                    e.activeCheckIn?.date === todayStr
                      ? `${e.name} (In ${format24hTo12h(e.activeCheckIn.clockIn)})`
                      : e.name
                  )
                  .join(', ')}`
              : 'No staff checked in or logged for today'}
          </p>
        </div>

        {/* KPI 3: Shifts Logged (Running vs Suspended separation, deleted excluded) */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden" id="kpi-shifts-logged-card">
          <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5">
            <Clock className="w-24 h-24 text-slate-800" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">
              Total Shifts Logged
            </span>
            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
              {selectedMonth === 'all' ? 'Cumulative' : formatMonthDisplay(selectedMonth)}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-extrabold text-emerald-700" id="total-shifts-count">
              {runningShiftsCount}
            </span>
            <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              Running Staff
            </span>
          </div>

          {/* Suspended employee shifts shown separately */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 text-slate-600">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
              <span className="font-semibold text-slate-500">Suspended:</span>
              <span className="font-extrabold text-amber-900 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded text-[11px]" id="suspended-shifts-count">
                {suspendedShiftsCount}
              </span>
            </div>
            <div className="text-slate-400 font-medium text-[11px]">
              Total: <span className="font-bold text-slate-700">{totalShiftsLogged}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            {monthAttendances.filter((a) => a.isLate).length} flagged late • Deleted staff shifts excluded
          </p>
        </div>

        {/* KPI 4: Pending Advances */}
        <div
          id="kpi-pending-advances"
          onClick={() => setActiveSubTab('advances')}
          className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden cursor-pointer hover:border-indigo-300 hover:shadow-md transition group"
          title="Click to view salary advance requests queue"
        >
          <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5 group-hover:opacity-10 transition">
            <TrendingDown className="w-24 h-24 text-slate-800" />
          </div>
          <div className="flex justify-between items-start">
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">
              Pending Advances & Absences
            </span>
            <span className="text-[10px] font-bold text-indigo-600 group-hover:underline flex items-center gap-0.5">
              View Queue <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div className="flex items-baseline gap-1 mt-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {pendingAdvancesCount}
            </span>
            <span className="text-slate-500 text-xs font-semibold">
              Advance Requests
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {pendingAdvancesCount} pending request(s); {activeEmployees.reduce((sum, e) => sum + (e.unauthorizedAbsences?.length || 0), 0) + autoAbsencesCount} absence(s) tracked.
          </p>
        </div>
      </div>

      {/* Admin Quick Settings / Recovery Bar */}
      {/*{!isBossView && (
        <div className="flex justify-between items-center bg-slate-100 p-4 rounded-xl border border-slate-200">
          <span className="text-xs text-slate-600 font-medium flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-slate-400" /> Operations management bar:
          </span>
          <button
            type="button"
            onClick={onResetToDefaults}
            className="text-xs bg-white text-rose-700 hover:bg-rose-50 font-bold px-3 py-1.5 rounded-lg border border-slate-300 transition cursor-pointer shadow-xs"
          >
            Clear All Records
          </button>
        </div>
      )}*/}

      {/* Primary Tab Bar */}
      <div className="flex border-b border-slate-200 overflow-x-auto no-print" id="admin-tab-bar">
        <button
          type="button"
          id="tab-employees-list"
          onClick={() => setActiveSubTab('employees')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 shrink-0 cursor-pointer ${
            activeSubTab === 'employees'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Users className="w-4 h-4" /> Employee Directory ({activeEmployees.length})
        </button>
        <button
          type="button"
          id="tab-pending-registrations"
          onClick={() => setActiveSubTab('pending-approvals')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'pending-approvals'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Clock className="w-4 h-4" /> New Registrations
          {pendingEmployees.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-amber-500 text-white text-[10px] font-extrabold rounded-full">
              {pendingEmployees.length}
            </span>
          )}
        </button>
        <button
          type="button"
          id="tab-advance-requests"
          onClick={() => setActiveSubTab('advances')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'advances'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <TrendingDown className="w-4 h-4" /> Advance Requests
          {pendingAdvancesCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-indigo-600 text-white text-[10px] font-extrabold rounded-full">
              {pendingAdvancesCount}
            </span>
          )}
        </button>
        <button
          type="button"
          id="tab-other-costs"
          onClick={() => setActiveSubTab('expenses')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'expenses'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-teal-600 text-teal-700'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Receipt className="w-4 h-4 text-teal-600" /> Other Costs ({monthExpenses.length})
        </button>
        <button
          type="button"
          id="tab-automatic-absences"
          onClick={() => setActiveSubTab('absences')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'absences'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Calendar className="w-4 h-4" /> Auto-Absence Tracker
          {autoAbsencesCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-rose-600 text-white text-[10px] font-extrabold rounded-full">
              {autoAbsencesCount}
            </span>
          )}
        </button>
        <button
          type="button"
          id="tab-admin-communications"
          onClick={() => {
            setActiveSubTab('communications');
            onMarkMessagesRead?.(isBossView ? 'boss' : 'manager');
          }}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'communications'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          {isBossView ? (
            <Crown className="w-4 h-4 text-amber-600" />
          ) : (
            <Mail className="w-4 h-4 text-indigo-600" />
          )}
          <span>{isBossView ? 'Executive Comms to Manager' : 'Staff & Executive Messages'}</span>
          {unreadMessagesCount > 0 && (
            <span className={`ml-1 px-1.5 py-0.5 text-white text-[10px] font-extrabold rounded-full ${
              isBossView ? 'bg-amber-600' : 'bg-rose-500 animate-pulse'
            }`}>
              {unreadMessagesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          id="tab-admin-announcements"
          onClick={() => setActiveSubTab('announcements')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'announcements'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <Megaphone className={`w-4 h-4 ${isBossView ? 'text-amber-600' : 'text-indigo-600'}`} />
          <span>Announcements</span>
          {announcements.length > 0 && (
            <span className={`ml-1 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full ${
              activeSubTab === 'announcements'
                ? isBossView ? 'bg-amber-600 text-white' : 'bg-indigo-600 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {announcements.length}
            </span>
          )}
        </button>

        <button
          type="button"
          id="tab-reports-center"
          onClick={() => setActiveSubTab('reports')}
          className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
            activeSubTab === 'reports'
              ? isBossView ? 'border-amber-600 text-amber-900' : 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-400 hover:text-slate-600'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-600" />
          <span>Reports & Graphical Charts</span>
        </button>

        {/* Executive Delegation: Manage Operations Managers (Boss Only) */}
        {isBossView && (
          <button
            type="button"
            id="tab-manage-managers"
            onClick={() => setActiveSubTab('managers')}
            className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
              activeSubTab === 'managers'
                ? 'border-amber-600 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span>Operations Managers</span>
            <span className="ml-1 px-1.5 py-0.5 bg-amber-600 text-white text-[10px] font-extrabold rounded-full">
              {managers.length}
            </span>
          </button>
        )}

        {/* Executive Leadership: Manage Executive Bosses (Boss Only) */}
        {isBossView && (
          <button
            type="button"
            id="tab-manage-bosses"
            onClick={() => setActiveSubTab('bosses')}
            className={`pb-3.5 px-6 font-bold text-sm border-b-2 transition flex items-center gap-2 relative shrink-0 cursor-pointer ${
              activeSubTab === 'bosses'
                ? 'border-amber-600 text-amber-900 bg-amber-50/50'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            <Crown className="w-4 h-4 text-amber-600" />
            <span>Executive Bosses</span>
            <span className="ml-1 px-1.5 py-0.5 bg-amber-600 text-white text-[10px] font-extrabold rounded-full">
              {bosses.length}
            </span>
          </button>
        )}
      </div>

      {/* Tab 1: Employee Directory */}
      {activeSubTab === 'employees' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="employees-tab-content">
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">Active Personnel Directory</h3>
                  <p className="text-sm text-slate-500">Search workers, view earnings, and oversee hours</p>
                </div>
                {isBossView ? (
                  <span className="bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 self-start sm:self-center shadow-2xs">
                    <Lock className="w-3.5 h-3.5 text-amber-700" /> Read-Only Directory
                  </span>
                ) : (
                  <button
                    type="button"
                    id="add-employee-trigger"
                    onClick={() => setShowAddEmployeeForm(!showAddEmployeeForm)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
                  >
                    <UserPlus className="w-4 h-4" /> Add New Employee
                  </button>
                )}
              </div>

              {/* Add Employee Form */}
              <AnimatePresence>
                {showAddEmployeeForm && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden mb-6"
                  >
                    <form onSubmit={handleAddEmployeeSubmit} className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4" id="add-employee-form-element">
                      <div className="flex items-center gap-2 text-slate-800 font-bold text-sm mb-1">
                        <UserPlus className="w-4 h-4 text-indigo-600" /> Create New Staff Account (Email Verification Required)
                      </div>
                      {addEmpErrorMsg && (
                        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>{addEmpErrorMsg}</span>
                        </div>
                      )}
                      {addEmpSuccessMsg && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-bold flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{addEmpSuccessMsg}</span>
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Full Name</label>
                          <input
                            type="text"
                            id="new-employee-name-input"
                            placeholder="e.g. Robert Downey"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpName}
                            onChange={(e) => setNewEmpName(e.target.value)}
                            required
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Designation (Set by Manager)</label>
                          <input
                            type="text"
                            id="new-employee-designation-input"
                            placeholder="e.g. Senior Accountant, Office Assistant"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpDesignation}
                            onChange={(e) => setNewEmpDesignation(e.target.value)}
                            required
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Work Email (Verification Link Sent) *</label>
                          <input
                            type="email"
                            id="new-employee-email-input"
                            placeholder="e.g. robert@company.com"
                            required
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpEmail}
                            onChange={(e) => setNewEmpEmail(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Initial Password (Min 6 chars) *</label>
                          <input
                            type="password"
                            id="new-employee-password-input"
                            placeholder="Initial password (min 6 chars)"
                            required
                            minLength={6}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpPassword}
                            onChange={(e) => setNewEmpPassword(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Employee Type</label>
                          <select
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none h-[34px]"
                            value={newEmpType}
                            onChange={(e) => {
                              const val = e.target.value as 'part-time' | 'full-time';
                              setNewEmpType(val);
                              if (val === 'full-time') {
                                setNewEmpDaysOff(['Sunday']);
                              } else {
                                setNewEmpDaysOff(['Saturday', 'Sunday']);
                              }
                            }}
                          >
                            <option value="part-time">Part-Time (Hourly Wage)</option>
                            <option value="full-time">Full-Time (Fixed Salary + Overtime)</option>
                          </select>
                        </div>
                        {newEmpType === 'full-time' && (
                          <div className="sm:col-span-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Fixed Monthly Salary ($)</label>
                            <input
                              type="number"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                              value={newEmpFixedSalary}
                              onChange={(e) => setNewEmpFixedSalary(e.target.value)}
                              min="0"
                              step="1"
                              required
                            />
                          </div>
                        )}
                        <div className={newEmpType === 'full-time' ? 'sm:col-span-2' : 'sm:col-span-1'}>
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                            {newEmpType === 'full-time' ? 'Duty Start Time' : 'Shift Start Time'}
                          </label>
                          <input
                            type="time"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpDutyStartTime}
                            onChange={(e) => {
                              setNewEmpDutyStartTime(e.target.value);
                              const shift = detectShiftType(e.target.value, newEmpDutyEndTime);
                              setNewEmpAssignedShift(shift);
                            }}
                            required
                          />
                        </div>
                        <div className={newEmpType === 'full-time' ? 'sm:col-span-2' : 'sm:col-span-1'}>
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                            {newEmpType === 'full-time' ? 'Duty End Time' : 'Shift End Time'}
                          </label>
                          <input
                            type="time"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpDutyEndTime}
                            onChange={(e) => {
                              setNewEmpDutyEndTime(e.target.value);
                              const shift = detectShiftType(newEmpDutyStartTime, e.target.value);
                              setNewEmpAssignedShift(shift);
                            }}
                            required
                          />
                        </div>

                        <div className="sm:col-span-2 p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                Break Time Duration
                              </label>
                              {newEmpType === 'full-time' && (
                                <p className="text-[10px] text-indigo-700 font-medium mt-0.5">
                                  Full-time: break time only applies on off days (days off).
                                </p>
                              )}
                            </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-slate-500 font-medium">
                                  {newEmpBreakHours}h {newEmpBreakMinutes}m
                                </span>
                                {/* Button with only the breaktime logo (coffee mug) */}
                                <button
                                  type="button"
                                  onClick={() => setShowNewEmpAdvBreak(!showNewEmpAdvBreak)}
                                  title={showNewEmpAdvBreak ? 'Hide full break settings' : 'Open full break settings'}
                                  className={`p-1.5 rounded-lg border transition flex items-center justify-center cursor-pointer ${
                                    showNewEmpAdvBreak
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                      : 'bg-white hover:bg-slate-100 text-indigo-600 border-indigo-200'
                                  }`}
                                >
                                  <Coffee className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                Break Time Method
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setNewEmpBreakMode('scheduled')}
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                    newEmpBreakMode === 'scheduled'
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  Auto Break Window
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setNewEmpBreakMode('manual_checkbox')}
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                    newEmpBreakMode === 'manual_checkbox'
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  Fixed Hours + Checkbox
                                </button>
                              </div>
                              {newEmpBreakMode === 'manual_checkbox' && (
                                <p className="text-[10px] text-indigo-700 bg-white/80 border border-indigo-100 rounded-lg px-2.5 py-1.5 font-medium">
                                  Employee sees a checkbox (defaulting to their most frequent choice across previous shifts, or checked initially) to deduct or skip these break hours when logging attendance.
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="number"
                                  min="0"
                                  max="12"
                                  value={newEmpBreakHours}
                                  onChange={(e) => setNewEmpBreakHours(e.target.value)}
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 text-center focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                                <span className="text-[10px] font-bold text-slate-500">hrs</span>
                              </div>
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="number"
                                  min="0"
                                  max="59"
                                  step="5"
                                  value={newEmpBreakMinutes}
                                  onChange={(e) => setNewEmpBreakMinutes(e.target.value)}
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 text-center focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                                <span className="text-[10px] font-bold text-slate-500">mins</span>
                              </div>
                            </div>

                            {/* Full settings for breaktime: ONLY OPEN WHEN MANAGER TAPS COFFEE MUG LOGO */}
                            {showNewEmpAdvBreak && (
                              <div className="pt-2 border-t border-indigo-100 space-y-3">
                                <div className={`grid grid-cols-1 ${newEmpBreakMode === 'scheduled' ? 'sm:grid-cols-2' : ''} gap-3`}>
                                  <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                      Assigned Shift Type
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setNewEmpAssignedShift('Day')}
                                        className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                          newEmpAssignedShift === 'Day'
                                            ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                        }`}
                                      >
                                        <Sun className="w-3.5 h-3.5" /> Day Shift
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setNewEmpAssignedShift('Night')}
                                        className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                          newEmpAssignedShift === 'Night'
                                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                        }`}
                                      >
                                        <Moon className="w-3.5 h-3.5" /> Night Shift
                                      </button>
                                    </div>
                                  </div>

                                  {newEmpBreakMode === 'scheduled' && (
                                    <div className="p-2.5 bg-white rounded-xl border border-indigo-100/80 space-y-1.5">
                                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                        Break Period Window (Start & End)
                                      </label>
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <span className="text-[9px] font-bold text-slate-400 block mb-0.5">Start</span>
                                          <input
                                            type="time"
                                            value={newEmpBreakStart}
                                            onChange={(e) => setNewEmpBreakStart(e.target.value)}
                                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                          />
                                        </div>
                                        <div>
                                          <span className="text-[9px] font-bold text-slate-400 block mb-0.5">End</span>
                                          <input
                                            type="time"
                                            value={newEmpBreakEnd}
                                            onChange={(e) => setNewEmpBreakEnd(e.target.value)}
                                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                            {newEmpType === 'full-time' ? 'Overtime Rate ($/hr)' : 'Hourly Rate ($/hr)'}
                          </label>
                          <input
                            type="number"
                            id="new-employee-rate-input"
                            placeholder="20"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpRate}
                            onChange={(e) => setNewEmpRate(e.target.value)}
                            min="0"
                            step="0.01"
                            required
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Night Bonus ($/shift)</label>
                          <input
                            type="number"
                            id="new-employee-bonus-input"
                            placeholder="50"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={newEmpBonus}
                            onChange={(e) => setNewEmpBonus(e.target.value)}
                            min="0"
                            step="1"
                            required
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAddEmployeeForm(false)}
                          className="px-3.5 py-1.5 text-xs text-slate-500 hover:text-slate-700 bg-white border border-slate-300 rounded-lg font-semibold transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          id="submit-new-employee-button"
                          className="px-3.5 py-1.5 text-xs text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg font-semibold transition shadow-sm cursor-pointer"
                        >
                          Add Employee
                        </button>
                      </div>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Search Bar & Status Filter */}
              <div className="relative mb-3">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search employees by name..."
                  id="employee-search-bar"
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:bg-white outline-none transition text-slate-700"
                  value={employeeSearch}
                  onChange={(e) => setEmployeeSearch(e.target.value)}
                />
              </div>

              {/* Running vs Suspended Directory Filter */}
              <div className="flex items-center gap-1.5 mb-4 overflow-x-auto pb-1" id="staff-directory-status-filter">
                <button
                  type="button"
                  id="filter-staff-all"
                  onClick={() => setStaffStatusFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    staffStatusFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Staff ({activeEmployees.length})
                </button>
                <button
                  type="button"
                  id="filter-staff-running"
                  onClick={() => setStaffStatusFilter('running')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    staffStatusFilter === 'running'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  Running ({runningEmployees.length})
                </button>
                <button
                  type="button"
                  id="filter-staff-suspended"
                  onClick={() => setStaffStatusFilter('suspended')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    staffStatusFilter === 'suspended'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  Suspended ({suspendedEmployees.length})
                </button>
              </div>

              {/* Employee list */}
              {activeEmployees.length === 0 ? (
                <div className="text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                  <Users className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                  <p className="text-slate-800 font-bold text-sm">Clean Launch Slate</p>
                  <p className="text-slate-500 text-xs mt-1 max-w-sm mx-auto">
                    All demo accounts have been removed. Register real staff members via the <strong className="text-slate-700">Register Staff</strong> portal, or click <strong className="text-slate-700">Add New Employee</strong> above.
                  </p>
                </div>
              ) : filteredSummaries.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  No employees matched your criteria.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSummaries.map(({ employee: emp, summary }) => {
                    const isSelected = selectedEmpId === emp.id;
                    const isSuspended = emp.status === 'suspended';
                    return (
                      <div
                        key={emp.id}
                        onClick={() => setSelectedEmpId(emp.id)}
                        className={`p-4 rounded-xl border transition cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 ${
                          isSelected
                            ? 'bg-indigo-50/50 border-indigo-200 ring-2 ring-indigo-500/10'
                            : isSuspended
                            ? 'bg-amber-50/30 border-amber-200/80 hover:bg-amber-50/60'
                            : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">{emp.name}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {emp.designation || (emp.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff')}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                isSuspended
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {isSuspended ? '● Suspended' : '● Running'}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              emp.employeeType === 'full-time'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}>
                              {emp.employeeType === 'full-time' ? 'Full-Time' : 'Part-Time'}
                            </span>
                            {(emp.unauthorizedAbsences?.length || 0) > 0 && (
                              <span className="px-1.5 py-0.5 bg-rose-50 text-rose-600 border border-rose-100 text-[10px] font-bold rounded-full">
                                {emp.unauthorizedAbsences.length} Absence(s)
                              </span>
                            )}
                            {emp.activeCheckIn && emp.activeCheckIn.date === todayStr && (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-extrabold rounded-full inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />
                                Checked In ({format24hTo12h(emp.activeCheckIn.clockIn)})
                              </span>
                            )}
                            {!isBossView && onToggleAttendanceEditLock && (
                              <button
                                type="button"
                                id={`dir-toggle-att-lock-${emp.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleAttendanceEditLock(emp.id, !emp.attendanceEditUnlocked);
                                }}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 transition cursor-pointer ${
                                  emp.attendanceEditUnlocked
                                    ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                }`}
                                title={
                                  emp.attendanceEditUnlocked
                                    ? 'Unlocked by Manager: Employee can edit 2+ days previous attendance. Click to Lock back to 2-day window.'
                                    : 'Locked (Default): Employee can only edit up to 2 days previous attendance. Click to Unlock for special cases.'
                                }
                              >
                                {emp.attendanceEditUnlocked ? (
                                  <>
                                    <Unlock className="w-2.5 h-2.5" /> Edit Unlocked (2+d)
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-2.5 h-2.5" /> Edit Locked (2d)
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                          
                          <div className="text-[11px] text-slate-400 font-medium">
                            {emp.email || `${(emp.name || 'staff').toLowerCase().replace(/\s+/g, '')}@company.com`}
                          </div>
                          
                          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1 font-medium">
                            {emp.employeeType === 'full-time' ? (
                              <>
                                <span className="flex items-center gap-1 font-semibold text-slate-700">
                                  <DollarSign className="w-3.5 h-3.5 text-slate-400" /> Fixed Salary: ${emp.fixedSalary}/mo
                                </span>
                                <span className="flex items-center gap-1 text-indigo-600 bg-indigo-50/70 border border-indigo-100 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                                  <Clock className="w-3 h-3 text-indigo-500" /> Duty: {emp.dutyStartTime || '09:00'} - {emp.dutyEndTime || '18:00'}
                                </span>
                                <span className="flex items-center gap-1 text-slate-600">
                                  OT Rate: ${emp.hourlyRate}/hr
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="flex items-center gap-1">
                                  <DollarSign className="w-3.5 h-3.5 text-slate-400" /> Rate: ${emp.hourlyRate}/hr
                                </span>
                                <span className="flex items-center gap-1 text-indigo-600 bg-indigo-50/70 border border-indigo-100 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                                  <Clock className="w-3 h-3 text-indigo-500" /> OT Window: {emp.dutyStartTime || '09:00'} - {emp.dutyEndTime || '18:00'}
                                </span>
                              </>
                            )}
                            <span className="flex items-center gap-1">
                              <Percent className="w-3.5 h-3.5 text-slate-400" /> Night Bonus: ${emp.nightBonus}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" /> Hours: {summary.totalHours} hrs {summary.overtimeHours > 0 && `(OT: +${summary.overtimeHours} hrs)`}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between w-full sm:w-auto sm:justify-end gap-4 border-t border-slate-100 sm:border-t-0 pt-3 sm:pt-0">
                          <div className="text-left sm:text-right">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Net Running Salary</span>
                            <span className={`text-base font-extrabold ${summary.netSalary < 0 ? 'text-rose-600' : 'text-slate-800'}`}>
                              {formatCurrency(summary.netSalary)}
                            </span>
                            {summary.netSalary < 0 && (
                              <span className="text-[9px] font-bold text-rose-500 uppercase tracking-tight block">
                                Advance Deficit
                              </span>
                            )}
                          </div>
                          <ChevronRight className={`w-5 h-5 text-slate-400 transition ${isSelected ? 'translate-x-1 text-indigo-500' : ''}`} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Focused Employee Side Column */}
          <div className="lg:col-span-5 space-y-6">
            {focusedEmployee ? (
              <div className="space-y-6">
                {/* Overview & Calculations */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                  <div className="flex justify-between items-start gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider block">Currently Selected</h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            focusedEmployee.status === 'suspended'
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {focusedEmployee.status === 'suspended' ? '● Suspended' : '● Running'}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-slate-900 text-xl mt-0.5">{focusedEmployee.name}</h3>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {focusedEmployee.designation || (focusedEmployee.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff')}
                        </span>
                        <span className="text-xs text-slate-400">Account Created: {focusedEmployee.createdAt}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      {!isBossView && onSendInvitationLink && focusedEmployee.email && (
                        <button
                          type="button"
                          disabled={sendingInviteEmail === focusedEmployee.email}
                          onClick={() => handleSendInviteLink(focusedEmployee.email, focusedEmployee.name)}
                          className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                          title={`Send password reset link to ${focusedEmployee.email}`}
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{sendingInviteEmail === focusedEmployee.email ? 'Sending...' : 'Send Reset Link'}</span>
                        </button>
                      )}
                      {/* Suspend / Reactivate Action Toggle */}
                      {!isBossView && onToggleEmployeeStatus && (
                        focusedEmployee.status === 'suspended' ? (
                          <button
                            type="button"
                            id={`toggle-status-${focusedEmployee.id}`}
                            onClick={() => onToggleEmployeeStatus(focusedEmployee.id, 'active')}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                            title="Reactivate employee (restore to active running status)"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Reactivate</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            id={`toggle-status-${focusedEmployee.id}`}
                            onClick={() => onToggleEmployeeStatus(focusedEmployee.id, 'suspended')}
                            className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                            title="Suspend employee (shift logs will be tracked separately in Suspended Shifts KPI)"
                          >
                            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Suspend</span>
                          </button>
                        )
                      )}

                      {isBossView ? (
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-500 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-200">
                          <Lock className="w-3.5 h-3.5 text-slate-400" /> Read-Only
                        </span>
                      ) : empToDeleteId === focusedEmployee.id ? (
                        <div className="flex items-center gap-1.5 bg-rose-50 px-3 py-2 rounded-xl border border-rose-200 text-[11px]">
                          <span className="font-bold text-rose-800">Confirm?</span>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEmployee(focusedEmployee.id);
                              setEmpToDeleteId('');
                              setSelectedEmpId('');
                            }}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-lg transition text-[10px] cursor-pointer"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEmpToDeleteId('')}
                            className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-extrabold rounded-lg transition text-[10px] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          id={`delete-employee-${focusedEmployee.id}`}
                          onClick={() => setEmpToDeleteId(focusedEmployee.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                          title="Remove Employee"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {(() => {
                    const focusedSalary = calculateEmployeeSalary(focusedEmployee, monthAttendances, monthAdvances);
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs text-slate-700">
                        <div className="font-bold text-slate-800 text-[11px] uppercase tracking-wider border-b border-slate-200 pb-1.5 flex justify-between items-center">
                          <span>Salary Calculation ({formatMonthDisplay(selectedMonth)})</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            focusedEmployee.employeeType === 'full-time'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                          }`}>
                            {focusedEmployee.employeeType === 'full-time' ? 'Full-Time Account' : 'Part-Time Account'}
                          </span>
                        </div>
                        
                        {focusedEmployee.employeeType === 'full-time' ? (
                          <>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Fixed base salary:</span>
                              <span className="font-semibold text-slate-800">${focusedEmployee.fixedSalary}</span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-slate-500">Fixed duty schedule:</span>
                              <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 text-[11px]">
                                {focusedEmployee.dutyStartTime || '09:00'} – {focusedEmployee.dutyEndTime || '18:00'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Overtime hours:</span>
                              <span className="font-semibold text-slate-800">
                                {focusedSalary.overtimeHours} hrs (+${focusedSalary.overtimePay})
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Night shift bonus:</span>
                              <span className="font-semibold text-slate-800">
                                {focusedSalary.nightShiftsCount} logged (+${focusedSalary.nightBonusTotal})
                              </span>
                            </div>
                            <div className="flex justify-between items-center bg-emerald-50/70 p-2 rounded-lg border border-emerald-200">
                              <span className="text-emerald-900 font-bold text-[11px]">Total Additions (OT + Night):</span>
                              <span className="font-extrabold text-emerald-800 text-xs">
                                +${focusedSalary.totalAdditionalPay}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-[10px] text-amber-800 bg-amber-50/60 p-2 rounded-lg border border-amber-200">
                              <span>Unworked / Missed hours:</span>
                              <span className="font-bold">
                                {focusedSalary.totalUnworkedHours} hrs ({focusedSalary.totalLateHours}h late, {focusedSalary.totalEarlyLeaveHours}h early) • $0 Ded
                              </span>
                            </div>


                          



                          </>
                        ) : (
                          <>
                            <div className="flex justify-between items-center">
                              <span className="text-slate-500">Assigned Shift & Break Time:</span>
                              <span className="font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 text-[11px] flex items-center gap-1">
                                <Coffee className="w-3 h-3 text-indigo-600" />
                                {focusedSalary.assignedShiftType} Shift &bull; {focusedSalary.breakTimeMinutes}m ({Math.round(focusedSalary.breakTimeMinutes / 60 * 100) / 100}h) Break &bull; {focusedSalary.breakMode === 'manual_checkbox' ? 'Checkbox' : 'Auto Window'}
                              </span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-slate-500">Fixed time (for OT calculation):</span>
                              <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                                {focusedEmployee.dutyStartTime || '09:00'} &ndash; {focusedEmployee.dutyEndTime || '18:00'}
                              </span>
                            </div>
                            {focusedSalary.totalBreakHours > 0 ? (
                              <div className="flex justify-between items-center bg-amber-50/70 p-2 rounded-lg border border-amber-200 text-[11px]">
                                <span className="text-amber-900 font-bold flex items-center gap-1">
                                  <Coffee className="w-3.5 h-3.5 text-amber-600" /> Break Time Deducted:
                                </span>
                                <span className="font-extrabold text-amber-900">
                                  -{focusedSalary.totalBreakHours} hrs ({focusedSalary.rawTotalHours}h raw &rarr; {focusedSalary.totalHours}h paid)
                                </span>
                              </div>
                            ) : (
                              <div className="flex justify-between items-center text-[10px] text-slate-500">
                                <span>Break deduction:</span>
                                <span>0h deducted (Raw: {focusedSalary.rawTotalHours} hrs)</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">Net paid hours (without break):</span>
                              <span className="font-semibold text-slate-800">
                                {focusedSalary.totalHours} paid hrs (${Math.round(focusedSalary.totalHours * focusedEmployee.hourlyRate * 100) / 100})
                              </span>
                            </div>
                            {focusedSalary.overtimeHours > 0 && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">Overtime hours:</span>
                                <span className="font-semibold text-emerald-700">
                                  {focusedSalary.overtimeHours} hrs (${focusedSalary.overtimePay})
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-slate-500">Night shift bonus:</span>
                              <span className="font-semibold text-slate-800">
                                {focusedSalary.nightShiftsCount} logged (+${focusedSalary.nightBonusTotal})
                              </span>
                            </div>
                          </>
                        )}
                        <div className="flex justify-between border-b border-slate-200 pb-2">
                          <span className="text-slate-500">Gross accrued earnings:</span>
                          <span className="font-bold text-slate-900">
                            ${focusedSalary.grossSalary}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Approved salary advances:</span>
                          <span className="font-bold text-rose-600">
                            -${focusedSalary.approvedAdvances}
                          </span>
                        </div>
                        <div className={`flex justify-between items-center p-2.5 rounded-lg border mt-2.5 text-[11px] ${
                          focusedSalary.netSalary < 0 
                            ? 'bg-rose-50 border-rose-200' 
                            : 'bg-indigo-50 border-indigo-100'
                        }`}>
                          <div>
                            <span className={`font-bold uppercase tracking-wider block ${
                              focusedSalary.netSalary < 0 ? 'text-rose-900' : 'text-indigo-950'
                            }`}>
                              Net running salary:
                            </span>
                            {focusedSalary.netSalary < 0 && (
                              <span className="text-[10px] text-rose-600 font-semibold">
                                Advances exceed gross by ${focusedSalary.deficitAmount}
                              </span>
                            )}
                          </div>
                          <span className={`text-sm font-extrabold ${
                            focusedSalary.netSalary < 0 ? 'text-rose-700' : 'text-indigo-700'
                          }`}>
                            {formatCurrency(focusedSalary.netSalary)}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      id={`btn-employee-report-${focusedEmployee.id}`}
                      onClick={() => {
                        setReportInitMode('single');
                        setReportInitEmployeeId(focusedEmployee.id);
                        setActiveSubTab('reports');
                      }}
                      className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Report & Graphical Chart</span>
                    </button>

                    {!isBossView && (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetCommsEmployeeId(focusedEmployee.id);
                          setActiveSubTab('communications');
                          onMarkMessagesRead?.('manager', focusedEmployee.id);
                        }}
                        className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Message {focusedEmployee.name.split(' ')[0]}</span>
                      </button>
                    )}
                  </div>

                  {/* Manager Lock / Unlock for Editing 2+ Days Previous Attendance */}
                  <div
                    id={`attendance-edit-lock-panel-${focusedEmployee.id}`}
                    className={`p-3.5 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      focusedEmployee.attendanceEditUnlocked
                        ? 'bg-emerald-50/80 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {focusedEmployee.attendanceEditUnlocked ? (
                          <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        )}
                        <span className="text-xs font-extrabold text-slate-900">
                          {focusedEmployee.attendanceEditUnlocked
                            ? 'Attendance Edit: UNLOCKED (Special Case Active)'
                            : 'Attendance Edit: LOCKED (Standard 2-Day Window)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium leading-snug">
                        {focusedEmployee.attendanceEditUnlocked
                          ? `${focusedEmployee.name} can currently edit or delete 2 or more days previous attendance. Lock again after special edits are finished.`
                          : `When locked, ${focusedEmployee.name} can only edit/delete up to 2 days previous attendance. Unlock in special cases to allow editing older records.`}
                      </p>
                    </div>
                    {!isBossView && onToggleAttendanceEditLock && (
                      <button
                        type="button"
                        id={`toggle-attendance-edit-lock-${focusedEmployee.id}`}
                        onClick={() =>
                          onToggleAttendanceEditLock(
                            focusedEmployee.id,
                            !focusedEmployee.attendanceEditUnlocked
                          )
                        }
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-2xs ${
                          focusedEmployee.attendanceEditUnlocked
                            ? 'bg-slate-900 hover:bg-slate-800 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {focusedEmployee.attendanceEditUnlocked ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Lock to 2 Days</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Unlock (&gt;2 Days Edit)</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Rates Override Panel (Collapsible) */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    id="toggle-override-rates-panel"
                    onClick={() => setShowOverridePanel((prev) => !prev)}
                    aria-expanded={showOverridePanel}
                    className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${showOverridePanel ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-600'}`}>
                        <Sliders className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 text-base leading-snug">Set / Override Compensation & Schedule</h4>
                        <p className="text-xs text-slate-400 font-medium">Set direct payroll rules and weekends.</p>
                      </div>
                    </div>
                    <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition ${showOverridePanel ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showOverridePanel ? 'rotate-180' : ''}`} />
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {showOverridePanel && (
                      <motion.div
                        key="override-rates-content"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-6 pt-2 border-t border-slate-100">
                  <form onSubmit={handleOverrideRatesSubmit} className="space-y-4" id="override-rates-form">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="col-span-2">
                        <label className="text-xs font-semibold text-slate-500 block mb-1">Designation (Set by Manager)</label>
                        <input
                          type="text"
                          id="admin-override-designation-input"
                          disabled={isBossView}
                          placeholder="e.g. Senior Accountant, Shift Lead, Office Assistant"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                          value={overrideDesignation}
                          onChange={(e) => setOverrideDesignation(e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-xs font-semibold text-slate-500 block mb-1">Employee Type</label>
                        <select
                          disabled={isBossView}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none h-[34px]"
                          value={overrideEmpType}
                          onChange={(e) => {
                            const val = e.target.value as 'part-time' | 'full-time';
                            setOverrideEmpType(val);
                            if (val === 'full-time') {
                              setOverrideDaysOff(['Sunday']);
                            } else {
                              setOverrideDaysOff(['Saturday', 'Sunday']);
                            }
                          }}
                        >
                          <option value="part-time">Part-Time (Hourly Wage)</option>
                          <option value="full-time">Full-Time (Fixed Salary + Overtime)</option>
                        </select>
                      </div>
                      {overrideEmpType === 'full-time' && (
                        <div className="col-span-2">
                          <label className="text-xs font-semibold text-slate-500 block mb-1">Fixed Monthly Salary ($)</label>
                          <input
                            type="number"
                            disabled={isBossView}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                            value={overrideFixedSalary}
                            onChange={(e) => setOverrideFixedSalary(e.target.value)}
                            min="0"
                            step="1"
                            required
                          />
                        </div>
                      )}
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">
                          {overrideEmpType === 'full-time' ? 'Duty Start Time' : 'Shift Start Time'}
                        </label>
                        <input
                          type="time"
                          disabled={isBossView}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                          value={overrideDutyStartTime}
                          onChange={(e) => {
                            setOverrideDutyStartTime(e.target.value);
                            const shift = detectShiftType(e.target.value, overrideDutyEndTime);
                            setOverrideAssignedShift(shift);
                          }}
                          required
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">
                          {overrideEmpType === 'full-time' ? 'Duty End Time' : 'Shift End Time'}
                        </label>
                        <input
                          type="time"
                          disabled={isBossView}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                          value={overrideDutyEndTime}
                          onChange={(e) => {
                            setOverrideDutyEndTime(e.target.value);
                            const shift = detectShiftType(overrideDutyStartTime, e.target.value);
                            setOverrideAssignedShift(shift);
                          }}
                          required
                        />
                      </div>
                      <div className="col-span-2 p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                              Break Time Duration (Default: 1 hr)
                            </label>
                            {overrideEmpType === 'full-time' && (
                              <p className="text-[10px] text-indigo-700 font-medium mt-0.5">
                                Full-time: break time only applies on off days (days off).
                              </p>
                            )}
                          </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-slate-500 font-medium">
                                {overrideBreakHours}h {overrideBreakMinutes}m
                              </span>
                              {/* Button with only the breaktime logo (coffee mug) */}
                              <button
                                type="button"
                                disabled={isBossView}
                                onClick={() => setShowOverrideAdvBreak(!showOverrideAdvBreak)}
                                title={showOverrideAdvBreak ? 'Hide full break settings' : 'Open full break settings'}
                                className={`p-1.5 rounded-lg border transition flex items-center justify-center cursor-pointer ${
                                  showOverrideAdvBreak
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white hover:bg-slate-100 text-indigo-600 border-indigo-200'
                                }`}
                              >
                                <Coffee className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                              Break Time Method
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                disabled={isBossView}
                                onClick={() => setOverrideBreakMode('scheduled')}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  overrideBreakMode === 'scheduled'
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                } ${isBossView ? 'opacity-60 cursor-not-allowed' : ''}`}
                              >
                                Auto Break Window
                              </button>
                              <button
                                type="button"
                                disabled={isBossView}
                                onClick={() => setOverrideBreakMode('manual_checkbox')}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  overrideBreakMode === 'manual_checkbox'
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                } ${isBossView ? 'opacity-60 cursor-not-allowed' : ''}`}
                              >
                                Fixed Hours + Checkbox
                              </button>
                            </div>
                            {overrideBreakMode === 'manual_checkbox' && (
                              <p className="text-[10px] text-indigo-700 bg-white/80 border border-indigo-100 rounded-lg px-2.5 py-1.5 font-medium">
                                Employee sees a checkbox (defaulting to their most frequent choice across previous shifts, or checked initially) to deduct or skip these break hours when logging attendance.
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1 flex-1">
                              <input
                                type="number"
                                disabled={isBossView}
                                min="0"
                                max="12"
                                value={overrideBreakHours}
                                onChange={(e) => setOverrideBreakHours(e.target.value)}
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 text-center focus:ring-2 focus:ring-indigo-500 outline-none"
                              />
                              <span className="text-[10px] font-bold text-slate-500">hrs</span>
                            </div>
                            <div className="flex items-center gap-1 flex-1">
                              <input
                                type="number"
                                disabled={isBossView}
                                min="0"
                                max="59"
                                step="5"
                                value={overrideBreakMinutes}
                                onChange={(e) => setOverrideBreakMinutes(e.target.value)}
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 text-center focus:ring-2 focus:ring-indigo-500 outline-none"
                              />
                              <span className="text-[10px] font-bold text-slate-500">mins</span>
                            </div>
                          </div>

                          {/* Full settings for breaktime: ONLY OPEN WHEN MANAGER TAPS COFFEE MUG LOGO */}
                          {showOverrideAdvBreak && (
                            <div className="pt-2 border-t border-indigo-100 space-y-3">
                              <div className={`grid grid-cols-1 ${overrideBreakMode === 'scheduled' ? 'sm:grid-cols-2' : ''} gap-3`}>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Assigned Shift Type
                                  </label>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      disabled={isBossView}
                                      onClick={() => setOverrideAssignedShift('Day')}
                                      className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                        overrideAssignedShift === 'Day'
                                          ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                      }`}
                                    >
                                      <Sun className="w-3.5 h-3.5" /> Day Shift
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBossView}
                                      onClick={() => setOverrideAssignedShift('Night')}
                                      className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                        overrideAssignedShift === 'Night'
                                          ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                      }`}
                                    >
                                      <Moon className="w-3.5 h-3.5" /> Night Shift
                                    </button>
                                  </div>
                                </div>

                                {overrideBreakMode === 'scheduled' && (
                                  <div className="p-2.5 bg-white rounded-xl border border-indigo-100/80 space-y-1.5">
                                    <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                      Break Period Window (Start & End)
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                      <div>
                                        <span className="text-[9px] font-bold text-slate-400 block mb-0.5">Start</span>
                                        <input
                                          type="time"
                                          disabled={isBossView}
                                          value={overrideBreakStart}
                                          onChange={(e) => setOverrideBreakStart(e.target.value)}
                                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                        />
                                      </div>
                                      <div>
                                        <span className="text-[9px] font-bold text-slate-400 block mb-0.5">End</span>
                                        <input
                                          type="time"
                                          disabled={isBossView}
                                          value={overrideBreakEnd}
                                          onChange={(e) => setOverrideBreakEnd(e.target.value)}
                                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">
                          {overrideEmpType === 'full-time' ? 'Overtime Rate ($/hr)' : 'Hourly Rate ($/hr)'}
                        </label>
                        <input
                          type="number"
                          id="admin-override-rate-input"
                          disabled={isBossView}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                          value={overrideRate}
                          onChange={(e) => setOverrideRate(e.target.value)}
                          min="0"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">Night Bonus ($)</label>
                        <input
                          type="number"
                          id="admin-override-bonus-input"
                          disabled={isBossView}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                          value={overrideBonus}
                          onChange={(e) => setOverrideBonus(e.target.value)}
                          min="0"
                          step="1"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-500 block mb-1">Customized Days Off / Weekend</label>
                      <div className="flex flex-wrap gap-1.5">
                        {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
                          const checked = overrideDaysOff.includes(day);
                          return (
                            <label
                              key={day}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[10px] font-bold select-none transition ${
                                isBossView ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                              } ${
                                checked
                                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                  : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={isBossView}
                                checked={checked}
                                onChange={() => {
                                  if (isBossView) return;
                                  if (checked) {
                                    setOverrideDaysOff(overrideDaysOff.filter((d) => d !== day));
                                  } else {
                                    setOverrideDaysOff([...overrideDaysOff, day]);
                                  }
                                }}
                                className="sr-only"
                              />
                              {day.slice(0, 3)}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {!isBossView && (
                      <button
                        type="submit"
                        id="save-override-rates"
                        className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold py-2.5 rounded-xl transition shadow-xs cursor-pointer"
                      >
                        Update Rates & Days Off
                      </button>
                    )}
                  </form>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Notifications Panel */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                  <h4 className="font-bold text-slate-900 text-base mb-1">Send Employee Notification</h4>
                  <p className="text-xs text-slate-400 mb-4">Post notice to employee dashboard.</p>
                  
                  {!isBossView && (
                    <form onSubmit={handleSendWarningSubmit} className="space-y-3" id="admin-warning-form">
                      <textarea
                        placeholder="e.g. Please log your shift for July 11."
                        id="warning-message-textarea"
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 outline-none min-h-[70px] resize-none"
                        value={warningMessage}
                        onChange={(e) => setWarningMessage(e.target.value)}
                        required
                      />
                      <button
                        type="submit"
                        id="send-warning-button"
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold py-2.5 rounded-xl transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Send Notice
                      </button>
                    </form>
                  )}
                  <AnimatePresence>
                    {warningSuccess && (
                      <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="bg-emerald-50 text-emerald-800 border border-emerald-100 p-2 text-xs rounded-lg mt-2.5 font-semibold text-center"
                        id="warning-success-alert"
                      >
                        {warningSuccess}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Unauthorized Absence Manager (Collapsible) */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    id="toggle-absence-manager-panel"
                    onClick={() => setShowAbsencePanel((prev) => !prev)}
                    aria-expanded={showAbsencePanel}
                    className="w-full p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${showAbsencePanel ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-600'}`}>
                        <CalendarX className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-slate-900 text-base leading-snug">Unauthorized Absence Manager</h4>
                          {(focusedEmployee.unauthorizedAbsences?.length || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
                              {focusedEmployee.unauthorizedAbsences.length} logged
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 font-medium">Mark unexcused absence dates.</p>
                      </div>
                    </div>
                    <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition ${showAbsencePanel ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-slate-50 border-slate-200 text-slate-500'}`}>
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showAbsencePanel ? 'rotate-180' : ''}`} />
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {showAbsencePanel && (
                      <motion.div
                        key="absence-manager-content"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-6 pt-4 border-t border-slate-100 space-y-4">

                  {!isBossView && (
                    <form onSubmit={handleMarkAbsenceSubmit} className="space-y-3" id="unauthorized-absence-form">
                      <div>
                        <label className="text-xs font-semibold text-slate-500 block mb-1">Absence Date</label>
                        <input
                          type="date"
                          id="absence-date-picker"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs text-slate-800 font-semibold"
                          value={absenceDate}
                          onChange={(e) => setAbsenceDate(e.target.value)}
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        id="mark-absence-button"
                        className="w-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold py-2.5 rounded-xl transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" /> Mark Unauthorized Absence
                      </button>
                    </form>
                  )}

                  <AnimatePresence>
                    {absenceError && (
                      <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="bg-rose-50 text-rose-800 border border-rose-200 p-2.5 text-xs rounded-xl font-medium"
                      >
                        {absenceError}
                      </motion.div>
                    )}
                    {absenceSuccess && (
                      <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="bg-emerald-50 text-emerald-800 border border-emerald-100 p-2.5 text-xs rounded-xl font-medium"
                      >
                        {absenceSuccess}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {(focusedEmployee.unauthorizedAbsences?.length || 0) > 0 && (
                    <div className="border-t border-slate-100 pt-3.5 space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Logged Absences:</span>
                      <div className="flex flex-wrap gap-2">
                        {focusedEmployee.unauthorizedAbsences.map((date) => (
                          <span
                            key={date}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-rose-50 border border-rose-100 text-rose-700 text-xs font-semibold rounded-full"
                          >
                            {date}
                            {!isBossView && (
                              <button
                                type="button"
                                id={`remove-absence-${date}`}
                                onClick={() => onRemoveUnauthorizedAbsence(focusedEmployee.id, date)}
                                className="text-rose-400 hover:text-rose-800 p-0.5 rounded-full cursor-pointer"
                                title="Clear Absence"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Shift Logs and Late Status Toggle */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                  {(() => {
                    const focusedEmpShifts = (selectedMonth === 'all' ? validAttendances : monthAttendances)
                      .filter((att) => att.employeeId === focusedEmployee.id);
                    return (
                      <>
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-slate-900 text-base mb-1">Shift Logs & Late Tracker</h4>
                          <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                            {formatMonthDisplay(selectedMonth)}: {focusedEmpShifts.length} Shift(s)
                          </span>
                        </div>

                        {focusedEmployee.status === 'suspended' && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2 font-medium">
                            <PauseCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>This employee is <strong>Suspended</strong>. Shifts are tracked separately under the Suspended Staff KPI.</span>
                          </div>
                        )}

                        {focusedEmpShifts.length === 0 ? (
                          <p className="text-xs text-slate-400 italic text-center py-4 bg-slate-50 rounded-lg">
                            No shifts logged for {formatMonthDisplay(selectedMonth)}.
                          </p>
                        ) : (
                          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                            {focusedEmpShifts.map((att) => {
                          const shiftMetrics = calculateFullTimeShiftMetrics(att, focusedEmployee);
                          const ftMetrics = focusedEmployee.employeeType === 'full-time'
                            ? shiftMetrics
                            : null;
                          const isShiftOnOffDay = focusedEmployee.employeeType === 'full-time'
                            ? Boolean(focusedEmployee.daysOff?.includes(getDayName(att.date)))
                            : false;
                          const breakInfo = focusedEmployee.employeeType === 'part-time' || isShiftOnOffDay
                            ? calculateShiftBreakAndPaidHours(att.clockIn, att.clockOut, focusedEmployee, att.breakTaken, att.date)
                            : null;
                          return (
                            <div key={att.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex justify-between items-center">
                              <div>
                                <div className="font-semibold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                  <span>{att.date}</span>
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    (att.shiftType || '').toLowerCase() === 'night'
                                      ? 'bg-purple-50 text-purple-700 border border-purple-100'
                                      : 'bg-amber-50 text-amber-700 border border-amber-100'
                                  }`}>
                                    {att.shiftType} Shift
                                  </span>
                                  {breakInfo && breakInfo.breakApplied && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                                      <Coffee className="w-3 h-3 text-amber-600" /> -{breakInfo.breakDeductedHours}h Break
                                    </span>
                                  )}
                                  {breakInfo && !breakInfo.breakApplied && breakInfo.breakMode === 'manual_checkbox' && att.breakTaken === false && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                      <Coffee className="w-3 h-3 text-emerald-600" /> Break unchecked
                                    </span>
                                  )}
                                  {ftMetrics ? (
                                    ftMetrics.totalAdditionalPay > 0 && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        +${ftMetrics.totalAdditionalPay} (
                                        {ftMetrics.overtimeHours > 0 ? `${ftMetrics.overtimeHours}h OT` : ''}
                                        {ftMetrics.overtimeHours > 0 && ftMetrics.nightBonusApplied ? ' + ' : ''}
                                        {ftMetrics.nightBonusApplied ? `$${ftMetrics.nightBonusPay} Night` : ''})
                                      </span>
                                    )
                                  ) : (
                                    shiftMetrics.overtimeHours > 0 && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        +{shiftMetrics.overtimeHours}h OT (${shiftMetrics.overtimePay})
                                      </span>
                                    )
                                  )}
                                  {ftMetrics && (
                                    ftMetrics.unworkedHours === 0 ? (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        0h Unworked
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                        {ftMetrics.unworkedHours}h Missed ($0 Ded)
                                      </span>
                                    )
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                                  {att.clockIn} &ndash; {att.clockOut} &bull;{' '}
                                  {breakInfo ? (
                                    breakInfo.breakApplied ? (
                                      <span>
                                        <strong className="text-slate-700">{breakInfo.paidHours} hrs paid</strong> ({breakInfo.rawHours}h raw, -{breakInfo.breakDeductedHours}h break)
                                      </span>
                                    ) : (
                                      <span>
                                        <strong className="text-slate-700">{breakInfo.paidHours} hrs paid</strong> (No break deducted &bull; {breakInfo.shiftType} shift)
                                      </span>
                                    )
                                  ) : (
                                    <span>{att.hoursWorked} hrs</span>
                                  )}
                                </div>
                              </div>
                              <div>
                                {!isBossView && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleLate && onToggleLate(att.id)}
                                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold transition flex items-center gap-1 cursor-pointer border ${
                                      att.isLate
                                        ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                    }`}
                                  >
                                    <AlertTriangle className={`w-3.5 h-3.5 ${att.isLate ? 'text-rose-500' : 'text-slate-400'}`} />
                                    {att.isLate ? 'LATE' : 'Mark Late'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
              </div>
            ) : activeEmployees.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-sm space-y-2">
                <ShieldCheck className="w-8 h-8 text-indigo-500 mx-auto" />
                <p className="font-bold text-slate-800">Ready for Live Team Onboarding</p>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  New personnel will appear here once registered or added. You can configure shifts, hourly rates, and customized days off.
                </p>
              </div>
            ) : (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 text-sm">
                Select an employee to review details.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Pending Registrations */}
      {activeSubTab === 'pending-approvals' && (
        <div className="space-y-6" id="pending-approvals-tab-content">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <div className="mb-6">
              <h3 className="font-bold text-slate-900 text-lg">New Account Registrations</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Review and approve employees who registered standard user accounts on ChronosPay.
              </p>
            </div>
            {pendingEmployees.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-slate-700 font-semibold text-sm">All Registrations Processed</p>
                <p className="text-slate-400 text-xs mt-1">There are no pending accounts waiting for approval.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                {pendingEmployees.map((pendingEmp) => {
                  const isConfiguring = showApproveForm && selectedPendingId === pendingEmp.id;
                  return (
                    <div key={pendingEmp.id} className="p-5 bg-white space-y-4">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                          <span className="font-extrabold text-slate-900 block text-base">{pendingEmp.name}</span>
                          <span className="text-[10px] text-indigo-600 font-extrabold inline-block mt-1.5 uppercase tracking-wider bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-lg">
                            Username: {pendingEmp.name}
                          </span>
                        </div>
                        {isBossView ? (
                          <span className="px-3.5 py-2 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-xs font-semibold flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-700" /> Pending Manager Onboarding
                          </span>
                        ) : (
                          <div className="flex gap-2.5 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPendingId(pendingEmp.id);
                                setShowApproveForm(!isConfiguring);
                                setPendingEmpDesignation(pendingEmp.designation || '');
                                setPendingEmpType(pendingEmp.employeeType || 'part-time');
                                setPendingEmpFixedSalary((pendingEmp.fixedSalary || 1500).toString());
                                setPendingEmpRate(pendingEmp.hourlyRate ? pendingEmp.hourlyRate.toString() : '20');
                                setPendingEmpBonus(pendingEmp.nightBonus ? pendingEmp.nightBonus.toString() : '50');
                                setPendingEmpDutyStartTime(pendingEmp.dutyStartTime || '09:00');
                                setPendingEmpDutyEndTime(pendingEmp.dutyEndTime || '18:00');
                                const defaultShift: ShiftType = pendingEmp.assignedShiftType || detectShiftType(pendingEmp.dutyStartTime || '09:00', pendingEmp.dutyEndTime || '18:00');
                                setPendingEmpAssignedShift(defaultShift);
                                const breakMins = typeof pendingEmp.breakTimeMinutes === 'number' ? pendingEmp.breakTimeMinutes : 60;
                                setPendingEmpBreakHours(Math.floor(breakMins / 60).toString());
                                setPendingEmpBreakMinutes((breakMins % 60).toString());
                                setPendingEmpBreakMode(pendingEmp.breakMode || 'scheduled');
                                setPendingEmpDaysOff(
                                  pendingEmp.daysOff && pendingEmp.daysOff.length > 0
                                    ? pendingEmp.daysOff
                                    : pendingEmp.employeeType === 'full-time'
                                    ? ['Sunday']
                                    : ['Saturday', 'Sunday']
                                );
                              }}
                              className={`flex-1 sm:flex-initial px-4 py-2 text-xs font-bold rounded-xl border transition cursor-pointer select-none text-center ${
                                isConfiguring
                                  ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
                                  : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                              }`}
                            >
                              {isConfiguring ? 'Close Panel' : 'Configure & Approve'}
                            </button>
                            {pendingToDeleteId === pendingEmp.id ? (
                              <div className="flex items-center gap-2 bg-rose-50 p-2.5 rounded-xl border border-rose-200 text-xs">
                                <span className="font-bold text-rose-800">Reject?</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteEmployee(pendingEmp.id);
                                    setPendingToDeleteId('');
                                  }}
                                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-lg text-[10px] cursor-pointer"
                                >
                                  Yes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingToDeleteId('')}
                                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-extrabold rounded-lg text-[10px] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingToDeleteId(pendingEmp.id)}
                                className="px-4 py-2 text-xs font-bold text-rose-600 hover:text-white hover:bg-rose-600 bg-white border border-rose-200 rounded-xl transition cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isConfiguring && (
                        <motion.form
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          onSubmit={(e) => handleApproveEmployeeSubmit(e, pendingEmp.id)}
                          className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4 mt-2"
                        >
                          {/* 1. Designation & Employment Type Selector */}
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                              Designation (Set by Manager)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Junior Associate, Support Specialist, Office Assistant"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none mb-3"
                              value={pendingEmpDesignation}
                              onChange={(e) => setPendingEmpDesignation(e.target.value)}
                              required
                            />
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                              Employment Classification
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingEmpType('part-time');
                                  if (pendingEmpDaysOff.length === 0 || (pendingEmpDaysOff.length === 1 && pendingEmpDaysOff.includes('Sunday'))) {
                                    setPendingEmpDaysOff(['Saturday', 'Sunday']);
                                  }
                                }}
                                className={`py-2.5 px-3.5 rounded-xl border text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                                  pendingEmpType === 'part-time'
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                <span>Part-Time (Hourly Wage)</span>
                                {pendingEmpType === 'part-time' && <Check className="w-4 h-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingEmpType('full-time');
                                  if (pendingEmpDaysOff.length === 0 || (pendingEmpDaysOff.includes('Saturday') && pendingEmpDaysOff.includes('Sunday'))) {
                                    setPendingEmpDaysOff(['Sunday']);
                                  }
                                }}
                                className={`py-2.5 px-3.5 rounded-xl border text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                                  pendingEmpType === 'full-time'
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                <span>Full-Time (Fixed Monthly Salary)</span>
                                {pendingEmpType === 'full-time' && <Check className="w-4 h-4" />}
                              </button>
                            </div>
                          </div>

                          {/* 2. Salary & Duty Time Fields */}
                          {pendingEmpType === 'full-time' ? (
                            <div className="space-y-4 pt-1">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Fixed Monthly Base ($)
                                  </label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpFixedSalary}
                                    onChange={(e) => setPendingEmpFixedSalary(e.target.value)}
                                    min="0"
                                    step="1"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Duty Shift Start
                                  </label>
                                  <input
                                    type="time"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpDutyStartTime}
                                    onChange={(e) => setPendingEmpDutyStartTime(e.target.value)}
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Duty Shift End
                                  </label>
                                  <input
                                    type="time"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpDutyEndTime}
                                    onChange={(e) => setPendingEmpDutyEndTime(e.target.value)}
                                    required
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Overtime (OT) Rate ($/hr)
                                  </label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpRate}
                                    onChange={(e) => setPendingEmpRate(e.target.value)}
                                    min="0"
                                    step="0.01"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Night Bonus ($/shift)
                                  </label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpBonus}
                                    onChange={(e) => setPendingEmpBonus(e.target.value)}
                                    min="0"
                                    step="1"
                                    required
                                  />
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-3 pt-1">
                              {/* Shift Start & End inputs */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Shift Start Time
                                  </label>
                                  <input
                                    type="time"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpDutyStartTime}
                                    onChange={(e) => {
                                      setPendingEmpDutyStartTime(e.target.value);
                                      const shift = detectShiftType(e.target.value, pendingEmpDutyEndTime);
                                      setPendingEmpAssignedShift(shift);
                                    }}
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Shift End Time
                                  </label>
                                  <input
                                    type="time"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpDutyEndTime}
                                    onChange={(e) => {
                                      setPendingEmpDutyEndTime(e.target.value);
                                      const shift = detectShiftType(pendingEmpDutyStartTime, e.target.value);
                                      setPendingEmpAssignedShift(shift);
                                    }}
                                    required
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Hourly Pay Rate ($/hr)
                                  </label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpRate}
                                    onChange={(e) => setPendingEmpRate(e.target.value)}
                                    min="0"
                                    step="0.01"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                    Night Bonus ($/shift)
                                  </label>
                                  <input
                                    type="number"
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={pendingEmpBonus}
                                    onChange={(e) => setPendingEmpBonus(e.target.value)}
                                    min="0"
                                    step="1"
                                    required
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Break Time Duration with Coffee Mug Button for full settings (Full-time: off days only) */}
                          <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                  Break Time Duration (Default: 1 hr)
                                </label>
                                {pendingEmpType === 'full-time' && (
                                  <p className="text-[10px] text-indigo-700 font-medium mt-0.5">
                                    Full-time: break time only applies on off days (days off).
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-slate-500 font-medium">
                                  {pendingEmpBreakHours}h {pendingEmpBreakMinutes}m
                                </span>
                                {/* Button with only the breaktime logo (coffee mug) */}
                                <button
                                  type="button"
                                  onClick={() => setShowPendingEmpAdvBreak(!showPendingEmpAdvBreak)}
                                  title={showPendingEmpAdvBreak ? 'Hide full break settings' : 'Open full break settings'}
                                  className={`p-1.5 rounded-lg border transition flex items-center justify-center cursor-pointer ${
                                    showPendingEmpAdvBreak
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                      : 'bg-white hover:bg-slate-100 text-indigo-600 border-indigo-200'
                                  }`}
                                >
                                  <Coffee className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                Break Time Method
                              </label>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPendingEmpBreakMode('scheduled')}
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                    pendingEmpBreakMode === 'scheduled'
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  Auto Break Window
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingEmpBreakMode('manual_checkbox')}
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                    pendingEmpBreakMode === 'manual_checkbox'
                                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  Fixed Hours + Checkbox
                                </button>
                              </div>
                              {pendingEmpBreakMode === 'manual_checkbox' && (
                                <p className="text-[10px] text-indigo-700 bg-white/80 border border-indigo-100 rounded-lg px-2.5 py-1.5 font-medium">
                                  Employee sees a checkbox (defaulting to their most frequent choice across previous shifts, or checked initially) to deduct or skip these break hours when logging attendance.
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="number"
                                  min="0"
                                  max="12"
                                  value={pendingEmpBreakHours}
                                  onChange={(e) => setPendingEmpBreakHours(e.target.value)}
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 text-center focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                                <span className="text-[10px] font-bold text-slate-500">hrs</span>
                              </div>
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="number"
                                  min="0"
                                  max="59"
                                  step="5"
                                  value={pendingEmpBreakMinutes}
                                  onChange={(e) => setPendingEmpBreakMinutes(e.target.value)}
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 text-center focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                                <span className="text-[10px] font-bold text-slate-500">mins</span>
                              </div>
                            </div>

                            {/* Full settings for breaktime: ONLY OPEN WHEN MANAGER TAPS COFFEE MUG LOGO */}
                            {showPendingEmpAdvBreak && (
                              <div className="pt-2 border-t border-indigo-100 space-y-3">
                                <div className={`grid grid-cols-1 ${pendingEmpBreakMode === 'scheduled' ? 'sm:grid-cols-2' : ''} gap-3`}>
                                  <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                                      Assigned Shift Type
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setPendingEmpAssignedShift('Day')}
                                        className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                          pendingEmpAssignedShift === 'Day'
                                            ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                        }`}
                                      >
                                        <Sun className="w-3.5 h-3.5" /> Day Shift
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setPendingEmpAssignedShift('Night')}
                                        className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                                          pendingEmpAssignedShift === 'Night'
                                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs'
                                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                        }`}
                                      >
                                        <Moon className="w-3.5 h-3.5" /> Night Shift
                                      </button>
                                    </div>
                                  </div>

                                  {pendingEmpBreakMode === 'scheduled' && (
                                    <div className="p-2.5 bg-white rounded-xl border border-indigo-100/80 space-y-1.5">
                                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                                        Break Period Window (Start & End)
                                      </label>
                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <span className="text-[9px] font-bold text-slate-400 block mb-0.5">Start</span>
                                          <input
                                            type="time"
                                            value={pendingEmpBreakStart}
                                            onChange={(e) => setPendingEmpBreakStart(e.target.value)}
                                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                          />
                                        </div>
                                        <div>
                                          <span className="text-[9px] font-bold text-slate-400 block mb-0.5">End</span>
                                          <input
                                            type="time"
                                            value={pendingEmpBreakEnd}
                                            onChange={(e) => setPendingEmpBreakEnd(e.target.value)}
                                            className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* 3. Days Off Selection */}
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                              Designated Weekly Days Off
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
                                const isDayOff = pendingEmpDaysOff.includes(day);
                                return (
                                  <button
                                    key={day}
                                    type="button"
                                    onClick={() => {
                                      if (isDayOff) {
                                        setPendingEmpDaysOff(pendingEmpDaysOff.filter((d) => d !== day));
                                      } else {
                                        setPendingEmpDaysOff([...pendingEmpDaysOff, day]);
                                      }
                                    }}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition cursor-pointer ${
                                      isDayOff
                                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                    }`}
                                  >
                                    {day.slice(0, 3)}
                                  </button>
                                );
                              })}
                            </div>
                            <p className="text-[11px] text-slate-400 font-medium mt-1">
                              Selected days are counted as scheduled rest days. Shifts logged on these days are treated as rest-day work.
                            </p>
                          </div>

                          {/* 4. Optional Onboarding Note */}
                          <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                              Welcome & Onboarding Note (Optional)
                            </label>
                            <input
                              type="text"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                              placeholder="e.g. Welcome aboard! Your schedule and payroll profile are now active."
                              value={pendingEmpWelcome}
                              onChange={(e) => setPendingEmpWelcome(e.target.value)}
                            />
                          </div>

                          {/* 5. Action Buttons */}
                          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-200/60">
                            <button
                              type="button"
                              onClick={() => setShowApproveForm(false)}
                              className="px-3.5 py-2 text-xs text-slate-600 hover:text-slate-800 bg-white border border-slate-200 hover:border-slate-300 rounded-xl font-bold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-4 py-2 text-xs text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve & Add to Payroll</span>
                            </button>
                          </div>
                        </motion.form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Advance Requests */}
      {activeSubTab === 'advances' && (
        <div className="space-y-6" id="advances-tab-content">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-slate-900 text-lg sm:text-xl">Salary Advance Requests</h3>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-500" /> Arranged by Time
                  </span>
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  Sorted submissions with running balance checks.
                </p>
              </div>
              <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAdvanceViewMode('table')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                    advanceViewMode === 'table' ? 'bg-white text-indigo-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" /> Table
                </button>
                <button
                  type="button"
                  onClick={() => setAdvanceViewMode('timeline')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                    advanceViewMode === 'timeline' ? 'bg-white text-indigo-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <History className="w-3.5 h-3.5" /> Timeline
                </button>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-4">
                <span className="text-2xl font-black text-amber-950 block">{pendingAdvancesCount}</span>
                <span className="text-xs font-medium text-amber-800">Pending Requests</span>
              </div>
              <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl p-4">
                <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider block">Latest</span>
                <div className="text-sm font-extrabold text-slate-900 mt-1">
                  {latestAdvance ? `$${latestAdvance.amount} (${latestAdvanceEmp?.name || 'Staff'})` : 'None'}
                </div>
              </div>
              <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-4">
                <span className="text-2xl font-black text-emerald-950 block">{formatCurrency(totalOfficeApprovedAdvances)}</span>
                <span className="text-xs font-medium text-emerald-800">Total Approved</span>
              </div>
            </div>

            {/* Advance Table */}
            {sortedAndFilteredAdvances.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-sm">No advance requests found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse" id="advances-table-admin">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-400 text-xs font-bold uppercase">
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Time & Date</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {sortedAndFilteredAdvances.map((adv) => {
                      const emp = employees.find((e) => e.id === adv.employeeId);
                      const { dateFormatted, timeFormatted } = formatAdvanceDateTime(adv.date, adv.time, adv.createdAt);
                      return (
                        <tr key={adv.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4 font-bold text-slate-900">{emp?.name || 'Staff'}</td>
                          <td className="py-3.5 px-4 text-xs">
                            <span className="font-bold text-slate-800">{timeFormatted}</span>
                            <span className="text-slate-400 block">{dateFormatted}</span>
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-slate-900">
                            <div>${adv.amount.toFixed(2)}</div>
                            {adv.reason && (
                              <p className="text-[11px] font-medium text-slate-500 italic mt-0.5 max-w-xs break-words" title={adv.reason}>
                                “{adv.reason}”
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              adv.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : adv.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {adv.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {!isBossView && adv.status === 'pending' ? (
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => onApproveAdvance(adv.id)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                                >
                                  <Check className="w-3 h-3 inline" /> Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRejectAdvance(adv.id)}
                                  className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                                >
                                  <X className="w-3 h-3 inline" /> Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Closed</span>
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
        </div>
      )}

      {/* Tab 4: Auto-Absence Tracker */}
      {activeSubTab === 'absences' && (() => {
        const todayDayName = getDayName(todayStr);
        const scheduledTodayStaff = runningEmployees.filter(
          (emp) => !(emp.daysOff || []).includes(todayDayName)
        );
        const presentTodayStaff = scheduledTodayStaff.filter((emp) =>
          isEmployeeWorkingOnDate(emp, validAttendances, todayStr)
        );
        const absentTodayStaff = scheduledTodayStaff.filter(
          (emp) => !isEmployeeWorkingOnDate(emp, validAttendances, todayStr)
        );
        const dayOffTodayStaff = runningEmployees.filter((emp) =>
          (emp.daysOff || []).includes(todayDayName)
        );

        const filteredAutoAbsences = autoAbsences.filter((a) => {
          if (absenceEmpFilter !== 'all' && a.employeeId !== absenceEmpFilter) return false;
          if (absenceTypeFilter === 'today' && !a.isToday) return false;
          return true;
        });

        const filteredConfirmedAbsences = confirmedUnauthorizedList.filter((c) => {
          if (absenceEmpFilter !== 'all' && c.employeeId !== absenceEmpFilter) return false;
          if (absenceTypeFilter === 'today' && c.date !== todayStr) return false;
          return true;
        });

        const totalMissedDutyHours = filteredAutoAbsences.reduce(
          (sum, a) => sum + (a.missedDutyHours || 0),
          0
        );

        return (
          <div className="space-y-6" id="absences-tab-content">
            {/* Top Summary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Auto-Detected Missing Shifts
                  </span>
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-amber-700 font-mono">
                    {filteredAutoAbsences.length}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">unlogged workdays</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {totalMissedDutyHours} hrs scheduled duty unworked in scan window
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Confirmed Unauthorized
                  </span>
                  <CalendarOff className="w-4 h-4 text-rose-600" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-rose-700 font-mono">
                    {filteredConfirmedAbsences.length}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">official records</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Marked on employee profiles & notified via inbox
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Today&apos;s Schedule ({todayDayName})
                  </span>
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-emerald-700 font-mono">
                    {presentTodayStaff.length}/{scheduledTodayStaff.length}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">working today</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {absentTodayStaff.length} not checked in • {dayOffTodayStaff.length} on scheduled day off
                </p>
              </div>

              <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-950 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Live Check-In Status
                  </span>
                  <Clock className="w-4 h-4 text-indigo-400" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-white font-mono">
                    {liveCheckedInEmployeesToday.length}
                  </span>
                  <span className="text-xs font-semibold text-emerald-400">currently clocked in</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 truncate">
                  {liveCheckedInEmployeesToday.length > 0
                    ? liveCheckedInEmployeesToday
                        .map((e) => `${e.name} (${format24hTo12h(e.activeCheckIn?.clockIn || '')})`)
                        .join(', ')
                    : 'Check-In button automatically updates live presence'}
                </p>
              </div>
            </div>

            {/* Main Automatic Absence Control Center */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold text-slate-900 text-lg">
                      Automatic Absence Tracker & Schedule Audit
                    </h3>
                    <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full text-xs font-bold">
                      Real-Time Schedule Engine
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 mt-1">
                    Automatically cross-checks every active employee&apos;s customized days off, fixed attendance hours, live Check-In state, and shift logs up to <strong>{todayStr}</strong>.
                  </p>
                </div>

                {/* Bulk Action Button for Manager */}
                {!isBossView && filteredAutoAbsences.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      id="bulk-log-absences-button"
                      onClick={() => {
                        filteredAutoAbsences.forEach((alert) => {
                          onAddUnauthorizedAbsence(alert.employeeId, alert.date);
                        });
                        triggerAbsenceFeedback(
                          `Confirmed and logged ${filteredAutoAbsences.length} unauthorized absence(s) and notified staff.`
                        );
                      }}
                      className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <CalendarOff className="w-3.5 h-3.5" />
                      <span>Confirm All ({filteredAutoAbsences.length}) as Unauthorized</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Filter & Configuration Bar */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                {/* Audit Window */}
                <div className="md:col-span-3">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                    Audit Lookback Window
                  </label>
                  <div className="grid grid-cols-4 gap-1 bg-white p-1 rounded-xl border border-slate-200">
                    {(
                      [
                        { id: '7d', label: '7 Days' },
                        { id: '14d', label: '14 Days' },
                        { id: '30d', label: '30 Days' },
                        { id: 'month', label: 'Month' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAbsenceWindowMode(opt.id)}
                        className={`py-1.5 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                          absenceWindowMode === opt.id
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Employee Filter */}
                <div className="md:col-span-3">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                    Filter by Employee
                  </label>
                  <select
                    value={absenceEmpFilter}
                    onChange={(e) => setAbsenceEmpFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Running Staff ({runningEmployees.length})</option>
                    {runningEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.designation || emp.employeeType})
                      </option>
                    ))}
                  </select>
                </div>

                {/* View Mode Filter */}
                <div className="md:col-span-3">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                    Absence Category
                  </label>
                  <select
                    value={absenceTypeFilter}
                    onChange={(e) =>
                      setAbsenceTypeFilter(
                        e.target.value as 'all' | 'detected' | 'confirmed' | 'today'
                      )
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All (Auto-Detected + Confirmed)</option>
                    <option value="detected">Unlogged Auto-Detected Only ({filteredAutoAbsences.length})</option>
                    <option value="confirmed">Confirmed Unauthorized Only ({filteredConfirmedAbsences.length})</option>
                    <option value="today">Today&apos;s Missing Shifts Only ({todayStr})</option>
                  </select>
                </div>

                {/* Smart Audit Options */}
                <div className="md:col-span-3 flex flex-col justify-center gap-1.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={absenceIncludeToday}
                      onChange={(e) => setAbsenceIncludeToday(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Include Today ({todayStr})</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={absenceRespectJoinDate}
                      onChange={(e) => setAbsenceRespectJoinDate(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Only After Account Join Date</span>
                  </label>
                </div>
              </div>

              {absenceTrackerFeedback && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{absenceTrackerFeedback}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAbsenceTrackerFeedback('')}
                    className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Per-Employee Attendance & Absence Compliance Overview */}
              <div className="space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-600" />
                  Staff Schedule & Today&apos;s Live Attendance Status ({todayStr} • {todayDayName})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {runningEmployees
                    .filter((emp) => absenceEmpFilter === 'all' || emp.id === absenceEmpFilter)
                    .map((emp) => {
                      const isDayOffToday = (emp.daysOff || []).includes(todayDayName);
                      const isCheckedInNow = Boolean(
                        emp.activeCheckIn && emp.activeCheckIn.date === todayStr
                      );
                      const todayEmpShifts = validAttendances.filter(
                        (a) => a.employeeId === emp.id && a.date === todayStr
                      );
                      const empAutoAbsencesCount = autoAbsences.filter(
                        (a) => a.employeeId === emp.id
                      ).length;
                      const empConfirmedCount = (emp.unauthorizedAbsences || []).length;

                      return (
                        <div
                          key={emp.id}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-900 text-sm block">
                                {emp.name}
                              </span>
                              <span className="text-[11px] text-indigo-700 font-semibold">
                                {emp.designation ||
                                  (emp.employeeType === 'full-time'
                                    ? 'Full-Time Staff'
                                    : 'Part-Time Staff')}{' '}
                                • {emp.dutyStartTime || '09:00'}–{emp.dutyEndTime || '18:00'}
                              </span>
                            </div>
                            {isCheckedInNow ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />
                                Checked In ({format24hTo12h(emp.activeCheckIn!.clockIn)})
                              </span>
                            ) : todayEmpShifts.length > 0 ? (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                                {todayEmpShifts.length} Shift{todayEmpShifts.length > 1 ? 's' : ''} Today
                              </span>
                            ) : isDayOffToday ? (
                              <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded-full text-[10px] font-bold">
                                Day Off Today
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-full text-[10px] font-bold">
                                Not Checked In Today
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-200/80">
                            <span className="text-slate-500">
                              Days Off:{' '}
                              <strong className="text-slate-700">
                                {(emp.daysOff || []).length > 0
                                  ? emp.daysOff.map((d) => d.slice(0, 3)).join(', ')
                                  : 'None'}
                              </strong>
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] font-bold">
                                {empAutoAbsencesCount} Auto
                              </span>
                              <span className="px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded text-[10px] font-bold">
                                {empConfirmedCount} Logged
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Section 1: Auto-Detected Unlogged Absences Table */}
              {absenceTypeFilter !== 'confirmed' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Auto-Detected Missing Shifts ({filteredAutoAbsences.length})
                    </h4>
                  </div>

                  {filteredAutoAbsences.length === 0 ? (
                    <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                      <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                      <p className="text-slate-700 font-semibold text-sm">
                        Perfect Attendance in Selected Scan Window
                      </p>
                      <p className="text-slate-400 text-xs mt-1">
                        No unlogged scheduled workdays detected for the active filter criteria.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse" id="auto-absences-table">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] font-extrabold uppercase tracking-wider">
                            <th className="py-3 px-4">Employee & Designation</th>
                            <th className="py-3 px-4">Missing Date</th>
                            <th className="py-3 px-4">Scheduled Duty</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Manager Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredAutoAbsences.map((alert, idx) => (
                            <tr
                              key={`${alert.employeeId}-${alert.date}-${idx}`}
                              className="hover:bg-slate-50/80 transition"
                            >
                              <td className="py-3.5 px-4">
                                <span className="font-bold text-slate-900 block">
                                  {alert.employeeName}
                                </span>
                                <span className="text-[10px] text-indigo-600 font-semibold">
                                  {alert.designation} ({alert.employeeType})
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="font-mono font-bold text-slate-800 block">
                                  {alert.date}
                                </span>
                                <span className="text-[10px] text-slate-500 font-medium">
                                  {alert.dayOfWeek} •{' '}
                                  {alert.isToday
                                    ? 'Today'
                                    : `${alert.daysAgo} day${alert.daysAgo === 1 ? '' : 's'} ago`}
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                <span className="font-mono font-semibold text-slate-700 block">
                                  {alert.dutyStartTime} – {alert.dutyEndTime}
                                </span>
                                <span className="text-[10px] text-amber-700 font-bold">
                                  {alert.missedDutyHours} hrs scheduled
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                {alert.isToday ? (
                                  <span className="px-2.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[10px] font-bold">
                                    No Check-In Today Yet
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-[10px] font-bold">
                                    Missing Workday Shift
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                {!isBossView ? (
                                  <div className="flex justify-end items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onAddUnauthorizedAbsence(alert.employeeId, alert.date);
                                        triggerAbsenceFeedback(
                                          `Logged unauthorized absence for ${alert.employeeName} on ${alert.date}.`
                                        );
                                      }}
                                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer transition shadow-2xs"
                                    >
                                      Log Unauthorized
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onAddUnauthorizedAbsence(alert.employeeId, alert.date);
                                        onSendWarning(
                                          alert.employeeId,
                                          `Official Attendance Warning: No check-in or shift log was recorded on your scheduled workday ${alert.date} (${alert.dayOfWeek}, ${alert.dutyStartTime}–${alert.dutyEndTime}).`
                                        );
                                        triggerAbsenceFeedback(
                                          `Logged absence & sent formal warning notice to ${alert.employeeName}.`
                                        );
                                      }}
                                      className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold rounded-lg cursor-pointer transition"
                                      title="Log unauthorized absence and send a formal warning notice"
                                    >
                                      Log + Warn
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-slate-400 italic">
                                    Awaiting Manager Action
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Section 2: Confirmed Unauthorized Absences Ledger (with Forgive / Remove option) */}
              {absenceTypeFilter !== 'detected' && (
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                    <CalendarOff className="w-4 h-4 text-rose-600" />
                    Confirmed Unauthorized Absences Ledger ({filteredConfirmedAbsences.length})
                  </h4>

                  {filteredConfirmedAbsences.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-400">
                      No confirmed unauthorized absences on record for the selected filter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-rose-200 rounded-xl">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-rose-50/70 border-b border-rose-200 text-rose-900 text-[10px] font-extrabold uppercase tracking-wider">
                            <th className="py-3 px-4">Employee</th>
                            <th className="py-3 px-4">Absence Date</th>
                            <th className="py-3 px-4">Day of Week</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-rose-100 text-xs">
                          {filteredConfirmedAbsences.map((item, i) => (
                            <tr key={`${item.employeeId}-${item.date}-${i}`} className="hover:bg-rose-50/30">
                              <td className="py-3 px-4">
                                <span className="font-bold text-slate-900 block">
                                  {item.employeeName}
                                </span>
                                <span className="text-[10px] text-slate-500">
                                  {item.designation}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono font-bold text-rose-800">
                                {item.date}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{item.dayOfWeek}</td>
                              <td className="py-3 px-4">
                                <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded-full text-[10px] font-bold">
                                  Confirmed Unauthorized
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                {!isBossView && onRemoveUnauthorizedAbsence ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRemoveUnauthorizedAbsence(item.employeeId, item.date);
                                      triggerAbsenceFeedback(
                                        `Excused and removed unauthorized absence for ${item.employeeName} on ${item.date}.`
                                      );
                                    }}
                                    className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-lg cursor-pointer transition"
                                  >
                                    Excuse / Remove
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-400 italic">Recorded</span>
                                )}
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
        );
      })()}

      {/* Tab 5: Communications */}
      {activeSubTab === 'communications' && (
        <div className="space-y-6" id="admin-communications-tab-content">
          <MessagingCenter
            currentUser={currentUser || {
              id: isBossView ? 'boss-user' : 'mgr-user',
              name: isBossView ? 'Company Owner' : 'Operations Manager',
              email: isBossView ? 'owner@company.com' : 'manager@company.com',
              role: isBossView ? 'boss' : 'manager',
            }}
            messages={messages}
            onSendMessage={onSendMessage || (() => {})}
            onMarkRead={onMarkMessagesRead}
            employees={employees}
            initialTargetEmployeeId={targetCommsEmployeeId}
          />
        </div>
      )}

      {/* Tab: Company Announcements */}
      {activeSubTab === 'announcements' && (
        <div className="space-y-6" id="admin-announcements-tab-content">
          <AnnouncementsPanel
            announcements={announcements}
            currentUser={currentUser || {
              id: isBossView ? 'boss-user' : 'mgr-user',
              name: isBossView ? 'Company Owner' : 'Operations Manager',
              email: isBossView ? 'owner@company.com' : 'manager@company.com',
              role: isBossView ? 'boss' : 'manager',
            }}
            onCreateAnnouncement={onCreateAnnouncement}
            onUpdateAnnouncement={onUpdateAnnouncement}
            onDeleteAnnouncement={onDeleteAnnouncement}
            onAddComment={onAddAnnouncementComment || (() => {})}
            onDeleteComment={onDeleteAnnouncementComment}
          />
        </div>
      )}

      {/* Tab: Other Costs / Manager Expenses */}
      {activeSubTab === 'expenses' && (
        <ExpensesPanel
          expenses={expenses}
          currentUser={currentUser}
          managers={managers}
          bosses={bosses}
          company={company}
          currencySymbol={activeCurrencySymbol}
          currencyCode={activeCurrencyCode}
          selectedMonth={selectedMonth}
          periodLabel={formatMonthDisplay(selectedMonth)}
          totalPayrollCost={totalOfficeNetLiability}
          onAddExpense={async (exp) => {
            if (onAddExpense) {
              await onAddExpense(exp);
              const expMonth = exp.date?.slice(0, 7);
              if (expMonth && selectedMonth !== 'all' && selectedMonth !== expMonth) {
                setSelectedMonth(expMonth);
              }
            }
          }}
          onUpdateExpense={async (exp) => {
            if (onUpdateExpense) {
              await onUpdateExpense(exp);
              const expMonth = exp.date?.slice(0, 7);
              if (expMonth && selectedMonth !== 'all' && selectedMonth !== expMonth) {
                setSelectedMonth(expMonth);
              }
            }
          }}
          onDeleteExpense={onDeleteExpense || (() => {})}
        />
      )}

      {/* Tab 6: Reports & Graphical Analytics Center */}
      {activeSubTab === 'reports' && (
        <div className="space-y-6" id="admin-reports-tab-content">
          <ReportsCenter
            employees={employees}
            attendances={attendances}
            advances={advances}
            expenses={expenses}
            managers={managers}
            bosses={bosses}
            company={company}
            currencySymbol={activeCurrencySymbol}
            currencyCode={activeCurrencyCode}
            selectedMonth={selectedMonth}
            availableMonths={availableMonths}
            onSelectMonth={setSelectedMonth}
            initialReportMode={reportInitMode}
            initialEmployeeId={reportInitEmployeeId || focusedEmployee?.id}
            formatMonthDisplay={formatMonthDisplay}
          />
        </div>
      )}

      {/* Tab 7: Operations Managers Delegation (Boss Only) */}
      {isBossView && activeSubTab === 'managers' && (
        <div className="space-y-6" id="admin-managers-management-tab">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-amber-900 to-slate-900 text-white p-6 rounded-2xl shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-extrabold uppercase tracking-wider">
                    Executive Authority Only
                  </span>
                  <span className="text-slate-400 text-xs">• Chief Executive Officer</span>
                </div>
                <h3 className="text-xl font-black text-white tracking-tight flex items-center gap-2.5">
                  <ShieldCheck className="w-6 h-6 text-amber-400" />
                  Operations Managers Appointment & Removal
                </h3>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  Only the Executive Boss has the authority to appoint and remove Operations Managers by email address.
                  Appointed managers can log in with their assigned email to audit staff attendance, approve advance requests, manage shifts, and communicate with employees.
                </p>
              </div>

              <div className="bg-white/10 backdrop-blur-xs px-4 py-3 rounded-xl border border-white/10 text-center sm:text-right shrink-0">
                <span className="text-[11px] text-slate-300 font-semibold block">Active Managers</span>
                <span className="text-2xl font-black text-amber-300 font-mono">{uniqueManagers.length}</span>
              </div>
            </div>
          </div>

          {/* Manager Addition Form Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">Appoint New Operations Manager</h4>
                <p className="text-xs text-slate-500">Set an initial password. A Firebase email verification link will be sent to the manager&apos;s email address.</p>
              </div>
            </div>

            {assignSuccessMsg && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{assignSuccessMsg}</span>
              </div>
            )}

            {assignErrorMsg && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{assignErrorMsg}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAssignErrorMsg('');
                setAssignSuccessMsg('');

                const trimmedEmail = assignManagerEmail.trim().toLowerCase();
                const trimmedName = assignManagerName.trim();
                const trimmedPassword = assignManagerPassword.trim();

                if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
                  setAssignErrorMsg('Please enter a valid manager email address.');
                  return;
                }
                if (trimmedPassword.length < 6) {
                  setAssignErrorMsg('Initial password is required and must be at least 6 characters.');
                  return;
                }
                if (currentUser?.email && trimmedEmail === currentUser.email.toLowerCase()) {
                  setAssignErrorMsg('You are already the company owner/boss and cannot be added as manager.');
                  return;
                }
                if (managers.some((m) => m.email.toLowerCase() === trimmedEmail)) {
                  setAssignErrorMsg(`Manager with email "${trimmedEmail}" is already appointed.`);
                  return;
                }

                if (onAssignManager) {
                  try {
                    const res: any = await onAssignManager(
                      trimmedEmail,
                      trimmedName || undefined,
                      trimmedPassword
                    );
                    setAssignSuccessMsg(
                      res?.message || `Appointed ${trimmedName || trimmedEmail} and sent verification email.`
                    );
                    setAssignManagerEmail('');
                    setAssignManagerName('');
                    setAssignManagerPassword('');
                    setTimeout(() => setAssignSuccessMsg(''), 6000);
                  } catch (err: any) {
                    setAssignErrorMsg(err?.message || 'Failed to appoint manager.');
                  }
                }
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-3.5"
            >
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Manager Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <AtSign className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={assignManagerEmail}
                    onChange={(e) => setAssignManagerEmail(e.target.value)}
                    placeholder="e.g. ops.lead@company.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Full Name / Title <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={assignManagerName}
                  onChange={(e) => setAssignManagerName(e.target.value)}
                  placeholder="e.g. Samantha Vance"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Initial Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={assignManagerPassword}
                  onChange={(e) => setAssignManagerPassword(e.target.value)}
                  placeholder="Initial password (min 6 chars)"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition"
                />
              </div>

              <div className="md:col-span-2 flex items-end">
                <button
                  type="submit"
                  className="w-full py-2.5 px-3 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm hover:shadow transition cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Appoint</span>
                </button>
              </div>
            </form>
          </div>

          {/* Current Appointed Managers Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">Appointed Operations Managers</h4>
                <p className="text-xs text-slate-500">
                  Authorized managerial accounts with full staff administration, approvals, and messaging permissions.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-white border border-slate-200 px-3 py-1 rounded-lg self-start sm:self-auto">
                {uniqueManagers.length} Authorized {uniqueManagers.length === 1 ? 'Manager' : 'Managers'}
              </span>
            </div>

            {uniqueManagers.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                  <UserX className="w-6 h-6" />
                </div>
                <h5 className="font-bold text-slate-800 text-sm">No Operations Managers Appointed</h5>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Use the appointment form above to delegate managerial responsibilities to a trusted team member.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                      <th className="py-3 px-4">Manager Profile</th>
                      <th className="py-3 px-4">Email Address</th>
                      <th className="py-3 px-4">Appointed At</th>
                      <th className="py-3 px-4">Authorized By</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Executive Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {uniqueManagers.map((mgr, idx) => (
                      <tr key={mgr.id ? `${mgr.id}-${idx}` : `mgr-${mgr.email}-${idx}`} className="hover:bg-slate-50/60 transition">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-extrabold flex items-center justify-center text-xs shrink-0 border border-amber-200">
                              {(mgr.name || mgr.email).charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block">
                                {mgr.name || 'Operations Manager'}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">ID: {mgr.id}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-mono text-slate-700 bg-slate-100 px-2 py-1 rounded text-[11px] font-semibold">
                            {mgr.email}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                          {mgr.assignedAt ? new Date(mgr.assignedAt).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          }) : 'System Default'}
                        </td>

                        <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                          <span className="font-medium text-slate-700">{mgr.assignedBy || 'Executive Director'}</span>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          {mgr.emailVerified ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Email Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                              Pending Verification
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {managerToRemoveId === mgr.id ? (
                            <div className="inline-flex items-center gap-1.5 bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                              <span className="font-bold text-rose-800 text-[11px]">Confirm Revoke?</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (onRemoveManager) {
                                    onRemoveManager(mgr.id);
                                    setManagerToRemoveId('');
                                  }
                                }}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-lg text-[10px] transition cursor-pointer"
                              >
                                Yes, Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setManagerToRemoveId('')}
                                className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-[10px] transition cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2 justify-end flex-wrap">
                              {onSendInvitationLink && (
                                <button
                                  type="button"
                                  disabled={sendingInviteEmail === mgr.email}
                                  onClick={() => handleSendInviteLink(mgr.email, mgr.name)}
                                  className="px-3 py-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 border border-indigo-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                                  title={`Send password reset link to ${mgr.email}`}
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>{sendingInviteEmail === mgr.email ? 'Sending...' : 'Send Reset Link'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setManagerToRemoveId(mgr.id)}
                                className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                                title="Revoke manager access"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Remove Manager</span>
                              </button>
                            </div>
                          )}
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

      {/* Tab 7: Executive Bosses Management (Boss Only) */}
      {isBossView && activeSubTab === 'bosses' && (
        <div className="space-y-6" id="bosses-management-tab-content">
          {/* Header Card */}
          <div className="bg-gradient-to-r from-amber-900 via-amber-800 to-slate-900 text-white p-6 rounded-2xl shadow-sm border border-amber-800/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Crown className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Executive Leadership & Boss Delegation</h3>
                  <p className="text-xs text-amber-200/90 mt-0.5 max-w-2xl leading-relaxed">
                    Appoint executive partners or co-directors with full executive audit oversight. Authorized bosses can inspect payroll, review worker hours, and send executive directives.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 bg-amber-400/20 border border-amber-400/40 text-amber-200 font-extrabold text-xs rounded-xl self-start sm:self-auto shrink-0">
                {uniqueBosses.length} {uniqueBosses.length === 1 ? 'Executive Boss' : 'Executive Bosses'}
              </span>
            </div>
          </div>

          {/* Add Boss Form Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <UserPlus className="w-5 h-5 text-amber-600" />
              <h4 className="font-extrabold text-slate-900 text-sm">Appoint New Executive Boss</h4>
            </div>

            {assignBossSuccessMsg && (
              <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-800 font-bold">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{assignBossSuccessMsg}</span>
              </div>
            )}

            {assignBossErrorMsg && (
              <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800 font-bold">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{assignBossErrorMsg}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAssignBossErrorMsg('');
                setAssignBossSuccessMsg('');

                const trimmedEmail = assignBossEmail.trim().toLowerCase();
                const trimmedName = assignBossName.trim();
                const trimmedPassword = assignBossPassword.trim();

                if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
                  setAssignBossErrorMsg('Please enter a valid email address.');
                  return;
                }
                if (trimmedPassword.length < 6) {
                  setAssignBossErrorMsg('Initial password is required and must be at least 6 characters.');
                  return;
                }

                if (bosses.some((b) => b.email.toLowerCase() === trimmedEmail)) {
                  setAssignBossErrorMsg(`An executive boss with email "${trimmedEmail}" is already registered.`);
                  return;
                }

                if (onAddBoss) {
                  try {
                    const res: any = await onAddBoss(trimmedEmail, trimmedName || undefined, trimmedPassword || undefined);
                    setAssignBossSuccessMsg(
                      res?.message || `Appointed ${trimmedName || trimmedEmail} and sent an invitation link.`
                    );
                    setAssignBossEmail('');
                    setAssignBossName('');
                    setAssignBossPassword('');
                    setTimeout(() => setAssignBossSuccessMsg(''), 6000);
                  } catch (err: any) {
                    setAssignBossErrorMsg(err?.message || 'Failed to appoint boss.');
                  }
                }
              }}
              className="grid grid-cols-1 md:grid-cols-12 gap-3.5"
            >
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Boss Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <AtSign className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={assignBossEmail}
                    onChange={(e) => setAssignBossEmail(e.target.value)}
                    placeholder="e.g. partner.director@company.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Full Name / Title <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={assignBossName}
                  onChange={(e) => setAssignBossName(e.target.value)}
                  placeholder="e.g. Marcus Vance (Co-Director)"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Initial Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={assignBossPassword}
                  onChange={(e) => setAssignBossPassword(e.target.value)}
                  placeholder="Initial password (min 6 chars)"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-medium text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500 transition"
                />
              </div>

              <div className="md:col-span-2 flex items-end">
                <button
                  type="submit"
                  className="w-full py-2.5 px-3 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm hover:shadow transition cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Appoint Boss</span>
                </button>
              </div>
            </form>
          </div>

          {/* Current Executive Leadership Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">Current Executive Leadership</h4>
                <p className="text-xs text-slate-500">
                  Accounts with executive boss authority. Co-directors can also appoint and manage executive access.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-white border border-slate-200 px-3 py-1 rounded-lg self-start sm:self-auto">
                {uniqueBosses.length} {uniqueBosses.length === 1 ? 'Executive' : 'Executives'}
              </span>
            </div>

            {uniqueBosses.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                  <Crown className="w-6 h-6" />
                </div>
                <h5 className="font-bold text-slate-800 text-sm">No Additional Bosses Appointed</h5>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Use the appointment form above to delegate executive oversight to an executive partner or co-director.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                      <th className="py-3 px-4">Executive Profile</th>
                      <th className="py-3 px-4">Email Address</th>
                      <th className="py-3 px-4">Appointed At</th>
                      <th className="py-3 px-4">Authorized By</th>
                      <th className="py-3 px-4 text-center">Authority Level</th>
                      <th className="py-3 px-4 text-right">Leadership Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {uniqueBosses.map((boss, idx) => {
                      const isSelfBoss =
                        currentUser?.email && boss.email.toLowerCase() === currentUser.email.toLowerCase();
                      return (
                        <tr key={boss.id ? `${boss.id}-${idx}` : `boss-${boss.email}-${idx}`} className="hover:bg-slate-50/60 transition">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-amber-500 text-white font-extrabold flex items-center justify-center text-xs shrink-0 border border-amber-600 shadow-2xs">
                                <Crown className="w-4 h-4" />
                              </div>
                              <div>
                                <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                                  {boss.name || 'Executive Owner'}
                                  {isSelfBoss && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 rounded">
                                      You
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">ID: {boss.id}</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-mono text-slate-700 bg-slate-100 px-2 py-1 rounded text-[11px] font-semibold">
                              {boss.email}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                            {boss.assignedAt ? new Date(boss.assignedAt).toLocaleDateString(undefined, {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric'
                            }) : '—'}
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                            <span className="font-medium text-slate-700">{boss.assignedBy || 'Company Owner'}</span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            {boss.emailVerified ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                Email Verified
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                Pending Verification
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            {bossToRemoveId === boss.id ? (
                              <div className="inline-flex items-center gap-1.5 bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                                <span className="font-bold text-rose-800 text-[11px]">
                                  {isSelfBoss ? 'Remove self & sign out?' : 'Confirm Revoke?'}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (onRemoveBoss) {
                                      await onRemoveBoss(boss.id);
                                      setBossToRemoveId('');
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-lg text-[10px] transition cursor-pointer"
                                >
                                  Yes, Remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setBossToRemoveId('')}
                                  className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg text-[10px] transition cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-2 justify-end flex-wrap">
                                {onSendInvitationLink && (
                                  <button
                                    type="button"
                                    disabled={sendingInviteEmail === boss.email}
                                    onClick={() => handleSendInviteLink(boss.email, boss.name)}
                                    className="px-3 py-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 border border-indigo-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                                    title={`Send password reset link to ${boss.email}`}
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{sendingInviteEmail === boss.email ? 'Sending...' : 'Send Reset Link'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setBossToRemoveId(boss.id)}
                                  className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                                  title="Revoke executive owner access"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove Owner</span>
                                </button>
                              </div>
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
        </div>
      )}

      {/* Floating Invite Link Toast */}
      <AnimatePresence>
        {inviteToast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 max-w-md ${
              inviteToast.type === 'success'
                ? 'bg-emerald-900 text-emerald-50 border-emerald-700'
                : 'bg-rose-900 text-rose-50 border-rose-700'
            }`}
          >
            {inviteToast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{inviteToast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
