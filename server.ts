import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

app.use(express.json());

// In-memory data store for backend API caching & calculations
interface EmployeeStore {
  id: string;
  name: string;
  designation?: string;
  email?: string;
  hourlyRate?: number;
  nightBonus?: number;
  monthlySalary?: number;
  lateFine?: number;
  absencePenalty?: number;
  employeeType?: string;
  daysOff?: string[];
  dutyStartTime?: string;
  dutyEndTime?: string;
  isApproved?: boolean;
  unauthorizedAbsences?: string[];
}

interface AttendanceStore {
  id: string;
  employeeId: string;
  date: string;
  clockIn: string;
  clockOut: string;
  hoursWorked: number;
  shiftType: 'Day' | 'Night';
  isLate?: boolean;
}

interface AdvanceStore {
  id: string;
  employeeId: string;
  amount: number;
  date: string;
  status: 'pending' | 'approved' | 'rejected';
}

interface ManagerStore {
  id: string;
  email: string;
  name: string;
  password?: string;
  assignedAt: string;
  assignedBy: string;
}

interface BossStore {
  id: string;
  email: string;
  name: string;
  password?: string;
  assignedAt: string;
  assignedBy: string;
  isPrimary?: boolean;
}

const employees: EmployeeStore[] = [];
const attendances: AttendanceStore[] = [];
const advances: AdvanceStore[] = [];
const managers: ManagerStore[] = [];
const bosses: BossStore[] = [];

// ===================== HELPER FUNCTIONS =====================
function parseTimeToDecimal(timeStr: string): number {
  if (!timeStr || !timeStr.includes(':')) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h + m / 60;
}

function detectShiftType(clockIn: string, clockOut?: string): 'Day' | 'Night' {
  function isNightWindow(timeStr?: string): boolean {
    if (!timeStr || !timeStr.includes(':')) return false;
    const [h, m] = timeStr.split(':').map(Number);
    const mins = h * 60 + m;
    return mins >= 0 && mins <= 420; // 00:00 to 07:00 (12:00 AM to 7:00 AM)
  }
  // Matches Kotlin SalaryEngine: Only shifts that clock out between 12:00 AM and 7:00 AM qualify
  return clockOut && isNightWindow(clockOut) ? 'Night' : 'Day';
}

function calculateHoursWorked(clockIn: string, clockOut: string): number {
  if (!clockIn || !clockOut || !clockIn.includes(':') || !clockOut.includes(':')) return 0;
  const t1 = parseTimeToDecimal(clockIn);
  let t2 = parseTimeToDecimal(clockOut);
  let diff = t2 - t1;
  if (diff < 0) diff += 24;
  return Math.round(diff * 100) / 100;
}

