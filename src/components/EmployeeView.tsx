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
  LogIn,
  LogOut,
  Lock,
  Unlock,
  Coffee,
  Megaphone,
} from 'lucide-react';
import { Employee, Attendance, AdvanceRequest, EmployeeNotification, AuthUser, DirectMessage, MessageCategory, CompanyAnnouncement } from '../types';
import MessagingCenter from './MessagingCenter';
import AnnouncementsPanel from './AnnouncementsPanel';
import {
  detectShiftType,
  calculateHoursWorked,
  calculateShiftBreakAndPaidHours,
  calculateEmployeeSalary,
  calculateFullTimeShiftMetrics,
  formatCurrency as baseFormatCurrency,
  playNotificationChime,
  ensureEmployeeNotifications,
  getAdvanceTimestamp,
  getLocalTodayDateStr,
  getCurrentTime24h,
  getMinEditableDateStr,
  getAttendanceDaysAgo,
  isAttendanceWithinEditableWindow,
  canEmployeeEditAttendance,
  getNextAllowedCheckInTimeForDate,
  validateSameDayCheckInTime,
  validateSameDayShiftRange,
  format24hTo12h,
  parseTimeToMinutes,
  formatMinutesTo24h,
  getDefaultBreakTakenForEmployee,
  getDayName,
} from '../utils';

interface EmployeeViewProps {
  employees: Employee[];
  attendances: Attendance[];
  advances: AdvanceRequest[];
  selectedEmployeeId: string;
  currentUser?: AuthUser;
  messages?: DirectMessage[];
  company?: import('../types').Company;
  currencySymbol?: string;
  currencyCode?: string;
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
  onAddAttendance: (employeeId: string, date: string, clockIn: string, clockOut: string, breakTaken?: boolean) => { success: boolean; message: string } | void;
  onEditAttendance: (id: string, date: string, clockIn: string, clockOut: string, breakTaken?: boolean) => { success: boolean; message: string } | void;
  onDeleteAttendance: (id: string) => { success: boolean; message: string } | void;
  onCheckIn?: (employeeId: string, customClockIn?: string) => { success: boolean; message: string };
  onCheckOut?: (employeeId: string, customClockOut?: string, breakTaken?: boolean) => { success: boolean; message: string };
  onAddAdvanceRequest: (employeeId: string, amount: number, reason?: string) => void;
  onClearWarning: (employeeId: string, index: number) => void;
  onRegisterEmployee: (name: string) => void;
  onMarkNotificationsRead?: (employeeId: string) => void;
  onDismissNotification?: (employeeId: string, notifId: string) => void;
  onOpenProfile?: () => void;
  announcements?: CompanyAnnouncement[];
  onAddAnnouncementComment?: (announcementId: string, content: string) => Promise<void> | void;
  onDeleteAnnouncementComment?: (announcementId: string, commentId: string) => Promise<void> | void;
}

