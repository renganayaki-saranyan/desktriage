import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';

function extractEmailAddress(sender?: string): string {
  if (!sender) return '';
  const bracketMatch = sender.match(/<([^>\s]+@[^>\s]+)>/);
  if (bracketMatch?.[1]) return bracketMatch[1];
  const plainMatch = sender.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return plainMatch?.[0] ?? '';
}
import { QUICK_TEST_PRESETS } from '../data/sampleTickets';
import { DEFAULT_CATEGORIES, TicketRecord } from '../types/ticket';

interface TriageQueueViewProps {
  tickets: TicketRecord[];
  categories: string[];
  onAddCategory: (name: string) => void;
  onRemoveCategory: (name: string) => void;
  selectedId: string | null;
  onSelectTicket: (id: string) => void;
  onAnalyzeNew: (text: string) => Promise<void>;
  onUpdateReply: (id: string, reply: string) => void;
  onUpdateSender: (id: string, sender: string) => void;
  onRewriteReply: (id: string) => Promise<void>;
  onToggleStatus: (id: string) => void;
  onBulkSetStatus: (ids: string[], status: 'Open' | 'Resolved') => void;
  onBulkDeleteTickets: (ids: string[]) => void;
  onDeleteTicket: (id: string) => void;
  onClearQueue: () => void;
  onLoadDemo: () => void;
  onOpenMailSync: () => void;
  isAnalyzing: boolean;
  errorBanner: string | null;
  onDismissError: () => void;
}

