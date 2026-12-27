"""How many people at once the private copy handles with as much room as courtal.ro's server has (COURTAL-295).

    python infra/test-copy/load.py                  the whole run, about eight minutes
    python infra/test-copy/load.py 50 100           only with 50 and 100 people

Start the copy first (test-copy.py start). This gives it 1 vCPU and 1 GB of memory, has made-up people browse, search and
chat, has many book the same hour at once, and sends the bot a burst of messages. It never calls anything but this
computer. Afterwards the copy is as it was, with a few more bookings and messages.

A person here opens a page or does something about every 5 seconds, which is quick for a real one.
"""

import argparse
import collections
import concurrent.futures
import datetime
import http.client
import importlib.util
import json
import pathlib
import random
import subprocess
import sys
import threading
import time
import uuid

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("test_copy", HERE / "test-copy.py")
copy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(copy)

SMALL = [*copy.COMPOSE, "-f", str(HERE / "small-server.yml")]
SERVICES = ["postgres", "backend", "web", "proxy"]
CGROUP = "/sys/fs/cgroup/courtal-small"
# The server's own programs take about 150 MB of its 1 GB.
MEMORY = 874 * 1024 * 1024
SWAP = 2 * 1024 * 1024 * 1024
STEP_SECONDS = 30
THINK_SECONDS = 5
# A page is quick when 95 of 100 come within this.
QUICK = 1.0


def host(command):
    """Runs a command on Docker's own Linux, where the limits are."""
    run = ["docker", "run", "--rm", "--privileged", "--pid=host", "--cgroupns=host", "-v", "/sys/fs/cgroup:/sys/fs/cgroup"]
    return subprocess.run([*run, "python:3.13-alpine", "sh", "-c", command], capture_output=True, text=True)


def shrink():
    done = host(
        f"mkdir -p {CGROUP} && cd {CGROUP} && echo '100000 100000' > cpu.max && echo {MEMORY} > memory.max"
        f" && echo {SWAP} > memory.swap.max"
    )
    if done.returncode:
        sys.exit(f"The limits could not be set: {done.stderr}")
    if subprocess.run([*SMALL, "up", "-d", "--wait", "--no-build", *SERVICES]).returncode:
        sys.exit("The small copy did not start; Docker's message is above.")


def room():
    """Memory in use, memory moved to disk, and the seconds of processor used so far."""
    out = host(f"cd {CGROUP} && cat memory.current memory.swap.current && grep usage_usec cpu.stat").stdout.split()
    return int(out[0]) / 2**20, int(out[1]) / 2**20, int(out[3]) / 1e6


class Client:
    """One person's browser: its own connection, and what every call took."""

    def __init__(self, token, seen):
        self.token = token
        self.seen = seen
        self.line = None

    def call(self, kind, method, path, body=None, wanted=(200, 201, 204)):
        headers = {"Authorization": f"Bearer {self.token}", "Host": "localhost:8388"}
        if body is not None:
            headers["Content-Type"] = "application/json"
        if kind == "page":
            headers = {"Host": "localhost:8388", "Cookie": "courtal_session=load", "Accept-Language": "ro"}
        began = time.perf_counter()
        status, answer = 0, b""
        for _ in range(2):
            try:
                if self.line is None:
                    self.line = http.client.HTTPConnection("127.0.0.1", 8388, timeout=30)
                self.line.request(method, path, None if body is None else json.dumps(body), headers)
                reply = self.line.getresponse()
                status, answer = reply.status, reply.read()
                break
            except (http.client.RemoteDisconnected, ConnectionResetError, BrokenPipeError):
                # An idle connection that was closed meanwhile: a browser opens another one.
                self.line = None
            except (OSError, http.client.HTTPException):
                self.line = None
                break
        self.seen.append((kind, time.perf_counter() - began, status in wanted, status))
        try:
            return status, json.loads(answer or b"null")
        except ValueError:
            return status, None


def tokens():
    found = []
    for name, _ in copy.PLAYERS:
        api = copy.demo_games.Api(copy.SITE)
        body = {"email": copy.email_of(name), "password": copy.PASSWORD}
        found.append(copy.expect(*api.call("POST", "/api/v1/auth/sign-in", body), f"Sign in {name}")["accessToken"])
    return found


