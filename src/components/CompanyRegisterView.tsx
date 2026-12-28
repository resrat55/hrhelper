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
import { signUpWithFirebaseEmail } from '../firebase';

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

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCompany, setCreatedCompany] = useState<Company | null>(null);
  const [copiedId, setCopiedId] = useState(false);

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
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid official company / owner email address.');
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
      // Attempt Firebase Auth registration (gracefully ignores if already exists or disabled)
      try {
        await signUpWithFirebaseEmail(trimmedEmail, ownerPassword, trimmedOwner);
      } catch (fbErr: any) {
        const code = fbErr?.code || '';
        if (code === 'auth/email-already-in-use') {
          // Owner may already have a Firebase Auth account; continue creating company profile
          console.info('Owner email already exists in auth provider, linking company record.');
        } else {
          console.warn('Auth provisioning notice during company registration:', fbErr?.message || fbErr);
        }
      }

      const cleanSuffix = sanitizeCompanyIdSuffix(customSuffix);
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
        },
        ownerPassword
      );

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
            <span className="font-bold text-slate-800">{createdCompany.name}</span> has been registered and is awaiting approval from the Platform Admin. Once approved, you and your team can sign in normally with email and password.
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
            <div className="pt-3 border-t border-slate-700/80 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Currency</span>
                <span className="font-bold text-slate-100">
                  {createdCompany.currencySymbol} {createdCompany.currencyCode}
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
          onClick={onBackToLogin}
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
                  Isolated attendance & payroll environment with country-code currency setup.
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

            {/* Section 2: Owner Account */}
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Owner / Executive Account
              </h2>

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
                      placeholder="owner@company.com"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition"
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
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isDuplicateUserId}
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
          </form>
        </motion.div>
      </div>
    </div>
  );
}
