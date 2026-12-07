"""Create the Courtal backlog in Jira from the Markdown files in this folder.

Usage (from the backlog folder or anywhere):
    python create_jira_issues.py validate   # parse files, check ids and links, no network
    python create_jira_issues.py check      # connect to Jira, show project, issue types, link types
    python create_jira_issues.py create     # create epics, then stories and tasks (skips ones already created)
    python create_jira_issues.py link       # add "blocks" links from the "needs:" lists
    python create_jira_issues.py update [ids]  # rewrite summaries, descriptions and labels (all, or only the plan ids given)
    python create_jira_issues.py assign     # assign open issues: backend to David Biris, web to Marius
    python create_jira_issues.py assignments [path]  # write docs/agent-assignments.md from Jira

Credentials come from JIRA_EMAIL and JIRA_API_TOKEN in the environment, or from the
Windows user environment (HKCU\\Environment) if the process does not have them.
The token is never printed. Created keys are saved to jira-keys.json so reruns are safe.
"""

import base64
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = "https://birdyard.atlassian.net"
PROJECT = "COURTAL"
HERE = Path(__file__).resolve().parent
KEYS_FILE = HERE / "jira-keys.json"
SOURCE_FILES = sorted(HERE.glob("0*.md"))

OWNER_TEXT = {
    "backend": "Agent A (backend)",
    "web": "Agent B (website)",
    "team": "The team",
}

# ---------------------------------------------------------------- parsing

HEAD_EPIC = re.compile(r"^# EPIC (\S+) \| (.+?) \| (\S+)\s*$")
HEAD_ITEM = re.compile(
    r"^## (STORY|TASK) (\S+) \| (.+?) \| (\S+) \| (\S+) \| (\S+) \| needs:(.*)$"
)


def parse_backlog():
    epics, items = [], []
    current_epic = None
    current = None
    for path in SOURCE_FILES:
        text = path.read_text(encoding="utf-8")
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        for line in text.splitlines():
            m = HEAD_EPIC.match(line)
            if m:
                current_epic = {
                    "kind": "Epic",
                    "id": m.group(1),
                    "title": m.group(2).strip(),
                    "milestone": m.group(3).strip(),
                    "body": [],
                }
                epics.append(current_epic)
                current = current_epic
                continue
            m = HEAD_ITEM.match(line)
            if m:
                needs = [n.strip() for n in m.group(7).split(",") if n.strip()]
                current = {
                    "kind": "Story" if m.group(1) == "STORY" else "Task",
                    "id": m.group(2),
                    "title": m.group(3).strip(),
                    "owner": m.group(4).strip(),
                    "size": m.group(5).strip(),
                    "milestone": m.group(6).strip(),
                    "needs": needs,
                    "epic": current_epic["id"] if current_epic else None,
                    "body": [],
                }
                items.append(current)
                continue
            if line.startswith("#"):
                raise SystemExit(f"Unrecognised heading in {path.name}: {line}")
            if current is not None:
                current["body"].append(line)
    for x in epics + items:
        x["body"] = "\n".join(x["body"]).strip("\n")
    return epics, items


def validate(epics, items):
    ids = [x["id"] for x in epics + items]
    dupes = {i for i in ids if ids.count(i) > 1}
    problems = []
    if dupes:
        problems.append(f"Duplicate ids: {sorted(dupes)}")
    known = set(ids)
    for it in items:
        for n in it["needs"]:
            if n not in known:
                problems.append(f"{it['id']} needs unknown id {n}")
        if not it["epic"]:
            problems.append(f"{it['id']} has no epic")
        if it["size"] not in ("S", "M", "L"):
            problems.append(f"{it['id']} has odd size {it['size']}")
        if not it["body"]:
            problems.append(f"{it['id']} has an empty description")
    for x in epics + items:
        adf(x)  # raises if the Markdown cannot be converted
    return problems


# ------------------------------------------------- Markdown -> Atlassian Document Format

INLINE = re.compile(r"(`[^`]+`|\*\*[^*]+\*\*|https?://[^\s)]+)")


