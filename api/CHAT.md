# Group chat: the live connection

The chat's REST endpoints are in `openapi.yaml` under the `chats` tag:
- the inbox, a chat's header and its history;
- sending a message;
- marking a chat read.

This file covers what OpenAPI cannot describe: the live connection that pushes new messages to the people in a chat.

## In short

| What | Value |
|---|---|
| Protocol | STOMP 1.2 over a plain WebSocket (subprotocol `v12.stomp`), no SockJS |
| Endpoint | `/ws` on the API's host, for example `wss://api.courtal.app/ws` |
| Topic per chat | `/topic/chats/{chatId}` |
| Frame body | JSON, the `ChatEvent` schema in `openapi.yaml` |
| Sending | `POST /api/v1/chats/{chatId}/messages`, never a STOMP `SEND` (answered with an `ERROR` frame, `message:send-over-rest`) |

## Signing in

The connection uses the same two schemes as the REST API (`CONVENTIONS.md`, "Sign-in").

- **The website (cookie):**
  - the browser sends the `courtal_session` cookie with the WebSocket handshake by itself;
  - the `CONNECT` frame carries the CSRF token in an `X-XSRF-TOKEN` header, the same value as for REST calls that change data.
- **The apps (bearer):**
  - the `CONNECT` frame carries `Authorization: Bearer <accessToken>`;
  - no cookie and no CSRF token.

If the session is missing or expired, the server answers `CONNECT` with an `ERROR` frame whose `message` header is `unauthorized`, and closes the connection. The client refreshes the session (`POST /api/v1/auth/refresh`) and connects again.

Access tokens expire while a connection is open. The server does not drop a connection for that; it checks membership on every `SUBSCRIBE`. On a long-lived connection the client reconnects after each refresh, so that a signed-out user stops receiving messages.

## Subscribing

```
SUBSCRIBE
id:sub-0
destination:/topic/chats/2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e

^@
```

- Only the chat's members may subscribe: the organiser and the accepted players.
- Anyone else gets an `ERROR` frame with `message:chat-not-found`. The server says the same for chats that do not exist.
- When someone leaves the game or is removed, the server ends their subscription to its chat.
- **The inbox:** a client that shows the Chats inbox or the unread badge subscribes to each of the user's chats from `GET /api/v1/chats`. People are in a few chats at a time, so one subscription each is fine.

## What arrives

Every `MESSAGE` frame on a chat's topic has `content-type:application/json` and a `ChatEvent` body.

**A new message.** The sender gets their own copy too; clients drop a message whose `id` they already have.

```json
{
  "type": "message",
  "chatId": "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
  "message": {
    "id": "7b8c9d0e-1f2a-4b3c-9d4e-5f6a7b8c9d0e",
    "chatId": "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
    "kind": "text",
    "systemKey": null,
    "sender": { "userId": "6c1d2e3f-4a5b-4c6d-9e7f-8091a2b3c4d5", "firstName": "Mara", "initial": "M", "avatarUrl": null },
    "text": "Ajung la 18:20.",
    "sentAt": "2026-12-10T15:05:00Z"
  }
}
```

**The chat closed.** From now on the chat is read-only: the client hides the input. A message sent after this gets `409 chat-closed`.

```json
{ "type": "closed", "chatId": "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e", "message": null }
```

## Read-only chats

A client learns that a chat is read-only in three ways:
1. `readOnly: true` on `Chat` and `ChatSummary` in the REST responses;
2. the live `closed` event, if it is connected at that moment;
3. `409 chat-closed` when it tries to send.

`closesAt` says when the chat closes, when that is known. Decision D6 (COURTAL-20):
- people write in the chat until the game ends; a Find one later game's chat stays open until its time is set and the game ends;
- when the game ends, or is cancelled, the chat becomes read-only and the `closed` event is pushed;
- one year after the game ends, the chat and its messages are deleted, and it answers `chat-not-found`;
- each game of a repeating series has its own chat.

## Missed messages and order

- The live connection is only a shortcut. It does not replay what a client missed.
- After connecting or reconnecting, the client loads the newest page with `GET /api/v1/chats/{chatId}/messages` and merges it with what it has, by `id`.
- Messages are ordered by `sentAt`, then `id`.
- Opening a chat marks it read (`POST /api/v1/chats/{chatId}/read`). While the chat stays open, the client marks it read again when new messages arrive.

## Heartbeats

- The server offers `heart-beat:10000,10000`: a heartbeat every 10 seconds both ways.
- Clients accept it, so proxies do not drop idle connections and both sides notice a dead one.
