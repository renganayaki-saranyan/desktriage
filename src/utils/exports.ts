import { TicketRecord } from '../types/ticket';

export function getIsoDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildUrgentAlertsTxt(tickets: TicketRecord[]): string {
  const today = getIsoDateString();
  const urgent = tickets.filter((t) => t.urgent);
  const lines = [`Urgent Tickets - ${today}`];
  for (const t of urgent) {
    const label = t.subject ? `${t.subject} — ${t.text}` : t.text;
    lines.push(`[${t.id}] (${t.category} | ${t.priority}) ${label}`);
  }
  if (urgent.length === 0) {
    lines.push('No urgent tickets recorded.');
  }
  return lines.join('\n') + '\n';
}

export function buildDailySummaryTxt(tickets: TicketRecord[]): string {
  const today = getIsoDateString();
  const total = tickets.length;
  const urgentCount = tickets.filter((t) => t.urgent).length;
  const normalCount = total - urgentCount;
  const resolvedCount = tickets.filter((t) => t.status === 'Resolved').length;

  const countsByCategory: Record<string, number> = {};
  for (const t of tickets) {
    countsByCategory[t.category] = (countsByCategory[t.category] || 0) + 1;
  }

  const breakdownStr =
    Object.entries(countsByCategory)
      .map(([cat, count]) => `${cat}=${count}`)
      .join(', ') || 'None';

  return (
    [
      `Daily Summary - ${today}`,
      `Total Tickets: ${total}`,
      `Urgent Tickets: ${urgentCount}`,
      `Normal Tickets: ${normalCount}`,
      `Resolved Tickets: ${resolvedCount}`,
      `Category Breakdown: ${breakdownStr}`,
    ].join('\n') + '\n'
  );
}

export function buildTicketsCsv(tickets: TicketRecord[]): string {
  const headers = [
    'ID',
    'Subject',
    'Sender',
    'Category',
    'Urgent',
    'Priority',
    'Sentiment',
    'Status',
    'Engine',
    'Source',
    'CreatedAt',
    'Ticket',
    'DraftReply',
  ];

  const escapeCsv = (value: string | boolean | undefined) => {
    const str = String(value ?? '').replaceAll('"', '""');
    return `"${str}"`;
  };

  const rows = tickets.map((t) =>
    [
      t.id,
      t.subject ?? '',
      t.sender ?? '',
      t.category,
      t.urgent,
      t.priority,
      t.sentiment,
      t.status,
      t.engine,
      t.source,
      t.createdAt,
      t.text,
      t.reply,
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
