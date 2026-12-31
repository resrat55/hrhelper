import React, { useState, useMemo } from 'react';
import {
  Receipt,
  Plus,
  Pencil,
  Trash2,
  Search,
  UserCheck,
  FileDown,
  X,
  Check,
  Calendar,
  Tag,
  Wallet,
} from 'lucide-react';
import {
  CompanyExpense,
  ExpenseCategory,
  AuthUser,
  AssignedManager,
  AssignedBoss,
  Company,
} from '../types';
import {
  formatCurrency as baseFormatCurrency,
  getLocalTodayDateStr,
} from '../utils';
import {
  summarizeExpensesByManager,
  summarizeExpensesByCategory,
  generateExpensesPdfReport,
} from '../utils/pdfReportGenerator';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Refreshments',
  'Transport',
  'Office Supplies',
  'Utilities',
  'Maintenance',
  'Other',
];

interface ExpensesPanelProps {
  expenses: CompanyExpense[];
  currentUser?: AuthUser;
  managers?: AssignedManager[];
  bosses?: AssignedBoss[];
  company?: Company;
  currencySymbol: string;
  currencyCode: string;
  selectedMonth: string;
  periodLabel: string;
  totalPayrollCost: number;
  onAddExpense: (expense: Omit<CompanyExpense, 'id' | 'companyId' | 'createdAt'>) => Promise<void> | void;
  onUpdateExpense: (expense: CompanyExpense) => Promise<void> | void;
  onDeleteExpense: (expenseId: string) => Promise<void> | void;
}

