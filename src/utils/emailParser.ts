export interface ParsedEmailFileItem {
  subject?: string;
  sender?: string;
  text: string;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseEmlContent(raw: string, filename?: string): ParsedEmailFileItem | null {
  const normalized = raw.replace(/\r\n/g, '\n');
  const splitIdx = normalized.indexOf('\n\n');
  const headerBlock = splitIdx >= 0 ? normalized.slice(0, splitIdx) : '';
  let bodyBlock = splitIdx >= 0 ? normalized.slice(splitIdx + 2) : normalized;

  const unfoldedHeaders = headerBlock.replace(/\n[ \t]+/g, ' ');
  const subjectMatch = unfoldedHeaders.match(/^Subject:\s*(.+)$/im);
  const fromMatch = unfoldedHeaders.match(/^From:\s*(.+)$/im);
  const contentTypeMatch = unfoldedHeaders.match(/^Content-Type:\s*(.+)$/im);

  const subject = subjectMatch?.[1]?.trim() || filename?.replace(/\.eml$/i, '');
  const sender = fromMatch?.[1]?.trim();

  // Handle multipart emails by extracting first text/plain or stripped text/html part
  const boundaryMatch = contentTypeMatch?.[1]?.match(/boundary="?([^";\s]+)"?/i);
  if (boundaryMatch?.[1]) {
    const boundary = boundaryMatch[1];
    const parts = bodyBlock.split(`--${boundary}`);
    let plainPart = '';
    let htmlPart = '';

    for (const part of parts) {
      const partSplit = part.indexOf('\n\n');
      if (partSplit < 0) continue;
      const partHeaders = part.slice(0, partSplit);
      const partBody = part.slice(partSplit + 2).trim();
      if (/Content-Type:\s*text\/plain/i.test(partHeaders) && !plainPart) {
        plainPart = partBody;
      } else if (/Content-Type:\s*text\/html/i.test(partHeaders) && !htmlPart) {
        htmlPart = stripHtml(partBody);
      }
    }

    bodyBlock = plainPart || htmlPart || stripHtml(bodyBlock);
  } else if (contentTypeMatch?.[1] && /text\/html/i.test(contentTypeMatch[1])) {
    bodyBlock = stripHtml(bodyBlock);
  }

  const cleanBody = bodyBlock.replace(/\s+/g, ' ').trim();
  if (!cleanBody && !subject) return null;

  const combinedText = subject && cleanBody && !cleanBody.toLowerCase().includes(subject.toLowerCase())
    ? `${subject}: ${cleanBody}`
    : cleanBody || subject || '';

  return {
    subject,
    sender,
    text: combinedText.slice(0, 3500),
  };
}

function parseCsvRecords(raw: string, maxRowsToScan = 2000): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && raw[i + 1] === '\n') i++;
      row.push(cell.trim());
      cell = '';
      if (row.some((c) => c.length > 0)) {
        records.push(row);
        if (records.length >= maxRowsToScan) return records;
      }
      row = [];
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) {
      records.push(row);
    }
  }

  return records;
}

export function parseCsvTickets(raw: string, maxItems = 300): ParsedEmailFileItem[] {
  const records = parseCsvRecords(raw, 2000);
  if (records.length === 0) return [];

  const firstRow = records[0].map((h) => h.toLowerCase());
  const hasHeader = firstRow.some((h) =>
    ['subject', 'body', 'message', 'ticket', 'description', 'from', 'sender', 'email', 'text'].some(
      (k) => h.includes(k)
    )
  );

  const startIndex = hasHeader ? 1 : 0;
  const subjectCol = hasHeader ? firstRow.findIndex((h) => h.includes('subject')) : -1;
  const senderCol = hasHeader
    ? firstRow.findIndex((h) => h === 'from' || h === 'sender' || h.includes('email'))
    : -1;
  const langCol = hasHeader ? firstRow.findIndex((h) => h === 'language' || h === 'lang') : -1;
  const bodyCol = hasHeader
    ? firstRow.findIndex((h) =>
        ['body', 'message', 'ticket', 'description', 'text', 'content'].some((k) => h.includes(k))
      )
    : -1;

  const extractItem = (cols: string[]): ParsedEmailFileItem | null => {
    if (hasHeader && bodyCol >= 0) {
      const body = (cols[bodyCol] ?? '').replace(/\s+/g, ' ').trim();
      const subject = subjectCol >= 0 ? cols[subjectCol]?.replace(/\s+/g, ' ').trim() : undefined;
      const sender = senderCol >= 0 ? cols[senderCol]?.trim() : undefined;
      const text = subject && body ? `${subject}: ${body}` : body || subject || '';
      return text ? { subject, sender, text: text.slice(0, 3500) } : null;
    }
    const joined = cols
      .filter(Boolean)
      .join(' — ')
      .replace(/\s+/g, ' ')
      .trim();
    return joined ? { text: joined.slice(0, 3500) } : null;
  };

  const englishItems: ParsedEmailFileItem[] = [];
  const allItems: ParsedEmailFileItem[] = [];

  for (let i = startIndex; i < records.length; i++) {
    const cols = records[i];
    const item = extractItem(cols);
    if (!item) continue;

    if (allItems.length < maxItems) {
      allItems.push(item);
    }

    if (langCol >= 0) {
      const lang = (cols[langCol] ?? '').trim().toLowerCase();
      if (lang === 'en' || lang === 'english') {
        englishItems.push(item);
        if (englishItems.length >= maxItems) break;
      }
    } else if (allItems.length >= maxItems) {
      break;
    }
  }

  return englishItems.length > 0 ? englishItems : allItems;
}
