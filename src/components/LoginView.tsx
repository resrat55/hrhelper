import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase,
  User as UserIcon,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  UserPlus,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Send,
  HelpCircle,
  MailCheck,
  ArrowLeft,
  KeyRound,
  Building2,
  Coins,
} from 'lucide-react';
import { Employee, AuthUser, AssignedManager, AssignedBoss, Company, PlatformAdmin } from '../types';
import { DEFAULT_EXECUTIVE_ACCOUNT, DEFAULT_MANAGERS, INITIAL_BOSSES, DEMO_MANAGER_EMAILS, PRIMARY_PLATFORM_ADMIN_EMAIL } from '../utils';
import {
  signInWithGooglePopup,
  signUpWithFirebaseEmail,
  signInWithFirebaseEmail,
  sendFirebaseEmailVerification,
  reloadFirebaseUser,
  sendFirebasePasswordReset,
  logOutFirebase,
} from '../firebase';
import type { User as FirebaseUser } from 'firebase/auth';

interface LoginViewProps {
  employees: Employee[];
  managers?: AssignedManager[];
  bosses?: AssignedBoss[];
  companies?: Company[];
  platformAdmins?: PlatformAdmin[];
  platformAdminsLoaded?: boolean;
  companiesLoaded?: boolean;
  authNotice?: string | null;
  onClearAuthNotice?: () => void;
  onLogin: (user: AuthUser) => void;
  onRegister: (
    name: string,
    email: string,
    password: string,
    employeeType: 'part-time' | 'full-time',
    companyId?: string,
    companyUserId?: string
  ) => void;
  onOpenCompanyRegister?: () => void;
  onSetPlatformAdminPassword?: (adminId: string, email: string, newPassword: string) => Promise<void>;
  onSetupInitialPlatformAdmin?: (email: string, name: string, password: string, verified?: boolean) => Promise<void>;
}

