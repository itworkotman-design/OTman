import { handleCreateReminder, handleListReminders } from "@/lib/docArchive/reminderRoutes";

// The folder's reminders (any number) — see lib/docArchive/reminders.ts.
export async function GET(req: Request, { params }: { params: Promise<{ folderId: string }> }) {
  const { folderId } = await params;
  return handleListReminders(req, "folder", folderId);
}

export async function POST(req: Request, { params }: { params: Promise<{ folderId: string }> }) {
  const { folderId } = await params;
  return handleCreateReminder(req, "folder", folderId);
}
