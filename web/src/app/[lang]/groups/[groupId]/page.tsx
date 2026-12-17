import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * courtal.app/groups/{groupId}, the address the group notifications carry (`PushMessage.url`, COURTAL-177):
 * the Games tab with the group sheet open. The sheet itself says when the group cannot be seen.
 */
export default function GroupPage({ params }: PageProps<"/[lang]/groups/[groupId]">) {
  return (
    <Suspense>
      <OpenGroup params={params} />
    </Suspense>
  );
}

async function OpenGroup({
  params,
}: {
  params: PageProps<"/[lang]/groups/[groupId]">["params"];
}): Promise<null> {
  const { groupId } = await params;
  if (!UUID.test(groupId)) notFound();
  redirect(`/games?sheet=group:${groupId.toLowerCase()}`);
}
