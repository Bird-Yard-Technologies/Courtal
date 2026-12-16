import { notFound } from "next/navigation";

// Any management address that matches no page, so it keeps the menu instead of showing the Courtal app's.
export default function Missing() {
  notFound();
}
