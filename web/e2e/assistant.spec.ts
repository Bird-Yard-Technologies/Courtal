import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { expectLayoutOk } from "./layout";
import { setUpProfile } from "./profile-fixtures";

/*
 * Talking to the assistant (COURTAL-306), with a pretend microphone and a pretend connection to OpenAI: `says` sends
 * the sheet an event as OpenAI would. What the assistant does is tested on the backend (VoiceConversationTest).
 */

const ID = "5b0c6b1e-3f64-4c39-9d3e-0f1f8f2f7a10";
const QUESTION = "Shall I book tennis at Baza Test, tomorrow, 19:00-20:00, paid at the venue, 100 lei?";

type Voice = { available: boolean; secondsLeft: number; limit: string | null; resumesOn: string | null };
type Server = {
  voice: Voice;
  started: string[];
  ended: number;
  answers: boolean[];
  typed: string[];
  endedBecause: string | null;
  startStatus: number;
  answerStatus: number;
};
type Pretend = {
  microphone: "on" | "refused";
  asked: number;
  stopped: number;
  emit: (event: unknown) => void;
  drop: () => void;
};
type PretendWindow = Window & { pretend: Pretend };

async function setUp(page: Page, baseURL: string | undefined, voice: Partial<Voice> = {}, refused = false) {
  const server: Server = {
    voice: { available: true, secondsLeft: 142, limit: null, resumesOn: null, ...voice },
    started: [],
    ended: 0,
    answers: [],
    typed: [],
    endedBecause: null,
    startStatus: 201,
    answerStatus: 204,
  };
  await setUpProfile(page, baseURL);
  await page.route(
    (url) => url.pathname === "/api/v1/me/voice",
    (route) => route.fulfill({ json: server.voice }),
  );
  await page.route("**/api/v1/me/voice-conversations", (route) => {
    if (server.startStatus !== 201) {
      return route.fulfill({ status: server.startStatus, json: { status: server.startStatus } });
    }
    server.started.push(route.request().postDataJSON().sdp);
    return route.fulfill({
      status: 201,
      json: { id: ID, sdp: "v=0 answer", secondsLeft: server.voice.secondsLeft },
    });
  });
  await page.route(`**/api/v1/me/voice-conversations/${ID}`, (route) => {
    if (route.request().method() === "DELETE") {
      server.ended += 1;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      json: {
        id: ID,
        endedAt: server.endedBecause ? "2026-12-10T13:02:00Z" : null,
        endedBecause: server.endedBecause,
      },
    });
  });
  await page.route(`**/api/v1/me/voice-conversations/${ID}/answer`, (route) => {
    server.answers.push(route.request().postDataJSON().agreed);
    return route.fulfill({ status: server.answerStatus });
  });
  await page.route(`**/api/v1/me/voice-conversations/${ID}/messages`, (route) => {
    server.typed.push(route.request().postDataJSON().text);
    return route.fulfill({ status: 204 });
  });
  await page.addInitScript((no) => {
    const pretend: Pretend = {
      microphone: no ? "refused" : "on",
      asked: 0,
      stopped: 0,
      emit: () => {},
      drop: () => {},
    };
    (window as unknown as PretendWindow).pretend = pretend;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          pretend.asked += 1;
          if (pretend.microphone === "refused") throw new DOMException("no", "NotAllowedError");
          return { getTracks: () => [{ kind: "audio", stop: () => (pretend.stopped += 1) }] };
        },
      },
    });
    class PretendPeer {
      connectionState = "new";
      localDescription: { sdp: string } | null = null;
      ontrack = null;
      onconnectionstatechange: (() => void) | null = null;
      addTrack() {}
      addTransceiver() {}
      createDataChannel() {
        const channel: { onmessage?: (e: { data: string }) => void } = {};
        pretend.emit = (event) => channel.onmessage?.({ data: JSON.stringify(event) });
        return channel;
      }
      async createOffer() {
        return { type: "offer", sdp: "v=0 offer" };
      }
      async setLocalDescription(description: { sdp: string }) {
        this.localDescription = description;
      }
      async setRemoteDescription() {
        this.connectionState = "connected";
        pretend.drop = () => {
          this.connectionState = "failed";
          this.onconnectionstatechange?.();
        };
      }
      close() {
        this.connectionState = "closed";
      }
    }
    Object.defineProperty(window, "RTCPeerConnection", { configurable: true, value: PretendPeer });
  }, refused);
  return server;
}

