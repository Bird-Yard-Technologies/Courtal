import { SessionKeeper } from "@/features/auth/SessionKeeper";
import { Theme } from "@/features/management/ui";
import { VenueGate } from "@/features/management/VenueGate";

// The calendar itself. It needs an account: src/proxy.ts sends signed-out visitors to Welcome.
export default function FrameLayout({ children }: LayoutProps<"/[lang]/management">) {
  return (
    <Theme>
      <SessionKeeper />
      <VenueGate>{children}</VenueGate>
    </Theme>
  );
}
