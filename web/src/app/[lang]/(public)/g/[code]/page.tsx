import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache, Suspense } from "react";

import { SPORT_IMAGES, type SportId } from "@/components/cards/sport-images";
import { InviteNotice, InviteView } from "@/features/invite/InviteView";
import { pickFrom, validCode } from "@/features/invite/invite";
import { loadInvite, type Loaded } from "@/features/invite/invite-api";
import { previewTexts } from "@/features/invite/preview";
import styles from "@/features/invite/invite.module.css";
import { getLanguage, getMessages } from "@/i18n/server";
import { createApiClient } from "@/lib/api/client";
import { apiUrl } from "@/lib/config";
import type { Language } from "@/lib/language";
import { invitePreviewReference, inviteReference } from "@/lib/reference/seed";

/**
 * The invite, read once per request for both the link preview and the page. It is read as a signed-out
 * visitor: the page's HTML is the same for everyone, and the browser asks again for a signed-in one.
 *
 * The visitor's address is passed on, because the API limits invite reads per address and would
 * otherwise count every visitor as the website itself.
 */
const readInvite = cache(async (code: string, language: Language): Promise<Loaded> => {
  if (!validCode(code)) return { kind: "missing" };
  const forwarded = (await headers()).get("x-forwarded-for");
  return loadInvite(
    createApiClient(apiUrl()),
    code,
    language,
    forwarded ? { "X-Forwarded-For": forwarded } : {},
  );
});

/** The website's own address as the visitor typed it, for the preview's image and link. */
async function siteOrigin(): Promise<string> {
  const request = await headers();
  const host = request.get("x-forwarded-host") ?? request.get("host") ?? "localhost";
  const protocol = (request.get("x-forwarded-proto") ?? "http").split(",")[0].trim();
  return `${protocol}://${host.split(",")[0].trim()}`;
}

/**
 * The link preview (WhatsApp, Messages and others): the game as the invite message says it, with the
 * sport's court image. Invite pages are private, so search engines are told not to list them.
 */
export async function generateMetadata({ params }: PageProps<"/[lang]/g/[code]">): Promise<Metadata> {
  const { code } = await params;
  const language = await getLanguage();
  const t = await getMessages();
  const loaded = await readInvite(code, language);
  const robots = { index: false, follow: false };
  if (loaded.kind === "missing") return { title: t.invite.notFoundTitle, robots };
  if (loaded.kind === "failed") return { robots };
  const { invite } = loaded;
  const { title, description } = previewTexts(
    invite,
    inviteReference(language),
    invitePreviewReference(language),
    t.invite,
  );
  const origin = await siteOrigin();
  const image = SPORT_IMAGES[invite.sportId as SportId] ?? SPORT_IMAGES.football;
  return {
    title: { absolute: title },
    description,
    robots,
    openGraph: {
      type: "website",
      siteName: t.metadata.title,
      locale: language === "ro" ? "ro_RO" : "en_GB",
      url: `${origin}/g/${invite.code}`,
      title,
      description,
      images: [{ url: `${origin}${image.src}`, width: image.width, height: image.height }],
    },
    twitter: { card: "summary_large_image", title, description, images: [`${origin}${image.src}`] },
  };
}

/**
 * The public invite page, courtal.app/g/{code} (E3-S8): what the organiser's friends open from WhatsApp,
 * with or without an account. It is rendered on the server, in the visitor's language.
 */
export default function InvitePage({ params, searchParams }: PageProps<"/[lang]/g/[code]">) {
  return (
    <main className={styles.page}>
      <Suspense fallback={null}>
        <Invite params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Invite({ params, searchParams }: PageProps<"/[lang]/g/[code]">) {
  const { code } = await params;
  const language = await getLanguage();
  const t = (await getMessages()).invite;
  const loaded = await readInvite(code, language);
  if (loaded.kind === "missing") return <InviteNotice title={t.notFoundTitle} body={t.notFound} />;
  if (loaded.kind === "failed") return <InviteNotice title={t.loadFailedTitle} body={t.loadFailed} />;
  return (
    <InviteView
      code={loaded.invite.code}
      invite={loaded.invite}
      reference={inviteReference(language)}
      pick={pickFrom(await searchParams)}
    />
  );
}
