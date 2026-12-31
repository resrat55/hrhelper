import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase,
  LogOut,
  Crown,
  Server,
  KeyRound,
  Shield,
  User,
  ShieldCheck,
  Building2,
  Coins,
  Copy,
  Check,
  AlertTriangle,
  X,
  MoreVertical,
  Users,
  Clock,
  TrendingDown,
  Receipt,
  Calendar,
  Mail,
  Megaphone,
  BarChart3,
  DollarSign,
  MessageSquare,
  LayoutDashboard,
} from 'lucide-react';
import { Employee, Attendance, AdvanceRequest, AuthUser, EmployeeNotification, DirectMessage, MessageCategory, AssignedManager, AssignedBoss, ShiftType, BreakMode, Company, PlatformAdmin, CompanyExpense, CompanyAnnouncement, AnnouncementPriority, AnnouncementComment } from './types';
import {
  INITIAL_EMPLOYEES,
  INITIAL_ATTENDANCE,
  INITIAL_ADVANCES,
  INITIAL_DIRECT_MESSAGES,
  DEFAULT_MANAGERS,
  INITIAL_BOSSES,
  INITIAL_PLATFORM_ADMINS,
  PRIMARY_PLATFORM_ADMIN_EMAIL,
  DEMO_EMPLOYEE_IDS,
  DEMO_ATTENDANCE_IDS,
  DEMO_ADVANCE_IDS,
  DEMO_MESSAGE_IDS,
  DEMO_MANAGER_IDS,
  DEMO_MANAGER_EMAILS,
  detectShiftType,
  calculateHoursWorked,
  ensureEmployeeNotifications,
  getLocalTodayDateStr,
  getCurrentTime24h,
  getMinEditableDateStr,
  isAttendanceWithinEditableWindow,
  canEmployeeEditAttendance,
  validateSameDayCheckInTime,
  validateSameDayShiftRange,
  format24hTo12h,
  parseTimeToMinutes,
  formatMinutesTo24h,
  formatCurrency,
  detectAutoAbsences,
} from './utils';
import EmployeeView, { EmployeeSubTab } from './components/EmployeeView';
import AdminView, { AdminSubTab } from './components/AdminView';
import LoginView from './components/LoginView';
import CompanyRegisterView from './components/CompanyRegisterView';
import PlatformAdminView, { PlatformAdminSubTab } from './components/PlatformAdminView';
import UserProfileModal from './components/UserProfileModal';
import InfoTip from './components/InfoTip';
import {
  subscribeToFirestore,
  syncEmployeeToDb,
  deleteEmployeeFromDb,
  syncAttendanceToDb,
  deleteAttendanceFromDb,
  deleteAttendancesByEmployeeIdFromDb,
  syncAdvanceToDb,
  deleteAdvanceFromDb,
  deleteAdvancesByEmployeeIdFromDb,
  syncMessageToDb,
  syncManagerToDb,
  deleteManagerFromDb,
  syncBossToDb,
  deleteBossFromDb,
  onBossesChange,
  onCompaniesChange,
  onPlatformAdminsChange,
  onExpensesChange,
  onAnnouncementsChange,
  syncCompanyToDb,
  deleteCompanyCascadeFromDb,
  syncPlatformAdminToDb,
  deletePlatformAdminFromDb,
  syncExpenseToDb,
  deleteExpenseFromDb,
  syncAnnouncementToDb,
  deleteAnnouncementFromDb,
  purgeAllDatabaseRecordsOnce,
  clearCompanyDbData,
  clearAllDbData,
  logOutFirebase,
  purgeDemoDocumentsFromDb,
  auth,
  onAuthStateChanged,
  requestPasswordResetLink,
  provisionAndSendVerificationEmail,
  sendUserInvitationLink,
} from './firebase';
import {
  fetchHealth,
  syncAttendanceToApi,
  syncAdvanceToApi,
  syncEmployeeToApi,
  fetchBossesFromApi,
  createBossViaApi,
  deleteBossViaApi,
} from './apiClient';

/*export const deduplicateBosses = (list: AssignedBoss[]): AssignedBoss[] => {
  const seenIds = new Set<string>();
  const seenEmails = new Set<string>();
  const result: AssignedBoss[] = [];
  for (const b of list) {
    if (!b) continue;
    const id = b.id || '';
    const email = (b.email || '').toLowerCase().trim();
    if ((id && seenIds.has(id)) || (email && seenEmails.has(email))) {
      continue;
    }
    if (id) seenIds.add(id);
    if (email) seenEmails.add(email);
    result.push(b);
  }
  return result;
};

export const deduplicateManagers = (list: AssignedManager[]): AssignedManager[] => {
  const seenIds = new Set<string>();
  const seenEmails = new Set<string>();
  const result: AssignedManager[] = [];
  for (const m of list) {
    if (!m) continue;
    const id = m.id || '';
    const email = (m.email || '').toLowerCase().trim();
    if ((id && seenIds.has(id)) || (email && seenEmails.has(email))) {
      continue;
    }
    if (id) seenIds.add(id);
    if (email) seenEmails.add(email);
    result.push(m);
  }
  return result;
};*/

export const deduplicateBosses = (list: AssignedBoss[]): AssignedBoss[] => {
  const map = new Map<string, AssignedBoss>();
  for (const b of list) {
    if (!b || !b.email) continue;
    const key = `${b.companyId || 'default'}::${b.email.toLowerCase().trim()}`;
    const existing = map.get(key);
    if (!existing || (b.password && !existing.password)) {
      map.set(key, b);
    }
  }
  return Array.from(map.values());
};

export const deduplicateManagers = (list: AssignedManager[]): AssignedManager[] => {
  const map = new Map<string, AssignedManager>();
  for (const m of list) {
    if (!m || !m.email) continue;
    const key = `${m.companyId || 'default'}::${m.email.toLowerCase().trim()}`;
    const existing = map.get(key);
    if (!existing || (m.password && !existing.password)) {
      map.set(key, m);
    }
  }
  return Array.from(map.values());
};

export const deduplicatePlatformAdmins = (list: PlatformAdmin[]): PlatformAdmin[] => {
  const map = new Map<string, PlatformAdmin>();
  for (const a of list) {
    if (!a || !a.email) continue;
    const key = a.email.toLowerCase().trim();
    const existing = map.get(key);
    if (!existing || (a.password && !existing.password) || a.needsPasswordSetup === false) {
      map.set(key, {
        ...existing,
        ...a,
      });
    }
  }
  return Array.from(map.values());
};

export const deduplicateCompanies = (list: Company[]): Company[] => {
  const map = new Map<string, Company>();
  for (const c of list) {
    if (!c || !c.id) continue;
    map.set(c.id, c);
  }
  return Array.from(map.values());
};

export const deduplicateExpenses = (list: CompanyExpense[]): CompanyExpense[] => {
  const map = new Map<string, CompanyExpense>();
  for (const ex of list) {
    if (!ex || !ex.id) continue;
    map.set(ex.id, ex);
  }
  return Array.from(map.values());
};

