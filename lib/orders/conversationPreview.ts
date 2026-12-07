import { stripThreadTokenMarkers } from "@/lib/orders/orderEmail";

const DEFAULT_MAX_LENGTH = 240;

// Where an email client starts quoting the earlier conversation: English
// "On … wrote:", Norwegian "Den … skrev …:", Outlook's separator, or a
// ">"-quoted line.
const QUOTE_START_PATTERNS = [
  /^\s*On .+wrote:\s*$/im,
  /^\s*Den .+skrev.*:\s*$/im,
  /^\s*-{2,}\s*Original Message\s*-{2,}/im,
  /^\s*>/m,
];

function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'");
}

function cutQuotedReply(text: string) {
  let end = text.length;
  for (const pattern of QUOTE_START_PATTERNS) {
    const index = text.search(pattern);
    if (index >= 0 && index < end) end = index;
  }
  const head = text.slice(0, end).trim();
  // A message that is only a quote keeps its text rather than showing nothing.
  return head || text.replace(/^\s*>\s?/gm, "");
}

// One-line preview of an order email for the dashboard Conversations list:
// thread token and quoted earlier messages removed, whitespace collapsed.
export function buildConversationPreview(
  message: { bodyText: string | null; bodyHtml: string | null },
  maxLength = DEFAULT_MAX_LENGTH,
): string {
  const source = message.bodyText?.trim() ? message.bodyText : message.bodyHtml ? htmlToText(message.bodyHtml) : "";
  const text = cutQuotedReply(stripThreadTokenMarkers(source)).replace(/\s+/g, " ").trim();

  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}
