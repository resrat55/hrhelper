import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase,
  LogOut,
  Crown,
  Server,
  KeyRound,
  Shield,
  User,
} from 'lucide-react';
import { Employee, Attendance, AdvanceRequest, AuthUser, EmployeeNotification, DirectMessage, MessageCategory, AssignedManager, AssignedBoss } from './types';
import {
  INITIAL_EMPLOYEES,
  INITIAL_ATTENDANCE,
  INITIAL_ADVANCES,
  INITIAL_DIRECT_MESSAGES,
  DEFAULT_MANAGERS,
  INITIAL_BOSSES,
  DEMO_EMPLOYEE_IDS,
  DEMO_ATTENDANCE_IDS,
  DEMO_ADVANCE_IDS,
  DEMO_MESSAGE_IDS,
  DEMO_MANAGER_IDS,
  DEMO_MANAGER_EMAILS,
  detectShiftType,
  calculateHoursWorked,
  ensureEmployeeNotifications,
} from './utils';
import EmployeeView from './components/EmployeeView';
import AdminView from './components/AdminView';
import LoginView from './components/LoginView';
import UserProfileModal from './components/UserProfileModal';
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
  clearAllDbData,
  logOutFirebase,
  purgeDemoDocumentsFromDb,
} from './firebase';
import {
  fetchHealth,
  syncAttendanceToApi,
  syncAdvanceToApi,
  syncEmployeeToApi,
  fetchBossesFromApi,
  createBossViaApi,
  deleteBossViaApi,
  changePasswordViaApi,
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
    const key = b.email.toLowerCase().trim();
    const existing = map.get(key);
    if (!existing || (b.password && !existing.password) || b.isPrimary) {
      map.set(key, b);
    }
  }
  return Array.from(map.values());
};