def inline_nodes(text, extra_marks=None):
    nodes = []
    for part in INLINE.split(text):
        if not part:
            continue
        marks = list(extra_marks or [])
        if part.startswith("`") and part.endswith("`") and len(part) > 1:
            # ADF allows code only on its own (or with a link), so bold is dropped here
            keep = [m for m in marks if m["type"] == "link"]
            nodes.append({"type": "text", "text": part[1:-1], "marks": keep + [{"type": "code"}]})
        elif part.startswith("**") and part.endswith("**") and len(part) > 4:
            nodes.extend(inline_nodes(part[2:-2], marks + [{"type": "strong"}]))
        elif part.startswith("http"):
            url = part.rstrip(".,;:")
            tail = part[len(url):]
            nodes.append({"type": "text", "text": url, "marks": marks + [{"type": "link", "attrs": {"href": url}}]})
            if tail:
                nodes.append({"type": "text", "text": tail, **({"marks": marks} if marks else {})})
        else:
            node = {"type": "text", "text": part}
            if marks:
                node["marks"] = marks
            nodes.append(node)
    for n in nodes:
        if "marks" in n and not n["marks"]:
            del n["marks"]
    return nodes


def para(text):
    return {"type": "paragraph", "content": inline_nodes(text)}


LI = re.compile(r"^(\s*)([-*]|\d+\.)\s+(.*)$")
FENCE = re.compile(r"^(\s*)```(\w*)\s*$")


def tokenize(md):
    tokens, lines, i = [], md.splitlines(), 0
    while i < len(lines):
        line = lines[i]
        f = FENCE.match(line)
        if f:
            indent, lang, code = len(f.group(1)), f.group(2), []
            i += 1
            while i < len(lines) and not FENCE.match(lines[i]):
                code.append(lines[i][indent:] if lines[i][:indent].strip() == "" else lines[i])
                i += 1
            i += 1
            tokens.append(("code", indent, lang, "\n".join(code)))
            continue
        if not line.strip():
            tokens.append(("blank", 0, None, None))
        else:
            m = LI.match(line)
            if m:
                ordered = m.group(2)[0].isdigit()
                tokens.append(("li", len(m.group(1)), ordered, m.group(3)))
            else:
                tokens.append(("text", len(line) - len(line.lstrip()), None, line.strip()))
        i += 1
    return tokens


def code_block(tok):
    node = {"type": "codeBlock", "content": [{"type": "text", "text": tok[3]}] if tok[3] else []}
    if tok[2]:
        node["attrs"] = {"language": tok[2]}
    return node


def next_nonblank(tokens, i):
    while i < len(tokens) and tokens[i][0] == "blank":
        i += 1
    return i


def parse_list(tokens, i, indent, ordered):
    lst = {"type": "orderedList", "attrs": {"order": 1}, "content": []} if ordered else {"type": "bulletList", "content": []}
    while i < len(tokens):
        tok = tokens[i]
        if tok[0] != "li" or tok[1] != indent or tok[2] != ordered:
            break
        item = {"type": "listItem", "content": [para(tok[3])]}
        i += 1
        while i < len(tokens):
            j = next_nonblank(tokens, i)
            if j >= len(tokens):
                i = j
                break
            t = tokens[j]
            if t[1] <= indent:
                break
            if t[0] == "li":
                sub, i = parse_list(tokens, j, t[1], t[2])
                item["content"].append(sub)
            elif t[0] == "code":
                item["content"].append(code_block(t))
                i = j + 1
            else:  # indented paragraph belonging to this item
                buf, k = [t[3]], j + 1
                while k < len(tokens) and tokens[k][0] == "text" and tokens[k][1] > indent:
                    buf.append(tokens[k][3])
                    k += 1
                item["content"].append(para(" ".join(buf)))
                i = k
        lst["content"].append(item)
        j = next_nonblank(tokens, i)
        if j < len(tokens) and tokens[j][0] == "li" and tokens[j][1] == indent and tokens[j][2] == ordered:
            i = j
            continue
        break
    return lst, i