def person(client, until, day, wait):
    """Goes through the app as people do: mostly looking, now and then writing."""
    if wait(random.uniform(0, THINK_SECONDS)):
        return
    while time.monotonic() < until:
        what = random.random()
        if what < 0.3:
            client.call("page", "GET", "/")
            client.call("home", "GET", "/api/v1/me")
            client.call("home", "GET", "/api/v1/feed?limit=20")
        elif what < 0.55:
            client.call("page", "GET", "/courts")
            client.call("courts", "GET", f"/api/v1/venues?cityId=cluj&q={random.choice(['', 'ten', 'baz', 'clu'])}")
            client.call(
                "court times", "GET", f"/api/v1/venues/enjoy/court-times?day={day}&sportId=tennis&lengthMinutes=60"
            )
        elif what < 0.8:
            client.call("page", "GET", "/games")
            client.call("games", "GET", "/api/v1/open-games?cityId=cluj")
            client.call("games", "GET", "/api/v1/me/games?role=joined")
        else:
            _, chats = client.call("chats", "GET", "/api/v1/chats")
            items = (chats or {}).get("items") or []
            if items:
                chat = random.choice(items)["id"]
                client.call("chats", "GET", f"/api/v1/chats/{chat}/messages")
        if wait(random.uniform(0.5, 1.5) * THINK_SECONDS):
            return


def at(times, part):
    ordered = sorted(times)
    return ordered[min(len(ordered) - 1, int(len(ordered) * part))]


def crowd(people, signed_in, day):
    seen = []
    stop = threading.Event()
    until = time.monotonic() + STEP_SECONDS
    before = room()
    began = time.monotonic()
    clients = [Client(random.choice(signed_in), seen) for _ in range(people)]
    threads = [threading.Thread(target=person, args=(c, until, day, stop.wait), daemon=True) for c in clients]
    for t in threads:
        t.start()
    time.sleep(STEP_SECONDS)
    stop.set()
    for t in threads:
        t.join(35)
    took = time.monotonic() - began
    after = room()
    bad = collections.Counter(f"{kind} {status or 'no answer'}" for kind, _, fine, status in seen if not fine)
    kinds = collections.defaultdict(list)
    for kind, seconds, _, _ in seen:
        kinds[kind].append(seconds)
    every = [seconds for _, seconds, _, _ in seen]
    print(
        f"{people:4} people: {len(seen) / took:5.0f} calls a second, half within {at(every, 0.5) * 1000:5.0f} ms,"
        f" 95 of 100 within {at(every, 0.95) * 1000:6.0f} ms, {sum(bad.values())} failed;"
        f" processor {100 * (after[2] - before[2]) / took:3.0f}%, memory {after[0]:4.0f} MB, on disk {after[1]:4.0f} MB"
    )
    slowest = sorted(kinds.items(), key=lambda k: -at(k[1], 0.95))[:3]
    print("            slowest: " + ", ".join(f"{k} {at(v, 0.95) * 1000:.0f} ms" for k, v in slowest))
    if bad:
        print("            failed: " + ", ".join(f"{k} x{n}" for k, n in bad.most_common(6)))
    return at(every, 0.95) <= QUICK and not bad


def recovered(signed_in):
    """How long until a person who comes now is served quickly again. The next step starts from a calm server."""
    began = time.monotonic()
    quick = 0
    while time.monotonic() - began < 120 and quick < 3:
        seen = []
        Client(signed_in[0], seen).call("home", "GET", "/api/v1/me")
        quick = quick + 1 if seen[0][2] and seen[0][1] < 0.3 else 0
        time.sleep(0.2)
    took = time.monotonic() - began
    print("            " + (f"calm again after {took:.0f} s" if quick == 3 else "NOT CALM AGAIN after two minutes"))