export default function LoginView({
  employees,
  managers = DEFAULT_MANAGERS,
  bosses = INITIAL_BOSSES,
  companies = [],
  platformAdmins = [],
  platformAdminsLoaded = false,
  companiesLoaded = false,
  authNotice = null,
  onClearAuthNotice,
  onLogin,
  onRegister,
  onOpenCompanyRegister,
  onSetPlatformAdminPassword,
  onSetupInitialPlatformAdmin,
}: LoginViewProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');

  // First-time Platform Admin bootstrap modal (only available when platformAdmins.length === 0)
  const [showInitialAdminSetup, setShowInitialAdminSetup] = useState(false);
  const [initAdminEmail, setInitAdminEmail] = useState('');
  const [initAdminName, setInitAdminName] = useState('Platform Administrator');
  const [initAdminPassword, setInitAdminPassword] = useState('');
  const [initAdminConfirm, setInitAdminConfirm] = useState('');
  const [initAdminError, setInitAdminError] = useState<string | null>(null);
  const [isSettingUpInitAdmin, setIsSettingUpInitAdmin] = useState(false);

  // Sign In state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCompanyUserId, setRegCompanyUserId] = useState('');

  // First-time password setup state for email-added Platform Admins
  const [pendingAdminSetup, setPendingAdminSetup] = useState<PlatformAdmin | null>(null);
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [adminSetupError, setAdminSetupError] = useState<string | null>(null);

  // Forgot password state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [isForgotSubmitting, setIsForgotSubmitting] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Unverified user barrier state
  const [unverifiedAccount, setUnverifiedAccount] = useState<{
    email: string;
    firebaseUser?: FirebaseUser;
    name?: string;
  } | null>(null);
  const [isCheckingVerification, setIsCheckingVerification] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verificationFeedback, setVerificationFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    msg: string;
  } | null>(null);

  // Countdown timer for resend verification cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Automatically close initial admin setup modal if another device registers an admin
  useEffect(() => {
    if (platformAdminsLoaded && platformAdmins.length > 0 && showInitialAdminSetup) {
      setShowInitialAdminSetup(false);
    }
  }, [platformAdminsLoaded, platformAdmins.length, showInitialAdminSetup]);

  // Helper to safely get an employee's email regardless of legacy state
  const getEmployeeEmail = (emp: Employee): string => {
    if (emp.email && typeof emp.email === 'string') {
      return emp.email.trim().toLowerCase();
    }
    const safeName = emp.name ? emp.name.trim().toLowerCase().replace(/\s+/g, '') : 'staff';
    return `${safeName}@company.com`;
  };

  // Helper to resolve matched company from Company User ID typed during employee registration
  const matchedRegCompany = companies.find(
    (c) => c.companyUserId.toUpperCase() === regCompanyUserId.trim().toUpperCase()
  );

  // Check if an email belongs to any active role record in Firestore
  const userExistsInSystem = (targetEmail: string): boolean => {
    const clean = targetEmail.trim().toLowerCase();
    if (!clean) return false;
    return (
      platformAdmins.some((a) => a.email.toLowerCase().trim() === clean) ||
      bosses.some((b) => b.email.toLowerCase().trim() === clean) ||
      managers.some((m) => m.email.toLowerCase().trim() === clean) ||
      employees.some((emp) => getEmployeeEmail(emp) === clean)
    );
  };

  // Check if a company's status allows login
  const checkCompanyAllowed = (companyId?: string): { allowed: boolean; company?: Company; message?: string } => {
    if (!companyId) return { allowed: true };
    const company = companies.find((c) => c.id === companyId);
    if (!company) {
      if (companiesLoaded) {
        return {
          allowed: false,
          message: 'This company no longer exists or has been removed.',
        };
      }
      return { allowed: true };
    }
    if (company.status === 'pending') {
      return {
        allowed: false,
        company,
        message: `"${company.name}" is still pending approval from the Platform Admin. Please try signing in once approved.`,
      };
    }
    if (company.status === 'suspended') {
      return {
        allowed: false,
        company,
        message: `"${company.name}" is currently suspended by the Platform Admin. Please contact support.`,
      };
    }
    return { allowed: true, company };
  };

  // Helper to complete user login and resolve their role
  const completeLogin = (verified: boolean, fbUid?: string) => {
    const trimmedEmail = email.trim().toLowerCase() || unverifiedAccount?.email.toLowerCase() || '';

    // 0. Check registered Platform Admins (no hardcoded primary bypass so primary admin is removable)
    const matchedPlatformAdmin = platformAdmins.find(
      (a) => a.email.toLowerCase().trim() === trimmedEmail
    );
    if (matchedPlatformAdmin) {
      onLogin({
        id: fbUid || matchedPlatformAdmin.id,
        name: matchedPlatformAdmin.name || 'Platform Administrator',
        email: matchedPlatformAdmin.email,
        role: 'platform_admin',
        emailVerified: verified,
      });
      return;
    }

    // 1. Check Company Executive (Boss) Account & Appointed Bosses
    const matchedBoss = bosses.find((b) => b.email.toLowerCase().trim() === trimmedEmail);
    if (matchedBoss) {
      const check = checkCompanyAllowed(matchedBoss.companyId);
      if (!check.allowed) {
        logOutFirebase().catch(() => {});
        setErrorMsg(check.message || 'Company access unavailable.');
        return;
      }
      onLogin({
        id: fbUid || matchedBoss.id,
        name: matchedBoss.name || 'Company Owner',
        email: matchedBoss.email,
        role: 'boss',
        companyId: matchedBoss.companyId,
        companyUserId: matchedBoss.companyUserId || check.company?.companyUserId,
        emailVerified: verified,
      });
      return;
    }

    // 2. Check any appointed Operations Managers
    const matchedManager = managers.find(
      (m) => m.email.toLowerCase().trim() === trimmedEmail
    );
    if (matchedManager) {
      const check = checkCompanyAllowed(matchedManager.companyId);
      if (!check.allowed) {
        logOutFirebase().catch(() => {});
        setErrorMsg(check.message || 'Company access unavailable.');
        return;
      }
      const matchedEmployee = employees.find(
        (emp) => getEmployeeEmail(emp) === trimmedEmail && (!matchedManager.companyId || emp.companyId === matchedManager.companyId)
      );
      onLogin({
        id: fbUid || matchedManager.id,
        name: matchedManager.name || matchedEmployee?.name || 'Operations Manager',
        email: matchedManager.email,
        role: 'manager',
        employeeId: matchedEmployee?.id,
        companyId: matchedManager.companyId || matchedEmployee?.companyId,
        companyUserId: matchedManager.companyUserId || check.company?.companyUserId,
        emailVerified: verified,
      });
      return;
    }

    // 3. Check Employee Accounts safely
    const matchedEmployee = employees.find(
      (emp) => getEmployeeEmail(emp) === trimmedEmail
    );
    if (matchedEmployee) {
      const check = checkCompanyAllowed(matchedEmployee.companyId);
      if (!check.allowed) {
        logOutFirebase().catch(() => {});
        setErrorMsg(check.message || 'Company access unavailable.');
        return;
      }
      onLogin({
        id: fbUid || matchedEmployee.id,
        name: matchedEmployee.name || 'Staff Member',
        email: matchedEmployee.email || getEmployeeEmail(matchedEmployee),
        role: 'employee',
        employeeId: matchedEmployee.id,
        companyId: matchedEmployee.companyId,
        companyUserId: matchedEmployee.companyUserId || check.company?.companyUserId,
        emailVerified: verified,
      });
      return;
    }

    // 4. Orphaned or deleted account — sign out immediately so deleted Auth accounts cannot stay logged in
    logOutFirebase().catch(() => {});
    setErrorMsg('This account has been removed or no longer belongs to any active company.');
  };

  // Sign In submit handler with Firebase Auth and Email Verification check
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    const trimmedEmail = email.trim().toLowerCase();

    // Guard against removed demo accounts
    if (DEMO_MANAGER_EMAILS.has(trimmedEmail)) {
      setErrorMsg('This demo account is deactivated.');
      setIsSubmitting(false);
      return;
    }

    // Check if email belongs to a delegated Platform Admin who may still need to set a password
    const matchedDelegatedAdmin = platformAdmins.find(
      (a) =>
        a.email.toLowerCase().trim() === trimmedEmail &&
        (a.needsPasswordSetup || !a.password)
    );

    // Try Firebase Authentication FIRST so invited users who already set a password via email link sign in directly
    try {
      const fbUser = await signInWithFirebaseEmail(trimmedEmail, password);

      // Immediately reject and sign out deleted/removed accounts before verification checks
      if (!userExistsInSystem(trimmedEmail)) {
        await logOutFirebase().catch(() => {});
        setErrorMsg('This account has been removed or no longer belongs to any active company.');
        setIsSubmitting(false);
        return;
      }

      // Check if email has been verified via Firebase
      if (!fbUser.emailVerified) {
        setIsSubmitting(false);
        setUnverifiedAccount({
          email: trimmedEmail,
          firebaseUser: fbUser,
          name: fbUser.displayName || trimmedEmail.split('@')[0],
        });
        setVerificationFeedback({
          type: 'info',
          msg: `Your email (${trimmedEmail}) is not verified yet. Please check your inbox or click "Resend Verification Email".`,
        });
        return;
      }

      // User email is verified!
      completeLogin(true, fbUser.uid);
      setIsSubmitting(false);
      return;
    } catch (firebaseErr: any) {
      const errCode = firebaseErr?.code || '';
      const errMsg = firebaseErr?.message || '';

      // If invited Platform Admin hasn't completed password setup yet, guide them to set their password
      if (
        matchedDelegatedAdmin &&
        (errCode === 'auth/user-not-found' || errCode === 'auth/invalid-credential' || errCode === 'auth/wrong-password')
      ) {
        setIsSubmitting(false);
        setPendingAdminSetup(matchedDelegatedAdmin);
        setNewAdminPass(password && password.length >= 6 ? password : '');
        setConfirmAdminPass('');
        setAdminSetupError(null);
        return;
      }

      // Check pre-seeded / local accounts if user is not in Firebase Auth yet
      if (errCode === 'auth/user-not-found' || errCode === 'auth/invalid-credential') {
        const matchedPlatformAdmin = platformAdmins.find((a) => a.email.toLowerCase().trim() === trimmedEmail);
        const expectedPlatformPass = matchedPlatformAdmin?.password || '';

        const matchedBoss = bosses.find((b) => b.email.toLowerCase().trim() === trimmedEmail);
        const expectedBossPass = matchedBoss?.password || '';

        const matchedManager = managers.find((m) => m.email.toLowerCase().trim() === trimmedEmail);
        const matchedEmployee = employees.find((emp) => getEmployeeEmail(emp) === trimmedEmail);
        const expectedManagerPass = matchedManager?.password || matchedEmployee?.password || '';
        const expectedEmpPass = matchedEmployee?.password || '';

        const passwordMatchesLocal =
          (matchedPlatformAdmin && expectedPlatformPass && password === expectedPlatformPass) ||
          (matchedBoss && expectedBossPass && password === expectedBossPass) ||
          (matchedManager && expectedManagerPass && password === expectedManagerPass) ||
          (matchedEmployee && expectedEmpPass && password === expectedEmpPass);

        if (passwordMatchesLocal) {
          // Account exists in system records! Automatically provision into Firebase Auth and send verification link
          try {
            const displayName =
              matchedPlatformAdmin?.name ||
              matchedBoss?.name ||
              matchedManager?.name ||
              matchedEmployee?.name ||
              'User';
            const { user: newFbUser } = await signUpWithFirebaseEmail(trimmedEmail, password, displayName);
            setIsSubmitting(false);
            setUnverifiedAccount({
              email: trimmedEmail,
              firebaseUser: newFbUser,
              name: displayName,
            });
            setVerificationFeedback({
              type: 'info',
              msg: `A verification link has been sent to ${trimmedEmail}. Please verify your email before entering.`,
            });
            return;
          } catch (signUpErr: any) {
            if (signUpErr?.code === 'auth/operation-not-allowed') {
              setErrorMsg(
                'Email/Password sign-up is disabled in Firebase Console. Enable it under Authentication > Sign-in method to verify emails, or sign in with Google.'
              );
              setIsSubmitting(false);
              return;
            }
            setErrorMsg('Invalid password. If you registered previously, please verify your password or use "Forgot Password".');
            setIsSubmitting(false);
            return;
          }
        } else {
          setErrorMsg('Invalid email or password. Please verify your credentials or click "Employee Register" to create an account.');
          setIsSubmitting(false);
          return;
        }
      } else if (errCode === 'auth/wrong-password') {
        setErrorMsg('Incorrect password. Please try again or use "Forgot password?" below.');
        setIsSubmitting(false);
        return;
      } else if (errCode === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is disabled in your Firebase console. Please enable Email/Password under Authentication > Sign-in method, or sign in using Google.'
        );
        setIsSubmitting(false);
        return;
      } else if (errCode === 'auth/too-many-requests') {
        setErrorMsg('Too many unsuccessful attempts. Access temporarily locked for security. Please try again later or sign in with Google.');
        setIsSubmitting(false);
        return;
      } else {
        setErrorMsg(errMsg || 'Failed to sign in. Please verify your credentials.');
        setIsSubmitting(false);
        return;
      }
    }
  };

  // First-time password setup handler for delegated Platform Admins (requires verified email)
  const handlePlatformAdminPasswordSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingAdminSetup) return;
    setAdminSetupError(null);

    if (newAdminPass.length < 6) {
      setAdminSetupError('Password must be at least 6 characters long.');
      return;
    }
    if (newAdminPass !== confirmAdminPass) {
      setAdminSetupError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const targetEmail = pendingAdminSetup.email.trim().toLowerCase();
      const targetName = pendingAdminSetup.name || 'Platform Admin';
      let fbUser: FirebaseUser | null = null;
      let emailSent = false;

      try {
        const res = await signUpWithFirebaseEmail(targetEmail, newAdminPass, targetName);
        fbUser = res.user;
        emailSent = res.emailSent;
      } catch (fbErr: any) {
        const code = fbErr?.code || '';
        if (code === 'auth/email-already-in-use') {
          try {
            fbUser = await signInWithFirebaseEmail(targetEmail, newAdminPass);
          } catch {
            setAdminSetupError(
              'This email already exists in authentication with another password. Use "Sign in with Google" or "Forgot Password" to verify ownership.'
            );
            setIsSubmitting(false);
            return;
          }
        } else if (code === 'auth/operation-not-allowed') {
          setAdminSetupError(
            'Email/Password sign-in is disabled in Firebase Console. Enable it to verify your email, or use "Sign in with Google".'
          );
          setIsSubmitting(false);
          return;
        } else {
          setAdminSetupError(fbErr?.message || 'Failed to verify admin email. Please try again.');
          setIsSubmitting(false);
          return;
        }
      }

      if (onSetPlatformAdminPassword) {
        await onSetPlatformAdminPassword(pendingAdminSetup.id, targetEmail, newAdminPass);
      }

      if (fbUser && fbUser.emailVerified) {
        onLogin({
          id: fbUser.uid || pendingAdminSetup.id,
          name: targetName,
          email: targetEmail,
          role: 'platform_admin',
          emailVerified: true,
        });
        return;
      }

      // Send verification link if not sent yet and hold at verification screen
      if (fbUser && !emailSent) {
        try {
          await sendFirebaseEmailVerification(fbUser);
          emailSent = true;
        } catch {
          // handled by UI resend button
        }
      }

      setPendingAdminSetup(null);
      if (fbUser) {
        setEmail(targetEmail);
        setUnverifiedAccount({
          email: targetEmail,
          firebaseUser: fbUser,
          name: targetName,
        });
        setVerificationFeedback({
          type: 'info',
          msg: emailSent
            ? `Password saved! A verification link has been sent to ${targetEmail}. Verify your email to enter.`
            : `Password saved! Please verify ${targetEmail} before signing in.`,
        });
      }
    } catch (err: any) {
      setAdminSetupError(err?.message || 'Failed to save password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Register submit handler with Firebase Auth and instant verification email dispatch
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = regEmail.trim().toLowerCase();
    const trimmedName = regName.trim();
    const trimmedPass = regPassword.trim();
    const trimmedCompanyUid = regCompanyUserId.trim().toUpperCase();

    if (!trimmedName || !trimmedEmail || !trimmedPass || !trimmedCompanyUid) {
      setErrorMsg('Please fill in all registration fields including your Company User ID.');
      return;
    }

    const targetCompany = companies.find(
      (c) => c.companyUserId.toUpperCase() === trimmedCompanyUid
    );
    if (!targetCompany) {
      setErrorMsg(`No company found with User ID "${trimmedCompanyUid}". Please ask your company manager for the exact Company User ID.`);
      return;
    }
    if (targetCompany.status === 'pending') {
      setErrorMsg(`"${targetCompany.name}" is still pending approval from the Platform Admin. Please try again after approval.`);
      return;
    }
    if (targetCompany.status === 'suspended') {
      setErrorMsg(`"${targetCompany.name}" is currently suspended. Registration is disabled.`);
      return;
    }

    if (trimmedPass.length < 6) {
      setErrorMsg('Password must be at least 6 characters long for Firebase security.');
      return;
    }

    if (DEMO_MANAGER_EMAILS.has(trimmedEmail)) {
      setErrorMsg('This demo email is disabled.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Create user in Firebase Authentication & trigger email verification
      const { user: newFbUser, emailSent } = await signUpWithFirebaseEmail(
        trimmedEmail,
        trimmedPass,
        trimmedName
      );

      // 2. Register employee scoped strictly to targetCompany
      onRegister(
        trimmedName,
        trimmedEmail,
        trimmedPass,
        'part-time',
        targetCompany.id,
        targetCompany.companyUserId
      );

      setIsSubmitting(false);

      // 3. Prompt user with the verification barrier
      setUnverifiedAccount({
        email: trimmedEmail,
        firebaseUser: newFbUser,
        name: trimmedName,
      });

      setVerificationFeedback({
        type: 'success',
        msg: emailSent
          ? `Verification email sent to ${trimmedEmail}! Approval request submitted to ${targetCompany.name}.`
          : `Account created for ${trimmedEmail}! Approval request submitted to ${targetCompany.name}.`,
      });
      setResendCooldown(30);
    } catch (firebaseErr: any) {
      setIsSubmitting(false);
      const errCode = firebaseErr?.code || '';
      const errMsg = firebaseErr?.message || '';

      if (errCode === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email address already exists. Please sign in or reset your password.');
      } else if (errCode === 'auth/weak-password') {
        setErrorMsg('Password is too weak. Please use at least 6 characters with mixed letters and numbers.');
      } else if (errCode === 'auth/invalid-email') {
        setErrorMsg('Please enter a valid email address.');
      } else if (errCode === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-up is currently disabled in your Firebase project. Please enable Email/Password under Firebase Console > Authentication > Sign-in method, or use "Sign in with Google".'
        );
      } else {
        setErrorMsg(errMsg || 'Registration failed. Please check your details and try again.');
      }
    }
  };

  // Google Sign-In with Firebase Auth
  const handleGoogleSignIn = async () => {
    if (isGoogleSigningIn) return;
    setIsGoogleSigningIn(true);
    setErrorMsg(null);
    try {
      const user = await signInWithGooglePopup();
      if (!user) {
        setIsGoogleSigningIn(false);
        return;
      }
      const userEmail = user.email?.toLowerCase().trim() || '';
      const displayName = user.displayName || 'Google User';
      const isVerified = user.emailVerified;

      // 0. Check registered Platform Admins (no hardcoded primary bypass)
      const matchedPlatformAdmin = platformAdmins.find(
        (a) => a.email.toLowerCase().trim() === userEmail
      );
      if (matchedPlatformAdmin) {
        onLogin({
          id: user.uid,
          name: displayName || matchedPlatformAdmin.name || 'Platform Administrator',
          email: userEmail,
          role: 'platform_admin',
          emailVerified: isVerified,
        });
        setIsGoogleSigningIn(false);
        return;
      }

      // 1. Check Company Owner / Boss
      const matchedBoss = bosses.find((b) => b.email.toLowerCase().trim() === userEmail);
      if (matchedBoss) {
        const check = checkCompanyAllowed(matchedBoss.companyId);
        if (!check.allowed) {
          setErrorMsg(check.message || 'Company access unavailable.');
          setIsGoogleSigningIn(false);
          return;
        }
        onLogin({
          id: user.uid,
          name: displayName || matchedBoss.name || 'Company Owner',
          email: userEmail,
          role: 'boss',
          companyId: matchedBoss.companyId,
          companyUserId: matchedBoss.companyUserId || check.company?.companyUserId,
          emailVerified: isVerified,
        });
        setIsGoogleSigningIn(false);
        return;
      }

      // 2. Check Operations Manager
      const matchedManager = managers.find(
        (m) => m.email.toLowerCase().trim() === userEmail
      );
      if (matchedManager) {
        const check = checkCompanyAllowed(matchedManager.companyId);
        if (!check.allowed) {
          setErrorMsg(check.message || 'Company access unavailable.');
          setIsGoogleSigningIn(false);
          return;
        }
        onLogin({
          id: user.uid,
          name: displayName || matchedManager.name || 'Operations Manager',
          email: userEmail,
          role: 'manager',
          companyId: matchedManager.companyId,
          companyUserId: matchedManager.companyUserId || check.company?.companyUserId,
          emailVerified: isVerified,
        });
        setIsGoogleSigningIn(false);
        return;
      }

      // 3. Check Employee
      const matchedEmployee = employees.find((emp) => emp.email?.toLowerCase().trim() === userEmail);
      if (matchedEmployee) {
        const check = checkCompanyAllowed(matchedEmployee.companyId);
        if (!check.allowed) {
          setErrorMsg(check.message || 'Company access unavailable.');
          setIsGoogleSigningIn(false);
          return;
        }
        onLogin({
          id: user.uid,
          name: matchedEmployee.name,
          email: matchedEmployee.email,
          role: 'employee',
          employeeId: matchedEmployee.id,
          companyId: matchedEmployee.companyId,
          companyUserId: matchedEmployee.companyUserId || check.company?.companyUserId,
          emailVerified: isVerified,
        });
        setIsGoogleSigningIn(false);
        return;
      }

      // 4. Orphaned/deleted or unregistered Google account — sign out immediately
      await logOutFirebase().catch(() => {});
      setErrorMsg(
        'This account has been removed or is not registered under any active company. Please register under your company using the "Employee Register" tab and your Company User ID, or create a new company below.'
      );
      setIsGoogleSigningIn(false);
    } catch {
      setErrorMsg('Google Sign-In was cancelled or interrupted. You can also sign in with email and password.');
      setIsGoogleSigningIn(false);
    }
  };

  // Re-check email verification status
  const handleCheckVerification = async () => {
    if (!unverifiedAccount) return;
    setIsCheckingVerification(true);
    setVerificationFeedback(null);
    try {
      const reloaded = await reloadFirebaseUser(unverifiedAccount.firebaseUser);
      if (reloaded?.emailVerified) {
        setVerificationFeedback({
          type: 'success',
          msg: 'Email successfully verified! Entering ChronosPay dashboard...',
        });
        setTimeout(() => {
          completeLogin(true, reloaded.uid);
        }, 800);
      } else {
        setVerificationFeedback({
          type: 'error',
          msg: 'Email is not verified yet. Please make sure to click the link inside the Firebase verification email, then click this button again.',
        });
      }
    } catch (err: any) {
      setVerificationFeedback({
        type: 'error',
        msg: err?.message || 'Could not verify status. Please try again.',
      });
    } finally {
      setIsCheckingVerification(false);
    }
  };

  // Resend verification email
  const handleResendVerification = async () => {
    if (resendCooldown > 0 || isResendingEmail || !unverifiedAccount) return;
    setIsResendingEmail(true);
    setVerificationFeedback(null);
    try {
      await sendFirebaseEmailVerification(unverifiedAccount.firebaseUser);
      setVerificationFeedback({
        type: 'success',
        msg: `A fresh verification link has been sent to ${unverifiedAccount.email}! Please check your inbox and spam folder.`,
      });
      setResendCooldown(30);
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        setVerificationFeedback({
          type: 'error',
          msg: 'Too many requests. Please wait a few moments before requesting another link.',
        });
      } else {
        setVerificationFeedback({
          type: 'error',
          msg: err?.message || 'Failed to send verification email. Please try again.',
        });
      }
    } finally {
      setIsResendingEmail(false);
    }
  };

  // Forgot password request
  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setIsForgotSubmitting(true);
    setForgotNotice(null);
    try {
      await sendFirebasePasswordReset(forgotEmail.trim());
      setForgotNotice({
        type: 'success',
        msg: `Password reset link sent to ${forgotEmail.trim()}! Please check your inbox.`,
      });
    } catch (err: any) {
      setForgotNotice({
        type: 'error',
        msg: err?.message || 'Failed to send password reset email. Ensure the email is registered.',
      });
    } finally {
      setIsForgotSubmitting(false);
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

      {/* Main Card */}
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden" id="login-card">
        {authNotice && (
          <div
            className="mx-5 mt-5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start justify-between gap-2.5 text-xs text-amber-900 font-semibold"
            id="login-auth-notice-alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
            {onClearAuthNotice && (
              <button
                type="button"
                onClick={onClearAuthNotice}
                className="text-amber-700 hover:text-amber-900 font-bold text-[11px] shrink-0 cursor-pointer"
                aria-label="Dismiss notice"
              >
                Dismiss
              </button>
            )}
          </div>
        )}
        {/* VIEW 0: FIRST-TIME PASSWORD SETUP FOR EMAIL-ADDED PLATFORM ADMIN */}
        {pendingAdminSetup ? (
          <div className="p-6 sm:p-8" id="platform-admin-setup-screen">
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 shadow-xs mb-3">
                <KeyRound className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Set Your Admin Password
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Your email has been authorized as a Platform Admin. Choose a password to complete setup and sign in.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-5 text-center">
              <span className="text-[11px] font-bold text-slate-500 block">Authorized Email</span>
              <span className="text-xs font-mono font-bold text-slate-900 break-all">{pendingAdminSetup.email}</span>
            </div>

            {adminSetupError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{adminSetupError}</span>
              </div>
            )}

            <form onSubmit={handlePlatformAdminPasswordSetup} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  New Password <span className="text-slate-400 font-normal">(Min 6 chars)</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmAdminPass}
                  onChange={(e) => setConfirmAdminPass(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                {isSubmitting ? 'Saving Password...' : 'Save Password & Enter Admin Portal'}
              </button>
              <button
                type="button"
                onClick={() => setPendingAdminSetup(null)}
                className="w-full py-2 text-slate-500 hover:text-slate-800 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
            </form>
          </div>
        ) : unverifiedAccount ? (
          <div className="p-6 sm:p-8" id="unverified-email-screen">
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 shadow-xs mb-3">
                <MailCheck className="w-7 h-7 animate-pulse" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Email Verification Required
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Google Firebase security requires you to verify your email before accessing your account.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 mb-5 text-center">
              <span className="text-[11px] font-bold text-slate-500 block mb-0.5">Verification sent to:</span>
              <span className="text-xs font-mono font-bold text-slate-900 break-all">{unverifiedAccount.email}</span>
            </div>

            {/* Status alerts */}
            <AnimatePresence>
              {verificationFeedback && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className={`mb-5 p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2.5 ${
                    verificationFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : verificationFeedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-blue-50 border-blue-200 text-blue-800'
                  }`}
                >
                  {verificationFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{verificationFeedback.msg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Step-by-step verification instructions */}
            <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5 mb-6 text-xs text-amber-900 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-amber-600" /> How to verify:
              </div>
              <ol className="list-decimal list-inside text-[11px] text-amber-800 space-y-1">
                <li>Open your email inbox and look for the verification email.</li>
                <li>Check your <strong>Spam or Junk folder</strong> if you don't see it.</li>
                <li>Click the confirmation link in the email.</li>
                <li>Return here and click <strong>"I Have Verified My Email"</strong>.</li>
              </ol>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                id="btn-check-verification"
                disabled={isCheckingVerification}
                onClick={handleCheckVerification}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCheckingVerification ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Checking Verification Status...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> I Have Verified My Email
                  </>
                )}
              </button>

              <button
                type="button"
                id="btn-resend-verification"
                disabled={resendCooldown > 0 || isResendingEmail}
                onClick={handleResendVerification}
                className="w-full py-2.5 bg-white hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {isResendingEmail ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Sending email...
                  </>
                ) : resendCooldown > 0 ? (
                  `Resend link in ${resendCooldown}s`
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" /> Resend Verification Email
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await logOutFirebase();
                  setUnverifiedAccount(null);
                  setVerificationFeedback(null);
                }}
                className="w-full py-2 text-slate-500 hover:text-slate-800 text-xs font-semibold transition flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
            </div>
          </div>
        ) : showForgotPassword ? (
          /* VIEW 2: FORGOT PASSWORD DRAWER */
          <div className="p-6 sm:p-8" id="forgot-password-screen">
            <div className="mb-6">
              <button
                type="button"
                onClick={() => {
                  setShowForgotPassword(false);
                  setForgotNotice(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition mb-3 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
              <h2 className="text-xl font-extrabold text-slate-900">Reset Password</h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Enter your registered email and Google Firebase will send you a password reset link.
              </p>
            </div>

            <AnimatePresence>
              {forgotNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className={`mb-5 p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2.5 ${
                    forgotNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {forgotNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{forgotNotice.msg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Account Email
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    placeholder="e.g. employee@company.com"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isForgotSubmitting}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                {isForgotSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Sending Reset Link...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" /> Send Reset Link
                  </>
                )}
              </button>
            </form>
          </div>
        ) : (
          /* VIEW 3: STANDARD SIGN IN & REGISTRATION FORMS */
          <>
            {/* Tab Toggle */}
            <div className="grid grid-cols-2 p-1.5 bg-slate-100/80 border-b border-slate-200">
              <button
                type="button"
                id="tab-sign-in"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSuccessMsg(null);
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
                  setSuccessMsg(null);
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

                {successMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-700 font-medium"
                    id="login-success-alert"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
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
                        placeholder="e.g. employee@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForgotPassword(true);
                          setForgotEmail(email);
                        }}
                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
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
                    disabled={isSubmitting}
                    className="w-full py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Authenticating...
                      </>
                    ) : (
                      <>
                        Sign In to Dashboard <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>

                  <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200"></div>
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase font-bold text-slate-400">
                      <span className="bg-white px-2">or connect with Google Firebase</span>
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
                    {isGoogleSigningIn ? 'Connecting to Google...' : 'Sign in with Google Firebase'}
                  </button>
                </form>
              ) : (
                /* EMPLOYEE REGISTRATION FORM WITH COMPANY USER ID & EMAIL VERIFICATION */
                <form onSubmit={handleRegisterSubmit} className="space-y-4" id="form-register">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Company User ID
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        id="reg-company-id-input"
                        required
                        placeholder="e.g. AC678-HQ"
                        value={regCompanyUserId}
                        onChange={(e) => setRegCompanyUserId(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                        className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-mono font-bold tracking-wider placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none transition"
                      />
                    </div>
                    {regCompanyUserId.trim().length > 0 && (
                      <div className="mt-1.5">
                        {matchedRegCompany ? (
                          <div
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center justify-between gap-2 ${
                              matchedRegCompany.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            <span className="truncate">{matchedRegCompany.name}</span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <Coins className="w-3 h-3" />
                              {matchedRegCompany.currencyCode}
                              {matchedRegCompany.status !== 'approved' ? ` • ${matchedRegCompany.status}` : ''}
                            </span>
                          </div>
                        ) : (
                          <p className="text-[11px] font-semibold text-rose-600">
                            Company not found. Verify the ID with your manager.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <UserIcon className="w-4 h-4" />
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
                      Create Password <span className="text-slate-400 font-normal">(Min 6 chars)</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="reg-password-input"
                        required
                        minLength={6}
                        placeholder="Choose a password (min 6 chars)"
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
                  </div>

                  

                  <button
                    type="submit"
                    id="submit-register"
                    disabled={isSubmitting}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Creating & Sending Link...
                      </>
                    ) : (
                      <>
                        Submit & Verify Email <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>

      {/* Create / Register Company Action */}
      {onOpenCompanyRegister && (
        <div className="w-full max-w-md mt-4 text-center space-y-2.5">
          <button
            type="button"
            id="btn-open-company-register"
            onClick={onOpenCompanyRegister}
            className="w-full py-3 bg-white hover:bg-indigo-50 text-slate-800 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 rounded-2xl text-xs font-extrabold transition shadow-2xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span>Create / Register a New Company</span>
          </button>

          {/* Fresh Launch: First-Time Platform Admin Setup (ONLY visible after Firestore confirms zero platform admins exist) */}
          {platformAdminsLoaded && platformAdmins.length === 0 && onSetupInitialPlatformAdmin && (
            <button
              type="button"
              id="btn-setup-initial-platform-admin"
              onClick={() => {
                setInitAdminEmail('');
                setInitAdminName('Platform Administrator');
                setInitAdminPassword('');
                setInitAdminConfirm('');
                setInitAdminError(null);
                setShowInitialAdminSetup(true);
              }}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-extrabold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Set Up First Platform Admin</span>
            </button>
          )}
        </div>
      )}

      {/* First-Time Platform Admin Setup Modal */}
      <AnimatePresence>
        {showInitialAdminSetup && platformAdminsLoaded && platformAdmins.length === 0 && onSetupInitialPlatformAdmin && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 sm:p-7 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">Initial Platform Admin</h3>
                    <p className="text-[11px] text-slate-500">Fresh launch setup — no admins exist yet.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInitialAdminSetup(false)}
                  className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {initAdminError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold">
                  {initAdminError}
                </div>
              )}

              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setInitAdminError(null);
                  const trimmedEmail = initAdminEmail.trim().toLowerCase();
                  if (!trimmedEmail || !trimmedEmail.includes('@')) {
                    setInitAdminError('Please enter a valid admin email address.');
                    return;
                  }
                  if (initAdminPassword.length < 6) {
                    setInitAdminError('Password must be at least 6 characters.');
                    return;
                  }
                  if (initAdminPassword !== initAdminConfirm) {
                    setInitAdminError('Passwords do not match.');
                    return;
                  }
                  setIsSettingUpInitAdmin(true);
                  try {
                    const adminDisplayName = initAdminName.trim() || 'Platform Administrator';
                    let fbUser: FirebaseUser | null = null;
                    let emailSent = false;

                    try {
                      const res = await signUpWithFirebaseEmail(trimmedEmail, initAdminPassword, adminDisplayName);
                      fbUser = res.user;
                      emailSent = res.emailSent;
                    } catch (fbErr: any) {
                      const code = fbErr?.code || '';
                      if (code === 'auth/email-already-in-use') {
                        try {
                          fbUser = await signInWithFirebaseEmail(trimmedEmail, initAdminPassword);
                          if (!fbUser.emailVerified) {
                            await sendFirebaseEmailVerification(fbUser).catch(() => {});
                            emailSent = true;
                          }
                        } catch {
                          setInitAdminError(
                            'This email already exists in authentication with a different password. Use "Verify & Set Up with Google" below.'
                          );
                          setIsSettingUpInitAdmin(false);
                          return;
                        }
                      } else if (code === 'auth/operation-not-allowed') {
                        setInitAdminError(
                          'Email/Password sign-up is disabled in Firebase Console. Enable it under Authentication > Sign-in method, or use "Verify & Set Up with Google" below.'
                        );
                        setIsSettingUpInitAdmin(false);
                        return;
                      } else {
                        setInitAdminError(fbErr?.message || 'Could not send verification email.');
                        setIsSettingUpInitAdmin(false);
                        return;
                      }
                    }

                    const isVerified = Boolean(fbUser?.emailVerified);
                    await onSetupInitialPlatformAdmin(trimmedEmail, adminDisplayName, initAdminPassword, isVerified);
                    setShowInitialAdminSetup(false);

                    if (!isVerified && fbUser) {
                      setEmail(trimmedEmail);
                      setUnverifiedAccount({
                        email: trimmedEmail,
                        firebaseUser: fbUser,
                        name: adminDisplayName,
                      });
                      setVerificationFeedback({
                        type: 'info',
                        msg: emailSent
                          ? `Verification link sent to ${trimmedEmail}. Please verify your email before accessing the admin console.`
                          : `Please verify ${trimmedEmail} before accessing the admin console.`,
                      });
                    }
                  } catch (err: any) {
                    setInitAdminError(err?.message || 'Failed to create Platform Admin.');
                  } finally {
                    setIsSettingUpInitAdmin(false);
                  }
                }}
              >
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Admin Email *</label>
                  <input
                    type="email"
                    required
                    value={initAdminEmail}
                    onChange={(e) => setInitAdminEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Display Name</label>
                  <input
                    type="text"
                    value={initAdminName}
                    onChange={(e) => setInitAdminName(e.target.value)}
                    placeholder="Platform Administrator"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={initAdminPassword}
                    onChange={(e) => setInitAdminPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Confirm Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={initAdminConfirm}
                    onChange={(e) => setInitAdminConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-slate-900 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSettingUpInitAdmin}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-xl text-xs font-extrabold cursor-pointer"
                >
                  {isSettingUpInitAdmin ? 'Sending Verification...' : 'Create Admin & Verify Email'}
                </button>
                <button
                  type="button"
                  disabled={isSettingUpInitAdmin}
                  onClick={async () => {
                    setInitAdminError(null);
                    setIsSettingUpInitAdmin(true);
                    try {
                      const gUser = await signInWithGooglePopup();
                      if (!gUser || !gUser.email || !gUser.emailVerified) {
                        setInitAdminError('Google verification was cancelled or email is unverified.');
                        return;
                      }
                      const gName = initAdminName.trim() || gUser.displayName || 'Platform Administrator';
                      const gPass = initAdminPassword.length >= 6 ? initAdminPassword : '';
                      await onSetupInitialPlatformAdmin(gUser.email.toLowerCase(), gName, gPass, true);
                      setShowInitialAdminSetup(false);
                    } catch (err: any) {
                      setInitAdminError(err?.message || 'Failed to set up admin with Google.');
                    } finally {
                      setIsSettingUpInitAdmin(false);
                    }
                  }}
                  className="w-full py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Verify & Set Up with Google
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
