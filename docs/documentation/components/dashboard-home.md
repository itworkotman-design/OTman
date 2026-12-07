# Dashboard Home

## Source

- `app/_components/Dahsboard/home/DashboardHome.tsx`

## Responsibility

Loads dashboard metrics, shows online members and per-year store/subcontractor order leaderboards, and exposes manual quick tasks from the dashboard home screen, including the month-end summary action and the company-level outbound order-email toggle.

## Functions

| Function | Description |
| --- | --- |
| `formatNOK` | Formats dashboard totals as Norwegian kroner strings. |
| `getOnlineMemberLabel` | Chooses the label used for online-member cards. |
| `StatusBreakdownChart` | Renders the status-distribution card for current order statuses. |
| `buildSeriesPoints` | Converts daily numeric values into SVG chart coordinates. |
| `DailySeriesChart` | Renders one interactive daily line chart with hover details. |
| `DailyActivityChart` | Renders the dual daily orders and revenue charts for the current month. |
| `LeaderboardCard` | Renders a ranked list of store/subcontractor `LeaderboardEntry` items (username, order count, and optionally profit) for the current year. |
| `DashboardHome` | Main dashboard home component. It fetches dashboard metrics and online members, renders the store and subcontractor leaderboards, the `Quick Tasks` card, and manages both the finish-month action and the `orderEmailsEnabled` toggle for outbound order emails. |
| Conversations card | `ConversationsSection`, directly under `RemindersSection`: orders with pending email messages, each linking to its Alert Center (see `conversations-section.md`). |
| Web-sales report card | `WebSalesReportSection` (the W-series report for the accountant, Excel or PDF, for a month or a day), shown above GDPR to website-order admins (`isWebsiteOrdersAdmin`). |
| `handleFinishMonth` | Calls the month-end summary route and shows inline success or error feedback. |
| `handleToggleOrderEmails` | Calls the dashboard home `PATCH` route to enable or disable outbound order emails for the active company and reflects the result inline. |