function calculateFullTimeShiftMetrics(
  emp: EmployeeStore,
  clockIn: string,
  clockOut: string,
  dateStr?: string,
  breakTaken?: boolean
) {
  const dStart = parseTimeToDecimal(emp.dutyStartTime || '09:00');
  let dEnd = parseTimeToDecimal(emp.dutyEndTime || '18:00');
  if (dEnd < dStart) dEnd += 24;

  const tIn = parseTimeToDecimal(clockIn);
  let tOut = parseTimeToDecimal(clockOut);
  if (tOut < tIn) tOut += 24;

  const shiftDuration = Math.max(0, tOut - tIn);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dateStr && dateStr.includes('-')
    ? (() => {
        const [y, m, d] = dateStr.split('-').map(Number);
        return days[new Date(y, m - 1, d).getDay()];
      })()
    : '';
  const isOffDay = Boolean(dayName && Array.isArray((emp as any).daysOff) && (emp as any).daysOff.includes(dayName));
  const isFullTime = emp.employeeType === 'full-time';

  let lateHours = 0;
  let earlyLeaveHours = 0;
  let overtimeHours = 0;
  let paidHours = shiftDuration;

  if (isOffDay) {
    const breakMode = (emp as any).breakMode || 'scheduled';
    const breakMins = typeof (emp as any).breakTimeMinutes === 'number' ? (emp as any).breakTimeMinutes : 60;
    const breakHours = Math.max(0, breakMins / 60);
    if (breakMode === 'manual_checkbox') {
      if (breakTaken !== false && breakHours > 0) {
        paidHours = Math.max(0, shiftDuration - breakHours);
      }
    } else if (breakHours > 0 && shiftDuration > breakHours) {
      paidHours = Math.max(0, shiftDuration - breakHours);
    }
    overtimeHours = paidHours;
  } else {
    // 1. Late arrival
    if (tIn > dStart) {
      lateHours = Math.max(0, Math.min(dEnd, tIn) - dStart);
    }
    // 2. Early leave
    if (tOut < dEnd) {
      earlyLeaveHours = Math.max(0, dEnd - Math.max(dStart, tOut));
    }
    // 3. Early arrival overtime (arriving before scheduled duty start)
    const earlyOvertime = tIn < dStart ? Math.max(0, Math.min(dStart, tOut) - tIn) : 0;
    // 4. Late departure overtime (working past scheduled duty end)
    const lateOvertime = tOut > dEnd ? Math.max(0, tOut - Math.max(dEnd, tIn)) : 0;

    // Full-time workdays never deduct meal/break hours from overtime
    const mealBreak = !isFullTime && shiftDuration >= 12 ? 1 : 0;
    overtimeHours = Math.max(0, earlyOvertime + lateOvertime - mealBreak);
  }

  // Night shift bonus: clock-out between 12:00 AM (00:00) and 7:00 AM (07:00)
  const isNight = detectShiftType(clockIn, clockOut) === 'Night' ||
    (tOut > 24 && (tOut - 24) >= 0 && (tOut - 24) <= 7);

  const roundedOt = Math.round(overtimeHours * 100) / 100;
  const hourlyRate = emp.hourlyRate || 30;
  const nightBonus = emp.nightBonus || 40;
  const overtimePay = Math.round(roundedOt * hourlyRate * 100) / 100;
  const nightBonusPay = isNight ? nightBonus : 0;

  return {
    dutyStartTime: emp.dutyStartTime || '09:00',
    dutyEndTime: emp.dutyEndTime || '18:00',
    lateHours: Math.round(lateHours * 100) / 100,
    earlyLeaveHours: Math.round(earlyLeaveHours * 100) / 100,
    unworkedHours: Math.round((lateHours + earlyLeaveHours) * 100) / 100,
    overtimeHours: roundedOt,
    paidHours: Math.round(paidHours * 100) / 100,
    isNightBonus: isNight,
    nightBonusApplied: isNight,
    overtimePay,
    nightBonusPay,
    totalAdditionalPay: Math.round((overtimePay + nightBonusPay) * 100) / 100,
  };
}

