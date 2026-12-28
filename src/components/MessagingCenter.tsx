import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Send,
  Crown,
  User,
  Briefcase,
  MessageSquare,
  CheckCircle2,
  Clock,
  AlertCircle,
  CornerDownRight,
  Mail,
  Volume2,
  Check,
  Filter,
} from 'lucide-react';
import { AuthUser, DirectMessage, MessageCategory, Employee } from '../types';
import { playNotificationChime } from '../utils';

interface MessagingCenterProps {
  currentUser: AuthUser;
  messages: DirectMessage[];
  onSendMessage: (msg: {
    senderId: string;
    senderName: string;
    senderRole: 'boss' | 'manager' | 'employee';
    recipientRole: 'manager' | 'boss' | 'employee';
    recipientId?: string;
    subject: string;
    content: string;
    category: MessageCategory;
    replyToId?: string;
  }) => void;
  onMarkRead?: (readerRole: 'boss' | 'manager' | 'employee', filterId?: string) => void;
  employees?: Employee[];
  initialTargetEmployeeId?: string;
}

export default function MessagingCenter({
  currentUser,
  messages,
  onSendMessage,
  onMarkRead,
  employees = [],
  initialTargetEmployeeId,
}: MessagingCenterProps) {
  // Manager tab filter: 'from-boss' | 'from-employees'
  const [managerTab, setManagerTab] = useState<'from-boss' | 'from-employees'>('from-employees');
  // Manager employee filter: 'all' | employeeId
  const [employeeFilter, setEmployeeFilter] = useState<string>(initialTargetEmployeeId || 'all');

  // Form states
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MessageCategory>(() => {
    if (currentUser.role === 'boss') return 'directive';
    if (currentUser.role === 'employee') return 'inquiry';
    return 'general';
  });
  const [targetEmployeeId, setTargetEmployeeId] = useState<string>(
    initialTargetEmployeeId || employees[0]?.id || ''
  );
  const [successNotice, setSuccessNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  // Replying state for any role
  const [replyingToMsgId, setReplyingToMsgId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');

  // Keep targetEmployeeId synced if employees change
  useEffect(() => {
    if (initialTargetEmployeeId) {
      setTargetEmployeeId(initialTargetEmployeeId);
      setEmployeeFilter(initialTargetEmployeeId);
    } else if (!targetEmployeeId && employees.length > 0) {
      setTargetEmployeeId(employees[0].id);
    }
  }, [initialTargetEmployeeId, employees, targetEmployeeId]);

  // Default categories based on sender role
  const bossCategories: { label: string; value: MessageCategory }[] = [
    { label: 'Executive Directive', value: 'directive' },
    { label: 'Payroll Audit Note', value: 'payroll' },
    { label: 'Urgent Request', value: 'urgent' },
    { label: 'General Inquiry', value: 'inquiry' },
  ];

  const employeeCategories: { label: string; value: MessageCategory }[] = [
    { label: 'Shift Question', value: 'inquiry' },
    { label: 'Leave Request', value: 'leave' },
    { label: 'Advance / Pay Query', value: 'payroll' },
    { label: 'Urgent Request', value: 'urgent' },
    { label: 'General Message', value: 'general' },
  ];

  const managerCategories: { label: string; value: MessageCategory }[] = [
    { label: 'Operational Notice', value: 'general' },
    { label: 'Payroll / Rate Notice', value: 'payroll' },
    { label: 'Urgent Request', value: 'urgent' },
    { label: 'General Response', value: 'inquiry' },
  ];

  // Filter messages based on active user
  let relevantMessages: DirectMessage[] = [];
  const empId = currentUser.employeeId || currentUser.id;

  if (currentUser.role === 'boss') {
    // Boss sees conversation with Manager (messages sent by Boss or addressed to Boss)
    relevantMessages = messages.filter(
      (m) => (m.senderRole === 'boss' && m.recipientRole === 'manager') ||
             (m.senderRole === 'manager' && m.recipientRole === 'boss')
    );
  } else if (currentUser.role === 'employee') {
    // Employee sees their own messages with Manager
    relevantMessages = messages.filter(
      (m) => (m.senderRole === 'employee' && (m.senderId === empId || !m.senderId)) ||
             (m.recipientRole === 'employee' && (m.recipientId === empId || !m.recipientId || m.recipientId === 'all'))
    );
  } else {
    // Manager: filtered by tab (from Boss vs from Employees)
    if (managerTab === 'from-boss') {
      relevantMessages = messages.filter(
        (m) => (m.senderRole === 'boss' && m.recipientRole === 'manager') ||
               (m.senderRole === 'manager' && m.recipientRole === 'boss')
      );
    } else {
      // From employees
      relevantMessages = messages.filter((m) => {
        const isEmployeeManagerMsg =
          (m.senderRole === 'employee' && m.recipientRole === 'manager') ||
          (m.senderRole === 'manager' && m.recipientRole === 'employee');
        if (!isEmployeeManagerMsg) return false;
        if (employeeFilter === 'all') return true;
        // If filtered by a specific employee
        return m.senderId === employeeFilter || m.recipientId === employeeFilter;
      });
    }
  }

  // Count unread for Manager
  const unreadFromBoss = messages.filter(
    (m) => m.senderRole === 'boss' && m.recipientRole === 'manager' && !m.read
  ).length;
  const unreadFromEmployees = messages.filter(
    (m) => m.senderRole === 'employee' && m.recipientRole === 'manager' && !m.read
  ).length;

  // Unread for current user in general
  const currentUnreadCount = currentUser.role === 'employee'
    ? messages.filter((m) => m.recipientRole === 'employee' && (!m.recipientId || m.recipientId === empId) && !m.read).length
    : currentUser.role === 'boss'
    ? unreadFromBoss
    : unreadFromEmployees + unreadFromBoss;

  // Sound chime tracking
  const prevUnreadRef = useRef<number>(currentUnreadCount);
  useEffect(() => {
    if (currentUnreadCount > prevUnreadRef.current) {
      playNotificationChime();
    }
    prevUnreadRef.current = currentUnreadCount;
  }, [currentUnreadCount]);

  // Submit new message
  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice('');

    if (!subject.trim()) {
      setErrorNotice('Please provide a subject line.');
      return;
    }
    if (!content.trim()) {
      setErrorNotice('Please write a message before sending.');
      return;
    }

    let recipientRole: 'manager' | 'boss' | 'employee' = 'manager';
    let recipientId: string | undefined = undefined;

    if (currentUser.role === 'boss') {
      recipientRole = 'manager';
      recipientId = 'mgr-1';
    } else if (currentUser.role === 'employee') {
      recipientRole = 'manager';
      recipientId = 'mgr-1';
    } else if (currentUser.role === 'manager') {
      if (managerTab === 'from-boss') {
        recipientRole = 'boss';
        recipientId = 'boss-1';
      } else {
        recipientRole = 'employee';
        recipientId = targetEmployeeId || (employees[0]?.id ?? '');
        if (!recipientId) {
          setErrorNotice('Please select an employee recipient.');
          return;
        }
      }
    }

    if (currentUser.role === 'platform_admin') return;

    onSendMessage({
      senderId: currentUser.role === 'employee' ? (currentUser.employeeId || currentUser.id) : currentUser.id,
      senderName: currentUser.name,
      senderRole: currentUser.role,
      recipientRole,
      recipientId,
      subject: subject.trim(),
      content: content.trim(),
      category: category || (currentUser.role === 'boss' ? 'directive' : currentUser.role === 'employee' ? 'inquiry' : 'general'),
    });

    setSubject('');
    setContent('');
    setSuccessNotice('Message dispatched successfully!');
    setTimeout(() => setSuccessNotice(''), 4000);
  };

  // Submit quick reply (for Manager, Employee, or Boss)
  const handleReplySubmit = (originalMsg: DirectMessage) => {
    if (!replyContent.trim()) return;

    let recipientRole: 'manager' | 'boss' | 'employee' = 'manager';
    let recipientId: string | undefined = undefined;

    if (currentUser.role === 'manager') {
      if (originalMsg.senderRole === 'boss') {
        recipientRole = 'boss';
        recipientId = originalMsg.senderId || 'boss-1';
      } else {
        recipientRole = 'employee';
        recipientId = originalMsg.senderId;
      }
    } else if (currentUser.role === 'employee') {
      recipientRole = 'manager';
      recipientId = originalMsg.senderId || 'mgr-1';
    } else if (currentUser.role === 'boss') {
      recipientRole = 'manager';
      recipientId = originalMsg.senderId || 'mgr-1';
    }

    if (currentUser.role === 'platform_admin') return;

    onSendMessage({
      senderId: currentUser.role === 'employee' ? (currentUser.employeeId || currentUser.id) : currentUser.id,
      senderName: currentUser.name,
      senderRole: currentUser.role,
      recipientRole,
      recipientId,
      subject: originalMsg.subject.startsWith('Re: ') ? originalMsg.subject : `Re: ${originalMsg.subject}`,
      content: replyContent.trim(),
      category: 'general',
      replyToId: originalMsg.id,
    });

    setReplyContent('');
    setReplyingToMsgId(null);
    setSuccessNotice(`Reply sent to ${originalMsg.senderName}!`);
    setTimeout(() => setSuccessNotice(''), 4000);
  };

  const getCategoryBadgeClass = (cat: MessageCategory) => {
    switch (cat) {
      case 'directive':
        return 'bg-amber-100 text-amber-900 border-amber-300 font-extrabold';
      case 'urgent':
        return 'bg-rose-100 text-rose-800 border-rose-200 font-bold';
      case 'payroll':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200 font-semibold';
      case 'leave':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200 font-semibold';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200 font-medium';
    }
  };

  return (
    <div className="space-y-6" id="messaging-center-container">
      {/* Manager Tab Selector (Boss vs Employees) */}
      {currentUser.role === 'manager' && (
        <div className="flex border-b border-slate-200 bg-white rounded-t-2xl px-4 pt-3 shadow-2xs gap-2">
          <button
            type="button"
            id="tab-comms-employees"
            onClick={() => {
              setManagerTab('from-employees');
              onMarkRead?.('manager');
            }}
            className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 cursor-pointer ${
              managerTab === 'from-employees'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-400 hover:text-slate-700'
            }`}
          >
            <User className="w-4 h-4 text-indigo-600" /> Staff Inquiries & Messages (Employees)
            {unreadFromEmployees > 0 && (
              <span className="px-1.5 py-0.5 bg-indigo-600 text-white text-[10px] font-extrabold rounded-full animate-bounce">
                {unreadFromEmployees}
              </span>
            )}
          </button>
          <button
            type="button"
            id="tab-comms-boss"
            onClick={() => {
              setManagerTab('from-boss');
              onMarkRead?.('manager', 'boss-1');
            }}
            className={`pb-3 px-4 font-bold text-xs sm:text-sm border-b-2 transition flex items-center gap-2 cursor-pointer ${
              managerTab === 'from-boss'
                ? 'border-amber-600 text-amber-900'
                : 'border-transparent text-slate-400 hover:text-slate-700'
            }`}
          >
            <Crown className="w-4 h-4 text-amber-600" /> Executive Directives (From Boss)
            {unreadFromBoss > 0 && (
              <span className="px-1.5 py-0.5 bg-amber-500 text-white text-[10px] font-extrabold rounded-full">
                {unreadFromBoss}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Employee Quick Info Header */}
      {currentUser.role === 'employee' && (
        <div className="bg-indigo-50/60 p-4 rounded-2xl border border-indigo-150 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-indigo-950 text-sm">
                Direct Communications with Operations Manager
              </h3>
              <p className="text-xs text-indigo-800/80 font-medium">
                Send confidential messages regarding shift hours, wage clarifications, or leave requests.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => playNotificationChime()}
            className="px-3 py-1.5 bg-white hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-indigo-200 transition cursor-pointer shadow-2xs"
            title="Test Sound Alert"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Test Sound Alert</span>
          </button>
        </div>
      )}

      {/* Main Grid: Composer & Message Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left / Composer Box */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 h-fit">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className={`p-2 rounded-xl text-white ${
                currentUser.role === 'boss'
                  ? 'bg-amber-600'
                  : currentUser.role === 'manager'
                  ? 'bg-slate-900'
                  : 'bg-indigo-600'
              }`}>
                {currentUser.role === 'boss' ? (
                  <Crown className="w-4 h-4" />
                ) : currentUser.role === 'manager' ? (
                  <Briefcase className="w-4 h-4" />
                ) : (
                  <MessageSquare className="w-4 h-4" />
                )}
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">
                  {currentUser.role === 'boss'
                    ? 'Send Directive to Manager'
                    : currentUser.role === 'employee'
                    ? 'Message Operations Manager'
                    : managerTab === 'from-boss'
                    ? 'Reply / Send Note to Boss'
                    : 'Dispatch Message to Staff Member'}
                </h3>
                <p className="text-[11px] text-slate-400 font-medium">
                  {currentUser.role === 'boss'
                    ? 'Direct executive communication channel'
                    : currentUser.role === 'employee'
                    ? 'Official queries, overtime, or schedule inquiries'
                    : 'Select employee and compose instructions or replies'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => playNotificationChime()}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              title="Test Bell Chime"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSendSubmit} className="space-y-4" id="form-send-message">
            {/* Category selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Message Category
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(currentUser.role === 'boss'
                  ? bossCategories
                  : currentUser.role === 'employee'
                  ? employeeCategories
                  : managerCategories
                ).map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`px-2.5 py-1 text-[11px] rounded-lg border transition cursor-pointer ${
                      category === cat.value
                        ? 'bg-slate-900 text-white border-slate-900 font-bold shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Target Employee selector if manager sending to employee */}
            {currentUser.role === 'manager' && managerTab === 'from-employees' && employees.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Select Employee Recipient
                </label>
                <select
                  value={targetEmployeeId}
                  onChange={(e) => {
                    setTargetEmployeeId(e.target.value);
                    setEmployeeFilter(e.target.value);
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-slate-900"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.email || `${emp.name.toLowerCase().replace(/\s+/g, '')}@company.com`})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Subject */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                required
                placeholder={
                  currentUser.role === 'boss'
                    ? 'e.g. Budget Cap on July Overtime'
                    : currentUser.role === 'employee'
                    ? 'e.g. Question regarding July 11th shift log'
                    : 'e.g. Work schedule confirmation for next week'
                }
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {/* Content */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Message Body
              </label>
              <textarea
                rows={4}
                required
                placeholder={
                  currentUser.role === 'boss'
                    ? 'State your executive instructions, audit review requests, or staffing directives...'
                    : currentUser.role === 'employee'
                    ? 'Detail your inquiry, advance query, or schedule question for the manager...'
                    : 'Write response, work guidelines, or wage clarification...'
                }
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-slate-900 leading-relaxed resize-none"
              />
            </div>

            {/* Notices */}
            <AnimatePresence>
              {errorNotice && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorNotice}</span>
                </motion.div>
              )}
              {successNotice && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 font-semibold flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successNotice}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              id="submit-send-message"
              className={`w-full py-2.5 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer ${
                currentUser.role === 'boss'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : currentUser.role === 'manager'
                  ? 'bg-slate-900 hover:bg-slate-800'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Send className="w-3.5 h-3.5" /> Send Message
            </button>
          </form>
        </div>

        {/* Right / Messages Timeline */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-500" />
                <h3 className="font-extrabold text-slate-900 text-sm">
                  Conversation History
                </h3>
                <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                  {relevantMessages.length} message(s)
                </span>
              </div>
              <div className="flex items-center gap-3">
                {/* Manager Staff Filter */}
                {currentUser.role === 'manager' && managerTab === 'from-employees' && employees.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Filter className="w-3 h-3 text-slate-400" />
                    <select
                      value={employeeFilter}
                      onChange={(e) => {
                        setEmployeeFilter(e.target.value);
                        if (e.target.value !== 'all') {
                          setTargetEmployeeId(e.target.value);
                        }
                      }}
                      className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none"
                    >
                      <option value="all">All Staff Members</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {onMarkRead && (
                  <button
                    type="button"
                    onClick={() => {
                      if (currentUser.role === 'employee') {
                        onMarkRead('employee', empId);
                      } else if (currentUser.role === 'manager') {
                        onMarkRead('manager', managerTab === 'from-boss' ? 'boss-1' : (employeeFilter !== 'all' ? employeeFilter : undefined));
                      } else {
                        onMarkRead('boss');
                      }
                    }}
                    className="text-xs text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>
            </div>

            {relevantMessages.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-500 font-semibold">No direct messages yet.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Use the composer on the left to start a conversation.</p>
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[520px] overflow-y-auto pr-1">
                {relevantMessages.map((msg) => {
                  const isSentByMe = msg.senderRole === currentUser.role &&
                    (currentUser.role !== 'employee' || msg.senderId === empId);
                  
                  return (
                    <div
                      key={msg.id}
                      className={`p-4 rounded-2xl border transition ${
                        !msg.read && !isSentByMe
                          ? 'bg-amber-50/40 border-amber-200 shadow-2xs'
                          : isSentByMe
                          ? 'bg-slate-50/80 border-slate-200'
                          : 'bg-white border-slate-200 shadow-2xs'
                      }`}
                    >
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold text-white shrink-0 ${
                            msg.senderRole === 'boss'
                              ? 'bg-amber-600'
                              : msg.senderRole === 'manager'
                              ? 'bg-slate-900'
                              : 'bg-indigo-600'
                          }`}>
                            {msg.senderRole === 'boss' ? (
                              <Crown className="w-3.5 h-3.5" />
                            ) : msg.senderRole === 'manager' ? (
                              'M'
                            ) : (
                              'E'
                            )}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-extrabold text-slate-900">
                                {msg.senderName}
                              </span>
                              <span className="text-[10px] text-slate-400 font-semibold uppercase">
                                ({msg.senderRole})
                              </span>
                              {isSentByMe && (
                                <span className="text-[9px] bg-slate-200 text-slate-700 px-1.5 rounded-full font-bold">
                                  You
                                </span>
                              )}
                              {!msg.read && !isSentByMe && (
                                <span className="text-[9px] bg-rose-500 text-white px-1.5 rounded-full font-extrabold uppercase animate-pulse">
                                  New
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(msg.createdAt).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] border uppercase ${getCategoryBadgeClass(msg.category)}`}>
                          {msg.category}
                        </span>
                      </div>

                      {/* Subject & Body */}
                      <div className="mt-1 pl-8">
                        <h4 className="text-xs font-bold text-slate-900 mb-1">
                          {msg.subject}
                        </h4>
                        <p className="text-xs text-slate-600 font-medium leading-relaxed whitespace-pre-line">
                          {msg.content}
                        </p>
                      </div>

                      {/* Universal Quick Reply Action (for Manager, Employee, or Boss) */}
                      {!isSentByMe && (
                        <div className="mt-3 pl-8 pt-2 border-t border-slate-100 flex flex-col gap-2">
                          {replyingToMsgId === msg.id ? (
                            <div className="space-y-2 mt-1">
                              <textarea
                                rows={2}
                                value={replyContent}
                                onChange={(e) => setReplyContent(e.target.value)}
                                placeholder={`Reply directly to ${msg.senderName}...`}
                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-slate-900 resize-none"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingToMsgId(null);
                                    setReplyContent('');
                                  }}
                                  className="px-2.5 py-1 text-slate-500 hover:text-slate-800 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReplySubmit(msg)}
                                  className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
                                >
                                  <CornerDownRight className="w-3 h-3" /> Send Reply
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingToMsgId(msg.id);
                                setReplyContent('');
                              }}
                              className="text-xs text-indigo-600 hover:text-indigo-800 font-bold self-start flex items-center gap-1 cursor-pointer"
                            >
                              <CornerDownRight className="w-3 h-3" /> Quick Reply
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Notice footer */}
          <div className="mt-6 pt-3 border-t border-slate-100 text-[11px] text-slate-400 font-medium flex items-center justify-between">
            <span>
              {currentUser.role === 'boss'
                ? 'Directives are delivered directly to the Operations Manager.'
                : currentUser.role === 'employee'
                ? 'Messages are confidential and delivered directly to the Operations Manager.'
                : 'Manager coordinates operations between Executive Boss and Staff.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