def md_to_blocks(md):
    tokens, blocks, i = tokenize(md), [], 0
    while i < len(tokens):
        tok = tokens[i]
        if tok[0] == "blank":
            i += 1
        elif tok[0] == "li":
            lst, i = parse_list(tokens, i, tok[1], tok[2])
            blocks.append(lst)
        elif tok[0] == "code":
            blocks.append(code_block(tok))
            i += 1
        else:
            buf = [tok[3]]
            i += 1
            while i < len(tokens) and tokens[i][0] == "text":
                buf.append(tokens[i][3])
                i += 1
            blocks.append(para(" ".join(buf)))
    return blocks


def meta_line(x):
    if x["kind"] == "Epic":
        return f"Plan id {x['id']}. Milestone {x['milestone'].upper()}."
    parts = [
        f"Plan id {x['id']}.",
        f"Owner: {OWNER_TEXT.get(x['owner'].split(',')[0], x['owner'])}.",
        f"Size: {x['size']}.",
        f"Milestone: {x['milestone'].upper()}.",
    ]
    if x["needs"]:
        parts.append(f"Blocked by: {', '.join(x['needs'])}.")
    return " ".join(parts)


def adf(x):
    content = [
        {"type": "paragraph", "content": [{"type": "text", "text": meta_line(x), "marks": [{"type": "em"}]}]},
        {"type": "rule"},
    ] + md_to_blocks(x["body"])
    return {"type": "doc", "version": 1, "content": content}


def labels(x):
    out = [x["milestone"]]
    if x["kind"] != "Epic":
        out += x["owner"].split(",")
        out.append("size-" + x["size"].lower())
    return sorted(set(out))


def summary(x):
    return f"[{x['id']}] {x['title']}"


# ---------------------------------------------------------------- Jira client

def credentials():
    email, token = os.environ.get("JIRA_EMAIL"), os.environ.get("JIRA_API_TOKEN")
    if (not email or not token) and sys.platform == "win32":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as k:
                email = email or winreg.QueryValueEx(k, "JIRA_EMAIL")[0]
                token = token or winreg.QueryValueEx(k, "JIRA_API_TOKEN")[0]
        except OSError:
            pass
    if not email or not token:
        raise SystemExit("JIRA_EMAIL and JIRA_API_TOKEN are not set.")
    return email.strip(), token.strip()


class Jira:
    def __init__(self):
        email, token = credentials()
        self.auth = "Basic " + base64.b64encode(f"{email}:{token}".encode()).decode()

    def call(self, method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(SITE + path, data=data, method=method)
        req.add_header("Authorization", self.auth)
        req.add_header("Accept", "application/json")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:2000]
            raise SystemExit(f"{method} {path} failed: HTTP {e.code}\n{detail}")


def load_keys():
    return json.loads(KEYS_FILE.read_text(encoding="utf-8")) if KEYS_FILE.exists() else {}


def save_keys(keys):
    KEYS_FILE.write_text(json.dumps(keys, indent=2), encoding="utf-8")


def issue_types(jira):
    proj = jira.call("GET", f"/rest/api/3/project/{PROJECT}")
    types = {t["name"]: t for t in proj.get("issueTypes", [])}
    return proj, types


# ---------------------------------------------------------------- commands

def cmd_validate():
    epics, items = parse_backlog()
    problems = validate(epics, items)
    stories = sum(1 for i in items if i["kind"] == "Story")
    tasks = sum(1 for i in items if i["kind"] == "Task")
    links = sum(len(i["needs"]) for i in items)
    print(f"Files: {[p.name for p in SOURCE_FILES]}")
    print(f"Epics: {len(epics)}, stories: {stories}, decision tasks: {tasks}, blocking links: {links}")
    for e in epics:
        n = sum(1 for i in items if i["epic"] == e["id"])
        print(f"  {e['id']:4} {e['title']} ({n} issues)")
    if problems:
        print("PROBLEMS:")
        for p in problems:
            print("  " + p)
        sys.exit(1)
    print("No problems found.")