export default function EmployeeView({
  employees,
  attendances,
  advances,
  selectedEmployeeId,
  currentUser,
  messages = [],
  company,
  currencySymbol,
  currencyCode,
  onSendMessage,
  onMarkMessagesRead,
  onSelectEmployee,
  onAddAttendance,
  onEditAttendance,
  onDeleteAttendance,
  onCheckIn,
  onCheckOut,
  onAddAdvanceRequest,
  onClearWarning,
  onRegisterEmployee,
  onMarkNotificationsRead,
  onDismissNotification,
  onOpenProfile,
  announcements = [],
  onAddAnnouncementComment,
  onDeleteAnnouncementComment,
}: EmployeeViewProps) {
  const activeCurrencySymbol = currencySymbol || company?.currencySymbol || '$';
  const activeCurrencyCode = currencyCode || company?.currencyCode || 'USD';
  const formatCurrency = (amount: number) => baseFormatCurrency(amount, activeCurrencySymbol, activeCurrencyCode);
  const employee = employees.find((e) => e.id === selectedEmployeeId) || employees[0];
  const [employeeTab, setEmployeeTab] = useState<'shifts' | 'advances' | 'inbox' | 'messages' | 'announcements'>('shifts');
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

  // Manager-fixed default attendance time for this employee
  const managerFixedStart = employee?.dutyStartTime || '09:00';
  const managerFixedEnd = employee?.dutyEndTime || '18:00';
  const configuredBreakMinutes = typeof employee?.breakTimeMinutes === 'number' ? employee.breakTimeMinutes : 60;
  const configuredBreakHoursLabel = `${Math.floor(configuredBreakMinutes / 60)}h${configuredBreakMinutes % 60 > 0 ? ` ${configuredBreakMinutes % 60}m` : ''}`;
  const isManualBreakMode = Boolean(
    employee &&
      employee.breakMode === 'manual_checkbox' &&
      configuredBreakMinutes > 0
  );
  const isOffDayForDate = (dateStr?: string): boolean => {
    if (!employee || !dateStr) return false;
    const dayName = getDayName(dateStr);
    return (employee.daysOff || []).includes(dayName);
  };
  const shouldShowBreakCheckboxForDate = (dateStr?: string): boolean => {
    if (!isManualBreakMode || !employee) return false;
    // Part-time: always show when manual_checkbox mode is enabled
    if ((employee.employeeType || 'part-time') !== 'full-time') return true;
    // Full-time: show ONLY on scheduled off days
    return isOffDayForDate(dateStr);
  };
  const breakPref = useMemo(
    () => getDefaultBreakTakenForEmployee(employee?.id, attendances),
    [employee?.id, attendances]
  );

  // Form states - Add Attendance (defaults to manager-fixed time for this employee)
  const [addDate, setAddDate] = useState(getLocalTodayDateStr());
  const [addClockIn, setAddClockIn] = useState(managerFixedStart);
  const [addClockOut, setAddClockOut] = useState(managerFixedEnd);
  const [addBreakTaken, setAddBreakTaken] = useState<boolean>(breakPref.defaultBreakTaken);

  // Keep default manual entry time and break selection synced when modal is closed
  useEffect(() => {
    if (!showAddModal && employee) {
      setAddClockIn(employee.dutyStartTime || '09:00');
      setAddClockOut(employee.dutyEndTime || '18:00');
      setAddBreakTaken(breakPref.defaultBreakTaken);
    }
  }, [employee?.id, employee?.dutyStartTime, employee?.dutyEndTime, showAddModal, breakPref.defaultBreakTaken]);

  // Form states - Edit Attendance
  const [editDate, setEditDate] = useState('');
  const [editClockIn, setEditClockIn] = useState('');
  const [editClockOut, setEditClockOut] = useState('');
  const [editBreakTaken, setEditBreakTaken] = useState(true);
  const [checkOutBreakTaken, setCheckOutBreakTaken] = useState<boolean>(breakPref.defaultBreakTaken);

  // Keep check-out break checkbox synced to previous majority shift selection when switching employee or starting a new shift
  useEffect(() => {
    setCheckOutBreakTaken(breakPref.defaultBreakTaken);
  }, [employee?.id, employee?.activeCheckIn?.date, employee?.activeCheckIn?.clockIn, breakPref.defaultBreakTaken]);

  // Live clock and attendance status banner
  const [liveTime24h, setLiveTime24h] = useState(getCurrentTime24h());
  const [punchTimeOverride, setPunchTimeOverride] = useState<string>('');
  const [attendanceBanner, setAttendanceBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setLiveTime24h(getCurrentTime24h());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const showAttendanceFeedback = (type: 'success' | 'error' | 'info', text: string) => {
    setAttendanceBanner({ type, text });
    setTimeout(() => {
      setAttendanceBanner((prev) => (prev?.text === text ? null : prev));
    }, 6500);
  };

  // Salary advance request state
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceReason, setAdvanceReason] = useState('');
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

  const currentMonthKey = getLocalTodayDateStr().slice(0, 7);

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
  // Manager Lock/Unlock for editing 2 or more days previous attendance (false = Locked to 2 days, true = Unlocked for all previous days)
  const isEditUnlockedByManager = employee.attendanceEditUnlocked === true;

  const todayStr = getLocalTodayDateStr();
  const minEditableDateStr = getMinEditableDateStr(todayStr);

  // All shifts logged today for this employee (sorted chronologically by clockIn)
  const todayShifts = useMemo(
    () =>
      allEmpAttendances
        .filter((a) => a.date === todayStr)
        .sort((a, b) => a.clockIn.localeCompare(b.clockIn)),
    [allEmpAttendances, todayStr]
  );

  // Earliest allowed next check-in time today (e.g., if 10:00–17:00 is logged, returns "17:01")
  const nextAllowedCheckInToday = useMemo(
    () => getNextAllowedCheckInTimeForDate(todayShifts),
    [todayShifts]
  );

  // Active check-in session for this employee
  const activeCheckIn = employee.activeCheckIn || null;

  // Effective time used when clicking Check In or Check Out button
  const effectivePunchTime = useMemo(() => {
    if (punchTimeOverride) return punchTimeOverride;
    if (activeCheckIn) {
      // If liveTime24h is <= activeCheckIn.clockIn, suggest clockIn + 1 min so quick test check-out is valid
      const inMin = parseTimeToMinutes(activeCheckIn.clockIn);
      const liveMin = parseTimeToMinutes(liveTime24h);
      if (liveMin <= inMin) {
        return formatMinutesTo24h(inMin + 1);
      }
      return liveTime24h;
    }
    if (nextAllowedCheckInToday) {
      const nextMin = parseTimeToMinutes(nextAllowedCheckInToday);
      const liveMin = parseTimeToMinutes(liveTime24h);
      if (liveMin < nextMin) {
        return nextAllowedCheckInToday;
      }
    }
    return liveTime24h;
  }, [punchTimeOverride, activeCheckIn, nextAllowedCheckInToday, liveTime24h]);

  // Same-day shifts and time validation for manual Add Shift modal
  const sameDayAddShifts = useMemo(
    () =>
      allEmpAttendances
        .filter((a) => a.date === addDate)
        .sort((a, b) => a.clockIn.localeCompare(b.clockIn)),
    [allEmpAttendances, addDate]
  );

  const addShiftValidation = useMemo(
    () => validateSameDayShiftRange(sameDayAddShifts, addClockIn, addClockOut),
    [sameDayAddShifts, addClockIn, addClockOut]
  );

  // Same-day shifts and time validation for Edit Shift modal
  const sameDayEditShifts = useMemo(
    () =>
      showEditModal
        ? allEmpAttendances
            .filter((a) => a.date === editDate && a.id !== showEditModal.id)
            .sort((a, b) => a.clockIn.localeCompare(b.clockIn))
        : [],
    [allEmpAttendances, showEditModal, editDate]
  );

  const editShiftValidation = useMemo(
    () =>
      showEditModal
        ? validateSameDayShiftRange(sameDayEditShifts, editClockIn, editClockOut, showEditModal.id)
        : { valid: true },
    [showEditModal, sameDayEditShifts, editClockIn, editClockOut]
  );

  const liveShiftTypeAdd = detectShiftType(addClockIn, addClockOut);
  const liveHoursAdd = calculateHoursWorked(addClockIn, addClockOut);
  const liveShiftTypeEdit = (editClockIn && editClockOut) ? detectShiftType(editClockIn, editClockOut) : 'Day';
  const liveHoursEdit = (editClockIn && editClockOut) ? calculateHoursWorked(editClockIn, editClockOut) : 0;

  const handleQuickCheckInPress = () => {
    if (isSuspended) {
      showAttendanceFeedback('error', 'Your account is currently suspended. Check-In is disabled.');
      return;
    }
    if (activeCheckIn) {
      showAttendanceFeedback(
        'info',
        `You are already checked in since ${format24hTo12h(activeCheckIn.clockIn)} on ${activeCheckIn.date}. Press Check Out to complete and save your attendance.`
      );
      return;
    }
    const chosenCheckIn = punchTimeOverride || effectivePunchTime;
    const checkInValidation = validateSameDayCheckInTime(todayShifts, chosenCheckIn);
    if (!checkInValidation.valid) {
      showAttendanceFeedback('error', checkInValidation.message || 'Same-day check-in time conflict.');
      return;
    }
    if (onCheckIn) {
      const res = onCheckIn(employee.id, chosenCheckIn);
      showAttendanceFeedback(res.success ? 'success' : 'error', res.message);
      if (res.success) {
        setPunchTimeOverride('');
      }
    }
  };

  const handleQuickCheckOutPress = () => {
    if (isSuspended) {
      showAttendanceFeedback('error', 'Your account is currently suspended. Check-Out is disabled.');
      return;
    }
    if (!activeCheckIn) {
      showAttendanceFeedback('error', 'Please press Check In first before checking out.');
      return;
    }
    const chosenCheckOut = punchTimeOverride || effectivePunchTime;
    const targetMonth = activeCheckIn.date.slice(0, 7);
    if (onCheckOut) {
      const showCheckOutBreak = shouldShowBreakCheckboxForDate(activeCheckIn.date);
      const res = onCheckOut(employee.id, chosenCheckOut, showCheckOutBreak ? checkOutBreakTaken : undefined);
      showAttendanceFeedback(res.success ? 'success' : 'error', res.message);
      if (res.success) {
        setPunchTimeOverride('');
        setCheckOutBreakTaken(breakPref.defaultBreakTaken);
        if (selectedMonth !== 'all' && selectedMonth !== targetMonth) {
          setSelectedMonth(targetMonth);
        }
      }
    } else {
      // Fallback if onCheckOut prop not provided
      const showCheckOutBreak = shouldShowBreakCheckboxForDate(activeCheckIn.date);
      const res = onAddAttendance(
        employee.id,
        activeCheckIn.date,
        activeCheckIn.clockIn,
        chosenCheckOut,
        showCheckOutBreak ? checkOutBreakTaken : undefined
      );
      if (res && !res.success) {
        showAttendanceFeedback('error', res.message);
      } else {
        setPunchTimeOverride('');
        setCheckOutBreakTaken(breakPref.defaultBreakTaken);
        showAttendanceFeedback(
          'success',
          `Checked out at ${format24hTo12h(chosenCheckOut)}! Attendance for ${activeCheckIn.date} (${format24hTo12h(activeCheckIn.clockIn)} – ${format24hTo12h(chosenCheckOut)}) automatically saved.`
        );
      }
    }
  };

  const handleAddAttendanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      showAttendanceFeedback('error', 'Your account is currently suspended. Shift logging is disabled.');
      return;
    }
    if (addDate && addClockIn && addClockOut) {
      if (!addShiftValidation.valid) {
        showAttendanceFeedback(
          'error',
          addShiftValidation.message || 'Same-day shift time conflict.'
        );
        return;
      }
      const showAddBreak = shouldShowBreakCheckboxForDate(addDate);
      const res = onAddAttendance(
        employee.id,
        addDate,
        addClockIn,
        addClockOut,
        showAddBreak ? addBreakTaken : undefined
      );
      if (res && !res.success) {
        showAttendanceFeedback('error', res.message);
        return;
      }
      const targetMonth = addDate.slice(0, 7);
      if (selectedMonth !== 'all' && selectedMonth !== targetMonth) {
        setSelectedMonth(targetMonth);
      }
      setShowAddModal(false);
      setAddClockIn(managerFixedStart);
      setAddClockOut(managerFixedEnd);
      setAddBreakTaken(breakPref.defaultBreakTaken);
      showAttendanceFeedback(
        'success',
        res?.message || `Attendance for ${addDate} (${format24hTo12h(addClockIn)} – ${format24hTo12h(addClockOut)}) saved.`
      );
    }
  };

  const handleEditClick = (att: Attendance) => {
    if (isSuspended) return;
    // First check manager lock or unlock to edit; if locked, only allow up to 2 days before
    if (!canEmployeeEditAttendance(att.date, isEditUnlockedByManager, todayStr)) {
      showAttendanceFeedback(
        'error',
        `Update locked by Manager: You can only edit attendance up to 2 days before (${minEditableDateStr} to ${todayStr}). For special cases, ask your Manager to unlock older attendance editing.`
      );
      return;
    }
    setShowEditModal(att);
    setEditDate(att.date);
    setEditClockIn(att.clockIn);
    setEditClockOut(att.clockOut);
    setEditBreakTaken(att.breakTaken !== false);
  };

  const handleDeleteClick = (att: Attendance) => {
    if (isSuspended) return;
    // First check manager lock or unlock to delete; if locked, only allow up to 2 days before
    if (!canEmployeeEditAttendance(att.date, isEditUnlockedByManager, todayStr)) {
      showAttendanceFeedback(
        'error',
        `Delete locked by Manager: You can only delete attendance up to 2 days before (${minEditableDateStr} to ${todayStr}). For special cases, ask your Manager to unlock older attendance editing.`
      );
      return;
    }
    const res = onDeleteAttendance(att.id);
    if (res && !res.success) {
      showAttendanceFeedback('error', res.message);
    } else {
      showAttendanceFeedback('info', res?.message || `Attendance record for ${att.date} deleted.`);
    }
  };

  const handleEditAttendanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    if (showEditModal && editDate && editClockIn && editClockOut) {
      // First check manager lock or unlock to edit
      if (!canEmployeeEditAttendance(showEditModal.date, isEditUnlockedByManager, todayStr)) {
        showAttendanceFeedback(
          'error',
          `Update locked by Manager: You can only update attendance records from the previous 2 days (${minEditableDateStr} to ${todayStr}) unless unlocked by the Manager.`
        );
        return;
      }
      if (!canEmployeeEditAttendance(editDate, isEditUnlockedByManager, todayStr)) {
        showAttendanceFeedback(
          'error',
          `Invalid date while locked: You can only set attendance dates within the previous 2 days (${minEditableDateStr} to ${todayStr}) unless unlocked by the Manager.`
        );
        return;
      }
      if (!editShiftValidation.valid) {
        showAttendanceFeedback(
          'error',
          editShiftValidation.message || 'Same-day shift time conflict.'
        );
        return;
      }
      const showEditBreak = shouldShowBreakCheckboxForDate(editDate);
      const res = onEditAttendance(
        showEditModal.id,
        editDate,
        editClockIn,
        editClockOut,
        showEditBreak ? editBreakTaken : undefined
      );
      if (res && !res.success) {
        showAttendanceFeedback('error', res.message);
        return;
      }
      setShowEditModal(null);
      showAttendanceFeedback(
        'success',
        res?.message || `Attendance for ${editDate} updated (${format24hTo12h(editClockIn)} – ${format24hTo12h(editClockOut)}).`
      );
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
      onAddAdvanceRequest(employee.id, amount, advanceReason);
      setAdvanceAmount('');
      setAdvanceReason('');
      setAdvanceSuccessMsg(`Request for ${activeCurrencySymbol}${amount} submitted successfully!`);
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

              {/* Part-time Shift & Break Time Profile Quick Button (Coffee Mug) */}
              {employee.employeeType === 'part-time' && (
                <button
                  type="button"
                  id="emp-profile-breaktime-btn"
                  onClick={() => onOpenProfile?.()}
                  className="p-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl transition cursor-pointer shadow-2xs flex items-center justify-center"
                  title="View Part-Time Shift & Break Time Configuration in Profile"
                >
                  <Coffee className="w-4 h-4" />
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
                {stats.overtimeHours > 0 && (
                  <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 text-[10px] font-bold">
                    +{stats.overtimeHours} hrs OT
                  </span>
                )}
              </div>
              {employee.employeeType === 'part-time' && stats.totalBreakHours > 0 && (
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-amber-900 bg-amber-50/70 px-2 py-1 rounded-lg border border-amber-200 font-bold">
                  <span className="flex items-center gap-1">
                    <Coffee className="w-3.5 h-3.5 text-amber-600" /> Break Deducted:
                  </span>
                  <span>-{stats.totalBreakHours}h ({stats.rawTotalHours}h raw &rarr; {stats.totalHours}h paid)</span>
                </div>
              )}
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
                  <span>Paid Hours ({stats.totalHours} hrs &times; ${employee.hourlyRate}) without break + {stats.nightShiftsCount} Night bonus(es)</span>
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
                      +{activeCurrencySymbol}{(stats.overtimePay || 0) + (stats.nightBonusTotal || 0)}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-emerald-950">
                    +{activeCurrencySymbol}{stats.overtimePay} OT <span className="text-xs font-semibold text-emerald-600">({stats.overtimeHours}h @ {activeCurrencySymbol}{employee.hourlyRate}/hr)</span>
                  </div>
                  <p className="text-[10px] text-emerald-800 font-medium">
                    {stats.nightShiftsCount > 0 ? (
                      <span>+{activeCurrencySymbol}{stats.nightBonusTotal} Night Bonus ({stats.nightShiftsCount} shifts) added to OT</span>
                    ) : (
                      <span>Night bonus ({activeCurrencySymbol}{employee.nightBonus}/shift) automatically adds with overtime.</span>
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
              <MessageSquare className="w-4 h-4" /> Inbox & Notices
              {unreadCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full shadow-xs flex items-center gap-1">
                  <Bell className="w-2.5 h-2.5" /> {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              id="tab-employee-announcements"
              onClick={() => setEmployeeTab('announcements')}
              className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 shrink-0 relative cursor-pointer ${
                employeeTab === 'announcements'
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <Megaphone className="w-4 h-4" /> Announcements
              {announcements.length > 0 && (
                <span className="bg-indigo-100 text-indigo-700 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
                  {announcements.length}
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
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-5" id="attendance-tab-content">
              {/* Top Header + Manual Log Shift Button */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">
                    My Attendance & Shift Logs
                  </h3>
                  <p className="text-sm text-slate-500">
                    Showing {formatMonthDisplay(selectedMonth)} • {employeeAttendances.length} shift(s) logged
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    id="log-shift-button"
                    disabled={isSuspended}
                    onClick={() => {
                      if (isSuspended) return;
                      setAddDate(todayStr);
                      // Default to Manager-fixed time for this employee so they don't have to set time every day.
                      // Only fall back to nextAllowedCheckInToday if the manager-fixed time conflicts with an already logged shift today.
                      const fixedRangeCheck = validateSameDayShiftRange(
                        todayShifts,
                        managerFixedStart,
                        managerFixedEnd
                      );
                      if (todayShifts.length === 0 || fixedRangeCheck.valid) {
                        setAddClockIn(managerFixedStart);
                        setAddClockOut(managerFixedEnd);
                      } else if (nextAllowedCheckInToday) {
                        setAddClockIn(nextAllowedCheckInToday);
                        const nextOutMin = parseTimeToMinutes(nextAllowedCheckInToday) + 180;
                        setAddClockOut(formatMinutesTo24h(nextOutMin));
                      } else {
                        setAddClockIn(managerFixedStart);
                        setAddClockOut(managerFixedEnd);
                      }
                      setShowAddModal(true);
                    }}
                    className={`w-full sm:w-auto text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-1.5 ${
                      isSuspended
                        ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                        : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                    }`}
                    title={isSuspended ? 'Logging restricted while suspended' : 'Manual Shift Entry'}
                  >
                    <Plus className="w-4 h-4" />
                    {isSuspended ? 'Logging Disabled (Suspended)' : 'Manual Shift Entry'}
                  </button>
                </div>
              </div>

              {/* One-Click Check-In & Check-Out Auto-Save Panel */}
              <div
                id="quick-checkin-checkout-panel"
                className={`p-4 sm:p-5 rounded-2xl border transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  activeCheckIn
                    ? 'bg-amber-50/70 border-amber-300 shadow-xs'
                    : todayShifts.length > 0
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-indigo-50/60 border-indigo-200'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-indigo-600" />
                      Quick Attendance Punch (Auto-Save)
                    </span>
                    <span className="px-2 py-0.5 bg-white border border-slate-200 rounded-md text-[11px] font-mono font-bold text-slate-700">
                      Today: {todayStr} • {format24hTo12h(liveTime24h)}
                    </span>
                    {activeCheckIn && (
                      <span className="px-2.5 py-0.5 bg-amber-200/80 text-amber-950 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-amber-600 animate-ping" />
                        Checked In at {format24hTo12h(activeCheckIn.clockIn)} • Counted in Working Today
                      </span>
                    )}
                    {todayShifts.length > 0 && (
                      <span className="px-2.5 py-0.5 bg-emerald-200/80 text-emerald-950 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        {todayShifts.length} Shift{todayShifts.length > 1 ? 's' : ''} Logged Today
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    {activeCheckIn ? (
                      <>
                        Active shift started at <strong className="font-mono text-slate-900">{format24hTo12h(activeCheckIn.clockIn)} ({activeCheckIn.clockIn})</strong> on{' '}
                        <strong className="font-mono text-slate-900">{activeCheckIn.date}</strong> (Est.{' '}
                        <strong>{calculateHoursWorked(activeCheckIn.clockIn, effectivePunchTime)} hrs</strong>). You are counted in{' '}
                        <strong className="text-emerald-700">Currently Working Today</strong>. Press <strong>Check Out</strong> to auto-save!
                      </>
                    ) : todayShifts.length > 0 ? (
                      <>
                        Today&apos;s logged shift(s):{' '}
                        {todayShifts.map((s, i) => (
                          <span key={s.id} className="font-mono font-bold text-slate-800">
                            {i > 0 ? ', ' : ''}
                            {format24hTo12h(s.clockIn)}–{format24hTo12h(s.clockOut)} ({s.clockIn}–{s.clockOut})
                          </span>
                        ))}
                        . Next check-in today must start from{' '}
                        <strong className="font-mono text-indigo-700">
                          {nextAllowedCheckInToday ? `${format24hTo12h(nextAllowedCheckInToday)} (${nextAllowedCheckInToday})` : ''}
                        </strong>{' '}
                        or later.
                      </>
                    ) : (
                      <>
                        Press <strong>Check In</strong> when starting work (immediately counts you in <strong>Currently Working Today</strong>) and <strong>Check Out</strong> when leaving to auto-save attendance.
                      </>
                    )}
                  </p>
                </div>

                {/* Punch Time Selector + Check In & Check Out Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                      {activeCheckIn ? 'Out Time:' : 'In Time:'}
                    </span>
                    <input
                      type="time"
                      id="quick-punch-time-input"
                      value={effectivePunchTime}
                      onChange={(e) => setPunchTimeOverride(e.target.value)}
                      disabled={isSuspended}
                      className="text-xs font-mono font-bold text-slate-800 bg-transparent outline-none cursor-pointer"
                      title="Adjust punch time or leave at current/next valid time"
                    />
                  </div>

                  <button
                    type="button"
                    id="quick-check-in-button"
                    disabled={isSuspended || !!activeCheckIn}
                    onClick={handleQuickCheckInPress}
                    className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition flex items-center gap-2 shadow-xs ${
                      isSuspended || activeCheckIn
                        ? 'bg-slate-200/80 text-slate-400 border border-slate-300 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    }`}
                    title={
                      activeCheckIn
                        ? `Already checked in at ${activeCheckIn.clockIn}`
                        : `Press to Check In at ${effectivePunchTime}`
                    }
                  >
                    <LogIn className="w-4 h-4" />
                    {activeCheckIn
                      ? `Checked In (${format24hTo12h(activeCheckIn.clockIn)})`
                      : todayShifts.length > 0
                      ? `Check In Next Shift (${format24hTo12h(effectivePunchTime)})`
                      : `Check In (${format24hTo12h(effectivePunchTime)})`}
                  </button>

                  {activeCheckIn && shouldShowBreakCheckboxForDate(activeCheckIn.date) && (
                    <label
                      className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-2 select-none cursor-pointer transition ${
                        checkOutBreakTaken
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                      title="Uncheck if you did not take your break during this shift"
                    >
                      <input
                        type="checkbox"
                        checked={checkOutBreakTaken}
                        onChange={(e) => setCheckOutBreakTaken(e.target.checked)}
                        className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                      />
                      <Coffee className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {checkOutBreakTaken
                          ? `Deduct ${configuredBreakHoursLabel} break`
                          : `No break (0h)`}
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    id="quick-check-out-button"
                    disabled={isSuspended || !activeCheckIn}
                    onClick={handleQuickCheckOutPress}
                    className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition flex items-center gap-2 shadow-xs ${
                      isSuspended || !activeCheckIn
                        ? 'bg-slate-200/80 text-slate-400 border border-slate-300 cursor-not-allowed'
                        : 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer animate-pulse'
                    }`}
                    title={
                      activeCheckIn
                        ? `Press to Check Out at ${effectivePunchTime} and auto-save attendance`
                        : 'Check in first to enable Check Out'
                    }
                  >
                    <LogOut className="w-4 h-4" />
                    {activeCheckIn ? `Check Out & Auto-Save (${format24hTo12h(effectivePunchTime)})` : 'Check Out'}
                  </button>
                </div>
              </div>

              {/* Feedback Alert Banner for Check-In / Check-Out / Duplicate / 2-Day Window */}
              <AnimatePresence>
                {attendanceBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    id="attendance-status-banner"
                    className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
                      attendanceBanner.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : attendanceBanner.type === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {attendanceBanner.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : attendanceBanner.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-indigo-600 shrink-0" />
                      )}
                      <span>{attendanceBanner.text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttendanceBanner(null)}
                      className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Manager Lock/Unlock & 2-Day Edit/Delete Policy Notice */}
              <div
                id="employee-attendance-edit-policy-banner"
                className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border rounded-xl text-[11px] ${
                  isEditUnlockedByManager
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  {isEditUnlockedByManager ? (
                    <Unlock className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
                  )}
                  <span>
                    {isEditUnlockedByManager ? (
                      <>
                        <strong>Special Manager Unlock Active:</strong> The Manager has unlocked your attendance edit access. You can currently <strong>edit or delete 2 or more days previous attendance</strong> records. (Default manual entry time: <span className="font-mono font-bold">{managerFixedStart}–{managerFixedEnd}</span>)
                      </>
                    ) : (
                      <>
                        <strong>Attendance Edit Locked (2-Day Rule):</strong> When locked by Manager, you can edit/delete attendance up to <strong>2 days before</strong> (<span className="font-mono font-bold text-slate-800">{minEditableDateStr}</span> to <span className="font-mono font-bold text-slate-800">{todayStr}</span>). For special cases (&gt;2 days), the Manager can unlock your account. (Default manual time: <span className="font-mono font-bold text-indigo-700">{managerFixedStart}–{managerFixedEnd}</span>)
                      </>
                    )}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1 border ${
                    isEditUnlockedByManager
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-slate-200/80 text-slate-700 border-slate-300'
                  }`}
                >
                  {isEditUnlockedByManager ? (
                    <>
                      <Unlock className="w-3 h-3" /> Unlocked by Manager (2+ Days Editable)
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" /> Locked (2-Day Window)
                    </>
                  )}
                </span>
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
                        const shiftMetrics = calculateFullTimeShiftMetrics(att, employee);
                        const ftMetrics = employee.employeeType === 'full-time'
                          ? shiftMetrics
                          : null;
                        const breakInfo =
                          employee.employeeType === 'part-time' || isOffDayForDate(att.date)
                            ? calculateShiftBreakAndPaidHours(att.clockIn, att.clockOut, employee, att.breakTaken, att.date)
                            : null;
                        const isWithin2Days = isAttendanceWithinEditableWindow(att.date, todayStr);
                        // First check manager lock or unlock; if locked, only allow 2 days before
                        const canModify = canEmployeeEditAttendance(att.date, isEditUnlockedByManager, todayStr);
                        const daysAgo = getAttendanceDaysAgo(att.date, todayStr);
                        return (
                          <tr key={att.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-slate-900">{att.date}</span>
                                {canModify ? (
                                  isWithin2Days ? (
                                    <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[9px] font-bold">
                                      {daysAgo === 0 ? 'Today • Editable' : `${daysAgo}d ago • Editable`}
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[9px] font-bold inline-flex items-center gap-0.5">
                                      <Unlock className="w-2.5 h-2.5 text-emerald-600" /> Unlocked by Manager ({daysAgo}d ago)
                                    </span>
                                  )
                                ) : (
                                  <span
                                    className="px-1.5 py-0.5 bg-slate-100 text-slate-500 border border-slate-200 rounded text-[9px] font-semibold inline-flex items-center gap-0.5"
                                    title={`Locked by Manager: Only attendance from the previous 2 days (${minEditableDateStr} to ${todayStr}) can be edited unless Manager unlocks your account`}
                                  >
                                    <Lock className="w-2.5 h-2.5 text-slate-400" /> Locked (&gt;2d)
                                  </span>
                                )}
                              </div>
                              {ftMetrics ? (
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
                              ) : (
                                shiftMetrics.overtimeHours > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[9px] font-bold">
                                      +{shiftMetrics.overtimeHours}h OT (${shiftMetrics.overtimePay})
                                    </span>
                                  </div>
                                )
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
                            <td className="py-3.5 px-4 text-center">
                              {breakInfo ? (
                                breakInfo.breakApplied ? (
                                  <div>
                                    <span className="font-bold text-slate-800 text-xs block">{breakInfo.paidHours} hrs</span>
                                    <span className="text-[10px] text-amber-800 bg-amber-50 px-1 py-0.5 rounded border border-amber-200 font-bold inline-flex items-center gap-0.5 mt-0.5">
                                      <Coffee className="w-2.5 h-2.5 text-amber-600" /> -{breakInfo.breakDeductedHours}h break
                                    </span>
                                  </div>
                                ) : (
                                  <div>
                                    <span className="font-bold text-slate-800 text-xs block">{breakInfo.paidHours} hrs</span>
                                    <span className={`text-[9px] block mt-0.5 ${
                                      breakInfo.breakMode === 'manual_checkbox' && att.breakTaken === false
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-slate-400'
                                    }`}>
                                      {breakInfo.breakMode === 'manual_checkbox' && att.breakTaken === false
                                        ? '0h break (unchecked)'
                                        : `0h break (${breakInfo.shiftType})`}
                                    </span>
                                  </div>
                                )
                              ) : (
                                <span className="font-bold text-slate-800 text-xs">{att.hoursWorked} hrs</span>
                              )}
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
                                    ${Math.round(((breakInfo ? breakInfo.paidHours : att.hoursWorked) * employee.hourlyRate + (att.shiftType === 'Night' ? employee.nightBonus : 0)) * 100) / 100}
                                  </span>
                                  {breakInfo?.breakApplied ? (
                                    <span className="text-[10px] text-amber-700 font-medium block">
                                      without {breakInfo.breakDeductedHours}h break
                                    </span>
                                  ) : null}
                                  {att.shiftType === 'Night' && (
                                    <span className="text-[10px] text-purple-600 font-medium block">
                                      incl. ${employee.nightBonus} Night Bonus
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {canModify ? (
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    id={`edit-attendance-${att.id}`}
                                    onClick={() => handleEditClick(att)}
                                    className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                                    title="Edit Entry (within 2-day window)"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    id={`delete-attendance-${att.id}`}
                                    onClick={() => handleDeleteClick(att)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                                    title="Delete Entry (within 2-day window)"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex justify-end items-center gap-1.5">
                                  <button
                                    type="button"
                                    id={`locked-attendance-${att.id}`}
                                    onClick={() =>
                                      showAttendanceFeedback(
                                        'error',
                                        `Update/Delete locked for ${att.date}: When locked by Manager, you can only edit attendance up to 2 days before (${minEditableDateStr} to ${todayStr}). Ask your Manager to unlock older attendance editing for special cases.`
                                      )
                                    }
                                    className="px-2 py-1 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-not-allowed"
                                    title={`Locked (>2 days): Manager can unlock for special cases`}
                                  >
                                    <Lock className="w-3 h-3" /> Locked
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
          )}

          {employeeTab === 'advances' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="advances-tab-content">
              {/* Net Salary & Running Balance Breakdown Panel */}
              <div className="lg:col-span-5 space-y-6" id="employee-net-salary-breakdown-panel">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-bold text-slate-900 text-base">My Net Salary & Earnings</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Running balance: Gross wages minus approved salary advances.
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 text-xs font-bold rounded-lg border flex items-center gap-1 ${
                        stats.isDeficit
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      {stats.isDeficit ? 'Advance Deficit' : 'Payable Net Balance'}
                    </span>
                  </div>

                  {/* Primary Net Salary Hero Display */}
                  <div
                    className={`p-5 rounded-2xl border text-white relative overflow-hidden ${
                      stats.isDeficit
                        ? 'bg-gradient-to-br from-rose-900 via-rose-950 to-slate-900 border-rose-800'
                        : 'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                      <span>Calculated Net Salary</span>
                      <span>{selectedMonth === 'all' ? 'All Months' : formatMonthDisplay(selectedMonth)}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-2">
                      <span className="text-3xl sm:text-4xl font-black tracking-tight" id="advances-tab-net-salary">
                        {formatCurrency(stats.netSalary)}
                      </span>
                      <span className="text-xs text-slate-300 font-semibold">USD</span>
                    </div>
                    <div className="mt-3 pt-3 border-t border-white/10 text-[11px] text-slate-300 flex items-center justify-between flex-wrap gap-2">
                      <span>Gross: {formatCurrency(stats.grossSalary)}</span>
                      <span>− Advances: ${stats.approvedAdvances}</span>
                      <span className="font-bold text-white">= Net: {formatCurrency(stats.netSalary)}</span>
                    </div>
                  </div>

                  {/* Itemized Net Salary Calculation Elements */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">Gross Wages Earned</span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {stats.totalHours.toFixed(2)} total paid hours worked
                        </span>
                      </div>
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatCurrency(stats.grossSalary)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-3 bg-rose-50/60 border border-rose-200/80 rounded-xl">
                      <div>
                        <span className="text-xs font-bold text-rose-900 block">Approved Salary Advances</span>
                        <span className="text-[10px] text-rose-700/80 font-medium">
                          Directly deducted from earnings
                        </span>
                      </div>
                      <span className="text-sm font-extrabold text-rose-700">
                        −${stats.approvedAdvances}
                      </span>
                    </div>

                    {stats.pendingAdvances > 0 && (
                      <div className="flex items-center justify-between p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl">
                        <div>
                          <span className="text-xs font-bold text-amber-900 block">Pending Advance Requests</span>
                          <span className="text-[10px] text-amber-700/80 font-medium">
                            Awaiting manager review (not yet deducted)
                          </span>
                        </div>
                        <span className="text-sm font-extrabold text-amber-800">
                          ${stats.pendingAdvances}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">Worked Hours Breakdown</span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {stats.dayHours.toFixed(2)}h Day · {stats.nightHours.toFixed(2)}h Night
                        </span>
                      </div>
                      <span className="text-xs font-bold text-slate-700">
                        {stats.totalHours.toFixed(2)} hrs
                      </span>
                    </div>

                    {employee.employeeType === 'part-time' && stats.totalBreakHours > 0 && (
                      <div className="flex items-center justify-between p-3 bg-indigo-50/60 border border-indigo-200/80 rounded-xl">
                        <div>
                          <span className="text-xs font-bold text-indigo-900 block">Break Deducted (Part-Time)</span>
                          <span className="text-[10px] text-indigo-700/80 font-medium">
                            Exclusively for completed assigned shifts
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-indigo-700">
                          −{stats.totalBreakHours} hrs
                        </span>
                      </div>
                    )}

                    {stats.nightBonusTotal > 0 && (
                      <div className="flex items-center justify-between p-3 bg-purple-50/60 border border-purple-200/80 rounded-xl">
                        <div>
                          <span className="text-xs font-bold text-purple-900 block">Night Shift Bonuses</span>
                          <span className="text-[10px] text-purple-700/80 font-medium">
                            {stats.nightShiftsCount} shifts clocked past midnight
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-purple-700">
                          +${stats.nightBonusTotal}
                        </span>
                      </div>
                    )}

                    {stats.overtimePay > 0 && (
                      <div className="flex items-center justify-between p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-xl">
                        <div>
                          <span className="text-xs font-bold text-emerald-900 block">Overtime Pay</span>
                          <span className="text-[10px] text-emerald-700/80 font-medium">
                            {stats.overtimeHours.toFixed(2)} hours overtime logged
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-emerald-700">
                          +{formatCurrency(stats.overtimePay)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Salary advance request and history panel */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base mb-1">Request Salary Advance</h3>
                    <p className="text-xs text-slate-400">
                      Request funds from your running salary. Once approved by the Manager, it will decrease your net balance.
                    </p>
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
                          className="w-full pl-8 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition text-sm text-slate-800 font-medium"
                          placeholder="Enter advance amount..."
                          value={advanceAmount}
                          onChange={(e) => setAdvanceAmount(e.target.value)}
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Reason or Description
                      </label>
                      <input
                        type="text"
                        id="salary-advance-reason-input"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition text-xs text-slate-800 font-medium placeholder:text-slate-400"
                        placeholder="e.g. Medical emergency, urgent expenses, family support, personal..."
                        value={advanceReason}
                        onChange={(e) => setAdvanceReason(e.target.value)}
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        State the purpose of this advance request for manager review and approval.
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
                          <div key={adv.id} className="flex justify-between items-start text-xs p-2.5 bg-slate-50 border border-slate-150 rounded-lg gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-slate-800 block">${adv.amount}</span>
                              {adv.reason && (
                                <p className="text-[11px] text-slate-600 italic bg-white/80 px-2 py-0.5 rounded border border-slate-200/80 mt-1">
                                  “{adv.reason}”
                                </p>
                              )}
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-1">
                                <Clock className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
                                {adv.time ? `${adv.time} • ` : ''}{adv.date}
                              </span>
                            </div>
                            <div className="shrink-0">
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

          {/* Active tab: Company Announcements (View & Comment) */}
          {employeeTab === 'announcements' && (
            <div id="employee-announcements-tab-content">
              <AnnouncementsPanel
                announcements={announcements}
                currentUser={
                  currentUser || {
                    id: employee.id,
                    name: employee.name,
                    email: employee.email || `${employee.name.toLowerCase().replace(/\s+/g, '')}@company.com`,
                    role: 'employee',
                    employeeId: employee.id,
                    companyId: employee.companyId,
                  }
                }
                onAddComment={onAddAnnouncementComment || (() => {})}
                onDeleteComment={onDeleteAnnouncementComment}
              />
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
                      max={todayStr}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                      value={addDate}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setAddDate(newDate);
                        const dayShifts = allEmpAttendances.filter((a) => a.date === newDate);
                        // Use Manager-fixed default time if valid on that date; otherwise advance to next allowed check-in time
                        const fixedCheck = validateSameDayShiftRange(
                          dayShifts,
                          managerFixedStart,
                          managerFixedEnd
                        );
                        if (dayShifts.length === 0 || fixedCheck.valid) {
                          setAddClockIn(managerFixedStart);
                          setAddClockOut(managerFixedEnd);
                        } else {
                          const nextValid = getNextAllowedCheckInTimeForDate(dayShifts);
                          if (nextValid) {
                            setAddClockIn(nextValid);
                            setAddClockOut(formatMinutesTo24h(parseTimeToMinutes(nextValid) + 180));
                          }
                        }
                      }}
                      required
                    />
                    {sameDayAddShifts.length > 0 && (
                      <div className="mt-2 p-2.5 bg-indigo-50/80 border border-indigo-200 rounded-xl text-[11px] text-indigo-900 font-medium space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Existing Shift(s) on {addDate}:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sameDayAddShifts.map((s) => (
                            <span key={s.id} className="px-2 py-0.5 bg-white border border-indigo-200 rounded font-mono font-bold text-[10px] text-indigo-800">
                              {format24hTo12h(s.clockIn)} – {format24hTo12h(s.clockOut)} ({s.clockIn}–{s.clockOut})
                            </span>
                          ))}
                        </div>
                        {getNextAllowedCheckInTimeForDate(sameDayAddShifts) && (
                          <div className="text-[10px] text-indigo-700 font-semibold">
                            • Next shift after {format24hTo12h(sameDayAddShifts[sameDayAddShifts.length - 1].clockOut)} must check in from{' '}
                            <strong className="font-mono">
                              {format24hTo12h(getNextAllowedCheckInTimeForDate(sameDayAddShifts)!)} ({getNextAllowedCheckInTimeForDate(sameDayAddShifts)})
                            </strong>{' '}
                            or later.
                          </div>
                        )}
                      </div>
                    )}
                    {!addShiftValidation.valid && (
                      <div className="mt-2 p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 font-semibold flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{addShiftValidation.message}</span>
                      </div>
                    )}
                  </div>

                  {/* Manager-Fixed Default Time Helper Banner */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-indigo-50/70 border border-indigo-200 rounded-xl text-[11px] text-indigo-900">
                    <div>
                      <span className="font-bold">Default Time (Fixed by Manager): </span>
                      <span className="font-mono font-extrabold text-indigo-700">
                        {format24hTo12h(managerFixedStart)} – {format24hTo12h(managerFixedEnd)} ({managerFixedStart} – {managerFixedEnd})
                      </span>
                    </div>
                    {(addClockIn !== managerFixedStart || addClockOut !== managerFixedEnd) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddClockIn(managerFixedStart);
                          setAddClockOut(managerFixedEnd);
                        }}
                        className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition cursor-pointer shrink-0"
                      >
                        Reset to Fixed Time
                      </button>
                    )}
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

                  {shouldShowBreakCheckboxForDate(addDate) && (
                    <label
                      htmlFor="add-attendance-break-checkbox"
                      className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer transition select-none ${
                        addBreakTaken
                          ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                          : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <input
                        id="add-attendance-break-checkbox"
                        type="checkbox"
                        checked={addBreakTaken}
                        onChange={(e) => setAddBreakTaken(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                      />
                      <div className="space-y-0.5">
                        <span className="font-bold flex items-center gap-1.5">
                          <Coffee className="w-3.5 h-3.5 shrink-0" />
                          Include break deduction (-{configuredBreakHoursLabel})
                        </span>
                        <p className="text-[11px] opacity-85">
                          {addBreakTaken
                            ? `${configuredBreakHoursLabel} will be subtracted from this shift's paid hours.`
                            : `0h break will be deducted from this shift.`}
                          {breakPref.isFromHistory
                            ? ` Default set from previous shifts (${breakPref.checkedCount} checked, ${breakPref.uncheckedCount} unchecked).`
                            : ' Checked by default until previous shift history is recorded.'}
                        </p>
                      </div>
                    </label>
                  )}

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
                      ...(shouldShowBreakCheckboxForDate(addDate) ? { breakTaken: addBreakTaken } : {}),
                    };
                    const ftMetrics = calculateFullTimeShiftMetrics(dummyAtt, employee);
                    const otPay = Math.round(ftMetrics.overtimeHours * employee.hourlyRate * 100) / 100;
                    const isAddOffDay = isOffDayForDate(addDate);
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs text-slate-600">
                        <div className="flex justify-between items-center border-b border-slate-200 pb-1.5 font-bold text-slate-800">
                          <span>Full-Time Shift Audit {isAddOffDay ? '• Off Day' : ''}</span>
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 font-mono">
                            Duty: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Logged Shift Duration:</span>
                          <span className="font-bold text-slate-800">{liveHoursAdd} hours</span>
                        </div>
                        {isAddOffDay && (ftMetrics.breakDeductedHours || 0) > 0 && (
                          <div className="flex justify-between text-amber-700 font-semibold">
                            <span>Off-Day Break Deducted:</span>
                            <span className="font-bold">-{ftMetrics.breakDeductedHours} hrs</span>
                          </div>
                        )}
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
                  })() : (() => {
                    const ptMetrics = calculateFullTimeShiftMetrics(
                      employee,
                      addClockIn,
                      addClockOut,
                      addDate || '2026-01-01'
                    );
                    const addBreakInfo = calculateShiftBreakAndPaidHours(
                      addClockIn,
                      addClockOut,
                      employee,
                      isManualBreakMode ? addBreakTaken : undefined
                    );
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-600">
                        <div className="flex justify-between items-center border-b border-slate-200 pb-1.5">
                          <span className="font-bold text-slate-800">Part-Time Shift Preview</span>
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 font-mono">
                            OT Window: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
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
                          <span className="font-semibold text-slate-500">Shift Duration (Raw):</span>
                          <span className="font-bold text-slate-800">{addBreakInfo.rawHours} hours</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Break Deduction:</span>
                          <span className={`font-bold ${addBreakInfo.breakApplied ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {addBreakInfo.breakApplied ? `-${addBreakInfo.breakDeductedHours} hrs` : '0 hrs'}
                            {isManualBreakMode && !addBreakTaken ? ' (unchecked)' : ''}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Paid Hours:</span>
                          <span className="font-bold text-slate-800">{addBreakInfo.paidHours} hours</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Overtime Calculated:</span>
                          <span className={`font-bold ${ptMetrics.overtimeHours > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                            {ptMetrics.overtimeHours > 0 ? `+${ptMetrics.overtimeHours} hrs ($${ptMetrics.overtimePay})` : '0 hrs'}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-200">
                          <span>Pay Estimate:</span>
                          <span className="font-semibold text-slate-700">
                            ${(addBreakInfo.paidHours * employee.hourlyRate).toFixed(2)}
                            {liveShiftTypeAdd === 'Night' && ` + $${employee.nightBonus} Night Bonus`}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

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
                      disabled={!addShiftValidation.valid}
                      className={`text-xs font-semibold px-4 py-2 rounded-xl shadow-sm transition ${
                        !addShiftValidation.valid
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                      }`}
                    >
                      {!addShiftValidation.valid ? 'Time Conflict Blocked' : 'Save Shift Entry'}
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
                    <label className="text-xs font-semibold text-slate-500 block mb-1">
                      {isEditUnlockedByManager
                        ? `Date (Unlocked by Manager: Can Edit 2+ Days Previous Attendance)`
                        : `Date (Locked to Previous 2 Days: ${minEditableDateStr} to ${todayStr})`}
                    </label>
                    <input
                      type="date"
                      id="edit-attendance-date-input"
                      min={isEditUnlockedByManager ? undefined : minEditableDateStr}
                      max={todayStr}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm text-slate-800 font-medium"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      required
                    />
                    {!editShiftValidation.valid && (
                      <div className="mt-2 p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 font-semibold flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>{editShiftValidation.message}</span>
                      </div>
                    )}
                    {!canEmployeeEditAttendance(editDate, isEditUnlockedByManager, todayStr) && (
                      <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 font-semibold flex items-start gap-2">
                        <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          While locked by the Manager, employees can only edit attendance within the previous 2 days ({minEditableDateStr} to {todayStr}).
                        </span>
                      </div>
                    )}
                    <p className="text-[11px] text-indigo-600 mt-1 font-semibold flex items-start gap-1">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-500" />
                      <span>
                        {isEditUnlockedByManager ? (
                          <>
                            <strong>Special Manager Unlock Active:</strong> You can edit 2 or more days previous attendance records.
                          </>
                        ) : (
                          <>
                            Use the <strong>check-in / starting date</strong>. When locked by Manager, only attendance from the previous 2 days can be modified.
                          </>
                        )}
                      </span>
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

                  {shouldShowBreakCheckboxForDate(editDate) && (
                    <label
                      htmlFor="edit-attendance-break-checkbox"
                      className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer transition select-none ${
                        editBreakTaken
                          ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                          : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <input
                        id="edit-attendance-break-checkbox"
                        type="checkbox"
                        checked={editBreakTaken}
                        onChange={(e) => setEditBreakTaken(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded accent-indigo-600 cursor-pointer shrink-0"
                      />
                      <div className="space-y-0.5">
                        <span className="font-bold flex items-center gap-1.5">
                          <Coffee className="w-3.5 h-3.5 shrink-0" />
                          Include break deduction (-{configuredBreakHoursLabel})
                        </span>
                        <p className="text-[11px] opacity-85">
                          {editBreakTaken
                            ? `Checked: ${configuredBreakHoursLabel} will be subtracted from this shift's paid hours.`
                            : `Unchecked: 0h break will be deducted from this shift.`}
                        </p>
                      </div>
                    </label>
                  )}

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
                      ...(shouldShowBreakCheckboxForDate(editDate) ? { breakTaken: editBreakTaken } : {}),
                    };
                    const ftMetrics = calculateFullTimeShiftMetrics(dummyAtt, employee);
                    const otPay = Math.round(ftMetrics.overtimeHours * employee.hourlyRate * 100) / 100;
                    const isEditOffDay = isOffDayForDate(editDate);
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs text-slate-600">
                        <div className="flex justify-between items-center border-b border-slate-200 pb-1.5 font-bold text-slate-800">
                          <span>Full-Time Shift Audit {isEditOffDay ? '• Off Day' : ''}</span>
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 font-mono">
                            Duty: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Logged Shift Duration:</span>
                          <span className="font-bold text-slate-800">{liveHoursEdit} hours</span>
                        </div>
                        {isEditOffDay && (ftMetrics.breakDeductedHours || 0) > 0 && (
                          <div className="flex justify-between text-amber-700 font-semibold">
                            <span>Off-Day Break Deducted:</span>
                            <span className="font-bold">-{ftMetrics.breakDeductedHours} hrs</span>
                          </div>
                        )}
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
                  })() : (() => {
                    const ptMetrics = calculateFullTimeShiftMetrics(
                      employee,
                      editClockIn,
                      editClockOut,
                      editDate || '2026-01-01'
                    );
                    const editBreakInfo = calculateShiftBreakAndPaidHours(
                      editClockIn,
                      editClockOut,
                      employee,
                      isManualBreakMode ? editBreakTaken : undefined
                    );
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs text-slate-600">
                        <div className="flex justify-between items-center border-b border-slate-200 pb-1.5">
                          <span className="font-bold text-slate-800">Part-Time Shift Preview</span>
                          <span className="text-[10px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100 font-mono">
                            OT Window: {employee.dutyStartTime || '09:00'} – {employee.dutyEndTime || '18:00'}
                          </span>
                        </div>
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
                          <span className="font-semibold text-slate-500">Shift Duration (Raw):</span>
                          <span className="font-bold text-slate-800">{editBreakInfo.rawHours} hours</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Break Deduction:</span>
                          <span className={`font-bold ${editBreakInfo.breakApplied ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {editBreakInfo.breakApplied ? `-${editBreakInfo.breakDeductedHours} hrs` : '0 hrs'}
                            {isManualBreakMode && !editBreakTaken ? ' (unchecked)' : ''}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Paid Hours:</span>
                          <span className="font-bold text-slate-800">{editBreakInfo.paidHours} hours</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-semibold text-slate-500">Overtime Calculated:</span>
                          <span className={`font-bold ${ptMetrics.overtimeHours > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                            {ptMetrics.overtimeHours > 0 ? `+${ptMetrics.overtimeHours} hrs ($${ptMetrics.overtimePay})` : '0 hrs'}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-200">
                          <span>Pay Estimate:</span>
                          <span className="font-semibold text-slate-700">
                            ${(editBreakInfo.paidHours * employee.hourlyRate).toFixed(2)}
                            {liveShiftTypeEdit === 'Night' && ` + $${employee.nightBonus} Night Bonus`}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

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
                      disabled={!editShiftValidation.valid || !canEmployeeEditAttendance(editDate, isEditUnlockedByManager, todayStr)}
                      className={`text-xs font-semibold px-4 py-2 rounded-xl shadow-sm transition ${
                        !editShiftValidation.valid || !canEmployeeEditAttendance(editDate, isEditUnlockedByManager, todayStr)
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                      }`}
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
