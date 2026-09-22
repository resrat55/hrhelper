import { Employee, Attendance, AdvanceRequest, AssignedManager, AssignedBoss, BackendEmployeeSalarySummary, BackendOfficePayrollSummary, AuthUser } from './types';

// Detect whether we are in browser environment
const BASE_URL = typeof window !== 'undefined' ? '' : 'http://localhost:3000';

export async function fetchHealth(): Promise<{ status: string; engine: string; version: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/health`);
    if (!res.ok) throw new Error('Health check failed');
    return await res.json();
  } catch (err) {
    console.warn('Backend API /api/health unavailable:', err);
    return { status: 'fallback', engine: 'client', version: '1.0.0' };
  }
}

export async function loginViaApi(
  email: string,
  password?: string
): Promise<{ success: boolean; user?: AuthUser; message?: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return await res.json();
  } catch (err) {
    console.warn('Backend API /api/auth/login error:', err);
    return { success: false, message: 'Network connection to backend server failed' };
  }
}

export async function fetchPayrollSummaryFromApi(): Promise<BackendOfficePayrollSummary | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/payroll/summary`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchEmployeeSalaryFromApi(employeeId: string): Promise<BackendEmployeeSalarySummary | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/payroll/employee/${encodeURIComponent(employeeId)}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function syncAttendanceToApi(attendance: Attendance): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(attendance),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncAdvanceToApi(advance: AdvanceRequest): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/advances`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(advance),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncEmployeeToApi(employee: Employee): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(employee),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function approveEmployeeViaApi(employeeId: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/employees/${encodeURIComponent(employeeId)}/approval`, {
      method: 'PUT',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function toggleLateAttendanceViaApi(attendanceId: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance/${encodeURIComponent(attendanceId)}/toggle-late`, {
      method: 'PUT',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function updateAdvanceStatusViaApi(advanceId: string, status: 'approved' | 'rejected'): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/advances/${encodeURIComponent(advanceId)}/status?status=${status}`, {
      method: 'PUT',
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ===================== BACKEND ENGINE CALCULATION OPERATIONS =====================

export async function calculateHoursViaBackend(
  clockIn: string,
  clockOut: string
): Promise<{ hoursWorked: number; shiftType: 'Day' | 'Night' } | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/calculations/hours`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clockIn, clockOut }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function calculateShiftMetricsViaBackend(
  employee: Employee,
  clockIn: string,
  clockOut: string,
  date?: string
): Promise<any | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/calculations/shift-metrics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employee, clockIn, clockOut, date }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function calculateSalaryViaBackend(
  employee: Employee,
  attendances?: Attendance[],
  advances?: AdvanceRequest[]
): Promise<BackendEmployeeSalarySummary | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/calculations/salary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employee, attendances, advances }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function calculateOfficePayrollViaBackend(
  employees: Employee[],
  attendances?: Attendance[],
  advances?: AdvanceRequest[]
): Promise<BackendOfficePayrollSummary | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/calculations/office-payroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employees, attendances, advances }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// ===================== BOSS & PASSWORD OPERATIONS =====================

export async function fetchBossesFromApi(): Promise<AssignedBoss[]> {
  try {
    const res = await fetch(`${BASE_URL}/api/bosses`);
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export async function createBossViaApi(boss: Partial<AssignedBoss>): Promise<AssignedBoss | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/bosses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(boss),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function deleteBossViaApi(bossId: string): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/bosses/${encodeURIComponent(bossId)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function changePasswordViaApi(params: {
  email: string;
  newPassword: string;
  oldPassword?: string;
  role?: string;
}): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    return {
      success: res.ok && data.success !== false,
      message: data.message || (res.ok ? 'Password updated successfully' : 'Failed to change password'),
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Connection to authentication service failed',
    };
  }
}


