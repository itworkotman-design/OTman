# `lib/blog/stripPastedLinks.ts`

## Purpose
Strips link marks from pasted rich-text content. `RichTextEditorField` uses it as ProseMirror's `transformPasted` when `plainPaste` is set (the archive Text field), so links there only come from the explicit Link button. Without it, an email address copied from Gmail/Outlook (pasted as `<a href="mailto:…">`) would become a link. The same flag also turns off Tiptap's `linkOnPaste`, which otherwise turns a selection into a link instead of replacing it when an email/URL is pasted over it.

## Functions
### `stripLinkMarks(slice, linkType)`
Returns a copy of `slice` with every `linkType` mark removed from its text nodes. Text, other marks, and `openStart`/`openEnd` are kept.
