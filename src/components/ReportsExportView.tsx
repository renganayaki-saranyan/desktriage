import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileSpreadsheet } from 'lucide-react';
import { TicketRecord } from '../types/ticket';
import {
  buildDailySummaryTxt,
  buildTicketsCsv,
  buildUrgentAlertsTxt,
  downloadTextFile,
} from '../utils/exports';

interface ReportsExportViewProps {
  tickets: TicketRecord[];
  categories: string[];
}

export const ReportsExportView: React.FC<ReportsExportViewProps> = ({
  tickets,
  categories,
}) => {
  const [copiedType, setCopiedType] = useState<'urgent' | 'summary' | null>(null);

  const urgentTxt = useMemo(() => buildUrgentAlertsTxt(tickets), [tickets]);
  const summaryTxt = useMemo(() => buildDailySummaryTxt(tickets), [tickets]);
  const csvContent = useMemo(() => buildTicketsCsv(tickets), [tickets]);

  const breakdown = useMemo(() => {
    const total = tickets.length || 1;
    const allCategoryNames = Array.from(
      new Set([...categories, ...tickets.map((t) => t.category)])
    );
    const rows = allCategoryNames
      .map((name) => {
        const count = tickets.filter((t) => t.category === name).length;
        const pct = Math.round((count / total) * 100);
        return { name, count, pct };
      })
      .filter((r) => r.count > 0 || (categories.includes(r.name) && tickets.length === 0));

    return {
      totalCount: tickets.length,
      rows,
    };
  }, [tickets, categories]);

  const handleCopy = async (kind: 'urgent' | 'summary', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setTimeout(() => setCopiedType((prev) => (prev === kind ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      {/* Simple Topic Counts */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Messages by Topic</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              A quick count of what customers are writing about today ({breakdown.totalCount} total messages).
            </p>
          </div>
          <button
            type="button"
            disabled={tickets.length === 0}
            onClick={() => downloadTextFile('tickets_export.csv', csvContent, 'text/csv;charset=utf-8')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Download Excel / CSV</span>
          </button>
        </div>

        {breakdown.rows.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">
            No messages yet. Add messages in Inbox &amp; Tickets to see counts here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pt-1">
            {breakdown.rows.map((row) => (
              <div key={row.name} className="space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-slate-700 truncate">{row.name}</span>
                  <span className="font-mono tabular-nums text-slate-600 shrink-0">
                    {row.count} ({row.pct}%)
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      row.name === 'Bug' ||
                      row.name === 'Outage & Performance' ||
                      row.name === 'Security & Privacy'
                        ? 'bg-red-600'
                        : row.name === 'Billing' || row.name === 'Account & Access'
                          ? 'bg-slate-900'
                          : 'bg-blue-600'
                    }`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Downloadable Daily Files */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Urgent Messages List</h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">urgent_alerts.txt</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('urgent', urgentTxt)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedType === 'urgent' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedType === 'urgent' ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile('urgent_alerts.txt', urgentTxt)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre className="p-5 font-mono text-xs leading-6 text-slate-800 bg-slate-50/70 overflow-x-auto flex-1 whitespace-pre-wrap">
            {urgentTxt}
          </pre>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Summary Report</h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">daily_summary.txt</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('summary', summaryTxt)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedType === 'summary' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedType === 'summary' ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile('daily_summary.txt', summaryTxt)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
          <pre className="p-5 font-mono text-xs leading-6 text-slate-800 bg-slate-50/70 overflow-x-auto flex-1 whitespace-pre-wrap">
            {summaryTxt}
          </pre>
        </section>
      </div>
    </div>
  );
};
