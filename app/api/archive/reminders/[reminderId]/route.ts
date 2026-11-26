import { handleDeleteReminder, handleUpdateReminder } from "@/lib/docArchive/reminderRoutes";

// Edit / delete one reminder of a folder or item — see lib/docArchive/reminders.ts.
export async function PATCH(req: Request, { params }: { params: Promise<{ reminderId: string }> }) {
  const { reminderId } = await params;
  return handleUpdateReminder(req, reminderId);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ reminderId: string }> }) {
  const { reminderId } = await params;
  return handleDeleteReminder(req, reminderId);
}
