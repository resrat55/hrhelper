import { Employee, Attendance, AdvanceRequest, ShiftType, EmployeeNotification, DirectMessage, AssignedManager } from './types';

// Default Manager Credentials
export const MANAGER_ACCOUNT = {
  id: 'mgr-1',
  name: 'Operations Manager',
  email: 'manager@chronospay.com',
  password: 'password123',
  role: 'manager' as const,
};

export const DEFAULT_MANAGERS: AssignedManager[] = [
  {
    id: 'mgr-default-1',
    email: 'manager@chronospay.com',
    name: 'Operations Manager',
    assignedAt: '2026-01-01T00:00:00.000Z',
    assignedBy: 'boss@chronospay.com',
  },
];

// Default Boss / Executive Credentials
export const BOSS_ACCOUNT = {
  id: 'boss-1',
  name: 'Arthur Sterling (CEO)',
  email: 'boss@chronospay.com',
  password: 'password123',
  role: 'boss' as const,
};

// Play realistic high-fidelity bell chime using Web Audio API
export function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    // Harmonic bell chime notes: E5 (659.25Hz), A5 (880Hz), and shimmer C#6 (1108.73Hz)
    const notes = [
      { freq: 659.25, start: 0, duration: 0.55, gain: 0.2 },
      { freq: 880.00, start: 0.09, duration: 0.75, gain: 0.25 },
      { freq: 1108.73, start: 0.18, duration: 0.95, gain: 0.16 },
    ];
    notes.forEach(({ freq, start, duration, gain }) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gainNode.gain.setValueAtTime(0, now + start);
      gainNode.gain.linearRampToValueAtTime(gain, now + start + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration);
    });
  } catch (e) {
    console.debug('Audio chime playback deferred', e);
  }
}

// Ensure an employee has a valid notifications list with read/unread statuses
export function ensureEmployeeNotifications(emp: Employee): EmployeeNotification[] {
  if (Array.isArray(emp.notifications) && emp.notifications.length > 0) {
    return emp.notifications;
  }
  const seenIds = new Set(emp.seenNotificationIds || []);
  const notifs: EmployeeNotification[] = [];
  (emp.warnings || []).forEach((msg, idx) => {
    const id = `init-warn-${emp.id}-${idx}`;
    notifs.push({
      id,
      type: 'warning',
      title: 'Manager Announcement',
      message: msg,
      createdAt: emp.createdAt || '2026-07-01',
      read: seenIds.has(id) || true,
    });
  });
  (emp.unauthorizedAbsences || []).forEach((date) => {
    const id = `init-abs-${emp.id}-${date}`;
    notifs.push({
      id,
      type: 'absence',
      title: 'Absence Notice',
      message: `Marked as unauthorized absence on ${date} (no shift logged).`,
      createdAt: date,
      read: seenIds.has(id) || true,
    });
  });
  return notifs;
}

// Detect Shift Type based on rule:
// "if clock-in or clock-out falls between 12:00 AM (00:00) and 7:00 AM (07:00) inclusive, it's a Night Shift; otherwise Day Shift"
export function detectShiftType(clockIn: string, clockOut?: string): ShiftType {
  const isNightTime = (timeStr: string) => {
    if (!timeStr || !timeStr.includes(':')) return false;
    const [h, m] = timeStr.split(':').map(Number);
    const minutes = h * 60 + m;
    const midnight = 0;
    const sevenAM = 7 * 60; // 420 minutes
    return minutes >= midnight && minutes <= sevenAM;
  };
  if (isNightTime(clockIn) || (clockOut && isNightTime(clockOut))) {
    return 'Night';
  }
  return 'Day';
}

// Calculate hours worked, supporting shifts that cross midnight
export function calculateHoursWorked(clockIn: string, clockOut: string): number {
  if (!clockIn || !clockOut || !clockIn.includes(':') || !clockOut.includes(':')) return 0;
  const [h1, m1] = clockIn.split(':').map(Number);
  const [h2, m2] = clockOut.split(':').map(Number);
  const t1 = h1 + m1 / 60;
  const t2 = h2 + m2 / 60;
  let diff = t2 - t1;
  if (diff < 0) {
    // Crosses midnight
    diff += 24;
  }
  // Round to 2 decimal places
  return Math.round(diff * 100) / 100;
}

