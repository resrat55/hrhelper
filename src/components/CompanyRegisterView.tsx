import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  FileText,
  Lock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Coins,
  User,
  KeyRound,
  Copy,
  Check,
  ShieldCheck,
  Eye,
  EyeOff,
  RefreshCw,
  Send,
  MailCheck,
} from 'lucide-react';
import { Company } from '../types';
import {
  CALLING_CODE_OPTIONS,
  detectCountryCurrencyFromPhone,
  getCountryByCode,
  combinePhoneWithCountryCode,
  WORLD_CURRENCIES,
  DEFAULT_CURRENCY,
  generateCompanyIdPrefix,
  sanitizeCompanyIdSuffix,
  buildFullCompanyUserId,
  getCurrencyByCode,
} from '../utils/companyUtils';
import {
  signUpWithFirebaseEmail,
  signInWithFirebaseEmail,
  sendFirebaseEmailVerification,
  refreshVerifiedAuthSession,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  consumeGoogleRedirectResult,
  isAndroidWebView,
  isInIframe,
  logOutFirebase,
} from '../firebase';

const COMPANY_REG_DRAFT_KEY = 'chronospay_company_reg_draft';

interface CompanyRegisterViewProps {
  existingCompanies: Company[];
  onCreateCompany: (
    company: Omit<Company, 'id' | 'createdAt' | 'status'>,
    ownerPassword: string
  ) => Promise<Company>;
  onBackToLogin: () => void;
}

