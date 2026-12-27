"""A pretend WhatsApp for the private test copy (COURTAL-288): Meta's side of the Cloud API, for made-up numbers.

The bot sends its messages here instead of to Meta, and POST /send gives the bot a message as any made-up number, signed
as Meta signs them, and answers with what the bot said. Nothing goes to Meta. Only the standard library is used.

    POST /send        {"from": "40700000001", "text": "..."} or {"tap": "<id>"} or {"voice": "<base64 audio>"}
    GET  /chat/<number>   the whole conversation
    GET  /health
"""

import base64
import hashlib
import hmac
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SECRET = os.environ["APP_SECRET"].encode()
PHONE_NUMBER_ID = os.environ["PHONE_NUMBER_ID"]
WEBHOOK = os.environ["WEBHOOK"]

# How long to wait for the bot: until it has been quiet for a moment after its last message.
QUIET = 1.0
LONGEST = 45.0

chats = {}
media = {}
changed = threading.Condition()


def simple(message):
    """The bot's message as a player sees it: the text, and the buttons or rows with the ids to tap."""
    if message.get("type") != "interactive":
        return {"bot": message.get("text", {}).get("body", ""), "choices": []}
    interactive = message["interactive"]
    action = interactive["action"]
    if interactive["type"] == "button":
        choices = [b["reply"] for b in action["buttons"]]
    else:
        choices = [row for section in action["sections"] for row in section["rows"]]
    return {"bot": interactive["body"]["text"], "choices": choices, "opens_with": action.get("button")}


def add(number, entry):
    with changed:
        chats.setdefault(number, []).append({**entry, "at": time.time()})
        changed.notify_all()


def offered(number, tapped):
    """The newest button or row with this id, whole or without its part after "@" (what the button is about)."""
    for entry in reversed(chats.get(number, [])):
        for choice in entry.get("choices", []):
            if tapped in (choice["id"], choice["id"].split("@")[0]):
                return choice["id"], choice["title"], bool(entry.get("opens_with"))
    return None, None, False


def deliver(request):
    number = re.sub(r"\D", "", str(request.get("from", "")))
    if not 8 <= len(number) <= 15:
        return 400, {"error": "from must be a phone number with its country code, for example 40700000001"}
    message = {"from": number, "id": f"wamid.test.{uuid.uuid4()}", "timestamp": str(int(time.time()))}
    if "tap" in request:
        tapped, title, from_list = offered(number, request["tap"])
        if title is None:
            return 400, {"error": f"The bot has not offered {request['tap']!r} to {number}"}
        kind = "list_reply" if from_list else "button_reply"
        message |= {"type": "interactive", "interactive": {"type": kind, kind: {"id": tapped, "title": title}}}
        add(number, {"player": f"[{title}]"})
    elif "voice" in request:
        media_id = str(uuid.uuid4().int)[:15]
        media[media_id] = (base64.b64decode(request["voice"]), request.get("mime", "audio/ogg; codecs=opus"))
        message |= {"type": "audio", "audio": {"id": media_id, "mime_type": media[media_id][1], "voice": True}}
        add(number, {"player": "[voice message]"})
    else:
        message |= {"type": "text", "text": {"body": str(request.get("text", ""))}}
        add(number, {"player": message["text"]["body"]})
    seen = len(chats[number])
    body = json.dumps(
        {
            "object": "whatsapp_business_account",
            "entry": [
                {
                    "id": "1",
                    "changes": [
                        {
                            "field": "messages",
                            "value": {
                                "messaging_product": "whatsapp",
                                "metadata": {"display_phone_number": "40700000000", "phone_number_id": PHONE_NUMBER_ID},
                                "contacts": [{"profile": {"name": request.get("name", "Test")}, "wa_id": number}],
                                "messages": [message],
                            },
                        }
                    ],
                }
            ],
        }
    ).encode()
    signature = "sha256=" + hmac.new(SECRET, body, hashlib.sha256).hexdigest()
    call = urllib.request.Request(
        WEBHOOK, data=body, headers={"Content-Type": "application/json", "X-Hub-Signature-256": signature}
    )
    try:
        urllib.request.urlopen(call, timeout=15).close()
    except urllib.error.HTTPError as error:
        return 502, {"error": f"The backend answered {error.code}"}
    except OSError as error:
        return 502, {"error": f"The backend could not be reached: {error}"}
    until = time.time() + LONGEST
    with changed:
        while time.time() < until:
            answers = [e for e in chats[number][seen:] if "bot" in e]
            quiet_for = time.time() - answers[-1]["at"] if answers else 0
            if answers and quiet_for >= QUIET:
                break
            changed.wait(QUIET - quiet_for if answers else 1)
        return 200, {"answers": [e for e in chats[number][seen:] if "bot" in e]}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def answer(self, status, body, content_type="application/json"):
        raw = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        last = self.path.rstrip("/").split("/")[-1]
        if self.path == "/health":
            self.answer(200, {"status": "UP"})
        elif self.path.startswith("/chat/"):
            self.answer(200, chats.get(re.sub(r"\D", "", last), []))
        elif self.path.startswith("/media/") and last in media:
            self.answer(200, media[last][0], media[last][1])
        elif self.path.startswith("/v23.0/") and last in media:
            size, mime = len(media[last][0]), media[last][1]
            self.answer(200, {"url": f"http://whatsapp:8000/media/{last}", "mime_type": mime, "file_size": size})
        else:
            self.answer(404, {"error": "Nothing here"})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        if self.path == "/send":
            self.answer(*deliver(body))
        elif self.path == f"/v23.0/{PHONE_NUMBER_ID}/messages":
            add(re.sub(r"\D", "", body.get("to", "")), simple(body))
            self.answer(200, {"messages": [{"id": f"wamid.test.{uuid.uuid4()}"}]})
        else:
            self.answer(404, {"error": {"code": 100, "message": "Nothing here"}})


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