def cmd_check():
    jira = Jira()
    me = jira.call("GET", "/rest/api/3/myself")
    print(f"Signed in as: {me.get('displayName')}")
    proj, types = issue_types(jira)
    print(f"Project: {proj['key']} {proj['name']} (style: {proj.get('style')}, type: {proj.get('projectTypeKey')})")
    print("Issue types:", ", ".join(f"{n}{' (subtask)' if t.get('subtask') else ''}" for n, t in types.items()))
    for name in ("Epic", "Story", "Task"):
        if name not in types:
            print(f"  MISSING issue type: {name}")
            continue
        meta = jira.call("GET", f"/rest/api/3/issue/createmeta/{PROJECT}/issuetypes/{types[name]['id']}?maxResults=100")
        fields = meta.get("fields") or meta.get("values") or []
        required = [f["name"] for f in fields if f.get("required") and f.get("fieldId") not in ("project", "issuetype", "summary", "reporter")]
        has_labels = any(f.get("fieldId") == "labels" for f in fields)
        has_parent = any(f.get("fieldId") == "parent" for f in fields)
        print(f"  {name}: extra required fields: {required or 'none'}; labels: {has_labels}; parent: {has_parent}")
    lt = jira.call("GET", "/rest/api/3/issueLinkType")
    print("Link types:", ", ".join(f"{t['name']} ({t['outward']} / {t['inward']})" for t in lt["issueLinkTypes"]))
    existing = jira.call("POST", "/rest/api/3/search/jql", {"jql": f"project = {PROJECT}", "maxResults": 5, "fields": ["summary"]})
    print(f"Existing issues in project (first 5): {[i['key'] + ' ' + i['fields']['summary'] for i in existing.get('issues', [])]}")


def fields_for(x, types, keys):
    f = {
        "project": {"key": PROJECT},
        "issuetype": {"id": types[x["kind"]]["id"]},
        "summary": summary(x),
        "description": adf(x),
        "labels": labels(x),
    }
    if x["kind"] != "Epic" and x.get("epic"):
        f["parent"] = {"key": keys[x["epic"]]}
    return f


def cmd_create():
    epics, items = parse_backlog()
    problems = validate(epics, items)
    if problems:
        raise SystemExit("Fix these first:\n" + "\n".join(problems))
    jira = Jira()
    _, types = issue_types(jira)
    for name in ("Epic", "Story", "Task"):
        if name not in types:
            raise SystemExit(f"Issue type {name} not found in {PROJECT}.")
    keys = load_keys()
    created = 0
    for x in epics + items:
        if x["id"] in keys:
            continue
        res = jira.call("POST", "/rest/api/3/issue", {"fields": fields_for(x, types, keys)})
        keys[x["id"]] = res["key"]
        save_keys(keys)
        created += 1
        print(f"{res['key']:12} {summary(x)}")
    print(f"Created {created} issues, {len(keys)} in total.")


def cmd_update():
    epics, items = parse_backlog()
    only = set(sys.argv[2:])
    unknown = only - {x["id"] for x in epics + items}
    if unknown:
        raise SystemExit(f"Unknown plan ids: {', '.join(sorted(unknown))}")
    jira = Jira()
    _, types = issue_types(jira)
    keys = load_keys()
    for x in epics + items:
        if x["id"] not in keys or (only and x["id"] not in only):
            continue
        f = fields_for(x, types, keys)
        f.pop("project")
        f.pop("issuetype")
        jira.call("PUT", f"/rest/api/3/issue/{keys[x['id']]}", {"fields": f})
        print(f"updated {keys[x['id']]} {summary(x)}")


