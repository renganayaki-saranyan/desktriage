import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Loader2,
  Mail,
  Play,
  RotateCcw,
  Square,
  Upload,
} from 'lucide-react';
import { SAMPLE_INCOMING_TICKETS } from '../data/sampleTickets';
import { TicketSource } from '../types/ticket';
import { ParsedEmailFileItem, parseCsvTickets, parseEmlContent } from '../utils/emailParser';
import { GmailSyncPanel } from './GmailSyncPanel';

interface BatchImportViewProps {
  existingMessageIds: Set<string>;
  onProcessStructuredBatch: (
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
  ) => Promise<number>;
  onSwitchToQueue: () => void;
}

const BATCH_SIZE = 50;

type ExportRange = 'all' | 'today' | '7d' | '30d';

function buildGmailExportScript(range: ExportRange): string {
  const query =
    range === 'today'
      ? 'in:inbox newer_than:1d'
      : range === '7d'
        ? 'in:inbox newer_than:7d'
        : range === '30d'
          ? 'in:inbox newer_than:30d'
          : 'in:inbox';

  return `function exportGmailDayByDay() {
  var sheet = SpreadsheetApp.create("Gmail_Day_By_Day_Export").getActiveSheet();
  var rows = [["date", "subject", "from", "body"]];
  var threads = GmailApp.search("${query}", 0, 300);
  for (var i = 0; i < threads.length; i++) {
    var msg = threads[i].getMessages().pop();
    rows.push([
      Utilities.formatDate(msg.getDate(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm"),
      msg.getSubject() || "",
      msg.getFrom() || "",
      (msg.getPlainBody() || "").slice(0, 3000)
    ]);
  }
  sheet.getRange(1, 1, rows.length, 4).setValues(rows);
  Logger.log("Saved to Google Drive: " + sheet.getParent().getUrl());
}`;
}