export default function App() {
  // Authenticated user state: AuthUser | null (login required)
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('office_auth_user');
    if (!saved) return null;
    try {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.employeeId && DEMO_EMPLOYEE_IDS.has(parsed.employeeId)) {
        localStorage.removeItem('office_auth_user');
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  // React State initialized from localStorage or defaults with automatic migration and demo account cleanup
  const [employees, setEmployees] = useState<Employee[]>(() => {
    const saved = localStorage.getItem('office_employees');
    if (!saved) return INITIAL_EMPLOYEES;
    try {
      const parsed: Employee[] = JSON.parse(saved);
      if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_EMPLOYEES;
      // Filter out demo accounts
      const nonDemo = parsed.filter((emp) => !DEMO_EMPLOYEE_IDS.has(emp.id));
      return nonDemo.map((emp) => {
        const name = emp.name || 'Staff Member';
        const defaultEmail = emp.email || `${name.toLowerCase().replace(/\s+/g, '')}@company.com`;
        const defaultPassword = emp.password || 'password123';
        return {
          ...emp,
          name,
          email: defaultEmail,
          password: defaultPassword,
          hourlyRate: typeof emp.hourlyRate === 'number' ? emp.hourlyRate : 20,
          nightBonus: typeof emp.nightBonus === 'number' ? emp.nightBonus : 50,
          fixedSalary: typeof emp.fixedSalary === 'number' ? emp.fixedSalary : 0,
          employeeType: emp.employeeType || 'part-time',
          isApproved: emp.isApproved !== undefined ? emp.isApproved : true,
          daysOff: Array.isArray(emp.daysOff) && emp.daysOff.length > 0 ? emp.daysOff : ['Saturday', 'Sunday'],
          warnings: Array.isArray(emp.warnings) ? emp.warnings : [],
          unauthorizedAbsences: Array.isArray(emp.unauthorizedAbsences) ? emp.unauthorizedAbsences : [],
          notifications: Array.isArray(emp.notifications) ? emp.notifications : ensureEmployeeNotifications(emp),
          seenNotificationIds: Array.isArray(emp.seenNotificationIds) ? emp.seenNotificationIds : [],
          createdAt: emp.createdAt || getLocalTodayDateStr(),
        };
      });
    } catch {
      return INITIAL_EMPLOYEES;
    }
  });

  const [attendances, setAttendances] = useState<Attendance[]>(() => {
    const saved = localStorage.getItem('office_attendance');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Filter out demo attendances and records tied to demo accounts
          return parsed.filter(
            (a: Attendance) => !DEMO_ATTENDANCE_IDS.has(a.id) && !DEMO_EMPLOYEE_IDS.has(a.employeeId)
          );
        }
      } catch {
        return INITIAL_ATTENDANCE;
      }
    }
    return INITIAL_ATTENDANCE;
  });

  const [advances, setAdvances] = useState<AdvanceRequest[]>(() => {
    const saved = localStorage.getItem('office_advances');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Filter out demo advances and records tied to demo accounts
          return parsed
            .filter((adv: AdvanceRequest) => !DEMO_ADVANCE_IDS.has(adv.id) && !DEMO_EMPLOYEE_IDS.has(adv.employeeId))
            .map((adv: AdvanceRequest, idx: number) => ({
              ...adv,
              time: adv.time || (idx % 2 === 0 ? '10:45 AM' : '02:30 PM'),
              createdAt: adv.createdAt || `${adv.date}T${idx % 2 === 0 ? '10:45:00' : '14:30:00'}.000Z`,
            }));
        }
      } catch {
        // fallback
      }
    }
    return INITIAL_ADVANCES;
  });

  const [messages, setMessages] = useState<DirectMessage[]>(() => {
    const saved = localStorage.getItem('office_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (msg: DirectMessage) =>
              !DEMO_MESSAGE_IDS.has(msg.id) &&
              !DEMO_EMPLOYEE_IDS.has(msg.senderId) &&
              (!msg.recipientId || !DEMO_EMPLOYEE_IDS.has(msg.recipientId))
          );
        }
      } catch {
        return INITIAL_DIRECT_MESSAGES;
      }
    }
    return INITIAL_DIRECT_MESSAGES;
  });

  // Assigned Operations Managers (Boss only can add or remove)
  const [managers, setManagers] = useState<AssignedManager[]>(() => {
    const saved = localStorage.getItem('office_managers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const nonDemo = parsed.filter(
            (m) => !DEMO_MANAGER_IDS.has(m.id) && !DEMO_MANAGER_EMAILS.has(m.email?.toLowerCase())
          );
          return deduplicateManagers(nonDemo);
        }
      } catch {
        return DEFAULT_MANAGERS;
      }
    }
    return DEFAULT_MANAGERS;
  });

  // Assigned Executive Bosses (Executive Boss can add or remove other bosses)
  const [bosses, setBosses] = useState<AssignedBoss[]>(() => {
    const saved = localStorage.getItem('office_bosses');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const deduped = deduplicateBosses(parsed);
          if (deduped.length > 0) return deduped;
        }
      } catch {
        return INITIAL_BOSSES;
      }
    }
    return INITIAL_BOSSES;
  });

  // Auth Screen Toggle ('login' vs separate 'company_register' page)
  const [authScreen, setAuthScreen] = useState<'login' | 'company_register'>('login');
  const [copiedCompanyId, setCopiedCompanyId] = useState(false);

  // Multi-Tenant Companies Registry (Metadata only)
  const [companies, setCompanies] = useState<Company[]>(() => {
    const saved = localStorage.getItem('office_companies');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateCompanies(parsed);
      } catch {}
    }
    return [];
  });

  // Main Platform Admins (empty on fresh launch; primary admin is fully removable)
  const [platformAdmins, setPlatformAdmins] = useState<PlatformAdmin[]>(() => {
    const saved = localStorage.getItem('office_platform_admins');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicatePlatformAdmins(parsed);
      } catch {}
    }
    return INITIAL_PLATFORM_ADMINS;
  });

  // Company Expenses / Other Costs (strictly scoped by companyId)
  const [expenses, setExpenses] = useState<CompanyExpense[]>(() => {
    const saved = localStorage.getItem('office_expenses');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return deduplicateExpenses(parsed);
      } catch {}
    }
    return [];
  });

  // Company Announcements (created by manager/boss, viewable and commentable by everyone)
  const [announcements, setAnnouncements] = useState<CompanyAnnouncement[]>(() => {
    const saved = localStorage.getItem('office_announcements');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  // User Profile Modal State (Access to details & password reset)
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Header 3-Dot Navigation Menu & Controlled Active Tabs
  const [isFeaturesMenuOpen, setIsFeaturesMenuOpen] = useState(false);
  const featuresMenuRef = useRef<HTMLDivElement | null>(null);
  const [adminTab, setAdminTab] = useState<AdminSubTab>('dashboard');
  const [employeeTab, setEmployeeTab] = useState<EmployeeSubTab>('dashboard');
  const [platformAdminTab, setPlatformAdminTab] = useState<PlatformAdminSubTab>('dashboard');

  useEffect(() => {
    if (!isFeaturesMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (featuresMenuRef.current && !featuresMenuRef.current.contains(event.target as Node)) {
        setIsFeaturesMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFeaturesMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFeaturesMenuOpen]);

  // Selected Simulated Employee ID for the Employee Workspace
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => {
    const saved = localStorage.getItem('office_selected_emp');
    if (saved && !DEMO_EMPLOYEE_IDS.has(saved)) return saved;
    return '';
  });

  const [isDbLive, setIsDbLive] = useState(true);
  const [backendApiStatus, setBackendApiStatus] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [employeesLoaded, setEmployeesLoaded] = useState(false);
  const [managersLoaded, setManagersLoaded] = useState(false);
  const [bossesLoaded, setBossesLoaded] = useState(false);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [platformAdminsLoaded, setPlatformAdminsLoaded] = useState(false);

  const reportSyncError = (context: string, err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err || '');
    let detail = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) detail = String(parsed.error);
    } catch {}
    console.error(`[Sync Error] ${context}:`, err);
    setSyncError(`${context}: ${detail || 'Unable to sync with database.'}`);
  };

  // Verify full-stack backend health
  useEffect(() => {
    fetchHealth()
      .then((res) => {
        if (res.status === 'ok') {
          setBackendApiStatus('connected');
        } else {
          setBackendApiStatus('connected'); // Fallback connection available
        }
      })
      .catch(() => {
        setBackendApiStatus('offline');
      });
  }, []);

  // Real-time Firestore synchronization & One-time fresh launch database wipe
  useEffect(() => {
    // One-time full fresh-launch database purge (guarded by Firestore sentinel test/fresh_launch_v2)
    purgeAllDatabaseRecordsOnce()
      .then((didPurge) => {
        if (didPurge) {
          [
            'office_auth_user',
            'office_employees',
            'office_attendance',
            'office_advances',
            'office_messages',
            'office_managers',
            'office_bosses',
            'office_companies',
            'office_platform_admins',
            'office_expenses',
            'office_selected_emp',
            'office_executive_password',
          ].forEach((k) => localStorage.removeItem(k));
          setAuthUser(null);
          setEmployees([]);
          setAttendances([]);
          setAdvances([]);
          setMessages([]);
          setManagers([]);
          setBosses([]);
          setCompanies([]);
          setPlatformAdmins([]);
          setExpenses([]);
          setSelectedEmployeeId('');
        }
      })
      .catch(() => {});

    // Also clear any legacy demo documents
    purgeDemoDocumentsFromDb(
      DEMO_EMPLOYEE_IDS,
      DEMO_ATTENDANCE_IDS,
      DEMO_ADVANCE_IDS,
      DEMO_MESSAGE_IDS,
      DEMO_MANAGER_IDS
    ).catch(() => {});

    // Clean any lingering demo IDs from localStorage
    try {
      ['office_employees', 'office_attendance', 'office_advances', 'office_messages', 'office_managers'].forEach((key) => {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const cleaned = parsed.filter((item: any) => {
                if (!item) return false;
                if (
                  DEMO_EMPLOYEE_IDS.has(item.id) ||
                  DEMO_ATTENDANCE_IDS.has(item.id) ||
                  DEMO_ADVANCE_IDS.has(item.id) ||
                  DEMO_MESSAGE_IDS.has(item.id) ||
                  DEMO_MANAGER_IDS.has(item.id) ||
                  (item.email && DEMO_MANAGER_EMAILS.has(item.email.toLowerCase()))
                ) return false;
                if (item.employeeId && DEMO_EMPLOYEE_IDS.has(item.employeeId)) return false;
                if (item.senderId && DEMO_EMPLOYEE_IDS.has(item.senderId)) return false;
                return true;
              });
              localStorage.setItem(key, JSON.stringify(cleaned));
            }
          } catch {}
        }
      });
      const rawBosses = localStorage.getItem('office_bosses');
      if (rawBosses) {
        try {
          const parsed = JSON.parse(rawBosses);
          if (Array.isArray(parsed)) {
            const deduped = deduplicateBosses(parsed);
            localStorage.setItem('office_bosses', JSON.stringify(deduped));
            setBosses(deduped);
          }
        } catch {}
      }
      const currentSelectedEmp = localStorage.getItem('office_selected_emp');
      if (currentSelectedEmp && DEMO_EMPLOYEE_IDS.has(currentSelectedEmp)) {
        localStorage.removeItem('office_selected_emp');
      }
      const rawAuth = localStorage.getItem('office_auth_user');
      if (rawAuth) {
        try {
          const parsed = JSON.parse(rawAuth);
          if (parsed && DEMO_MANAGER_EMAILS.has(parsed.email?.toLowerCase())) {
            localStorage.removeItem('office_auth_user');
            setAuthUser(null);
          }
        } catch {}
      }
    } catch {}

    const unsubscribe = subscribeToFirestore(
      (firestoreEmployees) => {
        setIsDbLive(true);
        const nonDemo = firestoreEmployees.filter((emp) => !DEMO_EMPLOYEE_IDS.has(emp.id));
        setEmployees(nonDemo);
        setEmployeesLoaded(true);
      },
      (firestoreAttendance) => {
        setIsDbLive(true);
        const nonDemo = firestoreAttendance.filter(
          (a) => !DEMO_ATTENDANCE_IDS.has(a.id) && !DEMO_EMPLOYEE_IDS.has(a.employeeId)
        );
        setAttendances(nonDemo);
      },
      (firestoreAdvances) => {
        setIsDbLive(true);
        const nonDemo = firestoreAdvances.filter(
          (adv) => !DEMO_ADVANCE_IDS.has(adv.id) && !DEMO_EMPLOYEE_IDS.has(adv.employeeId)
        );
        setAdvances(nonDemo);
      },
      (firestoreMessages) => {
        setIsDbLive(true);
        const nonDemo = firestoreMessages.filter(
          (msg) =>
            !DEMO_MESSAGE_IDS.has(msg.id) &&
            !DEMO_EMPLOYEE_IDS.has(msg.senderId) &&
            (!msg.recipientId || !DEMO_EMPLOYEE_IDS.has(msg.recipientId))
        );
        setMessages(nonDemo);
      },
      (err) => {
        setIsDbLive(false);
        reportSyncError('Live sync interrupted', err);
      },
      (firestoreManagers) => {
        setIsDbLive(true);
        const nonDemo = (firestoreManagers || []).filter(
          (m) => !DEMO_MANAGER_IDS.has(m.id) && !DEMO_MANAGER_EMAILS.has(m.email?.toLowerCase())
        );
        setManagers(deduplicateManagers(nonDemo));
        setManagersLoaded(true);
      }
    );

    const unsubscribeBosses = onBossesChange(
      (firestoreBosses) => {
        setIsDbLive(true);
        setBosses(deduplicateBosses(firestoreBosses || []));
        setBossesLoaded(true);
      },
      (err) => {
        setIsDbLive(false);
        reportSyncError('Owners sync interrupted', err);
      }
    );

    const unsubscribeCompanies = onCompaniesChange(
      (firestoreCompanies) => {
        setIsDbLive(true);
        setCompanies(deduplicateCompanies(firestoreCompanies || []));
        setCompaniesLoaded(true);
      },
      (err) => {
        setIsDbLive(false);
        reportSyncError('Companies sync interrupted', err);
      }
    );

    const unsubscribePlatformAdmins = onPlatformAdminsChange(
      (firestoreAdmins) => {
        setIsDbLive(true);
        setPlatformAdmins(deduplicatePlatformAdmins(firestoreAdmins || []));
        setPlatformAdminsLoaded(true);
      },
      (err) => {
        setIsDbLive(false);
        reportSyncError('Admins sync interrupted', err);
      }
    );

    const unsubscribeExpenses = onExpensesChange(
      (firestoreExpenses) => {
        setIsDbLive(true);
        setExpenses(deduplicateExpenses(firestoreExpenses || []));
      },
      (err) => {
        setIsDbLive(false);
        reportSyncError('Other costs sync interrupted', err);
      }
    );

    const unsubscribeAnnouncements = onAnnouncementsChange(
      (firestoreAnnouncements) => {
        setIsDbLive(true);
        setAnnouncements(firestoreAnnouncements || []);
      },
      (err) => {
        setIsDbLive(false);
        reportSyncError('Announcements sync interrupted', err);
      }
    );

    // Listen to Firebase Auth state for automatic email verification sync
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setAuthUser((prev) => {
          if (!prev) return null;
          if (prev.email.toLowerCase() === fbUser.email?.toLowerCase()) {
            if (prev.emailVerified !== fbUser.emailVerified) {
              return { ...prev, emailVerified: fbUser.emailVerified };
            }
          }
          return prev;
        });
      }
    });

    return () => {
      unsubscribe();
      unsubscribeBosses();
      unsubscribeCompanies();
      unsubscribePlatformAdmins();
      unsubscribeExpenses();
      unsubscribeAnnouncements();
      unsubAuth();
    };
  }, []);

  // Write authUser to LocalStorage
  useEffect(() => {
    if (authUser) {
      localStorage.setItem('office_auth_user', JSON.stringify(authUser));
    } else {
      localStorage.removeItem('office_auth_user');
    }
  }, [authUser]);

  // Live session revocation: kick out deleted users or users whose company was removed/suspended
  useEffect(() => {
    if (!authUser) return;
    const emailLower = (authUser.email || '').trim().toLowerCase();

    const forceSignOut = (reason: string) => {
      logOutFirebase().catch(() => {});
      localStorage.removeItem('office_auth_user');
      setAuthNotice(reason);
      setAuthUser(null);
      setAuthScreen('login');
    };

    if (authUser.role === 'platform_admin') {
      if (!platformAdminsLoaded) return;
      const stillExists = platformAdmins.some((a) => a.email.toLowerCase().trim() === emailLower);
      if (!stillExists) {
        forceSignOut('Your Platform Admin account has been removed.');
      }
      return;
    }

    if (companiesLoaded && authUser.companyId) {
      const comp = companies.find((c) => c.id === authUser.companyId);
      if (!comp) {
        forceSignOut('Your company workspace no longer exists or has been removed.');
        return;
      }
      if (comp.status === 'suspended') {
        forceSignOut(`"${comp.name}" has been suspended by the Platform Admin.`);
        return;
      }
    }

    if (authUser.role === 'boss' && bossesLoaded) {
      const stillExists = bosses.some(
        (b) =>
          b.email.toLowerCase().trim() === emailLower &&
          (!authUser.companyId || b.companyId === authUser.companyId)
      );
      if (!stillExists) {
        forceSignOut('Your owner account has been removed from this company.');
      }
      return;
    }

    if (authUser.role === 'manager' && managersLoaded) {
      const stillExists = managers.some(
        (m) =>
          m.email.toLowerCase().trim() === emailLower &&
          (!authUser.companyId || m.companyId === authUser.companyId)
      );
      if (!stillExists) {
        forceSignOut('Your manager account has been removed from this company.');
      }
      return;
    }

    if (authUser.role === 'employee' && employeesLoaded) {
      const stillExists = employees.some(
        (e) =>
          (e.id === authUser.employeeId || (e.email || '').toLowerCase().trim() === emailLower) &&
          (!authUser.companyId || e.companyId === authUser.companyId)
      );
      if (!stillExists) {
        forceSignOut('Your employee account has been removed from this company.');
      }
    }
  }, [
    authUser,
    platformAdmins,
    platformAdminsLoaded,
    companies,
    companiesLoaded,
    bosses,
    bossesLoaded,
    managers,
    managersLoaded,
    employees,
    employeesLoaded,
  ]);

  // Write to LocalStorage on changes
  useEffect(() => {
    localStorage.setItem('office_employees', JSON.stringify(employees));
  }, [employees]);

  useEffect(() => {
    localStorage.setItem('office_attendance', JSON.stringify(attendances));
  }, [attendances]);

  useEffect(() => {
    localStorage.setItem('office_advances', JSON.stringify(advances));
  }, [advances]);

  useEffect(() => {
    localStorage.setItem('office_messages', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    localStorage.setItem('office_managers', JSON.stringify(managers));
  }, [managers]);

  useEffect(() => {
    localStorage.setItem('office_bosses', JSON.stringify(bosses));
  }, [bosses]);

  useEffect(() => {
    localStorage.setItem('office_companies', JSON.stringify(companies));
  }, [companies]);

  useEffect(() => {
    localStorage.setItem('office_platform_admins', JSON.stringify(platformAdmins));
  }, [platformAdmins]);

  useEffect(() => {
    localStorage.setItem('office_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem('office_announcements', JSON.stringify(announcements));
  }, [announcements]);

  useEffect(() => {
    localStorage.setItem('office_selected_emp', selectedEmployeeId);
  }, [selectedEmployeeId]);

  // Keep selectedEmployeeId valid
  useEffect(() => {
    if (employees.length > 0) {
      const exists = employees.some((e) => e.id === selectedEmployeeId);
      if (!exists) {
        setSelectedEmployeeId(employees[0].id);
      }
    } else {
      setSelectedEmployeeId('');
    }
  }, [employees, selectedEmployeeId]);

  // NOTE: Automatic Firestore deletion of "orphaned" attendances/advances during reload was removed
  // because stale/partial local state before Firestore finishes syncing can permanently wipe real records.
  // Explicit cleanup happens inside handleDeleteEmployee when a manager deletes an employee.

  // --- ACTIONS ---
  // 1. Add Employee (with mandatory email verification dispatch)
  const handleAddEmployee = async (
    name: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[] = ['Saturday', 'Sunday'],
    employeeType: 'part-time' | 'full-time' = 'part-time',
    fixedSalary: number = 0,
    email?: string,
    password?: string,
    dutyStartTime: string = '09:00',
    dutyEndTime: string = '18:00',
    designation?: string,
    breakTimeMinutes: number = 60,
    assignedShiftType?: ShiftType,
    breakStartTime?: string,
    breakEndTime?: string,
    breakMode: BreakMode = 'scheduled'
  ) => {
    const safeName = name?.trim() || 'Staff Member';
    const trimmedEmail = (email || '').trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new Error('A valid work email address is required to send the invitation link.');
    }
    const safePassword = (password || '').trim();
    if (safePassword.length < 6) {
      throw new Error('Please set an initial password of at least 6 characters for this user.');
    }
    const isFull = employeeType === 'full-time';
    const safeDesignation = designation?.trim() || (isFull ? 'Full-Time Staff' : 'Part-Time Staff');
    const inviterShift = assignedShiftType || detectShiftType(dutyStartTime || '09:00', dutyEndTime || '18:00');

    const provResult = await provisionAndSendVerificationEmail(
      trimmedEmail,
      safePassword,
      safeName
    );
    const alreadyVerified = provResult.status === 'already_verified';

    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      companyId: authUser?.companyId,
      companyUserId: authUser?.companyUserId,
      name: safeName,
      designation: safeDesignation,
      email: trimmedEmail,
      password: safePassword,
      hourlyRate,
      nightBonus,
      warnings: ['Welcome to your personal workspace!'],
      unauthorizedAbsences: [],
      createdAt: getLocalTodayDateStr(),
      daysOff,
      isApproved: true,
      emailVerified: alreadyVerified,
      ...(alreadyVerified ? { emailVerifiedAt: new Date().toISOString() } : {}),
      employeeType,
      fixedSalary: isFull ? fixedSalary : 0,
      dutyStartTime: dutyStartTime || '09:00',
      dutyEndTime: dutyEndTime || '18:00',
      breakTimeMinutes: typeof breakTimeMinutes === 'number' ? breakTimeMinutes : 60,
      breakMode: breakMode === 'manual_checkbox' ? 'manual_checkbox' : 'scheduled',
      breakStartTime: breakStartTime || undefined,
      breakEndTime: breakEndTime || undefined,
      assignedShiftType: inviterShift,
    };
    setEmployees((prev) => [...prev, newEmp]);
    await syncEmployeeToDb(newEmp).catch((err) => reportSyncError('Failed to save employee', err));
    if (!selectedEmployeeId) setSelectedEmployeeId(newEmp.id);
    return provResult;
  };

  // 1b. Register Employee (Pending Request scoped to specific companyId)
  const handleRegisterEmployee = (
    name: string,
    email?: string,
    password?: string,
    _employeeType?: 'part-time' | 'full-time',
    companyId?: string,
    companyUserId?: string
  ) => {
    const safeName = name?.trim() || 'Staff Member';
    const targetCompanyId = companyId || authUser?.companyId;
    const targetCompanyUid = companyUserId || authUser?.companyUserId;
    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      companyId: targetCompanyId,
      companyUserId: targetCompanyUid,
      name: safeName,
      designation: '',
      email: (email || '').trim().toLowerCase(),
      password: password || '',
      hourlyRate: 0,
      nightBonus: 0,
      warnings: ['Your account has been registered. Please wait for your company Manager to approve.'],
      unauthorizedAbsences: [],
      createdAt: getLocalTodayDateStr(),
      daysOff: ['Saturday', 'Sunday'],
      isApproved: false,
      emailVerified: false,
      employeeType: 'part-time',
      fixedSalary: 0,
      dutyStartTime: '09:00',
      dutyEndTime: '18:00',
      breakTimeMinutes: 60,
      breakMode: 'scheduled',
      assignedShiftType: 'Day',
    };
    setEmployees((prev) => [...prev, newEmp]);
    syncEmployeeToDb(newEmp).catch((err) => reportSyncError('Failed to register employee', err));
    setSelectedEmployeeId(newEmp.id);
  };

  // 1c. Approve Registered Employee
  const handleApproveEmployee = (
    id: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[],
    welcomeMessage?: string,
    employeeType: 'part-time' | 'full-time' = 'part-time',
    fixedSalary: number = 0,
    dutyStartTime: string = '09:00',
    dutyEndTime: string = '18:00',
    designation?: string,
    breakTimeMinutes: number = 60,
    assignedShiftType?: ShiftType,
    breakStartTime?: string,
    breakEndTime?: string,
    breakMode?: BreakMode
  ) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === id) {
          const warnings = welcomeMessage ? [welcomeMessage] : ['Welcome to your personal workspace! Your account has been approved and configured by the Manager. Log shifts and request advances here.'];
          const safeDesignation = designation?.trim() || emp.designation || (employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff');
          const computedAssignedShift = assignedShiftType || emp.assignedShiftType || detectShiftType(dutyStartTime || '09:00', dutyEndTime || '18:00');
          const finalBreakMins = typeof breakTimeMinutes === 'number' ? breakTimeMinutes : (emp.breakTimeMinutes ?? 60);
          return {
            ...emp,
            designation: safeDesignation,
            hourlyRate,
            nightBonus,
            daysOff,
            warnings,
            isApproved: true,
            employeeType,
            fixedSalary: employeeType === 'full-time' ? fixedSalary : 0,
            dutyStartTime: dutyStartTime || '09:00',
            dutyEndTime: dutyEndTime || '18:00',
            breakTimeMinutes: finalBreakMins,
            breakMode: breakMode || emp.breakMode || 'scheduled',
            breakStartTime: breakStartTime || emp.breakStartTime || undefined,
            breakEndTime: breakEndTime || emp.breakEndTime || undefined,
            assignedShiftType: computedAssignedShift,
          };
        }
        return emp;
      });
      const target = updated.find((emp) => emp.id === id);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });
  };

  // 2. Delete Employee (subtracts their shifts & purges attendances/advances from DB and state)
  const handleDeleteEmployee = (id: string) => {
    setEmployees((prev) => prev.filter((e) => e.id !== id));
    setAttendances((prev) => prev.filter((a) => a.employeeId !== id));
    setAdvances((prev) => prev.filter((ad) => ad.employeeId !== id));
    deleteEmployeeFromDb(id).catch(console.error);
    deleteAttendancesByEmployeeIdFromDb(id).catch(console.error);
    deleteAdvancesByEmployeeIdFromDb(id).catch(console.error);
  };

  // 2b. Toggle Employee Status (Running / Active vs Suspended)
  const handleToggleEmployeeStatus = (id: string, newStatus: 'active' | 'suspended') => {
    setEmployees((prev) => {
      const updated = prev.map((emp) =>
        emp.id === id ? { ...emp, status: newStatus } : emp
      );
      const target = updated.find((emp) => emp.id === id);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });
  };

  // 2c. Toggle Manager Lock/Unlock for Employee Editing 2+ Days Previous Attendance (Special Case)
  const handleToggleAttendanceEditLock = (id: string, unlocked?: boolean) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id !== id) return emp;
        const nextUnlocked = unlocked !== undefined ? unlocked : !emp.attendanceEditUnlocked;
        const existingNotifs = emp.notifications || ensureEmployeeNotifications(emp);
        const lockNotif: EmployeeNotification = {
          id: `notif-att-lock-${Date.now()}`,
          type: 'system',
          title: nextUnlocked
            ? 'Attendance Edit Unlocked by Manager (Special Case)'
            : 'Attendance Edit Locked (Standard 2-Day Window)',
          message: nextUnlocked
            ? 'The Manager has unlocked your attendance edit access for special cases. You can now edit or delete 2 or more days previous attendance records.'
            : 'The Manager has locked your attendance edit access back to the standard rule. You can now only edit or delete attendance up to 2 days before today.',
          createdAt: new Date().toISOString(),
          read: false,
        };
        return {
          ...emp,
          attendanceEditUnlocked: nextUnlocked,
          notifications: [...existingNotifs, lockNotif],
        };
      });
      const target = updated.find((emp) => emp.id === id);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });
  };

  // 3. Update Rates & Schedule (Configures hourly rates, shift type, break time, and duty hours)
  const handleUpdateRates = (
    id: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[],
    employeeType: 'part-time' | 'full-time' = 'part-time',
    fixedSalary: number = 0,
    dutyStartTime: string = '09:00',
    dutyEndTime: string = '18:00',
    designation?: string,
    breakTimeMinutes?: number,
    assignedShiftType?: ShiftType,
    breakStartTime?: string,
    breakEndTime?: string,
    breakMode?: BreakMode
  ) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id !== id) return emp;
        const computedAssignedShift = assignedShiftType || emp.assignedShiftType || detectShiftType(dutyStartTime || '09:00', dutyEndTime || '18:00');
        const finalBreakMins = typeof breakTimeMinutes === 'number' ? breakTimeMinutes : (emp.breakTimeMinutes ?? 60);
        return {
          ...emp,
          designation: designation !== undefined
            ? (designation.trim() || (employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff'))
            : (emp.designation || (employeeType === 'full-time' ? 'Full-Time Staff' : 'Part-Time Staff')),
          hourlyRate,
          nightBonus,
          daysOff,
          employeeType,
          fixedSalary: employeeType === 'full-time' ? fixedSalary : 0,
          dutyStartTime: dutyStartTime || '09:00',
          dutyEndTime: dutyEndTime || '18:00',
          breakTimeMinutes: finalBreakMins,
          breakMode: breakMode !== undefined ? breakMode : (emp.breakMode || 'scheduled'),
          breakStartTime: breakStartTime !== undefined ? breakStartTime : emp.breakStartTime,
          breakEndTime: breakEndTime !== undefined ? breakEndTime : emp.breakEndTime,
          assignedShiftType: computedAssignedShift,
        };
      });
      const target = updated.find((emp) => emp.id === id);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });
  };

  // 4. Add Attendance Record (allows multiple shifts on the same day if times do not overlap or share boundary minute)
  const handleAddAttendance = (
    employeeId: string,
    date: string,
    clockIn: string,
    clockOut: string,
    breakTaken?: boolean
  ): { success: boolean; message: string } => {
    const sameDayShifts = attendances.filter(
      (a) => a.employeeId === employeeId && a.date === date
    );
    const validation = validateSameDayShiftRange(sameDayShifts, clockIn, clockOut);
    if (!validation.valid) {
      return {
        success: false,
        message: validation.message || 'Same-day shift time conflict.',
      };
    }

    const shiftType = detectShiftType(clockIn, clockOut);
    const hoursWorked = calculateHoursWorked(clockIn, clockOut);
    const empRecord = employees.find((e) => e.id === employeeId);
    const newAttendance: Attendance = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: empRecord?.companyId || authUser?.companyId,
      employeeId,
      date,
      clockIn,
      clockOut,
      shiftType,
      hoursWorked,
      ...(empRecord?.breakMode === 'manual_checkbox' && breakTaken !== undefined
        ? { breakTaken }
        : empRecord?.breakMode === 'manual_checkbox' && (empRecord?.employeeType || 'part-time') === 'part-time'
        ? { breakTaken: true }
        : {}),
    };
    setAttendances((prev) => {
      const currentSameDay = prev.filter(
        (a) => a.employeeId === employeeId && a.date === date
      );
      if (!validateSameDayShiftRange(currentSameDay, clockIn, clockOut).valid) {
        return prev;
      }
      return [...prev, newAttendance];
    });
    syncAttendanceToDb(newAttendance).catch((err) => {
      setAttendances((prev) => prev.filter((a) => a.id !== newAttendance.id));
      reportSyncError('Failed to save shift entry', err);
    });
    syncAttendanceToApi(newAttendance).catch(() => {});

    // Clear activeCheckIn only if it conflicts with this newly logged shift
    setEmployees((prev) => {
      let changed = false;
      const updated = prev.map((emp) => {
        if (emp.id === employeeId && emp.activeCheckIn && emp.activeCheckIn.date === date) {
          const checkInConflict = !validateSameDayCheckInTime(
            [...sameDayShifts, newAttendance],
            emp.activeCheckIn.clockIn
          ).valid;
          if (checkInConflict) {
            changed = true;
            return { ...emp, activeCheckIn: null };
          }
        }
        return emp;
      });
      if (changed) {
        const target = updated.find((e) => e.id === employeeId);
        if (target) syncEmployeeToDb(target).catch(console.error);
      }
      return changed ? updated : prev;
    });

    return {
      success: true,
      message: `Attendance for ${date} (${format24hTo12h(clockIn)} – ${format24hTo12h(clockOut)}) saved successfully.`,
    };
  };

  // 4b. Quick Check-In Button Handler
  const handleCheckIn = (
    employeeId: string,
    customClockIn?: string
  ): { success: boolean; message: string } => {
    const todayStr = getLocalTodayDateStr();
    const clockInTime = customClockIn || getCurrentTime24h();

    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) {
      return { success: false, message: 'Employee profile not found.' };
    }
    if (emp.status === 'suspended') {
      return { success: false, message: 'Account is suspended. Check-in is disabled.' };
    }
    if (emp.activeCheckIn) {
      return {
        success: false,
        message: `You are already checked in since ${format24hTo12h(emp.activeCheckIn.clockIn)} on ${emp.activeCheckIn.date}. Press Check Out to finish your shift.`,
      };
    }

    const sameDayShifts = attendances.filter(
      (a) => a.employeeId === employeeId && a.date === todayStr
    );
    const checkInValidation = validateSameDayCheckInTime(sameDayShifts, clockInTime);
    if (!checkInValidation.valid) {
      return {
        success: false,
        message:
          checkInValidation.message ||
          `Same-day time conflict: Next check-in must be at least 1 minute after your previous check-out.`,
      };
    }

    const checkInSession = {
      date: todayStr,
      clockIn: clockInTime,
      startedAt: new Date().toISOString(),
    };

    setEmployees((prev) => {
      const updated = prev.map((e) =>
        e.id === employeeId ? { ...e, activeCheckIn: checkInSession } : e
      );
      const target = updated.find((e) => e.id === employeeId);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });

    return {
      success: true,
      message: `Checked in at ${format24hTo12h(clockInTime)} (${clockInTime}) on ${todayStr}. You are now counted in Currently Working Today! Press Check Out when your shift ends to auto-save attendance.`,
    };
  };

  // 4c. Quick Check-Out Button Handler (automatically saves attendance & prevents same-day time overlap)
  const handleCheckOut = (
    employeeId: string,
    customClockOut?: string,
    breakTaken?: boolean
  ): { success: boolean; message: string } => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp || !emp.activeCheckIn) {
      return {
        success: false,
        message: 'No active check-in found. Please press Check In first.',
      };
    }

    const { date: checkInDate, clockIn } = emp.activeCheckIn;
    let clockOutTime = customClockOut || getCurrentTime24h();

    // If employee clicks Check In and Check Out within the exact same minute, advance clockOut by 1 minute so shift is valid
    if (clockOutTime === clockIn) {
      clockOutTime = formatMinutesTo24h(parseTimeToMinutes(clockIn) + 1);
    }

    const sameDayShifts = attendances.filter(
      (a) => a.employeeId === employeeId && a.date === checkInDate
    );
    const rangeValidation = validateSameDayShiftRange(sameDayShifts, clockIn, clockOutTime);
    if (!rangeValidation.valid) {
      return {
        success: false,
        message: rangeValidation.message || 'Same-day shift time conflict.',
      };
    }

    // Clear activeCheckIn on employee
    setEmployees((prev) => {
      const updated = prev.map((e) =>
        e.id === employeeId ? { ...e, activeCheckIn: null } : e
      );
      const target = updated.find((e) => e.id === employeeId);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });

    const shiftType = detectShiftType(clockIn, clockOutTime);
    const hoursWorked = calculateHoursWorked(clockIn, clockOutTime);
    const newAttendance: Attendance = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: emp.companyId || authUser?.companyId,
      employeeId,
      date: checkInDate,
      clockIn,
      clockOut: clockOutTime,
      shiftType,
      hoursWorked,
      ...(emp.breakMode === 'manual_checkbox' && breakTaken !== undefined
        ? { breakTaken }
        : emp.breakMode === 'manual_checkbox' && (emp.employeeType || 'part-time') === 'part-time'
        ? { breakTaken: true }
        : {}),
    };

    setAttendances((prev) => {
      const currentSameDay = prev.filter(
        (a) => a.employeeId === employeeId && a.date === checkInDate
      );
      if (!validateSameDayShiftRange(currentSameDay, clockIn, clockOutTime).valid) {
        return prev;
      }
      return [...prev, newAttendance];
    });
    syncAttendanceToDb(newAttendance).catch((err) => {
      setAttendances((prev) => prev.filter((a) => a.id !== newAttendance.id));
      reportSyncError('Failed to save check-out shift', err);
    });
    syncAttendanceToApi(newAttendance).catch(() => {});

    const nextAllowed = formatMinutesTo24h(parseTimeToMinutes(clockOutTime) + 1);

    return {
      success: true,
      message: `Checked out at ${format24hTo12h(clockOutTime)} (${clockOutTime})! Attendance for ${checkInDate} (${format24hTo12h(clockIn)} – ${format24hTo12h(clockOutTime)}, ${hoursWorked} hrs) was automatically saved. Next check-in today allowed from ${format24hTo12h(nextAllowed)} (${nextAllowed}).`,
    };
  };

  // 5. Edit Attendance Record (first checks Manager Lock/Unlock; if locked, enforces 2-day window for employees + no same-day time overlap)
  const handleEditAttendance = (
    id: string,
    date: string,
    clockIn: string,
    clockOut: string,
    breakTaken?: boolean
  ): { success: boolean; message: string } => {
    const existing = attendances.find((a) => a.id === id);
    if (!existing) {
      return { success: false, message: 'Attendance record not found.' };
    }

    const emp = employees.find((e) => e.id === existing.employeeId);

    if (authUser?.role === 'employee') {
      // First check if Manager unlocked attendance editing for this employee (special case for 2+ days previous attendance)
      const isUnlockedByManager = emp?.attendanceEditUnlocked === true;
      if (!canEmployeeEditAttendance(existing.date, isUnlockedByManager)) {
        return {
          success: false,
          message: `Update locked by Manager: When locked, you can only edit attendance up to 2 days before (${getMinEditableDateStr()} to ${getLocalTodayDateStr()}). Request Manager unlock for special cases.`,
        };
      }
      if (!canEmployeeEditAttendance(date, isUnlockedByManager)) {
        return {
          success: false,
          message: `Invalid date while locked: You can only set attendance dates within the previous 2 days (${getMinEditableDateStr()} to ${getLocalTodayDateStr()}) unless unlocked by the Manager.`,
        };
      }
    }

    const sameDayOtherShifts = attendances.filter(
      (a) => a.id !== id && a.employeeId === existing.employeeId && a.date === date
    );
    const rangeValidation = validateSameDayShiftRange(sameDayOtherShifts, clockIn, clockOut, id);
    if (!rangeValidation.valid) {
      return {
        success: false,
        message: rangeValidation.message || 'Same-day shift time conflict.',
      };
    }

    const shiftType = detectShiftType(clockIn, clockOut);
    const hoursWorked = calculateHoursWorked(clockIn, clockOut);
    const updatedRecord: Attendance = {
      ...existing,
      date,
      clockIn,
      clockOut,
      shiftType,
      hoursWorked,
      ...(breakTaken !== undefined
        ? { breakTaken }
        : emp?.breakMode === 'manual_checkbox' &&
          (emp?.employeeType || 'part-time') === 'part-time' &&
          existing.breakTaken === undefined
        ? { breakTaken: true }
        : {}),
    };
    setAttendances((prev) =>
      prev.map((att) => (att.id === id ? updatedRecord : att))
    );
    syncAttendanceToDb(updatedRecord).catch((err) => {
      setAttendances((prev) => prev.map((att) => (att.id === id ? existing : att)));
      reportSyncError('Failed to update shift entry', err);
    });

    return {
      success: true,
      message: `Attendance record for ${date} updated (${format24hTo12h(clockIn)} – ${format24hTo12h(clockOut)}).`,
    };
  };

  // 5b. Toggle Late Status
  const handleToggleLate = (id: string) => {
    const existing = attendances.find((a) => a.id === id);
    if (!existing) return;
    const updatedRecord: Attendance = { ...existing, isLate: !existing.isLate };
    setAttendances((prev) => prev.map((att) => (att.id === id ? updatedRecord : att)));
    syncAttendanceToDb(updatedRecord).catch((err) => {
      setAttendances((prev) => prev.map((att) => (att.id === id ? existing : att)));
      reportSyncError('Failed to update late status', err);
    });
  };

  // 6. Delete Attendance Record (first checks Manager Lock/Unlock; if locked, enforces 2-day window for employees)
  const handleDeleteAttendance = (id: string): { success: boolean; message: string } => {
    const existing = attendances.find((a) => a.id === id);
    if (!existing) {
      return { success: false, message: 'Attendance record not found.' };
    }

    const emp = employees.find((e) => e.id === existing.employeeId);

    if (authUser?.role === 'employee') {
      const isUnlockedByManager = emp?.attendanceEditUnlocked === true;
      if (!canEmployeeEditAttendance(existing.date, isUnlockedByManager)) {
        return {
          success: false,
          message: `Delete locked by Manager: When locked, you can only delete attendance up to 2 days before (${getMinEditableDateStr()} to ${getLocalTodayDateStr()}). Request Manager unlock for special cases.`,
        };
      }
    }

    setAttendances((prev) => prev.filter((a) => a.id !== id));
    deleteAttendanceFromDb(id).catch((err) => {
      setAttendances((prev) => [...prev, existing]);
      reportSyncError('Failed to delete shift entry', err);
    });
    return {
      success: true,
      message: `Attendance record for ${existing.date} deleted.`,
    };
  };

  // 7. Request Salary Advance
  const handleAddAdvanceRequest = (employeeId: string, amount: number, reason?: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const empRecord = employees.find((e) => e.id === employeeId);
    const newRequest: AdvanceRequest = {
      id: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId: empRecord?.companyId || authUser?.companyId,
      employeeId,
      amount,
      status: 'pending',
      date: getLocalTodayDateStr(),
      time: timeStr,
      createdAt: now.toISOString(),
      reason: reason?.trim() || undefined,
    };
    setAdvances((prev) => [newRequest, ...prev]);
    syncAdvanceToDb(newRequest).catch((err) => {
      setAdvances((prev) => prev.filter((a) => a.id !== newRequest.id));
      reportSyncError('Failed to save advance request', err);
    });
    syncAdvanceToApi(newRequest).catch(() => {});
  };

  // Resolve currency helper for active company
  const activeCompanyRecord = authUser?.companyId
    ? companies.find((c) => c.id === authUser.companyId)
    : undefined;
  const activeCurrencySymbol = activeCompanyRecord?.currencySymbol || '$';
  const activeCurrencyCode = activeCompanyRecord?.currencyCode || 'USD';

  // 8. Approve Salary Advance
  const handleApproveAdvance = (id: string) => {
    const adv = advances.find((a) => a.id === id);
    if (adv) {
      const formattedAmt = formatCurrency(adv.amount, activeCurrencySymbol, activeCurrencyCode);
      const newNotif: EmployeeNotification = {
        id: `notif-adv-appr-${Date.now()}`,
        type: 'advance',
        title: 'Salary Advance Approved',
        message: `Your advance request of ${formattedAmt} has been approved by the Manager.`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setEmployees((prev) => {
        const updated = prev.map((emp) => {
          if (emp.id === adv.employeeId) {
            const existingNotifs = emp.notifications || ensureEmployeeNotifications(emp);
            return {
              ...emp,
              notifications: [...existingNotifs, newNotif],
            };
          }
          return emp;
        });
        const targetEmp = updated.find((e) => e.id === adv.employeeId);
        if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
        return updated;
      });
    }
    setAdvances((prev) => {
      const updated = prev.map((a) => (a.id === id ? { ...a, status: 'approved' as const } : a));
      const target = updated.find((a) => a.id === id);
      if (target) syncAdvanceToDb(target).catch(console.error);
      return updated;
    });
  };

  // 9. Reject Salary Advance
  const handleRejectAdvance = (id: string) => {
    const adv = advances.find((a) => a.id === id);
    if (adv) {
      const formattedAmt = formatCurrency(adv.amount, activeCurrencySymbol, activeCurrencyCode);
      const newNotif: EmployeeNotification = {
        id: `notif-adv-rej-${Date.now()}`,
        type: 'advance',
        title: 'Salary Advance Declined',
        message: `Your advance request of ${formattedAmt} was reviewed and rejected by the Manager.`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setEmployees((prev) => {
        const updated = prev.map((emp) => {
          if (emp.id === adv.employeeId) {
            const existingNotifs = emp.notifications || ensureEmployeeNotifications(emp);
            return {
              ...emp,
              notifications: [...existingNotifs, newNotif],
            };
          }
          return emp;
        });
        const targetEmp = updated.find((e) => e.id === adv.employeeId);
        if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
        return updated;
      });
    }
    setAdvances((prev) => {
      const updated = prev.map((a) => (a.id === id ? { ...a, status: 'rejected' as const } : a));
      const target = updated.find((a) => a.id === id);
      if (target) syncAdvanceToDb(target).catch(console.error);
      return updated;
    });
  };

  // 10. Add Unauthorized Absence
  const handleAddUnauthorizedAbsence = (employeeId: string, date: string) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === employeeId) {
          if ((emp.unauthorizedAbsences || []).includes(date)) return emp;
          const newNotif: EmployeeNotification = {
            id: `notif-abs-${Date.now()}-${date}`,
            type: 'absence',
            title: 'Unauthorized Absence Marked',
            message: `The Manager registered an unauthorized absence on ${date} (no shift logged).`,
            createdAt: date,
            read: false,
          };
          const existingNotifs = emp.notifications || ensureEmployeeNotifications(emp);
          return {
            ...emp,
            unauthorizedAbsences: [...(emp.unauthorizedAbsences || []), date],
            notifications: [...existingNotifs, newNotif],
          };
        }
        return emp;
      });
      const targetEmp = updated.find((e) => e.id === employeeId);
      if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
      return updated;
    });
  };

  // 11. Remove Unauthorized Absence
  const handleRemoveUnauthorizedAbsence = (employeeId: string, date: string) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === employeeId) {
          return {
            ...emp,
            unauthorizedAbsences: (emp.unauthorizedAbsences || []).filter((d) => d !== date),
            notifications: (emp.notifications || []).filter(
              (n) => !(n.type === 'absence' && n.message.includes(date))
            ),
          };
        }
        return emp;
      });
      const targetEmp = updated.find((e) => e.id === employeeId);
      if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
      return updated;
    });
  };

  // 12. Send Admin message/warning
  const handleSendWarning = (employeeId: string, message: string) => {
    const trimmed = message.trim();
    const newNotif: EmployeeNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      type: 'warning',
      title: 'Manager Notice',
      message: trimmed,
      createdAt: new Date().toISOString(),
      read: false,
    };
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === employeeId) {
          const existingNotifs = emp.notifications || ensureEmployeeNotifications(emp);
          return {
            ...emp,
            warnings: [...(emp.warnings || []), trimmed],
            notifications: [...existingNotifs, newNotif],
          };
        }
        return emp;
      });
      const targetEmp = updated.find((e) => e.id === employeeId);
      if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
      return updated;
    });
  };

  // 13. Clear message/warning
  const handleClearWarning = (employeeId: string, index: number) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === employeeId) {
          const warnings = [...(emp.warnings || [])];
          const removed = warnings.splice(index, 1)[0];
          const notifications = (emp.notifications || []).filter((n) => n.message !== removed);
          return { ...emp, warnings, notifications };
        }
        return emp;
      });
      const targetEmp = updated.find((e) => e.id === employeeId);
      if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
      return updated;
    });
  };

  // 13b. Mark Notifications Read for Employee
  const handleMarkNotificationsRead = (employeeId: string) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === employeeId) {
          const currentNotifs = emp.notifications || ensureEmployeeNotifications(emp);
          const notifs = currentNotifs.map((n) => ({ ...n, read: true }));
          return {
            ...emp,
            notifications: notifs,
            seenNotificationIds: notifs.map((n) => n.id),
          };
        }
        return emp;
      });
      const targetEmp = updated.find((e) => e.id === employeeId);
      if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
      return updated;
    });
  };

  // 13c. Dismiss Notification by ID
  const handleDismissNotification = (employeeId: string, notifId: string) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === employeeId) {
          const notifications = (emp.notifications || []).filter((n) => n.id !== notifId);
          return { ...emp, notifications };
        }
        return emp;
      });
      const targetEmp = updated.find((e) => e.id === employeeId);
      if (targetEmp) syncEmployeeToDb(targetEmp).catch(console.error);
      return updated;
    });
  };

  // 13d. Send Direct Message
  const handleSendMessage = (msg: {
    senderId: string;
    senderName: string;
    senderRole: 'boss' | 'manager' | 'employee';
    recipientRole: 'manager' | 'boss' | 'employee';
    recipientId?: string;
    subject: string;
    content: string;
    category: MessageCategory;
  }) => {
    const newMsg: DirectMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      companyId: authUser?.companyId,
      ...msg,
      createdAt: new Date().toISOString(),
      read: false,
    };
    setMessages((prev) => [newMsg, ...prev]);
    syncMessageToDb(newMsg).catch(console.error);
  };

  // 13e. Mark Direct Messages as Read
  const handleMarkMessagesRead = (readerRole: 'boss' | 'manager' | 'employee', filterId?: string) => {
    setMessages((prev) => {
      const updated = prev.map((m) => {
        if (readerRole === 'boss' && m.recipientRole === 'boss') {
          return { ...m, read: true };
        }
        if (readerRole === 'manager' && m.recipientRole === 'manager') {
          if (!filterId || m.senderId === filterId) {
            return { ...m, read: true };
          }
        }
        if (readerRole === 'employee' && m.recipientRole === 'employee') {
          if (!filterId || m.recipientId === filterId || !m.recipientId || m.recipientId === 'all') {
            return { ...m, read: true };
          }
        }
        return m;
      });
      updated.filter((m) => m.read).forEach((m) => syncMessageToDb(m).catch(console.error));
      return updated;
    });
  };

  // 14. Manager Assignment & Revocation: Company Boss ONLY (scoped to companyId)
  const handleAssignManager = async (email: string, name?: string, password?: string) => {
    if (authUser?.role !== 'boss') {
      throw new Error('Unauthorized: Only a company owner/boss can appoint operations managers.');
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new Error('A valid manager email address is required.');
    }
    const safePassword = (password || '').trim();
    if (safePassword.length < 6) {
      throw new Error('Please set an initial password of at least 6 characters for the manager.');
    }
    const sameCompanyManagers = managers.filter((m) =>
      authUser.companyId ? m.companyId === authUser.companyId : !m.companyId
    );
    if (sameCompanyManagers.some((m) => m.email.toLowerCase().trim() === trimmedEmail)) {
      throw new Error(`Manager with email "${trimmedEmail}" is already appointed.`);
    }

    const safeName = name?.trim() || 'Operations Manager';
    const provResult = await provisionAndSendVerificationEmail(
      trimmedEmail,
      safePassword,
      safeName
    );
    const alreadyVerified = provResult.status === 'already_verified';

    const newManager: AssignedManager = {
      id: `mgr-${Date.now()}`,
      companyId: authUser.companyId,
      companyUserId: authUser.companyUserId,
      email: trimmedEmail,
      name: safeName,
      password: safePassword,
      emailVerified: alreadyVerified,
      ...(alreadyVerified ? { emailVerifiedAt: new Date().toISOString() } : {}),
      assignedAt: new Date().toISOString(),
      assignedBy: authUser?.email || 'Company Owner',
    };

    setManagers((prev) => deduplicateManagers([...prev, newManager]));
    await syncManagerToDb(newManager).catch(console.error);
    return provResult;
  };

  const handleRemoveManager = (managerId: string) => {
    if (authUser?.role !== 'boss') {
      console.warn('Unauthorized: Only a company owner/boss can remove operations managers.');
      return;
    }
    setManagers((prev) => prev.filter((m) => m.id !== managerId));
    deleteManagerFromDb(managerId).catch(console.error);
  };

  // Helper to keep Company metadata (ownerEmail, ownerEmails, ownerName, email) synced with live bosses
  const syncCompanyOwnersMetadata = async (
    companyId: string | undefined,
    updatedCompanyBosses: AssignedBoss[],
    removedEmail?: string
  ) => {
    if (!companyId) return;
    const company = companies.find((c) => c.id === companyId);
    if (!company) return;

    const ownerEmails = Array.from(
      new Set(
        updatedCompanyBosses
          .map((b) => (b.email || '').trim().toLowerCase())
          .filter(Boolean)
      )
    ).slice(0, 20);

    const primaryBoss =
      updatedCompanyBosses.find(
        (b) => b.email.toLowerCase().trim() === (company.ownerEmail || '').toLowerCase().trim()
      ) || updatedCompanyBosses[0];

    const removedLower = (removedEmail || '').trim().toLowerCase();
    const companyEmailLower = (company.email || '').trim().toLowerCase();
    const shouldUpdateCompanyEmail =
      Boolean(removedLower) && companyEmailLower === removedLower && Boolean(primaryBoss?.email);

    const updatedCompany: Company = {
      ...company,
      ownerEmail: primaryBoss ? primaryBoss.email.trim().toLowerCase() : '',
      ownerName: primaryBoss ? (primaryBoss.name || primaryBoss.email) : '',
      ownerEmails,
      ownerEmailVerified: primaryBoss ? Boolean(primaryBoss.emailVerified) : false,
      ...(shouldUpdateCompanyEmail ? { email: primaryBoss.email.trim().toLowerCase() } : {}),
      updatedAt: new Date().toISOString(),
    };

    setCompanies((prev) => prev.map((c) => (c.id === companyId ? updatedCompany : c)));
    await syncCompanyToDb(updatedCompany).catch(() => {});
  };

  // 14b. Boss Management: ALL owners/bosses are equal & removable (no permanent primary owner)
  const handleAddBoss = async (email: string, name?: string, password?: string) => {
    if (authUser?.role !== 'boss') {
      throw new Error('Unauthorized: Only a Company Owner/Boss can appoint additional bosses.');
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new Error('A valid email address is required.');
    }
    const safePassword = (password || '').trim();
    if (safePassword.length < 6) {
      throw new Error('Please set an initial password of at least 6 characters for the executive boss.');
    }

    const sameCompanyBosses = bosses.filter((b) =>
      authUser.companyId ? b.companyId === authUser.companyId : !b.companyId
    );
    if (sameCompanyBosses.some((b) => b.email.toLowerCase() === trimmedEmail)) {
      throw new Error(`An executive boss with email "${trimmedEmail}" is already registered in your company.`);
    }

    const safeName = name?.trim() || 'Executive Boss';
    const provResult = await provisionAndSendVerificationEmail(
      trimmedEmail,
      safePassword,
      safeName
    );
    const alreadyVerified = provResult.status === 'already_verified';

    const newBoss: AssignedBoss = {
      id: `boss-${Date.now()}`,
      companyId: authUser.companyId,
      companyUserId: authUser.companyUserId,
      email: trimmedEmail,
      name: safeName,
      password: safePassword,
      emailVerified: alreadyVerified,
      ...(alreadyVerified ? { emailVerifiedAt: new Date().toISOString() } : {}),
      assignedAt: new Date().toISOString(),
      assignedBy: authUser.name || authUser.email || 'Company Owner',
      isPrimary: false,
    };

    await createBossViaApi(newBoss).catch(() => {});
    await syncBossToDb(newBoss);
    const updatedCompanyBosses = deduplicateBosses([...sameCompanyBosses, newBoss]);
    setBosses((prev) => deduplicateBosses([...prev, newBoss]));
    await syncCompanyOwnersMetadata(authUser.companyId, updatedCompanyBosses);
    return provResult;
  };

  const handleRemoveBoss = async (bossId: string) => {
    if (authUser?.role !== 'boss') {
      throw new Error('Unauthorized: Only an Executive Boss can remove bosses.');
    }
    const target = bosses.find((b) => b.id === bossId);
    if (!target) return;

    const targetCompanyId = target.companyId || authUser.companyId;
    const remainingCompanyBosses = bosses.filter(
      (b) =>
        b.id !== bossId &&
        (targetCompanyId ? b.companyId === targetCompanyId : !b.companyId)
    );

    await deleteBossViaApi(bossId).catch(() => {});
    await deleteBossFromDb(bossId);
    setBosses((prev) => prev.filter((b) => b.id !== bossId));
    await syncCompanyOwnersMetadata(targetCompanyId, remainingCompanyBosses, target.email);

    // If removing self, sign out cleanly
    if (
      authUser.id === bossId ||
      authUser.email.toLowerCase() === target.email.toLowerCase()
    ) {
      await logOutFirebase().catch(() => {});
      setAuthUser(null);
      setAuthScreen('login');
    }
  };

  // 14b2. Owner Profile & Company Information Editor (Company Name, Multiple Numbers, Address, etc.)
  const handleUpdateCompanyProfile = async (
    companyId: string,
    updates: {
      name: string;
      officialNumber: string;
      additionalNumbers: string[];
      email: string;
      address: string;
      description: string;
      country: string;
      currencyCode: string;
      currencySymbol: string;
      ownerDisplayName?: string;
    }
  ) => {
    if (authUser?.role !== 'boss' || authUser.companyId !== companyId) {
      throw new Error('Unauthorized: Only an owner of this company can edit company details.');
    }
    const existing = companies.find((c) => c.id === companyId);
    if (!existing) {
      throw new Error('Company record not found.');
    }

    const cleanName = updates.name.trim().slice(0, 120);
    const cleanNumber = updates.officialNumber.trim().slice(0, 40);
    const cleanEmail = updates.email.trim().toLowerCase().slice(0, 120);
    const cleanAddress = updates.address.trim().slice(0, 300);
    const cleanDescription = updates.description.trim().slice(0, 1000);
    const cleanCountry = updates.country.trim().slice(0, 80);
    const cleanCurrencyCode = updates.currencyCode.trim().toUpperCase().slice(0, 10);
    const cleanCurrencySymbol = updates.currencySymbol.trim().slice(0, 10);

    if (!cleanName) throw new Error('Company name cannot be empty.');
    if (!cleanNumber) throw new Error('Primary official phone number is required.');
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid official company email address.');
    }

    const cleanAdditionalNumbers = Array.from(
      new Set(
        updates.additionalNumbers
          .map((n) => n.trim().slice(0, 40))
          .filter((n) => n.length > 0 && n !== cleanNumber)
      )
    ).slice(0, 10);

    const activeCompanyBosses = bosses.filter((b) => b.companyId === companyId);
    const ownerEmails = Array.from(
      new Set(
        activeCompanyBosses
          .map((b) => (b.email || '').trim().toLowerCase())
          .filter(Boolean)
      )
    ).slice(0, 20);

    const cleanOwnerName = updates.ownerDisplayName?.trim().slice(0, 100);
    const matchingBoss = activeCompanyBosses.find(
      (b) => b.email.toLowerCase().trim() === authUser.email.toLowerCase().trim()
    );

    if (cleanOwnerName && matchingBoss && matchingBoss.name !== cleanOwnerName) {
      const updatedBoss: AssignedBoss = { ...matchingBoss, name: cleanOwnerName };
      await syncBossToDb(updatedBoss);
      setBosses((prev) => prev.map((b) => (b.id === matchingBoss.id ? updatedBoss : b)));
      const updatedAuthUser: AuthUser = { ...authUser, name: cleanOwnerName };
      setAuthUser(updatedAuthUser);
      try {
        localStorage.setItem('office_auth_user', JSON.stringify(updatedAuthUser));
      } catch {
        // ignore storage quota errors
      }
    }

    const primaryBoss =
      activeCompanyBosses.find(
        (b) => b.email.toLowerCase().trim() === (existing.ownerEmail || '').toLowerCase().trim()
      ) || activeCompanyBosses[0];

    const updatedOwnerName =
      cleanOwnerName &&
      primaryBoss &&
      primaryBoss.email.toLowerCase().trim() === authUser.email.toLowerCase().trim()
        ? cleanOwnerName
        : primaryBoss?.name || existing.ownerName || '';

    const updatedCompany: Company = {
      ...existing,
      name: cleanName,
      officialNumber: cleanNumber,
      additionalNumbers: cleanAdditionalNumbers,
      email: cleanEmail,
      address: cleanAddress || 'Not specified',
      description: cleanDescription,
      country: cleanCountry || existing.country,
      currencyCode: cleanCurrencyCode || existing.currencyCode,
      currencySymbol: cleanCurrencySymbol || existing.currencySymbol,
      ownerEmail: primaryBoss ? primaryBoss.email.trim().toLowerCase() : existing.ownerEmail,
      ownerName: updatedOwnerName,
      ownerEmails: ownerEmails.length > 0 ? ownerEmails : existing.ownerEmails || [],
      updatedAt: new Date().toISOString(),
    };

    await syncCompanyToDb(updatedCompany);
    setCompanies((prev) => prev.map((c) => (c.id === companyId ? updatedCompany : c)));
  };

  // 14c. Multi-Tenant Company Lifecycle Handlers (Owner Registration & Platform Admin Controls)
  const handleCreateCompany = async (
    companyData: Omit<Company, 'id' | 'createdAt' | 'status' | 'approvedAt' | 'approvedBy'>,
    ownerPassword: string,
    initialStatus: 'pending' | 'approved' = 'pending'
  ): Promise<Company> => {
    if (
      initialStatus === 'pending' &&
      (!companyData.ownerEmailVerified || !companyData.emailVerifiedAt || !companyData.ownerAuthUid)
    ) {
      throw new Error('Please verify your official email address before creating a new company.');
    }

    const duplicate = companies.some(
      (c) => c.companyUserId.toUpperCase() === companyData.companyUserId.toUpperCase()
    );
    if (duplicate) {
      throw new Error(`Company User ID "${companyData.companyUserId}" is already in use. Please customize the second part.`);
    }

    const nowIso = new Date().toISOString();
    const companyId = `cmp-${Date.now()}`;
    const ownerEmailClean = companyData.ownerEmail.toLowerCase().trim();

    // If a Platform Admin adds a company directly, require initial password & send Firebase verification email
    const cleanOwnerPassword = (ownerPassword || '').trim();
    if (initialStatus === 'approved' && cleanOwnerPassword.length < 6) {
      throw new Error('Please set an initial password of at least 6 characters for the company owner.');
    }
    let ownerVerified = Boolean(companyData.ownerEmailVerified);
    let ownerVerifiedAt = companyData.emailVerifiedAt;
    if (initialStatus === 'approved') {
      const ownerProvResult = await provisionAndSendVerificationEmail(
        ownerEmailClean,
        cleanOwnerPassword,
        companyData.ownerName
      );
      if (ownerProvResult.status === 'already_verified') {
        ownerVerified = true;
        ownerVerifiedAt = nowIso;
      }
    }

    const newCompany: Company = {
      ...companyData,
      id: companyId,
      ownerEmails: [ownerEmailClean],
      ownerEmailVerified: ownerVerified,
      ...(ownerVerifiedAt ? { emailVerifiedAt: ownerVerifiedAt } : {}),
      status: initialStatus,
      createdAt: nowIso,
      ...(initialStatus === 'approved'
        ? { approvedAt: nowIso, approvedBy: authUser?.email || 'platform-admin' }
        : {}),
    };

    const ownerBoss: AssignedBoss = {
      id: `boss-${Date.now()}`,
      companyId,
      companyUserId: newCompany.companyUserId,
      email: ownerEmailClean,
      name: newCompany.ownerName,
      password: cleanOwnerPassword,
      emailVerified: ownerVerified,
      ...(ownerVerifiedAt ? { emailVerifiedAt: ownerVerifiedAt } : {}),
      assignedAt: nowIso,
      assignedBy: initialStatus === 'approved' ? (authUser?.email || 'Platform Admin') : 'Company Registration',
      isPrimary: false,
    };

    await syncCompanyToDb(newCompany);
    await syncBossToDb(ownerBoss);

    setCompanies((prev) => deduplicateCompanies([newCompany, ...prev]));
    setBosses((prev) => deduplicateBosses([...prev, ownerBoss]));
    return newCompany;
  };

  const handleApproveCompany = async (companyId: string) => {
    if (authUser?.role !== 'platform_admin') return;
    const target = companies.find((c) => c.id === companyId);
    if (!target) return;
    const updated: Company = {
      ...target,
      status: 'approved',
      approvedAt: new Date().toISOString(),
      approvedBy: authUser.email,
    };
    setCompanies((prev) => prev.map((c) => (c.id === companyId ? updated : c)));
    await syncCompanyToDb(updated);
  };

  const handleSuspendCompany = async (companyId: string) => {
    if (authUser?.role !== 'platform_admin') return;
    const target = companies.find((c) => c.id === companyId);
    if (!target) return;
    const updated: Company = { ...target, status: 'suspended' };
    setCompanies((prev) => prev.map((c) => (c.id === companyId ? updated : c)));
    await syncCompanyToDb(updated);
  };

  const handleRemoveCompany = async (companyId: string) => {
    if (authUser?.role !== 'platform_admin') return;
    await deleteCompanyCascadeFromDb(companyId);
    setCompanies((prev) => prev.filter((c) => c.id !== companyId));
    setEmployees((prev) => prev.filter((e) => e.companyId !== companyId));
    setAttendances((prev) => prev.filter((a) => a.companyId !== companyId));
    setAdvances((prev) => prev.filter((a) => a.companyId !== companyId));
    setMessages((prev) => prev.filter((m) => m.companyId !== companyId));
    setManagers((prev) => prev.filter((m) => m.companyId !== companyId));
    setBosses((prev) => prev.filter((b) => b.companyId !== companyId));
    setExpenses((prev) => prev.filter((ex) => ex.companyId !== companyId));
  };

  // 14d. Platform Admin Management (Add/Remove with required initial password + verification email + first-login reset)
  const handleAddPlatformAdmin = async (email: string, name?: string, password?: string) => {
    if (authUser?.role !== 'platform_admin') {
      throw new Error('Unauthorized: Only a Platform Admin can add platform admins.');
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new Error('A valid email address is required.');
    }
    const safePassword = (password || '').trim();
    if (safePassword.length < 6) {
      throw new Error('Please set an initial password of at least 6 characters for this platform admin.');
    }
    if (platformAdmins.some((a) => a.email.toLowerCase() === trimmedEmail)) {
      throw new Error(`${trimmedEmail} is already authorized as a Platform Admin.`);
    }
    const safeName = name?.trim() || 'Platform Admin';
    const provResult = await provisionAndSendVerificationEmail(
      trimmedEmail,
      safePassword,
      safeName
    );
    const alreadyVerified = provResult.status === 'already_verified';

    const newAdmin: PlatformAdmin = {
      id: `padmin-${Date.now()}`,
      email: trimmedEmail,
      name: safeName,
      password: safePassword,
      isPrimary: false,
      needsPasswordSetup: false,
      emailVerified: alreadyVerified,
      ...(alreadyVerified ? { emailVerifiedAt: new Date().toISOString() } : {}),
      assignedAt: new Date().toISOString(),
      assignedBy: authUser.email,
    };
    await syncPlatformAdminToDb(newAdmin);
    setPlatformAdmins((prev) => deduplicatePlatformAdmins([...prev, newAdmin]));
    return provResult;
  };

  const handleRemovePlatformAdmin = async (adminId: string) => {
    if (authUser?.role !== 'platform_admin') {
      throw new Error('Unauthorized: Only a Platform Admin can remove platform admins.');
    }
    const target = platformAdmins.find((a) => a.id === adminId);
    if (!target) {
      throw new Error('Platform admin record not found.');
    }
    const targetEmail = target.email.toLowerCase().trim();
    await deletePlatformAdminFromDb(adminId, targetEmail);
    setPlatformAdmins((prev) =>
      prev.filter(
        (a) => a.id !== adminId && a.email.toLowerCase().trim() !== targetEmail
      )
    );
    if (
      authUser.id === adminId ||
      authUser.email.toLowerCase().trim() === targetEmail
    ) {
      try {
        await logOutFirebase();
      } catch {}
      localStorage.removeItem('office_auth_user');
      setAuthUser(null);
      setAuthScreen('login');
    }
  };


  // 14f. Company Expenses / Other Costs CRUD (strictly scoped by active companyId)
  const handleAddExpense = async (
    data: Omit<CompanyExpense, 'id' | 'companyId' | 'createdAt'>
  ) => {
    const companyId = authUser?.companyId || '';
    if (!companyId) {
      throw new Error('Company context is required to record an expense.');
    }
    const newExpense: CompanyExpense = {
      ...data,
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId,
      createdAt: new Date().toISOString(),
    };
    await syncExpenseToDb(newExpense);
    setExpenses((prev) => deduplicateExpenses([newExpense, ...prev]));
  };

  const handleUpdateExpense = async (updated: CompanyExpense) => {
    await syncExpenseToDb(updated);
    setExpenses((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
  };

  const handleDeleteExpense = async (expenseId: string) => {
    await deleteExpenseFromDb(expenseId);
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
  };

  // 14g. Company Announcements CRUD & Comments (strictly scoped by active companyId)
  const handleCreateAnnouncement = async (data: {
    title: string;
    content: string;
    priority: AnnouncementPriority;
    pinned: boolean;
  }) => {
    if (!authUser || (authUser.role !== 'manager' && authUser.role !== 'boss')) {
      throw new Error('Only managers and owners can create announcements.');
    }
    const companyId = authUser.companyId || '';
    if (!companyId) {
      throw new Error('Company context is required to create an announcement.');
    }
    const newAnnouncement: CompanyAnnouncement = {
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyId,
      title: data.title.trim(),
      content: data.content.trim(),
      priority: data.priority,
      pinned: data.pinned,
      authorId: authUser.id,
      authorName: authUser.name || authUser.email,
      authorRole: authUser.role,
      comments: [],
      createdAt: new Date().toISOString(),
    };
    await syncAnnouncementToDb(newAnnouncement);
    setAnnouncements((prev) => [newAnnouncement, ...prev.filter((a) => a.id !== newAnnouncement.id)]);
  };

  const handleUpdateAnnouncement = async (updated: CompanyAnnouncement) => {
    if (!authUser || (authUser.role !== 'manager' && authUser.role !== 'boss')) {
      throw new Error('Only managers and owners can update announcements.');
    }
    await syncAnnouncementToDb(updated);
    setAnnouncements((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const handleDeleteAnnouncement = async (announcementId: string) => {
    if (!authUser || (authUser.role !== 'manager' && authUser.role !== 'boss')) {
      throw new Error('Only managers and owners can delete announcements.');
    }
    await deleteAnnouncementFromDb(announcementId);
    setAnnouncements((prev) => prev.filter((a) => a.id !== announcementId));
  };

  const handleAddAnnouncementComment = async (announcementId: string, content: string) => {
    if (!authUser || authUser.role === 'platform_admin') {
      throw new Error('Sign in to comment on announcements.');
    }
    const target = announcements.find((a) => a.id === announcementId);
    if (!target) {
      throw new Error('Announcement not found.');
    }
    const newComment: AnnouncementComment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: authUser.id,
      authorName: authUser.name || authUser.email,
      authorRole: authUser.role,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    };
    const updated: CompanyAnnouncement = {
      ...target,
      comments: [...(Array.isArray(target.comments) ? target.comments : []), newComment].slice(-200),
      updatedAt: new Date().toISOString(),
    };
    await syncAnnouncementToDb(updated);
    setAnnouncements((prev) => prev.map((a) => (a.id === announcementId ? updated : a)));
  };

  const handleDeleteAnnouncementComment = async (announcementId: string, commentId: string) => {
    if (!authUser || authUser.role === 'platform_admin') return;
    const target = announcements.find((a) => a.id === announcementId);
    if (!target) return;
    const comment = (target.comments || []).find((c) => c.id === commentId);
    if (!comment) return;
    const isAdmin = authUser.role === 'boss' || authUser.role === 'manager';
    if (!isAdmin && comment.authorId !== authUser.id) return;
    const updated: CompanyAnnouncement = {
      ...target,
      comments: (target.comments || []).filter((c) => c.id !== commentId),
      updatedAt: new Date().toISOString(),
    };
    await syncAnnouncementToDb(updated);
    setAnnouncements((prev) => prev.map((a) => (a.id === announcementId ? updated : a)));
  };

  // 14e. Password Reset Link Dispatcher for ALL USERS
  const handleResetPassword = async (
    email?: string
  ): Promise<{ success: boolean; message: string }> => {
    const targetEmail = (email || authUser?.email || '').trim();
    if (!targetEmail) {
      return { success: false, message: 'No registered email found for this user account.' };
    }
    return await requestPasswordResetLink(targetEmail, authUser?.name);
  };

  // 15. Reset to Defaults (Scoped STRICTLY to the active company so other companies are untouched)
  const handleResetToDefaults = () => {
    const label = activeCompanyRecord ? `"${activeCompanyRecord.name}"` : 'your company';
    if (confirm(`Clear all attendance, advances, and employee records for ${label}? Other companies will not be affected.`)) {
      const targetCompanyId = authUser?.companyId;
      if (targetCompanyId) {
        setEmployees((prev) => prev.filter((e) => e.companyId !== targetCompanyId));
        setAttendances((prev) => prev.filter((a) => a.companyId !== targetCompanyId));
        setAdvances((prev) => prev.filter((a) => a.companyId !== targetCompanyId));
        setMessages((prev) => prev.filter((m) => m.companyId !== targetCompanyId));
        setExpenses((prev) => prev.filter((ex) => ex.companyId !== targetCompanyId));
        clearCompanyDbData(targetCompanyId).catch(console.error);
      } else {
        setEmployees([]);
        setAttendances([]);
        setAdvances([]);
        setMessages([]);
        setExpenses([]);
        clearAllDbData().catch(console.error);
      }
      setSelectedEmployeeId('');
    }
  };

  // Auth Handlers (auto-sync verified email status across user records)
  const handleLogin = (user: AuthUser) => {
    setAuthUser(user);
    setAuthScreen('login');
    if (user.role === 'employee' && user.employeeId) {
      setSelectedEmployeeId(user.employeeId);
    }

    if (user.emailVerified && user.email) {
      const cleanEmail = user.email.trim().toLowerCase();
      const nowIso = new Date().toISOString();

      if (user.role === 'platform_admin') {
        const adm = platformAdmins.find((a) => a.email.toLowerCase() === cleanEmail);
        if (adm && !adm.emailVerified) {
          const updated: PlatformAdmin = { ...adm, emailVerified: true, emailVerifiedAt: nowIso };
          setPlatformAdmins((prev) => prev.map((a) => (a.id === adm.id ? updated : a)));
          syncPlatformAdminToDb(updated).catch(console.error);
        }
      } else if (user.role === 'boss') {
        const b = bosses.find(
          (x) => x.email.toLowerCase() === cleanEmail && (!user.companyId || x.companyId === user.companyId)
        );
        if (b && !b.emailVerified) {
          const updated: AssignedBoss = { ...b, emailVerified: true, emailVerifiedAt: nowIso };
          setBosses((prev) => prev.map((x) => (x.id === b.id ? updated : x)));
          syncBossToDb(updated).catch(console.error);
        }
      } else if (user.role === 'manager') {
        const m = managers.find(
          (x) => x.email.toLowerCase() === cleanEmail && (!user.companyId || x.companyId === user.companyId)
        );
        if (m && !m.emailVerified) {
          const updated: AssignedManager = { ...m, emailVerified: true, emailVerifiedAt: nowIso };
          setManagers((prev) => prev.map((x) => (x.id === m.id ? updated : x)));
          syncManagerToDb(updated).catch(console.error);
        }
      } else if (user.role === 'employee') {
        const emp = employees.find(
          (x) =>
            (x.id === user.employeeId || (x.email || '').toLowerCase() === cleanEmail) &&
            (!user.companyId || x.companyId === user.companyId)
        );
        if (emp && !emp.emailVerified) {
          const updated: Employee = { ...emp, emailVerified: true, emailVerifiedAt: nowIso };
          setEmployees((prev) => prev.map((x) => (x.id === emp.id ? updated : x)));
          syncEmployeeToDb(updated).catch(console.error);
        }
      }
    }
  };

  const handleLogout = async () => {
    try {
      await logOutFirebase();
    } catch {
      // ignore
    }
    setIsFeaturesMenuOpen(false);
    setAdminTab('dashboard');
    setEmployeeTab('dashboard');
    setPlatformAdminTab('dashboard');
    setAuthUser(null);
    setAuthScreen('login');
  };

  // 15. Unauthenticated State -> Show Company Creation Page or Login/Register Portal
  if (!authUser) {
    if (authScreen === 'company_register') {
      return (
        <CompanyRegisterView
          existingCompanies={companies}
          onCreateCompany={(data, pass) => handleCreateCompany(data, pass, 'pending')}
          onBackToLogin={() => setAuthScreen('login')}
        />
      );
    }
    return (
      <LoginView
        employees={employees}
        managers={managers}
        bosses={bosses}
        companies={companies}
        platformAdmins={platformAdmins}
        companiesLoaded={companiesLoaded}
        authNotice={authNotice}
        onClearAuthNotice={() => setAuthNotice(null)}
        onLogin={handleLogin}
        onRegister={handleRegisterEmployee}
        onOpenCompanyRegister={() => setAuthScreen('company_register')}
      />
    );
  }

  // Strictly scope all tenant records to the active user's companyId (zero cross-company interference)
  const matchesActiveCompany = (recordCompanyId?: string) => {
    if (authUser.companyId) return recordCompanyId === authUser.companyId;
    return !recordCompanyId;
  };

  const companyEmployees = authUser.role === 'platform_admin'
    ? []
    : employees.filter((e) => matchesActiveCompany(e.companyId));
  const companyEmployeeIds = new Set(companyEmployees.map((e) => e.id));
  const companyAttendances = authUser.role === 'platform_admin'
    ? []
    : attendances.filter((a) => matchesActiveCompany(a.companyId) && companyEmployeeIds.has(a.employeeId));
  const companyAdvances = authUser.role === 'platform_admin'
    ? []
    : advances.filter((a) => matchesActiveCompany(a.companyId) && companyEmployeeIds.has(a.employeeId));
  const companyMessages = authUser.role === 'platform_admin'
    ? []
    : messages.filter((m) => matchesActiveCompany(m.companyId));
  const companyManagers = authUser.role === 'platform_admin'
    ? []
    : managers.filter((m) => matchesActiveCompany(m.companyId));
  const companyBosses = authUser.role === 'platform_admin'
    ? []
    : bosses.filter((b) => matchesActiveCompany(b.companyId));
  const companyExpenses = authUser.role === 'platform_admin'
    ? []
    : expenses.filter((ex) => matchesActiveCompany(ex.companyId));
  const companyAnnouncements = authUser.role === 'platform_admin'
    ? []
    : announcements.filter((ann) => matchesActiveCompany(ann.companyId));

  // Active employee context if employee is logged in
  const currentEmployee = companyEmployees.find(
    (e) => e.id === (authUser.employeeId || selectedEmployeeId)
  ) || (authUser.role === 'employee' ? undefined : companyEmployees[0]);

  // Menu items & badge counts for the unified header 3-dot dropdown
  const menuActiveEmployeesCount = companyEmployees.filter((e) => e.isApproved).length;
  const menuPendingEmployeesCount = companyEmployees.filter((e) => !e.isApproved).length;
  const menuPendingAdvancesCount = companyAdvances.filter((a) => a.status === 'pending').length;
  const menuUnreadAdminMessagesCount = authUser.role === 'boss'
    ? companyMessages.filter((m) => m.recipientRole === 'boss' && !m.read).length
    : companyMessages.filter((m) => m.recipientRole === 'manager' && !m.read).length;
  const menuAutoAbsencesCount = (authUser.role === 'boss' || authUser.role === 'manager')
    ? detectAutoAbsences(companyEmployees, companyAttendances, getLocalTodayDateStr(), {
        lookbackDays: 14,
        respectJoinDate: true,
        includeToday: false,
      }).length
    : 0;
  const menuEmpNotifs = currentEmployee
    ? (Array.isArray(currentEmployee.notifications) && currentEmployee.notifications.length > 0
        ? currentEmployee.notifications
        : ensureEmployeeNotifications(currentEmployee))
    : [];
  const menuEmpUnreadNotifsCount = menuEmpNotifs.filter((n) => !n.read).length;
  const menuEmpUnreadMessagesCount = currentEmployee
    ? companyMessages.filter(
        (m) =>
          m.recipientRole === 'employee' &&
          (!m.recipientId || m.recipientId === currentEmployee.id || m.recipientId === 'all') &&
          !m.read
      ).length
    : 0;
  const menuPendingCompaniesCount = companies.filter((c) => c.status === 'pending').length;

  interface FeatureMenuItem {
    id: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    badge?: number;
    badgeClass?: string;
    onSelect: () => void;
  }

  const featureMenuItems: FeatureMenuItem[] = authUser.role === 'platform_admin'
    ? [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: <LayoutDashboard className="w-4 h-4 text-slate-700" />,
          active: platformAdminTab === 'dashboard',
          onSelect: () => setPlatformAdminTab('dashboard'),
        },
        {
          id: 'companies',
          label: 'Companies',
          icon: <Building2 className="w-4 h-4 text-slate-600" />,
          active: platformAdminTab === 'companies',
          badge: menuPendingCompaniesCount > 0 ? menuPendingCompaniesCount : undefined,
          badgeClass: 'bg-amber-500 text-white',
          onSelect: () => setPlatformAdminTab('companies'),
        },
        {
          id: 'admins',
          label: 'Platform Admins',
          icon: <ShieldCheck className="w-4 h-4 text-slate-600" />,
          active: platformAdminTab === 'admins',
          onSelect: () => setPlatformAdminTab('admins'),
        },
      ]
    : authUser.role === 'employee'
    ? [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: <LayoutDashboard className="w-4 h-4 text-indigo-600" />,
          active: employeeTab === 'dashboard',
          onSelect: () => setEmployeeTab('dashboard'),
        },
        {
          id: 'shifts',
          label: 'Attendance & Shifts',
          icon: <Clock className="w-4 h-4 text-indigo-600" />,
          active: employeeTab === 'shifts',
          onSelect: () => setEmployeeTab('shifts'),
        },
        {
          id: 'advances',
          label: 'Compensation & Advances',
          icon: <DollarSign className="w-4 h-4 text-emerald-600" />,
          active: employeeTab === 'advances',
          onSelect: () => setEmployeeTab('advances'),
        },
        {
          id: 'inbox',
          label: 'Inbox & Notices',
          icon: <MessageSquare className="w-4 h-4 text-slate-600" />,
          active: employeeTab === 'inbox',
          badge: menuEmpUnreadNotifsCount > 0 ? menuEmpUnreadNotifsCount : undefined,
          badgeClass: 'bg-rose-500 text-white',
          onSelect: () => {
            setEmployeeTab('inbox');
            if (currentEmployee) handleMarkNotificationsRead(currentEmployee.id);
          },
        },
        {
          id: 'announcements',
          label: 'Announcements',
          icon: <Megaphone className="w-4 h-4 text-indigo-600" />,
          active: employeeTab === 'announcements',
          badge: companyAnnouncements.length > 0 ? companyAnnouncements.length : undefined,
          badgeClass: 'bg-indigo-100 text-indigo-700',
          onSelect: () => setEmployeeTab('announcements'),
        },
        {
          id: 'messages',
          label: 'Message Manager',
          icon: <Mail className="w-4 h-4 text-indigo-600" />,
          active: employeeTab === 'messages',
          badge: menuEmpUnreadMessagesCount > 0 ? menuEmpUnreadMessagesCount : undefined,
          badgeClass: 'bg-rose-500 text-white',
          onSelect: () => {
            setEmployeeTab('messages');
            if (currentEmployee) handleMarkMessagesRead('employee', currentEmployee.id);
          },
        },
      ]
    : [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: <LayoutDashboard className={`w-4 h-4 ${authUser.role === 'boss' ? 'text-amber-600' : 'text-indigo-600'}`} />,
          active: adminTab === 'dashboard',
          onSelect: () => setAdminTab('dashboard'),
        },
        {
          id: 'employees',
          label: `Employee Directory (${menuActiveEmployeesCount})`,
          icon: <Users className="w-4 h-4 text-indigo-600" />,
          active: adminTab === 'employees',
          onSelect: () => setAdminTab('employees'),
        },
        {
          id: 'pending-approvals',
          label: 'New Registrations',
          icon: <Clock className="w-4 h-4 text-amber-600" />,
          active: adminTab === 'pending-approvals',
          badge: menuPendingEmployeesCount > 0 ? menuPendingEmployeesCount : undefined,
          badgeClass: 'bg-amber-500 text-white',
          onSelect: () => setAdminTab('pending-approvals'),
        },
        {
          id: 'advances',
          label: 'Advance Requests',
          icon: <TrendingDown className="w-4 h-4 text-indigo-600" />,
          active: adminTab === 'advances',
          badge: menuPendingAdvancesCount > 0 ? menuPendingAdvancesCount : undefined,
          badgeClass: 'bg-indigo-600 text-white',
          onSelect: () => setAdminTab('advances'),
        },
        {
          id: 'expenses',
          label: `Other Costs (${companyExpenses.length})`,
          icon: <Receipt className="w-4 h-4 text-teal-600" />,
          active: adminTab === 'expenses',
          onSelect: () => setAdminTab('expenses'),
        },
        {
          id: 'absences',
          label: 'Auto-Absence Tracker',
          icon: <Calendar className="w-4 h-4 text-rose-600" />,
          active: adminTab === 'absences',
          badge: menuAutoAbsencesCount > 0 ? menuAutoAbsencesCount : undefined,
          badgeClass: 'bg-rose-600 text-white',
          onSelect: () => setAdminTab('absences'),
        },
        {
          id: 'communications',
          label: authUser.role === 'boss' ? 'Executive Comms to Manager' : 'Staff & Executive Messages',
          icon: authUser.role === 'boss' ? <Crown className="w-4 h-4 text-amber-600" /> : <Mail className="w-4 h-4 text-indigo-600" />,
          active: adminTab === 'communications',
          badge: menuUnreadAdminMessagesCount > 0 ? menuUnreadAdminMessagesCount : undefined,
          badgeClass: authUser.role === 'boss' ? 'bg-amber-600 text-white' : 'bg-rose-500 text-white',
          onSelect: () => {
            setAdminTab('communications');
            handleMarkMessagesRead(authUser.role === 'boss' ? 'boss' : 'manager');
          },
        },
        {
          id: 'announcements',
          label: 'Announcements',
          icon: <Megaphone className={`w-4 h-4 ${authUser.role === 'boss' ? 'text-amber-600' : 'text-indigo-600'}`} />,
          active: adminTab === 'announcements',
          badge: companyAnnouncements.length > 0 ? companyAnnouncements.length : undefined,
          badgeClass: authUser.role === 'boss' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-700',
          onSelect: () => setAdminTab('announcements'),
        },
        {
          id: 'reports',
          label: 'Reports & Graphical Charts',
          icon: <BarChart3 className="w-4 h-4 text-emerald-600" />,
          active: adminTab === 'reports',
          onSelect: () => setAdminTab('reports'),
        },
        ...(authUser.role === 'boss'
          ? [
              {
                id: 'managers',
                label: 'Operations Managers',
                icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
                active: adminTab === 'managers',
                badge: companyManagers.length,
                badgeClass: 'bg-amber-600 text-white',
                onSelect: () => setAdminTab('managers'),
              },
              {
                id: 'bosses',
                label: 'Executive Bosses',
                icon: <Crown className="w-4 h-4 text-amber-600" />,
                active: adminTab === 'bosses',
                badge: companyBosses.length,
                badgeClass: 'bg-amber-600 text-white',
                onSelect: () => setAdminTab('bosses'),
              },
            ]
          : []),
      ];

  const hasUrgentMenuBadge =
    authUser.role === 'platform_admin'
      ? menuPendingCompaniesCount > 0
      : authUser.role === 'employee'
      ? menuEmpUnreadNotifsCount > 0 || menuEmpUnreadMessagesCount > 0
      : menuPendingEmployeesCount > 0 ||
        menuPendingAdvancesCount > 0 ||
        menuUnreadAdminMessagesCount > 0 ||
        menuAutoAbsencesCount > 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900" id="app-root-layout">
      {/* Visual Navigation Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs" id="app-main-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-row items-center justify-between gap-3">
          {/* Logo & Platform Info */}
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2 rounded-xl flex items-center justify-center shadow-md text-white shrink-0 ${
              authUser.role === 'platform_admin'
                ? 'bg-slate-900'
                : authUser.role === 'boss'
                ? 'bg-amber-600'
                : authUser.role === 'manager'
                ? 'bg-slate-900'
                : 'bg-indigo-600'
            }`}>
              {authUser.role === 'platform_admin' ? (
                <ShieldCheck className="w-5 h-5" id="chronospay-brand-icon" />
              ) : authUser.role === 'boss' ? (
                <Crown className="w-5 h-5" id="chronospay-brand-icon" />
              ) : (
                <Briefcase className="w-5 h-5" id="chronospay-brand-icon" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-extrabold text-slate-900 text-base leading-tight tracking-tight truncate">
                  {authUser.role === 'platform_admin'
                    ? 'ChronosPay'
                    : activeCompanyRecord?.name || 'ChronosPay'}
                </h1>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                  authUser.role === 'platform_admin'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : authUser.role === 'boss'
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : authUser.role === 'manager'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`} id="user-role-header-pill">
                  {authUser.role === 'platform_admin'
                    ? 'Platform Admin Console'
                    : authUser.role === 'boss'
                    ? 'Executive Boss Oversight'
                    : authUser.role === 'manager'
                    ? 'Manager Operations Panel'
                    : 'Employee Workspace'}
                </span>
                {activeCompanyRecord && authUser.role !== 'platform_admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeCompanyRecord.companyUserId).catch(() => {});
                      setCopiedCompanyId(true);
                      setTimeout(() => setCopiedCompanyId(false), 1800);
                    }}
                    className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
                    title="Copy Company User ID for employee registration"
                  >
                    <Building2 className="w-3 h-3 text-slate-500" />
                    <span>{activeCompanyRecord.companyUserId}</span>
                    {copiedCompanyId ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-2.5 h-2.5 text-slate-400" />
                    )}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase flex items-center gap-1.5">
                <span>
                  {authUser.role === 'platform_admin'
                    ? 'Multi-Company Administration'
                    : 'Attendance & Salary Engine'}
                </span>
                {activeCompanyRecord && authUser.role !== 'platform_admin' && (
                  <span className="inline-flex items-center gap-0.5 text-indigo-600">
                    <Coins className="w-2.5 h-2.5" />
                    {activeCompanyRecord.currencyCode} ({activeCompanyRecord.currencySymbol})
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Right Header Controls: Compact status + 3-Dot Features & Profile Menu */}
          <div className="flex items-center gap-2 shrink-0" id="auth-header-controls">
            {(backendApiStatus === 'connected' || isDbLive) && (
              <div
                id="system-status-badge"
                className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold"
                title="System status"
              >
                {backendApiStatus === 'connected' && (
                  <div className="flex items-center gap-1" title="API Connected">
                    <Server className="w-3 h-3 text-emerald-600" />
                  </div>
                )}
                {backendApiStatus === 'connected' && isDbLive && (
                  <span className="text-emerald-300">•</span>
                )}
                {isDbLive && (
                  <div className="flex items-center gap-1" title="Firestore Database Live">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  </div>
                )}
              </div>
            )}

            {/* 3-Dot Menu Button containing all features, My Profile, and Sign Out */}
            <div className="relative" ref={featuresMenuRef}>
              <button
                type="button"
                id="header-features-menu-button"
                onClick={() => setIsFeaturesMenuOpen((prev) => !prev)}
                aria-label="Open menu"
                aria-expanded={isFeaturesMenuOpen}
                aria-haspopup="menu"
                title="Features & My Profile"
                className={`relative p-2.5 rounded-xl border transition cursor-pointer shadow-2xs flex items-center justify-center ${
                  isFeaturesMenuOpen
                    ? authUser.role === 'boss'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : authUser.role === 'platform_admin'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                <MoreVertical className="w-5 h-5" />
                {hasUrgentMenuBadge && !isFeaturesMenuOpen && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>

              <AnimatePresence>
                {isFeaturesMenuOpen && (
                  <motion.div
                    id="header-features-menu"
                    role="menu"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50"
                  >
                    {/* User Identity Header */}
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${
                          authUser.role === 'platform_admin'
                            ? 'bg-slate-900'
                            : authUser.role === 'boss'
                            ? 'bg-amber-600'
                            : authUser.role === 'manager'
                            ? 'bg-indigo-600'
                            : 'bg-emerald-600'
                        }`}
                      >
                        {authUser.role === 'platform_admin' ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : authUser.role === 'boss' ? (
                          <Crown className="w-4 h-4" />
                        ) : authUser.role === 'manager' ? (
                          <Shield className="w-4 h-4" />
                        ) : (
                          <User className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {authUser.name || 'User'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {authUser.email}
                        </p>
                      </div>
                      {authUser.emailVerified !== false && (
                        <span
                          className="shrink-0 p-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600"
                          title="Email Verified"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    {/* All Role Features */}
                    <div className="p-2 max-h-[60vh] overflow-y-auto space-y-0.5">
                      <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Features
                      </p>
                      {featureMenuItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          id={`menu-feature-${item.id}`}
                          onClick={() => {
                            item.onSelect();
                            setIsFeaturesMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer text-left ${
                            item.active
                              ? authUser.role === 'boss'
                                ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                                : authUser.role === 'platform_admin'
                                ? 'bg-slate-900 text-white'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                              : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="shrink-0">{item.icon}</span>
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge !== undefined && (
                            <span
                              className={`shrink-0 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full ${
                                item.active && authUser.role === 'platform_admin'
                                  ? 'bg-white/20 text-white'
                                  : item.badgeClass || 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>

                    {/* Account Actions: My Profile & Sign Out */}
                    <div className="p-2 border-t border-slate-100 bg-slate-50/60 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        id="user-profile-button"
                        onClick={() => {
                          setIsFeaturesMenuOpen(false);
                          setIsProfileOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-white hover:text-slate-900 transition cursor-pointer"
                      >
                        <User className="w-4 h-4 text-slate-500" />
                        <span>My Profile</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        id="sign-out-button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-500" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" id="app-main-content">
        {syncError && (
          <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-3 text-rose-800 text-xs font-semibold shadow-2xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{syncError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="p-1 rounded-lg hover:bg-rose-100 text-rose-500 cursor-pointer shrink-0"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <AnimatePresence mode="wait">
          {authUser.role === 'platform_admin' ? (
            <motion.div
              key="platform-admin-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.18 }}
            >
              <PlatformAdminView
                currentUser={authUser}
                companies={companies}
                bosses={bosses}
                bossesLoaded={bossesLoaded}
                platformAdmins={platformAdmins}
                onApproveCompany={handleApproveCompany}
                onSuspendCompany={handleSuspendCompany}
                onRemoveCompany={handleRemoveCompany}
                onAddCompanyDirectly={(data, pass) => handleCreateCompany(data, pass, 'approved')}
                onAddPlatformAdmin={handleAddPlatformAdmin}
                onRemovePlatformAdmin={handleRemovePlatformAdmin}
                onSendInvitationLink={sendUserInvitationLink}
                activeTab={platformAdminTab}
                onTabChange={setPlatformAdminTab}
              />
            </motion.div>
          ) : authUser.role === 'employee' ? (
            <motion.div
              key="employee-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.18 }}
            >
              {/* Employee Introduction Banner (Dashboard only) */}
              {employeeTab === 'dashboard' && (
                <div className="mb-6 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-row items-center justify-between gap-4">
                  <h2 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <span>Employee Dashboard</span>
                    <InfoTip text="Log daily shifts, track worked hours, verify net salary calculations, and file advance requests." />
                  </h2>
                </div>
              )}

              {/* Component Workspace */}
              {currentEmployee ? (
                <EmployeeView
                  employees={companyEmployees}
                  attendances={companyAttendances}
                  advances={companyAdvances}
                  selectedEmployeeId={currentEmployee.id}
                  currentUser={authUser}
                  messages={companyMessages}
                  company={activeCompanyRecord}
                  currencySymbol={activeCurrencySymbol}
                  currencyCode={activeCurrencyCode}
                  onSendMessage={handleSendMessage}
                  onMarkMessagesRead={handleMarkMessagesRead}
                  onSelectEmployee={setSelectedEmployeeId}
                  onAddAttendance={handleAddAttendance}
                  onEditAttendance={handleEditAttendance}
                  onDeleteAttendance={handleDeleteAttendance}
                  onCheckIn={handleCheckIn}
                  onCheckOut={handleCheckOut}
                  onAddAdvanceRequest={handleAddAdvanceRequest}
                  onClearWarning={handleClearWarning}
                  onRegisterEmployee={handleRegisterEmployee}
                  onMarkNotificationsRead={handleMarkNotificationsRead}
                  onDismissNotification={handleDismissNotification}
                  onOpenProfile={() => setIsProfileOpen(true)}
                  announcements={companyAnnouncements}
                  onAddAnnouncementComment={handleAddAnnouncementComment}
                  onDeleteAnnouncementComment={handleDeleteAnnouncementComment}
                  activeTab={employeeTab}
                  onTabChange={setEmployeeTab}
                />
              ) : (
                <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center shadow-xs max-w-lg mx-auto">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
                    <Briefcase className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800">Account Pending Activation</h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Your account registration is currently awaiting verification and pay rate assignment by your company Manager. Please check back shortly.
                  </p>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={authUser.role === 'boss' ? 'boss-view' : 'manager-view'}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.18 }}
            >
              {/* Component Workspace */}
              <AdminView
                employees={companyEmployees}
                attendances={companyAttendances}
                advances={companyAdvances}
                isBossView={authUser.role === 'boss'}
                currentUser={authUser}
                messages={companyMessages}
                managers={companyManagers}
                bosses={companyBosses}
                company={activeCompanyRecord}
                currencySymbol={activeCurrencySymbol}
                currencyCode={activeCurrencyCode}
                onAssignManager={handleAssignManager}
                onRemoveManager={handleRemoveManager}
                onAddBoss={handleAddBoss}
                onRemoveBoss={handleRemoveBoss}
                onSendMessage={handleSendMessage}
                onMarkMessagesRead={handleMarkMessagesRead}
                onAddEmployee={handleAddEmployee}
                onApproveEmployee={handleApproveEmployee}
                onDeleteEmployee={handleDeleteEmployee}
                onUpdateRates={handleUpdateRates}
                onApproveAdvance={handleApproveAdvance}
                onRejectAdvance={handleRejectAdvance}
                onAddUnauthorizedAbsence={handleAddUnauthorizedAbsence}
                onRemoveUnauthorizedAbsence={handleRemoveUnauthorizedAbsence}
                onSendWarning={handleSendWarning}
                onClearWarning={handleClearWarning}
                onResetToDefaults={handleResetToDefaults}
                onToggleLate={handleToggleLate}
                onToggleEmployeeStatus={handleToggleEmployeeStatus}
                onToggleAttendanceEditLock={handleToggleAttendanceEditLock}
                expenses={companyExpenses}
                onAddExpense={handleAddExpense}
                onUpdateExpense={handleUpdateExpense}
                onDeleteExpense={handleDeleteExpense}
                announcements={companyAnnouncements}
                onCreateAnnouncement={handleCreateAnnouncement}
                onUpdateAnnouncement={handleUpdateAnnouncement}
                onDeleteAnnouncement={handleDeleteAnnouncement}
                onAddAnnouncementComment={handleAddAnnouncementComment}
                onDeleteAnnouncementComment={handleDeleteAnnouncementComment}
                onSendInvitationLink={sendUserInvitationLink}
                activeTab={adminTab}
                onTabChange={setAdminTab}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* User Profile Modal (Displays Name, Designation, Gmail, Salary Rate & Reset Password) */}
      <UserProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={authUser}
        employees={companyEmployees}
        managers={companyManagers}
        bosses={companyBosses}
        company={activeCompanyRecord}
        currencySymbol={activeCurrencySymbol}
        currencyCode={activeCurrencyCode}
        onResetPassword={handleResetPassword}
        onUpdateCompany={handleUpdateCompanyProfile}
      />

      {/* Modern, Simple, Clean Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-400 font-medium">
          <p>© 2026 ChronosPay Systems. Designed for small office staff tracking and salary accounting.</p>
        </div>
      </footer>
    </div>
  );
}
