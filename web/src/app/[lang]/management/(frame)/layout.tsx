import { ManagementFrame } from "@/features/management/ManagementFrame";

export default function FrameLayout({ children }: LayoutProps<"/[lang]/management">) {
  return <ManagementFrame>{children}</ManagementFrame>;
}