export const BatchImportView: React.FC<BatchImportViewProps> = ({
  existingMessageIds,
  onProcessStructuredBatch,
  onSwitchToQueue,
}) => {
  const [mode, setMode] = useState<'file' | 'gmail'>('file');
  const [batchText, setBatchText] = useState(SAMPLE_INCOMING_TICKETS.join('\n'));
  const [parsedEmails, setParsedEmails] = useState<ParsedEmailFileItem[] | null>(null);
  const [nextIndex, setNextIndex] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showExportHelp, setShowExportHelp] = useState(false);
  const [exportRange, setExportRange] = useState<ExportRange>('all');
  const [copiedScript, setCopiedScript] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{ processed: number; total: number } | null>(null);
  const [lastProcessedCount, setLastProcessedCount] = useState<number | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stopRequestedRef = useRef(false);

  const manualLines = batchText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const activeItems = parsedEmails ?? manualLines.map((line) => ({ text: line }));
  const totalCount = activeItems.length;
  const remainingCount = Math.max(0, totalCount - nextIndex);
  const nextChunkEnd = Math.min(totalCount, nextIndex + BATCH_SIZE);
  const nextBatchCount = Math.max(0, nextChunkEnd - nextIndex);

  const handleFileUpload = async (fileList: FileList) => {
    setBatchError(null);
    setLastProcessedCount(null);
    setProgressInfo(null);
    setNextIndex(0);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    try {
      const emlFiles = files.filter((f) => f.name.toLowerCase().endsWith('.eml'));
      if (emlFiles.length > 0) {
        const extracted: ParsedEmailFileItem[] = [];
        for (const f of emlFiles) {
          const raw = await f.text();
          const parsed = parseEmlContent(raw, f.name);
          if (parsed) extracted.push(parsed);
        }
        if (extracted.length === 0) {
          setBatchError('Could not read any email text from that file.');
          return;
        }
        setParsedEmails(extracted);
        setBatchText(extracted.map((e) => e.text).join('\n'));
        setFileName(`${emlFiles.length} email file${emlFiles.length === 1 ? '' : 's'}`);
        return;
      }

      const firstFile = files[0];
      const content = await firstFile.text();
      setFileName(firstFile.name);

      if (firstFile.name.toLowerCase().endsWith('.csv')) {
        const csvItems = parseCsvTickets(content, 300);
        if (csvItems.length === 0) {
          setBatchError('No messages were found in that spreadsheet file.');
          return;
        }
        setParsedEmails(csvItems);
        setBatchText(csvItems.map((i) => i.text).join('\n'));
      } else {
        setParsedEmails(null);
        setBatchText(content);
      }
    } catch {
      setBatchError('Could not open that file.');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
    }
  };

  const exportScript = buildGmailExportScript(exportRange);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(exportScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const runSlice = async (runAllRemaining: boolean) => {
    if (remainingCount === 0 || isProcessing) return;
    stopRequestedRef.current = false;
    setIsProcessing(true);
    setIsAutoMode(runAllRemaining);
    setBatchError(null);
    setLastProcessedCount(null);

    const startOffset = nextIndex;
    const sliceToRun = runAllRemaining
      ? activeItems.slice(startOffset)
      : activeItems.slice(startOffset, startOffset + BATCH_SIZE);

    setProgressInfo({ processed: 0, total: sliceToRun.length });

    try {
      const source: TicketSource = parsedEmails ? 'Email Upload' : 'Batch File';
      const count = await onProcessStructuredBatch(sliceToRun, source, {
        onProgress: (processed, total) => {
          setProgressInfo({ processed, total });
          setNextIndex(startOffset + processed);
        },
        shouldStop: () => stopRequestedRef.current,
      });
      setLastProcessedCount(count);
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Something went wrong while checking those messages.'
      );
    } finally {
      setIsProcessing(false);
      setIsAutoMode(false);
      setProgressInfo(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bring In Your Daily Emails or Files
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Drop a CSV, saved `.eml` emails, or paste messages below — works for any email provider with zero sign-in warnings.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'file'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload File / Paste</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('gmail')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'gmail'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Connect Gmail</span>
            </button>
          </div>
        </div>

        {mode === 'gmail' ? (
          <GmailSyncPanel
            existingMessageIds={existingMessageIds}
            onTriageEmails={(items) => onProcessStructuredBatch(items, 'Gmail')}
            onSwitchToQueue={onSwitchToQueue}
          />
        ) : (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-lg p-4 transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/50'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".eml,.txt,.csv,.log"
                    onChange={(e) => {
                      if (e.target.files) handleFileUpload(e.target.files);
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose File (.csv, .eml, .txt)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setParsedEmails(null);
                      setFileName('Sample messages');
                      setBatchText(SAMPLE_INCOMING_TICKETS.join('\n'));
                      setBatchError(null);
                      setNextIndex(0);
                      setLastProcessedCount(null);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Use Sample Messages</span>
                  </button>
                  <span className="text-xs text-slate-500">
                    or drag &amp; drop up to 300 messages / multiple `.eml` files here
                  </span>
                </div>

                <span className="text-xs text-slate-600 font-medium tabular-nums">
                  {fileName ? `${fileName} · ` : ''}
                  {totalCount > BATCH_SIZE
                    ? `${nextIndex} of ${totalCount} sorted · ${remainingCount} left`
                    : `${totalCount} ${totalCount === 1 ? 'message' : 'messages'} ready`}
                </span>
              </div>
            </div>

            <textarea
              rows={8}
              value={batchText}
              onChange={(e) => {
                setParsedEmails(null);
                setBatchText(e.target.value);
                setNextIndex(0);
                setLastProcessedCount(null);
              }}
              placeholder="Paste messages here (one message per line), or upload a file above..."
              className="w-full px-3.5 py-3 text-sm leading-6 text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            {batchError && (
              <div className="px-4 py-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {batchError}
              </div>
            )}

            {progressInfo && (
              <div className="flex items-center justify-between gap-4 px-4 py-3 bg-blue-50 border border-blue-200 rounded-md text-xs text-blue-900">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="tabular-nums">
                    Sorting in batches of 50: <strong>{progressInfo.processed}</strong> of{' '}
                    <strong>{progressInfo.total}</strong> finished...
                  </span>
                </span>
                {isAutoMode && (
                  <button
                    type="button"
                    onClick={() => {
                      stopRequestedRef.current = true;
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-100 rounded cursor-pointer"
                  >
                    <Square className="w-3 h-3" />
                    <span>Stop after this batch</span>
                  </button>
                )}
              </div>
            )}

            {lastProcessedCount !== null && !isProcessing && (
              <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">
                <span>
                  Done! Checked <strong className="font-mono tabular-nums">{lastProcessedCount}</strong> messages
                  {remainingCount > 0
                    ? ` (${remainingCount} more remaining in your file — click Next 50 or Sort All below).`
                    : ' and added them to your inbox.'}
                </span>
                <button
                  type="button"
                  onClick={onSwitchToQueue}
                  className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950 cursor-pointer"
                >
                  Go to Inbox &amp; Tickets
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBatchText('');
                    setParsedEmails(null);
                    setFileName(null);
                    setNextIndex(0);
                    setLastProcessedCount(null);
                  }}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Clear
                </button>
                {nextIndex > 0 && !isProcessing && (
                  <button
                    type="button"
                    onClick={() => {
                      setNextIndex(0);
                      setLastProcessedCount(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Start Over from #1</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {totalCount > BATCH_SIZE && remainingCount > 0 && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => runSlice(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Sort All Automatically ({remainingCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isProcessing || remainingCount === 0}
                  onClick={() => runSlice(false)}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Checking Messages...</span>
                    </>
                  ) : totalCount > BATCH_SIZE && remainingCount > 0 ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        Sort Next {nextBatchCount} ({nextIndex + 1}–{nextChunkEnd})
                      </span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Sort &amp; Write Replies ({remainingCount})</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Optional Help: Export 300 Gmail Emails Without Warning */}
            <div className="pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowExportHelp((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showExportHelp ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>How to export 300 Gmail or Outlook emails at once (no warning popup)</span>
              </button>

              {showExportHelp && (
                <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs text-slate-700">
                  <p className="leading-relaxed">
                    <strong>Outlook:</strong> Use <em>File → Open &amp; Export → Import/Export → Export to a file (.csv)</em>, then upload that CSV above.
                  </p>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>Gmail (up to 300 emails with dates, ~10 seconds):</strong> Pick a date range, run this in{' '}
                        <span className="font-mono">script.google.com</span> inside your own account, download the Google Sheet as{' '}
                        <strong>.csv</strong>, and upload it above:
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label="Email date range"
                          value={exportRange}
                          onChange={(e) => setExportRange(e.target.value as ExportRange)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        >
                          <option value="all">Latest 300 (All Days)</option>
                          <option value="today">Today Only</option>
                          <option value="7d">Last 7 Days</option>
                          <option value="30d">Last 30 Days</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleCopyScript}
                          className="inline-flex items-center gap-1 px-2.5 py-1 font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
                        >
                          {copiedScript ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Script</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <pre className="p-3 bg-white border border-slate-200 rounded font-mono text-[11px] text-slate-800 overflow-x-auto leading-relaxed">
                      {exportScript}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
