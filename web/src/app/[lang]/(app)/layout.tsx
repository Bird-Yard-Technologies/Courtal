import { AccountSheets } from "@/features/account/AccountSheets";
import { AssistantButton } from "@/features/assistant/AssistantButton";
import { AssistantSheet } from "@/features/assistant/AssistantSheet";
import { LanguageKeeper } from "@/features/account/LanguageKeeper";
import { SessionKeeper } from "@/features/auth/SessionKeeper";
import { BugReport } from "@/features/bug/BugReport";
import { OrganiseSheet } from "@/features/organise/OrganiseSheet";
import { GameSheets } from "@/features/game/GameSheets";
import { ShareSheet } from "@/features/share/ShareSheet";
import { ChatSheet } from "@/features/chat/ChatSheet";
import { ChatsSheet } from "@/features/chat/ChatsSheet";
import { AppShell } from "@/components/shell";
import { FindSheet } from "@/features/find/FindSheet";
import { findReference } from "@/features/find/reference";
import { getLanguage } from "@/i18n/server";
import { BookingSheet } from "@/features/booking/BookingSheet";
import { CourtSheet, MoveCourtSheet } from "@/features/booking/CourtSheet";
import { VenueSheet } from "@/features/courts/VenueSheet";
import { homeReference as venueReference } from "@/lib/reference/seed";
import { organiseReference, shareReference } from "@/lib/reference/seed";
import { ProfileSheets } from "@/features/profile/ProfileSheets";
import { WhatsAppSheet } from "@/features/profile/WhatsAppSheet";
import { NotificationsSheet } from "@/features/notifications/NotificationsSheet";
import { NotificationListSheet } from "@/features/notifications/NotificationListSheet";
import { PushLinks } from "@/features/notifications/PushLinks";
import { PlaceSheet } from "@/features/place/PlaceSheet";
import { BlockedSheet } from "@/features/safety/BlockedSheet";
import { GroupFormSheet } from "@/features/groups/GroupFormSheet";
import { GroupSheet } from "@/features/groups/GroupSheet";
import { ReportSheet } from "@/features/safety/ReportSheet";

// The four tabs. They need an account: src/proxy.ts sends signed-out visitors to Welcome, and
// SessionKeeper keeps the session going while a tab is open.
// The sheets that open from more than one tab live here, so they open on top of whichever tab is showing.
export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  const language = await getLanguage();
  return (
    <AppShell assistant={<AssistantButton />}>
      <SessionKeeper />
      {/* A language picked by hand, also on another device (COURTAL-196) */}
      <LanguageKeeper />
      {/* A tap on a push notification opens its game or chat here (COURTAL-80) */}
      <PushLinks />
      {children}
      <OrganiseSheet reference={organiseReference(language)} />
      {/* Edit game, from the organiser sheet (COURTAL-73): the same form, filled in from the game */}
      <OrganiseSheet reference={organiseReference(language)} edit />
      <ShareSheet reference={shareReference(language)} />
      {/* Each sheet still to come goes under its own line, so stories built side by side merge cleanly. */}
      {/* The game sheet (COURTAL-72) */}
      <GameSheets />
      {/* The chat sheet (COURTAL-76) */}
      <ChatSheet />
      {/* The Chats inbox (COURTAL-77) */}
      <ChatsSheet />
      {/* The Find a match sheet (COURTAL-83) */}
      <FindSheet reference={findReference(language)} />
      {/* The venue sheet (COURTAL-87) */}
      <VenueSheet reference={venueReference(language)} />
      {/* Booking a court: a venue's free times, my booking, and moving it (COURTAL-276) */}
      <CourtSheet reference={venueReference(language)} />
      <BookingSheet />
      <MoveCourtSheet reference={venueReference(language)} />
      {/* The Profile tab's sheets (COURTAL-90) */}
      <ProfileSheets language={language} />
      {/* The email, the password and how you sign in, from Profile (COURTAL-201) */}
      <AccountSheets />
      {/* WhatsApp: linking the number the bot books from (COURTAL-278) */}
      <WhatsAppSheet />
      {/* The notification settings (COURTAL-80) */}
      <NotificationsSheet />
      {/* Your notifications, from the bell on Home (COURTAL-198) */}
      <NotificationListSheet />
      {/* Your place, from the location or a search (COURTAL-140) */}
      <PlaceSheet />
      {/* Report a player or a message, and the blocked people (COURTAL-171) */}
      <ReportSheet />
      <BlockedSheet />
      {/* Groups: the group sheet and New group or Edit group (COURTAL-159) */}
      <GroupSheet reference={organiseReference(language)} />
      <GroupFormSheet reference={organiseReference(language)} />
      {/* Talking to the assistant (COURTAL-306), for the accounts that have it */}
      <AssistantSheet />
      {/* The bug report (COURTAL-98): the pill in the corner and its form */}
      <BugReport />
    </AppShell>
  );
}
