import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * courtal.app/bookings/{bookingId}, the address a court booking's notifications carry (`PushMessage.url`, COURTAL-276):
 * the Games tab with the booking open. The sheet itself says when the booking is not mine.
 */
export default function BookingPage({ params }: PageProps<"/[lang]/bookings/[bookingId]">) {
  return (
    <Suspense>
      <OpenBooking params={params} />
    </Suspense>
  );
}

async function OpenBooking({
  params,
}: {
  params: PageProps<"/[lang]/bookings/[bookingId]">["params"];
}): Promise<null> {
  const { bookingId } = await params;
  if (!UUID.test(bookingId)) notFound();
  redirect(`/games?sheet=booking:${bookingId.toLowerCase()}`);
}
