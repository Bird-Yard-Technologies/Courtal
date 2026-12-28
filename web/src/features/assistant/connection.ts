import { allowedDeviceLocation } from "@/components/shell/map-centre";
import { browserApi, csrfHeaders } from "@/lib/api/browser";

import type { TalkEvent } from "./conversation";

/** Why it did not start, or ended: the contract's words, and `limit` when nothing is left. */
export type EndedBecause = "finished" | "time" | "spent" | "off-topic" | "failed" | "limit";

export type Handlers = {
  /** The browser gave no microphone: the player types. */
  onNoMicrophone: () => void;
  onStarted: (id: string, secondsLeft: number) => void;
  onEvent: (event: TalkEvent) => void;
  /** Never called after `close`. */
  onEnded: (because: EndedBecause) => void;
};

/** The assistant asks for the city when the location takes longer. */
const LOCATION_MS = 1500;

/** A connection that comes back by itself, such as from Wi-Fi to mobile data, gets this long. */
const RECONNECT_MS = 5000;

/**
 * One conversation: the microphone and the assistant's voice go straight between this browser and OpenAI, over a call
 * that our server makes and controls (POST /me/voice-conversations). The returned function ends it: the microphone
 * stops at once, also while it is still connecting.
 */
export function talk(withMicrophone: boolean, handlers: Handlers): () => void {
  let over = false;
  /** Ended from here, so nothing is told any more. */
  let closed = false;
  let id: string | undefined;
  let headers: Record<string, string> = {};
  let microphone: MediaStream | undefined;
  let losing: number | undefined;
  const audio = new Audio();
  audio.autoplay = true;
  const peer = new RTCPeerConnection();

  function release() {
    over = true;
    window.clearTimeout(losing);
    microphone?.getTracks().forEach((track) => track.stop());
    audio.srcObject = null;
    peer.close();
  }

  function hangUp(conversationId: string) {
    // It also goes out while the page is closing.
    void browserApi()
      .DELETE("/api/v1/me/voice-conversations/{conversationId}", {
        params: { path: { conversationId } },
        headers,
        keepalive: true,
      })
      .catch(() => {});
  }

  function end(because: EndedBecause) {
    if (over) return;
    release();
    handlers.onEnded(because);
  }

  /** The line is gone: the server knows why. */
  async function lost() {
    if (over) return;
    release();
    let because: EndedBecause = "failed";
    if (id) {
      try {
        const { data } = await browserApi().GET("/api/v1/me/voice-conversations/{conversationId}", {
          params: { path: { conversationId: id } },
        });
        if (data?.endedBecause) because = data.endedBecause;
        else hangUp(id);
      } catch {
        hangUp(id);
      }
    }
    if (!closed) handlers.onEnded(because);
  }

  async function start() {
    // Only when the browser already allows it: a second question next to the microphone's would be too much.
    const locating = allowedDeviceLocation(LOCATION_MS);
    if (withMicrophone) {
      try {
        microphone = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        if (!over) handlers.onNoMicrophone();
      }
    }
    if (over) {
      microphone?.getTracks().forEach((track) => track.stop());
      return;
    }
    peer.ontrack = (event) => {
      audio.srcObject = event.streams[0] ?? null;
      // Refused without a tap on some browsers: what is said is on the screen too.
      void audio.play().catch(() => {});
    };
    peer.onconnectionstatechange = () => {
      window.clearTimeout(losing);
      if (peer.connectionState === "failed" || peer.connectionState === "closed") void lost();
      if (peer.connectionState === "disconnected")
        losing = window.setTimeout(() => void lost(), RECONNECT_MS);
    };
    if (microphone) for (const track of microphone.getTracks()) peer.addTrack(track, microphone);
    else peer.addTransceiver("audio", { direction: "recvonly" });
    const events = peer.createDataChannel("oai-events");
    events.onmessage = (message) => {
      if (over) return;
      try {
        handlers.onEvent(JSON.parse(String(message.data)) as TalkEvent);
      } catch {
        // Not an event of ours.
      }
    };
    events.onclose = () => void lost();

    await peer.setLocalDescription(await peer.createOffer());
    headers = await csrfHeaders();
    const location = await locating;
    const { data, response } = await browserApi().POST("/api/v1/me/voice-conversations", {
      body: { sdp: peer.localDescription?.sdp ?? "", ...(location && { location }) },
      headers,
    });
    if (!data) return end(response.status === 429 ? "limit" : "failed");
    // Closed meanwhile: the server must not go on counting.
    if (over) return hangUp(data.id);
    id = data.id;
    handlers.onStarted(data.id, data.secondsLeft);
    await peer.setRemoteDescription({ type: "answer", sdp: data.sdp });
  }

  void start().catch(() => {
    if (id) hangUp(id);
    end("failed");
  });
  return () => {
    closed = true;
    if (over) return;
    release();
    if (id) hangUp(id);
  };
}
