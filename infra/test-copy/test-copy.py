#!/usr/bin/env python3
"""The private copy of Courtal for testing (COURTAL-288). Needs Docker; see README.md in this folder.

    python infra/test-copy/test-copy.py start      build it, start it, and add the made-up people when it is empty
    python infra/test-copy/test-copy.py reset      wipe it and put it back as new
    python infra/test-copy/test-copy.py stop       stop it and keep its data

start and reset take --no-build, to use the images already built.
    python infra/test-copy/test-copy.py whatsapp 40700000001 "Rezervare demo"
    python infra/test-copy/test-copy.py whatsapp 40700000001 --tap "s:tennis"
    python infra/test-copy/test-copy.py whatsapp 40700000001 --voice note.ogg

It never talks to courtal.ro: every address below is this computer.
"""

import argparse
import base64
import datetime
import importlib.util
import json
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

HERE = pathlib.Path(__file__).resolve().parent
COMPOSE = ["docker", "compose", "-f", str(HERE / "docker-compose.yml")]
SITE = "http://localhost:8388"
CALENDAR = "http://management.localhost:8388"
MAIL = "http://localhost:8325"
WHATSAPP = "http://localhost:8389"

# Made-up accounts on this computer only.
PASSWORD = "test-copy-1234"
TEAM = "team@courtal.test"
# Added by the backend itself, as on courtal.ro (EnjoyVenue.java), without an admin.
ENJOY = {"id": "e2b1f0a4-7c3d-4f6e-8a95-1d2c3b4a5f60", "name": "Clubul de Tenis Enjoy", "admin": "Radu"}
PLAYERS = [("Maria", "ro"), ("Andrei", "ro"), ("Elena", "ro"), ("Vlad", "ro"), ("Ioana", "ro"), ("Tom", "en")]
VENUES = [
    {"name": "Baza Test", "slug": "test", "admin": "Ana", "courts": [("Teren " + str(n), ["tennis"], 150) for n in range(1, 6)]},
    {"name": "Baza Vecină", "slug": "vecina", "admin": "Mihai", "courts": [("Padel 1", ["padel"], 180), ("Fotbal", ["football"], 250)]},
]

_spec = importlib.util.spec_from_file_location("demo_games", HERE.parent / "scripts" / "demo-games.py")
demo_games = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(demo_games)
# A laptop that is also building something can be slow.
demo_games.Api.timeout = 180


def fetch(url, body=None, timeout=60):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        sys.exit(f"{url}: {error.code} {error.read().decode(errors='replace')}")


def email_of(name):
    return f"{demo_games.ascii_name(name)}@courtal.test"


def expect(status, answer, what):
    if status not in (200, 201, 204):
        sys.exit(f"{what}: {status} {answer}")
    return answer


def account(email, name, language):
    """Signs up through the website's own API, confirms the email with the caught link, and sets the name."""
    api = demo_games.Api(SITE)
    body = {"email": email, "password": PASSWORD, "language": language}
    api.token = expect(*api.call("POST", "/api/v1/auth/sign-up", body), f"Sign up {email}")["accessToken"]
    expect(*api.call("PATCH", "/api/v1/me", {"firstName": name, "cityId": "cluj"}), f"Name {email}")
    token = None
    for _ in range(40):
        query = urllib.parse.quote(f'to:"{email}"')
        for message in fetch(f"{MAIL}/api/v1/search?query={query}")["messages"]:
            found = re.search(r"/confirm-email\?token=([\w%.-]+)", fetch(f"{MAIL}/api/v1/message/{message['ID']}")["Text"])
            token = token or (found and urllib.parse.unquote(found[1]))
        if token:
            break
        time.sleep(0.5)
    if not token:
        sys.exit(f"No confirmation email for {email}")
    expect(*api.call("POST", "/api/v1/auth/email-confirmation/confirm", {"token": token}), f"Confirm {email}")
    return api