function calculateEmployeeSalary(
  emp: EmployeeStore,
  customAtts?: AttendanceStore[],
  customAdvs?: AdvanceStore[]
) {
  const empAtts = customAtts || attendances.filter((a) => a.employeeId === emp.id);
  const empAdvs = customAdvs || advances.filter((ad) => ad.employeeId === emp.id);

  const isFullTime = emp.employeeType === 'full-time';
  let totalHours = 0;
  let dayHours = 0;
  let nightHours = 0;
  let nightBonusesTotal = 0;
  let overtimeHours = 0;
  let overtimePay = 0;

  const hourlyRate = emp.hourlyRate || 30;
  const nightBonus = emp.nightBonus || 40;
  const monthlySalary = emp.monthlySalary || 4000;

  let paidTotalHours = 0;
  empAtts.forEach((att) => {
    const hours = calculateHoursWorked(att.clockIn, att.clockOut);
    totalHours += hours;

    if (isFullTime) {
      const metrics = calculateFullTimeShiftMetrics(emp, att.clockIn, att.clockOut, att.date, (att as any).breakTaken);
      const effectiveHours = metrics.paidHours;
      paidTotalHours += effectiveHours;
      overtimeHours += metrics.overtimeHours;
      overtimePay += metrics.overtimePay;
      nightBonusesTotal += metrics.nightBonusPay;
      if (metrics.isNightBonus) {
        nightHours += effectiveHours;
      } else {
        dayHours += effectiveHours;
      }
    } else {
      const shift = detectShiftType(att.clockIn, att.clockOut);
      const assignedShift = (emp as any).assignedShiftType || detectShiftType((emp as any).dutyStartTime || '09:00', (emp as any).dutyEndTime || '18:00');
      const breakMode = (emp as any).breakMode || 'scheduled';
      const breakMins = typeof (emp as any).breakTimeMinutes === 'number' ? (emp as any).breakTimeMinutes : 60;
      const breakHours = Math.max(0, breakMins / 60);
      let paidHours = hours;
      if (breakMode === 'manual_checkbox') {
        if ((att as any).breakTaken !== false && breakHours > 0) {
          paidHours = Math.max(0, hours - breakHours);
        }
      } else if (shift === assignedShift && breakHours > 0) {
        paidHours = Math.max(0, hours - breakHours);
      }
      paidTotalHours += paidHours;
      if (shift === 'Night') {
        nightHours += paidHours;
        nightBonusesTotal += nightBonus;
      } else {
        dayHours += paidHours;
      }
    }
  });

  const regularPay = isFullTime ? monthlySalary : Math.round(paidTotalHours * hourlyRate * 100) / 100;
  const dayPay = Math.round(dayHours * hourlyRate * 100) / 100;
  const nightPay = Math.round((nightHours * hourlyRate + nightBonusesTotal) * 100) / 100;
  const grossSalary = isFullTime
    ? Math.round((regularPay + overtimePay + nightBonusesTotal) * 100) / 100
    : Math.round((regularPay + nightBonusesTotal) * 100) / 100;

  const absenceDeductions = (emp.unauthorizedAbsences?.length || 0) * (emp.absencePenalty || 50);
  const lateDeductions = empAtts.filter((a) => a.isLate).length * (emp.lateFine || 10);
  const totalDeductions = Math.round((absenceDeductions + lateDeductions) * 100) / 100;

  const approvedAdvances = empAdvs.filter((a) => a.status === 'approved').reduce((sum, a) => sum + a.amount, 0);
  const pendingAdvances = empAdvs.filter((a) => a.status === 'pending').reduce((sum, a) => sum + a.amount, 0);
  const netSalary = Math.max(0, Math.round((grossSalary - totalDeductions - approvedAdvances) * 100) / 100);

  return {
    employeeId: emp.id,
    employeeName: emp.name,
    totalHours: Math.round(totalHours * 100) / 100,
    dayHours: Math.round(dayHours * 100) / 100,
    nightHours: Math.round(nightHours * 100) / 100,
    dayPay,
    nightPay,
    nightBonusesTotal: Math.round(nightBonusesTotal * 100) / 100,
    grossSalary,
    regularPay,
    overtimeHours: Math.round(overtimeHours * 100) / 100,
    overtimePay: Math.round(overtimePay * 100) / 100,
    absenceDeductions,
    lateDeductions,
    totalDeductions,
    approvedAdvances: Math.round(approvedAdvances * 100) / 100,
    pendingAdvances: Math.round(pendingAdvances * 100) / 100,
    netSalary,
    shiftCount: empAtts.length,
    lateCount: empAtts.filter((a) => a.isLate).length,
    absenceCount: emp.unauthorizedAbsences?.length || 0,
  };
}

// ===================== API ROUTES =====================
// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    engine: 'Express + Ktor/Kotlin compatible',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Authentication endpoint
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const trimmed = (email || '').trim().toLowerCase();

  // 1. Executive Boss Identity & Appointed Bosses
  const matchedBoss = bosses.find((b) => b.email.toLowerCase() === trimmed);
  if (matchedBoss) {
    const expectedPass = matchedBoss.password || 'password123';
    // STRICT: Only allow the exact expected password. Never allow old or default password after change!
    if (password === expectedPass) {
      return res.json({
        success: true,
        user: {
          id: matchedBoss.id,
          name: matchedBoss.name || 'Executive Director',
          email: matchedBoss.email,
          role: 'boss',
        },
      });
    }
    return res.status(401).json({ success: false, message: 'Incorrect password for Executive Director account.' });
  }

  // 2. Manager Identity
  const foundManager = managers.find((m) => m.email.toLowerCase() === trimmed);
  if (foundManager) {
    const matchedEmp = employees.find((e) => (e.email || '').toLowerCase() === trimmed);
    const expectedPass = foundManager.password || (matchedEmp as any)?.password || 'password123';
    // STRICT: Only allow exact password
    if (password === expectedPass) {
      return res.json({
        success: true,
        user: {
          id: foundManager.id,
          name: foundManager.name,
          email: foundManager.email,
          role: 'manager',
        },
      });
    }
    return res.status(401).json({ success: false, message: 'Incorrect password for manager account.' });
  }

  // 3. Employee Identity
  const foundEmp = employees.find((e) => (e.email || '').toLowerCase() === trimmed);
  if (foundEmp) {
    const expectedPass = (foundEmp as any).password || 'password123';
    // STRICT: Only allow exact password
    if (password === expectedPass) {
      return res.json({
        success: true,
        user: {
          id: foundEmp.id,
          name: foundEmp.name,
          email: foundEmp.email || trimmed,
          role: 'employee',
          employeeId: foundEmp.id,
        },
      });
    }
    return res.status(401).json({ success: false, message: 'Incorrect employee password.' });
  }

  return res.status(401).json({ success: false, message: 'Account not found. Please verify credentials or register.' });
});