def cmd_link():
    epics, items = parse_backlog()
    jira = Jira()
    keys = load_keys()
    done_file = HERE / "jira-links.json"
    done = set(json.loads(done_file.read_text(encoding="utf-8"))) if done_file.exists() else set()
    lt = jira.call("GET", "/rest/api/3/issueLinkType")["issueLinkTypes"]
    blocks = next((t for t in lt if t["name"].lower() == "blocks"), None)
    if not blocks:
        raise SystemExit("No 'Blocks' link type found.")
    first = True
    for it in items:
        for n in it["needs"]:
            pair = f"{n}>{it['id']}"
            if pair in done:
                continue
            blocker, blocked = keys[n], keys[it["id"]]
            jira.call("POST", "/rest/api/3/issueLink", {
                "type": {"name": blocks["name"]},
                # Jira reads this as "inwardIssue <outward verb> outwardIssue", i.e. blocker blocks blocked
                "inwardIssue": {"key": blocker},
                "outwardIssue": {"key": blocked},
            })
            if first:
                # make sure the direction is right: the blocked issue must say "is blocked by" the blocker
                links = jira.call("GET", f"/rest/api/3/issue/{blocked}?fields=issuelinks")["fields"]["issuelinks"]
                ok = any(l.get("outwardIssue", {}).get("key") == blocker or l.get("inwardIssue", {}).get("key") == blocker for l in links)
                shown = [(l["type"]["inward"], l["inwardIssue"]["key"]) if "inwardIssue" in l else (l["type"]["outward"], l["outwardIssue"]["key"]) for l in links]
                print(f"Direction check on {blocked}: {shown}")
                if not any(rel == blocks["inward"] and k == blocker for rel, k in shown):
                    raise SystemExit("Link direction looks wrong; stopping after the first link so it can be checked.")
                first = False
            done.add(pair)
            done_file.write_text(json.dumps(sorted(done), indent=2), encoding="utf-8")
            print(f"{blocker} blocks {blocked}   ({n} blocks {it['id']})")
    print(f"{len(done)} links in total.")


ASSIGNMENTS_HEADER = """# Agent assignments

Which agent takes which Jira issue. Generated from Jira by `python docs/backlog/create_jira_issues.py assignments`; regenerate it whenever issues are added or reordered. Jira (project `COURTAL`, board 34) is the live source for status; the status column below is a snapshot from {date}.

## Who is who

| Owner | Works in | Takes issues labelled | Runs as |
|---|---|---|---|
| **Agent A: backend** | `api/`, `backend/`, `infra/` | `backend` | Run by David Biris. Jira assignee: **David Biris** |
| **Agent B: website** | `web/` | `web` | Run by Marius Constantin MOLDOVAN. Jira assignee: **Marius Constantin MOLDOVAN** |
| **Team** | decisions, data collection, legal | `team`, `decision` | People on the team. Unassigned until the team picks someone |

Every issue that is not Done is already assigned in Jira to the person behind its owner. New issues get the same treatment with `python docs/backlog/create_jira_issues.py assign`.

Each issue has exactly one owner. An agent never takes an issue owned by the other agent or by the team, even if it is free. If an issue looks like it belongs to someone else, say so in a Jira comment instead of taking it.

## How an agent picks its next issue

1. Go down the list below, in order.
2. Take the first issue that:
   - belongs to you;
   - is not Done;
   - has every blocker Done. A blocker owned by the team is usually a decision: if it is open, skip the issue and comment on it.
3. If nothing of yours is free, say so and stop. Never work around an open decision.

## How to start and finish an issue

1. **Start:**
   - check the issue is assigned to your Jira assignee (see the table above), and assign it if not;
   - move it to **In Progress**;
   - only then create the branch `COURTAL-<number>-<short-name>` from an up-to-date `main`.
2. **Work:** commits start with the key; one pull request per issue, titled `COURTAL-<number> <title>`.
3. **Merged:** move the issue to **Done** right away, with a comment linking the pull request, before starting anything else.

## All issues, in board order

{counts}
"""

OWNER = {"backend": "Agent A", "web": "Agent B", "team": "Team", "decision": "Team"}
# The person each agent's issues are assigned to in Jira. Team issues stay unassigned until the team picks someone.
ASSIGNEE = {"Agent A": ("David Biris", "712020:6e1967e5-c471-434c-ba3e-b4e3c51ac578"),
            "Agent B": ("Marius Constantin MOLDOVAN", "712020:04f45c9d-bf0c-4607-99e4-27f75cab67fc")}
