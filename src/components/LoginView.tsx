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
  Crown,
} from 'lucide-react';
import { Employee, AuthUser, AssignedManager, AssignedBoss } from '../types';
import { DEFAULT_EXECUTIVE_ACCOUNT, DEFAULT_MANAGERS, INITIAL_BOSSES, DEMO_MANAGER_EMAILS } from '../utils';
import { signInWithGooglePopup } from '../firebase';

interface LoginViewProps {
  employees: Employee[];
  managers?: AssignedManager[];
  bosses?: AssignedBoss[];
  onLogin: (user: AuthUser) => void;
  onRegister: (name: string, email: string, password: string, employeeType: 'part-time' | 'full-time') => void;
}

export default function LoginView({
  employees,
  managers = DEFAULT_MANAGERS,
  bosses = INITIAL_BOSSES,
  onLogin,
  onRegister
}: LoginViewProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');

  // Sign In state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);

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
    return `${safeName}@company.com`;
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim().toLowerCase();

    // Guard against removed demo accounts
    if (DEMO_MANAGER_EMAILS.has(trimmedEmail)) {
      setErrorMsg('Incorrect password for Executive Director account.');
      return;
    }

    // 1. Check Executive (Boss) Account & Appointed Bosses
    const storedExecutivePass = localStorage.getItem('office_executive_password');
    const matchedBoss = bosses.find((b) => b.email.toLowerCase().trim() === trimmedEmail);

    if (trimmedEmail === DEFAULT_EXECUTIVE_ACCOUNT.email.toLowerCase() || matchedBoss) {
      // Expected password: exact current password. If changed, 'password123' is strictly invalid!
      const expectedPassword = matchedBoss?.password || storedExecutivePass || 'password123';
      if (password === expectedPassword) {
        onLogin({
          id: matchedBoss?.id || DEFAULT_EXECUTIVE_ACCOUNT.id,
          name: matchedBoss?.name || DEFAULT_EXECUTIVE_ACCOUNT.name,
          email: matchedBoss?.email || DEFAULT_EXECUTIVE_ACCOUNT.email,
          role: 'boss',
        });
        return;
      } else {
        setErrorMsg('Incorrect password for Executive Director account.');
        return;
      }
    }

    // 2. Check any appointed Operations Managers
    const matchedManager = managers.find(
      (m) => m.email.toLowerCase().trim() === trimmedEmail
    );

    if (matchedManager) {
      const matchedEmployee = employees.find(
        (emp) => getEmployeeEmail(emp) === trimmedEmail
      );
      // Expected password: exact manager password. If changed, 'password123' is strictly invalid!
      const expectedPassword = matchedManager.password || matchedEmployee?.password || 'password123';
      if (password === expectedPassword) {
        onLogin({
          id: matchedManager.id,
          name: matchedManager.name || matchedEmployee?.name || 'Operations Manager',
          email: matchedManager.email,
          role: 'manager',
          employeeId: matchedEmployee?.id,
        });
        return;
      } else {
        setErrorMsg('Incorrect password for manager account.');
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

    if (DEMO_MANAGER_EMAILS.has(trimmedEmail)) {
      setErrorMsg('This demo email is disabled.');
      return;
    }

    if (trimmedEmail === DEFAULT_EXECUTIVE_ACCOUNT.email.toLowerCase()) {
      localStorage.setItem('office_executive_password', regPassword.trim());
      setRegSuccess(`Executive Director account registered! Please sign in below.`);
      setMode('signin');
      setEmail(trimmedEmail);
      setPassword(regPassword.trim());
      return;
    }

    // Check if email already exists
    const isAlreadyManager = managers.some((m) => m.email.toLowerCase().trim() === trimmedEmail);
    if (
      isAlreadyManager ||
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
    if (isGoogleSigningIn) return;
    setIsGoogleSigningIn(true);
    setErrorMsg(null);
    try {
      const user = await signInWithGooglePopup();
      if (!user) {
        // User closed or cancelled the popup
        setIsGoogleSigningIn(false);
        return;
      }
      const userEmail = user.email?.toLowerCase().trim() || '';
      const displayName = user.displayName || 'Google User';

      const matchedBoss = bosses.find((b) => b.email.toLowerCase().trim() === userEmail);
      if (userEmail === DEFAULT_EXECUTIVE_ACCOUNT.email.toLowerCase() || matchedBoss) {
        onLogin({
          id: user.uid,
          name: displayName || matchedBoss?.name || DEFAULT_EXECUTIVE_ACCOUNT.name,
          email: userEmail,
          role: 'boss',
        });
        setIsGoogleSigningIn(false);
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
        setIsGoogleSigningIn(false);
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
        setIsGoogleSigningIn(false);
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
      setIsGoogleSigningIn(false);
    } catch {
      setErrorMsg('Google Sign-In was cancelled or interrupted. You can also sign in with email and password.');
      setIsGoogleSigningIn(false);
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
                    placeholder="e.g. your.email@company.com or proyocollection@gmail.com"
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
                disabled={isGoogleSigningIn}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 bg-white hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition flex items-center justify-center gap-2.5 cursor-pointer"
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
                {isGoogleSigningIn ? 'Connecting to Google...' : 'Sign in with Google'}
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
                    placeholder="e.g. sarah@company.com"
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