// Change Password Endpoint (All Users: Boss, Manager, Employee)
app.post('/api/auth/change-password', (req, res) => {
  const { email, newPassword, oldPassword } = req.body || {};
  const trimmed = (email || '').trim().toLowerCase();

  // User MUST enter old password
  if (!oldPassword || oldPassword.trim().length === 0) {
    return res.status(400).json({ success: false, message: 'You must enter your old password to change your password.' });
  }

  if (!newPassword || newPassword.trim().length < 4) {
    return res.status(400).json({ success: false, message: 'Password must be at least 4 characters long.' });
  }

  if (oldPassword === newPassword) {
    return res.status(400).json({ success: false, message: 'New password must be different from your old password.' });
  }

  // 1. Check Boss
  const matchedBoss = bosses.find((b) => b.email.toLowerCase() === trimmed);
  if (matchedBoss) {
    const activeCurrent = matchedBoss.password || 'password123';
    if (oldPassword !== activeCurrent) {
      return res.status(401).json({ success: false, message: 'Incorrect old password.' });
    }

    if (matchedBoss) {
      matchedBoss.password = newPassword.trim();
    } else {
      bosses.push({
        id: 'exec-primary',
        email: trimmed,
        name: 'Executive Director',
        password: newPassword.trim(),
        assignedAt: new Date().toISOString(),
        assignedBy: 'System Bootstrap',
        isPrimary: false,
      });
    }
    return res.json({ success: true, message: 'Executive Boss password updated successfully.' });
  }

  // 2. Check Manager
  const foundManager = managers.find((m) => m.email.toLowerCase() === trimmed);
  if (foundManager) {
    const matchedEmp = employees.find((e) => (e.email || '').toLowerCase() === trimmed);
    const activeCurrent = foundManager.password || (matchedEmp as any)?.password || 'password123';
    if (oldPassword !== activeCurrent) {
      return res.status(401).json({ success: false, message: 'Incorrect old password.' });
    }

    foundManager.password = newPassword.trim();
    if (matchedEmp) {
      (matchedEmp as any).password = newPassword.trim();
    }
    return res.json({ success: true, message: 'Manager password updated successfully.' });
  }

  // 3. Check Employee
  const foundEmp = employees.find((e) => (e.email || '').toLowerCase() === trimmed);
  if (foundEmp) {
    const activeCurrent = (foundEmp as any).password || 'password123';
    if (oldPassword !== activeCurrent) {
      return res.status(401).json({ success: false, message: 'Incorrect old password.' });
    }

    (foundEmp as any).password = newPassword.trim();
    return res.json({ success: true, message: 'Employee password updated successfully.' });
  }

  res.status(404).json({ success: false, message: 'User account not found.' });
});

// Employee Roster
app.get('/api/employees', (req, res) => {
  res.json(employees);
});

app.post('/api/employees', (req, res) => {
  const newEmp = req.body;
  if (!newEmp || !newEmp.id) {
    return res.status(400).json({ error: 'Invalid employee record' });
  }
  const existingIdx = employees.findIndex((e) => e.id === newEmp.id);
  if (existingIdx !== -1) {
    employees[existingIdx] = { ...employees[existingIdx], ...newEmp };
  } else {
    employees.push(newEmp);
  }
  res.status(201).json(newEmp);
});

// Attendance Records
app.get('/api/attendance', (req, res) => {
  const empId = req.query.employeeId as string;
  if (empId) {
    return res.json(attendances.filter((a) => a.employeeId === empId));
  }
  res.json(attendances);
});

