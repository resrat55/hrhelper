import React, { useMemo, useState } from 'react';
import {
  Megaphone,
  MessageSquare,
  Send,
  Trash2,
  Pin,
  Pencil,
  Check,
  X,
  Crown,
  Shield,
  User,
  Search,
  AlertTriangle,
  Info,
  Sparkles,
} from 'lucide-react';
import {
  AuthUser,
  CompanyAnnouncement,
  AnnouncementPriority,
  AnnouncementComment,
} from '../types';
import InfoTip from './InfoTip';

interface AnnouncementsPanelProps {
  announcements: CompanyAnnouncement[];
  currentUser: AuthUser;
  onCreateAnnouncement?: (data: {
    title: string;
    content: string;
    priority: AnnouncementPriority;
    pinned: boolean;
  }) => Promise<void> | void;
  onUpdateAnnouncement?: (announcement: CompanyAnnouncement) => Promise<void> | void;
  onDeleteAnnouncement?: (announcementId: string) => Promise<void> | void;
  onAddComment: (announcementId: string, content: string) => Promise<void> | void;
  onDeleteComment?: (announcementId: string, commentId: string) => Promise<void> | void;
}

const PRIORITY_META: Record<
  AnnouncementPriority,
  { label: string; badgeClass: string; borderClass: string }
> = {
  normal: {
    label: 'General',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    borderClass: 'border-slate-200',
  },
  important: {
    label: 'Important',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    borderClass: 'border-amber-200',
  },
  urgent: {
    label: 'Urgent',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    borderClass: 'border-rose-200',
  },
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function parseErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) return String(parsed.error);
  } catch {}
  return raw || fallback;
}

function RoleBadge({ role }: { role: 'boss' | 'manager' | 'employee' }) {
  if (role === 'boss') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
        <Crown className="w-2.5 h-2.5" /> Boss
      </span>
    );
  }
  if (role === 'manager') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
        <Shield className="w-2.5 h-2.5" /> Manager
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
      <User className="w-2.5 h-2.5" /> Staff
    </span>
  );
}

