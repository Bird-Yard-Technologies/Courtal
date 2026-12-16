import type { Metadata } from "next";

import { DayView } from "@/features/management/calendar/DayView";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).management.bookings };
}

export default function BookingsPage() {
  return <DayView />;
}
