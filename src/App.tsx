import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  HelpCircle,
  Inbox,
  Mail,
  Menu,
  X,
} from 'lucide-react';
import { BatchImportView } from './components/BatchImportView';
import { BrandLogoBar, FIXED_LOGO } from './components/BrandLogo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RealWorldBlueprintView } from './components/RealWorldBlueprintView';
import { ReportsExportView } from './components/ReportsExportView';
import { TriageQueueView } from './components/TriageQueueView';
import { WelcomeLanding } from './components/WelcomeLanding';
import { INITIAL_DEMO_RECORDS } from './data/sampleTickets';
import {
  DEFAULT_CATEGORIES,
  TicketRecord,
  TicketSource,
  TriageAnalysis,
} from './types/ticket';
import { buildDailySummaryTxt, downloadTextFile } from './utils/exports';

type ActiveSection = 'queue' | 'batch' | 'reports' | 'blueprint';

const STORAGE_KEY = 'desktriage_tickets_v2';
const CATEGORIES_STORAGE_KEY = 'desktriage_categories_v1';

const NAV_ITEMS: Array<{ id: ActiveSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'queue', label: 'Inbox & Tickets', icon: Inbox },
  { id: 'batch', label: 'Check My Emails', icon: Mail },
  { id: 'reports', label: 'Daily Reports', icon: Download },
  { id: 'blueprint', label: 'How It Works', icon: HelpCircle },
];

const SECTION_LABELS: Record<ActiveSection, string> = {
  queue: 'Inbox & Tickets',
  batch: 'Check My Emails',
  reports: 'Daily Reports',
  blueprint: 'How It Works',
};