export default function AnnouncementsPanel({
  announcements,
  currentUser,
  onCreateAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
  onAddComment,
  onDeleteComment,
}: AnnouncementsPanelProps) {
  const canManage = currentUser.role === 'boss' || currentUser.role === 'manager';

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('normal');
  const [pinned, setPinned] = useState(false);
  const [editing, setEditing] = useState<CompanyAnnouncement | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | AnnouncementPriority>('all');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentSubmittingId, setCommentSubmittingId] = useState<string | null>(null);
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedAnnouncements = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...announcements]
      .filter((a) => (priorityFilter === 'all' ? true : a.priority === priorityFilter))
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.authorName.toLowerCase().includes(q) ||
          (a.comments || []).some((c) => c.content.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1;
        }
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [announcements, priorityFilter, searchTerm]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (type === 'success') {
      setTimeout(() => {
        setFeedback((prev) => (prev?.text === text ? null : prev));
      }, 4000);
    }
  };

  const resetComposer = () => {
    setTitle('');
    setContent('');
    setPriority('normal');
    setPinned(false);
    setEditing(null);
    setShowComposer(false);
  };

  const handleStartEdit = (ann: CompanyAnnouncement) => {
    setEditing(ann);
    setTitle(ann.title);
    setContent(ann.content);
    setPriority(ann.priority);
    setPinned(Boolean(ann.pinned));
    setShowComposer(true);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle) {
      showNotice('error', 'Please enter an announcement title.');
      return;
    }
    if (!trimmedContent) {
      showNotice('error', 'Please enter the announcement message.');
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      if (editing && onUpdateAnnouncement) {
        await onUpdateAnnouncement({
          ...editing,
          title: trimmedTitle,
          content: trimmedContent,
          priority,
          pinned,
          updatedAt: new Date().toISOString(),
        });
        resetComposer();
        showNotice('success', `Updated announcement "${trimmedTitle}".`);
      } else if (onCreateAnnouncement) {
        await onCreateAnnouncement({
          title: trimmedTitle,
          content: trimmedContent,
          priority,
          pinned,
        });
        resetComposer();
        showNotice('success', `Published announcement "${trimmedTitle}" for everyone.`);
      }
    } catch (err) {
      showNotice('error', parseErrorMessage(err, 'Failed to save announcement.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (ann: CompanyAnnouncement) => {
    if (!onDeleteAnnouncement) return;
    try {
      await onDeleteAnnouncement(ann.id);
      setConfirmDeleteId(null);
      if (editing?.id === ann.id) resetComposer();
      showNotice('success', `Deleted announcement "${ann.title}".`);
    } catch (err) {
      showNotice('error', parseErrorMessage(err, 'Failed to delete announcement.'));
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent, announcementId: string) => {
    e.preventDefault();
    const draft = (commentDrafts[announcementId] || '').trim();
    if (!draft) return;
    setCommentSubmittingId(announcementId);
    setFeedback(null);
    try {
      await onAddComment(announcementId, draft);
      setCommentDrafts((prev) => ({ ...prev, [announcementId]: '' }));
      setExpandedComments((prev) => ({ ...prev, [announcementId]: true }));
    } catch (err) {
      showNotice('error', parseErrorMessage(err, 'Failed to post comment.'));
    } finally {
      setCommentSubmittingId(null);
    }
  };

  const canDeleteComment = (comment: AnnouncementComment) => {
    if (canManage) return true;
    return comment.authorId === currentUser.id;
  };

  return (
    <div className="space-y-6" id="company-announcements-panel">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Megaphone className="w-5 h-5" />
          </div>
          <div className="flex items-center">
            <h3 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span>Company Announcements</span>
              <InfoTip
                text={
                  canManage
                    ? 'Post updates visible to all managers, owners, and staff. Everyone can comment below each post.'
                    : 'Updates from your Manager & Boss. Join the conversation by commenting on any announcement.'
                }
              />
            </h3>
          </div>
        </div>

        {canManage && onCreateAnnouncement && (
          <button
            type="button"
            id="toggle-new-announcement-button"
            onClick={() => {
              if (showComposer) {
                resetComposer();
              } else {
                setEditing(null);
                setShowComposer(true);
              }
            }}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-xs"
          >
            {showComposer ? (
              <>
                <X className="w-4 h-4" /> Cancel
              </>
            ) : (
              <>
                <Megaphone className="w-4 h-4" /> New Announcement
              </>
            )}
          </button>
        )}
      </div>

      {/* Feedback Notice */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Create / Edit Composer (Manager & Boss only) */}
      {canManage && showComposer && (
        <form
          onSubmit={handleSubmit}
          id="announcement-composer-form"
          className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              {editing ? 'Edit Announcement' : 'Create Company Announcement'}
            </h4>
            <button
              type="button"
              onClick={resetComposer}
              className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Close
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              placeholder="e.g. Updated Holiday Schedule, Team Meeting Tomorrow..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Message <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={3000}
              rows={4}
              placeholder="Write the full announcement for everyone..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none resize-y"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-600">Priority:</span>
              {(['normal', 'important', 'urgent'] as AnnouncementPriority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    priority === p
                      ? p === 'urgent'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : p === 'important'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {PRIORITY_META[p].label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
              />
              <Pin className="w-3.5 h-3.5 text-indigo-600" />
              <span>Pin to top</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={resetComposer}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : editing ? 'Save Changes' : 'Publish Announcement'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search announcements or comments..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'urgent', 'important', 'normal'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setPriorityFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                priorityFilter === f
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {f === 'all' ? `All (${announcements.length})` : PRIORITY_META[f].label}
            </button>
          ))}
        </div>
      </div>

      {/* Announcements List */}
      {sortedAnnouncements.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto mb-3">
            <Info className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-extrabold text-slate-800">No announcements yet</h4>
          <p className="text-xs text-slate-500 mt-1">
            {canManage
              ? 'Click "New Announcement" above to share an update with your team.'
              : 'Announcements posted by your Manager or Boss will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedAnnouncements.map((ann) => {
            const pMeta = PRIORITY_META[ann.priority || 'normal'];
            const comments = Array.isArray(ann.comments) ? ann.comments : [];
            const isCommentsOpen = expandedComments[ann.id] ?? comments.length <= 3;

            return (
              <article
                key={ann.id}
                className={`bg-white rounded-2xl border ${pMeta.borderClass} shadow-xs overflow-hidden`}
              >
                <div className="p-5 sm:p-6 space-y-3">
                  {/* Top meta */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {ann.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold">
                            <Pin className="w-2.5 h-2.5" /> Pinned
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${pMeta.badgeClass}`}>
                          {pMeta.label}
                        </span>
                        <RoleBadge role={ann.authorRole} />
                        <span className="text-[11px] font-semibold text-slate-500">
                          {ann.authorName}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          • {formatTimestamp(ann.createdAt)}
                        </span>
                      </div>
                      <h4 className="text-base font-extrabold text-slate-900 leading-snug">
                        {ann.title}
                      </h4>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0">
                        {onUpdateAnnouncement && (
                          <button
                            type="button"
                            onClick={() => handleStartEdit(ann)}
                            className="p-1.5 rounded-lg hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 transition cursor-pointer"
                            title="Edit announcement"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {onDeleteAnnouncement &&
                          (confirmDeleteId === ann.id ? (
                            <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                              <span className="text-[10px] font-bold text-rose-700">Delete?</span>
                              <button
                                type="button"
                                onClick={() => handleDelete(ann)}
                                className="px-1.5 py-0.5 bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 bg-white text-slate-600 border border-slate-200 rounded text-[10px] font-bold cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(ann.id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                              title="Delete announcement"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {ann.content}
                  </p>
                </div>

                {/* Comments Section */}
                <div className="bg-slate-50/80 border-t border-slate-100 px-5 sm:px-6 py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedComments((prev) => ({
                          ...prev,
                          [ann.id]: !isCommentsOpen,
                        }))
                      }
                      className="text-xs font-extrabold text-slate-700 hover:text-indigo-600 flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                      <span>
                        {comments.length} {comments.length === 1 ? 'Comment' : 'Comments'}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {isCommentsOpen ? '(Hide)' : '(Show)'}
                      </span>
                    </button>
                  </div>

                  {isCommentsOpen && comments.length > 0 && (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="bg-white border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-2"
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-900">
                                {comment.authorName}
                              </span>
                              <RoleBadge role={comment.authorRole} />
                              <span className="text-[10px] text-slate-400">
                                {formatTimestamp(comment.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                              {comment.content}
                            </p>
                          </div>

                          {onDeleteComment && canDeleteComment(comment) && (
                            <button
                              type="button"
                              onClick={() => onDeleteComment(ann.id, comment.id)}
                              className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition shrink-0 cursor-pointer"
                              title="Delete comment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add comment input (available to everyone) */}
                  <form
                    onSubmit={(e) => handleCommentSubmit(e, ann.id)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={commentDrafts[ann.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [ann.id]: e.target.value }))
                      }
                      maxLength={1000}
                      placeholder="Write a comment..."
                      className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                    <button
                      type="submit"
                      disabled={
                        commentSubmittingId === ann.id || !(commentDrafts[ann.id] || '').trim()
                      }
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{commentSubmittingId === ann.id ? 'Posting...' : 'Comment'}</span>
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