app.post('/api/attendance', (req, res) => {
  const att = req.body;
  if (!att || !att.id) {
    return res.status(400).json({ error: 'Invalid attendance record' });
  }
  const toMin = (t: string): number => {
    const [h, m] = (t || '00:00').split(':').map(Number);
    return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
  };
  const newInMin = toMin(att.clockIn);
  let newOutMin = toMin(att.clockOut);
  if (newOutMin <= newInMin) newOutMin += 1440;

  const existingIdx = attendances.findIndex((a) => a.id === att.id);
  const overlappingShift = attendances.find((a) => {
    if (a.employeeId !== att.employeeId || a.date !== att.date || a.id === att.id) return false;
    const inMin = toMin(a.clockIn);
    let outMin = toMin(a.clockOut);
    if (outMin <= inMin) outMin += 1440;
    return newInMin <= outMin && newOutMin >= inMin;
  });

  if (overlappingShift) {
    return res.status(409).json({
      error: `Same-day time conflict: Shift (${overlappingShift.clockIn} – ${overlappingShift.clockOut}) already exists on ${att.date}. Next check-in must start at least 1 minute after ${overlappingShift.clockOut}.`,
    });
  }
  if (existingIdx !== -1) {
    attendances[existingIdx] = att;
  } else {
    attendances.push(att);
  }
  res.status(201).json(att);
});

app.put('/api/attendance/:id/toggle-late', (req, res) => {
  const att = attendances.find((a) => a.id === req.params.id);
  if (att) {
    att.isLate = !att.isLate;
    return res.json(att);
  }
  res.status(404).json({ error: 'Attendance not found' });
});

app.delete('/api/attendance/:id', (req, res) => {
  const idx = attendances.findIndex((a) => a.id === req.params.id);
  if (idx !== -1) {
    attendances.splice(idx, 1);
    return res.json({ deleted: true });
  }
  res.status(404).json({ error: 'Attendance not found' });
});

// Employee CRUD & Approval
app.put('/api/employees/:id/approval', (req, res) => {
  const emp = employees.find((e) => e.id === req.params.id);
  if (emp) {
    emp.isApproved = true;
    return res.json(emp);
  }
  res.status(404).json({ error: 'Employee not found' });
});

app.put('/api/employees/:id', (req, res) => {
  const idx = employees.findIndex((e) => e.id === req.params.id);
  if (idx !== -1) {
    employees[idx] = { ...employees[idx], ...req.body };
    return res.json(employees[idx]);
  }
  const newEmp = { ...req.body, id: req.params.id };
  employees.push(newEmp);
  res.status(201).json(newEmp);
});

app.delete('/api/employees/:id', (req, res) => {
  const idx = employees.findIndex((e) => e.id === req.params.id);
  if (idx !== -1) {
    employees.splice(idx, 1);
    return res.json({ deleted: true });
  }
  res.status(404).json({ error: 'Employee not found' });
});

// Advance Salary Requests
app.get('/api/advances', (req, res) => {
  res.json(advances);
});

app.post('/api/advances', (req, res) => {
  const adv = req.body;
  if (!adv || !adv.id) {
    return res.status(400).json({ error: 'Invalid advance request' });
  }
  const existingIdx = advances.findIndex((a) => a.id === adv.id);
  if (existingIdx !== -1) {
    advances[existingIdx] = adv;
  } else {
    advances.push(adv);
  }
  res.status(201).json(adv);
});

app.put('/api/advances/:id/status', (req, res) => {
  const status = (req.query.status as string) || req.body?.status || 'approved';
  const adv = advances.find((a) => a.id === req.params.id);
  if (adv) {
    adv.status = status as 'approved' | 'rejected' | 'pending';
    return res.json(adv);
  }
  res.status(404).json({ error: 'Advance request not found' });
});

// Background Calculations Endpoints (Mirroring Ktor SalaryEngine & AttendanceService)
app.post('/api/calculations/hours', (req, res) => {
  const { clockIn, clockOut } = req.body || {};
  if (!clockIn || !clockOut) {
    return res.status(400).json({ error: 'Missing clockIn or clockOut parameter' });
  }
  const hoursWorked = calculateHoursWorked(clockIn, clockOut);
  const shiftType = detectShiftType(clockIn, clockOut);
  res.json({ hoursWorked, shiftType });
});

app.post('/api/calculations/shift-metrics', (req, res) => {
  const { employee, clockIn, clockOut, date } = req.body || {};
  if (!employee || !clockIn || !clockOut) {
    return res.status(400).json({ error: 'Missing employee, clockIn, or clockOut' });
  }
  const metrics = calculateFullTimeShiftMetrics(employee, clockIn, clockOut, date);
  res.json(metrics);
});

app.post('/api/calculations/salary', (req, res) => {
  const { employee, attendances: customAtts, advances: customAdvs } = req.body || {};
  if (!employee) {
    return res.status(400).json({ error: 'Missing employee' });
  }
  const summary = calculateEmployeeSalary(employee, customAtts, customAdvs);
  res.json(summary);
});