// Get standard day of the week name
export function getDayName(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return 'Monday';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[date.getDay()];
}

// Convert "HH:MM" 24-hr time string to decimal hours
export function parseTimeToDecimal(timeStr: string): number {
  if (!timeStr || !timeStr.includes(':')) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h + m / 60;
}

export interface FullTimeShiftMetrics {
  dutyStartTime: string;
  dutyEndTime: string;
  lateHours: number; // Late enter hours e.g. clocked in at 10:00 AM instead of 9:00 AM -> 1.0 hr
  earlyLeaveHours: number; // Early departure hours e.g. left at 5:00 PM instead of 6:00 PM -> 1.0 hr
  unworkedHours: number; // Total unworked duty hours (lateHours + earlyLeaveHours)
  overtimeHours: number; // Overtime hours worked beyond fixed duty end time or on scheduled weekend
  isNightBonus: boolean; // Overtime or shift enters night window (12:00 AM - 7:00 AM)
  nightBonusApplied: boolean; // Convenient alias for isNightBonus
  overtimePay: number; // Overtime pay: overtimeHours * employee.hourlyRate
  nightBonusPay: number; // Night bonus pay: isNightBonus ? employee.nightBonus : 0
  totalAdditionalPay: number; // Combined overtime + night bonus (e.g. 8 * $30 + $40 = $280)
}

// Calculate full-time shift metrics: late enter, early leave, overtime, and night bonus
export function calculateFullTimeShiftMetrics(
  employeeOrAtt: Employee | Attendance,
  clockInOrEmp: string | Employee,
  clockOut?: string,
  dateStr?: string
): FullTimeShiftMetrics {
  let employee: Employee;
  let clockIn: string;
  let clockOutVal: string;
  let dateVal: string | undefined;

  if (typeof employeeOrAtt === 'object' && 'clockIn' in employeeOrAtt && typeof clockInOrEmp === 'object') {
    // Called as (attendance, employee)
    const att = employeeOrAtt as Attendance;
    employee = clockInOrEmp as Employee;
    clockIn = att.clockIn;
    clockOutVal = att.clockOut;
    dateVal = att.date;
  } else {
    // Called as (employee, clockIn, clockOut, dateStr)
    employee = employeeOrAtt as Employee;
    clockIn = typeof clockInOrEmp === 'string' ? clockInOrEmp : '';
    clockOutVal = clockOut || '';
    dateVal = dateStr;
  }

  const dutyStartStr = employee.dutyStartTime || '09:00';
  const dutyEndStr = employee.dutyEndTime || '18:00';

  const tIn = parseTimeToDecimal(clockIn);
  let tOut = parseTimeToDecimal(clockOutVal);
  const crossesMidnight = tOut < tIn;
  if (crossesMidnight) {
    tOut += 24; // Crosses midnight (e.g. 09:00 to 03:00 -> tOut is 27)
  }

  const shiftDuration = Math.max(0, tOut - tIn);

  const dStart = parseTimeToDecimal(dutyStartStr);
  let dEnd = parseTimeToDecimal(dutyEndStr);
  if (dEnd < dStart) {
    dEnd += 24;
  }

  // Check if date falls on employee's scheduled weekend/daysOff
  const dayName = dateVal ? getDayName(dateVal) : '';
  const isWeekendShift = (employee.daysOff || []).includes(dayName);

  let lateHours = 0;
  let earlyLeaveHours = 0;
  let overtimeHours = 0;

  if (isWeekendShift) {
    // Weekend shift: all hours count as overtime
    overtimeHours = Math.max(0, tOut - tIn);
  } else {
    // 1. Late Enter: arrived after fixed duty start time (e.g. 10:00 AM instead of 09:00 AM -> 1 hr)
    if (tIn > dStart) {
      lateHours = Math.max(0, Math.min(dEnd, tIn) - dStart);
    }
    // 2. Early Leave: left before fixed duty end time (e.g. 05:00 PM instead of 06:00 PM -> 1 hr)
    // If shift extended beyond scheduled duty end time (such as working until 03:00 AM), early leave is 0!
    if (tOut < dEnd) {
      earlyLeaveHours = Math.max(0, dEnd - Math.max(dStart, tOut));
    }
    // 3. Overtime: clocked out after fixed duty end time (e.g. 09:00 to 03:00 -> 8 hrs net OT after 1h meal break on marathon shift)
    if (tOut > dEnd) {
      // For marathon shifts (>= 12 hours duration such as 9am to 3am = 18 hours), 1 hour standard rest/meal break is excluded
      const mealBreak = shiftDuration >= 12 ? 1 : 0;
      overtimeHours = Math.max(0, (tOut - Math.max(dEnd, tIn)) - mealBreak);
    }
  }

  // Night bonus:
  // Paid if shift clocked in/out during 12:00 AM - 7:00 AM, or overtime extended into night hours
  const isNight = detectShiftType(clockIn, clockOutVal) === 'Night' ||
    (tOut > 24 && (tOut - 24) >= 0 && (tOut - 24) <= 7);

  const roundedOvertimeHours = Math.round(Math.max(0, overtimeHours) * 100) / 100;
  const overtimePay = Math.round(roundedOvertimeHours * (employee.hourlyRate || 0) * 100) / 100;
  const nightBonusPay = isNight ? (employee.nightBonus || 0) : 0;
  const totalAdditionalPay = Math.round((overtimePay + nightBonusPay) * 100) / 100;

  return {
    dutyStartTime: dutyStartStr,
    dutyEndTime: dutyEndStr,
    lateHours: Math.round(lateHours * 100) / 100,
    earlyLeaveHours: Math.round(earlyLeaveHours * 100) / 100,
    unworkedHours: Math.round((lateHours + earlyLeaveHours) * 100) / 100,
    overtimeHours: roundedOvertimeHours,
    isNightBonus: isNight,
    nightBonusApplied: isNight,
    overtimePay,
    nightBonusPay,
    totalAdditionalPay,
  };
}