def race(signed_in, day):
    """Many people book the same hour at once: as many get a court as there are courts, never more."""
    seen = []
    client = Client(signed_in[0], seen)
    path = f"/api/v1/venues/enjoy/court-times?day={day}&sportId=tennis&lengthMinutes=60"
    free = [t for t in client.call("times", "GET", path)[1]["times"] if t["priceRon"] is not None]
    if not free:
        print("Booking the same hour: no free time left on that day. Run test-copy.py reset.")
        return
    slot = free[len(free) // 2]

    def book(n):
        body = {
            "venueId": "enjoy",
            "sportId": "tennis",
            "startsAt": slot["startsAt"],
            "lengthMinutes": 60,
            "priceRon": slot["priceRon"],
            "idempotencyKey": str(uuid.uuid4()),
        }
        me = Client(signed_in[n % len(signed_in)], seen)
        return me.call("book", "POST", "/api/v1/me/court-bookings", body, (201, 409))

    with concurrent.futures.ThreadPoolExecutor(40) as pool:
        answers = list(pool.map(book, range(40)))
    statuses = collections.Counter(status for status, _ in answers)
    times = [seconds for kind, seconds, _, _ in seen if kind == "book"]
    courts = collections.Counter(b["courtName"] for status, b in answers if status == 201)
    twice = [name for name, n in courts.items() if n > 1]
    print(
        f"40 book the same hour at once: {statuses[201]} got a court, {statuses[409]} were told it is taken,"
        f" {40 - statuses[201] - statuses[409]} failed, all within {max(times) * 1000:.0f} ms;"
        f" {'A COURT WAS BOOKED TWICE' if twice else 'no court twice'}"
    )
    for status, b in answers:
        if status == 201:
            client = [Client(t, []) for t in signed_in]
            for c in client:
                if c.call("cancel", "POST", f"/api/v1/me/court-bookings/{b['id']}/cancel")[0] == 200:
                    break


def burst(people):
    """Everybody writes to the bot in the same moment."""

    def write(n):
        began = time.perf_counter()
        try:
            answers = copy.fetch(copy.WHATSAPP + "/send", {"from": f"4070000{1000 + n}", "text": "Rezervare test"})["answers"]
        except (SystemExit, OSError):
            answers = []
        # The stand-in waits a second for more before it answers.
        return bool(answers), time.perf_counter() - began - 1

    with concurrent.futures.ThreadPoolExecutor(people) as pool:
        done = list(pool.map(write, range(people)))
    times = [seconds for answered, seconds in done if answered]
    print(
        f"{people} write to the bot at once: {len(times)} answered"
        + (f", half within {at(times, 0.5):.1f} s, the last after {max(times):.1f} s" if times else "")
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("people", nargs="*", type=int, default=[25, 50, 100, 200])
    steps = parser.parse_args().people
    sys.stdout.reconfigure(line_buffering=True)
    shrink()
    try:
        signed_in = tokens()
        admin = copy.demo_games.Api(copy.SITE)
        body = {"email": copy.email_of(copy.ENJOY["admin"]), "password": copy.PASSWORD}
        admin.token = copy.expect(*admin.call("POST", "/api/v1/auth/sign-in", body), "Enjoy's admin")["accessToken"]
        copy.expect(*admin.call("PUT", "/api/v1/management/app-bookings", {"enabled": True}), "Bookings in the app")
        day = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        # Java compiles what it runs often: a call costs five times as much on a server that has just started.
        print("Warming up", flush=True)
        warm = [Client(random.choice(signed_in), []) for _ in range(30)]
        until = time.monotonic() + 75
        threads = [threading.Thread(target=person, args=(c, until, day, lambda _: False), daemon=True) for c in warm]
        for t in threads:
            t.start()
        for t in threads:
            t.join(60)
        for people in steps:
            crowd(people, signed_in, day)
            recovered(signed_in)
        race(signed_in, day)
        burst(50)
        health = host("dmesg 2>/dev/null | grep -c 'courtal-small.*oom' || true").stdout.strip()
        print(f"Programs stopped for lack of memory: {health or 0}")
    finally:
        # Back to the copy without limits.
        subprocess.run([*copy.COMPOSE, "up", "-d", "--wait", "--no-build", *SERVICES])


if __name__ == "__main__":
    main()