app.post('/api/calculations/office-payroll', (req, res) => {
  const { employees: customEmps, attendances: customAtts, advances: customAdvs } = req.body || {};
  const emps = customEmps || employees.filter((e) => e.isApproved !== false);
  const summaries = emps.map((e: EmployeeStore) => calculateEmployeeSalary(e, customAtts, customAdvs));
  const totalGross = summaries.reduce((sum: number, s: any) => sum + s.grossSalary, 0);
  const totalAdvances = summaries.reduce((sum: number, s: any) => sum + s.approvedAdvances, 0);
  const totalNet = summaries.reduce((sum: number, s: any) => sum + s.netSalary, 0);

  res.json({
    totalEmployees: summaries.length,
    totalGrossSalary: Math.round(totalGross * 100) / 100,
    totalAdvances: Math.round(totalAdvances * 100) / 100,
    totalNetPayable: Math.round(totalNet * 100) / 100,
    employeeSummaries: summaries,
  });
});

// Payroll Calculations
app.get('/api/payroll/summary', (req, res) => {
  const activeEmps = employees.filter((e) => e.isApproved !== false);
  const summaries = activeEmps.map((e) => calculateEmployeeSalary(e));
  const totalGross = summaries.reduce((sum, s) => sum + s.grossSalary, 0);
  const totalAdvances = summaries.reduce((sum, s) => sum + s.approvedAdvances, 0);
  const totalNet = summaries.reduce((sum, s) => sum + s.netSalary, 0);

  res.json({
    totalEmployees: summaries.length,
    totalGrossSalary: Math.round(totalGross * 100) / 100,
    totalAdvances: Math.round(totalAdvances * 100) / 100,
    totalNetPayable: Math.round(totalNet * 100) / 100,
    employeeSummaries: summaries,
  });
});

app.get('/api/payroll/employee/:id', (req, res) => {
  const emp = employees.find((e) => e.id === req.params.id);
  if (!emp) {
    return res.status(404).json({ error: 'Employee not found' });
  }
  res.json(calculateEmployeeSalary(emp));
});

// Managers
app.get('/api/managers', (req, res) => {
  res.json(managers);
});

app.post('/api/managers', (req, res) => {
  const mgr = req.body;
  if (!mgr || !mgr.id) {
    return res.status(400).json({ error: 'Invalid manager record' });
  }
  const existingIdx = managers.findIndex(
    (m) => m.id === mgr.id || (mgr.email && m.email?.toLowerCase() === mgr.email.toLowerCase())
  );
  if (existingIdx !== -1) {
    managers[existingIdx] = { ...managers[existingIdx], ...mgr };
    return res.json(managers[existingIdx]);
  }
  managers.push(mgr);
  res.status(201).json(mgr);
});

app.delete('/api/managers/:id', (req, res) => {
  const idx = managers.findIndex((m) => m.id === req.params.id);
  if (idx !== -1) {
    managers.splice(idx, 1);
    return res.json({ deleted: true });
  }
  res.status(404).json({ error: 'Manager not found' });
});

// Bosses
app.get('/api/bosses', (req, res) => {
  res.json(bosses);
});

app.post('/api/bosses', (req, res) => {
  const boss = req.body;
  if (!boss || !boss.email) {
    return res.status(400).json({ error: 'Invalid boss record: email is required' });
  }
  const trimmed = boss.email.trim().toLowerCase();
  const existingIdx = bosses.findIndex(
    (b) => b.email.toLowerCase() === trimmed || (boss.id && b.id === boss.id)
  );
  if (existingIdx !== -1) {
    return res.json(bosses[existingIdx]);
  }
  const newBoss: BossStore = {
    id: boss.id || `boss-${Date.now()}`,
    email: trimmed,
    name: boss.name || 'Executive Boss',
    password: boss.password || 'password123',
    assignedAt: boss.assignedAt || new Date().toISOString(),
    assignedBy: boss.assignedBy || 'Executive Director',
    isPrimary: false,
  };
  bosses.push(newBoss);
  res.status(201).json(newBoss);
});

app.delete('/api/bosses/:id', (req, res) => {
  const target = bosses.find((b) => b.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'Boss not found' });
  }
  const idx = bosses.findIndex((b) => b.id === req.params.id);
  if (idx !== -1) {
    bosses.splice(idx, 1);
    return res.json({ deleted: true });
  }
  res.status(404).json({ error: 'Boss not found' });
});

// ===================== VITE MIDDLEWARE & STATIC SERVE =====================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 ChronosPay Full-Stack Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
