import { AppShell } from "@/components/shell";

// The four tabs. They will need an account: E2-S9 sends signed-out visitors to Welcome from src/proxy.ts.
export default function AppLayout({ children }: LayoutProps<"/[lang]">) {
  return <AppShell>{children}</AppShell>;
}