const button = (page: Page) => page.getByRole("button", { name: "Talk to Courtal" });
const sheet = (page: Page) => page.locator('dialog[data-sheet="assistant"]');

async function open(page: Page) {
  await page.goto("/profile");
  await button(page).click();
  await expect(sheet(page)).toHaveAttribute("data-state", "open");
}

async function says(page: Page, ...events: unknown[]) {
  await page.evaluate((all) => {
    for (const event of all) (window as unknown as PretendWindow).pretend.emit(event);
  }, events);
}

const pretend = (page: Page) =>
  page.evaluate(() => {
    const { asked, stopped } = (window as unknown as PretendWindow).pretend;
    return { asked, stopped };
  });

/** The player asks for a court, and the assistant reads it back. */
async function asksToBook(page: Page) {
  await says(
    page,
    { type: "input_audio_buffer.committed", item_id: "a" },
    {
      type: "conversation.item.input_audio_transcription.completed",
      item_id: "a",
      transcript: "Tennis at Baza Test tomorrow at seven in the evening",
    },
    {
      type: "response.created",
      response: { id: "r1", metadata: { says: "1", question: QUESTION, asks: "book" } },
    },
    { type: "output_audio_buffer.started" },
    {
      type: "response.output_audio_transcript.done",
      response_id: "r1",
      item_id: "b",
      transcript: QUESTION,
    },
  );
}

async function expectAccessible(page: Page) {
  await expectLayoutOk(page, { within: 'dialog[data-sheet="assistant"]' });
  const { violations } = await new AxeBuilder({ page }).include('dialog[data-sheet="assistant"]').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test("accounts without the assistant see nothing of it", async ({ page, baseURL }) => {
  await setUp(page, baseURL, { available: false, secondsLeft: 0 });
  const answered = page.waitForResponse("**/api/v1/me/voice");
  await page.goto("/profile");
  await answered;
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveCount(4);
  await expect(button(page)).toHaveCount(0);
});

test("a venue with its own booking page is one tap away (COURTAL-374)", async ({ page, baseURL }) => {
  await setUp(page, baseURL);
  await open(page);
  await says(page, {
    type: "response.created",
    response: {
      id: "r1",
      metadata: { says: "1", link: "https://example.com/padel", venue: "Casa de Padel" },
    },
  });
  const link = sheet(page).getByRole("link", { name: "Book at Casa de Padel" });
  await expect(link).toHaveAttribute("href", "https://example.com/padel");
  await expect(link).toHaveAttribute("target", "_blank");
  await expectAccessible(page);
});

test("starts at once, books after a yes and stops the microphone", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await open(page);
  await expect(sheet(page).getByText("Listening")).toBeVisible();
  expect(server.started).toEqual(["v=0 offer"]);
  expect((await pretend(page)).asked).toBe(1);
  await expect(sheet(page).getByText("What you say goes to OpenAI")).toBeVisible();
  await expect(sheet(page).getByText(/Left this week: 2:/)).toBeVisible();
  await expectAccessible(page);

  await asksToBook(page);
  await expect(sheet(page).getByText("Speaking")).toBeVisible();
  const card = sheet(page).getByRole("region", { name: "Waiting for your answer" });
  await expect(card).toContainText(QUESTION);
  // The question is on its card only, not among the words too.
  await expect(sheet(page).getByRole("listitem")).toHaveCount(1);
  await expectAccessible(page);

  await card.getByRole("button", { name: "Book" }).click();
  await expect(card).toHaveCount(0);
  expect(server.answers).toEqual([true]);
  await says(
    page,
    { type: "response.created", response: { id: "r2", metadata: { says: "2", did: "yes" } } },
    {
      type: "response.output_audio_transcript.done",
      response_id: "r2",
      item_id: "c",
      transcript: "Booked: Court 1, tomorrow, 19:00-20:00.",
    },
  );
  await expect(sheet(page).getByText("Booked: Court 1")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  expect((await pretend(page)).stopped).toBe(1);
  await expect.poll(() => server.ended).toBe(1);

  await button(page).click();
  await expect(sheet(page).getByText("Listening")).toBeVisible();
  expect(server.started).toHaveLength(2);
});

test("a no books nothing, and an answer that did not arrive can be given again", async ({
  page,
  baseURL,
}) => {
  const server = await setUp(page, baseURL);
  await open(page);
  await expect(sheet(page).getByText("Listening")).toBeVisible();
  await asksToBook(page);
  const card = sheet(page).getByRole("region", { name: "Waiting for your answer" });
  server.answerStatus = 500;
  await card.getByRole("button", { name: "No" }).click();
  await expect(page.getByText("That did not work. Try again.")).toBeVisible();
  server.answerStatus = 204;
  await card.getByRole("button", { name: "No" }).click();
  await expect(card).toHaveCount(0);
  expect(server.answers).toEqual([false, false]);
});

test("a player whose microphone is refused types", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL, {}, true);
  await open(page);
  await expect(sheet(page).getByText("Courtal can't use your microphone.")).toBeVisible();
  const field = sheet(page).getByRole("textbox", { name: "Write here" });
  await field.fill("Tennis tomorrow at 19");
  await sheet(page).getByRole("button", { name: "Send" }).click();
  await expect(sheet(page).getByRole("listitem")).toContainText("Tennis tomorrow at 19");
  await expect(field).toHaveValue("");
  expect(server.typed).toEqual(["Tennis tomorrow at 19"]);
  await expectAccessible(page);
});

