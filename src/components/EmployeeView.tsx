import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  DollarSign,
  Clock,
  Moon,
  Sun,
  Plus,
  Trash2,
  Edit3,
  AlertTriangle,
  Send,
  HelpCircle,
  TrendingDown,
  Calendar,
  X,
  MessageSquare,
  Bell,
  CheckCircle2,
  Info,
  Volume2,
  Check,
  Mail,
  ShieldCheck,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  PauseCircle,
} from 'lucide-react';
import { Employee, Attendance, AdvanceRequest, EmployeeNotification, AuthUser, DirectMessage, MessageCategory } from '../types';
import MessagingCenter from './MessagingCenter';
import {
  detectShiftType,
  calculateHoursWorked,
  calculateEmployeeSalary,
  calculateFullTimeShiftMetrics,
  formatCurrency,
  playNotificationChime,
  ensureEmployeeNotifications,
  getAdvanceTimestamp,
} from '../utils';

interface EmployeeViewProps {
  employees: Employee[];
  attendances: Attendance[];
  advances: AdvanceRequest[];
  selectedEmployeeId: string;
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
    replyToId?: string;
  }) => void;
  onMarkMessagesRead?: (readerRole: 'boss' | 'manager' | 'employee', filterId?: string) => void;
  onSelectEmployee: (id: string) => void;
  onAddAttendance: (employeeId: string, date: string, clockIn: string, clockOut: string) => void;
  onEditAttendance: (id: string, date: string, clockIn: string, clockOut: string) => void;
  onDeleteAttendance: (id: string) => void;
  onAddAdvanceRequest: (employeeId: string, amount: number) => void;
  onClearWarning: (employeeId: string, index: number) => void;
  onRegisterEmployee: (name: string) => void;
  onMarkNotificationsRead?: (employeeId: string) => void;
  onDismissNotification?: (employeeId: string, notifId: string) => void;
}

