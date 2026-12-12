import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Inbox, Loader2, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  clearCachedGmailToken,
  getCachedGmailToken,
  initGmailAuth,
  signInWithGmail,
  signOutGmail,
} from '../lib/gmailAuth';
import { GmailEmailItem } from '../types/ticket';

interface GmailSyncPanelProps {
  existingMessageIds: Set<string>;
  onTriageEmails: (
    items: Array<{ text: string; subject: string; sender: string; externalMessageId: string }>
  ) => Promise<number>;
  onSwitchToQueue: () => void;
}

const QUERY_PRESETS = [
  { label: "Today's Emails", value: 'in:inbox newer_than:1d' },
  { label: 'Unread Emails', value: 'in:inbox is:unread newer_than:2d' },
  { label: 'Last 7 Days', value: 'in:inbox newer_than:7d' },
];

export const GmailSyncPanel: React.FC<GmailSyncPanelProps> = ({
  existingMessageIds,
  onTriageEmails,
  onSwitchToQueue,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getCachedGmailToken());
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [isTriaging, setIsTriaging] = useState(false);
  const [queryPreset, setQueryPreset] = useState(QUERY_PRESETS[0].value);
  const [emails, setEmails] = useState<GmailEmailItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [triagedCount, setTriagedCount] = useState<number | null>(null);

  useEffect(() => {
    const unsubscribe = initGmailAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setAccessToken(token);
      },
      () => {
        setUser(null);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const fetchMessages = async (
    tokenOverride?: string,
    queryOverride?: string,
    pageTokenToAppend?: string
  ) => {
    const token = tokenOverride ?? accessToken;
    if (!token) return;
    if (pageTokenToAppend) {
      setIsLoadingMore(true);
    } else {
      setIsFetching(true);
      setTriagedCount(null);
    }
    setErrorMsg(null);

    try {
      const q = queryOverride ?? queryPreset;
      const params = new URLSearchParams({ q, maxResults: '25' });
      if (pageTokenToAppend) {
        params.set('pageToken', pageTokenToAppend);
      }
      const url = `/api/gmail/messages?${params.toString()}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          clearCachedGmailToken();
          setAccessToken(null);
        }
        throw new Error(data.error || 'Could not load your Gmail messages.');
      }

      const list = Array.isArray(data.messages) ? (data.messages as GmailEmailItem[]) : [];
      setNextPageToken(typeof data.nextPageToken === 'string' ? data.nextPageToken : null);

      if (pageTokenToAppend) {
        setEmails((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...list.filter((m) => !seen.has(m.id))];
        });
        setSelectedIds((prev) => {
          const next = new Set(prev);
          list
            .filter((m) => !existingMessageIds.has(m.id))
            .forEach((m) => next.add(m.id));
          return next;
        });
      } else {
        setEmails(list);
        const defaultSelected = new Set(
          list.filter((m) => !existingMessageIds.has(m.id)).map((m) => m.id)
        );
        setSelectedIds(defaultSelected);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load emails.');
    } finally {
      setIsFetching(false);
      setIsLoadingMore(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      const { user: signedUser, accessToken: token } = await signInWithGmail();
      setUser(signedUser);
      setAccessToken(token);
      await fetchMessages(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGmail();
    setUser(null);
    setAccessToken(null);
    setEmails([]);
    setNextPageToken(null);
    setSelectedIds(new Set());
  };

  const toggleEmail = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === emails.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(emails.map((e) => e.id)));
    }
  };

  const handleTriageSelected = async () => {
    const chosen = emails.filter((e) => selectedIds.has(e.id));
    if (chosen.length === 0 || isTriaging) return;
    setIsTriaging(true);
    setErrorMsg(null);
    setTriagedCount(null);
    try {
      const payload = chosen.map((mail) => ({
        subject: mail.subject,
        sender: mail.from,
        externalMessageId: mail.id,
        text: `${mail.subject}: ${mail.bodyText || mail.snippet}`.trim().slice(0, 3500),
      }));
      const count = await onTriageEmails(payload);
      setTriagedCount(count);
      setSelectedIds(new Set());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sort the selected emails.');
    } finally {
      setIsTriaging(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-slate-50 border border-slate-200 rounded-md">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {accessToken && user
                ? `Connected: ${user.email ?? 'Your Gmail'}`
                : 'Step 1: Connect Your Gmail (Read-Only)'}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Safe read-only mode: this only reads the emails you select and never changes or sends anything in your Gmail.
            </p>
          </div>
        </div>

        {accessToken ? (
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Disconnect</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSigningIn}
            className="inline-flex items-center gap-2.5 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-md shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isSigningIn ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
            ) : (
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-4 h-4 shrink-0"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
            )}
            <span>{isSigningIn ? 'Connecting...' : 'Sign in with Google'}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="px-4 py-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
          {errorMsg}
        </div>
      )}

      {triagedCount !== null && (
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">
          <span>
            Done! Sorted <strong className="font-mono tabular-nums">{triagedCount}</strong> emails and wrote suggested replies.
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

      {accessToken && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {QUERY_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setQueryPreset(preset.value);
                    fetchMessages(undefined, preset.value);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    queryPreset === preset.value
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fetchMessages()}
              disabled={isFetching}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{isFetching ? 'Checking...' : 'Refresh Emails'}</span>
            </button>
          </div>

          {emails.length === 0 ? (
            <div className="py-12 px-6 text-center border border-slate-200 rounded-md bg-slate-50/50">
              <Inbox className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-800">
                {isFetching ? 'Loading your emails...' : 'No emails found for this time range'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Try switching to Last 7 Days or click Refresh Emails.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs">
                <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emails.length > 0 && selectedIds.size === emails.length}
                    onChange={toggleAll}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="tabular-nums">
                    Select All ({selectedIds.size} of {emails.length} chosen)
                  </span>
                </label>

                <button
                  type="button"
                  disabled={selectedIds.size === 0 || isTriaging}
                  onClick={handleTriageSelected}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isTriaging ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sorting Emails...</span>
                    </>
                  ) : (
                    <span>Sort &amp; Write Replies ({selectedIds.size})</span>
                  )}
                </button>
              </div>

              <div className="divide-y divide-slate-200 max-h-96 overflow-y-auto bg-white">
                {emails.map((mail) => {
                  const alreadyTriaged = existingMessageIds.has(mail.id);
                  const checked = selectedIds.has(mail.id);
                  return (
                    <label
                      key={mail.id}
                      className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEmail(mail.id)}
                        className="mt-1 rounded border-slate-300 text-blue-600 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {mail.subject}
                          </span>
                          {alreadyTriaged && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                              <Check className="w-3.5 h-3.5" />
                              <span>Already Added</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {mail.from}
                        </div>
                        <div className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {mail.snippet || mail.bodyText}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {nextPageToken && (
                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Showing {emails.length} emails
                  </span>
                  <button
                    type="button"
                    disabled={isLoadingMore}
                    onClick={() => fetchMessages(undefined, undefined, nextPageToken)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isLoadingMore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading...</span>
                      </>
                    ) : (
                      <span>Load Next 25 Emails</span>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
