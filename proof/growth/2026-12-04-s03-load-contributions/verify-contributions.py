"""Check the S-03 results against rational arithmetic, with optional TAP evidence."""
import base64
import json
import subprocess
import sys
from decimal import Decimal, localcontext
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
TEST = "src/studio/industries/structural/loadContributions.test.ts"


def ordinary(value):
    with localcontext() as context:
        context.prec = 80
        decimal = format(Decimal(value.numerator) / Decimal(value.denominator), "f")
    return decimal.rstrip("0").rstrip(".") if "." in decimal else decimal


def fixtures():
    inputs, answers = [], []
    for i in range(1, 61):
        factor_a = Fraction(75 + i, 100)
        factor_b = Fraction(50 + i, 100)
        wind = -i - 1
        if i <= 40:
            length, rate = Fraction(i % 16 + 1, 2), (i % 11 + 1) * 4
            sign = -1 if i % 2 else 1
            gravity = 5 if i % 3 else 10
            member = sign * length * rate * gravity / 1000
            applied = Fraction(10000 + i, 1000)
            dead, unit = applied + member, "kN"
            extra = dict(length=ordinary(length), rate=str(rate), gravity=str(gravity),
                         direction="Negative" if sign < 0 else "Positive", applied=str(10000 + i))
            canonical = Fraction(1)
        else:
            dead, unit = Fraction(i + 20), "lbf"
            canonical = Fraction("4.4482216152605") / 1000
            extra = dict(applied=ordinary(dead / 1000))
            member = None
        inputs.append(dict(unit=unit, dead=ordinary(dead), wind=str(wind), fa=ordinary(factor_a), fb=ordinary(factor_b), **extra))
        a, b = dead * canonical, wind * canonical
        answers.append([ordinary(a), ordinary(b), ordinary(a * factor_a), ordinary(b * factor_b),
                        ordinary(a * factor_a + b * factor_b), ordinary(member) if member is not None else None])
    return inputs, answers


NODE = """
import {readFileSync} from "node:fs";
import {loadContributionFixture} from "./proof/growth/2026-12-04-s03-load-contributions/fixture.ts";
import {bindLoadContributions, evaluateLoadContributions} from "./src/studio/industries/structural/loadContributions.ts";
const rows=JSON.parse(readFileSync(0,"utf8")).map(p=>{
  const {structuralForm: schedule,value}=loadContributionFixture("comparison");
  const [dl,wind]=schedule.loadCases;
  Object.assign(dl,{unit:p.unit,magnitude:p.dead});
  Object.assign(wind,{unit:p.unit,magnitude:p.wind});
  [schedule.combinationFactors[0].factor.value,schedule.combinationFactors[1].factor.value]=[p.fa,p.fb];
  const [force,mass,opposing]=value.entries;
  if (p.unit==="kN"){
    schedule.members[0].length.value=p.length;
    schedule.sections[0].massKgPerM.value=p.rate;
    Object.assign(mass,{direction:p.direction,gravity:p.gravity});
    Object.assign(force,{unit:"N",value:p.applied});
    Object.assign(opposing,{unit:"kN",value:p.wind});
  } else {
    value.entries=[force,opposing];
    Object.assign(force,{unit:"kip",value:p.applied});
    Object.assign(opposing,{unit:"lbf",value:p.wind});
  }
  const bound=bindLoadContributions(value,schedule,"comparison");
  const r=evaluateLoadContributions(bound,schedule,"comparison");
  if (r.status!=="reconciled") throw Error(JSON.stringify(r));
  const [a,b]=r.cases;
  return [a.sumKN,b.sumKN,a.factoredKN,b.factoredKN,r.appliedTotalKN,a.entries[1]?.forceKN??null];
});
console.log(JSON.stringify(rows));
"""


def tap(name, mutation=None):
    args = ["node", "--disable-warning=ExperimentalWarning"]
    if mutation:
        before, after = mutation
        hook = """import {registerHooks} from "node:module";
import {readFileSync} from "node:fs";
registerHooks({load(url,context,load){
  const result=load(url,context);
  if (!url.endsWith("/structural/loadContributions.ts")) return result;
  const source=readFileSync(new URL(url),"utf8");
  const before=BEFORE,after=AFTER;
  if (source.split(before).length!==2) throw Error("Mutation marker changed");
  return {...result, source:source.replace(before,after)};
}});""".replace("BEFORE", json.dumps(before)).replace("AFTER", json.dumps(after))
        args += ["--import", "data:text/javascript;base64," + base64.b64encode(hook.encode()).decode()]
    result = subprocess.run(args + ["--test", "--test-reporter=tap", TEST], cwd=ROOT, capture_output=True)
    output = result.stdout.decode("utf-8")
    if mutation:
        if result.returncode == 0 or "not ok" not in output or "ERR_ASSERTION" not in output:
            raise RuntimeError(name + " did not fail the expected assertion\n" + output + result.stderr.decode())
    elif result.returncode != 0:
        raise RuntimeError(output + result.stderr.decode())
    normalized = "\n".join(line.rstrip() for line in output.splitlines()) + "\n"
    (HERE / name).write_text(normalized, encoding="utf-8", newline="\n")
    print(name, next(line for line in output.splitlines() if line.startswith("# fail ")))


if __name__ == "__main__":
    inputs, answers = fixtures()
    check = subprocess.run(["node", "--disable-warning=ExperimentalWarning", "--input-type=module", "-e", NODE],
                           input=json.dumps(inputs), text=True, capture_output=True, encoding="utf-8", cwd=ROOT, check=True)
    actual = json.loads(check.stdout)
    assert actual == answers, [(p, a, b) for p, a, b in zip(inputs, actual, answers) if a != b][:1]
    print("60 combinations, 120 case sums, 120 factored case contributions, 60 combined totals and 40 member weights matched exact fractions.")
    if "--record" in sys.argv:
        tap("green.tap")
        tap("red-weight-sign.tap", ('entry.direction === "Negative" ? -1n : 1n', 'entry.direction === "Negative" ? 1n : 1n'))
        tap("red-lost-factor.tap", ("combined += sum * factorValue;", "combined += sum * 1000n;"))
