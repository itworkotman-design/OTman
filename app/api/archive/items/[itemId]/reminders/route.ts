import { handleCreateReminder, handleListReminders } from "@/lib/docArchive/reminderRoutes";

// The item's reminders (any number) — see lib/docArchive/reminders.ts.
export async function GET(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  return handleListReminders(req, "item", itemId);
}

export async function POST(req: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  return handleCreateReminder(req, "item", itemId);
}
