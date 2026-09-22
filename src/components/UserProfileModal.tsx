import React, { useState } from 'react';
import {
  X,
  User,
  Shield,
  Crown,
  Mail,
  DollarSign,
  Briefcase,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  Lock,
} from 'lucide-react';
import { AuthUser, Employee, AssignedManager, AssignedBoss } from '../types';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  employees: Employee[];
  managers: AssignedManager[];
  bosses: AssignedBoss[];
  onChangePassword: (
    newPassword: string,
    oldPassword?: string
  ) => Promise<{ success: boolean; message: string }>;
}

export default function UserProfileModal({
  isOpen,
  onClose,
  currentUser,
  employees,
  managers,
  bosses,
  onChangePassword,
}: UserProfileModalProps) {
  // Password change state
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  // Compute designation & salary rates
  let designation = 'Staff Member';
  let department = 'Operations';
  let employmentType = 'Standard Staff';
  let salaryDisplay = {
    model: 'Hourly Rate',
    primaryRate: '$25.00 / hour',
    monthlyBase: '',
    dailyRate: '',
    overtimeRate: '$30.00 / hour',
    nightBonus: '+$40.00 / shift',
    dutyHours: 'Flexible / As Logged',
    daysOff: 'N/A',
  };

  if (currentUser.role === 'boss') {
    designation = 'Executive Boss & Director';
    department = 'Executive Board & Governance';
    employmentType = 'Executive Leadership';
    salaryDisplay = {
      model: 'Executive Compensation Tier',
      primaryRate: '$6,500.00 / month Base',
      monthlyBase: '$6,500.00',
      dailyRate: '~$250.00 / day equivalent',
      overtimeRate: 'Executive Allowance Included',
      nightBonus: 'Full Audit Oversight Authority',
      dutyHours: 'Comprehensive 24/7 Oversight',
      daysOff: 'Executive Discretion',
    };
  } else if (currentUser.role === 'manager') {
    designation = 'Operations Manager';
    department = 'Workforce & Shift Operations';
    employmentType = 'Operations Administration';
    if (matchedEmployee && matchedEmployee.employeeType === 'full-time') {
      const fixed = matchedEmployee.fixedSalary || 4200;
      salaryDisplay = {
        model: 'Full-Time Salaried Management',
        primaryRate: `$${fixed.toLocaleString()} / month`,
        monthlyBase: `$${fixed.toLocaleString()}`,
        dailyRate: `~$${Math.round(fixed / 26).toLocaleString()} / day`,
        overtimeRate: `$${matchedEmployee.hourlyRate || 35}.00 / hour`,
        nightBonus: `+$${matchedEmployee.nightBonus || 40}.00 / shift`,
        dutyHours: `${matchedEmployee.dutyStartTime || '09:00'} - ${matchedEmployee.dutyEndTime || '18:00'}`,
        daysOff: matchedEmployee.daysOff?.join(', ') || 'Saturday, Sunday',
      };
    } else {
      salaryDisplay = {
        model: 'Operations Manager Retainer',
        primaryRate: '$4,200.00 / month Base',
        monthlyBase: '$4,200.00',
        dailyRate: '~$161.54 / day',
        overtimeRate: '$35.00 / hour',
        nightBonus: '+$40.00 / night shift',
        dutyHours: '09:00 - 18:00 Standard',
        daysOff: 'Saturday, Sunday',
      };
    }
  } else {
    // Regular Employee
    if (matchedEmployee) {
      if (matchedEmployee.employeeType === 'full-time') {
        designation = 'Full-Time Staff Specialist';
        department = 'Operations & Shift Delivery';
        employmentType = 'Full-Time Salaried';
        const fixed = matchedEmployee.fixedSalary || 3500;
        salaryDisplay = {
          model: 'Full-Time Fixed Monthly Salary',
          primaryRate: `$${fixed.toLocaleString()} / month`,
          monthlyBase: `$${fixed.toLocaleString()}`,
          dailyRate: `~$${Math.round(fixed / 26).toLocaleString()} / day`,
          overtimeRate: `$${matchedEmployee.hourlyRate || 30}.00 / hour`,
          nightBonus: `+$${matchedEmployee.nightBonus || 40}.00 / shift`,
          dutyHours: `${matchedEmployee.dutyStartTime || '09:00'} - ${matchedEmployee.dutyEndTime || '18:00'}`,
          daysOff: matchedEmployee.daysOff?.join(', ') || 'Saturday, Sunday',
        };
      } else {
        designation = 'Part-Time Office Staff';
        department = 'Shift Operations';
        employmentType = 'Part-Time Hourly';
        salaryDisplay = {
          model: 'Part-Time Hourly Rate',
          primaryRate: `$${matchedEmployee.hourlyRate || 25}.00 / hour`,
          monthlyBase: 'Logged Hours Dependent',
          dailyRate: 'Per Shift Duration',
          overtimeRate: `$${matchedEmployee.hourlyRate || 25}.00 / hour`,
          nightBonus: `+$${matchedEmployee.nightBonus || 40}.00 / shift`,
          dutyHours: 'Shift-based / Flexible',
          daysOff: matchedEmployee.daysOff?.join(', ') || 'None scheduled',
        };
      }
    }
  }

  // Handle password submission
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    // Strictly require Old Password
    if (!currentPassword || currentPassword.trim().length === 0) {
      setErrorMsg('You must enter your old password to change your password.');
      return;
    }

    if (!newPassword || newPassword.trim().length < 4) {
      setErrorMsg('New password must be at least 4 characters.');
      return;
    }

    if (newPassword === currentPassword) {
      setErrorMsg('New password must be different from your old password.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    // Verify current password against known active password
    let activePassword = 'password123';
    if (currentUser.role === 'boss') {
      activePassword =
        matchedBoss?.password ||
        localStorage.getItem('office_executive_password') ||
        'password123';
    } else if (currentUser.role === 'manager') {
      activePassword =
        matchedManager?.password ||
        matchedEmployee?.password ||
        'password123';
    } else {
      activePassword = matchedEmployee?.password || 'password123';
    }

    if (currentPassword !== activePassword) {
      setErrorMsg('The old password you entered is incorrect. Please verify your current password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onChangePassword(newPassword.trim(), currentPassword);
      if (res.success) {
        setSuccessMsg(
          'Password changed successfully! Your old password (and default password123) has been permanently invalidated. You can now only log in with your new password.'
        );
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setIsChangingPassword(false);
          setSuccessMsg(null);
        }, 3500);
      } else {
        setErrorMsg(res.message || 'Failed to update password. Please try again.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred while updating password.');
    } finally {
      setIsSubmitting(false);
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
              <p className="text-xs text-slate-300 font-medium mt-0.5 truncate flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {currentUser.email}
              </p>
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

          {/* Salary Rate & Compensation Details */}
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

          {/* Account Security & Password Change (ONLY inside Profile modal) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-slate-800 text-white flex items-center justify-center">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                    Account Security & Password
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Change your sign-in password anytime
                  </p>
                </div>
              </div>

              {!isChangingPassword && (
                <button
                  type="button"
                  id="profile-toggle-change-password-btn"
                  onClick={() => {
                    setIsChangingPassword(true);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition shadow-2xs flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                  <span>Change Password</span>
                </button>
              )}
            </div>

            {/* Change Password Form */}
            {isChangingPassword && (
              <form
                onSubmit={handlePasswordSubmit}
                className="mt-4 pt-4 border-t border-slate-200 space-y-3.5"
                id="profile-change-password-form"
              >
                {/* Security Disclaimer */}
                <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200/90 text-amber-900 text-[11px] flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong>Strict Security Enforcement:</strong> When you change your password, your old password and the default password (<code>password123</code>) are permanently removed. You will only be able to sign in using your new password.
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {/* Old Password Field (Mandatory) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Old Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPass ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter your old password"
                      className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 pr-10 focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPass(!showCurrentPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showCurrentPass ? 'Hide password' : 'Show password'}
                    >
                      {showCurrentPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* New Password Field */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 4 characters"
                      className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 pr-10 focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
                      required
                      minLength={4}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm Password Field */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 pr-10 focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
                      required
                      minLength={4}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass(!showConfirmPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsChangingPassword(false);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/60 rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    id="save-new-password-btn"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isSubmitting ? 'Updating...' : 'Save New Password'}</span>
                  </button>
                </div>
              </form>
            )}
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
