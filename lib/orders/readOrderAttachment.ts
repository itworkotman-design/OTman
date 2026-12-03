import { readFile } from "fs/promises";
import path from "path";
import { downloadAttachmentFromS3, isS3StoragePath } from "@/lib/orders/orderAttachmentStorage";

export type OrderAttachmentBytes = { bytes: Buffer; contentType: string | null };

/** A local copy under public/uploads, or null for any other path (or one escaping that folder). */
function localUploadPath(storagePath: string): string | null {
  if (!storagePath.startsWith("/uploads/")) return null;
  const uploadsRoot = path.resolve(process.cwd(), "public", "uploads");
  const absolutePath = path.resolve(process.cwd(), "public", storagePath.replace(/^\//, ""));
  return absolutePath.startsWith(`${uploadsRoot}${path.sep}`) ? absolutePath : null;
}

function httpUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * An order attachment's bytes, wherever they are kept: S3, a local upload, or
 * the WordPress source URL it was copied from. null when none of them has it.
 * For server-to-server reads (the accounting API), so S3 is read directly
 * rather than handed out as a signed URL.
 */
export async function readOrderAttachment(attachment: {
  storagePath: string;
  sourceUrl: string | null;
  mimeType: string | null;
}): Promise<OrderAttachmentBytes | null> {
  if (isS3StoragePath(attachment.storagePath)) {
    try {
      const file = await downloadAttachmentFromS3(attachment.storagePath);
      if (file) return { bytes: file.bytes, contentType: file.contentType ?? attachment.mimeType };
    } catch (error) {
      console.error("Order attachment S3 read failed", { error: error instanceof Error ? error.name : "UnknownError" });
    }
  }

  const local = localUploadPath(attachment.storagePath);
  if (local) {
    try {
      return { bytes: await readFile(local), contentType: attachment.mimeType };
    } catch {
      // Missing local copy: try the source URL below.
    }
  }

  const sourceUrl = httpUrl(attachment.sourceUrl);
  if (sourceUrl) {
    try {
      const response = await fetch(sourceUrl, { headers: { Accept: attachment.mimeType || "*/*" } });
      if (response.ok) {
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length > 0) return { bytes, contentType: response.headers.get("content-type") || attachment.mimeType };
      }
    } catch {
      // Unreachable source: no copy anywhere.
    }
  }

  return null;
}