export default function App() {
  const [showWelcome, setShowWelcome] = useState(true);
  const [activeSection, setActiveSection] = useState<ActiveSection>('queue');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [categories, setCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(CATEGORIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 2) return parsed;
      }
    } catch {
      // Fallback to default taxonomy
    }
    return [...DEFAULT_CATEGORIES];
  });

  const [tickets, setTickets] = useState<TicketRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback to initial demo records
    }
    return INITIAL_DEMO_RECORDS;
  });

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    return INITIAL_DEMO_RECORDS[0]?.id ?? null;
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
    } catch {
      // Ignore storage quota errors
    }
  }, [tickets]);

  useEffect(() => {
    try {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
    } catch {
      // Ignore storage quota errors
    }
  }, [categories]);

  const existingMessageIds = useMemo(() => {
    const ids = new Set<string>();
    for (const t of tickets) {
      if (t.externalMessageId) ids.add(t.externalMessageId);
    }
    return ids;
  }, [tickets]);

  const nextSequenceNumber = (current: TicketRecord[]) => {
    const maxSeq = current.reduce((max, item) => Math.max(max, item.sequenceNumber || 0), 0);
    return maxSeq + 1;
  };

  const makeTicketId = (seq: number) => `T-${1000 + seq}`;

  const handleAddCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setCategories((prev) => {
      if (prev.some((c) => c.toLowerCase() === clean.toLowerCase())) return prev;
      return [...prev, clean];
    });
  };

  const handleRemoveCategory = (name: string) => {
    if ((DEFAULT_CATEGORIES as readonly string[]).includes(name)) return;
    setCategories((prev) => prev.filter((c) => c !== name));
  };

  const handleAnalyzeNew = async (text: string) => {
    setIsAnalyzing(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/tickets/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          model: 'gemini-3.5-flash-lite',
          allowFallback: true,
          categories,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not read that message.');
      }

      const analysis = data as TriageAnalysis;
      if (analysis.engine === 'keyword-fallback' && analysis.fallbackReason) {
        setErrorBanner(
          'AI service was busy, so your backup keyword rules sorted this message automatically.'
        );
      }

      setTickets((prev) => {
        const seq = nextSequenceNumber(prev);
        const newRecord: TicketRecord = {
          id: makeTicketId(seq),
          sequenceNumber: seq,
          text,
          category: analysis.category,
          urgent: analysis.urgent,
          priority: analysis.priority,
          sentiment: analysis.sentiment,
          reason: analysis.reason,
          reply: analysis.reply,
          engine: analysis.engine,
          modelUsed: analysis.modelUsed,
          fallbackReason: analysis.fallbackReason,
          latencyMs: analysis.latencyMs,
          status: 'Open',
          source: 'Manual',
          createdAt: new Date().toISOString(),
        };
        setSelectedId(newRecord.id);
        return [newRecord, ...prev];
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleProcessStructuredBatch = async (
    items: Array<{
      text: string;
      subject?: string;
      sender?: string;
      externalMessageId?: string;
    }>,
    source: TicketSource,
    options?: {
      onProgress?: (processed: number, total: number) => void;
      shouldStop?: () => boolean;
    }
  ): Promise<number> => {
    const CHUNK_SIZE = 50;
    let totalProcessed = 0;

    for (let offset = 0; offset < items.length; offset += CHUNK_SIZE) {
      if (options?.shouldStop?.()) break;

      const chunk = items.slice(offset, offset + CHUNK_SIZE);
      const res = await fetch('/api/tickets/analyze-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tickets: chunk.map((i) => ({
            text: i.text,
            sender: i.sender,
            subject: i.subject,
          })),
          model: 'gemini-3.5-flash-lite',
          allowFallback: true,
          categories,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not sort those messages.');
      }

      const batchResults = Array.isArray(data.results)
        ? (data.results as Array<{ text: string } & TriageAnalysis>)
        : [];

      setTickets((prev) => {
        const baseTickets =
          offset === 0 && (source === 'Gmail' || source === 'Email Upload')
            ? prev.filter((t) => t.source !== 'Sample')
            : prev;
        const existingIds = new Set(
          baseTickets.map((t) => t.externalMessageId).filter((id): id is string => Boolean(id))
        );
        let seq = nextSequenceNumber(baseTickets);
        const now = Date.now();
        const additions: TicketRecord[] = [];
        batchResults.forEach((resItem, idx) => {
          const meta = chunk[idx];
          if (meta?.externalMessageId && existingIds.has(meta.externalMessageId)) {
            return;
          }
          const currentSeq = seq++;
          additions.push({
            id: makeTicketId(currentSeq),
            sequenceNumber: currentSeq,
            text: resItem.text,
            subject: meta?.subject,
            sender: meta?.sender,
            externalMessageId: meta?.externalMessageId,
            category: resItem.category,
            urgent: resItem.urgent,
            priority: resItem.priority,
            sentiment: resItem.sentiment,
            reason: resItem.reason,
            reply: resItem.reply,
            engine: resItem.engine,
            modelUsed: resItem.modelUsed,
            fallbackReason: resItem.fallbackReason,
            latencyMs: resItem.latencyMs,
            status: 'Open',
            source,
            createdAt: new Date(now + idx).toISOString(),
          });
        });
        if (offset === 0 && additions[0]) {
          setSelectedId(additions[0].id);
        }
        return [...additions.reverse(), ...baseTickets];
      });

      totalProcessed += batchResults.length;
      options?.onProgress?.(totalProcessed, items.length);
    }

    return totalProcessed;
  };

  const handleUpdateReply = (id: string, reply: string) => {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, reply } : t)));
  };

  const handleUpdateSender = (id: string, sender: string) => {
    setTickets((prev) => prev.map((t) => (t.id === id ? { ...t, sender } : t)));
  };

  const handleRewriteReply = async (id: string) => {
    const target = tickets.find((t) => t.id === id);
    if (!target) return;
    setErrorBanner(null);
    const res = await fetch('/api/tickets/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: target.text,
        sender: target.sender,
        subject: target.subject,
        model: 'gemini-3.5-flash-lite',
        allowFallback: true,
        categories,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error || 'Could not rewrite that reply.');
      return;
    }
    const analysis = data as TriageAnalysis;
    setTickets((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              category: analysis.category,
              urgent: analysis.urgent,
              priority: analysis.priority,
              sentiment: analysis.sentiment,
              reason: analysis.reason,
              reply: analysis.reply,
              engine: analysis.engine,
              modelUsed: analysis.modelUsed,
              fallbackReason: analysis.fallbackReason,
              latencyMs: analysis.latencyMs,
            }
          : item
      )
    );
  };

  const handleToggleStatus = (id: string) => {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: t.status === 'Resolved' ? 'Open' : 'Resolved' } : t
      )
    );
  };

  const handleBulkSetStatus = (ids: string[], status: 'Open' | 'Resolved') => {
    const targetSet = new Set(ids);
    setTickets((prev) =>
      prev.map((t) => (targetSet.has(t.id) ? { ...t, status } : t))
    );
  };

  const handleBulkDeleteTickets = (ids: string[]) => {
    const targetSet = new Set(ids);
    setTickets((prev) => {
      const next = prev.filter((t) => !targetSet.has(t.id));
      if (selectedId && targetSet.has(selectedId)) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleDeleteTicket = (id: string) => {
    setTickets((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleClearQueue = () => {
    setTickets([]);
    setSelectedId(null);
  };

  const handleLoadDemo = () => {
    setTickets(INITIAL_DEMO_RECORDS);
    setSelectedId(INITIAL_DEMO_RECORDS[0]?.id ?? null);
    setErrorBanner(null);
  };

  const urgentCount = tickets.filter((t) => t.urgent && t.status === 'Open').length;

  const handleEnterWorkspace = (section?: 'queue' | 'batch') => {
    if (section) {
      setActiveSection(section);
    }
    setShowWelcome(false);
  };

  if (showWelcome) {
    return (
      <>
        <WelcomeLanding onEnterWorkspace={handleEnterWorkspace} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center border-b border-slate-200">
          <BrandLogoBar />
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'queue' && urgentCount > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-red-300' : 'text-red-600 font-semibold'
                    }`}
                  >
                    {urgentCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-slate-200 text-xs text-slate-500 space-y-2.5">
          <div className="space-y-1">
            <div className="font-medium text-slate-700">Today&apos;s Inbox</div>
            <div className="tabular-nums">
              {tickets.length} messages · {urgentCount} urgent
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowWelcome(true)}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
          >
            &larr; Welcome Page
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col z-50">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <BrandLogoBar />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="mt-auto p-5 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setShowWelcome(true);
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
              >
                &larr; Welcome Page
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden w-7 h-7 rounded-md overflow-hidden border border-slate-200 bg-white shrink-0">
              <img
                src={FIXED_LOGO.src}
                alt={FIXED_LOGO.alt}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover ${FIXED_LOGO.cropClass}`}
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span className="hidden sm:inline font-medium text-slate-700">Customer Support Helper</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {SECTION_LABELS[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() =>
                downloadTextFile('daily_summary.txt', buildDailySummaryTxt(tickets))
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Download Summary
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          {activeSection === 'queue' && (
            <TriageQueueView
              tickets={tickets}
              categories={categories}
              onAddCategory={handleAddCategory}
              onRemoveCategory={handleRemoveCategory}
              selectedId={selectedId}
              onSelectTicket={setSelectedId}
              onAnalyzeNew={handleAnalyzeNew}
              onUpdateReply={handleUpdateReply}
              onUpdateSender={handleUpdateSender}
              onRewriteReply={handleRewriteReply}
              onToggleStatus={handleToggleStatus}
              onBulkSetStatus={handleBulkSetStatus}
              onBulkDeleteTickets={handleBulkDeleteTickets}
              onDeleteTicket={handleDeleteTicket}
              onClearQueue={handleClearQueue}
              onLoadDemo={handleLoadDemo}
              onOpenMailSync={() => setActiveSection('batch')}
              isAnalyzing={isAnalyzing}
              errorBanner={errorBanner}
              onDismissError={() => setErrorBanner(null)}
            />
          )}

          {activeSection === 'batch' && (
            <BatchImportView
              existingMessageIds={existingMessageIds}
              onProcessStructuredBatch={handleProcessStructuredBatch}
              onSwitchToQueue={() => setActiveSection('queue')}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsExportView tickets={tickets} categories={categories} />
          )}

          {activeSection === 'blueprint' && <RealWorldBlueprintView />}
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
