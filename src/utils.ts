import { Employee, Attendance, AdvanceRequest, ShiftType, BreakMode, EmployeeNotification, DirectMessage, AssignedManager, AssignedBoss, PlatformAdmin } from './types';

// Fresh Launch: No pre-seeded platform admins (first-time setup creates the admin account)
export const PRIMARY_PLATFORM_ADMIN_EMAIL = 'proyocollection@gmail.com';

export const INITIAL_PLATFORM_ADMINS: PlatformAdmin[] = [];

// Fresh Launch: No hardcoded executive or demo accounts
export const DEFAULT_EXECUTIVE_ACCOUNT = {
  id: '',
  name: 'Platform Administrator',
  email: '',
  role: 'platform_admin' as const,
  isPrimary: false,
};

// Initial Boss accounts (Companies now have their own owners/bosses)
export const INITIAL_BOSSES: AssignedBoss[] = [];

// No default demo managers - live launch requires company owner delegation
export const DEFAULT_MANAGERS: AssignedManager[] = [];

// Known Demo IDs & Emails for automatic purging
export const DEMO_MANAGER_IDS = new Set(['mgr-1', 'mgr-default-1', 'boss-1']);
export const DEMO_MANAGER_EMAILS = new Set(['manager@chronospay.com', 'boss@chronospay.com']);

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
// Night Shift is ONLY when clock-out falls between 12:00 AM (00:00) and 7:00 AM (07:00) inclusive.
// Clocking in between 12:00 AM and 7:00 AM does NOT count as a night shift.
export function detectShiftType(clockIn: string, clockOut?: string): ShiftType {
  const isNightWindow = (timeStr?: string) => {
    if (!timeStr || !timeStr.includes(':')) return false;
    const [h, m] = timeStr.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return false;
    const minutes = h * 60 + m;
    return minutes >= 0 && minutes <= 420; // 00:00 to 07:00 (420 minutes)
  };
  // ONLY check clockOut! ClockIn between 12am and 7am does NOT count as night shift.
  if (clockOut && isNightWindow(clockOut)) {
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
  // Part-time break time metrics
  breakDeductedHours?: number; // Break hours deducted for this shift (e.g. 1.0 hr)
  paidHours?: number; // Net paid hours after break deduction
  breakApplied?: boolean; // Whether break time was deducted
  breakReason?: string; // Reason or description of break calculation
  breakWindowStart?: string;
  breakWindowEnd?: string;
}

// Get active break period window for an employee (defaults to 12:00 PM – 2:00 PM for day shifts)
export function getEmployeeBreakWindow(
  employee: Employee
): {
  breakWindowStart: string;
  breakWindowEnd: string;
} {
  if (employee.breakStartTime && employee.breakEndTime) {
    return {
      breakWindowStart: employee.breakStartTime,
      breakWindowEnd: employee.breakEndTime,
    };
  }

  const dutyStart = employee.dutyStartTime || '09:00';
  const dutyEnd = employee.dutyEndTime || '18:00';
  const startMin = parseTimeToMinutes(dutyStart);
  let endMin = parseTimeToMinutes(dutyEnd);
  if (endMin <= startMin) endMin += 1440;

  // Day shifts spanning or touching noon (e.g. 09:00 - 18:00, 09:00 - 19:00, 08:00 - 17:00, 10:00 - 18:00):
  // User explicit rule: "breaktime for meanly lunch time or other activity at noon so betwweeen 12pm to 2 pm meanly break period"
  if (startMin <= 12 * 60 && endMin >= 13 * 60) {
    return {
      breakWindowStart: '12:00',
      breakWindowEnd: '14:00',
    };
  }

  // Afternoon / Evening shifts (e.g. 13:00 - 22:00 / 1:00 PM - 10:00 PM):
  // Dinner / mid-shift break window: 17:00 - 19:00 (5:00 PM – 7:00 PM)
  if (startMin >= 12 * 60 && startMin <= 15 * 60) {
    return {
      breakWindowStart: '17:00',
      breakWindowEnd: '19:00',
    };
  }

  // Night shifts starting after 19:00 (e.g. 21:00 - 06:00):
  if (startMin >= 19 * 60 || startMin < 4 * 60) {
    return {
      breakWindowStart: '01:00',
      breakWindowEnd: '03:00',
    };
  }

  // General midpoint fallback (1 hr before & after midpoint)
  const midMin = Math.round((startMin + endMin) / 2);
  return {
    breakWindowStart: formatMinutesTo24h(midMin - 60),
    breakWindowEnd: formatMinutesTo24h(midMin + 60),
  };
}

// Calculate how many minutes a logged shift overlaps with the employee's scheduled shift window
export function calculateShiftOverlapMinutes(
  clockIn: string,
  clockOut: string,
  dutyStart: string,
  dutyEnd: string
): number {
  if (!clockIn || !clockOut || !dutyStart || !dutyEnd) return 0;
  const inMin = parseTimeToMinutes(clockIn);
  let outMin = parseTimeToMinutes(clockOut);
  if (outMin <= inMin) outMin += 1440;

  const dStartMin = parseTimeToMinutes(dutyStart);
  let dEndMin = parseTimeToMinutes(dutyEnd);
  if (dEndMin <= dStartMin) dEndMin += 1440;

  const overlap1 = Math.max(0, Math.min(outMin, dEndMin) - Math.max(inMin, dStartMin));
  const overlap2 = outMin > 1440
    ? Math.max(0, Math.min(outMin, dEndMin + 1440) - Math.max(inMin, dStartMin + 1440))
    : 0;

  return Math.max(overlap1, overlap2);
}

// Calculate break deduction and net paid hours for a shift:
// User Rules:
// 1. If an employee has scheduled shift (e.g. 1:00 PM to 10:00 PM) with 1 hr break, and works 1:00 PM to 3:00 AM (or early check-in at 9:00 AM to 3:00 AM / 10:00 PM),
//    it MUST count break time because the employee worked between/during that set shift and completed it.
// 2. If an employee has scheduled shift (e.g. 9:00 AM to 7:00 PM) with 1 hr break, and checks in at 8:00 AM and leaves at 1:00 PM,
//    it does NOT count break time because noon break period is between 12:00 PM and 2:00 PM and employee leaves at 1:00 PM without using lunch break.
// 3. If an employee works an off-schedule shift with no overlap with their scheduled shift (e.g. 9:00 PM to 3:00 AM when scheduled 10:00 AM to 6:00 PM),
//    break time is NOT deducted.
export function calculateShiftBreakAndPaidHours(
  clockIn: string,
  clockOut: string,
  employee: Employee,
  breakTaken?: boolean,
  dateStr?: string
): {
  rawHours: number;
  breakDeductedHours: number;
  paidHours: number;
  breakApplied: boolean;
  breakReason: string;
  assignedShiftType: ShiftType;
  shiftType: ShiftType;
  breakWindowStart: string;
  breakWindowEnd: string;
  overlapHours: number;
  breakMode: BreakMode;
} {
  const rawHours = calculateHoursWorked(clockIn, clockOut);
  const shiftType = detectShiftType(clockIn, clockOut);
  const dutyStart = employee.dutyStartTime || '09:00';
  const dutyEnd = employee.dutyEndTime || '18:00';
  const assignedShiftType = employee.assignedShiftType || detectShiftType(dutyStart, dutyEnd);
  const breakWindow = getEmployeeBreakWindow(employee);
  const breakMode: BreakMode = employee.breakMode || 'scheduled';

  const isPartTime = (employee.employeeType || 'part-time') === 'part-time';
  const dayName = dateStr ? getDayName(dateStr) : '';
  const isOffDay = Boolean(dateStr && (employee.daysOff || []).includes(dayName));

  // For full-time employees, break time NEVER applies on regular workdays;
  // it ONLY applies when working on their scheduled off days (like part-time).
  if (!isPartTime && !isOffDay) {
    return {
      rawHours,
      breakDeductedHours: 0,
      paidHours: rawHours,
      breakApplied: false,
      breakReason: 'Full-time workday (break applies only on off days)',
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours: 0,
      breakMode,
    };
  }

  const breakMinutes = typeof employee.breakTimeMinutes === 'number' ? employee.breakTimeMinutes : 60;
  const breakHours = Math.round(Math.max(0, breakMinutes / 60) * 100) / 100;

  if (breakHours <= 0 || rawHours <= 0) {
    return {
      rawHours,
      breakDeductedHours: 0,
      paidHours: rawHours,
      breakApplied: false,
      breakReason: 'No break time configured',
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours: 0,
      breakMode,
    };
  }

  // Method 2: Fixed Hours + Employee Checkbox (selected/checked by default -> deducts break hours; unchecked -> 0 deducted)
  if (breakMode === 'manual_checkbox') {
    const isBreakSelected = breakTaken !== false;
    if (!isBreakSelected) {
      return {
        rawHours,
        breakDeductedHours: 0,
        paidHours: rawHours,
        breakApplied: false,
        breakReason: 'Break unchecked by employee (0h deducted)',
        assignedShiftType,
        shiftType,
        breakWindowStart: breakWindow.breakWindowStart,
        breakWindowEnd: breakWindow.breakWindowEnd,
        overlapHours: 0,
        breakMode,
      };
    }
    const breakDeductedHours = Math.round(Math.min(rawHours, breakHours) * 100) / 100;
    const paidHours = Math.round(Math.max(0, rawHours - breakHours) * 100) / 100;
    return {
      rawHours,
      breakDeductedHours,
      paidHours,
      breakApplied: breakDeductedHours > 0,
      breakReason: `${breakHours}h break deducted (checkbox selected: ${rawHours}h raw → ${paidHours}h paid)`,
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours: 0,
      breakMode,
    };
  }

  if (rawHours <= breakHours) {
    return {
      rawHours,
      breakDeductedHours: 0,
      paidHours: rawHours,
      breakApplied: false,
      breakReason: 'Shift duration is less than configured break time',
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours: rawHours,
      breakMode,
    };
  }

  const overlapMinutes = calculateShiftOverlapMinutes(clockIn, clockOut, dutyStart, dutyEnd);
  const overlapHours = Math.round((overlapMinutes / 60) * 100) / 100;

  // Rule 3: Must work during the manager's scheduled shift window (e.g. at least 1 hour overlap)
  // If working off-schedule night shift (e.g. 9 PM to 3 AM when scheduled 10 AM to 6 PM), overlap is 0!
  if (overlapMinutes < 60) {
    return {
      rawHours,
      breakDeductedHours: 0,
      paidHours: rawHours,
      breakApplied: false,
      breakReason: `Off-schedule shift (no overlap with manager scheduled shift ${format24hTo12h(dutyStart)} – ${format24hTo12h(dutyEnd)})`,
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours,
      breakMode,
    };
  }

  const inMin = parseTimeToMinutes(clockIn);
  let outMin = parseTimeToMinutes(clockOut);
  if (outMin <= inMin) outMin += 1440;

  let bwStartMin = parseTimeToMinutes(breakWindow.breakWindowStart);
  let bwEndMin = parseTimeToMinutes(breakWindow.breakWindowEnd);
  if (bwEndMin <= bwStartMin) bwEndMin += 1440;

  // If the shift crosses midnight (or starts in evening and break window is after midnight):
  if (inMin > bwStartMin && outMin > 1440) {
    bwStartMin += 1440;
    bwEndMin += 1440;
  }

  // Rule 2: Early Departure before or during noon lunch break period (e.g. leaves at 1:00 PM)
  // User explicit specification:
  // "if a part time employee hs fixed time from 9 am to 7 pm with 1 houre breaktime and he checkin 8 am and leave 1 pm,
  // then it not count breaktime because he will not use breaktime for lunch or anything at noon.
  // breaktime for meanly lunch time or other activity at noon so betwweeen 12pm to 2 pm meanly break period. so if employee go 1 pm then it will not count"
  const isNoonBreakWindow = bwStartMin >= 11 * 60 && bwStartMin <= 13 * 60;
  if (isNoonBreakWindow && inMin <= 12 * 60 && outMin < bwEndMin) {
    return {
      rawHours,
      breakDeductedHours: 0,
      paidHours: rawHours,
      breakApplied: false,
      breakReason: `Left at ${format24hTo12h(clockOut)} during noon lunch break window (${format24hTo12h(breakWindow.breakWindowStart)} – ${format24hTo12h(breakWindow.breakWindowEnd)}) without afternoon shift`,
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours,
      breakMode,
    };
  }

  // If clock-out is before the break window finishes (did not work through the break window)
  if (outMin < bwEndMin) {
    return {
      rawHours,
      breakDeductedHours: 0,
      paidHours: rawHours,
      breakApplied: false,
      breakReason: `Left early at ${format24hTo12h(clockOut)} before break window finished (${format24hTo12h(breakWindow.breakWindowStart)} – ${format24hTo12h(breakWindow.breakWindowEnd)})`,
      assignedShiftType,
      shiftType,
      breakWindowStart: breakWindow.breakWindowStart,
      breakWindowEnd: breakWindow.breakWindowEnd,
      overlapHours,
      breakMode,
    };
  }

  // Rule 1: Covered the scheduled shift / worked through break window!
  // E.g. 1:00 PM to 3:00 AM (or 9:00 AM to 3:00 AM / 10:00 PM) for 1:00 PM – 10:00 PM schedule,
  // or 10:00 AM to 7:00 PM for 9:00 AM – 7:00 PM schedule.
  const breakDeductedHours = Math.round(Math.min(rawHours, breakHours) * 100) / 100;
  const paidHours = Math.round(Math.max(0, rawHours - breakHours) * 100) / 100;
  return {
    rawHours,
    breakDeductedHours,
    paidHours,
    breakApplied: breakDeductedHours > 0,
    breakReason: `${breakHours}h break deducted (${rawHours}h raw → ${paidHours}h paid)`,
    assignedShiftType,
    shiftType,
    breakWindowStart: breakWindow.breakWindowStart,
    breakWindowEnd: breakWindow.breakWindowEnd,
    overlapHours,
    breakMode,
  };
}

// Calculate full-time shift metrics: late enter, early leave, overtime, and night bonus
export function calculateFullTimeShiftMetrics(
  employeeOrAtt: Employee | Attendance,
  clockInOrEmp: string | Employee,
  clockOut?: string,
  dateStr?: string,
  breakTaken?: boolean
): FullTimeShiftMetrics {
  let employee: Employee;
  let clockIn: string;
  let clockOutVal: string;
  let dateVal: string | undefined;
  let breakTakenVal: boolean | undefined;

  if (typeof employeeOrAtt === 'object' && 'clockIn' in employeeOrAtt && typeof clockInOrEmp === 'object') {
    // Called as (attendance, employee)
    const att = employeeOrAtt as Attendance;
    employee = clockInOrEmp as Employee;
    clockIn = att.clockIn;
    clockOutVal = att.clockOut;
    dateVal = att.date;
    breakTakenVal = att.breakTaken;
  } else {
    // Called as (employee, clockIn, clockOut, dateStr, breakTaken)
    employee = employeeOrAtt as Employee;
    clockIn = typeof clockInOrEmp === 'string' ? clockInOrEmp : '';
    clockOutVal = clockOut || '';
    dateVal = dateStr;
    breakTakenVal = breakTaken;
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
  const isWeekendShift = Boolean(dateVal && (employee.daysOff || []).includes(dayName));

  const isPartTime = (employee.employeeType || 'part-time') === 'part-time';

  // Calculate break info:
  // - Part-time: always evaluated (exact existing behavior)
  // - Full-time: ONLY evaluated on off days (daysOff)
  const breakInfo = isPartTime || isWeekendShift
    ? calculateShiftBreakAndPaidHours(clockIn, clockOutVal, employee, breakTakenVal, dateVal)
    : undefined;

  let lateHours = 0;
  let earlyLeaveHours = 0;
  let overtimeHours = 0;

  if (isWeekendShift) {
    // Off-day / weekend shift: paid hours after break deduction count as overtime
    overtimeHours = breakInfo ? breakInfo.paidHours : Math.max(0, tOut - tIn);
  } else {
    // For part-time employees, fixed attendance time is ONLY for calculating overtime (no late/early-leave tracking)
    if (!isPartTime) {
      // 1. Late Enter: arrived after fixed duty start time (e.g. 10:00 AM instead of 09:00 AM -> 1 hr)
      if (tIn > dStart) {
        lateHours = Math.max(0, Math.min(dEnd, tIn) - dStart);
      }
      // 2. Early Leave: left before fixed duty end time (e.g. 05:00 PM instead of 06:00 PM -> 1 hr)
      if (tOut < dEnd) {
        earlyLeaveHours = Math.max(0, dEnd - Math.max(dStart, tOut));
      }
    }
    // 3. Early Arrival Overtime: arrived before scheduled duty start time (e.g. 07:00 instead of 09:00 -> 2 hrs OT)
    const earlyArrivalOvertime = tIn < dStart ? Math.max(0, Math.min(dStart, tOut) - tIn) : 0;

    // 4. Late Departure Overtime: worked past scheduled duty end time (e.g. worked until 22:00 instead of 19:00 -> 3 hrs OT)
    const lateDepartureOvertime = tOut > dEnd ? Math.max(0, tOut - Math.max(dEnd, tIn)) : 0;

    // Combined raw overtime
    const rawOvertime = earlyArrivalOvertime + lateDepartureOvertime;

    // Full-time workdays do NOT deduct break/meal hours from overtime.
    // Part-time keeps existing marathon shift rule unchanged.
    const mealBreak = isPartTime && shiftDuration >= 12 ? 1 : 0;
    overtimeHours = Math.max(0, rawOvertime - mealBreak);
  }

  // Night bonus:
  // Paid ONLY if employee clocks out between 12:00 AM (00:00) and 7:00 AM (07:00)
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
    breakDeductedHours: breakInfo?.breakDeductedHours,
    paidHours: breakInfo?.paidHours,
    breakApplied: breakInfo?.breakApplied,
    breakReason: breakInfo?.breakReason,
    breakWindowStart: breakInfo?.breakWindowStart,
    breakWindowEnd: breakInfo?.breakWindowEnd,
  };
}

// Calculate overtime hours (early arrival before duty start + late departure beyond duty end)
export function calculateOvertimeHours(
  clockIn: string,
  clockOut: string,
  dutyEndTime: string = '18:00',
  dutyStartTime: string = '09:00'
): number {
  if (!clockIn || !clockOut || !clockIn.includes(':') || !clockOut.includes(':')) return 0;
  const tIn = parseTimeToDecimal(clockIn);
  let tOut = parseTimeToDecimal(clockOut);
  if (tOut < tIn) tOut += 24;
  const dStart = parseTimeToDecimal(dutyStartTime);
  let dEnd = parseTimeToDecimal(dutyEndTime);
  if (dEnd < dStart) dEnd += 24;

  const earlyArrivalOvertime = tIn < dStart ? Math.max(0, Math.min(dStart, tOut) - tIn) : 0;
  const lateDepartureOvertime = tOut > dEnd ? Math.max(0, tOut - Math.max(dEnd, tIn)) : 0;
  const shiftDuration = Math.max(0, tOut - tIn);
  const mealBreak = shiftDuration >= 12 ? 1 : 0;
  return Math.round(Math.max(0, earlyArrivalOvertime + lateDepartureOvertime - mealBreak) * 100) / 100;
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
  totalHours: number; // Net paid hours for payroll calculation
  rawTotalHours: number; // Raw shift duration hours before break deduction
  totalBreakHours: number; // Total break hours deducted (for matching assigned shifts)
  breakTimeMinutes: number; // Configured break time per shift in minutes (default: 60)
  breakMode: BreakMode; // Active break time deduction mode
  breakWindowStart?: string; // Active break period window start e.g. "12:00"
  breakWindowEnd?: string; // Active break period window end e.g. "14:00"
  assignedShiftType: ShiftType; // Assigned shift type for break deduction ('Day' | 'Night')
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

// Helper to format currency, handling negative balances as -<symbol>X and custom company currencies
export function formatCurrency(amount: number, currencySymbol: string = '$', _currencyCode?: string): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeAmount * 100) / 100;
  const sym = currencySymbol || '$';
  if (rounded < 0) {
    return `-${sym}${Math.abs(rounded).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${sym}${rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
  let rawTotalHours = 0;
  let totalBreakHours = 0;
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
  const assignedShiftType = employee.assignedShiftType || detectShiftType(dutyStart, dutyEnd);
  const breakTimeMinutes = typeof employee.breakTimeMinutes === 'number' ? employee.breakTimeMinutes : 60;
  const breakMode: BreakMode = employee.breakMode || 'scheduled';
  const breakWindow = getEmployeeBreakWindow(employee);

  empAttendances.forEach((att) => {
    const isNight = detectShiftType(att.clockIn, att.clockOut) === 'Night';
    rawTotalHours += att.hoursWorked;

    if (empType === 'full-time') {
      const metrics = calculateFullTimeShiftMetrics(att, employee);
      const effectiveHours = metrics.paidHours !== undefined ? metrics.paidHours : att.hoursWorked;
      totalHours += effectiveHours;
      totalBreakHours += metrics.breakDeductedHours || 0;
      if (isNight) {
        nightShiftsCount++;
        nightHours += effectiveHours;
      } else {
        dayShiftsCount++;
        dayHours += effectiveHours;
      }

      overtimeHours += metrics.overtimeHours;
      totalUnworkedHours += metrics.unworkedHours;
      totalLateHours += metrics.lateHours;
      totalEarlyLeaveHours += metrics.earlyLeaveHours;
      if (metrics.unworkedHours > 0) {
        unworkedShiftsCount++;
      }
    } else {
      // Part-time employee: calculate break deduction according to assigned breakMode
      const breakInfo = calculateShiftBreakAndPaidHours(att.clockIn, att.clockOut, employee, att.breakTaken);
      totalHours += breakInfo.paidHours;
      totalBreakHours += breakInfo.breakDeductedHours;

      if (isNight) {
        nightShiftsCount++;
        nightHours += breakInfo.paidHours;
      } else {
        dayShiftsCount++;
        dayHours += breakInfo.paidHours;
      }

      // fixed attendance time is used ONLY for calculating overtime
      const metrics = calculateFullTimeShiftMetrics(employee, att.clockIn, att.clockOut, att.date);
      overtimeHours += metrics.overtimeHours;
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
    overtimePay = Math.round(overtimeHours * employee.hourlyRate * 100) / 100;
    nightBonusTotal = nightShiftsCount * employee.nightBonus;
    // For part-time, payroll calculates salary without breaktime (totalHours = total paid hours after break deduction)
    grossSalary = Math.round((totalHours * employee.hourlyRate + nightBonusTotal) * 100) / 100;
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
    rawTotalHours: Math.round(rawTotalHours * 100) / 100,
    totalBreakHours: Math.round(totalBreakHours * 100) / 100,
    breakTimeMinutes,
    breakMode,
    breakWindowStart: breakWindow.breakWindowStart,
    breakWindowEnd: breakWindow.breakWindowEnd,
    assignedShiftType,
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
  designation: string;
  employeeType: 'part-time' | 'full-time';
  dutyStartTime: string;
  dutyEndTime: string;
  daysOff: string[];
  date: string;
  dayOfWeek: string;
  daysAgo: number;
  missedDutyHours: number;
  isToday: boolean;
  isBeforeJoinDate: boolean;
  joinDateStr: string;
}

export interface AutoAbsenceOptions {
  lookbackDays?: number;
  respectJoinDate?: boolean;
  monthFilter?: string;
  includeToday?: boolean;
}

export function detectAutoAbsences(
  employees: Employee[],
  attendances: Attendance[],
  currentDateStr?: string,
  options?: AutoAbsenceOptions
): AutoAbsenceAlert[] {
  const alerts: AutoAbsenceAlert[] = [];
  const realTodayStr =
    !currentDateStr || currentDateStr === '2026-07-12'
      ? getLocalTodayDateStr()
      : currentDateStr;

  const lookbackDays = options?.lookbackDays ?? 14;
  const respectJoinDate = options?.respectJoinDate ?? false;
  const includeToday = options?.includeToday ?? true;
  const monthFilter = options?.monthFilter;

  const activeRunningEmployees = employees.filter(
    (e) => e.isApproved !== false && (e.status || 'active') !== 'suspended'
  );

  const [ty, tm, td] = realTodayStr.split('-').map(Number);
  const todayLocal = new Date(ty, (tm || 1) - 1, td || 1);

  activeRunningEmployees.forEach((emp) => {
    const dutyStart = emp.dutyStartTime || '09:00';
    const dutyEnd = emp.dutyEndTime || '18:00';
    const missedDutyHours = Math.max(1, calculateHoursWorked(dutyStart, dutyEnd));

    // Determine employee join date in YYYY-MM-DD
    let joinDateStr = realTodayStr;
    if (emp.createdAt) {
      const parsedJoin = new Date(emp.createdAt);
      if (!isNaN(parsedJoin.getTime())) {
        const jy = parsedJoin.getFullYear();
        const jm = String(parsedJoin.getMonth() + 1).padStart(2, '0');
        const jd = String(parsedJoin.getDate()).padStart(2, '0');
        joinDateStr = `${jy}-${jm}-${jd}`;
      } else if (emp.createdAt.length >= 10) {
        joinDateStr = emp.createdAt.slice(0, 10);
      }
    }

    let windowStart = new Date(todayLocal);
    let windowEnd = new Date(todayLocal);
    if (!includeToday) {
      windowEnd.setDate(windowEnd.getDate() - 1);
    }

    if (monthFilter && monthFilter !== 'all' && monthFilter.includes('-')) {
      const [my, mm] = monthFilter.split('-').map(Number);
      if (!isNaN(my) && !isNaN(mm)) {
        windowStart = new Date(my, mm - 1, 1);
        const lastDayOfMonth = new Date(my, mm, 0);
        windowEnd = lastDayOfMonth < windowEnd ? lastDayOfMonth : windowEnd;
      }
    } else {
      windowStart.setDate(windowStart.getDate() - Math.max(1, lookbackDays - 1));
    }

    if (respectJoinDate && joinDateStr) {
      const [jy, jm, jd] = joinDateStr.split('-').map(Number);
      if (!isNaN(jy) && !isNaN(jm) && !isNaN(jd)) {
        const joinDt = new Date(jy, jm - 1, jd);
        if (joinDt > windowStart) {
          windowStart = joinDt;
        }
      }
    }

    const cursor = new Date(windowStart);
    while (cursor <= windowEnd) {
      const cy = cursor.getFullYear();
      const cm = String(cursor.getMonth() + 1).padStart(2, '0');
      const cd = String(cursor.getDate()).padStart(2, '0');
      const dateStr = `${cy}-${cm}-${cd}`;
      const dayOfWeek = getDayName(dateStr);

      // Only check scheduled workdays (days not in employee's customized daysOff)
      if (!(emp.daysOff || []).includes(dayOfWeek)) {
        const hasAttendance = attendances.some(
          (a) => a.employeeId === emp.id && a.date === dateStr
        );
        const isCheckedInOnDate = Boolean(
          emp.activeCheckIn && emp.activeCheckIn.date === dateStr
        );
        const isManuallyAbsent = (emp.unauthorizedAbsences || []).includes(dateStr);

        if (!hasAttendance && !isCheckedInOnDate && !isManuallyAbsent) {
          const daysAgo = getAttendanceDaysAgo(dateStr, realTodayStr);
          alerts.push({
            employeeId: emp.id,
            employeeName: emp.name,
            designation:
              emp.designation ||
              (emp.employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff'),
            employeeType: emp.employeeType || 'part-time',
            dutyStartTime: dutyStart,
            dutyEndTime: dutyEnd,
            daysOff: emp.daysOff || [],
            date: dateStr,
            dayOfWeek,
            daysAgo,
            missedDutyHours,
            isToday: dateStr === realTodayStr,
            isBeforeJoinDate: dateStr < joinDateStr,
            joinDateStr,
          });
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  });

  // Sort by date descending, then employee name
  return alerts.sort(
    (a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName)
  );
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

// Get current local date in YYYY-MM-DD format
export function getLocalTodayDateStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get current local time in HH:MM 24-hour format
export function getCurrentTime24h(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// Return the earliest date (YYYY-MM-DD) within the allowed 2-day window (today - 2 days)
export function getMinEditableDateStr(referenceTodayStr?: string): string {
  const todayStr = referenceTodayStr || getLocalTodayDateStr();
  const [y, m, d] = todayStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 2);
  const minY = dt.getFullYear();
  const minM = String(dt.getMonth() + 1).padStart(2, '0');
  const minD = String(dt.getDate()).padStart(2, '0');
  return `${minY}-${minM}-${minD}`;
}

// Return number of days between referenceTodayStr (default today) and attDateStr
export function getAttendanceDaysAgo(attDateStr: string, referenceTodayStr?: string): number {
  if (!attDateStr || !attDateStr.includes('-')) return 999;
  const todayStr = referenceTodayStr || getLocalTodayDateStr();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ay, am, ad] = attDateStr.split('-').map(Number);
  if (isNaN(ty) || isNaN(tm) || isNaN(td) || isNaN(ay) || isNaN(am) || isNaN(ad)) return 999;
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const attUtc = Date.UTC(ay, am - 1, ad);
  return Math.floor((todayUtc - attUtc) / (1000 * 60 * 60 * 24));
}

// Every employee can only update or delete attendance till previous 2 days (today, 1 day ago, 2 days ago)
export function isAttendanceWithinEditableWindow(attDateStr: string, referenceTodayStr?: string): boolean {
  const diffDays = getAttendanceDaysAgo(attDateStr, referenceTodayStr);
  return diffDays >= 0 && diffDays <= 2;
}

// Check if an employee can edit/delete an attendance record:
// 1. First check if Manager has Unlocked attendance editing for this employee (special case: allows editing 2+ days previous attendance).
// 2. If Locked by Manager (default), only allow editing/deleting up to 2 days previous attendance.
export function canEmployeeEditAttendance(
  attDateStr: string,
  attendanceEditUnlocked?: boolean,
  referenceTodayStr?: string
): boolean {
  if (attendanceEditUnlocked === true) {
    return true;
  }
  return isAttendanceWithinEditableWindow(attDateStr, referenceTodayStr);
}

// Parse "HH:MM" into minutes since 00:00
export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr || !timeStr.includes(':')) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
}

// Format minutes since 00:00 back to "HH:MM" (24h)
export function formatMinutesTo24h(totalMinutes: number): string {
  const normalized = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Format "HH:MM" (24h) to "h:mm AM/PM"
export function format24hTo12h(timeStr: string): string {
  if (!timeStr || !timeStr.includes(':')) return timeStr;
  const [hRaw, mRaw] = timeStr.split(':').map(Number);
  if (isNaN(hRaw) || isNaN(mRaw)) return timeStr;
  const h = ((hRaw % 24) + 24) % 24;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mRaw).padStart(2, '0')} ${ampm}`;
}

// Return the earliest allowed next check-in time (last clockOut + 1 minute) for a date with existing shifts
export function getNextAllowedCheckInTimeForDate(existingDayShifts: Attendance[]): string | null {
  if (!existingDayShifts || existingDayShifts.length === 0) return null;
  let maxOutMin = -1;
  existingDayShifts.forEach((att) => {
    const inMin = parseTimeToMinutes(att.clockIn);
    let outMin = parseTimeToMinutes(att.clockOut);
    if (outMin <= inMin) outMin += 1440;
    if (outMin > maxOutMin) {
      maxOutMin = outMin;
    }
  });
  if (maxOutMin < 0) return null;
  return formatMinutesTo24h(maxOutMin + 1);
}

// Validate a Check-In time on a date against existing shifts on the same day.
// Rule: Cannot check in during or at the exact end minute of an existing shift.
// E.g. if checked in 10:00 AM and checked out 5:00 PM (17:00), next check-in on the same day must be from 5:01 PM (17:01).
export function validateSameDayCheckInTime(
  existingDayShifts: Attendance[],
  checkInTime: string
): {
  valid: boolean;
  conflictingShift?: Attendance;
  requiredNextCheckIn?: string;
  message?: string;
} {
  if (!existingDayShifts || existingDayShifts.length === 0) {
    return { valid: true };
  }
  const newInMin = parseTimeToMinutes(checkInTime);
  for (const att of existingDayShifts) {
    const inMin = parseTimeToMinutes(att.clockIn);
    let outMin = parseTimeToMinutes(att.clockOut);
    if (outMin <= inMin) outMin += 1440;

    if (newInMin >= inMin && newInMin <= outMin) {
      const requiredNext = formatMinutesTo24h(outMin + 1);
      return {
        valid: false,
        conflictingShift: att,
        requiredNextCheckIn: requiredNext,
        message: `Same-day time conflict: You already logged ${format24hTo12h(att.clockIn)} – ${format24hTo12h(att.clockOut)} (${att.clockIn} – ${att.clockOut}) today. Your next check-in must be from ${format24hTo12h(requiredNext)} (${requiredNext}) or later.`,
      };
    }
  }
  return { valid: true };
}

// Validate a full shift [clockIn, clockOut] against existing shifts on the same day.
// Rule: Multiple shifts on the same day are allowed, but times cannot overlap or share the same boundary minute.
// E.g. if Shift 1 is 10:00–17:00 (10:00 AM – 5:00 PM), Shift 2 after it must start at 17:01 (5:01 PM) or later.
export function validateSameDayShiftRange(
  existingDayShifts: Attendance[],
  clockIn: string,
  clockOut: string,
  excludeShiftId?: string
): {
  valid: boolean;
  conflictingShift?: Attendance;
  requiredNextCheckIn?: string;
  message?: string;
} {
  if (!clockIn || !clockOut) {
    return { valid: false, message: 'Please provide both Clock-In and Clock-Out times.' };
  }
  const newInMin = parseTimeToMinutes(clockIn);
  let newOutMin = parseTimeToMinutes(clockOut);
  if (newOutMin <= newInMin) newOutMin += 1440;

  for (const att of existingDayShifts) {
    if (excludeShiftId && att.id === excludeShiftId) continue;
    const inMin = parseTimeToMinutes(att.clockIn);
    let outMin = parseTimeToMinutes(att.clockOut);
    if (outMin <= inMin) outMin += 1440;

    // Overlap or touching at the exact boundary minute (e.g. 17:00 and 17:00)
    if (newInMin <= outMin && newOutMin >= inMin) {
      const requiredNext = formatMinutesTo24h(outMin + 1);
      return {
        valid: false,
        conflictingShift: att,
        requiredNextCheckIn: requiredNext,
        message: `Same-day time conflict: Shift ${format24hTo12h(att.clockIn)} – ${format24hTo12h(att.clockOut)} (${att.clockIn} – ${att.clockOut}) is already logged on this day. Next shift after ${format24hTo12h(att.clockOut)} must check in from ${format24hTo12h(requiredNext)} (${requiredNext}) or later.`,
      };
    }
  }
  return { valid: true };
}

// Check if an employee is working today (either currently checked in via button OR has a logged shift today)
export function isEmployeeWorkingOnDate(
  emp: Employee,
  attendances: Attendance[],
  referenceTodayStr?: string
): boolean {
  const todayStr = referenceTodayStr || getLocalTodayDateStr();
  if (emp.activeCheckIn && emp.activeCheckIn.date === todayStr) {
    return true;
  }
  return attendances.some((att) => att.employeeId === emp.id && att.date === todayStr);
}

// Determine the default break checkbox state for an employee based on their
// most frequent (majority) choice across previous shifts with breakTaken recorded.
// Defaults to true (checked) when there is no history or a tie.
export function getDefaultBreakTakenForEmployee(
  employeeId: string | undefined,
  attendances: Attendance[]
): {
  defaultBreakTaken: boolean;
  checkedCount: number;
  uncheckedCount: number;
  totalCount: number;
  isFromHistory: boolean;
} {
  if (!employeeId) {
    return {
      defaultBreakTaken: true,
      checkedCount: 0,
      uncheckedCount: 0,
      totalCount: 0,
      isFromHistory: false,
    };
  }
  let checkedCount = 0;
  let uncheckedCount = 0;
  for (const att of attendances) {
    if (att.employeeId === employeeId && typeof att.breakTaken === 'boolean') {
      if (att.breakTaken) checkedCount++;
      else uncheckedCount++;
    }
  }
  const totalCount = checkedCount + uncheckedCount;
  if (totalCount === 0) {
    return {
      defaultBreakTaken: true,
      checkedCount: 0,
      uncheckedCount: 0,
      totalCount: 0,
      isFromHistory: false,
    };
  }
  return {
    defaultBreakTaken: checkedCount >= uncheckedCount,
    checkedCount,
    uncheckedCount,
    totalCount,
    isFromHistory: true,
  };
}