def fill():
    seed = json.loads(demo_games.SEED.read_text(encoding="utf-8"))
    today = datetime.datetime.now(ZoneInfo("Europe/Bucharest")).date()
    team = account(TEAM, "Echipa", "ro")
    for name, language in PLAYERS:
        account(email_of(name), name, language)
    organisers = {}
    for sample in seed["SAMPLE_OPEN_GAMES"]:
        name = sample["org"]
        if name not in organisers:
            organisers[name] = account(f"{demo_games.ascii_name(name)}.organiser@courtal.test", name, "ro")
        game = demo_games.game_input(sample, seed, today)
        expect(*organisers[name].call("POST", "/api/v1/games", game), f"Game {sample['id']}")
    enjoy = account(email_of(ENJOY["admin"]), ENJOY["admin"], "ro")
    invited = {"firstName": ENJOY["admin"], "email": email_of(ENJOY["admin"]), "language": "ro"}
    expect(*team.call("POST", f"/api/v1/management/venues/{ENJOY['id']}/admins", invited), "Enjoy's admin")
    expect(*enjoy.call("PUT", "/api/v1/management/whatsapp", {"enabled": True}), "Enjoy's WhatsApp")
    for venue in VENUES:
        admin = account(email_of(venue["admin"]), venue["admin"], "ro")
        invited = {"firstName": venue["admin"], "email": email_of(venue["admin"]), "language": "ro"}
        body = {"name": venue["name"], "slug": venue["slug"], "admin": invited}
        expect(*team.call("POST", "/api/v1/management/venues", body), f"Venue {venue['name']}")
        ids = []
        for name, sports, price in venue["courts"]:
            court = {"name": name, "sportIds": sports, "pricePerHourRon": price}
            ids.append(expect(*admin.call("POST", "/api/v1/management/courts", court), f"Court {name}")["id"])
        week = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
        hours = {"days": [{"weekday": d, "hours": [{"opensAt": "08:00", "closesAt": "22:00"}]} for d in week]}
        expect(*admin.call("PUT", "/api/v1/management/opening-hours", hours), "Opening hours")
        expect(*admin.call("PUT", "/api/v1/management/whatsapp", {"enabled": True}), "WhatsApp")
        customers = ["Popescu A.", "Ionescu D.", "Marin C.", "Dobre L.", "Stan R."]
        for day in range(1, 6):
            for n, court_id in enumerate(ids[:3]):
                at = datetime.time(9 + 3 * n + day % 3)
                start = datetime.datetime.combine(today + datetime.timedelta(days=day), at, ZoneInfo("Europe/Bucharest"))
                booking = {
                    "customerName": customers[(day + n) % 5],
                    "customerPhone": f"0700 000 1{day}{n}",
                    "courtId": court_id,
                    "startsAt": start.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "lengthMinutes": 90 if n == 1 else 60,
                    "paid": n == 0,
                }
                expect(*admin.call("POST", "/api/v1/management/bookings", booking), "Booking")


def compose(*args):
    if subprocess.run([*COMPOSE, *args]).returncode:
        sys.exit("Docker could not do that; its message is above.")


def is_empty():
    request = urllib.request.Request(
        SITE + "/api/v1/auth/sign-in",
        data=json.dumps({"email": email_of(VENUES[-1]["admin"]), "password": PASSWORD}).encode(),
        headers={"Content-Type": "application/json", "Courtal-Session": "body"},
    )
    try:
        urllib.request.urlopen(request, timeout=30).close()
        return False
    except urllib.error.HTTPError:
        return True


def start(build):
    if build:
        # One after the other: together they can need more memory than Docker has.
        compose("build", "backend")
        compose("build", "web")
    compose("up", "-d", "--wait", "postgres", "mailpit", "whatsapp", "s3", "backend", "web", "proxy")
    compose("run", "--rm", "s3-init")
    if is_empty():
        print("Adding made-up people, games, venues and bookings")
        try:
            fill()
        except (SystemExit, OSError) as problem:
            sys.exit(f"{problem}\nOnly some of the made-up people were added. Run: test-copy.py reset --no-build")
    print(
        f"""
Courtal              {SITE}
The venue calendar   {CALENDAR}
Caught emails        {MAIL}
Everyone's password  {PASSWORD}
Players              {", ".join(email_of(name) for name, _ in PLAYERS)}
Venue admins         {", ".join(f"{email_of(v['admin'])} ({v['name']})" for v in [*VENUES, ENJOY])}
The Courtal team     {TEAM}
WhatsApp             python infra/test-copy/test-copy.py whatsapp 40700000001 "Rezervare test\""""
    )


def whatsapp(args):
    message = {"from": args.number, "name": args.name}
    if args.tap:
        message["tap"] = args.tap
    elif args.voice:
        message["voice"] = base64.b64encode(pathlib.Path(args.voice).read_bytes()).decode()
    else:
        message["text"] = args.text or ""
    for answer in fetch(WHATSAPP + "/send", message)["answers"]:
        print(answer["bot"])
        for choice in answer["choices"]:
            print(f"   [{choice['title']}] {choice.get('description') or ''}  --tap {choice['id']}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("start", "reset"):
        commands.add_parser(name).add_argument("--no-build", action="store_true", help="Use the images already built")
    commands.add_parser("stop")
    chat = commands.add_parser("whatsapp")
    chat.add_argument("number", help="Any made-up number with its country code")
    chat.add_argument("text", nargs="?")
    chat.add_argument("--tap", help="The id of a button or row the bot offered")
    chat.add_argument("--voice", help="An audio file")
    chat.add_argument("--name", default="Test", help="The name on the WhatsApp profile")
    args = parser.parse_args()
    if args.command == "whatsapp":
        whatsapp(args)
    elif args.command == "stop":
        compose("stop")
    else:
        if args.command == "reset":
            compose("down", "--volumes")
        start(build=not args.no_build)


if __name__ == "__main__":
    main()