export const deduplicateManagers = (list: AssignedManager[]): AssignedManager[] => {
  const map = new Map<string, AssignedManager>();
  for (const m of list) {
    if (!m || !m.email) continue;
    const key = m.email.toLowerCase().trim();
    const existing = map.get(key);
    if (!existing || (m.password && !existing.password)) {
      map.set(key, m);
    }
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
          createdAt: emp.createdAt || new Date().toISOString().split('T')[0],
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

  // User Profile Modal State (Access to details & password change)
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Selected Simulated Employee ID for the Employee Workspace
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => {
    const saved = localStorage.getItem('office_selected_emp');
    if (saved && !DEMO_EMPLOYEE_IDS.has(saved)) return saved;
    return '';
  });

  const [isDbLive, setIsDbLive] = useState(true);
  const [backendApiStatus, setBackendApiStatus] = useState<'checking' | 'connected' | 'offline'>('checking');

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

  // Real-time Firestore synchronization & Launch demo purge
  useEffect(() => {
    // Proactively purge any residual demo documents from Firestore so the database is clean for launch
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
        if (firestoreEmployees.length > 0) {
          const nonDemo = firestoreEmployees.filter((emp) => !DEMO_EMPLOYEE_IDS.has(emp.id));
          setEmployees(nonDemo);
        }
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
        console.warn('Firestore subscription status:', err);
      },
      (firestoreManagers) => {
        setIsDbLive(true);
        if (firestoreManagers) {
          const nonDemo = firestoreManagers.filter(
            (m) => !DEMO_MANAGER_IDS.has(m.id) && !DEMO_MANAGER_EMAILS.has(m.email?.toLowerCase())
          );
          setManagers((prev) => deduplicateManagers([...nonDemo, ...prev]));
        }
      }
    );

    const unsubscribeBosses = onBossesChange((firestoreBosses) => {
      if (firestoreBosses && firestoreBosses.length > 0) {
        setBosses((prev) => deduplicateBosses([...firestoreBosses, ...prev]));
      }
    });

    // Also fetch initial bosses from backend Ktor / Express
    fetchBossesFromApi().then((apiBosses) => {
      if (apiBosses && apiBosses.length > 0) {
        setBosses((prev) => deduplicateBosses([...prev, ...apiBosses]));
      }
    }).catch(() => {});

    return () => {
      unsubscribe();
      unsubscribeBosses();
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

  // Clean up any lingering attendances or advances belonging to deleted employees
  useEffect(() => {
    if (employees.length > 0) {
      const validEmpIds = new Set(employees.map((e) => e.id));
      const orphanedAtts = attendances.filter((a) => !validEmpIds.has(a.employeeId));
      if (orphanedAtts.length > 0) {
        setAttendances((prev) => prev.filter((a) => validEmpIds.has(a.employeeId)));
        orphanedAtts.forEach((orph) => {
          deleteAttendanceFromDb(orph.id).catch(() => {});
        });
      }
      const orphanedAdvs = advances.filter((ad) => !validEmpIds.has(ad.employeeId));
      if (orphanedAdvs.length > 0) {
        setAdvances((prev) => prev.filter((ad) => validEmpIds.has(ad.employeeId)));
        orphanedAdvs.forEach((orph) => {
          deleteAdvanceFromDb(orph.id).catch(() => {});
        });
      }
    }
  }, [employees, attendances, advances]);

  // --- ACTIONS ---
  // 1. Add Employee
  const handleAddEmployee = (
    name: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[] = ['Saturday', 'Sunday'],
    employeeType: 'part-time' | 'full-time' = 'part-time',
    fixedSalary: number = 0,
    email?: string,
    password?: string,
    dutyStartTime: string = '09:00',
    dutyEndTime: string = '18:00'
  ) => {
    const safeName = name?.trim() || 'Staff Member';
    const isFull = employeeType === 'full-time';
    
    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      name: safeName,
      email: email || `${safeName.toLowerCase().replace(/\s+/g, '')}@company.com`,
      password: password || 'password123',
      hourlyRate,
      nightBonus,
      warnings: ['Welcome to your personal workspace!'],
      unauthorizedAbsences: [],
      createdAt: new Date().toISOString().split('T')[0],
      daysOff,
      isApproved: true,
      employeeType,
      fixedSalary: isFull ? fixedSalary : 0,
      // পার্ট-টাইমের জন্য টাইম ফিল্ডে এম্টি স্ট্রিং বা ডিফল্ট ভ্যালু দিতে হবে, কোনোভাবেই যেন undefined না হয়
      dutyStartTime: isFull ? (dutyStartTime || '09:00') : '',
      dutyEndTime: isFull ? (dutyEndTime || '18:00') : '',
    };
    setEmployees((prev) => [...prev, newEmp]);
    syncEmployeeToDb(newEmp).catch(console.error);
    if (!selectedEmployeeId) setSelectedEmployeeId(newEmp.id);
  };

  // 1b. Register Employee (Pending Request)
  const handleRegisterEmployee = (name: string, email?: string, password?: string) => {
    const safeName = name?.trim() || 'Staff Member';
    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      name: safeName,
      email: email || `${safeName.toLowerCase().replace(/\s+/g, '')}@company.com`,
      password: password || 'password123',
      hourlyRate: 0,
      nightBonus: 0,
      warnings: ['Your account has been registered. Please wait for the Manager to approve.'],
      unauthorizedAbsences: [],
      createdAt: new Date().toISOString().split('T')[0],
      daysOff: ['Saturday', 'Sunday'],
      isApproved: false,
      employeeType: 'part-time',
      fixedSalary: 0,
      dutyStartTime: '', // পার্ট-টাইমের ক্ষেত্রে ফাঁকা স্ট্রিং
      dutyEndTime: '',   // পার্ট-টাইমের ক্ষেত্রে ফাঁকা স্ট্রিং
    };
    setEmployees((prev) => [...prev, newEmp]);
    syncEmployeeToDb(newEmp).catch(console.error);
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
    dutyEndTime: string = '18:00'
  ) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.id === id) {
          const warnings = welcomeMessage ? [welcomeMessage] : ['Welcome to your personal workspace! Your account has been approved and configured by the Manager. Log shifts and request advances here.'];
          return {
            ...emp,
            hourlyRate,
            nightBonus,
            daysOff,
            warnings,
            isApproved: true,
            employeeType,
            fixedSalary,
            dutyStartTime: employeeType === 'full-time' ? dutyStartTime : undefined,
            dutyEndTime: employeeType === 'full-time' ? dutyEndTime : undefined,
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

  // 3. Update Rates
  const handleUpdateRates = (
    id: string,
    hourlyRate: number,
    nightBonus: number,
    daysOff: string[],
    employeeType: 'part-time' | 'full-time' = 'part-time',
    fixedSalary: number = 0,
    dutyStartTime: string = '09:00',
    dutyEndTime: string = '18:00'
  ) => {
    setEmployees((prev) => {
      const updated = prev.map((emp) =>
        emp.id === id ? {
          ...emp,
          hourlyRate,
          nightBonus,
          daysOff,
          employeeType,
          fixedSalary,
          dutyStartTime: employeeType === 'full-time' ? dutyStartTime : undefined,
          dutyEndTime: employeeType === 'full-time' ? dutyEndTime : undefined,
        } : emp
      );
      const target = updated.find((emp) => emp.id === id);
      if (target) syncEmployeeToDb(target).catch(console.error);
      return updated;
    });
  };

  // 4. Add Attendance Record
  const handleAddAttendance = (employeeId: string, date: string, clockIn: string, clockOut: string) => {
    const shiftType = detectShiftType(clockIn, clockOut);
    const hoursWorked = calculateHoursWorked(clockIn, clockOut);
    const newAttendance: Attendance = {
      id: `att-${Date.now()}`,
      employeeId,
      date,
      clockIn,
      clockOut,
      shiftType,
      hoursWorked,
    };
    setAttendances((prev) => [...prev, newAttendance]);
    syncAttendanceToDb(newAttendance).catch(console.error);
    syncAttendanceToApi(newAttendance).catch(() => {});
  };

  // 5. Edit Attendance Record
  const handleEditAttendance = (id: string, date: string, clockIn: string, clockOut: string) => {
    const shiftType = detectShiftType(clockIn, clockOut);
    const hoursWorked = calculateHoursWorked(clockIn, clockOut);
    setAttendances((prev) => {
      const updated = prev.map((att) =>
        att.id === id
          ? { ...att, date, clockIn, clockOut, shiftType, hoursWorked }
          : att
      );
      const target = updated.find((a) => a.id === id);
      if (target) syncAttendanceToDb(target).catch(console.error);
      return updated;
    });
  };

  // 5b. Toggle Late Status
  const handleToggleLate = (id: string) => {
    setAttendances((prev) => {
      const updated = prev.map((att) => (att.id === id ? { ...att, isLate: !att.isLate } : att));
      const target = updated.find((a) => a.id === id);
      if (target) syncAttendanceToDb(target).catch(console.error);
      return updated;
    });
  };

  // 6. Delete Attendance Record
  const handleDeleteAttendance = (id: string) => {
    setAttendances((prev) => prev.filter((a) => a.id !== id));
    deleteAttendanceFromDb(id).catch(console.error);
  };

  // 7. Request Salary Advance
  const handleAddAdvanceRequest = (employeeId: string, amount: number) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newRequest: AdvanceRequest = {
      id: `adv-${Date.now()}`,
      employeeId,
      amount,
      status: 'pending',
      date: now.toISOString().split('T')[0],
      time: timeStr,
      createdAt: now.toISOString(),
    };
    setAdvances((prev) => [newRequest, ...prev]);
    syncAdvanceToDb(newRequest).catch(console.error);
    syncAdvanceToApi(newRequest).catch(() => {});
  };

  // 8. Approve Salary Advance
  const handleApproveAdvance = (id: string) => {
    const adv = advances.find((a) => a.id === id);
    if (adv) {
      const newNotif: EmployeeNotification = {
        id: `notif-adv-appr-${Date.now()}`,
        type: 'advance',
        title: 'Salary Advance Approved',
        message: `Your advance request of $${adv.amount} has been approved by the Manager.`,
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
      const newNotif: EmployeeNotification = {
        id: `notif-adv-rej-${Date.now()}`,
        type: 'advance',
        title: 'Salary Advance Declined',
        message: `Your advance request of $${adv.amount} was reviewed and rejected by the Manager.`,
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

  // 14. Manager Assignment & Revocation: Boss ONLY
  const handleAssignManager = (email: string, name?: string) => {
    if (authUser?.role !== 'boss') {
      console.warn('Unauthorized: Only the executive boss can appoint operations managers.');
      return;
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) return;
    if (managers.some((m) => m.email.toLowerCase().trim() === trimmedEmail)) return;

    const newManager: AssignedManager = {
      id: `mgr-${Date.now()}`,
      email: trimmedEmail,
      name: name?.trim() || 'Operations Manager',
      assignedAt: new Date().toISOString(),
      assignedBy: authUser?.email || 'Executive Director',
    };

    setManagers((prev) => deduplicateManagers([...prev, newManager]));
    syncManagerToDb(newManager).catch(console.error);
  };

  const handleRemoveManager = (managerId: string) => {
    if (authUser?.role !== 'boss') {
      console.warn('Unauthorized: Only the executive boss can remove operations managers.');
      return;
    }
    setManagers((prev) => prev.filter((m) => m.id !== managerId));
    deleteManagerFromDb(managerId).catch(console.error);
  };

  // 14b. Boss Management: Executive Boss can add and remove bosses
  const handleAddBoss = async (email: string, name?: string, password?: string) => {
    if (authUser?.role !== 'boss') {
      throw new Error('Unauthorized: Only an Executive Boss can appoint additional bosses.');
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) throw new Error('Email address is required.');

    if (bosses.some((b) => b.email.toLowerCase() === trimmedEmail)) {
      throw new Error(`An executive boss with email "${trimmedEmail}" is already registered.`);
    }

    const newBoss: AssignedBoss = {
      id: `boss-${Date.now()}`,
      email: trimmedEmail,
      name: name?.trim() || 'Executive Boss',
      password: password?.trim() || 'password123',
      assignedAt: new Date().toISOString(),
      assignedBy: authUser.name || authUser.email || 'Executive Director',
      isPrimary: false,
    };

    // 1. Backend API (Kotlin / Ktor / Express)
    await createBossViaApi(newBoss);
    // 2. Cloud Firestore Database
    await syncBossToDb(newBoss);
    // 3. React State
    setBosses((prev) => deduplicateBosses([...prev, newBoss]));
  };

  const handleRemoveBoss = async (bossId: string) => {
    if (authUser?.role !== 'boss') {
      throw new Error('Unauthorized: Only an Executive Boss can remove bosses.');
    }
    const target = bosses.find((b) => b.id === bossId);
    if (!target) return;

    if (target.isPrimary || target.email.toLowerCase() === 'proyocollection@gmail.com') {
      throw new Error('The primary founding executive cannot be removed.');
    }

    if (bosses.length <= 1) {
      throw new Error('At least one executive boss account must remain.');
    }

    // 1. Backend API (Kotlin / Ktor / Express)
    await deleteBossViaApi(bossId);
    // 2. Cloud Firestore Database
    await deleteBossFromDb(bossId);
    // 3. React State
    setBosses((prev) => prev.filter((b) => b.id !== bossId));
  };

  // 14c. Password Change for ALL USERS (Boss, Manager, Employee)




  const handleChangePassword = async (
  newPassword: string,
  oldPassword?: string
): Promise<{ success: boolean; message: string }> => {
  if (!authUser) {
    return { success: false, message: 'You must be signed in to change password.' };
  }
  if (!oldPassword || oldPassword.trim().length === 0) {
    return { success: false, message: 'You must enter your old password to change your password.' };
  }

  // 1. Call Backend API
  const apiRes = await changePasswordViaApi({
    email: authUser.email,
    newPassword,
    oldPassword,
    role: authUser.role,
  });
  if (!apiRes.success) {
    return apiRes;
  }

  const targetEmail = authUser.email.toLowerCase().trim();

  // 2. Update Bosses state + LocalStorage + Firestore
  setBosses((prev) => {
    let found = false;
    const updated = prev.map((b) => {
      if (b.email.toLowerCase().trim() === targetEmail) {
        found = true;
        const u = { ...b, password: newPassword };
        syncBossToDb(u).catch(console.error);
        return u;
      }
      return b;
    });
    if (!found && authUser.role === 'boss') {
      const primaryBoss: AssignedBoss = {
        id: authUser.id || 'exec-primary',
        email: targetEmail,
        name: authUser.name || 'Executive Director',
        password: newPassword,
        assignedAt: new Date().toISOString(),
        assignedBy: 'System Bootstrap',
        isPrimary: true,
      };
      syncBossToDb(primaryBoss).catch(console.error);
      updated.push(primaryBoss);
    }
    localStorage.setItem('office_bosses', JSON.stringify(updated));
    return updated;
  });

  // 3. Update Managers state + LocalStorage + Firestore
  setManagers((prev) => {
    const updated = prev.map((m) => {
      if (m.email.toLowerCase().trim() === targetEmail) {
        const u = { ...m, password: newPassword };
        syncManagerToDb(u).catch(console.error);
        return u;
      }
      return m;
    });
    localStorage.setItem('office_managers', JSON.stringify(updated));
    return updated;
  });

  // 4. Update Employees state + LocalStorage + Firestore
  setEmployees((prev) => {
    const updated = prev.map((emp) => {
      if ((emp.email || '').toLowerCase().trim() === targetEmail || emp.id === authUser.employeeId) {
        const u = { ...emp, password: newPassword };
        syncEmployeeToDb(u).catch(console.error);
        return u;
      }
      return emp;
    });
    localStorage.setItem('office_employees', JSON.stringify(updated));
    return updated;
  });

  if (authUser.role === 'boss') {
    localStorage.setItem('office_executive_password', newPassword);
  }

  return {
    success: true,
    message: 'Your account password has been updated successfully across all system roles!',
  };
};







  /*const handleChangePassword = async (
    newPassword: string,
    oldPassword?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!authUser) {
      return { success: false, message: 'You must be signed in to change password.' };
    }

    if (!oldPassword || oldPassword.trim().length === 0) {
      return { success: false, message: 'You must enter your old password to change your password.' };
    }

    // 1. Call Backend API (Ktor / Express endpoint: /api/auth/change-password)
    const apiRes = await changePasswordViaApi({
      email: authUser.email,
      newPassword,
      oldPassword,
      role: authUser.role,
    });

    if (!apiRes.success) {
      return apiRes;
    }

    // 2. Update local state and persistent storage
    if (authUser.role === 'boss') {
      localStorage.setItem('office_executive_password', newPassword);
      setBosses((prev) => {
        let found = false;
        const updated = prev.map((b) => {
          if (b.email.toLowerCase() === authUser.email.toLowerCase()) {
            found = true;
            const u = { ...b, password: newPassword };
            syncBossToDb(u).catch(console.error);
            return u;
          }
          return b;
        });
        if (!found) {
          const primaryBoss: AssignedBoss = {
            id: authUser.id || 'exec-primary',
            email: authUser.email.toLowerCase(),
            name: authUser.name || 'Executive Director',
            password: newPassword,
            assignedAt: new Date().toISOString(),
            assignedBy: 'System Bootstrap',
            isPrimary: true,
          };
          syncBossToDb(primaryBoss).catch(console.error);
          updated.push(primaryBoss);
        }
        localStorage.setItem('office_bosses', JSON.stringify(updated));
        return updated;
      });
    } else if (authUser.role === 'manager') {
      setManagers((prev) => {
        const updated = prev.map((m) => {
          if (m.email.toLowerCase() === authUser.email.toLowerCase()) {
            const u = { ...m, password: newPassword };
            syncManagerToDb(u).catch(console.error);
            return u;
          }
          return m;
        });
        localStorage.setItem('office_managers', JSON.stringify(updated));
        return updated;
      });
    }

    // Also update in employees list if this user has an employee record
    setEmployees((prev) => {
      const updated = prev.map((emp) => {
        if (emp.email.toLowerCase() === authUser.email.toLowerCase() || emp.id === authUser.employeeId) {
          const u = { ...emp, password: newPassword };
          syncEmployeeToDb(u).catch(console.error);
          return u;
        }
        return emp;
      });
      localStorage.setItem('office_employees', JSON.stringify(updated));
      return updated;
    });

    return {
      success: true,
      message: 'Your account password has been updated successfully!',
    };
  };*/

  // 15. Reset to Defaults (Clean Slate)
  const handleResetToDefaults = () => {
    if (confirm('Clear all attendance, advances, and employee records? Your database will be reset to a clean slate.')) {
      setEmployees([]);
      setAttendances([]);
      setAdvances([]);
      setMessages([]);
      setSelectedEmployeeId('');
      localStorage.removeItem('office_employees');
      localStorage.removeItem('office_attendance');
      localStorage.removeItem('office_advances');
      localStorage.removeItem('office_messages');
      localStorage.removeItem('office_selected_emp');
      clearAllDbData().catch(console.error);
    }
  };

  // Auth Handlers
  const handleLogin = (user: AuthUser) => {
    setAuthUser(user);
    if (user.role === 'employee' && user.employeeId) {
      setSelectedEmployeeId(user.employeeId);
    }
  };

  const handleLogout = async () => {
    try {
      await logOutFirebase();
    } catch {
      // ignore
    }
    setAuthUser(null);
  };

  // 15. Unauthenticated State -> Show Login & Register Portal
  if (!authUser) {
    return (
      <LoginView
        employees={employees}
        managers={managers}
        bosses={bosses}
        onLogin={handleLogin}
        onRegister={handleRegisterEmployee}
      />
    );
  }

  // Active employee context if employee is logged in
  const currentEmployee = employees.find(
    (e) => e.id === (authUser.employeeId || selectedEmployeeId)
  ) || (authUser.role === 'employee' ? undefined : employees[0]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900" id="app-root-layout">
      {/* Visual Navigation Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs" id="app-main-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Logo & Platform Info */}
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl flex items-center justify-center shadow-md text-white ${
              authUser.role === 'boss'
                ? 'bg-amber-600'
                : authUser.role === 'manager'
                ? 'bg-slate-900'
                : 'bg-indigo-600'
            }`}>
              {authUser.role === 'boss' ? (
                <Crown className="w-5 h-5" id="chronospay-brand-icon" />
              ) : (
                <Briefcase className="w-5 h-5" id="chronospay-brand-icon" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-slate-900 text-base leading-tight tracking-tight">
                  ChronosPay
                </h1>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                  authUser.role === 'boss'
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : authUser.role === 'manager'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`} id="user-role-header-pill">
                  {authUser.role === 'boss'
                    ? 'Executive Boss Oversight'
                    : authUser.role === 'manager'
                    ? 'Manager Operations Panel'
                    : 'Employee Workspace'}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase">
                Attendance & Salary Engine
              </p>
            </div>
          </div>

          {/* Header Controls & Sign Out */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end" id="auth-header-controls">
            {(backendApiStatus === 'connected' || isDbLive) && (
  <div
    id="system-status-badge"
    className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold"
    title="System status"
  >
    {/* Backend API Indicator */}
    {backendApiStatus === 'connected' && (
      <div className="flex items-center gap-1" title="API Connected">
        <Server className="w-3 h-3 text-emerald-600" />
        
      </div>
    )}

    {/* Divider (shown only when both are connected) */}
    {backendApiStatus === 'connected' && isDbLive && (
      <span className="text-emerald-300">•</span>
    )}

    {/* Database Indicator */}
    {isDbLive && (
      <div className="flex items-center gap-1" title="Firestore Database Live">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
        
      </div>
    )}
  </div>
)}
            {/* User Profile Button for all users (View profile details & change password) */}
            <button
              type="button"
              id="user-profile-button"
              onClick={() => setIsProfileOpen(true)}
              className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer shadow-2xs group"
              title="View your profile, designation, email, salary rate, and change password"
            >
              <div
                className={`w-6 h-6 rounded-lg flex items-center justify-center text-white text-[10px] font-black shrink-0 ${
                  authUser.role === 'boss'
                    ? 'bg-amber-600'
                    : authUser.role === 'manager'
                    ? 'bg-indigo-600'
                    : 'bg-emerald-600'
                }`}
              >
                {authUser.role === 'boss' ? (
                  <Crown className="w-3.5 h-3.5" />
                ) : authUser.role === 'manager' ? (
                  <Shield className="w-3.5 h-3.5" />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="flex flex-col text-left">
                <span className="text-xs font-bold text-slate-800 group-hover:text-slate-950 truncate max-w-[110px] sm:max-w-[130px]">
                  {authUser.name || 'Profile'}
                </span>
                <span className="text-[10px] text-slate-400 font-semibold leading-none">
                  My Profile
                </span>
              </div>
            </button>

            <button
              type="button"
              id="sign-out-button"
              onClick={handleLogout}
              className="px-3.5 py-2 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-600" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" id="app-main-content">
        <AnimatePresence mode="wait">
          {authUser.role === 'employee' ? (
            <motion.div
              key="employee-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.18 }}
            >
              {/* Employee Introduction Banner */}
              <div className="mb-6 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                    Employee Dashboard
                  </h2>
                  <p className="text-sm text-slate-500 font-medium">
                    Log daily shifts, track worked hours, verify net salary calculations, and file advance requests.
                  </p>
                </div>
              </div>

              {/* Component Workspace */}
              {currentEmployee ? (
                <EmployeeView
                  employees={employees}
                  attendances={attendances}
                  advances={advances}
                  selectedEmployeeId={currentEmployee.id}
                  currentUser={authUser}
                  messages={messages}
                  onSendMessage={handleSendMessage}
                  onMarkMessagesRead={handleMarkMessagesRead}
                  onSelectEmployee={setSelectedEmployeeId}
                  onAddAttendance={handleAddAttendance}
                  onEditAttendance={handleEditAttendance}
                  onDeleteAttendance={handleDeleteAttendance}
                  onAddAdvanceRequest={handleAddAdvanceRequest}
                  onClearWarning={handleClearWarning}
                  onRegisterEmployee={handleRegisterEmployee}
                  onMarkNotificationsRead={handleMarkNotificationsRead}
                  onDismissNotification={handleDismissNotification}
                />
              ) : (
                <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center shadow-xs max-w-lg mx-auto">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
                    <Briefcase className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800">Account Pending Activation</h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Your account registration is currently awaiting verification and pay rate assignment by the Operations Manager. Please check back shortly.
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
              {/* Manager/Boss Introduction Banner 
              <div className="mb-6 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                    {authUser.role === 'boss'
                      ? 'Executive Board Payroll & Operations Audit'
                      : 'Manager Operations & Payroll Panel'}
                  </h2>
                  <p className="text-sm text-slate-500 font-medium">
                    {authUser.role === 'boss'
                      ? 'High-level executive oversight of company payroll liabilities, shift metrics, attendance anomalies, and direct directives to management.'
                      : 'Day-to-day operations and payroll administration: oversee attendance, manage staff rates, approve registrations and advances, and audit monthly payroll.'}
                  </p>
                </div>
                <div className="text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold flex items-center gap-1.5">
                  {authUser.role === 'boss' ? (
                    <>
                      <Crown className="w-3.5 h-3.5 text-amber-600" />
                      <span>Access Level: Executive Chief Executive Officer (CEO)</span>
                    </>
                  ) : (
                    <>
                      <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                      <span>Access Level: Operations Manager</span>
                    </>
                  )}
                </div>
              </div>*/}

              {/* Component Workspace */}
              <AdminView
                employees={employees}
                attendances={attendances}
                advances={advances}
                isBossView={authUser.role === 'boss'}
                currentUser={authUser}
                messages={messages}
                managers={managers}
                bosses={bosses}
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
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* User Profile Modal (Displays Name, Designation, Gmail, Salary Rate & Change Password) */}
      <UserProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        currentUser={authUser}
        employees={employees}
        managers={managers}
        bosses={bosses}
        onChangePassword={handleChangePassword}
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
