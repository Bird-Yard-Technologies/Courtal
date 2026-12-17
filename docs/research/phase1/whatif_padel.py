"""What-if: the same players if 'years' and 'competition' were answered for padel only (scratch check, not a proposal of numbers)."""
import importlib.util, os, sys, tempfile, io, contextlib
repo = sys.argv[1]
_t = tempfile.mkdtemp(); os.makedirs(os.path.join(_t, "docs")); sys.argv = ["level-survey.py", _t]
with contextlib.redirect_stdout(io.StringIO()):
    spec = importlib.util.spec_from_file_location("ls", f"{repo}/docs/level-survey.py"); ls = importlib.util.module_from_spec(spec); spec.loader.exec_module(ls)
qs = getattr(ls, "survey_v1", ls.survey)("padel")  # version 1, as phase 1 ran it
def sc(a): return ls.score(qs, {q["id"]: q["answers"][a[q["id"]]]["id"] for q in qs})
base = dict(
 A=dict(placement=2, volley=3, walls=1, overhead=4, years=4, coaching=3, frequency=2, competition=2),
 B=dict(placement=3, volley=3, walls=3, overhead=3, years=4, coaching=1, frequency=3, competition=1),
 H=dict(placement=1, volley=1, walls=3, overhead=1, years=4, coaching=1, frequency=2, competition=0),
 D=dict(placement=3, volley=2, walls=2, overhead=4, years=2, coaching=0, frequency=3, competition=0),
)
padel_only = dict(A=dict(years=1, coaching=0, competition=0), B=dict(years=2), H=dict(years=1, coaching=0))
for k, a in base.items():
    b = dict(a, **padel_only.get(k, {}))
    print(k, "now", sc(a), "padel-only history", sc(b))
# D if the overhead answer were the honest 'simple overhead'
print("D honest overhead", sc(dict(base["D"], overhead=1)), "and placement intermediate", sc(dict(base["D"], overhead=1, placement=2)))
