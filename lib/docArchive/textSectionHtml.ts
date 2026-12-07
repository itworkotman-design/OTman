// Helpers that keep a TEXT section's layout exactly as typed: blank lines,
// line breaks and repeated spaces. The editor stores one <p> per line (Enter)
// and <br> for a soft break (Shift+Enter); the rest of the job is done by the
// `.archive-text-body` CSS in globals.css (no paragraph margins,
// white-space: pre-wrap), shared by the editor and the read-only view so both
// look the same.

// Tiptap saves a blank line as an empty <p></p>, which a browser draws with
// zero height — so blank lines would vanish when viewing. A <br> inside gives
// it one line of height, same as in the editor.
export function showBlankLines(html: string): string {
  return html.replace(/<p(\s[^>]*)?><\/p>/g, (_match, attrs: string | undefined) => `<p${attrs ?? ""}><br></p>`);
}

// Pasted plain text, one entry per line. ProseMirror's own plain-text paste
// merges runs of newlines (`/\n+/`), dropping every blank line; this keeps
// them, so a pasted text looks like it did where it was copied from.
export function splitPastedTextLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/);
}

export function isTextSectionEmpty(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().length === 0;
}
