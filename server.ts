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
  assignedAt: string;
  assignedBy: string;
}

const employees: EmployeeStore[] = [];
const attendances: AttendanceStore[] = [];
const advances: AdvanceStore[] = [];
const managers: ManagerStore[] = [];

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
    return mins >= 0 && mins <= 420; // 00:00 to 07:00
  }
  return isNightWindow(clockIn) || isNightWindow(clockOut) ? 'Night' : 'Day';
}

function calculateHoursWorked(clockIn: string, clockOut: string): number {
  if (!clockIn || !clockOut || !clockIn.includes(':') || !clockOut.includes(':')) return 0;
  const t1 = parseTimeToDecimal(clockIn);
  let t2 = parseTimeToDecimal(clockOut);
  let diff = t2 - t1;
  if (diff < 0) diff += 24;
  return Math.round(diff * 100) / 100;
}

function calculateEmployeeSalary(emp: EmployeeStore) {
  const empAtts = attendances.filter((a) => a.employeeId === emp.id);
  const empAdvs = advances.filter((ad) => ad.employeeId === emp.id);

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
  const dStart = parseTimeToDecimal(emp.dutyStartTime || '09:00');
  const dEnd = parseTimeToDecimal(emp.dutyEndTime || '18:00');

  empAtts.forEach((att) => {
    const hours = calculateHoursWorked(att.clockIn, att.clockOut);
    totalHours += hours;

    if (isFullTime) {
      const tIn = parseTimeToDecimal(att.clockIn);
      let tOut = parseTimeToDecimal(att.clockOut);
      if (tOut < tIn) tOut += 24;

      if (tOut > dEnd) {
        const mealBreak = (tOut - tIn) >= 12 ? 1 : 0;
        const ot = Math.max(0, (tOut - Math.max(dEnd, tIn)) - mealBreak);
        overtimeHours += ot;
        overtimePay += ot * hourlyRate;
      }
      const isNight = detectShiftType(att.clockIn, att.clockOut) === 'Night' || (tOut > 24 && (tOut - 24) <= 7);
      if (isNight) {
        nightHours += hours;
        nightBonusesTotal += nightBonus;
      } else {
        dayHours += hours;
      }
    } else {
      const shift = detectShiftType(att.clockIn, att.clockOut);
      if (shift === 'Night') {
        nightHours += hours;
        nightBonusesTotal += nightBonus;
      } else {
        dayHours += hours;
      }
    }
  });

  const regularPay = isFullTime ? monthlySalary : Math.round(totalHours * hourlyRate * 100) / 100;
  const dayPay = Math.round(dayHours * hourlyRate * 100) / 100;
  const nightPay = Math.round((nightHours * hourlyRate + nightBonusesTotal) * 100) / 100;
  const grossSalary = isFullTime
    ? Math.round((regularPay + overtimePay + nightBonusesTotal) * 100) / 100
    : Math.round((regularPay + nightBonusesTotal) * 100) / 100;

  const absenceDeductions = (emp.unauthorizedAbsences?.length || 0) * (emp.absencePenalty || 50);
  const lateDeductions = empAtts.filter((a) => a.isLate).length * (emp.lateFine || 10);
  const totalDeductions = absenceDeductions + lateDeductions;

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
    approvedAdvances,
    pendingAdvances,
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

  // 1. Executive Boss Identity
  if (trimmed === 'proyocollection@gmail.com') {
    if (password === 'password123' || password === 'admin123') {
      return res.json({
        success: true,
        user: {
          id: 'exec-primary',
          name: 'Executive Director',
          email: 'proyocollection@gmail.com',
          role: 'boss',
        },
      });
    }
    return res.status(401).json({ success: false, message: 'Incorrect password for Executive Director account.' });
  }

  // 2. Manager Identity
  const foundManager = managers.find((m) => m.email.toLowerCase() === trimmed);
  if (foundManager) {
    if (password === 'password123') {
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

  return res.status(401).json({ success: false, message: 'Account not found. Please verify credentials or register.' });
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
  const existingIdx = attendances.findIndex((a) => a.id === att.id);
  if (existingIdx !== -1) {
    attendances[existingIdx] = att;
  } else {
    attendances.push(att);
  }
  res.status(201).json(att);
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
