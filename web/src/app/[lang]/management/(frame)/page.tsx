import type { Metadata } from "next";

import { CalendarView } from "@/features/management/calendar/CalendarView";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).management.bookings };
}

export default function BookingsPage() {
  return <CalendarView />;
}