// Calculate overtime hours (work beyond fixed duty end time e.g. 18:00 / 6:00 PM)
export function calculateOvertimeHours(
  clockIn: string,
  clockOut: string,
  dutyEndTime: string = '18:00'
): number {
  if (!clockIn || !clockOut || !clockIn.includes(':') || !clockOut.includes(':')) return 0;
  const tIn = parseTimeToDecimal(clockIn);
  let tOut = parseTimeToDecimal(clockOut);
  if (tOut < tIn) tOut += 24;
  const dEnd = parseTimeToDecimal(dutyEndTime);
  if (tOut > dEnd) {
    return Math.round((tOut - Math.max(dEnd, tIn)) * 100) / 100;
  }
  return 0;
}

// Known Demo / Mock IDs for automatic cleanup of legacy local storage
export const DEMO_EMPLOYEE_IDS = new Set(['emp-1', 'emp-2', 'emp-3', 'emp-pending-1']);
export const DEMO_ATTENDANCE_IDS = new Set(['att-1', 'att-2', 'att-3', 'att-4', 'att-5', 'att-6', 'att-7']);
export const DEMO_ADVANCE_IDS = new Set(['adv-1', 'adv-2', 'adv-3', 'adv-4']);
export const DEMO_MESSAGE_IDS = new Set(['msg-boss-1', 'msg-emp-1', 'msg-mgr-reply-1', 'msg-emp-2']);

// Clean Initial State (No Demo Accounts)
export const INITIAL_EMPLOYEES: Employee[] = [];
export const INITIAL_ATTENDANCE: Attendance[] = [];
export const INITIAL_ADVANCES: AdvanceRequest[] = [];
export const INITIAL_DIRECT_MESSAGES: DirectMessage[] = [];

export interface EmployeeSalarySummary {
  totalHours: number;
  dayHours: number;
  nightHours: number;
  dayShiftsCount: number;
  nightShiftsCount: number;
  grossSalary: number;
  approvedAdvances: number;
  pendingAdvances: number;
  netSalary: number; // running salary (negative if approved advances exceed gross earnings)
  overtimeHours: number;
  overtimePay: number;
  employeeType: 'part-time' | 'full-time';
  fixedSalary: number;
  isDeficit: boolean;
  deficitAmount: number;
  // Full-time specific fields:
  dutyStartTime: string;
  dutyEndTime: string;
  totalUnworkedHours: number; // total unworked duty hours (late enter + early leave)
  totalLateHours: number; // late entry hours
  totalEarlyLeaveHours: number; // early departure hours
  unworkedShiftsCount: number; // number of shifts with late enter or early leave
  nightBonusTotal: number;
  totalAdditionalPay: number; // Combined overtime + night bonus (e.g. $240 + $40 = $280)
}