export default function ExpensesPanel({
  expenses,
  currentUser,
  managers = [],
  bosses = [],
  company,
  currencySymbol,
  currencyCode,
  selectedMonth,
  periodLabel,
  totalPayrollCost,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}: ExpensesPanelProps) {
  const fmt = (val: number) => baseFormatCurrency(val, currencySymbol, currencyCode);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getLocalTodayDateStr());
  const [category, setCategory] = useState<ExpenseCategory>('Food & Refreshments');
  const [notes, setNotes] = useState('');
  const [selectedPayerKey, setSelectedPayerKey] = useState<string>('self');
  const [editingExpense, setEditingExpense] = useState<CompanyExpense | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const parseErrorMessage = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) return String(parsed.error);
    } catch {}
    return raw || fallback;
  };

  const showSuccessNotice = (msg: string) => {
    setFormSuccess(msg);
    setTimeout(() => {
      setFormSuccess((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [managerFilter, setManagerFilter] = useState<string>('all');

  // Available payers (current logged-in user + company managers + company bosses)
  const payerOptions = useMemo(() => {
    const map = new Map<
      string,
      { key: string; id: string; name: string; email: string; role: 'manager' | 'boss' }
    >();
    if (currentUser && (currentUser.role === 'manager' || currentUser.role === 'boss')) {
      const k = currentUser.email.toLowerCase();
      map.set(k, {
        key: 'self',
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        role: currentUser.role,
      });
    }
    for (const m of managers) {
      const k = m.email.toLowerCase();
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          id: m.id,
          name: m.name || m.email.split('@')[0],
          email: m.email,
          role: 'manager',
        });
      }
    }
    for (const b of bosses) {
      const k = b.email.toLowerCase();
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          id: b.id,
          name: b.name || b.email.split('@')[0],
          email: b.email,
          role: 'boss',
        });
      }
    }
    return Array.from(map.values());
  }, [currentUser, managers, bosses]);

  // Expenses scoped by selected month
  const monthExpenses = useMemo(() => {
    if (selectedMonth === 'all') return expenses;
    return expenses.filter((e) => e.date?.startsWith(selectedMonth));
  }, [expenses, selectedMonth]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return monthExpenses
      .filter((e) => (categoryFilter === 'all' ? true : e.category === categoryFilter))
      .filter((e) =>
        managerFilter === 'all'
          ? true
          : (e.paidByEmail || e.paidById).toLowerCase() === managerFilter.toLowerCase()
      )
      .filter((e) => {
        if (!q) return true;
        return (
          e.title.toLowerCase().includes(q) ||
          (e.notes || '').toLowerCase().includes(q) ||
          e.paidByName.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [monthExpenses, categoryFilter, managerFilter, searchTerm]);

  const totalOtherCosts = useMemo(
    () => Math.round(monthExpenses.reduce((sum, e) => sum + e.amount, 0) * 100) / 100,
    [monthExpenses]
  );

  const byManager = useMemo(() => summarizeExpensesByManager(monthExpenses), [monthExpenses]);
  const byCategory = useMemo(() => summarizeExpensesByCategory(monthExpenses), [monthExpenses]);

  const grandTotalCost = Math.round((totalPayrollCost + totalOtherCosts) * 100) / 100;

  const resetForm = () => {
    setTitle('');
    setAmount('');
    setDate(getLocalTodayDateStr());
    setCategory('Food & Refreshments');
    setNotes('');
    setSelectedPayerKey('self');
    setEditingExpense(null);
    setFormError(null);
  };

  const handleStartEdit = (exp: CompanyExpense) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmount(String(exp.amount));
    setDate(exp.date);
    setCategory(exp.category);
    setNotes(exp.notes || '');
    const matchPayer = payerOptions.find(
      (p) => p.email.toLowerCase() === exp.paidByEmail.toLowerCase()
    );
    setSelectedPayerKey(matchPayer ? matchPayer.key : 'self');
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const numericAmount = parseFloat(amount);
    if (!trimmedTitle) {
      setFormError('Please enter a cost description (e.g. Morning Breakfast).');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!date) {
      setFormError('Please select a date.');
      return;
    }

    const chosenPayer =
      payerOptions.find((p) => p.key === selectedPayerKey) ||
      (currentUser
        ? {
            id: currentUser.id,
            name: currentUser.name,
            email: currentUser.email,
            role: (currentUser.role === 'boss' ? 'boss' : 'manager') as 'manager' | 'boss',
          }
        : null);

    if (!chosenPayer) {
      setFormError('Could not determine who paid for this cost.');
      return;
    }

    setIsSaving(true);
    setFormSuccess(null);
    try {
      if (editingExpense) {
        await onUpdateExpense({
          ...editingExpense,
          title: trimmedTitle,
          amount: Math.round(numericAmount * 100) / 100,
          date,
          category,
          notes: notes.trim(),
          paidById: chosenPayer.id,
          paidByName: chosenPayer.name,
          paidByEmail: chosenPayer.email,
          paidByRole: chosenPayer.role,
          updatedAt: new Date().toISOString(),
        });
        resetForm();
        showSuccessNotice(`Updated "${trimmedTitle}" (${fmt(Math.round(numericAmount * 100) / 100)}) for ${date}.`);
      } else {
        await onAddExpense({
          title: trimmedTitle,
          amount: Math.round(numericAmount * 100) / 100,
          date,
          category,
          notes: notes.trim(),
          paidById: chosenPayer.id,
          paidByName: chosenPayer.name,
          paidByEmail: chosenPayer.email,
          paidByRole: chosenPayer.role,
        });
        resetForm();
        showSuccessNotice(`Saved "${trimmedTitle}" (${fmt(Math.round(numericAmount * 100) / 100)}) for ${date}.`);
      }
    } catch (err: unknown) {
      setFormError(parseErrorMessage(err, 'Failed to save cost entry.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (exp: CompanyExpense) => {
    setFormError(null);
    setFormSuccess(null);
    setDeletingId(exp.id);
    try {
      await onDeleteExpense(exp.id);
      if (editingExpense?.id === exp.id) {
        resetForm();
      }
      showSuccessNotice(`Deleted "${exp.title}".`);
    } catch (err: unknown) {
      setFormError(parseErrorMessage(err, `Failed to delete "${exp.title}".`));
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownloadExpensesPdf = () => {
    generateExpensesPdfReport({
      expenses: filteredExpenses,
      company,
      periodLabel,
      selectedMonth,
      currency: { currencySymbol, currencyCode },
      totalPayrollCost,
    });
  };

  return (
    <div className="space-y-6" id="admin-expenses-panel">
      {/* Separate vs Combined Cost Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-teal-900 text-white p-5 rounded-2xl shadow-sm border border-teal-950">
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-200 block">
            Other Costs (Separate)
          </span>
          <div className="text-2xl font-black mt-1.5">{fmt(totalOtherCosts)}</div>
          <p className="text-xs text-teal-200/80 mt-1">
            {monthExpenses.length} expense item(s) • {periodLabel}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
            Net Payroll Cost (Separate)
          </span>
          <div className="text-2xl font-black text-slate-900 mt-1.5">{fmt(totalPayrollCost)}</div>
          <p className="text-xs text-slate-500 mt-1">Staff salaries after advances</p>
        </div>

        <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-sm border border-slate-950">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 block">
            Total Company Cost (Combined)
          </span>
          <div className="text-2xl font-black mt-1.5">{fmt(grandTotalCost)}</div>
          <p className="text-xs text-slate-400 mt-1">Payroll + Other Costs combined</p>
        </div>
      </div>

      {/* Add / Edit Expense Form + Paid By Manager Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-teal-600" />
              {editingExpense ? 'Edit Cost Entry' : 'Record Other Cost'}
            </h3>
            {editingExpense && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
          </div>

          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold">
              {formError}
            </div>
          )}

          {formSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Cost Item / Description <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Morning Breakfast"
              maxLength={150}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Amount ({currencyCode}) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="50"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-teal-500 outline-none cursor-pointer"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">Paid By (Manager / Owner)</label>
              <select
                value={selectedPayerKey}
                onChange={(e) => setSelectedPayerKey(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-teal-500 outline-none cursor-pointer"
              >
                {payerOptions.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name} ({p.role === 'boss' ? 'Owner' : 'Manager'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">Notes (Optional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="e.g. Receipt ref, shop name, or details..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-teal-500 outline-none resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            {editingExpense ? (
              <>
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>{isSaving ? 'Adding...' : 'Add Cost Entry'}</span>
              </>
            )}
          </button>
        </form>

        {/* Paid By Manager & Category Breakdowns */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-teal-600" />
                  Paid by Manager / Owner
                </h3>
                <p className="text-xs text-slate-500">
                  Tracks exactly which manager paid each cost for reimbursement & audit.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadExpensesPdf}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <FileDown className="w-3.5 h-3.5 text-teal-300" />
                <span>Download PDF</span>
              </button>
            </div>

            {byManager.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No expenses recorded for {periodLabel} yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {byManager.map((m) => (
                  <div
                    key={m.paidByEmail || m.paidById}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        {m.paidByName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {m.paidByRole === 'boss' ? 'Owner / Boss' : 'Manager'} • {m.count} item(s)
                      </p>
                    </div>
                    <span className="text-sm font-black text-teal-700 shrink-0">
                      {fmt(m.total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {byCategory.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Tag className="w-4 h-4 text-indigo-600" />
                Costs by Category
              </h3>
              <div className="space-y-2.5">
                {byCategory.map((c) => {
                  const pct = totalOtherCosts > 0 ? Math.round((c.total / totalOtherCosts) * 100) : 0;
                  return (
                    <div key={c.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700">
                          {c.category} <span className="text-slate-400 font-medium">({c.count})</span>
                        </span>
                        <span className="font-extrabold text-slate-900">
                          {fmt(c.total)} <span className="text-slate-400 font-medium">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-600 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Itemized Expenses Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-teal-600" />
              Other Costs Ledger ({filteredExpenses.length})
            </h3>
            <p className="text-xs text-slate-500">
              All logged operational expenses for {periodLabel}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search item, manager..."
                className="pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:bg-white focus:border-teal-500"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="all">All Payers</option>
              {byManager.map((m) => (
                <option key={m.paidByEmail || m.paidById} value={m.paidByEmail || m.paidById}>
                  {m.paidByName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Cost Item / Notes</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Paid By</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 font-medium">
                    No other costs recorded matching this filter.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4 whitespace-nowrap font-medium text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {exp.date}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900">{exp.title}</p>
                      {exp.notes && (
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{exp.notes}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-bold text-slate-800">{exp.paidByName}</p>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase">
                        {exp.paidByRole === 'boss' ? 'Owner / Boss' : 'Manager'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap font-black text-teal-700 text-sm">
                      {fmt(exp.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(exp)}
                          className="p-1.5 rounded-lg hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 transition cursor-pointer"
                          title="Edit cost"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp)}
                          disabled={deletingId === exp.id}
                          className="p-1.5 rounded-lg hover:bg-rose-50 disabled:opacity-40 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                          title="Delete cost"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
