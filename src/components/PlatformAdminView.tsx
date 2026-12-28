import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Phone,
  Mail,
  MapPin,
  FileText,
  Globe,
  Coins,
  Lock,
  Sparkles,
  Search,
  UserPlus,
  AlertCircle,
  PauseCircle,
  PlayCircle,
  EyeOff,
  Copy,
  Check,
  X,
  User,
  KeyRound,
  Send,
  Crown,
} from 'lucide-react';
import { Company, CompanyStatus, PlatformAdmin, AuthUser, AssignedBoss } from '../types';
import {
  PRIMARY_PLATFORM_ADMIN_EMAIL,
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

interface PlatformAdminViewProps {
  currentUser: AuthUser;
  companies: Company[];
  bosses?: AssignedBoss[];
  bossesLoaded?: boolean;
  platformAdmins: PlatformAdmin[];
  onApproveCompany: (companyId: string) => Promise<void> | void;
  onSuspendCompany: (companyId: string) => Promise<void> | void;
  onRemoveCompany: (companyId: string) => Promise<void> | void;
  onAddCompanyDirectly: (
    company: Omit<Company, 'id' | 'createdAt' | 'status' | 'approvedAt' | 'approvedBy'>,
    ownerPassword: string
  ) => Promise<Company>;
  onAddPlatformAdmin: (email: string, name?: string, password?: string) => Promise<any> | void;
  onRemovePlatformAdmin: (adminId: string) => Promise<void> | void;
  onSendInvitationLink?: (
    email: string,
    password?: string,
    displayName?: string
  ) => Promise<{ status: string; emailSent: boolean; message: string }>;
}

export default function PlatformAdminView({
  currentUser,
  companies,
  bosses = [],
  bossesLoaded = false,
  platformAdmins,
  onApproveCompany,
  onSuspendCompany,
  onRemoveCompany,
  onAddCompanyDirectly,
  onAddPlatformAdmin,
  onRemovePlatformAdmin,
  onSendInvitationLink,
}: PlatformAdminViewProps) {
  const [activeTab, setActiveTab] = useState<'companies' | 'admins'>('companies');
  const [statusFilter, setStatusFilter] = useState<'all' | CompanyStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmRemoveCompany, setConfirmRemoveCompany] = useState<Company | null>(null);
  const [confirmRemoveAdmin, setConfirmRemoveAdmin] = useState<PlatformAdmin | null>(null);
  const [isRemovingAdmin, setIsRemovingAdmin] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Add Company Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCountryCode, setNewCountryCode] = useState('US');
  const [newLocalPhone, setNewLocalPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPassword, setNewOwnerPassword] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSuffix, setNewSuffix] = useState('');
  const [newCurrencyCode, setNewCurrencyCode] = useState(DEFAULT_CURRENCY.code);
  const [manualCurrency, setManualCurrency] = useState(false);
  const [isAddingCompany, setIsAddingCompany] = useState(false);
  const [addCompanyError, setAddCompanyError] = useState<string | null>(null);

  // Add Platform Admin (with required initial password + email verification + first-login reset)
  const [adminEmail, setAdminEmail] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [sendingInviteEmail, setSendingInviteEmail] = useState<string | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const handleSendInvite = async (targetEmail: string, displayName?: string) => {
    if (!onSendInvitationLink) return;
    setSendingInviteEmail(targetEmail);
    try {
      const res = await onSendInvitationLink(targetEmail, undefined, displayName);
      showToast(res.emailSent ? 'success' : 'error', res.message || `Password reset link sent to ${targetEmail}.`);
    } catch (err: any) {
      showToast('error', err?.message || `Could not send password reset link to ${targetEmail}.`);
    } finally {
      setSendingInviteEmail(null);
    }
  };

  const selectedCountryInfo = useMemo(
    () => getCountryByCode(newCountryCode),
    [newCountryCode]
  );

  const newPhone = useMemo(
    () => combinePhoneWithCountryCode(selectedCountryInfo.callingCode, newLocalPhone),
    [selectedCountryInfo.callingCode, newLocalPhone]
  );

  useEffect(() => {
    if (!manualCurrency) {
      setNewCurrencyCode(selectedCountryInfo.currencyCode);
    }
  }, [selectedCountryInfo, manualCurrency]);

  const handleNewLocalPhoneChange = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const matched = detectCountryCurrencyFromPhone(trimmed);
      if (matched) {
        setNewCountryCode(matched.countryCode);
        const normalized = trimmed.startsWith('00') ? `+${trimmed.slice(2)}` : trimmed;
        const stripped = normalized.replace(/[\s\-().]/g, '').slice(matched.callingCode.length);
        setNewLocalPhone(stripped);
        if (!manualCurrency) {
          setNewCurrencyCode(matched.currencyCode);
        }
        return;
      }
    }
    setNewLocalPhone(rawValue);
  };

  const selectedCurrency = useMemo(
    () => getCurrencyByCode(newCurrencyCode),
    [newCurrencyCode]
  );

  const newPrefix = useMemo(
    () => generateCompanyIdPrefix(newName, newPhone),
    [newName, newPhone]
  );

  const newFullUserId = useMemo(
    () => buildFullCompanyUserId(newPrefix, newSuffix),
    [newPrefix, newSuffix]
  );

  const isDuplicateNewId = useMemo(() => {
    if (!newFullUserId) return false;
    return companies.some(
      (c) => c.companyUserId.toUpperCase() === newFullUserId.toUpperCase()
    );
  }, [companies, newFullUserId]);

  const stats = useMemo(() => {
    const pending = companies.filter((c) => c.status === 'pending').length;
    const approved = companies.filter((c) => c.status === 'approved').length;
    const suspended = companies.filter((c) => c.status === 'suspended').length;
    return { total: companies.length, pending, approved, suspended };
  }, [companies]);

  // Resolve live active owners strictly from Firestore bosses collection so removed owners never linger
  const getCompanyOwners = (company: Company): Array<{ name: string; email: string; emailVerified?: boolean; emailVerifiedAt?: string }> => {
    const liveBosses = bosses.filter((b) => b.companyId === company.id);
    if (liveBosses.length > 0) {
      const seen = new Set<string>();
      return liveBosses
        .filter((b) => {
          const em = (b.email || '').trim().toLowerCase();
          if (!em || seen.has(em)) return false;
          seen.add(em);
          return true;
        })
        .map((b) => ({
          name: b.name || 'Company Owner',
          email: b.email.trim().toLowerCase(),
          emailVerified: Boolean(b.emailVerified),
          emailVerifiedAt: b.emailVerifiedAt,
        }));
    }
    if (bossesLoaded) {
      return [];
    }
    const fallbackEmails = Array.from(
      new Set([
        ...(company.ownerEmails || []),
        ...(company.ownerEmail ? [company.ownerEmail] : []),
      ].map((e) => e.trim().toLowerCase()).filter(Boolean))
    );
    return fallbackEmails.map((em) => ({
      name: em === (company.ownerEmail || '').trim().toLowerCase() ? (company.ownerName || 'Company Owner') : 'Company Owner',
      email: em,
      emailVerified: em === (company.ownerEmail || '').trim().toLowerCase() ? Boolean(company.ownerEmailVerified) : undefined,
      emailVerifiedAt: em === (company.ownerEmail || '').trim().toLowerCase() ? company.emailVerifiedAt : undefined,
    }));
  };

  const filteredCompanies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return companies
      .filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter))
      .filter((c) => {
        if (!q) return true;
        const activeOwners = getCompanyOwners(c);
        const allNumbers = [c.officialNumber, ...(c.additionalNumbers || [])];
        return (
          c.name.toLowerCase().includes(q) ||
          c.companyUserId.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          allNumbers.some((num) => (num || '').toLowerCase().includes(q)) ||
          activeOwners.some(
            (o) => o.email.toLowerCase().includes(q) || o.name.toLowerCase().includes(q)
          ) ||
          (c.country || '').toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [companies, bosses, bossesLoaded, statusFilter, searchTerm]);

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(value);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const resetAddCompanyForm = () => {
    setNewName('');
    setNewCountryCode('US');
    setNewLocalPhone('');
    setNewEmail('');
    setNewOwnerName('');
    setNewOwnerPassword('');
    setNewAddress('');
    setNewDesc('');
    setNewSuffix('');
    setNewCurrencyCode(DEFAULT_CURRENCY.code);
    setManualCurrency(false);
    setAddCompanyError(null);
  };

  const handleCreateCompanySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddCompanyError(null);

    if (!newName.trim()) {
      setAddCompanyError('Company name is required.');
      return;
    }
    if (newPhone.replace(/\D/g, '').length < 6) {
      setAddCompanyError('Please enter a valid official mobile number with country code.');
      return;
    }
    if (newPrefix.length < 4) {
      setAddCompanyError('Company name and at least 3 phone digits are required for the locked ID prefix.');
      return;
    }
    if (isDuplicateNewId) {
      setAddCompanyError(`Company User ID "${newFullUserId}" already exists. Change Part 2.`);
      return;
    }
    if (!newEmail.trim() || !newEmail.includes('@')) {
      setAddCompanyError('Please enter a valid official email address.');
      return;
    }
    if (!newOwnerName.trim()) {
      setAddCompanyError('Owner name is required.');
      return;
    }
    if (newOwnerPassword.trim().length < 6) {
      setAddCompanyError('Owner initial password is required and must be at least 6 characters.');
      return;
    }

    setIsAddingCompany(true);
    try {
      const created = await onAddCompanyDirectly(
        {
          companyUserId: newFullUserId,
          companyIdPrefix: newPrefix,
          companyIdSuffix: sanitizeCompanyIdSuffix(newSuffix),
          name: newName.trim(),
          officialNumber: newPhone.trim(),
          email: newEmail.trim().toLowerCase(),
          address: newAddress.trim() || 'Not specified',
          description: newDesc.trim(),
          country: selectedCountryInfo.country,
          currencyCode: selectedCurrency.code,
          currencySymbol: selectedCurrency.symbol,
          ownerEmail: newEmail.trim().toLowerCase(),
          ownerName: newOwnerName.trim(),
        },
        newOwnerPassword
      );
      showToast(
        'success',
        created.ownerEmailVerified
          ? `Added and approved "${created.name}" (${created.companyUserId}). Owner email verified.`
          : `Added and approved "${created.name}" (${created.companyUserId}). Verification email sent to ${created.ownerEmail}.`
      );
      resetAddCompanyForm();
      setIsAddModalOpen(false);
    } catch (err: any) {
      setAddCompanyError(err?.message || 'Failed to add company.');
    } finally {
      setIsAddingCompany(false);
    }
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const trimmedEmail = adminEmail.trim().toLowerCase();
    const trimmedPassword = adminPassword.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setAdminError('Please enter a valid email address.');
      return;
    }
    if (trimmedPassword.length < 6) {
      setAdminError('Initial password is required and must be at least 6 characters.');
      return;
    }
    if (platformAdmins.some((a) => a.email.toLowerCase() === trimmedEmail)) {
      setAdminError('This email is already a Platform Admin.');
      return;
    }
    try {
      const res: any = await onAddPlatformAdmin(
        trimmedEmail,
        adminName.trim() || undefined,
        trimmedPassword
      );
      setAdminEmail('');
      setAdminName('');
      setAdminPassword('');
      showToast(
        res?.emailSent === false ? 'error' : 'success',
        res?.message ||
          `Added ${trimmedEmail} as Platform Admin and sent verification email.`
      );
    } catch (err: any) {
      setAdminError(err?.message || 'Could not add platform admin.');
    }
  };

  const handleConfirmRemove = async () => {
    if (!confirmRemoveCompany) return;
    try {
      const removedName = confirmRemoveCompany.name;
      await onRemoveCompany(confirmRemoveCompany.id);
      setConfirmRemoveCompany(null);
      showToast('success', `Removed "${removedName}" and its isolated workspace data.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to remove company.');
    }
  };

  const handleConfirmRemoveAdmin = async () => {
    if (!confirmRemoveAdmin || isRemovingAdmin) return;
    const target = confirmRemoveAdmin;
    const isSelf = target.email.toLowerCase() === currentUser.email.toLowerCase();
    setIsRemovingAdmin(true);
    try {
      await onRemovePlatformAdmin(target.id);
      setConfirmRemoveAdmin(null);
      if (!isSelf) {
        showToast('success', `Removed platform admin ${target.email}.`);
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Could not remove platform admin.');
    } finally {
      setIsRemovingAdmin(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
              toast.type === 'success'
                ? 'bg-emerald-900 text-emerald-50 border-emerald-700'
                : 'bg-rose-900 text-rose-50 border-rose-700'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Overview Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Platform Administration
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-white">
              <EyeOff className="w-3 h-3" />
              Company Metadata Only
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Approve, add, and remove organizations and manage delegated platform admins. Internal employee, attendance, salary, and message records remain completely private inside each company.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetAddCompanyForm();
            setIsAddModalOpen(true);
          }}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Company</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Companies
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Pending Approval
          </p>
          <p className="text-2xl font-black text-amber-900 mt-1">{stats.pending}</p>
        </div>
        <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Approved & Active
          </p>
          <p className="text-2xl font-black text-emerald-900 mt-1">{stats.approved}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Platform Admins
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{platformAdmins.length}</p>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('companies')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'companies'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Companies</span>
          {stats.pending > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-black">
              {stats.pending}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('admins')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'admins'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Platform Admins</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'companies' ? (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['all', 'pending', 'approved', 'suspended'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition cursor-pointer ${
                    statusFilter === status
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {status === 'all' ? `All (${stats.total})` : status === 'pending' ? `Pending (${stats.pending})` : status === 'approved' ? `Approved (${stats.approved})` : `Suspended (${stats.suspended})`}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, ID, email, phone..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:border-indigo-500 outline-none"
              />
            </div>
          </div>

          {/* Company Cards Grid (STRICTLY metadata only) */}
          {filteredCompanies.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-extrabold text-slate-800">No Companies Found</h3>
              <p className="text-xs text-slate-500 mt-1">
                {companies.length === 0
                  ? 'Companies registered by owners or added here will appear in this list.'
                  : 'Try adjusting your search query or status filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredCompanies.map((company) => (
                <div
                  key={company.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs hover:shadow-sm transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-extrabold text-slate-900 truncate">
                            {company.name}
                          </h3>
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                              company.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : company.status === 'pending'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {company.status}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleCopy(company.companyUserId)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 text-white rounded-lg font-mono text-xs font-bold tracking-wider hover:bg-slate-800 transition cursor-pointer"
                            title="Copy Company User ID"
                          >
                            <span>{company.companyUserId}</span>
                            {copiedId === company.companyUserId ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3 text-slate-300" />
                            )}
                          </button>

                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                            <Coins className="w-3 h-3" />
                            {company.currencyCode} ({company.currencySymbol})
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Metadata Details ONLY */}
                    {(() => {
                      const activeOwners = getCompanyOwners(company);
                      const extraNumbers = (company.additionalNumbers || []).filter(
                        (num) => num && num.trim() && num.trim() !== company.officialNumber.trim()
                      );
                      const companyEmailClean = (company.email || '').trim().toLowerCase();
                      const legacyOwnerEmailClean = (company.ownerEmail || '').trim().toLowerCase();
                      const isStaleRemovedOwnerEmail =
                        bossesLoaded &&
                        Boolean(companyEmailClean) &&
                        companyEmailClean === legacyOwnerEmailClean &&
                        !activeOwners.some((o) => o.email === companyEmailClean);
                      const displayCompanyEmail = isStaleRemovedOwnerEmail
                        ? activeOwners[0]?.email || '—'
                        : company.email;
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                          <div className="flex items-start gap-2 min-w-0 sm:col-span-2">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="font-mono font-bold text-slate-800">{company.officialNumber}</span>
                              {extraNumbers.map((num, idx) => (
                                <span
                                  key={`${num}-${idx}`}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-slate-700"
                                >
                                  {num}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate font-medium" title={displayCompanyEmail}>{displayCompanyEmail}</span>
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate font-medium">{company.country || '—'}</span>
                          </div>
                          <div className="flex items-start gap-2 sm:col-span-2">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="font-medium break-words">{company.address || '—'}</span>
                          </div>
                          {company.description && (
                            <div className="flex items-start gap-2 sm:col-span-2">
                              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span className="text-slate-500 break-words leading-relaxed">
                                {company.description}
                              </span>
                            </div>
                          )}

                          {/* Live Active Owners List (supports multiple owners, excludes removed owners) */}
                          <div className="sm:col-span-2 mt-1 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                <Crown className="w-3 h-3 text-amber-500" />
                                Active {activeOwners.length === 1 ? 'Owner' : `Owners (${activeOwners.length})`}
                              </span>
                            </div>
                            {activeOwners.length === 0 ? (
                              <p className="text-[11px] font-medium text-amber-700">
                                No active owner assigned.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {activeOwners.map((owner) => (
                                  <div
                                    key={owner.email}
                                    className="flex items-center justify-between gap-2 flex-wrap bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/70"
                                  >
                                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-900">
                                        <User className="w-3 h-3 text-slate-400 shrink-0" />
                                        {owner.name}
                                      </span>
                                      <span className="text-[11px] font-mono text-slate-600 break-all">
                                        {owner.email}
                                      </span>
                                      {owner.emailVerified ? (
                                        <span
                                          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded shrink-0"
                                          title={owner.emailVerifiedAt ? `Verified ${new Date(owner.emailVerifiedAt).toLocaleString()}` : 'Email verified'}
                                        >
                                          <CheckCircle2 className="w-2.5 h-2.5" />
                                          Verified
                                        </span>
                                      ) : (
                                        <span
                                          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded shrink-0"
                                        >
                                          Unverified
                                        </span>
                                      )}
                                    </div>
                                    {onSendInvitationLink && (
                                      <button
                                        type="button"
                                        disabled={sendingInviteEmail === owner.email}
                                        onClick={() => handleSendInvite(owner.email, owner.name)}
                                        className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-700 border border-indigo-200 rounded-md text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                                        title={`Send password reset link to ${owner.email}`}
                                      >
                                        <Send className="w-2.5 h-2.5" />
                                        <span>{sendingInviteEmail === owner.email ? 'Sending...' : 'Send Reset Link'}</span>
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 flex-wrap">
                    <span className="text-[11px] text-slate-400 font-medium">
                      Added {new Date(company.createdAt).toLocaleDateString()}
                      {company.updatedAt ? ` · Updated ${new Date(company.updatedAt).toLocaleDateString()}` : ''}
                    </span>

                    <div className="flex items-center gap-2">
                      {company.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onApproveCompany(company.id);
                            showToast('success', `Approved "${company.name}".`);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}

                      {company.status === 'approved' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onSuspendCompany(company.id);
                            showToast('success', `Suspended "${company.name}".`);
                          }}
                          className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <PauseCircle className="w-3.5 h-3.5" />
                          <span>Suspend</span>
                        </button>
                      )}

                      {company.status === 'suspended' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onApproveCompany(company.id);
                            showToast('success', `Reactivated "${company.name}".`);
                          }}
                          className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Reactivate</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setConfirmRemoveCompany(company)}
                        className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Platform Admins Management Tab (Add & Remove by Email Only) */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs h-fit">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-indigo-600" />
              Add Platform Admin
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Set an initial password for the new admin. A Firebase email verification link will be sent to their email address.
            </p>

            <form onSubmit={handleAddAdminSubmit} className="mt-4 space-y-3">
              {adminError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{adminError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Admin Email <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@example.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Display Name (Optional)
                </label>
                <input
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="e.g. Regional Admin"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Initial Password <span className="text-rose-500">*</span> <span className="text-slate-400 font-normal">(Min 6 chars)</span>
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Initial password (min 6 chars)"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 outline-none"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add &amp; Send Verification</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                Authorized Platform Admins ({platformAdmins.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {platformAdmins.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-slate-400 font-medium">
                  No platform admins configured yet.
                </div>
              ) : (
                platformAdmins.map((admin) => {
                  const isSelf =
                    admin.email.toLowerCase() === currentUser.email.toLowerCase();
                  return (
                    <div
                      key={admin.id}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {admin.email}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                              You
                            </span>
                          )}
                          {admin.emailVerified ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Email Verified
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                              Pending Email Verification
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {admin.name || 'Platform Admin'} • Added by {admin.assignedBy}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {onSendInvitationLink && (
                          <button
                            type="button"
                            disabled={sendingInviteEmail === admin.email}
                            onClick={() => handleSendInvite(admin.email, admin.name)}
                            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer w-fit"
                            title={`Send password reset link to ${admin.email}`}
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{sendingInviteEmail === admin.email ? 'Sending...' : 'Send Reset Link'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setConfirmRemoveAdmin(admin)}
                          className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer w-fit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Remove Platform Admin Modal */}
      <AnimatePresence>
        {confirmRemoveAdmin && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900">
                    Remove Platform Admin?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed break-words">
                    {confirmRemoveAdmin.email.toLowerCase() === currentUser.email.toLowerCase() ? (
                      <>
                        Remove your own Platform Admin account{' '}
                        <span className="font-bold text-slate-800">{confirmRemoveAdmin.email}</span>? You will be signed out immediately.
                      </>
                    ) : (
                      <>
                        Remove <span className="font-bold text-slate-800">{confirmRemoveAdmin.email}</span> from Platform Admins? They will immediately lose access to Platform Administration.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isRemovingAdmin}
                  onClick={() => setConfirmRemoveAdmin(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRemovingAdmin}
                  onClick={handleConfirmRemoveAdmin}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isRemovingAdmin ? 'Removing...' : 'Remove Admin'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirm Remove Company Modal */}
      <AnimatePresence>
        {confirmRemoveCompany && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Remove Company?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Removing <span className="font-bold text-slate-800">{confirmRemoveCompany.name}</span> ({confirmRemoveCompany.companyUserId}) will revoke access for its owner, managers, and employees and delete its isolated workspace records.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmRemoveCompany(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRemove}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Remove Company
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Company Modal (Direct Approval) */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden my-8"
            >
              <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-5 h-5 text-indigo-400" />
                  <h3 className="text-base font-extrabold">Add Approved Company</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 hover:bg-white/10 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateCompanySubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                {addCompanyError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{addCompanyError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Company Name *</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Global Tech"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Official Number *</label>
                    <div className="flex items-stretch rounded-xl border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-indigo-500 overflow-hidden">
                      <select
                        aria-label="Phone country code"
                        value={newCountryCode}
                        onChange={(e) => {
                          setNewCountryCode(e.target.value);
                          setManualCurrency(false);
                        }}
                        className="max-w-[108px] shrink-0 pl-2 pr-1 py-2 bg-slate-100 border-r border-slate-200 text-xs font-bold text-slate-800 outline-none cursor-pointer"
                      >
                        {CALLING_CODE_OPTIONS.map((opt) => (
                          <option key={opt.countryCode} value={opt.countryCode}>
                            {opt.countryCode} {opt.callingCode}
                          </option>
                        ))}
                      </select>
                      <input
                        type="tel"
                        value={newLocalPhone}
                        onChange={(e) => handleNewLocalPhoneChange(e.target.value)}
                        placeholder="1712345678"
                        className="flex-1 min-w-0 px-2.5 py-2 bg-transparent text-sm font-medium outline-none"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Locked prefix + suffix */}
                <div className="p-3.5 rounded-2xl bg-slate-900 text-white space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-indigo-300">
                    <span className="flex items-center gap-1"><Sparkles className="w-3 h-3" /> Company User ID</span>
                    <span className="font-mono text-white text-xs">{newFullUserId || '—'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] text-slate-300 flex items-center gap-1 mb-1">
                        <Lock className="w-3 h-3 text-amber-400" /> Locked Prefix
                      </label>
                      <input
                        type="text"
                        value={newPrefix || '—'}
                        readOnly
                        disabled
                        className="w-full px-2.5 py-2 bg-slate-800 border border-slate-600 rounded-lg font-mono font-black text-amber-300 text-sm cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-300 block mb-1">Custom Part 2</label>
                      <input
                        type="text"
                        value={newSuffix}
                        onChange={(e) => setNewSuffix(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16))}
                        placeholder="HQ"
                        className="w-full px-2.5 py-2 bg-white text-slate-900 rounded-lg font-mono font-bold text-sm outline-none"
                      />
                    </div>
                  </div>
                  {isDuplicateNewId && (
                    <p className="text-[11px] font-bold text-rose-300">ID already exists — customize Part 2.</p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Currency *</label>
                  <select
                    value={newCurrencyCode}
                    onChange={(e) => {
                      setNewCurrencyCode(e.target.value);
                      setManualCurrency(true);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none cursor-pointer"
                  >
                    {WORLD_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Owner Name *</label>
                    <input
                      type="text"
                      value={newOwnerName}
                      onChange={(e) => setNewOwnerName(e.target.value)}
                      placeholder="Owner full name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Official Email *</label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="owner@company.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" /> Owner Initial Password <span className="text-rose-500">*</span> <span className="text-slate-400 font-normal">(Min 6 chars)</span>
                  </label>
                  <input
                    type="password"
                    value={newOwnerPassword}
                    onChange={(e) => setNewOwnerPassword(e.target.value)}
                    placeholder="Initial password (min 6 chars)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none"
                    required
                    minLength={6}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    A Firebase email verification link will be sent to the owner&apos;s email address. They can use Forgot Password or Profile to reset it anytime.
                  </p>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Address</label>
                  <input
                    type="text"
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="Office address"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Description</label>
                  <textarea
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    rows={2}
                    placeholder="Short company description..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingCompany || isDuplicateNewId}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-extrabold cursor-pointer"
                  >
                    {isAddingCompany ? 'Adding...' : 'Add & Approve Company'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
