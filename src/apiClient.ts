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

// ===================== GEOFENCE VERIFICATION API =====================
export interface PhoneGeoSessionData {
  sessionId: string;
  employeeId: string;
  employeeName: string;
  status: 'pending' | 'verified' | 'outside' | 'low_accuracy' | 'expired';
  createdAt: number;
  expiresAt: number;
  verifiedAt?: string;
  deviceInfo?: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  accuracy?: number;
  distanceMeters?: number;
  verificationToken?: string;
  message?: string;
}

export async function createPhoneGeoSessionApi(
  employeeId: string,
  employeeName?: string
): Promise<{ success: boolean; session?: PhoneGeoSessionData; office?: any; message?: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance/geo-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId, employeeName }),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, message: err.message || 'Failed to create QR session' };
  }
}

export async function fetchPhoneGeoSessionApi(
  sessionId: string
): Promise<{ success: boolean; session?: PhoneGeoSessionData; office?: any; message?: string }> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance/geo-session/${encodeURIComponent(sessionId)}`);
    return await res.json();
  } catch (err: any) {
    return { success: false, message: err.message || 'Failed to fetch QR session' };
  }
}

export async function verifyPhoneLocationViaApi(
  sessionId: string,
  payload: {
    latitude: number;
    longitude: number;
    accuracy: number;
    deviceInfo?: string;
  }
): Promise<{
  verified: boolean;
  status: string;
  session?: PhoneGeoSessionData;
  office?: any;
  message?: string;
}> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance/geo-session/${encodeURIComponent(sessionId)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err: any) {
    return { verified: false, status: 'error', message: err.message || 'Network error verifying location' };
  }
}

export async function resetPhoneGeoSessionApi(
  sessionId: string
): Promise<{ success: boolean; session?: PhoneGeoSessionData }> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance/geo-session/${encodeURIComponent(sessionId)}/reset`, {
      method: 'POST',
    });
    return await res.json();
  } catch {
    return { success: false };
  }
}

export async function verifyGeofenceViaApi(payload: {
  latitude: number;
  longitude: number;
  accuracy: number;
  employeeId?: string;
  timestamp?: number;
}): Promise<{
  verified: boolean;
  status: string;
  distanceMeters: number;
  allowedRadiusMeters: number;
  accuracyMeters: number;
  message: string;
  verificationToken?: string;
  verifiedAt?: string;
}> {
  try {
    const res = await fetch(`${BASE_URL}/api/attendance/verify-geofence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    console.warn('Backend geofence verification failed, returning client fallback', err);
    return {
      verified: false,
      status: 'error',
      distanceMeters: 0,
      allowedRadiusMeters: 100,
      accuracyMeters: payload.accuracy,
      message: 'Failed to contact server for backend geofence verification.',
    };
  }
}



