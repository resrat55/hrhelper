import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Shield,
  Crown,
  Mail,
  DollarSign,
  Briefcase,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  Lock,
  MailCheck,
  RefreshCw,
  Coffee,
  Sun,
  Moon,
  Building2,
  Phone,
  MapPin,
  FileText,
  Globe,
  Coins,
  Pencil,
  Plus,
  Trash2,
  Save,
} from 'lucide-react';
import { AuthUser, Employee, AssignedManager, AssignedBoss, Company } from '../types';
import { WORLD_CURRENCIES, CALLING_CODE_OPTIONS, getCurrencyByCode } from '../utils/companyUtils';
import {
  sendFirebaseEmailVerification,
  reloadFirebaseUser,
  requestPasswordResetLink,
} from '../firebase';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  employees: Employee[];
  managers: AssignedManager[];
  bosses: AssignedBoss[];
  company?: Company;
  currencySymbol?: string;
  currencyCode?: string;
  onResetPassword?: (
    email: string
  ) => Promise<{ success: boolean; message: string }>;
  onChangePassword?: (
    newPassword: string,
    oldPassword?: string
  ) => Promise<{ success: boolean; message: string }>;
  onUpdateCompany?: (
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
  ) => Promise<void>;
}

export default function UserProfileModal({
  isOpen,
  onClose,
  currentUser,
  employees,
  managers,
  bosses,
  company,
  currencySymbol,
  currencyCode,
  onResetPassword,
  onChangePassword,
  onUpdateCompany,
}: UserProfileModalProps) {
  const sym = currencySymbol || company?.currencySymbol || '$';
  const codeLabel = currencyCode || company?.currencyCode || 'USD';
  // Break config toggle state for part-time employees
  const [showBreakConfig, setShowBreakConfig] = useState(false);

  // Reset password states
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [resetErrorMsg, setResetErrorMsg] = useState<string | null>(null);
  const [resetCooldown, setResetCooldown] = useState(0);

  // Company & Owner Profile editing state (Boss only)
  const [isEditingCompany, setIsEditingCompany] = useState(false);
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editOfficialNumber, setEditOfficialNumber] = useState('');
  const [editAdditionalNumbers, setEditAdditionalNumbers] = useState<string[]>([]);
  const [newExtraNumber, setNewExtraNumber] = useState('');
  const [editCompanyEmail, setEditCompanyEmail] = useState('');
  const [editCompanyAddress, setEditCompanyAddress] = useState('');
  const [editCompanyDescription, setEditCompanyDescription] = useState('');
  const [editCompanyCountry, setEditCompanyCountry] = useState('');
  const [editCurrencyCode, setEditCurrencyCode] = useState('USD');
  const [isSavingCompany, setIsSavingCompany] = useState(false);
  const [companySaveMsg, setCompanySaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen && company && currentUser) {
      setEditOwnerName(currentUser.name || '');
      setEditCompanyName(company.name || '');
      setEditOfficialNumber(company.officialNumber || '');
      setEditAdditionalNumbers(Array.isArray(company.additionalNumbers) ? [...company.additionalNumbers] : []);
      setNewExtraNumber('');
      setEditCompanyEmail(company.email || '');
      setEditCompanyAddress(company.address || '');
      setEditCompanyDescription(company.description || '');
      setEditCompanyCountry(company.country || '');
      setEditCurrencyCode(company.currencyCode || 'USD');
      setCompanySaveMsg(null);
      setIsEditingCompany(false);
    }
  }, [isOpen, company, currentUser]);

  // Countdown timer for resending reset password email
  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = setInterval(() => {
      setResetCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resetCooldown]);

  if (!isOpen || !currentUser) return null;

  // Resolve matching details
  const trimmedEmail = currentUser.email.toLowerCase().trim();

  const matchedEmployee = employees.find(
    (e) =>
      (e.id && e.id === currentUser.employeeId) ||
      (e.email && e.email.toLowerCase().trim() === trimmedEmail)
  );

  const matchedManager = managers.find(
    (m) => m.email.toLowerCase().trim() === trimmedEmail
  );

  const matchedBoss = bosses.find(
    (b) => b.email.toLowerCase().trim() === trimmedEmail
  );

  // Compute designation & salary rates using company's active currency
  let designation = 'Staff Member';
  let department = company ? `${company.name}` : 'Operations';
  let employmentType = 'Standard Staff';
  let salaryDisplay = {
    model: 'Hourly Rate',
    primaryRate: `${sym}25.00 / hour`,
    monthlyBase: '',
    dailyRate: '',
    overtimeRate: `${sym}30.00 / hour`,
    nightBonus: `+${sym}40.00 / shift`,
    dutyHours: 'Flexible / As Logged',
    daysOff: 'N/A',
  };

  if (currentUser.role === 'platform_admin') {
    designation = 'Platform Administrator';
    department = 'Multi-Company Administration';
    employmentType = 'Platform Control';
    salaryDisplay = {
      model: 'Platform Role',
      primaryRate: 'Company Metadata Only',
      monthlyBase: '—',
      dailyRate: '—',
      overtimeRate: '—',
      nightBonus: 'No access to internal payroll',
      dutyHours: 'Platform Management',
      daysOff: 'N/A',
    };
  } else if (currentUser.role === 'boss') {
    designation = 'Company Owner & Director';
    department = company ? `${company.name} (${company.companyUserId})` : 'Executive Board & Governance';
    employmentType = 'Executive Leadership';
    salaryDisplay = {
      model: `Company Currency: ${codeLabel} (${sym})`,
      primaryRate: 'Executive Owner Account',
      monthlyBase: '—',
      dailyRate: '—',
      overtimeRate: 'Executive Oversight',
      nightBonus: 'Full Company Audit Authority',
      dutyHours: 'Full Workspace Oversight',
      daysOff: 'Executive Discretion',
    };
  } else if (currentUser.role === 'manager') {
    designation = 'Operations Manager';
    department = company ? `${company.name} (${company.companyUserId})` : 'Workforce & Shift Operations';
    employmentType = 'Operations Administration';
    if (matchedEmployee && matchedEmployee.employeeType === 'full-time') {
      const fixed = matchedEmployee.fixedSalary || 0;
      salaryDisplay = {
        model: 'Full-Time Salaried Management',
        primaryRate: `${sym}${fixed.toLocaleString()} / month`,
        monthlyBase: `${sym}${fixed.toLocaleString()}`,
        dailyRate: `~${sym}${Math.round(fixed / 26).toLocaleString()} / day`,
        overtimeRate: `${sym}${matchedEmployee.hourlyRate || 0} / hour`,
        nightBonus: `+${sym}${matchedEmployee.nightBonus || 0} / shift`,
        dutyHours: `${matchedEmployee.dutyStartTime || '09:00'} - ${matchedEmployee.dutyEndTime || '18:00'}`,
        daysOff: matchedEmployee.daysOff?.join(', ') || 'Saturday, Sunday',
      };
    } else {
      salaryDisplay = {
        model: `Operations Manager (${codeLabel})`,
        primaryRate: matchedEmployee ? `${sym}${matchedEmployee.hourlyRate || 0} / hour` : 'Assigned by Owner',
        monthlyBase: '—',
        dailyRate: '—',
        overtimeRate: matchedEmployee ? `${sym}${matchedEmployee.hourlyRate || 0} / hour` : '—',
        nightBonus: matchedEmployee ? `+${sym}${matchedEmployee.nightBonus || 0} / shift` : '—',
        dutyHours: '09:00 - 18:00 Standard',
        daysOff: 'Saturday, Sunday',
      };
    }
  } else {
    // Regular Employee
    if (matchedEmployee) {
      if (matchedEmployee.employeeType === 'full-time') {
        designation = matchedEmployee.designation?.trim() || 'Full-Time Staff Specialist';
        department = company ? `${company.name} (${company.companyUserId})` : 'Operations & Shift Delivery';
        employmentType = 'Full-Time Salaried';
        const fixed = matchedEmployee.fixedSalary || 0;
        salaryDisplay = {
          model: 'Full-Time Fixed Monthly Salary',
          primaryRate: `${sym}${fixed.toLocaleString()} / month`,
          monthlyBase: `${sym}${fixed.toLocaleString()}`,
          dailyRate: `~${sym}${Math.round(fixed / 26).toLocaleString()} / day`,
          overtimeRate: `${sym}${matchedEmployee.hourlyRate || 0} / hour`,
          nightBonus: `+${sym}${matchedEmployee.nightBonus || 0} / shift`,
          dutyHours: `${matchedEmployee.dutyStartTime || '09:00'} - ${matchedEmployee.dutyEndTime || '18:00'}`,
          daysOff: matchedEmployee.daysOff?.join(', ') || 'Saturday, Sunday',
        };
      } else {
        designation = matchedEmployee.designation?.trim() || 'Part-Time Office Staff';
        department = company ? `${company.name} (${company.companyUserId})` : 'Shift Operations';
        employmentType = 'Part-Time Hourly';
        salaryDisplay = {
          model: 'Part-Time Hourly Rate',
          primaryRate: `${sym}${matchedEmployee.hourlyRate || 0} / hour`,
          monthlyBase: 'Logged Hours Dependent',
          dailyRate: 'Per Shift Duration',
          overtimeRate: `${sym}${matchedEmployee.hourlyRate || 0} / hour`,
          nightBonus: `+${sym}${matchedEmployee.nightBonus || 0} / shift`,
          dutyHours: `${matchedEmployee.dutyStartTime || '09:00'} - ${matchedEmployee.dutyEndTime || '18:00'} (For OT Only)`,
          daysOff: matchedEmployee.daysOff?.join(', ') || 'None scheduled',
        };
      }
    }
  }

  // Handle reset password dispatch via email link for ANY user
  const handleSendResetPassword = async () => {
    if (isSendingReset || resetCooldown > 0 || !currentUser) return;
    setIsSendingReset(true);
    setResetErrorMsg(null);
    setResetSuccessMsg(null);

    try {
      let res: { success: boolean; message: string };
      if (onResetPassword) {
        res = await onResetPassword(currentUser.email);
      } else {
        res = await requestPasswordResetLink(currentUser.email, currentUser.name);
      }

      if (res.success) {
        setResetSuccessMsg(
          res.message || `Password reset link sent to ${currentUser.email}! Please check your email inbox.`
        );
        setResetCooldown(60);
      } else {
        setResetErrorMsg(res.message || 'Failed to dispatch password reset link.');
      }
    } catch (err: any) {
      setResetErrorMsg(err?.message || 'Error occurred while sending password reset email.');
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleAddAdditionalNumber = () => {
    const cleaned = newExtraNumber.trim().slice(0, 40);
    if (!cleaned) return;
    if (cleaned === editOfficialNumber.trim() || editAdditionalNumbers.includes(cleaned)) {
      setCompanySaveMsg({ type: 'error', text: 'This phone number is already listed.' });
      return;
    }
    if (editAdditionalNumbers.length >= 10) {
      setCompanySaveMsg({ type: 'error', text: 'Maximum 10 additional phone numbers allowed.' });
      return;
    }
    setCompanySaveMsg(null);
    setEditAdditionalNumbers((prev) => [...prev, cleaned]);
    setNewExtraNumber('');
  };

  const handleSaveCompanyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !onUpdateCompany) return;
    setCompanySaveMsg(null);

    const pendingExtra = newExtraNumber.trim().slice(0, 40);
    const mergedExtras = pendingExtra
      ? Array.from(new Set([...editAdditionalNumbers, pendingExtra]))
      : editAdditionalNumbers;

    setIsSavingCompany(true);
    try {
      const currency = getCurrencyByCode(editCurrencyCode);
      await onUpdateCompany(company.id, {
        name: editCompanyName,
        officialNumber: editOfficialNumber,
        additionalNumbers: mergedExtras,
        email: editCompanyEmail,
        address: editCompanyAddress,
        description: editCompanyDescription,
        country: editCompanyCountry,
        currencyCode: currency.code,
        currencySymbol: currency.symbol,
        ownerDisplayName: editOwnerName,
      });
      setEditAdditionalNumbers(
        mergedExtras.filter((n) => n.trim() && n.trim() !== editOfficialNumber.trim())
      );
      setNewExtraNumber('');
      setIsEditingCompany(false);
      setCompanySaveMsg({
        type: 'success',
        text: 'Company details and owner profile updated. Platform Admin view now reflects these changes.',
      });
    } catch (err: any) {
      setCompanySaveMsg({
        type: 'error',
        text: err?.message || 'Failed to save company profile updates.',
      });
    } finally {
      setIsSavingCompany(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
      id="user-profile-modal-backdrop"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150"
        id="user-profile-modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 sm:p-6 relative">
          <button
            type="button"
            id="close-profile-modal-btn"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            title="Close Profile"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-4">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 ${
                currentUser.role === 'boss'
                  ? 'bg-gradient-to-tr from-amber-600 to-amber-400 border-2 border-amber-300/40'
                  : currentUser.role === 'manager'
                  ? 'bg-gradient-to-tr from-indigo-600 to-indigo-400 border-2 border-indigo-300/40'
                  : 'bg-gradient-to-tr from-emerald-600 to-emerald-400 border-2 border-emerald-300/40'
              }`}
            >
              {currentUser.role === 'boss' ? (
                <Crown className="w-7 h-7 text-amber-100" />
              ) : currentUser.role === 'manager' ? (
                <Shield className="w-7 h-7 text-indigo-100" />
              ) : (
                <User className="w-7 h-7 text-emerald-100" />
              )}
            </div>

            <div className="min-w-0 pr-8">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                  {currentUser.name || 'User Profile'}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                    currentUser.role === 'boss'
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                      : currentUser.role === 'manager'
                      ? 'bg-indigo-400/20 text-indigo-300 border border-indigo-400/30'
                      : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                  }`}
                >
                  {currentUser.role === 'boss'
                    ? 'Executive Boss'
                    : currentUser.role === 'manager'
                    ? 'Manager'
                    : 'Staff'}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <p className="text-xs text-slate-300 font-medium truncate flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {currentUser.email}
                </p>
                {currentUser.emailVerified !== false ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Firebase Email Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    <AlertCircle className="w-3 h-3 text-amber-400" /> Unverified
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Information Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Full Name */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                <User className="w-3.5 h-3.5 text-slate-500" />
                <span>Full Name</span>
              </div>
              <p className="text-sm font-bold text-slate-800 mt-1 truncate">
                {currentUser.name || 'N/A'}
              </p>
            </div>

            {/* Designation */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                <span>Designation</span>
              </div>
              <p className="text-sm font-bold text-slate-800 mt-1 truncate">
                {designation}
              </p>
            </div>

            {/* Gmail / Email */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>Gmail / Email</span>
              </div>
              <p className="text-sm font-bold text-slate-800 mt-1 truncate">
                {currentUser.email}
              </p>
            </div>

            {/* Employment Type */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Employment Type</span>
              </div>
              <p className="text-sm font-bold text-slate-800 mt-1 truncate">
                {employmentType}
              </p>
            </div>
          </div>

          {/* Company Information & Contact Numbers Editor (Company Owners / Bosses Only) */}
          {currentUser.role === 'boss' && company && (
            <div
              className="p-4 sm:p-5 rounded-2xl bg-amber-50/50 border border-amber-200 shadow-2xs space-y-4"
              id="owner-company-profile-section"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-amber-200/70 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 tracking-tight truncate">
                      Company Information & Owners
                    </h3>
                    <p className="text-[11px] text-amber-800 font-medium font-mono">
                      ID: {company.companyUserId} (Prefix Locked)
                    </p>
                  </div>
                </div>
                {onUpdateCompany && !isEditingCompany && (
                  <button
                    type="button"
                    id="edit-company-profile-btn"
                    onClick={() => {
                      setCompanySaveMsg(null);
                      setEditOwnerName(currentUser.name || '');
                      setEditCompanyName(company.name || '');
                      setEditOfficialNumber(company.officialNumber || '');
                      setEditAdditionalNumbers(Array.isArray(company.additionalNumbers) ? [...company.additionalNumbers] : []);
                      setNewExtraNumber('');
                      setEditCompanyEmail(company.email || '');
                      setEditCompanyAddress(company.address || '');
                      setEditCompanyDescription(company.description || '');
                      setEditCompanyCountry(company.country || '');
                      setEditCurrencyCode(company.currencyCode || 'USD');
                      setIsEditingCompany(true);
                    }}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Info</span>
                  </button>
                )}
              </div>

              {companySaveMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 border ${
                    companySaveMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {companySaveMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <span>{companySaveMsg.text}</span>
                </div>
              )}

              {isEditingCompany ? (
                <form onSubmit={handleSaveCompanyProfile} className="space-y-3" id="edit-company-profile-form">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Your Owner Name
                      </label>
                      <input
                        type="text"
                        value={editOwnerName}
                        onChange={(e) => setEditOwnerName(e.target.value)}
                        maxLength={100}
                        placeholder="Owner display name"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Company Name *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={editCompanyName}
                        onChange={(e) => setEditCompanyName(e.target.value)}
                        placeholder="Company name"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Primary Official Number *
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={40}
                        value={editOfficialNumber}
                        onChange={(e) => setEditOfficialNumber(e.target.value)}
                        placeholder="+1 555 123 4567"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Official Company Email *
                      </label>
                      <input
                        type="email"
                        required
                        maxLength={120}
                        value={editCompanyEmail}
                        onChange={(e) => setEditCompanyEmail(e.target.value)}
                        placeholder="contact@company.com"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Country
                      </label>
                      <select
                        value={editCompanyCountry}
                        onChange={(e) => setEditCompanyCountry(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                      >
                        <option value={editCompanyCountry || ''}>{editCompanyCountry || 'Select country'}</option>
                        {CALLING_CODE_OPTIONS.map((opt) => (
                          <option key={opt.countryCode} value={opt.country}>
                            {opt.country} ({opt.callingCode})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Currency
                      </label>
                      <select
                        value={editCurrencyCode}
                        onChange={(e) => setEditCurrencyCode(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                      >
                        {WORLD_CURRENCIES.map((cur) => (
                          <option key={cur.code} value={cur.code}>
                            {cur.code} ({cur.symbol}) — {cur.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Additional Phone Numbers */}
                  <div className="p-3 bg-white rounded-xl border border-amber-200 space-y-2">
                    <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-amber-600" />
                      <span>Additional Phone Numbers ({editAdditionalNumbers.length}/10)</span>
                    </label>
                    {editAdditionalNumbers.length > 0 && (
                      <div className="space-y-1.5">
                        {editAdditionalNumbers.map((num, idx) => (
                          <div key={`${num}-${idx}`} className="flex items-center gap-2">
                            <input
                              type="tel"
                              maxLength={40}
                              value={num}
                              onChange={(e) => {
                                const updated = [...editAdditionalNumbers];
                                updated[idx] = e.target.value;
                                setEditAdditionalNumbers(updated);
                              }}
                              className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:bg-white focus:border-amber-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditAdditionalNumbers((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title="Remove phone number"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="tel"
                        maxLength={40}
                        value={newExtraNumber}
                        onChange={(e) => setNewExtraNumber(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddAdditionalNumber();
                          }
                        }}
                        placeholder="Add another phone number..."
                        className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:bg-white focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddAdditionalNumber}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Company Address
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={editCompanyAddress}
                      onChange={(e) => setEditCompanyAddress(e.target.value)}
                      placeholder="Full office address"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Company Description
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={editCompanyDescription}
                      onChange={(e) => setEditCompanyDescription(e.target.value)}
                      placeholder="Short company description..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingCompany(false);
                        setCompanySaveMsg(null);
                      }}
                      className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingCompany}
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingCompany ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Company Name</span>
                      <span className="font-bold text-slate-800 break-words">{company.name}</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Official Email</span>
                      <span className="font-bold text-slate-800 break-all">{company.email}</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100 sm:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mb-1">
                        <Phone className="w-3 h-3 text-amber-600" /> Contact Numbers
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-bold">
                          {company.officialNumber} (Primary)
                        </span>
                        {(company.additionalNumbers || []).map((num, idx) => (
                          <span
                            key={`${num}-${idx}`}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 font-mono text-[11px] font-semibold"
                          >
                            {num}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <Globe className="w-3 h-3 text-slate-400" /> Country
                      </span>
                      <span className="font-bold text-slate-800">{company.country || '—'}</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <Coins className="w-3 h-3 text-slate-400" /> Currency
                      </span>
                      <span className="font-bold text-slate-800">{company.currencyCode} ({company.currencySymbol})</span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100 sm:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" /> Address
                      </span>
                      <span className="font-bold text-slate-800 break-words">{company.address || '—'}</span>
                    </div>
                    {company.description && (
                      <div className="p-2.5 bg-white rounded-xl border border-amber-100 sm:col-span-2">
                        <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                          <FileText className="w-3 h-3 text-slate-400" /> Description
                        </span>
                        <span className="font-medium text-slate-700 break-words">{company.description}</span>
                      </div>
                    )}
                    <div className="p-2.5 bg-white rounded-xl border border-amber-100 sm:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mb-1">
                        <Crown className="w-3 h-3 text-amber-500" /> Active Owners ({bosses.length})
                      </span>
                      <div className="space-y-1">
                        {bosses.map((b) => (
                          <div key={b.id} className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
                            <span className="font-bold text-slate-800">{b.name || 'Company Owner'}</span>
                            <span className="font-mono text-slate-600 break-all">{b.email}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Salary Rate & Compensation Details (Hidden for boss and managers) */}
          {currentUser.role !== 'boss' && currentUser.role !== 'manager' && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-slate-50 border border-emerald-200/80 shadow-2xs">
              <div className="flex items-center justify-between gap-2 border-b border-emerald-200/60 pb-3 mb-3.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 tracking-tight">
                      Salary Rate & Compensation
                    </h3>
                    <p className="text-[11px] text-emerald-800 font-medium">
                      {salaryDisplay.model}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-base sm:text-lg font-black text-emerald-700 tracking-tight">
                    {salaryDisplay.primaryRate}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {salaryDisplay.monthlyBase && (
                  <div className="p-2.5 rounded-lg bg-white/80 border border-emerald-100">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                      Monthly Base
                    </span>
                    <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">
                      {salaryDisplay.monthlyBase}
                    </span>
                  </div>
                )}

                {salaryDisplay.dailyRate && (
                  <div className="p-2.5 rounded-lg bg-white/80 border border-emerald-100">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                      Daily Base Rate
                    </span>
                    <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">
                      {salaryDisplay.dailyRate}
                    </span>
                  </div>
                )}

                <div className="p-2.5 rounded-lg bg-white/80 border border-emerald-100">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Overtime Rate
                  </span>
                  <span className="font-extrabold text-slate-800 text-xs mt-0.5 block">
                    {salaryDisplay.overtimeRate}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-white/80 border border-emerald-100">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Night Shift Bonus
                  </span>
                  <span className="font-extrabold text-emerald-700 text-xs mt-0.5 block">
                    {salaryDisplay.nightBonus}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-white/80 border border-emerald-100">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Duty Schedule
                  </span>
                  <span className="font-extrabold text-slate-800 text-xs mt-0.5 block truncate">
                    {salaryDisplay.dutyHours}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-white/80 border border-emerald-100">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Weekly Days Off
                  </span>
                  <span className="font-extrabold text-slate-800 text-xs mt-0.5 block truncate">
                    {salaryDisplay.daysOff}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Part-Time Shift & Break Time Configuration with Coffee Mug Button */}
          {matchedEmployee && matchedEmployee.employeeType === 'part-time' && (
            <div
              className="p-4 sm:p-5 rounded-2xl bg-indigo-50/70 border border-indigo-200 shadow-2xs space-y-3"
              id="profile-break-config-section"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <Coffee className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <span>Part-Time Shift & Break Time Configuration</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Assigned {matchedEmployee.assignedShiftType || 'Day'} Shift · {Math.floor((matchedEmployee.breakTimeMinutes ?? 60) / 60)}h {(matchedEmployee.breakTimeMinutes ?? 60) % 60}m break ·{' '}
                      {matchedEmployee.breakMode === 'manual_checkbox' ? 'Fixed Hours + Checkbox' : 'Auto Break Window'}
                    </p>
                  </div>
                </div>

                {/* Button with only the breaktime logo (coffee mug) to open/toggle full settings */}
                <button
                  type="button"
                  id="profile-toggle-breaktime-btn"
                  onClick={() => setShowBreakConfig(!showBreakConfig)}
                  title={showBreakConfig ? 'Hide break time & shift settings' : 'Open break time & shift settings'}
                  className={`p-2 rounded-xl border transition flex items-center justify-center cursor-pointer shadow-2xs shrink-0 ${
                    showBreakConfig
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white hover:bg-slate-100 text-indigo-600 border-indigo-200'
                  }`}
                >
                  <Coffee className="w-4 h-4" />
                </button>
              </div>

              {/* Collapsible / Expandable Full Breaktime & Shift Settings */}
              {showBreakConfig && (
                <div className="pt-2 border-t border-indigo-100 space-y-3 animate-in fade-in-50 duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-white border border-indigo-100 space-y-1 sm:col-span-2">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Active Break Time Method
                      </span>
                      <span className="font-extrabold text-indigo-700 text-xs block">
                        {matchedEmployee.breakMode === 'manual_checkbox'
                          ? 'Fixed Hours + Employee Checkbox'
                          : 'Auto Break Window (Running)'}
                      </span>
                      <p className="text-[10px] text-slate-500">
                        {matchedEmployee.breakMode === 'manual_checkbox'
                          ? 'A break checkbox appears when logging, editing, or checking out of attendance. It defaults to your most common selection from previous shifts (or checked initially) and can be toggled for each shift.'
                          : 'Break hours are deducted automatically when your shift covers the scheduled break window.'}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-indigo-100 space-y-1">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Manager-Assigned Shift
                      </span>
                      <span className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                        {(matchedEmployee.assignedShiftType || 'Day') === 'Day' ? (
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-purple-600" />
                        )}
                        {matchedEmployee.assignedShiftType || 'Day'} Shift
                      </span>
                      <p className="text-[10px] text-slate-500">
                        {matchedEmployee.breakMode === 'manual_checkbox'
                          ? 'Assigned working shift configured by your manager.'
                          : 'Break deduction is applied exclusively when logging this shift type.'}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-indigo-100 space-y-1">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Configured Break Duration
                      </span>
                      <span className="font-extrabold text-indigo-700 text-xs block">
                        {Math.floor((matchedEmployee.breakTimeMinutes ?? 60) / 60)}h{' '}
                        {(matchedEmployee.breakTimeMinutes ?? 60) % 60}m ({matchedEmployee.breakTimeMinutes ?? 60} min)
                      </span>
                      <p className="text-[10px] text-slate-500">
                        Default 1 hr; customized by Manager upon approval or rate review.
                      </p>
                    </div>

                    <div className={`p-3 rounded-xl bg-white border border-indigo-100 space-y-1 ${matchedEmployee.breakMode === 'manual_checkbox' ? 'sm:col-span-2' : ''}`}>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        Scheduled Shift Window
                      </span>
                      <span className="font-extrabold text-slate-800 text-xs font-mono block">
                        {matchedEmployee.dutyStartTime || '09:00'} – {matchedEmployee.dutyEndTime || '18:00'}
                      </span>
                      <p className="text-[10px] text-slate-500">
                        {matchedEmployee.breakMode === 'manual_checkbox'
                          ? 'Your scheduled working shift window configured by your manager.'
                          : 'Working across set shift or day & night (e.g. 1 PM to 3 AM) counts break.'}
                      </p>
                    </div>

                    {matchedEmployee.breakMode !== 'manual_checkbox' && (
                      <div className="p-3 rounded-xl bg-white border border-indigo-100 space-y-1">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                          Break Period Window
                        </span>
                        <span className="font-extrabold text-slate-800 text-xs font-mono block">
                          {matchedEmployee.breakStartTime || '12:00'} – {matchedEmployee.breakEndTime || '14:00'}
                        </span>
                        <p className="text-[10px] text-slate-500">
                          Leaving early before noon window (e.g. 1 PM) skips break deduction.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Account Security & Password Reset Section (Universal for all users) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200" id="profile-reset-password-section">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <KeyRound className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                    <span>Reset Password</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      Email Link
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Send a password reset link to your registered email for any user role
                  </p>
                </div>
              </div>

              <button
                type="button"
                id="profile-send-reset-password-btn"
                disabled={isSendingReset || resetCooldown > 0}
                onClick={handleSendResetPassword}
                className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                {isSendingReset ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                    <span>Sending Reset Link...</span>
                  </>
                ) : resetCooldown > 0 ? (
                  <>
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Resend in {resetCooldown}s</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5 text-amber-400" />
                    <span>Send Password Reset Link</span>
                  </>
                )}
              </button>
            </div>

            {/* Email link details & explanation */}
            <div className="mt-3.5 pt-3.5 border-t border-slate-200">
              <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-700">
                  <MailCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Password set link will be sent to: <strong className="text-slate-900 font-mono">{currentUser.email}</strong>
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">
                  {currentUser.role === 'boss'
                    ? 'Executive Director'
                    : currentUser.role === 'manager'
                    ? 'Operations Manager'
                    : 'Staff Employee'}
                </span>
              </div>

              {/* Success Notification */}
              {resetSuccessMsg && (
                <div className="mt-3 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">{resetSuccessMsg}</p>
                    <p className="text-[11px] text-emerald-700 leading-relaxed">
                      Please check your email inbox (and spam folder). Click the link from Google Firebase to securely set your new password.
                    </p>
                  </div>
                </div>
              )}

              {resetErrorMsg && (
                <div className="mt-3 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2 animate-in fade-in duration-200">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{resetErrorMsg}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 font-medium">
            ChronosPay Enterprise Identity
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
