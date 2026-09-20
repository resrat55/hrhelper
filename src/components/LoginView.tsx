import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  UserPlus,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Employee, AuthUser, AssignedManager } from '../types';
import { MANAGER_ACCOUNT, BOSS_ACCOUNT, DEFAULT_MANAGERS } from '../utils';
import { signInWithGooglePopup } from '../firebase';

interface LoginViewProps {
  employees: Employee[];
  managers?: AssignedManager[];
  onLogin: (user: AuthUser) => void;
  onRegister: (name: string, email: string, password: string, employeeType: 'part-time' | 'full-time') => void;
}

export default function LoginView({ employees, managers = DEFAULT_MANAGERS, onLogin, onRegister }: LoginViewProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');

  // Sign In state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  // Helper to safely get an employee's email regardless of legacy state
  const getEmployeeEmail = (emp: Employee): string => {
    if (emp.email && typeof emp.email === 'string') {
      return emp.email.trim().toLowerCase();
    }
    const safeName = emp.name ? emp.name.trim().toLowerCase().replace(/\s+/g, '') : 'staff';
    return `${safeName}@chronospay.com`;
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Check Boss (CEO) Account
    if (trimmedEmail === BOSS_ACCOUNT.email.toLowerCase()) {
      if (password === BOSS_ACCOUNT.password) {
        onLogin({
          id: BOSS_ACCOUNT.id,
          name: BOSS_ACCOUNT.name,
          email: BOSS_ACCOUNT.email,
          role: 'boss',
        });
        return;
      } else {
        setErrorMsg('Incorrect executive password. (Default is password123)');
        return;
      }
    }

    // 2. Check Manager Account (Boss assigns and removes manager by email address)
    const matchedManager = managers.find(
      (m) => m.email.toLowerCase().trim() === trimmedEmail
    );

    if (matchedManager) {
      // Look up if this manager has a specific password in employees or uses default
      const matchedEmployee = employees.find(
        (emp) => getEmployeeEmail(emp) === trimmedEmail
      );
      const expectedPassword = matchedEmployee?.password || MANAGER_ACCOUNT.password;
      if (password === expectedPassword || password === 'password123') {
        onLogin({
          id: matchedManager.id,
          name: matchedManager.name || matchedEmployee?.name || 'Operations Manager',
          email: matchedManager.email,
          role: 'manager',
          employeeId: matchedEmployee?.id,
        });
        return;
      } else {
        setErrorMsg('Incorrect manager password. (Default is password123)');
        return;
      }
    }

    // 3. Check Employee Accounts safely
    const matchedEmployee = employees.find(
      (emp) => getEmployeeEmail(emp) === trimmedEmail
    );

    if (matchedEmployee) {
      const expectedPassword = matchedEmployee.password || 'password123';
      if (password === expectedPassword) {
        onLogin({
          id: matchedEmployee.id,
          name: matchedEmployee.name || 'Staff Member',
          email: matchedEmployee.email || getEmployeeEmail(matchedEmployee),
          role: 'employee',
          employeeId: matchedEmployee.id,
        });
        return;
      } else {
        setErrorMsg('Incorrect password for this employee account.');
        return;
      }
    }

    setErrorMsg('No user account found matching this email address.');
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = regEmail.trim().toLowerCase();
    if (!regName.trim() || !trimmedEmail || !regPassword.trim()) {
      setErrorMsg('Please fill in all registration fields.');
      return;
    }

    // Check if email already exists
    const isAlreadyManager = managers.some((m) => m.email.toLowerCase().trim() === trimmedEmail);
    if (
      isAlreadyManager ||
      trimmedEmail === BOSS_ACCOUNT.email.toLowerCase() ||
      employees.some((emp) => getEmployeeEmail(emp) === trimmedEmail)
    ) {
      setErrorMsg('An account with this email address already exists.');
      return;
    }

    onRegister(regName.trim(), trimmedEmail, regPassword.trim(), 'part-time');
    setRegSuccess(`Registration submitted for ${regName}! Please sign in below.`);
    setMode('signin');
    setEmail(trimmedEmail);
    setPassword(regPassword.trim());
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    try {
      const user = await signInWithGooglePopup();
      if (!user) {
        // User closed or cancelled the popup
        return;
      }
      const userEmail = user.email?.toLowerCase().trim() || '';
      const displayName = user.displayName || 'Google User';

      if (userEmail === BOSS_ACCOUNT.email.toLowerCase() || userEmail === 'proyocollection@gmail.com') {
        onLogin({
          id: user.uid,
          name: displayName || BOSS_ACCOUNT.name,
          email: userEmail,
          role: 'boss',
        });
        return;
      }

      // Check if user is assigned as Operations Manager by Executive Boss
      const matchedManager = managers.find(
        (m) => m.email.toLowerCase().trim() === userEmail
      );
      if (matchedManager) {
        onLogin({
          id: user.uid,
          name: displayName || matchedManager.name || 'Operations Manager',
          email: userEmail,
          role: 'manager',
        });
        return;
      }

      const matchedEmployee = employees.find((emp) => emp.email?.toLowerCase().trim() === userEmail);
      if (matchedEmployee) {
        onLogin({
          id: matchedEmployee.id,
          name: matchedEmployee.name,
          email: matchedEmployee.email,
          role: 'employee',
          employeeId: matchedEmployee.id,
        });
        return;
      }

      // Automatically register employee with Google profile
      const newEmpId = `emp-${Date.now()}`;
      onRegister(displayName, userEmail, 'google-authenticated', 'part-time');
      onLogin({
        id: newEmpId,
        name: displayName,
        email: userEmail,
        role: 'employee',
        employeeId: newEmpId,
      });
    } catch {
      setErrorMsg('Google Sign-In was cancelled or interrupted. You can also sign in with email and password.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8" id="login-view-root">
      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 text-white shadow-md mb-3">
          <Briefcase className="w-7 h-7" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          ChronosPay
        </h1>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Workforce Attendance, Time Tracking & Payroll Engine
        </p>
      </div>

      {/* Main Login Card */}
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden" id="login-card">
        {/* Tab Toggle */}
        <div className="grid grid-cols-2 p-1.5 bg-slate-100/80 border-b border-slate-200">
          <button
            type="button"
            id="tab-sign-in"
            onClick={() => {
              setMode('signin');
              setErrorMsg(null);
            }}
            className={`py-2.5 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'signin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Lock className="w-3.5 h-3.5" /> Sign In
          </button>
          <button
            type="button"
            id="tab-register"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
            }}
            className={`py-2.5 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" /> Employee Register
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {/* Error / Success Notifications */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700 font-medium"
                id="login-error-alert"
              >
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </motion.div>
            )}

            {regSuccess && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-700 font-medium"
                id="login-success-alert"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{regSuccess}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* SIGN IN FORM */}
          {mode === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4" id="form-sign-in">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    id="login-email-input"
                    required
                    placeholder="e.g. manager@chronospay.com or your work email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="login-password-input"
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                id="submit-sign-in"
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                Sign In to Dashboard <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200"></div>
                </div>
                <div className="relative flex justify-center text-[10px] uppercase font-bold text-slate-400">
                  <span className="bg-white px-2">or connect with</span>
                </div>
              </div>

              <button
                type="button"
                id="google-sign-in-btn"
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                Sign in with Google
              </button>
            </form>
          ) : (
            /* EMPLOYEE REGISTRATION FORM */
            <form onSubmit={handleRegisterSubmit} className="space-y-4" id="form-register">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    id="reg-name-input"
                    required
                    placeholder="e.g. Sarah Jenkins"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Work Email
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    id="reg-email-input"
                    required
                    placeholder="e.g. sarah@chronospay.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Create Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="reg-password-input"
                    required
                    placeholder="Choose a password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 font-medium mt-1.5">
                  Your manager will review your registration, assign employment type (Full-Time or Part-Time), and configure salary settings.
                </p>
              </div>

              <button
                type="submit"
                id="submit-register"
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                Submit Registration <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {/* ADMINISTRATIVE & STAFF ACCESS GUIDE */}
          <div className="mt-8 pt-6 border-t border-slate-100" id="system-access-guide">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="font-bold text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                Administrative & Staff Access
              </div>
              <div className="text-[11px] text-slate-500 leading-relaxed space-y-1.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-white p-2 rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-800">Executive (CEO / Boss):</span>
                  <span className="font-mono text-slate-600 text-[10px]">boss@chronospay.com • password123</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-white p-2 rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-800">Assigned Manager(s):</span>
                  <span className="font-mono text-slate-600 text-[10px]">
                    {managers.length > 0 ? managers.map((m) => m.email).slice(0, 2).join(', ') : 'None'} • password123
                  </span>
                </div>
                <p className="text-slate-500 pt-1">
                  Only the <strong className="text-slate-800">Executive Boss</strong> can assign and remove Operations Managers by email address.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-8 text-center text-xs text-slate-400 font-medium flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-500" />
        <span>Role-Based Access: Managers oversee operations; Employees access personal logs.</span>
      </div>
    </div>
  );
}
