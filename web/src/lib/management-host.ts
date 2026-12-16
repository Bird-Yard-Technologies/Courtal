import { withoutLanguage } from "./session-paths";

/*
 * The venue calendar (decision D31) is part of this website but has an address of its own:
 * management.courtal.ro, and management.localhost:3000 locally. Its pages are the folder
 * src/app/[lang]/management, which src/proxy.ts shows on that address and hides on every other one.
 */

/** The folder of the management pages under src/app/[lang]. */
const FOLDER = "management";

/** Whether a request's `Host` header is the venue calendar's address. */
export function isManagementHost(host: string | null | undefined): boolean {
  return (host ?? "").toLowerCase().startsWith("management.");
}

/** Where a management address's page is, under its language: /settings is /management/settings. */
export function managementPage(pathname: string): string {
  const path = withoutLanguage(pathname);
  return `/${FOLDER}${path === "/" ? "" : path}`;
}

/** Whether a path leads into the management folder, which only the management address may show. */
export function isManagementPage(pathname: string): boolean {
  let path = withoutLanguage(pathname);
  try {
    path = decodeURIComponent(path);
  } catch {
    // Not a valid address; Next answers those itself.
  }
  return path.split("/").find(Boolean) === FOLDER;
}
