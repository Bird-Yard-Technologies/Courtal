"""Fills Courtal with demo games (COURTAL-100), before the public launch, through the public API, so it works against any deployed version.

    DEMO_PASSWORD=... python infra/scripts/demo-games.py https://courtal.ro

- The games are the seed's SAMPLE_OPEN_GAMES (kit/data/seed.json): their days count from today, so run it again
  whenever the demo games have passed.
- Each sample organiser gets a demo account, "<name>.demo@example.com", with DEMO_PASSWORD (at least 10 characters).
  Running it again signs the same accounts in.
- The other players in a sample game are added by first name, as friends without an account.
- Every game is open to everyone, with join requests approved by the organiser, so it shows in the public lists.

Only the Python standard library is used.
"""
import datetime
import json
import os
import pathlib
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

SEED = pathlib.Path(__file__).resolve().parents[2] / "kit" / "data" / "seed.json"


def ascii_name(name):
    return unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()


class Api:

    timeout = 30
    def __init__(self, base):
        self.base = base.rstrip("/")
        self.token = None

    def call(self, method, path, body=None):
        headers = {"Content-Type": "application/json", "Courtal-Session": "body", "Accept-Language": "ro"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        data = json.dumps(body).encode() if body is not None else None
        for _ in range(10):
            request = urllib.request.Request(self.base + path, data=data, headers=headers, method=method)
            try:
                with urllib.request.urlopen(request, timeout=self.timeout) as response:
                    text = response.read().decode()
                    return response.status, json.loads(text) if text else None
            except urllib.error.HTTPError as error:
                if error.code == 429:
                    wait = int(error.headers.get("Retry-After") or 30)
                    print(f"  rate limited, waiting {wait}s")
                    time.sleep(wait)
                    continue
                text = error.read().decode()
                return error.code, json.loads(text) if text.startswith("{") else text
        raise SystemExit(f"{method} {path}: still rate limited")


def sign_in(api, first_name, password):
    email = f"{ascii_name(first_name)}.demo@example.com"
    status, body = api.call("POST", "/api/v1/auth/sign-up", {"email": email, "password": password, "language": "ro"})
    if status == 409:
        status, body = api.call("POST", "/api/v1/auth/sign-in", {"email": email, "password": password})
    if status not in (200, 201):
        raise SystemExit(f"Could not sign in as {email}: {status} {body}")
    api.token = body["accessToken"]
    status, body = api.call("PATCH", "/api/v1/me", {"firstName": first_name, "cityId": "cluj"})
    if status != 200:
        raise SystemExit(f"Could not set the name of {email}: {status} {body}")
    return email


def game_input(sample, seed, today):
    sport = next(s for s in seed["SPORTS"] if s["id"] == sample["sport"])
    fmt = next(f for f in sport["fm"] if f["id"] == sample["fmt"])
    positions = [p for p, _ in fmt["p"]]
    with_positions = positions != ["player"]
    venue = next((v for v in seed["VENUES"] if v["name"] == sample["venue"]), None)
    players = sample["players"]

    def position(row):
        return positions[row[2]] if with_positions else None

    return {
        "sportId": sample["sport"],
        "formatId": sample["fmt"],
        "positionsEnabled": with_positions,
        "levelId": sample["level"],
        "cityId": "cluj",
        "venueId": venue["id"] if venue else None,
        "customVenueName": None if venue else sample["venue"],
        "court": "have",
        "day": (today + datetime.timedelta(days=sample["day"])).isoformat(),
        "startTime": sample["time"],
        "candidateDays": [],
        "timeWindowIds": [],
        "lengthMinutes": 90,
        "repeat": "once",
        "openToEveryone": True,
        "publicPositionIds": positions if with_positions else [],
        "linkJoin": "approval",
        "organiserPositionId": position(players[0]),
        "namedPlayers": [{"positionId": position(row), "name": row[0]} for row in players[1:]],
    }


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    password = os.environ.get("DEMO_PASSWORD", "")
    if len(password) < 10:
        raise SystemExit("Set DEMO_PASSWORD to at least 10 characters.")
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    today = datetime.datetime.now(ZoneInfo("Europe/Bucharest")).date()
    api = Api(sys.argv[1])
    for sample in seed["SAMPLE_OPEN_GAMES"]:
        email = sign_in(api, sample["org"], password)
        game = game_input(sample, seed, today)
        status, body = api.call("POST", "/api/v1/games", game)
        if status != 201:
            raise SystemExit(f"Could not create {sample['id']}: {status} {body}")
        print(f"{body['title']} on {game['day']} at {game['startTime']} by {sample['org']} ({email}): {body['inviteLink']}")


if __name__ == "__main__":
    main()