MILESTONE_NAMES = {
    "m0": "M0 Foundations", "m1": "M1 Accounts", "m2": "M2 Core loop", "m3": "M3 Games and chat",
    "m4": "M4 Find and courts", "m5": "M5 Public beta of the website", "m6": "M6 Mobile apps",
}


def search_issues(jira, jql, fields):
    issues, token = [], None
    while True:
        body = {"jql": jql, "maxResults": 100, "fields": fields}
        if token:
            body["nextPageToken"] = token
        r = jira.call("POST", "/rest/api/3/search/jql", body)
        issues += r["issues"]
        token = r.get("nextPageToken")
        if not token:
            return issues


def owner_of(issue):
    owners = sorted({OWNER[l] for l in issue["fields"]["labels"] if l in OWNER})
    if len(owners) != 1:
        raise SystemExit(f"{issue['key']} has {owners or 'no'} owner labels; fix the labels first")
    return owners[0]


def cmd_assign():
    """Assign every issue that is not Done to the person behind its owner (see ASSIGNEE)."""
    jira = Jira()
    issues = search_issues(jira, f"project = {PROJECT} AND issuetype != Epic AND statusCategory != Done ORDER BY Rank ASC",
                           ["labels", "assignee"])
    changed = 0
    for i in issues:
        who = ASSIGNEE.get(owner_of(i))
        current = (i["fields"]["assignee"] or {}).get("accountId")
        if not who or current == who[1]:
            continue
        jira.call("PUT", f"/rest/api/3/issue/{i['key']}/assignee", {"accountId": who[1]})
        changed += 1
        print(f"{i['key']} -> {who[0]}")
    print(f"{changed} issues assigned, {len(issues) - changed} left as they were.")


def cmd_assignments():
    import datetime
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE.parent / "agent-assignments.md"
    jira = Jira()
    issues = search_issues(jira, f"project = {PROJECT} AND issuetype != Epic ORDER BY Rank ASC",
                           ["summary", "labels", "status", "issuelinks", "parent", "assignee"])
    rows_by_ms, counts = {}, {"Agent A": 0, "Agent B": 0, "Team": 0}
    for i in issues:
        f = i["fields"]
        labels = f["labels"]
        owner = owner_of(i)
        assignee = (f["assignee"] or {}).get("displayName", "unassigned")
        counts[owner] += 1
        m = re.match(r"\[(\S+)\]\s*(.*)", f["summary"])
        plan_id, title = (m.group(1), m.group(2)) if m else ("", f["summary"])
        if plan_id in ("E12-S2", "E12-S3"):
            owner += " (to confirm with D16)"
        blockers = [l["inwardIssue"]["key"] for l in f["issuelinks"]
                    if l["type"]["name"] == "Blocks" and "inwardIssue" in l]
        ms = next((l for l in labels if re.fullmatch(r"m\d", l)), "m?")
        rows_by_ms.setdefault(ms, []).append(
            f"| {i['key']} | {plan_id} | {title} | {owner} | {assignee} | {f['status']['name']} | {', '.join(blockers) or 'none'} |")
    out = [ASSIGNMENTS_HEADER.format(
        date=datetime.date.today().isoformat(),
        counts=f"{len(issues)} issues: {counts['Agent A']} for agent A, {counts['Agent B']} for agent B, {counts['Team']} for the team.")]
    for ms in sorted(rows_by_ms):
        out.append(f"\n### {MILESTONE_NAMES.get(ms, ms)}\n")
        out.append("| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |")
        out.append("|---|---|---|---|---|---|---|")
        out.extend(rows_by_ms[ms])
    target.write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
    print(f"Wrote {target} with {len(issues)} issues: {counts}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "validate"
    {"validate": cmd_validate, "check": cmd_check, "create": cmd_create, "link": cmd_link, "update": cmd_update,
     "assign": cmd_assign, "assignments": cmd_assignments}.get(cmd, lambda: sys.exit(__doc__))()