export const TriageQueueView: React.FC<TriageQueueViewProps> = ({
  tickets,
  categories,
  onAddCategory,
  onRemoveCategory,
  selectedId,
  onSelectTicket,
  onAnalyzeNew,
  onUpdateReply,
  onUpdateSender,
  onRewriteReply,
  onToggleStatus,
  onBulkSetStatus,
  onBulkDeleteTickets,
  onDeleteTicket,
  onClearQueue,
  onLoadDemo,
  onOpenMailSync,
  isAnalyzing,
  errorBanner,
  onDismissError,
}) => {
  const [draftInput, setDraftInput] = useState('');
  const [viewFilter, setViewFilter] = useState<'All' | 'Urgent' | 'Open' | 'Resolved'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rewritingId, setRewritingId] = useState<string | null>(null);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [showTopics, setShowTopics] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  const metrics = useMemo(() => {
    const total = tickets.length;
    const urgent = tickets.filter((t) => t.urgent && t.status === 'Open').length;
    const resolved = tickets.filter((t) => t.status === 'Resolved').length;
    return { total, urgent, resolved };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (viewFilter === 'Urgent' && !t.urgent) return false;
      if (viewFilter === 'Open' && t.status !== 'Open') return false;
      if (viewFilter === 'Resolved' && t.status !== 'Resolved') return false;
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (q) {
        return (
          t.text.toLowerCase().includes(q) ||
          (t.subject?.toLowerCase().includes(q) ?? false) ||
          (t.sender?.toLowerCase().includes(q) ?? false) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tickets, viewFilter, categoryFilter, searchQuery]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) ?? filteredTickets[0] ?? null,
    [tickets, filteredTickets, selectedId]
  );

  const visibleCheckedIds = useMemo(
    () => filteredTickets.filter((t) => checkedIds.has(t.id)).map((t) => t.id),
    [filteredTickets, checkedIds]
  );

  const allVisibleChecked =
    filteredTickets.length > 0 && visibleCheckedIds.length === filteredTickets.length;

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCheckAllVisible = () => {
    if (allVisibleChecked) {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        for (const t of filteredTickets) next.delete(t.id);
        return next;
      });
    } else {
      setCheckedIds((prev) => {
        const next = new Set(prev);
        for (const t of filteredTickets) next.add(t.id);
        return next;
      });
    }
  };

  const handleBulkMarkDone = () => {
    const ids = visibleCheckedIds.length > 0 ? visibleCheckedIds : filteredTickets.filter((t) => t.status === 'Open').map((t) => t.id);
    if (ids.length === 0) return;
    onBulkSetStatus(ids, 'Resolved');
    setCheckedIds(new Set());
  };

  const handleBulkReopen = () => {
    if (visibleCheckedIds.length === 0) return;
    onBulkSetStatus(visibleCheckedIds, 'Open');
    setCheckedIds(new Set());
  };

  const handleBulkDelete = () => {
    if (visibleCheckedIds.length === 0) return;
    onBulkDeleteTickets(visibleCheckedIds);
    setCheckedIds(new Set());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftInput.trim();
    if (!trimmed || isAnalyzing) return;
    await onAnalyzeNew(trimmed);
    setDraftInput('');
  };

  const handleCopyReply = async (id: string, reply: string) => {
    try {
      await navigator.clipboard.writeText(reply);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    onAddCategory(trimmed);
    setNewCategoryInput('');
  };

  const openFilteredCount = filteredTickets.filter((t) => t.status === 'Open').length;

  return (
    <div className="space-y-6">
      {/* Simple 3-Step Intro + Numbers */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">All Messages</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.total}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Total emails &amp; tickets</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Needs Quick Action</div>
          <div className="mt-1 text-2xl font-semibold text-red-600 tabular-nums">
            {metrics.urgent}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Open urgent problems</div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Completed</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums">
            {metrics.resolved}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Marked as done</div>
        </div>
      </section>

      {errorBanner && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-xs font-medium text-amber-800 hover:text-amber-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Close
          </button>
        </div>
      )}

      {/* Simple Message Box */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Check a Customer Message
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Type or paste a message below. The app automatically picks the topic, checks if it is urgent, and drafts a polite reply for you to review (nothing is sent automatically).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMailSync}
              className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Upload File or Connect Gmail
            </button>
            <button
              type="button"
              onClick={() => setShowTopics((v) => !v)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showTopics ? 'Hide Topics' : `Topics (${categories.length})`}
            </button>
          </div>
        </div>

        {showTopics && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
            <div className="text-xs text-slate-600">
              Messages are sorted into these topics. You can add your own topic below:
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
              {categories.map((cat) => {
                const isDefault = (DEFAULT_CATEGORIES as readonly string[]).includes(cat);
                return (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-md"
                  >
                    <span>{cat}</span>
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => onRemoveCategory(cat)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove ${cat}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
            <form onSubmit={handleCreateCategory} className="flex items-center gap-2">
              <input
                type="text"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                placeholder="Add a custom topic (e.g. Warranty)..."
                maxLength={40}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md w-60 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!newCategoryInput.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <textarea
            rows={2}
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            placeholder="Example: I was charged twice for my order today, please help..."
            className="w-full px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Try an example:</span>
              {QUICK_TEST_PRESETS.slice(0, 3).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDraftInput(preset.text)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={isAnalyzing || !draftInput.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Reading...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Check &amp; Write Reply</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Inbox List + Reply Box */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['All', 'Urgent', 'Open', 'Resolved'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setViewFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewFilter === tab
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'Urgent'
                    ? 'Urgent Only'
                    : tab === 'Open'
                      ? 'Needs Reply'
                      : tab === 'Resolved'
                        ? 'Done'
                        : 'All'}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by topic"
              className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="All">All Topics</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages..."
                className="pl-8 pr-3 py-1.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md w-48 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            {visibleCheckedIds.length > 0 ? (
              <>
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  {visibleCheckedIds.length} selected
                </span>
                <button
                  type="button"
                  onClick={handleBulkMarkDone}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mark Done ({visibleCheckedIds.length})
                </button>
                <button
                  type="button"
                  onClick={handleBulkReopen}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Needs Reply
                </button>
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Remove
                </button>
              </>
            ) : (
              <>
                {openFilteredCount > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkMarkDone}
                    className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Mark All Done ({openFilteredCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLoadDemo}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Load Examples
                </button>
                {tickets.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearQueue}
                    className="text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {tickets.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <h3 className="text-base font-semibold text-slate-900">Your inbox is empty</h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Type a customer message above, or go to Check My Emails to pull messages from your Gmail.
            </p>
            <button
              type="button"
              onClick={onLoadDemo}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            >
              Show Example Messages
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
            {/* Simple Message List */}
            <div className="xl:col-span-7 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={allVisibleChecked}
                        onChange={toggleCheckAllVisible}
                        aria-label="Select all visible messages"
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Message</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Topic</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
                    <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                        No messages match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((ticket) => {
                      const isSelected = selectedTicket?.id === ticket.id;
                      const isChecked = checkedIds.has(ticket.id);
                      return (
                        <tr
                          key={ticket.id}
                          onClick={() => onSelectTicket(ticket.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td
                            className="py-3 pl-4 pr-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleCheck(ticket.id)}
                              aria-label={`Select message ${ticket.id}`}
                              className="rounded border-slate-300 text-blue-600 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-3 max-w-xs">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {ticket.subject || ticket.text}
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {ticket.sender ? `From ${ticket.sender}` : ticket.source}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                            {ticket.category}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {ticket.urgent ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>Urgent</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Normal</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-xs whitespace-nowrap">
                            <span
                              className={
                                ticket.status === 'Resolved'
                                  ? 'font-medium text-emerald-700'
                                  : 'font-medium text-slate-700'
                              }
                            >
                              {ticket.status === 'Resolved' ? 'Done' : 'Needs Reply'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Clean Reply Box */}
            <div className="xl:col-span-5 p-5 bg-slate-50/40">
              {selectedTicket ? (
                <div className="space-y-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-800">{selectedTicket.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={selectedTicket.urgent ? 'text-red-600 font-semibold' : ''}>
                        {selectedTicket.urgent ? 'Urgent' : 'Normal'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Customer feels {selectedTicket.sentiment.toLowerCase()}</span>
                    </div>

                    {selectedTicket.subject && (
                      <h3 className="mt-2 text-sm font-semibold text-slate-900">
                        {selectedTicket.subject}
                      </h3>
                    )}
                    {selectedTicket.sender && (
                      <div className="text-xs text-slate-500 mt-0.5">
                        From: {selectedTicket.sender}
                      </div>
                    )}
                    <p className="mt-2 text-sm text-slate-700 leading-relaxed bg-white p-3 border border-slate-200 rounded-md">
                      {selectedTicket.text}
                    </p>
                  </div>

                  <div className="text-xs text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-800">Why this priority: </span>
                    {selectedTicket.reason}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`reply-${selectedTicket.id}`}
                        className="text-xs font-semibold text-slate-800"
                      >
                        Suggested Draft Reply
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={rewritingId === selectedTicket.id}
                          onClick={async () => {
                            setRewritingId(selectedTicket.id);
                            try {
                              await onRewriteReply(selectedTicket.id);
                            } finally {
                              setRewritingId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-md cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              rewritingId === selectedTicket.id ? 'animate-spin' : ''
                            }`}
                          />
                          <span>{rewritingId === selectedTicket.id ? 'Rewriting...' : 'Rewrite'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyReply(selectedTicket.id, selectedTicket.reply)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                        >
                          {copiedId === selectedTicket.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Reply</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`to-${selectedTicket.id}`}
                        className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0"
                      >
                        Reply to (To):
                      </label>
                      <input
                        id={`to-${selectedTicket.id}`}
                        type="email"
                        value={
                          selectedTicket.sender ?? extractEmailAddress(selectedTicket.text)
                        }
                        onChange={(e) => onUpdateSender(selectedTicket.id, e.target.value)}
                        placeholder="No sender email in file — type email to fill To"
                        className="flex-1 min-w-0 px-2.5 py-1 text-xs font-mono text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <textarea
                      id={`reply-${selectedTicket.id}`}
                      rows={4}
                      value={selectedTicket.reply}
                      onChange={(e) => onUpdateReply(selectedTicket.id, e.target.value)}
                      className="w-full px-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                    />
                    {(() => {
                      const replyToEmail =
                        extractEmailAddress(selectedTicket.sender) ||
                        extractEmailAddress(selectedTicket.text);
                      const replySubject = selectedTicket.subject
                        ? selectedTicket.subject.toLowerCase().startsWith('re:')
                          ? selectedTicket.subject
                          : `Re: ${selectedTicket.subject}`
                        : 'Re: Support Request';
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                                replyToEmail
                              )}&su=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(
                                selectedTicket.reply
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open Draft in Gmail</span>
                            </a>
                            {replyToEmail && (
                              <a
                                href={`mailto:${encodeURIComponent(
                                  replyToEmail
                                )}?subject=${encodeURIComponent(
                                  replySubject
                                )}&body=${encodeURIComponent(selectedTicket.reply)}`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>Default Mail App</span>
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                    <p className="text-xs text-slate-500">
                      Draft only — nothing is sent automatically. Open in Gmail or your mail app to review and press Send.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(selectedTicket.id)}
                      className={`px-4 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedTicket.status === 'Resolved'
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          : 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {selectedTicket.status === 'Resolved' ? 'Move Back to Inbox' : 'Mark as Done'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteTicket(selectedTicket.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  Click any message on the left to read it and copy the suggested reply.
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
