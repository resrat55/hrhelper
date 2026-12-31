export type ShiftType = 'Day' | 'Night';
export type BreakMode = 'scheduled' | 'manual_checkbox';
export type UserRole = 'platform_admin' | 'manager' | 'employee' | 'boss';
export type CompanyStatus = 'pending' | 'approved' | 'suspended';

export interface Company {
  id: string;
  companyUserId: string; // Full locked prefix + optional custom suffix (e.g. "AC678-HQ")
  companyIdPrefix: string; // Auto-generated non-customizable prefix
  companyIdSuffix: string; // Owner-customized second part
  name: string;
  officialNumber: string;
  additionalNumbers?: string[]; // Additional company phone numbers managed by owners
  email: string;
  address: string;
  description: string;
  country: string;
  currencyCode: string;
  currencySymbol: string;
  status: CompanyStatus;
  ownerEmail: string;
  ownerEmails?: string[]; // All active owner emails kept in sync with assigned bosses
  ownerName: string;
  ownerEmailVerified?: boolean;
  emailVerifiedAt?: string;
  ownerAuthUid?: string;
  createdAt: string;
  updatedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface PlatformAdmin {
  id: string;
  email: string;
  name?: string;
  password?: string; // Set by the admin themselves on first login
  isPrimary?: boolean;
  needsPasswordSetup?: boolean; // True when added by email only
  mustChangePasswordOnFirstLogin?: boolean; // True when authority assigned an initial password
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  assignedAt: string;
  assignedBy: string;
}

export interface AssignedManager {
  id: string;
  email: string;
  name?: string;
  password?: string;
  companyId?: string;
  companyUserId?: string;
  mustChangePasswordOnFirstLogin?: boolean;
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  assignedAt: string;
  assignedBy: string;
}

export interface AssignedBoss {
  id: string;
  email: string;
  name?: string;
  password?: string;
  companyId?: string;
  companyUserId?: string;
  mustChangePasswordOnFirstLogin?: boolean;
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  assignedAt: string;
  assignedBy: string;
  isPrimary?: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  employeeId?: string;
  companyId?: string;
  companyUserId?: string;
  emailVerified?: boolean;
}

export type MessageCategory = 'directive' | 'inquiry' | 'payroll' | 'urgent' | 'general' | 'leave';

export interface DirectMessage {
  id: string;
  companyId?: string;
  senderId: string;
  senderName: string;
  senderRole: 'boss' | 'manager' | 'employee';
  recipientRole: 'manager' | 'boss' | 'employee';
  recipientId?: string;
  subject: string;
  content: string;
  createdAt: string;
  read: boolean;
  category: MessageCategory;
  replyToId?: string;
}

export interface EmployeeNotification {
  id: string;
  type: 'warning' | 'absence' | 'advance' | 'system';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface Employee {
  id: string;
  companyId?: string;
  companyUserId?: string;
  name: string;
  designation?: string; // Designation set by Manager
  email: string;
  password?: string;
  hourlyRate: number;
  nightBonus: number; // flat extra per night shift
  warnings: string[]; // warnings/messages sent by admin
  unauthorizedAbsences: string[]; // dates of unauthorized absences e.g. "YYYY-MM-DD"
  notifications?: EmployeeNotification[]; // dynamic notifications tracked with read/unread state
  seenNotificationIds?: string[];
  createdAt: string;
  daysOff: string[]; // e.g. ["Saturday", "Sunday"]
  isApproved: boolean; // false for pending registrations
  mustChangePasswordOnFirstLogin?: boolean;
  emailVerified?: boolean;
  emailVerifiedAt?: string;
  employeeType?: 'part-time' | 'full-time';
  fixedSalary?: number; // fixed monthly salary for full-time employee
  dutyStartTime?: string; // fixed duty start time e.g. "09:00" (for part-time: used only for calculating overtime)
  dutyEndTime?: string; // fixed duty end time e.g. "18:00" (for part-time: used only for calculating overtime)
  breakTimeMinutes?: number; // Break time in minutes set by manager for part-time (default: 60)
  breakMode?: BreakMode; // 'scheduled' = running break window method; 'manual_checkbox' = employee checkbox method (default checked)
  breakStartTime?: string; // Break period window start time (e.g. "12:00" for noon lunch or "17:00" for dinner)
  breakEndTime?: string; // Break period window end time (e.g. "14:00" for noon lunch or "19:00" for dinner)
  assignedShiftType?: ShiftType; // Assigned shift type (e.g. 'Day'); used with scheduled shift window
  attendanceEditUnlocked?: boolean; // Manager lock/unlock: false/undefined = Locked (can only edit 2 days previous attendance), true = Unlocked (special case: can edit 2+ days previous attendance)
  status?: 'active' | 'suspended'; // 'active' (running) or 'suspended' staff
  activeCheckIn?: {
    date: string;
    clockIn: string;
    startedAt?: string;
  } | null;
}

export interface Attendance {
  id: string;
  companyId?: string;
  employeeId: string;
  date: string; // "YYYY-MM-DD"
  clockIn: string; // "HH:MM" (24-hour format)
  clockOut: string; // "HH:MM" (24-hour format)
  shiftType: ShiftType;
  hoursWorked: number;
  isLate?: boolean;
  breakTaken?: boolean; // For 'manual_checkbox' mode: true/undefined deducts configured break hours, false skips deduction
}

export interface AdvanceRequest {
  id: string;
  companyId?: string;
  employeeId: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  date: string; // "YYYY-MM-DD"
  time?: string; // e.g. "10:45 AM"
  createdAt?: string; // ISO timestamp string e.g. "2026-07-12T10:45:00Z"
  reason?: string; // reason or description for the advance request
}

export type ExpenseCategory =
  | 'Food & Refreshments'
  | 'Transport'
  | 'Office Supplies'
  | 'Utilities'
  | 'Maintenance'
  | 'Other';

export interface CompanyExpense {
  id: string;
  companyId: string;
  title: string; // e.g. "Morning Breakfast"
  amount: number; // e.g. 50
  date: string; // "YYYY-MM-DD"
  category: ExpenseCategory;
  notes?: string;
  paidById: string;
  paidByName: string;
  paidByEmail: string;
  paidByRole: 'manager' | 'boss';
  createdAt: string;
  updatedAt?: string;
}

export type AnnouncementPriority = 'normal' | 'important' | 'urgent';

export interface AnnouncementComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'boss' | 'manager' | 'employee';
  content: string;
  createdAt: string;
}

export interface CompanyAnnouncement {
  id: string;
  companyId: string;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  pinned?: boolean;
  authorId: string;
  authorName: string;
  authorRole: 'boss' | 'manager';
  comments: AnnouncementComment[];
  createdAt: string;
  updatedAt?: string;
}

export interface BackendEmployeeSalarySummary {
  employeeId: string;
  employeeName: string;
  totalHours: number;
  dayHours: number;
  nightHours: number;
  dayPay: number;
  nightPay: number;
  nightBonusesTotal: number;
  grossSalary: number;
  regularPay: number;
  overtimeHours: number;
  overtimePay: number;
  absenceDeductions: number;
  lateDeductions: number;
  totalDeductions: number;
  approvedAdvances: number;
  pendingAdvances: number;
  netSalary: number;
  shiftCount: number;
  lateCount: number;
  absenceCount: number;
}

export interface BackendOfficePayrollSummary {
  totalEmployees: number;
  totalGrossSalary: number;
  totalAdvances: number;
  totalNetPayable: number;
  employeeSummaries: BackendEmployeeSalarySummary[];
}