export default function CompanyRegisterView({
  existingCompanies,
  onCreateCompany,
  onBackToLogin,
}: CompanyRegisterViewProps) {
  const [name, setName] = useState('');
  const [selectedCountryCode, setSelectedCountryCode] = useState('US');
  const [localPhone, setLocalPhone] = useState('');
  const [email, setEmail] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [customSuffix, setCustomSuffix] = useState('');

  // Currency state (synced automatically from selected phone country code)
  const [currencyCode, setCurrencyCode] = useState<string>(DEFAULT_CURRENCY.code);
  const [userManuallyPickedCurrency, setUserManuallyPickedCurrency] = useState(false);

  // Real Firebase Auth Email Verification state
  const [verificationStatus, setVerificationStatus] = useState<'idle' | 'sent' | 'verified'>('idle');
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [verifiedAuthUid, setVerifiedAuthUid] = useState<string | null>(null);
  const [emailVerifiedAt, setEmailVerifiedAt] = useState<string | null>(null);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCompany, setCreatedCompany] = useState<Company | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();
  const isEmailVerifiedForCurrent =
    verificationStatus === 'verified' &&
    Boolean(verifiedEmail) &&
    verifiedEmail === normalizedEmail &&
    Boolean(verifiedAuthUid);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // If the user edits the email away from the verified/pending address, invalidate verification immediately
  useEffect(() => {
    if (verificationStatus !== 'idle' && verifiedEmail && normalizedEmail !== verifiedEmail) {
      setVerificationStatus('idle');
      setVerifiedEmail(null);
      setVerifiedAuthUid(null);
      setEmailVerifiedAt(null);
      setVerificationNotice(null);
      setVerificationError(null);
    }
  }, [normalizedEmail, verificationStatus, verifiedEmail]);

  const selectedCountryInfo = useMemo(
    () => getCountryByCode(selectedCountryCode),
    [selectedCountryCode]
  );

  const officialNumber = useMemo(
    () => combinePhoneWithCountryCode(selectedCountryInfo.callingCode, localPhone),
    [selectedCountryInfo.callingCode, localPhone]
  );

  useEffect(() => {
    if (!userManuallyPickedCurrency) {
      setCurrencyCode(selectedCountryInfo.currencyCode);
    }
  }, [selectedCountryInfo, userManuallyPickedCurrency]);

  const handleLocalPhoneChange = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const matched = detectCountryCurrencyFromPhone(trimmed);
      if (matched) {
        setSelectedCountryCode(matched.countryCode);
        const normalized = trimmed.startsWith('00') ? `+${trimmed.slice(2)}` : trimmed;
        const stripped = normalized.replace(/[\s\-().]/g, '').slice(matched.callingCode.length);
        setLocalPhone(stripped);
        if (!userManuallyPickedCurrency) {
          setCurrencyCode(matched.currencyCode);
        }
        return;
      }
    }
    setLocalPhone(rawValue);
  };

  const selectedCurrency = useMemo(
    () => getCurrencyByCode(currencyCode),
    [currencyCode]
  );

  // Locked, auto-generated first part of Company User ID
  const companyIdPrefix = useMemo(
    () => generateCompanyIdPrefix(name, officialNumber),
    [name, officialNumber]
  );

  const fullCompanyUserId = useMemo(
    () => buildFullCompanyUserId(companyIdPrefix, customSuffix),
    [companyIdPrefix, customSuffix]
  );

  const isDuplicateUserId = useMemo(() => {
    if (!fullCompanyUserId) return false;
    return existingCompanies.some(
      (c) => c.companyUserId.toUpperCase() === fullCompanyUserId.toUpperCase()
    );
  }, [existingCompanies, fullCompanyUserId]);

  const handleCopyId = async (idText: string) => {
    try {
      await navigator.clipboard.writeText(idText);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const markVerified = (addr: string, uid: string) => {
    const clean = addr.trim().toLowerCase();
    setEmail(clean);
    setVerifiedEmail(clean);
    setVerifiedAuthUid(uid);
    setEmailVerifiedAt(new Date().toISOString());
    setVerificationStatus('verified');
    setVerificationError(null);
    setVerificationNotice(`Email "${clean}" verified. You can now submit your company.`);
    setError(null);
  };

  const handleResetVerification = async () => {
    setVerificationStatus('idle');
    setVerifiedEmail(null);
    setVerifiedAuthUid(null);
    setEmailVerifiedAt(null);
    setVerificationNotice(null);
    setVerificationError(null);
    setResendCooldown(0);
    await logOutFirebase().catch(() => {});
  };

  const handleSendVerificationEmail = async () => {
    setError(null);
    setVerificationError(null);
    setVerificationNotice(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedOwner = ownerName.trim();

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setVerificationError('Enter a valid Official Email address first.');
      return;
    }
    if (ownerPassword.length < 6) {
      setVerificationError('Enter a password (minimum 6 characters) before sending the verification link.');
      return;
    }
    if (ownerPassword !== confirmPassword) {
      setVerificationError('Password and Confirm Password must match before verifying.');
      return;
    }

    setVerificationBusy(true);
    try {
      const { user, emailSent } = await signUpWithFirebaseEmail(
        trimmedEmail,
        ownerPassword,
        trimmedOwner || undefined
      );

      if (user.emailVerified) {
        await user.getIdToken(true);
        markVerified(user.email || trimmedEmail, user.uid);
        return;
      }

      if (!emailSent) {
        setVerificationError(
          'Could not send the verification email. Please try again in a moment or verify with Google.'
        );
        return;
      }

      setVerifiedEmail(trimmedEmail);
      setVerificationStatus('sent');
      setResendCooldown(60);
      setVerificationNotice(
        `Verification link sent to ${trimmedEmail}. Open your inbox (check spam/junk), click the link, then press "I've Verified My Email".`
      );
    } catch (fbErr: any) {
      const code = fbErr?.code || '';
      if (code === 'auth/email-already-in-use') {
        // Account already exists — sign in to check status or resend verification
        try {
          const existingUser = await signInWithFirebaseEmail(trimmedEmail, ownerPassword);
          if (existingUser.emailVerified) {
            await existingUser.getIdToken(true);
            markVerified(existingUser.email || trimmedEmail, existingUser.uid);
            return;
          }
          await sendFirebaseEmailVerification(existingUser);
          setVerifiedEmail(trimmedEmail);
          setVerificationStatus('sent');
          setResendCooldown(60);
          setVerificationNotice(
            `Verification link resent to ${trimmedEmail}. Click the link in your email, then press "I've Verified My Email".`
          );
        } catch (signInErr: any) {
          const siCode = signInErr?.code || '';
          if (siCode === 'auth/wrong-password' || siCode === 'auth/invalid-credential') {
            setVerificationError(
              'This email is already registered with a different password. Enter that existing password or click "Verify with Google".'
            );
          } else {
            setVerificationError(
              signInErr?.message || 'Unable to send verification email for this account.'
            );
          }
        }
      } else if (code === 'auth/operation-not-allowed') {
        setVerificationError(
          'Email/Password sign-up is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password). Enable it there or click "Verify with Google" below.'
        );
      } else if (code === 'auth/invalid-email') {
        setVerificationError('Please enter a valid email address.');
      } else if (code === 'auth/too-many-requests') {
        setVerificationError('Too many requests. Please wait a minute before requesting another link.');
      } else {
        setVerificationError(
          fbErr?.message || 'Failed to send verification email. Try again or verify with Google.'
        );
      }
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0 || !verifiedEmail) return;
    setVerificationError(null);
    setVerificationBusy(true);
    try {
      await sendFirebaseEmailVerification();
      setResendCooldown(60);
      setVerificationNotice(`Verification link resent to ${verifiedEmail}. Please check your inbox and spam folder.`);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/too-many-requests') {
        setVerificationError('Too many verification emails sent. Please wait a few minutes before trying again.');
      } else {
        setVerificationError(err?.message || 'Could not resend verification email. Try signing in again.');
      }
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    const targetEmail = verifiedEmail || normalizedEmail;
    if (!targetEmail) return;
    setVerificationError(null);
    setVerificationBusy(true);
    try {
      const { verified, user } = await refreshVerifiedAuthSession(targetEmail);
      if (verified && user) {
        markVerified(user.email || targetEmail, user.uid);
      } else if (!user) {
        setVerificationError('Your verification session expired. Please send a new verification link.');
        setVerificationStatus('idle');
      } else {
        setVerificationError(
          'Email is not verified yet. Click the link inside your verification email first, then check again.'
        );
      }
    } catch (err: any) {
      setVerificationError(err?.message || 'Could not check verification status. Please try again.');
    } finally {
      setVerificationBusy(false);
    }
  };

  // Restore non-password draft and consume Google verification redirect result on mount
  useEffect(() => {
    let active = true;
    try {
      const rawDraft = localStorage.getItem(COMPANY_REG_DRAFT_KEY);
      if (rawDraft) {
        const draft = JSON.parse(rawDraft);
        if (draft.name) setName(draft.name);
        if (draft.selectedCountryCode) setSelectedCountryCode(draft.selectedCountryCode);
        if (draft.localPhone) setLocalPhone(draft.localPhone);
        if (draft.email) setEmail(draft.email);
        if (draft.ownerName) setOwnerName(draft.ownerName);
        if (draft.address) setAddress(draft.address);
        if (draft.description) setDescription(draft.description);
        if (draft.customSuffix) setCustomSuffix(draft.customSuffix);
        if (draft.currencyCode) {
          setCurrencyCode(draft.currencyCode);
          setUserManuallyPickedCurrency(Boolean(draft.userManuallyPickedCurrency));
        }
      }
    } catch {
      // ignore corrupted draft
    }

    (async () => {
      try {
        const res = await consumeGoogleRedirectResult('company_register');
        if (!active) return;
        if (res.status === 'success' && res.user) {
          localStorage.removeItem(COMPANY_REG_DRAFT_KEY);
          if (!res.user.email || !res.user.emailVerified) {
            setVerificationError('Your Google account does not have a verified email address.');
            await logOutFirebase().catch(() => {});
            return;
          }
          await res.user.getIdToken(true);
          if (res.user.displayName) {
            setOwnerName((prev) => prev.trim() ? prev : res.user!.displayName || '');
          }
          markVerified(res.user.email, res.user.uid);
        } else if (res.status === 'error' || res.status === 'empty') {
          localStorage.removeItem(COMPANY_REG_DRAFT_KEY);
          setVerificationError(
            res.message || 'Google verification could not complete inside this app browser.'
          );
        }
      } catch (err: any) {
        if (!active) return;
        localStorage.removeItem(COMPANY_REG_DRAFT_KEY);
        setVerificationError(err?.message || 'Google email verification failed. Please try again.');
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleVerifyWithGoogle = async (forceRedirect = false) => {
    setError(null);
    setVerificationError(null);
    setVerificationNotice(null);
    setVerificationBusy(true);
    try {
      if (forceRedirect) {
        try {
          localStorage.setItem(
            COMPANY_REG_DRAFT_KEY,
            JSON.stringify({
              name,
              selectedCountryCode,
              localPhone,
              email,
              ownerName,
              address,
              description,
              customSuffix,
              currencyCode,
              userManuallyPickedCurrency,
            })
          );
        } catch {
          // ignore storage errors
        }
        await signInWithGoogleRedirect('company_register');
        return;
      }
      const user = await signInWithGooglePopup();
      if (!user) {
        setVerificationError('Google verification was cancelled or blocked. Please try again.');
        return;
      }
      if (!user.email || !user.emailVerified) {
        setVerificationError('Your Google account does not have a verified email address.');
        await logOutFirebase().catch(() => {});
        return;
      }
      await user.getIdToken(true);
      if (!ownerName.trim() && user.displayName) {
        setOwnerName(user.displayName);
      }
      markVerified(user.email, user.uid);
    } catch (err: any) {
      setVerificationError(err?.message || 'Google email verification failed. Please try again.');
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedNumber = officialNumber.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedOwner = ownerName.trim();
    const trimmedAddress = address.trim();
    const trimmedDesc = description.trim();
    const phoneDigits = trimmedNumber.replace(/\D/g, '');

    if (!trimmedName) {
      setError('Please enter your company or organization name.');
      return;
    }
    if (phoneDigits.length < 6) {
      setError('Please enter a valid official mobile number including country code (e.g. +8801712345678 or +15551234567).');
      return;
    }
    if (!companyIdPrefix || companyIdPrefix.length < 4) {
      setError('Company name and at least 3 phone digits are required to generate the locked Company User ID prefix.');
      return;
    }
    if (isDuplicateUserId) {
      setError(`Company User ID "${fullCompanyUserId}" is already taken. Please customize the second part to make it unique.`);
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid official company / owner email address.');
      return;
    }
    if (!isEmailVerifiedForCurrent) {
      setError('Please verify your Official Email address before submitting your company.');
      return;
    }
    if (!trimmedOwner) {
      setError('Please enter the company owner name.');
      return;
    }
    if (ownerPassword.length < 6) {
      setError('Owner password must be at least 6 characters long.');
      return;
    }
    if (ownerPassword !== confirmPassword) {
      setError('Owner password and confirmation do not match.');
      return;
    }
    if (!trimmedAddress) {
      setError('Please provide the company address.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Confirm live Firebase Auth session & refresh JWT before writing to Firestore
      const { verified, user } = await refreshVerifiedAuthSession(trimmedEmail);
      if (!verified || !user) {
        setVerificationStatus('idle');
        setVerifiedEmail(null);
        setVerifiedAuthUid(null);
        setEmailVerifiedAt(null);
        setError('Your email verification session expired. Please verify your Official Email again.');
        return;
      }

      const cleanSuffix = sanitizeCompanyIdSuffix(customSuffix);
      const verifiedTimestamp = emailVerifiedAt || new Date().toISOString();
      const created = await onCreateCompany(
        {
          companyUserId: fullCompanyUserId,
          companyIdPrefix,
          companyIdSuffix: cleanSuffix,
          name: trimmedName,
          officialNumber: trimmedNumber,
          email: trimmedEmail,
          address: trimmedAddress,
          description: trimmedDesc,
          country: selectedCountryInfo.country,
          currencyCode: selectedCurrency.code,
          currencySymbol: selectedCurrency.symbol,
          ownerEmail: trimmedEmail,
          ownerName: trimmedOwner,
          ownerEmailVerified: true,
          emailVerifiedAt: verifiedTimestamp,
          ownerAuthUid: user.uid,
        },
        ownerPassword
      );

      // Sign out the registration session cleanly so pending owners wait for admin approval
      await logOutFirebase().catch(() => {});
      setCreatedCompany(created);
    } catch (err: any) {
      setError(err?.message || 'Failed to register company. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdCompany) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-xl p-8 text-center"
        >
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Company Submitted for Approval
          </h2>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">
            <span className="font-bold text-slate-800">{createdCompany.name}</span> has been registered with verified email{' '}
            <span className="font-semibold text-emerald-700">{createdCompany.ownerEmail}</span> and is awaiting approval from the Platform Admin. Once approved, you and your team can sign in normally with email and password.
          </p>

          <div className="mt-6 bg-slate-900 rounded-2xl p-5 text-white text-left space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Your Company User ID
                </p>
                <p className="text-2xl font-black tracking-wider font-mono text-white mt-0.5">
                  {createdCompany.companyUserId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyId(createdCompany.companyUserId)}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                {copiedId ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </div>
            <div className="pt-3 border-t border-slate-700/80 grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Currency</span>
                <span className="font-bold text-slate-100">
                  {createdCompany.currencySymbol} {createdCompany.currencyCode}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Email</span>
                <span className="font-bold text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Status</span>
                <span className="font-bold text-amber-300">Pending Approval</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-500 mt-4">
            Share <span className="font-mono font-bold text-slate-800">{createdCompany.companyUserId}</span> with your employees so they can register under your company.
          </p>

          <button
            type="button"
            onClick={onBackToLogin}
            className="mt-6 w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Sign In</span>
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 flex flex-col items-center">
      <div className="w-full max-w-2xl">
        {/* Back button */}
        <button
          type="button"
          onClick={() => {
            logOutFirebase().catch(() => {});
            onBackToLogin();
          }}
          className="mb-5 inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 px-3.5 py-2 rounded-xl transition cursor-pointer shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sign In</span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden"
        >
          {/* Header */}
          <div className="bg-slate-900 text-white p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-md shrink-0">
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  Create Your Company Workspace
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  Isolated attendance & payroll environment with verified owner email setup.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            {error && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Section 1: Company Identity */}
            <div className="space-y-4">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                Company Information
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Company Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Acme Corp"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Official Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-stretch rounded-xl border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100 transition overflow-hidden">
                    <select
                      aria-label="Phone country code"
                      value={selectedCountryCode}
                      onChange={(e) => {
                        setSelectedCountryCode(e.target.value);
                        setUserManuallyPickedCurrency(false);
                      }}
                      className="max-w-[116px] shrink-0 pl-2.5 pr-1.5 py-2.5 bg-slate-100/90 border-r border-slate-200 text-xs font-bold text-slate-800 outline-none cursor-pointer"
                    >
                      {CALLING_CODE_OPTIONS.map((opt) => (
                        <option key={opt.countryCode} value={opt.countryCode}>
                          {opt.countryCode} {opt.callingCode}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1 min-w-0">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        value={localPhone}
                        onChange={(e) => handleLocalPhoneChange(e.target.value)}
                        placeholder="1712345678"
                        className="w-full pl-8 pr-3 py-2.5 bg-transparent text-sm font-medium outline-none"
                        required
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Select country code — payroll currency updates automatically.
                  </p>
                </div>
              </div>

              {/* Payroll Currency */}
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-1.5">
                <label className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-indigo-600" />
                  Payroll Currency <span className="text-rose-500">*</span>
                </label>
                <select
                  value={currencyCode}
                  onChange={(e) => {
                    setCurrencyCode(e.target.value);
                    setUserManuallyPickedCurrency(true);
                  }}
                  className="w-full px-3 py-2.5 bg-white border border-indigo-200/80 rounded-xl text-sm font-bold text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition cursor-pointer"
                >
                  {WORLD_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Company User ID Builder (Locked First Part + Customizable Second Part) */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-white space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Company User ID
                    </h3>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Part 1 is locked (1st letter of 1-word name, or 1st letters of 2 words + last 3 digits of phone). Customize Part 2 only.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Locked Prefix */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-400" />
                      Part 1 — Auto Prefix (Locked)
                    </label>
                    <input
                      type="text"
                      value={companyIdPrefix || '—'}
                      readOnly
                      disabled
                      aria-readonly="true"
                      className="w-full px-3 py-2.5 bg-slate-800 border border-slate-600 rounded-xl text-base font-mono font-black tracking-widest text-amber-300 cursor-not-allowed select-all"
                    />
                  </div>

                  {/* Customizable Suffix */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300">
                      Part 2 — Custom Suffix (Optional)
                    </label>
                    <input
                      type="text"
                      value={customSuffix}
                      onChange={(e) => setCustomSuffix(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16))}
                      placeholder="e.g. HQ or 2026"
                      className="w-full px-3 py-2.5 bg-white text-slate-900 border border-slate-300 rounded-xl text-base font-mono font-bold tracking-wider focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30 outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-700/80">
                  <div className="text-xs">
                    <span className="text-slate-400 font-semibold mr-2">Full Company User ID:</span>
                    <span className="font-mono font-black text-lg tracking-wider text-white">
                      {fullCompanyUserId || 'Enter name & phone'}
                    </span>
                  </div>
                  {fullCompanyUserId && (
                    isDuplicateUserId ? (
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        Already taken — change Part 2
                      </span>
                    ) : companyIdPrefix.length >= 4 ? (
                      <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        Available
                      </span>
                    ) : null
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Official Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, city, postal code, country"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Description
                </label>
                <div className="relative">
                  <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Brief description of your company or organization..."
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Owner Account & Required Email Verification */}
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Owner / Executive Account
                </h2>
                {isEmailVerifiedForCurrent && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Email Verified
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Owner Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Full name"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Official Email <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      readOnly={isEmailVerifiedForCurrent}
                      placeholder="owner@company.com"
                      className={`w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm font-medium outline-none transition ${
                        isEmailVerifiedForCurrent
                          ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 cursor-not-allowed'
                          : 'bg-slate-50 border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
                      }`}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition"
                      required
                      minLength={6}
                    />
                  </div>
                </div>
              </div>

              {/* Mandatory Email Verification Card */}
              <div
                className={`p-4 rounded-2xl border space-y-3 transition ${
                  isEmailVerifiedForCurrent
                    ? 'bg-emerald-50 border-emerald-200'
                    : verificationStatus === 'sent'
                    ? 'bg-indigo-50/80 border-indigo-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {isEmailVerifiedForCurrent ? (
                      <MailCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Mail className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p
                        className={`text-xs font-extrabold ${
                          isEmailVerifiedForCurrent
                            ? 'text-emerald-900'
                            : verificationStatus === 'sent'
                            ? 'text-indigo-950'
                            : 'text-amber-950'
                        }`}
                      >
                        {isEmailVerifiedForCurrent
                          ? 'Official Email Verified'
                          : verificationStatus === 'sent'
                          ? 'Check Your Inbox to Verify'
                          : 'Email Verification Required'}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 leading-relaxed ${
                          isEmailVerifiedForCurrent
                            ? 'text-emerald-800'
                            : verificationStatus === 'sent'
                            ? 'text-indigo-800'
                            : 'text-amber-800'
                        }`}
                      >
                        {isEmailVerifiedForCurrent
                          ? `Verified as ${verifiedEmail}. You can now complete company registration.`
                          : verificationStatus === 'sent'
                          ? `Click the verification link sent to ${verifiedEmail}, then click "I've Verified My Email".`
                          : 'You must verify ownership of your Official Email before creating a new company workspace.'}
                      </p>
                    </div>
                  </div>

                  {verificationStatus !== 'idle' && (
                    <button
                      type="button"
                      onClick={handleResetVerification}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 underline shrink-0 cursor-pointer"
                    >
                      Change Email
                    </button>
                  )}
                </div>

                {verificationError && (
                  <div className="p-2.5 bg-white/90 border border-rose-200 rounded-xl text-rose-700 text-[11px] font-bold flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{verificationError}</span>
                  </div>
                )}

                {verificationNotice && !verificationError && verificationStatus !== 'verified' && (
                  <div className="p-2.5 bg-white/80 border border-indigo-200 rounded-xl text-indigo-900 text-[11px] font-semibold">
                    {verificationNotice}
                  </div>
                )}

                {!isEmailVerifiedForCurrent && verificationStatus === 'idle' && (
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      id="btn-send-company-verification"
                      onClick={handleSendVerificationEmail}
                      disabled={verificationBusy}
                      className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{verificationBusy ? 'Sending...' : 'Send Verification Link'}</span>
                    </button>

                    <button
                      type="button"
                      id="btn-verify-company-google"
                      onClick={() => handleVerifyWithGoogle(false)}
                      disabled={verificationBusy}
                      className="flex-1 py-2.5 px-4 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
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
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.63z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                      <span>Verify with Google</span>
                    </button>
                  </div>
                )}

                {!isEmailVerifiedForCurrent && verificationStatus === 'idle' && !isInIframe() && isAndroidWebView() && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                    <p className="font-bold">Using the Android app?</p>
                    <p className="mt-0.5 text-amber-800">
                      Embedded app browsers block Google popups and cross-site redirects. Use{' '}
                      <span className="font-bold">Send Verification Link</span> above, or open in Chrome to verify with Google.
                    </p>
                  </div>
                )}

                {!isEmailVerifiedForCurrent && verificationStatus === 'idle' && !isInIframe() && (
                  <div className="text-right">
                    <button
                      type="button"
                      disabled={verificationBusy}
                      onClick={() => handleVerifyWithGoogle(true)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      Try Google redirect verification
                    </button>
                  </div>
                )}

                {!isEmailVerifiedForCurrent && verificationStatus === 'sent' && (
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      id="btn-check-company-verification"
                      onClick={handleCheckEmailVerified}
                      disabled={verificationBusy}
                      className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${verificationBusy ? 'animate-spin' : ''}`} />
                      <span>{verificationBusy ? 'Checking...' : "I've Verified My Email"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={verificationBusy || resendCooldown > 0}
                      className="py-2.5 px-4 bg-white hover:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend Email'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="submit"
                disabled={isSubmitting || isDuplicateUserId || !isEmailVerifiedForCurrent}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-sm rounded-xl transition shadow-md cursor-pointer flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <span>Submitting Company...</span>
                ) : (
                  <>
                    <Building2 className="w-4 h-4" />
                    <span>Submit Company for Approval</span>
                  </>
                )}
              </button>
              {!isEmailVerifiedForCurrent && (
                <p className="text-center text-[11px] font-semibold text-amber-700">
                  Complete email verification above to enable company creation.
                </p>
              )}
            </div>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
