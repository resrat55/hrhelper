import { Employee, Attendance, AdvanceRequest, AssignedManager, BackendEmployeeSalarySummary, BackendOfficePayrollSummary, AuthUser } from './types';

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