export default function EmployeeView({
  employees,
  attendances,
  advances,
  selectedEmployeeId,
  currentUser,
  messages = [],
  onSendMessage,
  onMarkMessagesRead,
  onSelectEmployee,
  onAddAttendance,
  onEditAttendance,
  onDeleteAttendance,
  onAddAdvanceRequest,
  onClearWarning,
  onRegisterEmployee,
  onMarkNotificationsRead,
  onDismissNotification,
}: EmployeeViewProps) {
  const employee = employees.find((e) => e.id === selectedEmployeeId) || employees[0];
  const [employeeTab, setEmployeeTab] = useState<'shifts' | 'advances' | 'inbox' | 'messages'>('shifts');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState<Attendance | null>(null);

  // Unread direct messages from Manager to this employee
  const employeeUnreadMessagesCount = messages.filter(
    (m) =>
      m.recipientRole === 'employee' &&
      (!m.recipientId || m.recipientId === employee?.id || m.recipientId === 'all') &&
      !m.read
  ).length;

  // Registration State
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [registerName, setRegisterName] = useState('');

  // Form states - Add Attendance
  const [addDate, setAddDate] = useState(new Date().toISOString().split('T')[0]);
  const [addClockIn, setAddClockIn] = useState('09:00');
  const [addClockOut, setAddClockOut] = useState('17:00');

  // Form states - Edit Attendance
  const [editDate, setEditDate] = useState('');
  const [editClockIn, setEditClockIn] = useState('');
  const [editClockOut, setEditClockOut] = useState('');

  // Salary advance request state
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceSuccessMsg, setAdvanceSuccessMsg] = useState('');

  useEffect(() => {
    if (employee) {
      setAdvanceSuccessMsg('');
    }
  }, [selectedEmployeeId, employee]);

  // Resolve employee notifications list with read/unread tracking
  const notifications: EmployeeNotification[] = Array.isArray(employee?.notifications) && employee.notifications.length > 0
    ? employee.notifications
    : (employee ? ensureEmployeeNotifications(employee) : []);
  const unreadNotifs = notifications.filter((n) => !n.read);
  const unreadCount = unreadNotifs.length;
  const alertedNotifIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!employee || !employee.isApproved) return;
    const newUnread = unreadNotifs.filter((n) => !alertedNotifIdsRef.current.has(n.id));
    if (newUnread.length > 0) {
      playNotificationChime();
      newUnread.forEach((n) => alertedNotifIdsRef.current.add(n.id));
    }
  }, [employee, unreadNotifs]);

  useEffect(() => {
    if (employeeTab === 'inbox' && unreadCount > 0 && employee?.id) {
      const timer = setTimeout(() => {
        onMarkNotificationsRead?.(employee.id);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [employeeTab, unreadCount, employee?.id, onMarkNotificationsRead]);

  if (!employee) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl shadow-sm border border-slate-100">
        <User className="w-12 h-12 mx-auto text-slate-400 mb-3" />
        <p className="text-slate-600 font-medium">No employees registered yet.</p>
        <p className="text-slate-400 text-sm mt-1">Please sign in as Manager to configure personnel.</p>
      </div>
    );
  }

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

  const currentMonthKey = new Date().toISOString().slice(0, 7);

  // All attendances and advances for this employee
  const allEmpAttendances = useMemo(
    () => attendances.filter((a) => a.employeeId === employee.id),
    [attendances, employee.id]
  );
  const allEmpAdvances = useMemo(
    () => advances.filter((a) => a.employeeId === employee.id),
    [advances, employee.id]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    set.add(currentMonthKey);
    set.add('2026-07');
    allEmpAttendances.forEach((a) => {
      if (a.date && a.date.length >= 7) set.add(a.date.slice(0, 7));
    });
    allEmpAdvances.forEach((ad) => {
      if (ad.date && ad.date.length >= 7) set.add(ad.date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [currentMonthKey, allEmpAttendances, allEmpAdvances]);

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);

  const currentMonthIndex = availableMonths.indexOf(selectedMonth);
  const canGoNext = selectedMonth !== 'all' && currentMonthIndex > 0;
  const canGoPrev =
    selectedMonth !== 'all' && currentMonthIndex >= 0 && currentMonthIndex < availableMonths.length - 1;

  const goToNextMonth = () => {
    if (canGoNext) setSelectedMonth(availableMonths[currentMonthIndex - 1]);
  };
  const goToPreviousMonth = () => {
    if (canGoPrev) setSelectedMonth(availableMonths[currentMonthIndex + 1]);
  };

  const monthAttendances = useMemo(() => {
    if (selectedMonth === 'all') return allEmpAttendances;
    return allEmpAttendances.filter((a) => a.date.startsWith(selectedMonth));
  }, [allEmpAttendances, selectedMonth]);

  const monthAdvances = useMemo(() => {
    if (selectedMonth === 'all') return allEmpAdvances;
    return allEmpAdvances.filter((a) => a.date.startsWith(selectedMonth));
  }, [allEmpAdvances, selectedMonth]);

  const stats = calculateEmployeeSalary(employee, monthAttendances, monthAdvances);
  const employeeAttendances = useMemo(
    () => [...monthAttendances].sort((a, b) => b.date.localeCompare(a.date)),
    [monthAttendances]
  );
  const employeeAdvances = useMemo(
    () => [...monthAdvances].sort((a, b) => getAdvanceTimestamp(b) - getAdvanceTimestamp(a)),
    [monthAdvances]
  );

  const isSuspended = employee.status === 'suspended';

  const liveShiftTypeAdd = detectShiftType(addClockIn, addClockOut);
  const liveHoursAdd = calculateHoursWorked(addClockIn, addClockOut);
  const liveShiftTypeEdit = (editClockIn && editClockOut) ? detectShiftType(editClockIn, editClockOut) : 'Day';
  const liveHoursEdit = (editClockIn && editClockOut) ? calculateHoursWorked(editClockIn, editClockOut) : 0;

  const handleAddAttendanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      alert('Your account is currently suspended. Shift logging is disabled.');
      return;
    }
    if (addDate && addClockIn && addClockOut) {
      onAddAttendance(employee.id, addDate, addClockIn, addClockOut);
      setShowAddModal(false);
      setAddClockIn('09:00');
      setAddClockOut('17:00');
    }
  };

  const handleEditClick = (att: Attendance) => {
    if (isSuspended) return;
    setShowEditModal(att);
    setEditDate(att.date);
    setEditClockIn(att.clockIn);
    setEditClockOut(att.clockOut);
  };

  const handleEditAttendanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    if (showEditModal && editDate && editClockIn && editClockOut) {
      onEditAttendance(showEditModal.id, editDate, editClockIn, editClockOut);
      setShowEditModal(null);
    }
  };

  const handleAdvanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      alert('Your account is currently suspended. Advance requests are disabled.');
      return;
    }
    const amount = parseFloat(advanceAmount);
    if (!isNaN(amount) && amount > 0) {
      onAddAdvanceRequest(employee.id, amount);
      setAdvanceAmount('');
      setAdvanceSuccessMsg(`Request for $${amount} submitted successfully!`);
      setTimeout(() => setAdvanceSuccessMsg(''), 4000);
    }
  };

  return (
    <div className="space-y-8" id="employee-dashboard-container">
      {/* Registration Form Inline */}
      <AnimatePresence>
        {showRegisterForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <form onSubmit={(e) => {
              e.preventDefault();
              if (registerName.trim()) {
                onRegisterEmployee(registerName.trim());
                setRegisterName('');
                setShowRegisterForm(false);
              }
            }} className="bg-white p-5 rounded-2xl border border-indigo-200 space-y-3 shadow-xs" id="register-employee-form">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 text-sm">
                <Plus className="w-4 h-4 text-indigo-600" /> Choose Username to Create Account
              </div>
              <p className="text-xs text-slate-500">
                Please enter your username. The Manager will review and configure your starting wage rates and schedule.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="e.g. John Doe"
                  className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:ring-2 focus:ring-indigo-500 outline-none"
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  required
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 sm:flex-initial px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
                  >
                    Submit Registration
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRegisterForm(false)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Alert Bar for Unread Manager Notices */}
      {unreadCount > 0 && employeeTab !== 'inbox' && employee.isApproved && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-semibold text-amber-900 shadow-sm"
          id="warnings-compact-alert"
        >
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-200 text-amber-800">
                <Bell className="w-4 h-4" />
              </span>
              <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-amber-950">New Notice from Manager</span>
                <span className="px-1.5 py-0.5 bg-amber-200 text-amber-900 text-[10px] font-bold rounded-full">
                  {unreadCount} unread
                </span>
              </div>
              <p className="text-[11px] text-amber-800 font-medium mt-0.5 line-clamp-1">
                {unreadNotifs[unreadNotifs.length - 1]?.message || 'You have new notices or schedule adjustments from the Manager.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => playNotificationChime()}
              title="Test Bell Chime"
              className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-100 rounded-lg transition cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEmployeeTab('inbox');
                onMarkNotificationsRead?.(employee.id);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-xs transition cursor-pointer"
            >
              Open Inbox
            </button>
            <button
              type="button"
              onClick={() => onMarkNotificationsRead?.(employee.id)}
              className="text-amber-800 hover:text-amber-950 font-semibold text-xs px-2 py-1.5 rounded-lg hover:bg-amber-100 transition cursor-pointer"
            >
              Mark read
            </button>
          </div>
        </motion.div>
      )}

      {!employee.isApproved ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center max-w-xl mx-auto space-y-4 my-10" id="pending-approval-state">
          <div className="bg-indigo-50 text-indigo-600 p-4 rounded-full w-16 h-16 mx-auto flex items-center justify-center">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>
          <h3 className="text-xl font-bold text-slate-900">Registration Pending Approval</h3>
          <p className="text-slate-500 text-sm leading-relaxed">
            Hi <span className="font-semibold text-slate-800">{employee.name}</span>, your account has been registered successfully!
          </p>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-left text-xs text-slate-600 space-y-2.5">
            <span className="font-bold text-slate-700 block">Next Steps:</span>
            <div className="flex gap-2 items-start">
              <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold flex items-center justify-center shrink-0">1</span>
              <span>The Manager will see your username <span className="font-semibold text-slate-800">"{employee.name}"</span> in the Admin Panel's pending registrations queue.</span>
            </div>
            <div className="flex gap-2 items-start">
              <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold flex items-center justify-center shrink-0">2</span>
              <span>The Manager will configure your pay rate, customized weekend, and add you to the payroll.</span>
            </div>
            <div className="flex gap-2 items-start">
              <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold flex items-center justify-center shrink-0">3</span>
              <span>Once approved, your full dashboard and logging abilities unlock automatically.</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 italic">An operations manager will review and onboard this account shortly.</p>
        </div>
      ) : (
        <>
          {/* Suspended Notice Banner */}
          {employee.status === 'suspended' && (
            <div className="bg-amber-50 border border-amber-300 p-4 rounded-2xl flex items-start sm:items-center gap-3 text-amber-900 shadow-2xs" id="employee-suspended-banner">
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0 text-amber-700">
                <PauseCircle className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-900">Account Suspended</span>
                  <span className="text-[10px] font-bold bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">Read-Only Archive</span>
                </div>
                <p className="text-xs text-amber-800 mt-0.5 font-medium">
                  Your staff account has been suspended by management. Shift logging and advance requests are restricted. Your previous month records, wages, and shift history remain preserved for your review below.
                </p>
              </div>
            </div>
          )}

          {/* Month Selector for Employee Historical Viewing */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4" id="employee-month-selector">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Payroll & Shift Period
                </div>
                <div className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <span>{formatMonthDisplay(selectedMonth)}</span>
                  {selectedMonth === currentMonthKey && (
                    <span className="text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                      Current Month
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                id="emp-prev-month-btn"
                onClick={goToPreviousMonth}
                disabled={!canGoPrev}
                className="px-3 py-2 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                title="View previous month history"
              >
                <ChevronLeft className="w-4 h-4" /> Prev Month
              </button>

              <select
                id="emp-month-dropdown"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Select historical month"
                className="px-3.5 py-2 bg-white text-slate-800 border border-slate-200 rounded-xl text-xs font-extrabold outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-2xs"
              >
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthDisplay(m)}
                  </option>
                ))}
                <option value="all">All Months (Cumulative)</option>
              </select>

              <button
                type="button"
                id="emp-next-month-btn"
                onClick={goToNextMonth}
                disabled={!canGoNext}
                className="px-3 py-2 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs"
                title="View next month history"
              >
                Next Month <ChevronRight className="w-4 h-4" />
              </button>

              {selectedMonth !== currentMonthKey && (
                <button
                  type="button"
                  id="emp-jump-current-month-btn"
                  onClick={() => setSelectedMonth(currentMonthKey)}
                  className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-extrabold transition cursor-pointer shadow-2xs"
                >
                  Jump to Current
                </button>
              )}
            </div>
          </div>

          {/* Core Financial & Attendance Stats Dashboard */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" id="stats-dashboard-grid">
            {/* Card 1: Running Salary */}
            <div className={`p-6 rounded-2xl shadow-md text-white border relative overflow-hidden transition ${
              stats.isDeficit
                ? 'bg-gradient-to-br from-rose-900 to-rose-950 border-rose-900'
                : 'bg-gradient-to-br from-indigo-900 to-indigo-950 border-indigo-950'
            }`}>
              <div className="absolute right-0 bottom-0 translate-x-4 translate-y-4 opacity-10">
                <DollarSign className="w-40 h-40" />
              </div>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold uppercase tracking-wider block ${
                  stats.isDeficit ? 'text-rose-200' : 'text-indigo-200'
                }`}>
                  Running / Net Salary
                </span>
                {stats.isDeficit && (
                  <span className="text-[10px] font-bold bg-rose-500/30 text-rose-200 border border-rose-400/30 px-2 py-0.5 rounded-full" id="advance-deficit-pill">
                    Advance Deficit
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1 mt-2">
                <span className={`text-4xl font-extrabold ${stats.isDeficit ? 'text-rose-100' : ''}`} id="net-salary-value">
                  {formatCurrency(stats.netSalary)}
                </span>
                <span className={`text-xs font-semibold ${stats.isDeficit ? 'text-rose-300' : 'text-indigo-300'}`}>USD</span>
              </div>
              <p className={`text-xs mt-2 font-medium ${stats.isDeficit ? 'text-rose-200' : 'text-indigo-200'}`}>
                {stats.isDeficit ? (
                  <span>
                    Advances (${stats.approvedAdvances}) exceed gross (${stats.grossSalary}). Subsequent shifts will automatically offset this balance.
                  </span>
                ) : (
                  <span>Calculated as Gross minus approved advances.</span>
                )}
              </p>
            </div>

            {/* Card 2: Total Hours Worked */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5">
                <Clock className="w-28 h-28 text-slate-800" />
              </div>
              <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">
                {employee.employeeType === 'full-time' ? 'Total Logged & Overtime' : 'Total Hours'}
              </span>
              <div className="flex items-baseline gap-1 mt-2">
                <span className="text-3xl font-extrabold text-slate-900" id="total-hours-value">{stats.totalHours}</span>
                <span className="text-slate-500 text-xs font-semibold">Hrs</span>
              </div>
              <div className="flex items-center gap-2.5 mt-2 text-xs font-semibold flex-wrap">
                <span className="text-amber-600 flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5" /> {stats.dayHours} Day
                </span>
                <span className="text-indigo-600 flex items-center gap-1">
                  <Moon className="w-3.5 h-3.5" /> {stats.nightHours} Night
                </span>
                {employee.employeeType === 'full-time' && stats.overtimeHours > 0 && (
                  <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 text-[10px] font-bold">
                    +{stats.overtimeHours} hrs OT
                  </span>
                )}
              </div>
            </div>

            {/* Card 3: Gross Salary Earned */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5">
                <DollarSign className="w-28 h-28 text-slate-800" />
              </div>
              <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">Gross Earned</span>
              <div className="flex items-baseline gap-1 mt-2">
                <span className="text-3xl font-extrabold text-slate-900" id="gross-salary-value">${stats.grossSalary}</span>
                <span className="text-slate-500 text-xs font-semibold">USD</span>
              </div>
              <p className="text-xs text-slate-500 mt-2 font-medium">
                {employee.employeeType === 'full-time' ? (
                  <span>Fixed Base (${employee.fixedSalary}) + OT (${stats.overtimePay}) + Night (${stats.nightBonusTotal})</span>
                ) : (
                  <span>(Hours × Rate) + {stats.nightShiftsCount} Night bonus(es)</span>
                )}
              </p>
            </div>

            {/* Card 4: Advance Requests Summary */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5">
                <TrendingDown className="w-28 h-28 text-slate-800" />
              </div>
              <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block">Salary Advances</span>
              <div className="flex items-baseline gap-1 mt-2">
                <span className="text-3xl font-extrabold text-slate-900" id="approved-advances-value">${stats.approvedAdvances}</span>
                <span className="text-slate-500 text-xs font-semibold">Approved</span>
              </div>
              <p className="text-xs text-slate-500 mt-2 font-medium">
                Pending: <span className="text-amber-600 font-semibold">${stats.pendingAdvances}</span>
              </p>
            </div>
          </div>

          {/* Full-Time Schedule, Overtime & Missed Hours Audit Banner */}
          {employee.employeeType === 'full-time' && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3" id="full-time-duty-audit-banner">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Full-Time Duty Schedule & Attendance Audit</h4>
                    <p className="text-xs text-slate-500">Fixed monthly salary with tracked duty hours, overtime pay, and missed duty audit</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-lg flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Fixed Base: ${employee.fixedSalary}/month
                  </span>
                  <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-semibold rounded-lg">
                    Duty Window: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
                {/* 1: Duty Schedule */}
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Scheduled Duty Hours</div>
                  <div className="text-base font-extrabold text-slate-800">
                    {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">
                    Fixed daily duty window configured by Manager.
                  </p>
                </div>

                {/* 2: Overtime & Night Additions */}
                <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200/80 space-y-1">
                  <div className="flex justify-between items-center text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                    <span>OT & Night Additions</span>
                    <span className="text-xs font-extrabold text-emerald-800">
                      +${(stats.overtimePay || 0) + (stats.nightBonusTotal || 0)}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-emerald-950">
                    +${stats.overtimePay} OT <span className="text-xs font-semibold text-emerald-600">({stats.overtimeHours}h @ ${employee.hourlyRate}/hr)</span>
                  </div>
                  <p className="text-[10px] text-emerald-800 font-medium">
                    {stats.nightShiftsCount > 0 ? (
                      <span>+${stats.nightBonusTotal} Night Bonus ({stats.nightShiftsCount} shifts) added to OT</span>
                    ) : (
                      <span>Night bonus ($40/shift) automatically adds with overtime.</span>
                    )}
                  </p>
                </div>

                {/* 3: Missed / Unworked Duty Hours */}
                <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200/80 space-y-1">
                  <div className="flex justify-between items-center text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                    <span>Unworked / Missed Hours</span>
                    <span className="text-xs font-extrabold text-amber-900">{stats.totalUnworkedHours || 0} hrs</span>
                  </div>
                  <div className="text-[11px] text-amber-800 font-semibold">
                    <span>Late: {stats.totalLateHours || 0}h • Early leave: {stats.totalEarlyLeaveHours || 0}h</span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-200 px-1.5 py-0.5 rounded-md w-fit">
                    <Check className="w-3 h-3 text-emerald-600" />
                    Fixed Base Protected: $0 Ded
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">
                    Audited for performance; does not reduce monthly salary.
                  </p>
                </div>

                



                {/* 4: Guaranteed Fixed Base */}
                <div className="p-3.5 bg-indigo-50/60 rounded-xl border border-indigo-200/80 space-y-1">
                  <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">Fixed Monthly Salary</div>
                  <div className="text-base font-extrabold text-indigo-950">
                    ${employee.fixedSalary?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-[10px] text-indigo-600 font-semibold flex items-center gap-1">
                    <Check className="w-3 h-3 text-indigo-500" /> Guaranteed Base
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">
                    Protected monthly rate before overtime and bonuses.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Employee Workspace Sub-Tabs navigation */}
          <div className="flex border-b border-slate-200 overflow-x-auto gap-2 mb-6" id="employee-workspace-tabs">
            <button
              type="button"
              onClick={() => setEmployeeTab('shifts')}
              className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 shrink-0 cursor-pointer ${
                employeeTab === 'shifts'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <Clock className="w-4 h-4" /> Attendance & Shifts
            </button>
            <button
              type="button"
              onClick={() => setEmployeeTab('advances')}
              className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 shrink-0 cursor-pointer ${
                employeeTab === 'advances'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <DollarSign className="w-4 h-4" /> Compensation & Advances
            </button>
            <button
              type="button"
              id="tab-employee-inbox"
              onClick={() => {
                setEmployeeTab('inbox');
                onMarkNotificationsRead?.(employee.id);
              }}
              className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 shrink-0 relative cursor-pointer ${
                employeeTab === 'inbox'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <MessageSquare className="w-4 h-4" /> Inbox & Announcements
              {unreadCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full shadow-xs flex items-center gap-1">
                  <Bell className="w-2.5 h-2.5" /> {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              id="tab-employee-messages"
              onClick={() => {
                setEmployeeTab('messages');
                onMarkMessagesRead?.('employee', employee.id);
              }}
              className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 shrink-0 relative cursor-pointer ${
                employeeTab === 'messages'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <Mail className="w-4 h-4" /> Message Manager
              {employeeUnreadMessagesCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full shadow-xs flex items-center gap-1 animate-pulse">
                  <Mail className="w-2.5 h-2.5" /> {employeeUnreadMessagesCount}
                </span>
              )}
            </button>
          </div>

          {/* Active tab contents rendering */}
          {employeeTab === 'shifts' && (
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200" id="attendance-tab-content">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">
                    My Attendance & Shift Logs
                  </h3>
                  <p className="text-sm text-slate-500">
                    Showing {formatMonthDisplay(selectedMonth)} • {employeeAttendances.length} shift(s) logged
                  </p>
                </div>
                <button
                  type="button"
                  id="log-shift-button"
                  disabled={isSuspended}
                  onClick={() => {
                    if (isSuspended) return;
                    setShowAddModal(true);
                  }}
                  className={`w-full sm:w-auto text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 ${
                    isSuspended
                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                  }`}
                  title={isSuspended ? 'Logging restricted while suspended' : 'Log New Shift'}
                >
                  <Plus className="w-4 h-4" />
                  {isSuspended ? 'Logging Disabled (Suspended)' : 'Log New Shift'}
                </button>
              </div>

              {/* Attendance Table */}
              {employeeAttendances.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-xl">
                  <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-600 font-medium text-sm">No shifts logged yet.</p>
                  <p className="text-slate-400 text-xs mt-1">Click the "Log New Shift" button above to get started.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse" id="attendance-table-employee">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">In Time</th>
                        <th className="py-3 px-4">Out Time</th>
                        <th className="py-3 px-4">Shift Type</th>
                        <th className="py-3 px-4 text-center">Duration</th>
                        <th className="py-3 px-4 text-right">
                          {employee.employeeType === 'full-time' ? 'Shift Additional Pay' : 'Est. Shift Pay'}
                        </th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {employeeAttendances.map((att) => {
                        const ftMetrics = employee.employeeType === 'full-time'
                          ? calculateFullTimeShiftMetrics(att, employee)
                          : null;
                        return (
                          <tr key={att.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-3.5 px-4">
                              <span className="font-semibold text-slate-900 block">{att.date}</span>
                              {ftMetrics && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {ftMetrics.overtimeHours > 0 && (
                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[9px] font-bold">
                                      +{ftMetrics.overtimeHours}h OT (+${ftMetrics.overtimePay})
                                    </span>
                                  )}
                                  {ftMetrics.nightBonusApplied && (
                                    <span className="px-1.5 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded text-[9px] font-bold">
                                      +${ftMetrics.nightBonusPay} Night Bonus
                                    </span>
                                  )}
                                  {ftMetrics.unworkedHours === 0 ? (
                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-bold inline-flex items-center gap-0.5">
                                      <Check className="w-2.5 h-2.5 text-emerald-600" /> 0h Unworked (Duty Met)
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[9px] font-bold inline-flex items-center gap-0.5">
                                      <AlertCircle className="w-2.5 h-2.5 text-amber-600" /> {ftMetrics.unworkedHours}h Missed ({ftMetrics.lateHours > 0 ? `${ftMetrics.lateHours}h late` : ''}{ftMetrics.earlyLeaveHours > 0 ? ` ${ftMetrics.earlyLeaveHours}h early` : ''}) - $0 Ded
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono text-xs">{att.clockIn}</td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono text-xs">{att.clockOut}</td>
                            <td className="py-3.5 px-4">
                              {att.shiftType === 'Night' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-bold rounded-full">
                                  <Moon className="w-3 h-3 text-indigo-500" /> Night Shift
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 border border-amber-100 text-amber-700 text-xs font-bold rounded-full">
                                  <Sun className="w-3 h-3 text-amber-500" /> Day Shift
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center font-bold text-slate-800 text-xs">
                              {att.hoursWorked} <span className="text-slate-400 font-normal text-[10px]">hrs</span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {ftMetrics ? (
                                ftMetrics.totalAdditionalPay > 0 ? (
                                  <div>
                                    <span className="font-extrabold text-emerald-700 text-xs block">
                                      +${ftMetrics.totalAdditionalPay}
                                    </span>
                                    <span className="text-[10px] text-emerald-600 font-medium block">
                                      {ftMetrics.overtimeHours > 0 && `+$${ftMetrics.overtimePay} OT`}
                                      {ftMetrics.overtimeHours > 0 && ftMetrics.nightBonusApplied && ' + '}
                                      {ftMetrics.nightBonusApplied && `+$${ftMetrics.nightBonusPay} Night`}
                                    </span>
                                  </div>
                                ) : (
                                  <div>
                                    <span className="text-xs font-semibold text-slate-600 block">Base Duty</span>
                                    <span className="text-[10px] text-slate-400 font-medium">Included in $1800 Base</span>
                                  </div>
                                )
                              ) : (
                                <div>
                                  <span className="font-bold text-slate-800 text-xs block">
                                    ${Math.round((att.hoursWorked * employee.hourlyRate + (att.shiftType === 'Night' ? employee.nightBonus : 0)) * 100) / 100}
                                  </span>
                                  {att.shiftType === 'Night' && (
                                    <span className="text-[10px] text-purple-600 font-medium block">
                                      incl. ${employee.nightBonus} Night Bonus
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  id={`edit-attendance-${att.id}`}
                                  onClick={() => handleEditClick(att)}
                                  className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                                  title="Edit Entry"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  id={`delete-attendance-${att.id}`}
                                  onClick={() => onDeleteAttendance(att.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                                  title="Delete Entry"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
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

          {employeeTab === 'advances' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="advances-tab-content">
              {/* Active pay rates panel */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                  <h3 className="font-bold text-slate-900 text-base mb-1">My Active Pay Rates</h3>
                  <p className="text-xs text-slate-400 mb-4">Your hourly pay rates and bonuses are configured and authorized by the administration.</p>
                  
                  <div className="space-y-3" id="employee-rates-read-only">
                    {employee.employeeType === 'full-time' && (
                      <>
                        <div className="flex items-center justify-between p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-xl">
                          <div>
                            <span className="text-xs font-bold text-emerald-800 block">Fixed Monthly Salary</span>
                            <span className="text-[10px] text-emerald-600 font-medium">Guaranteed base wage (no late/early deductions)</span>
                          </div>
                          <div className="text-right">
                            <span className="text-lg font-extrabold text-emerald-900" id="employee-fixed-salary-display">${employee.fixedSalary}</span>
                            <span className="text-emerald-500 text-xs block font-semibold">/ month</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between p-3.5 bg-indigo-50/60 border border-indigo-100 rounded-xl">
                          <div>
                            <span className="text-xs font-bold text-indigo-900 block">Scheduled Duty Hours</span>
                            <span className="text-[10px] text-indigo-600 font-medium">Daily mandatory work window</span>
                          </div>
                          <div className="text-right">
                            <span className="text-sm font-extrabold text-indigo-950 font-mono" id="employee-duty-time-display">
                              {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                            </span>
                            <span className="text-indigo-400 text-[10px] block font-semibold">Daily Duty</span>
                          </div>
                        </div>
                      </>
                    )}

                    <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div>
                        <span className="text-xs font-semibold text-slate-500 block">
                          {employee.employeeType === 'full-time' ? 'Overtime Hourly Rate' : 'Hourly Pay Rate'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {employee.employeeType === 'full-time'
                            ? `Compensated for time exceeding duty end (${employee.dutyEndTime || '18:00'})`
                            : 'Standard working rate'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-extrabold text-slate-900" id="employee-hourly-rate-display">${employee.hourlyRate}</span>
                        <span className="text-slate-400 text-xs block font-semibold">/ hr</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div>
                        <span className="text-xs font-semibold text-slate-500 block">Night Shift Bonus</span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {employee.employeeType === 'full-time'
                            ? 'Flat bonus when shift clocks out between 12:00 AM – 7:00 AM'
                            : 'Flat premium per night shift (clock-out 12:00 AM – 7:00 AM)'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-extrabold text-slate-900" id="employee-night-bonus-display">${employee.nightBonus}</span>
                        <span className="text-slate-400 text-xs block font-semibold">/ shift</span>
                      </div>
                    </div>
                  </div>

                  {/* Authorized Days off summary */}
                  <div className="mt-5 pt-5 border-t border-slate-150 space-y-2">
                    <span className="text-xs font-bold text-slate-700 block">My Customized Days Off / Weekend</span>
                    <p className="text-[11px] text-slate-400 leading-relaxed font-medium">On these specific days, the absent tracking system will bypass checking your shift logs.</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {employee.daysOff.length === 0 ? (
                        <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl font-semibold">No days off set. Expected to work 7 days/week.</span>
                      ) : (
                        employee.daysOff.map((day) => (
                          <span key={day} className="px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg">
                            {day}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Salary advance request and history panel */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base mb-1">Request Salary Advance</h3>
                    <p className="text-xs text-slate-400">Request funds from your running salary. Once approved by the Manager, it will decrease your net balance.</p>
                  </div>

                  {stats.isDeficit && (
                    <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-xl text-xs text-rose-800 flex items-start gap-2.5" id="advance-deficit-banner">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block text-rose-900">
                          Active Advance Deficit: {formatCurrency(stats.netSalary)}
                        </span>
                        <p className="mt-0.5 text-rose-700 font-medium">
                          You have taken ${stats.approvedAdvances} in approved advances against ${stats.grossSalary} total earned.
                          Your running salary is currently negative. As you log new hours, each shift directly offsets and restores your running balance!
                        </p>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleAdvanceSubmit} className="space-y-3" id="salary-advance-form">
                    <div>
                      <div className="flex justify-between items-center text-[11px] mb-1">
                        <span className="text-slate-500 font-medium">Advance Amount</span>
                        <span className="text-slate-500 font-semibold">
                          Current Running Salary:{' '}
                          <span className={stats.isDeficit ? 'text-rose-600 font-bold' : 'text-indigo-600 font-bold'}>
                            {formatCurrency(stats.netSalary)}
                          </span>
                        </span>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">$</span>
                        <input
                          type="number"
                          id="salary-advance-amount-input"
                          className="w-full pl-8 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition text-sm text-slate-800 font-medium"
                          placeholder="Enter advance amount..."
                          value={advanceAmount}
                          onChange={(e) => setAdvanceAmount(e.target.value)}
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        You can request extra advance funds exceeding earned earnings; any extra amount will show as a negative running balance and offset as you work.
                      </p>
                    </div>

                    <button
                      type="submit"
                      id="request-advance-button"
                      disabled={isSuspended}
                      className={`w-full text-xs font-bold py-2.5 rounded-xl transition shadow-sm flex items-center justify-center gap-1.5 ${
                        isSuspended
                          ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {isSuspended ? 'Advances Disabled (Suspended)' : 'Submit Advance Request'}
                    </button>
                  </form>

                  <AnimatePresence>
                    {advanceSuccessMsg && (
                      <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="bg-emerald-50 text-emerald-800 border border-emerald-100 p-2.5 text-xs rounded-xl font-medium"
                        id="advance-success-alert"
                      >
                        {advanceSuccessMsg}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Advance Status List */}
                  <div className="border-t border-slate-100 pt-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">Request History</h4>
                    {employeeAdvances.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No advance requests submitted.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                        {employeeAdvances.map((adv) => (
                          <div key={adv.id} className="flex justify-between items-center text-xs p-2.5 bg-slate-50 border border-slate-150 rounded-lg">
                            <div>
                              <span className="font-bold text-slate-800 block">${adv.amount}</span>
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <Clock className="w-2.5 h-2.5 text-indigo-500" />
                                {adv.time ? `${adv.time} • ` : ''}{adv.date}
                              </span>
                            </div>
                            <div>
                              {adv.status === 'pending' && (
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-full border border-amber-200">
                                  Pending
                                </span>
                              )}
                              {adv.status === 'approved' && (
                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-full border border-emerald-200">
                                  Approved
                                </span>
                              )}
                              {adv.status === 'rejected' && (
                                <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[10px] font-bold rounded-full border border-rose-200">
                                  Rejected
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {employeeTab === 'inbox' && (
            <div className="space-y-6" id="inbox-tab-content">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg">My Inbox & Bulletins</h3>
                    <p className="text-sm text-slate-500">Read system notifications, wage promotion logs, and customized calendar warnings published by the Manager.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => playNotificationChime()}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      title="Test Bell Chime"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Test Ring</span>
                    </button>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkNotificationsRead?.(employee.id)}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>
                </div>

                {notifications.length === 0 && employee.unauthorizedAbsences.length === 0 && employee.warnings.length === 0 ? (
                  <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                    <p className="text-slate-700 font-semibold text-sm">You are all caught up!</p>
                    <p className="text-slate-400 text-xs mt-1">No active announcements, promotion notices, or schedule warnings need your attention.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Unread Notices */}
                    {unreadNotifs.length > 0 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-extrabold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                          <Bell className="w-4 h-4 text-amber-600" /> New Notices ({unreadNotifs.length})
                        </h4>
                        <div className="divide-y divide-amber-200 border border-amber-200 rounded-2xl overflow-hidden shadow-xs bg-amber-50/40">
                          {unreadNotifs.map((notif) => (
                            <div key={notif.id} className="p-4 flex items-start justify-between gap-4">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-amber-950">{notif.title}</span>
                                  <span className="px-1.5 py-0.2 text-[9px] font-bold bg-rose-500 text-white rounded-full uppercase">New</span>
                                </div>
                                <p className="text-xs text-amber-900 font-medium leading-relaxed">{notif.message}</p>
                                <span className="text-[10px] text-amber-700/80 font-medium block">
                                  {notif.createdAt ? new Date(notif.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onDismissNotification?.(employee.id, notif.id);
                                }}
                                className="text-amber-600 hover:text-amber-900 p-1 rounded-full hover:bg-amber-100 transition shrink-0 cursor-pointer"
                                title="Dismiss Notification"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Previous Notices & Bulletins History */}
                    {notifications.filter((n) => n.read).length > 0 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                          <MessageSquare className="w-4 h-4 text-slate-400" /> Previous Bulletins & Announcements
                        </h4>
                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
                          {notifications.filter((n) => n.read).map((notif) => (
                            <div key={notif.id} className="p-4 flex items-start justify-between gap-4 hover:bg-slate-50 transition">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-800">{notif.title}</span>
                                  <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-slate-100 text-slate-500 rounded-full">Seen</span>
                                </div>
                                <p className="text-xs text-slate-600 font-medium leading-relaxed">{notif.message}</p>
                                <span className="text-[10px] text-slate-400 font-medium block">
                                  {notif.createdAt ? new Date(notif.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onDismissNotification?.(employee.id, notif.id);
                                }}
                                className="text-slate-300 hover:text-rose-600 p-1 rounded-full hover:bg-slate-100 transition shrink-0 cursor-pointer"
                                title="Dismiss Notice"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Unauthorized Absences list */}
                    {employee.unauthorizedAbsences.length > 0 && (
                      <div className="space-y-3">
                        <h4 className="text-xs font-extrabold text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-rose-600" /> Customized Absence Warnings
                        </h4>
                        <div className="bg-rose-50/60 p-5 rounded-2xl border border-rose-200 space-y-3">
                          <p className="text-xs text-rose-900 font-medium leading-relaxed">
                            The supervisor has marked you as absent on the following dates because no shift log was found and these were not configured as your customized days off. Please speak with the Manager if you believe there is an error:
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {employee.unauthorizedAbsences.map((date) => (
                              <span key={date} className="px-3 py-1 bg-white border border-rose-200 text-rose-700 text-xs font-extrabold rounded-full shadow-2xs">
                                {date}
                              </span>
                            ))}
                          </div>
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEmployeeTab('messages');
                                onMarkMessagesRead?.('employee', employee.id);
                              }}
                              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <Mail className="w-3.5 h-3.5" /> Message Manager Regarding Absence
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Active tab: Direct Messages with Manager */}
          {employeeTab === 'messages' && (
            <div id="messages-tab-content">
              <MessagingCenter
                currentUser={
                  currentUser || {
                    id: employee.id,
                    name: employee.name,
                    email: employee.email || `${employee.name.toLowerCase().replace(/\s+/g, '')}@company.com`,
                    role: 'employee',
                    employeeId: employee.id,
                  }
                }
                messages={messages}
                onSendMessage={onSendMessage || (() => {})}
                onMarkRead={(role, filterId) => onMarkMessagesRead?.('employee', employee.id)}
                employees={employees}
              />
            </div>
          )}

          {/* Add Attendance Modal */}
          {showAddModal && (
            <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white rounded-2xl shadow-xl max-w-md w-full border border-slate-150 overflow-hidden"
              >
                <div className="bg-slate-900 p-5 text-white flex justify-between items-center">
                  <div>
                    <h3 className="font-bold text-base">Log Work Shift</h3>
                    <p className="text-xs text-slate-400">Add an attendance clock entry</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-800 transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleAddAttendanceSubmit} className="p-6 space-y-4" id="add-attendance-form-element">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 block mb-1">Date</label>
                    <input
                      type="date"
                      id="add-attendance-date-input"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                      value={addDate}
                      onChange={(e) => setAddDate(e.target.value)}
                      required
                    />
                    {/*notification for attendence <p className="text-[11px] text-indigo-600 mt-1 font-semibold flex items-start gap-1">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-500" />
                      <span>Use the <strong>check-in / starting date</strong>. If the shift crosses midnight (e.g. Saturday 9:00 PM to Sunday 3:00 AM), set this to Saturday.</span>
                    </p>*/}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-500 block mb-1">Clock In (24h)</label>
                      <input
                        type="time"
                        id="add-attendance-clockin-input"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                        value={addClockIn}
                        onChange={(e) => setAddClockIn(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-500 block mb-1">Clock Out (24h)</label>
                      <input
                        type="time"
                        id="add-attendance-clockout-input"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                        value={addClockOut}
                        onChange={(e) => setAddClockOut(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {/* Live shift calculations preview */}
                  {employee.employeeType === 'full-time' ? (() => {
                    const dummyAtt: Attendance = {
                      id: 'preview',
                      employeeId: employee.id,
                      date: addDate || '2026-01-01',
                      clockIn: addClockIn,
                      clockOut: addClockOut,
                      hoursWorked: liveHoursAdd,
                      shiftType: liveShiftTypeAdd,
                    };
                    const ftMetrics = calculateFullTimeShiftMetrics(dummyAtt, employee);
                    const otPay = Math.round(ftMetrics.overtimeHours * employee.hourlyRate * 100) / 100;
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs text-slate-600">
                        <div className="flex justify-between items-center border-b border-slate-200 pb-1.5 font-bold text-slate-800">
                          <span>Full-Time Shift Audit</span>
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 font-mono">
                            Duty: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Logged Shift Duration:</span>
                          <span className="font-bold text-slate-800">{liveHoursAdd} hours</span>
                        </div>
                        {ftMetrics.overtimeHours > 0 ? (
                          <div className="flex justify-between text-emerald-700 font-semibold">
                            <span>Overtime ({ftMetrics.overtimeHours} hrs at ${employee.hourlyRate}/hr):</span>
                            <span className="font-bold">+${otPay}</span>
                          </div>
                        ) : (
                          <div className="flex justify-between text-slate-400 text-[11px]">
                            <span>Overtime (early arrival / late departure):</span>
                            <span>None</span>
                          </div>
                        )}
                        {ftMetrics.nightBonusApplied && (
                          <div className="flex justify-between text-purple-700 font-semibold">
                            <span>Night Shift Bonus (clock-out 12AM - 7AM):</span>
                            <span className="font-bold">+${employee.nightBonus}</span>
                          </div>
                        )}
                        {/* Additional Pay Summary */}
                        <div className="flex justify-between items-center bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                          <div>
                            <span className="font-bold text-emerald-900 text-xs block">
                              Shift Additional Pay (OT + Night Bonus):
                            </span>
                            <span className="text-[10px] text-emerald-700 font-medium">
                              {ftMetrics.overtimeHours > 0 ? `${ftMetrics.overtimeHours}h OT (+$${ftMetrics.overtimePay})` : '0h Overtime'}
                              {ftMetrics.nightBonusApplied ? ` + $${ftMetrics.nightBonusPay} Night Bonus` : ''}
                            </span>
                          </div>
                          <span className="text-emerald-800 font-extrabold text-sm">
                            +${ftMetrics.totalAdditionalPay}
                          </span>
                        </div>
                        {ftMetrics.unworkedHours > 0 ? (
                          <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 space-y-1 text-[11px]">
                            <div className="flex justify-between font-bold">
                              <span>Unworked / Missed Duty Hours:</span>
                              <span>{ftMetrics.unworkedHours} hrs</span>
                            </div>
                            <div className="text-[10px] text-amber-700 font-medium">
                              {ftMetrics.lateHours > 0 && `• Late arrival by ${ftMetrics.lateHours}h `}
                              {ftMetrics.earlyLeaveHours > 0 && `• Early leave by ${ftMetrics.earlyLeaveHours}h`}
                            </div>
                            <div className="text-[10px] font-bold text-emerald-700 pt-0.5 flex items-center gap-1">
                              <Check className="w-3 h-3 text-emerald-600" />
                              Fixed Monthly Base Protected: $0 Deduction
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 pt-0.5">
                            <Check className="w-3.5 h-3.5" /> Full duty hours met successfully (0 unworked hours)
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-500">Auto-Detected Shift:</span>
                        {liveShiftTypeAdd === 'Night' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                            <Moon className="w-3.5 h-3.5" /> Night Shift (12AM - 7AM)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                            <Sun className="w-3.5 h-3.5" /> Day Shift
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-500">Shift Duration:</span>
                        <span className="font-bold text-slate-800">{liveHoursAdd} hours</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-200">
                        <span>Pay Estimate:</span>
                        <span className="font-semibold text-slate-700">
                          ${(liveHoursAdd * employee.hourlyRate).toFixed(2)}
                          {liveShiftTypeAdd === 'Night' && ` + $${employee.nightBonus} Night Bonus`}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      id="submit-new-attendance"
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-sm transition cursor-pointer"
                    >
                      Save Shift Entry
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}

          {/* Edit Attendance Modal */}
          {showEditModal && (
            <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white rounded-2xl shadow-xl max-w-md w-full border border-slate-150 overflow-hidden"
              >
                <div className="bg-slate-950 p-5 text-white flex justify-between items-center">
                  <div>
                    <h3 className="font-bold text-base">Edit Work Shift</h3>
                    <p className="text-xs text-slate-400">Update attendance logging details</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(null)}
                    className="text-slate-400 hover:text-white p-1 rounded-full hover:bg-slate-850 transition cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleEditAttendanceSubmit} className="p-6 space-y-4" id="edit-attendance-form-element">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 block mb-1">Date</label>
                    <input
                      type="date"
                      id="edit-attendance-date-input"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      required
                    />
                    <p className="text-[11px] text-indigo-600 mt-1 font-semibold flex items-start gap-1">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-500" />
                      <span>Use the <strong>check-in / starting date</strong>. If the shift crosses midnight (e.g. Saturday 9:00 PM to Sunday 3:00 AM), set this to Saturday.</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-500 block mb-1">Clock In (24h)</label>
                      <input
                        type="time"
                        id="edit-attendance-clockin-input"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                        value={editClockIn}
                        onChange={(e) => setEditClockIn(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-500 block mb-1">Clock Out (24h)</label>
                      <input
                        type="time"
                        id="edit-attendance-clockout-input"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                        value={editClockOut}
                        onChange={(e) => setEditClockOut(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {/* Live shift calculations preview */}
                  {employee.employeeType === 'full-time' ? (() => {
                    const dummyAtt: Attendance = {
                      id: 'preview-edit',
                      employeeId: employee.id,
                      date: editDate || '2026-01-01',
                      clockIn: editClockIn,
                      clockOut: editClockOut,
                      hoursWorked: liveHoursEdit,
                      shiftType: liveShiftTypeEdit,
                    };
                    const ftMetrics = calculateFullTimeShiftMetrics(dummyAtt, employee);
                    const otPay = Math.round(ftMetrics.overtimeHours * employee.hourlyRate * 100) / 100;
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs text-slate-600">
                        <div className="flex justify-between items-center border-b border-slate-200 pb-1.5 font-bold text-slate-800">
                          <span>Full-Time Shift Audit</span>
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 font-mono">
                            Duty: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Logged Shift Duration:</span>
                          <span className="font-bold text-slate-800">{liveHoursEdit} hours</span>
                        </div>
                        {ftMetrics.overtimeHours > 0 ? (
                          <div className="flex justify-between text-emerald-700 font-semibold">
                            <span>Overtime ({ftMetrics.overtimeHours} hrs at ${employee.hourlyRate}/hr):</span>
                            <span className="font-bold">+${otPay}</span>
                          </div>
                        ) : (
                          <div className="flex justify-between text-slate-400 text-[11px]">
                            <span>Overtime (early arrival / late departure):</span>
                            <span>None</span>
                          </div>
                        )}
                        {ftMetrics.nightBonusApplied && (
                          <div className="flex justify-between text-purple-700 font-semibold">
                            <span>Night Shift Bonus (clock-out 12AM - 7AM):</span>
                            <span className="font-bold">+${employee.nightBonus}</span>
                          </div>
                        )}
                        {/* Additional Pay Summary */}
                        <div className="flex justify-between items-center bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                          <div>
                            <span className="font-bold text-emerald-900 text-xs block">
                              Shift Additional Pay (OT + Night Bonus):
                            </span>
                            <span className="text-[10px] text-emerald-700 font-medium">
                              {ftMetrics.overtimeHours > 0 ? `${ftMetrics.overtimeHours}h OT (+$${ftMetrics.overtimePay})` : '0h Overtime'}
                              {ftMetrics.nightBonusApplied ? ` + $${ftMetrics.nightBonusPay} Night Bonus` : ''}
                            </span>
                          </div>
                          <span className="text-emerald-800 font-extrabold text-sm">
                            +${ftMetrics.totalAdditionalPay}
                          </span>
                        </div>
                        {ftMetrics.unworkedHours > 0 ? (
                          <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 space-y-1 text-[11px]">
                            <div className="flex justify-between font-bold">
                              <span>Unworked / Missed Duty Hours:</span>
                              <span>{ftMetrics.unworkedHours} hrs</span>
                            </div>
                            <div className="text-[10px] text-amber-700 font-medium">
                              {ftMetrics.lateHours > 0 && `• Late arrival by ${ftMetrics.lateHours}h `}
                              {ftMetrics.earlyLeaveHours > 0 && `• Early leave by ${ftMetrics.earlyLeaveHours}h`}
                            </div>
                            <div className="text-[10px] font-bold text-emerald-700 pt-0.5 flex items-center gap-1">
                              <Check className="w-3 h-3 text-emerald-600" />
                              Fixed Monthly Base Protected: $0 Deduction
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 pt-0.5">
                            <Check className="w-3.5 h-3.5" /> Full duty hours met successfully (0 unworked hours)
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-500">Auto-Detected Shift:</span>
                        {liveShiftTypeEdit === 'Night' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                            <Moon className="w-3.5 h-3.5" /> Night Shift (12AM - 7AM)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                            <Sun className="w-3.5 h-3.5" /> Day Shift
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between">
                        <span className="font-semibold text-slate-500">Shift Duration:</span>
                        <span className="font-bold text-slate-800">{liveHoursEdit} hours</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-200">
                        <span>Pay Estimate:</span>
                        <span className="font-semibold text-slate-700">
                          ${(liveHoursEdit * employee.hourlyRate).toFixed(2)}
                          {liveShiftTypeEdit === 'Night' && ` + $${employee.nightBonus} Night Bonus`}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowEditModal(null)}
                      className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      id="submit-edited-attendance"
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-sm transition cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
