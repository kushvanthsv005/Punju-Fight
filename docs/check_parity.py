"""Compare all fields of the Python and standalone TypeScript rules at every tick."""

import json
from pathlib import Path
import subprocess, sys, tempfile, math

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from backend import combat

frontend = root / "frontend"
runner = """
const {fighter,duel}=require('./combat.js')
const inputs=JSON.parse(require('fs').readFileSync(0,'utf8'))
for(const {p1,p2,frames} of inputs){
 const pair=[fighter({bird:p1},0),fighter({bird:p2},1)]
 for(const cc of frames){
  const ok=duel(pair,...cc)
  console.log(JSON.stringify([ok,pair]))
 }
}
"""


def trace(index):
    def key(t, side):
        # Both players generate meter through the real signature, combo and basic attacks.
        if t < 18:
            buttons = 0
        elif t < 44:
            buttons = 8
        elif t < 80:
            buttons = 32
        elif t < 91:
            buttons = 64
        elif t < 145:
            buttons = 1
        elif t < 190:
            buttons = 128
        elif t < 219:
            buttons = 3
        elif t < 230:
            buttons = 4
        elif t < 260:
            buttons = 16 if side else 1
        elif t < 276:
            buttons = 256
        elif t < 301:
            buttons = 512
        elif t < 325:
            buttons = 1024
        else:
            buttons = 0
        return dict(
            x=1 if not side else -1, z=0, buttons=buttons, mode=(index + side) % 4
        )

    return dict(
        p1=f"r{index}",
        p2=f"r{(index + 1) % 20}",
        frames=[[key(t, 0), key(t, 1)] for t in range(330)],
    )


def check(a, b, path=""):
    if type(a) is dict:
        for k in a:
            if k != "max":
                check(a[k], b[k], path + "." + k)
    elif type(a) is list:
        assert len(a) == len(b), path
        for i, (x, y) in enumerate(zip(a, b)):
            check(x, y, path + f"[{i}]")
    elif type(a) in (float, int):
        assert math.isclose(a, b, abs_tol=1e-7), (path, a, b)
    else:
        assert a == b, (path, a, b)


with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(
        [
            "node",
            "node_modules/typescript/bin/tsc",
            "src/combat.ts",
            "--module",
            "commonjs",
            "--resolveJsonModule",
            "--esModuleInterop",
            "--skipLibCheck",
            "--target",
            "es2022",
            "--outDir",
            tmp,
        ],
        cwd=frontend,
        check=True,
    )
    cases = list(map(trace, range(20)))
    path = Path(tmp) / "run.cjs"
    path.write_text(runner)
    out = subprocess.run(
        ["node", str(path)],
        cwd=tmp,
        text=True,
        capture_output=True,
        input=json.dumps(cases),
        check=True,
    )
    lines = iter(out.stdout.splitlines())
    count = 0
    for case in cases:
        fighters = [
            combat.fighter({"bird": case[k]}, i) for i, k in enumerate(("p1", "p2"))
        ]
        for t, keys in enumerate(case["frames"]):
            ok = combat.step(
                fighters,
                [(c["x"], c["z"], c["buttons"] | (c["mode"] << 11)) for c in keys],
            )
            check([ok, fighters], json.loads(next(lines)), case["p1"] + ":" + str(t))
            count += 1
    assert next(lines, None) is None
    print(count, "ticks matched across the roster")