// Helper to format currency, handling negative balances as -$X
export function formatCurrency(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (rounded < 0) {
    return `-$${Math.abs(rounded).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Calculate comprehensive salary summary for a single employee
export function calculateEmployeeSalary(
  employee: Employee,
  attendances: Attendance[],
  advances: AdvanceRequest[]
): EmployeeSalarySummary {
  const empAttendances = attendances.filter((a) => a.employeeId === employee.id);
  const empAdvances = advances.filter((ad) => ad.employeeId === employee.id);

  let totalHours = 0;
  let dayHours = 0;
  let nightHours = 0;
  let dayShiftsCount = 0;
  let nightShiftsCount = 0;
  let overtimeHours = 0;
  let totalUnworkedHours = 0;
  let totalLateHours = 0;
  let totalEarlyLeaveHours = 0;
  let unworkedShiftsCount = 0;

  const empType = employee.employeeType || 'part-time';
  const dutyStart = employee.dutyStartTime || '09:00';
  const dutyEnd = employee.dutyEndTime || '18:00';

  empAttendances.forEach((att) => {
    totalHours += att.hoursWorked;
    if (att.shiftType === 'Night') {
      nightShiftsCount++;
      nightHours += att.hoursWorked;
    } else {
      dayShiftsCount++;
      dayHours += att.hoursWorked;
    }

    if (empType === 'full-time') {
      const metrics = calculateFullTimeShiftMetrics(employee, att.clockIn, att.clockOut, att.date);
      overtimeHours += metrics.overtimeHours;
      totalUnworkedHours += metrics.unworkedHours;
      totalLateHours += metrics.lateHours;
      totalEarlyLeaveHours += metrics.earlyLeaveHours;
      if (metrics.unworkedHours > 0) {
        unworkedShiftsCount++;
      }
      // If overtime extended into night hours and shift wasn't already marked Night
      if (metrics.isNightBonus && att.shiftType !== 'Night') {
        nightShiftsCount++;
      }
    }
  });

  const fixedSal = employee.fixedSalary || 0;
  let overtimePay = 0;
  let nightBonusTotal = 0;
  let grossSalary = 0;

  if (empType === 'full-time') {
    overtimePay = Math.round(overtimeHours * employee.hourlyRate * 100) / 100;
    nightBonusTotal = nightShiftsCount * employee.nightBonus;
    // CRITICAL USER RULE: Fixed salary is GUARANTEED and PROTECTED.
    // Late arrival and early departure hours are audited in the "Unworked / Missed Hours" section
    // for reporting and management reviews, but do NOT reduce or deduct from the fixed monthly salary.
    grossSalary = fixedSal + overtimePay + nightBonusTotal;
  } else {
    nightBonusTotal = nightShiftsCount * employee.nightBonus;
    grossSalary = totalHours * employee.hourlyRate + nightBonusTotal;
  }

  // Approved advances decrease net/running salary
  const approvedAdvances = empAdvances
    .filter((a) => a.status === 'approved')
    .reduce((sum, current) => sum + current.amount, 0);

  const pendingAdvances = empAdvances
    .filter((a) => a.status === 'pending')
    .reduce((sum, current) => sum + current.amount, 0);

  // Running net salary: gross accrued minus approved advances.
  // When an employee takes advances exceeding total earned, netSalary is negative.
  // As the employee works and logs new shifts, gross increases and running salary recovers.
  const rawNet = grossSalary - approvedAdvances;
  const netSalary = Math.round(rawNet * 100) / 100;
  const isDeficit = netSalary < 0;
  const deficitAmount = isDeficit ? Math.round(Math.abs(netSalary) * 100) / 100 : 0;

  return {
    totalHours: Math.round(totalHours * 100) / 100,
    dayHours: Math.round(dayHours * 100) / 100,
    nightHours: Math.round(nightHours * 100) / 100,
    dayShiftsCount,
    nightShiftsCount,
    grossSalary: Math.round(grossSalary * 100) / 100,
    approvedAdvances: Math.round(approvedAdvances * 100) / 100,
    pendingAdvances: Math.round(pendingAdvances * 100) / 100,
    netSalary,
    overtimeHours: Math.round(overtimeHours * 100) / 100,
    overtimePay: Math.round(overtimePay * 100) / 100,
    employeeType: empType,
    fixedSalary: fixedSal,
    isDeficit,
    deficitAmount,
    dutyStartTime: dutyStart,
    dutyEndTime: dutyEnd,
    totalUnworkedHours: Math.round(totalUnworkedHours * 100) / 100,
    totalLateHours: Math.round(totalLateHours * 100) / 100,
    totalEarlyLeaveHours: Math.round(totalEarlyLeaveHours * 100) / 100,
    unworkedShiftsCount,
    nightBonusTotal,
    totalAdditionalPay: Math.round((overtimePay + nightBonusTotal) * 100) / 100,
  };
}

// Automatically detect dates of absences
export interface AutoAbsenceAlert {
  employeeId: string;
  employeeName: string;
  date: string;
  dayOfWeek: string;
}

export function detectAutoAbsences(
  employees: Employee[],
  attendances: Attendance[],
  currentDateStr: string = '2026-07-12'
): AutoAbsenceAlert[] {
  const alerts: AutoAbsenceAlert[] = [];
  const activeEmployees = employees.filter((e) => e.isApproved);

  activeEmployees.forEach((emp) => {
    // Look back up to 14 days from current date or starting from employee's createdAt, whichever is more recent
    const start = new Date(emp.createdAt || '2026-07-01');
    const end = new Date(currentDateStr);
    
    // limit start date to max 14 days ago
    const fourteenDaysAgo = new Date(currentDateStr);
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
    
    const actualStart = start > fourteenDaysAgo ? start : fourteenDaysAgo;
    
    const current = new Date(actualStart);
    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      const dayOfWeek = getDayName(dateStr);
      
      // If not a customized day off / weekend day
      if (!(emp.daysOff || []).includes(dayOfWeek)) {
        // Check if there is an attendance entry
        const hasAttendance = attendances.some(
          (a) => a.employeeId === emp.id && a.date === dateStr
        );
        
        // Check if they are already manually marked as unauthorized absent on this date
        const isManuallyAbsent = (emp.unauthorizedAbsences || []).includes(dateStr);
        
        if (!hasAttendance && !isManuallyAbsent) {
          alerts.push({
            employeeId: emp.id,
            employeeName: emp.name,
            date: dateStr,
            dayOfWeek,
          });
        }
      }
      current.setDate(current.getDate() + 1);
    }
  });

  // Sort by date descending
  return alerts.sort((a, b) => b.date.localeCompare(a.date));
}

// Returns a sortable unix timestamp or ISO comparable value for an AdvanceRequest.
export function getAdvanceTimestamp(adv: AdvanceRequest): number {
  if (adv.createdAt) {
    const t = new Date(adv.createdAt).getTime();
    if (!isNaN(t)) return t;
  }
  // If time exists e.g. "10:45 AM" or "02:30 PM", synthesize with date
  if (adv.time && adv.date) {
    try {
      const parts = adv.time.trim().split(/[:\s]/);
      if (parts.length >= 2) {
        let hours = parseInt(parts[0], 10);
        const minutes = parseInt(parts[1], 10) || 0;
        const ampm = (parts[2] || '').toUpperCase();
        if (ampm === 'PM' && hours < 12) hours += 12;
        if (ampm === 'AM' && hours === 12) hours = 0;
        const d = new Date(`${adv.date}T${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:00`);
        if (!isNaN(d.getTime())) return d.getTime();
      }
    } catch {
      // fallback
    }
  }
  return new Date(adv.date).getTime() || 0;
}

// Formats advance date and time cleanly for user-facing display.
export function formatAdvanceDateTime(date: string, time?: string, createdAt?: string): {
  dateFormatted: string;
  timeFormatted: string;
  fullFormatted: string;
} {
  let timeFormatted = time || '12:00 PM';
  if (!time && createdAt) {
    try {
      const d = new Date(createdAt);
      if (!isNaN(d.getTime())) {
        timeFormatted = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
    } catch {
      // keep fallback
    }
  }

  let dateFormatted = date;
  if (date) {
    const [y, m, d] = date.split('-').map(Number);
    if (y && m && d) {
      const dt = new Date(y, m - 1, d);
      if (!isNaN(dt.getTime())) {
        dateFormatted = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
    }
  }

  return {
    dateFormatted,
    timeFormatted,
    fullFormatted: `${dateFormatted} at ${timeFormatted}`,
  };
}
