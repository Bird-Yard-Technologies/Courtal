import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache, Suspense } from "react";

import { GroupInviteView } from "@/features/group-invite/GroupInviteView";
import {
  loadGroupInvite,
  validGroupCode,
  type LoadedGroupInvite,
} from "@/features/group-invite/group-invite-api";
import { InviteNotice } from "@/features/invite/InviteView";
import styles from "@/features/invite/invite.module.css";
import { format } from "@/i18n";
import { getLanguage, getMessages } from "@/i18n/server";
import { createApiClient } from "@/lib/api/client";
import { apiUrl } from "@/lib/config";
import { homeReference } from "@/lib/reference/seed";

/**
 * The group's link, read once per request for both the link preview and the page, as a signed-out visitor:
 * the browser asks again for a signed-in one. The visitor's address is passed on, as for game invites.
 */
const readGroupInvite = cache(async (code: string): Promise<LoadedGroupInvite> => {
  if (!validGroupCode(code)) return { kind: "missing" };
  const forwarded = (await headers()).get("x-forwarded-for");
  return loadGroupInvite(createApiClient(apiUrl()), code, forwarded ? { "X-Forwarded-For": forwarded } : {});
});

/** The link preview in WhatsApp and others: who invited you to which group. Never listed by search engines. */
export async function generateMetadata({ params }: PageProps<"/[lang]/j/[code]">): Promise<Metadata> {
  const { code } = await params;
  const language = await getLanguage();
  const t = (await getMessages()).groupInvite;
  const loaded = await readGroupInvite(code);
  const robots = { index: false, follow: false };
  if (loaded.kind !== "ok") return { title: t.notFoundTitle, robots };
  const { invite } = loaded;
  const reference = homeReference(language);
  const sport = reference.sports.find((s) => s.id === invite.sportId)?.label ?? invite.sportId;
  return {
    title: { absolute: format(t.previewTitle, { name: invite.organiserFirstName, group: invite.name }) },
    description: format(t.previewDescription, {
      sport,
      city: reference.cities[invite.cityId] ?? invite.cityId,
    }),
    robots,
  };
}

/** The group's link, courtal.app/j/{code} (COURTAL-160): what the organiser shares in WhatsApp. */
export default function GroupInvitePage({ params }: PageProps<"/[lang]/j/[code]">) {
  return (
    <main className={styles.page}>
      <Suspense fallback={null}>
        <GroupInvite params={params} />
      </Suspense>
    </main>
  );
}

async function GroupInvite({ params }: { params: PageProps<"/[lang]/j/[code]">["params"] }) {
  const { code } = await params;
  const language = await getLanguage();
  const t = (await getMessages()).groupInvite;
  const loaded = await readGroupInvite(code);
  if (loaded.kind === "missing") return <InviteNotice title={t.notFoundTitle} body={t.notFound} />;
  if (loaded.kind === "failed") return <InviteNotice title={t.loadFailedTitle} body={t.loadFailed} />;
  const reference = homeReference(language);
  return (
    <GroupInviteView
      code={loaded.invite.code}
      invite={loaded.invite}
      sports={Object.fromEntries(reference.sports.map((s) => [s.id, s.label]))}
      cities={reference.cities}
    />
  );
}
