export const DEFAULT_CATEGORIES = [
  'Billing',
  'Bug',
  'Account & Access',
  'Outage & Performance',
  'Security & Privacy',
  'Feature Request',
  'Shipping & Orders',
  'General',
] as const;

export type DefaultTicketCategory = (typeof DEFAULT_CATEGORIES)[number];
export type TicketCategory = string;
export type TicketPriority = 'P1 Critical' | 'P2 High' | 'P3 Normal';
export type TicketSentiment = 'Frustrated' | 'Neutral' | 'Positive';
export type TriageEngine = 'gemini' | 'keyword-fallback';
export type TicketStatus = 'Open' | 'Resolved';
export type TicketSource = 'Manual' | 'Batch File' | 'Email Upload' | 'Gmail' | 'Sample';

export interface TriageAnalysis {
  category: TicketCategory;
  urgent: boolean;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  reason: string;
  reply: string;
  engine: TriageEngine;
  modelUsed?: string;
  fallbackReason?: string;
  latencyMs: number;
}

export interface TicketRecord {
  id: string;
  sequenceNumber: number;
  text: string;
  subject?: string;
  sender?: string;
  externalMessageId?: string;
  category: TicketCategory;
  urgent: boolean;
  priority: TicketPriority;
  sentiment: TicketSentiment;
  reason: string;
  reply: string;
  engine: TriageEngine;
  modelUsed?: string;
  fallbackReason?: string;
  latencyMs: number;
  status: TicketStatus;
  source: TicketSource;
  createdAt: string;
}

export interface GmailEmailItem {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  bodyText: string;
}
