#!/usr/bin/env python3
"""Add a venue to the calendar and invite its first admin (COURTAL-234, decision D31).

Run it from a laptop:

    python infra/scripts/add-venue.py --name "Baza Sportivă Clujana" --slug clujana \
        --admin-name Mihai --admin-email mihai@example.com

A venue that is already in the calendar gets one more admin with its id instead of a name and a slug, for example
Enjoy, which the backend adds itself (EnjoyVenue.java):

    python infra/scripts/add-venue.py --venue-id e2b1f0a4-7c3d-4f6e-8a95-1d2c3b4a5f60 \
        --admin-name Mihai --admin-email mihai@example.com

It asks for your own Courtal sign-in, which must be one of the team's emails (TEAM_EMAILS on the server), and never
stores it. The admin gets an email with a link to choose a password, valid for 7 days. Someone who already has a
Courtal account is only linked to the venue.
"""

import argparse
import getpass
import json
import sys
import urllib.error
import urllib.request


def call(base, method, path, body, token=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(base + path, data=data, method=method)
    request.add_header("Content-Type", "application/json")
    request.add_header("Courtal-Session", "body")
    if token:
        request.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            raw = response.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        problem = e.read().decode(errors="replace")
        try:
            problem = json.loads(problem).get("detail") or problem
        except ValueError:
            pass
        sys.exit(f"{method} {path}: {e.code} {problem}")


def main():
    parser = argparse.ArgumentParser(description="Add a venue to the calendar and invite its first admin.")
    parser.add_argument("--server", default="https://courtal.ro", help="Courtal's address (default https://courtal.ro)")
    parser.add_argument("--venue-id", help="A venue already in the calendar: only add an admin to it")
    parser.add_argument("--name", help="The venue's name, as it should show in the calendar")
    parser.add_argument("--slug", help="The word in its WhatsApp link: lowercase letters, digits, hyphens")
    parser.add_argument("--courtal-venue-id", help="The same place in Courtal's public list of venues, if it is there")
    parser.add_argument("--admin-name", required=True, help="The admin's first name")
    parser.add_argument("--admin-email", required=True, help="The admin's email")
    parser.add_argument("--language", choices=["ro", "en"], default="ro", help="The invitation's language")
    args = parser.parse_args()
    if not args.venue_id and not (args.name and args.slug):
        parser.error("Give --name and --slug for a new venue, or --venue-id for one already in the calendar")
    base = args.server.rstrip("/")

    email = input("Your Courtal email: ").strip()
    password = getpass.getpass("Your Courtal password: ")
    session = call(base, "POST", "/api/v1/auth/sign-in", {"email": email, "password": password})
    token = session["accessToken"]
    del password

    invited = {"firstName": args.admin_name, "email": args.admin_email, "language": args.language}
    if args.venue_id:
        admin = call(base, "POST", f"/api/v1/management/venues/{args.venue_id}/admins", invited, token)
    else:
        venue = {"name": args.name, "slug": args.slug, "admin": invited}
        if args.courtal_venue_id:
            venue["courtalVenueId"] = args.courtal_venue_id
        created = call(base, "POST", "/api/v1/management/venues", venue, token)
        admin = created["admins"][0]
        print(f"Added {created['name']} ({created['slug']}).")
    if admin["status"] == "invited":
        print(f"{admin['firstName']} gets an email to choose a password, valid until {admin['invitationExpiresAt']}.")
    else:
        print(f"{admin['firstName']} already has a Courtal account and can sign in at https://management.courtal.ro.")


if __name__ == "__main__":
    main()