test("a reload with the sheet open starts nothing", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await page.goto("/profile?sheet=assistant");
  await expect(sheet(page).getByRole("button", { name: "Talk", exact: true })).toBeVisible();
  await expect(sheet(page).getByText("Left this week: 2:22")).toBeVisible();
  await expectAccessible(page);
  expect(server.started).toEqual([]);
  expect(await pretend(page)).toEqual({ asked: 0, stopped: 0 });
});

test("says when this week's time is used up, and where to book meanwhile", async ({ page, baseURL }) => {
  await setUp(page, baseURL, { secondsLeft: 0, limit: "week", resumesOn: "2026-12-14" });
  await open(page);
  await expect(sheet(page).getByText(/for this week\. It starts again on Monday/)).toBeVisible();
  await expect(sheet(page).getByRole("button", { name: "Talk", exact: true })).toHaveCount(0);
  await expectAccessible(page);
  await sheet(page).getByRole("link", { name: "Open Courts" }).click();
  await expect(page).toHaveURL(/\/courts$/);
});

test("says why it ended: the time ran out, or the connection was lost", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  await open(page);
  await expect(sheet(page).getByText("Listening")).toBeVisible();
  const drop = () => page.evaluate(() => (window as unknown as PretendWindow).pretend.drop());
  await drop();
  await expect(sheet(page).getByText("The connection was lost. Try again.")).toBeVisible();
  expect((await pretend(page)).stopped).toBe(1);

  await sheet(page).getByRole("button", { name: "Talk again" }).click();
  await expect(sheet(page).getByText("Listening")).toBeVisible();
  server.endedBecause = "time";
  server.voice = { available: true, secondsLeft: 0, limit: "week", resumesOn: "2026-12-14" };
  await drop();
  await expect(sheet(page).getByText(/used your time with the assistant for this week/)).toBeVisible();
});

test("closing while it connects leaves nothing on", async ({ page, baseURL }) => {
  const server = await setUp(page, baseURL);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/v1/me/voice-conversations", async (route) => {
    await held;
    return route.fallback();
  });
  await open(page);
  await expect(sheet(page).getByText("Connecting")).toBeVisible();
  await expect.poll(async () => (await pretend(page)).asked).toBe(1);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  expect((await pretend(page)).stopped).toBe(1);
  // The server had already started it: it is told to stop.
  release();
  await expect.poll(() => server.ended).toBe(1);
});
