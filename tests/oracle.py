"""Independent exhaustive differential test. Run with Python 3.12 from src."""

import json
import random
import subprocess
from collections import Counter
from itertools import product
from pathlib import Path

SEED = 20261227
SRC = Path(__file__).resolve().parents[1]
FIELDS = {"h", "b", "total", "count", "ways", "levels"}


def geometry(lengths, folds):
    """Precompute the physical tests once per strip."""
    xs = [0]
    for i, length in enumerate(lengths):
        xs.append(xs[-1] + (length if i % 2 == 0 else -length))
    spans = [sorted(pair) for pair in zip(xs, xs[1:])]
    overlaps = [(i, j) for i, (a, b) in enumerate(spans)
                for j, (c, d) in enumerate(spans[:i]) if max(a, c) < min(b, d)]
    turns = xs[1:-1]
    through = [(i, j) for i, x in enumerate(turns)
               for j, (a, b) in enumerate(spans) if a < x < b]
    # Equal parity means turns lie on the same side of this x-coordinate.
    same_side = [(i, j) for i, x in enumerate(turns)
                 for j in range(i % 2, i, 2) if turns[j] == x]
    fixed = [(i, (f == "V") == (i % 2 == 0))
             for i, f in enumerate(folds) if f != "?"]
    return overlaps, through, same_side, fixed


def violation(y, tests):
    overlaps, through, same_side, fixed = tests
    for i, j in overlaps:
        if y[i] == y[j]:
            return "overlap"
    for i, up in fixed:
        if (y[i + 1] > y[i]) != up:
            return "polarity"
    for i, j in through:
        if y[i] < y[j] < y[i + 1] or y[i + 1] < y[j] < y[i]:
            return "through"
    for i, j in same_side:
        a, b = sorted((y[i], y[i + 1]))
        c, d = sorted((y[j], y[j + 1]))
        if a < c < b < d or c < a < d < b:
            return "interleaving"
    return None


def cost(y):
    widths = [abs(a - b) - 1 for a, b in zip(y, y[1:])]
    return max(widths), sum(widths)


def exhaustive(case, tests):
    n, limit = len(case["lengths"]), case["limit"]
    exact = Counter()
    witness = {}
    # No pruning, symmetry reduction or gap compression. Every translation
    # contributes one assignment to a disjoint (height, width, sum) bucket.
    for y in product(range(1, limit + 1), repeat=n):
        if violation(y, tests):
            continue
        width, total = cost(y)
        key = (max(y), width, total)
        exact[key] += 1
        witness.setdefault(key, y)

    cells = []
    for h in range(2, limit + 1):
        for b in range(h - 1):
            pool = [k for k in exact if k[0] <= h and k[1] <= b]
            best = min((k[2] for k in pool), default=None)
            winners = [k for k in pool if k[2] == best]
            count = sum(exact[k] for k in winners)
            ways = sum(exact[k] for k in pool)
            levels = list(witness[winners[0]]) if winners else None
            cells.append(dict(h=h, b=b, total=best, count=str(count),
                              ways=str(ways), levels=levels))
    return cells


def problem(case, tests, reference, actual):
    """Accept any optimum witness and any cell order."""
    pending = {(r["h"], r["b"]): r for r in reference}
    if not isinstance(actual, list):
        return "cell list"
    for row in actual:
        if not isinstance(row, dict) or not FIELDS.issubset(row):
            return "fields"
        h, b, t, y = (row[k] for k in ("h", "b", "total", "levels"))
        if type(h) is not int or type(b) is not int:
            return "index"
        expected = pending.pop((h, b), None)
        if expected is None:
            return "unexpected or repeated cell"
        if (t is not None and type(t) is not int) or t != expected["total"]:
            return "minimum"
        for field in ("count", "ways"):
            if row[field] != expected[field]:
                return field
        if t is None:
            if y is not None:
                return "infeasible witness"
            continue
        if (not isinstance(y, list) or len(y) != len(case["lengths"])
                or any(type(v) is not int or v < 1 or v > h for v in y)):
            return "level range or shape"
        error = violation(y, tests)
        if error:
            return error
        width, total = cost(y)
        if width > b or total != t:
            return "witness cost"
    if pending:
        return "missing cell"
    return None


def strip(lengths, folds, limit=5):
    return dict(lengths=lengths, folds=folds, limit=limit)


def cases():
    yield strip([1, 1], "V")
    yield strip([2, 1], "M")
    yield strip([1, 2, 1], "??")  # endpoints touch
    yield strip([3, 1, 1], "VV")  # through panel
    yield strip([1] * 4, "VVV")   # repeated turns
    yield strip([1] * 4, "???")
    yield strip([1] * 5, "VMVM")
    yield strip([1, 1, 2, 1, 1], "????")  # opposite sides at x=1
    yield strip([2, 3, 2, 3, 2, 3], "?VM??")
    yield strip([4, 1, 2, 3, 2, 1, 4], "??????")

    rng = random.Random(SEED)
    for n in range(2, 8):
        for limit in range(2, 6):
            for k in range(15):
                bound = (2, 4, 9)[k % 3]
                lengths = [rng.randint(1, bound) for _ in range(n)]
                alphabet = ("?", "MV", "MV?", "MV??", "MV???")[k % 5]
                folds = "".join(rng.choice(alphabet) for _ in range(n - 1))
                yield strip(lengths, folds, limit)


def controls():
    """Mutate good tables and require the intended rejection reason."""
    caught = []

    def check(case, h, b, reason, **changes):
        tests = geometry(case["lengths"], case["folds"])
        ref = exhaustive(case, tests)
        actual = [r.copy() for r in ref]
        row = next(r for r in actual if (r["h"], r["b"]) == (h, b))
        if reason == "missing cell":
            actual.remove(row)
        elif reason == "unexpected or repeated cell":
            actual.append(row)
        else:
            row.update(changes)
        error = problem(case, tests, ref, actual)
        if error != reason:
            raise AssertionError((reason, error, case, row))
        caught.append(reason)

    pair = strip([1, 1], "V")
    check(pair, 5, 3, "count", count="1")
    check(pair, 5, 3, "ways", ways="4")
    check(pair, 5, 3, "minimum", total=1)
    check(pair, 5, 3, "missing cell")
    check(pair, 5, 3, "unexpected or repeated cell")
    check(pair, 2, 0, "level range or shape", levels=[2, 3])
    check(pair, 3, 1, "witness cost", levels=[1, 3])
    check(pair, 2, 0, "polarity", levels=[2, 1])
    check(strip([1] * 4, "???"), 2, 0, "infeasible witness", levels=[])
    check(strip([1] * 4, "???"), 4, 0, "overlap", levels=[1, 2, 1, 2])
    # Both illegal witnesses have the correct optimum cost and fit the caps.
    check(strip([3, 1, 1], "VV"), 3, 1, "through", levels=[2, 3, 1])
    check(strip([1] * 4, "VVV"), 4, 2, "interleaving", levels=[1, 3, 2, 4])
    return caught


def main():
    caught = controls()
    inputs = list(cases())
    node = """
        import {readFileSync} from 'node:fs';
        import {solve} from './engine.mjs';
        const inputs = JSON.parse(readFileSync(0, 'utf8'));
        process.stdout.write(JSON.stringify(inputs.map(c => solve(c).cells)));
    """
    run = subprocess.run(["node", "--input-type=module", "-e", node], cwd=SRC,
                         input=json.dumps(inputs), text=True, stdout=subprocess.PIPE,
                         check=True, timeout=120)
    outputs = json.loads(run.stdout)
    checked = assignments = feasible = 0
    for index, (case, actual) in enumerate(zip(inputs, outputs, strict=True)):
        tests = geometry(case["lengths"], case["folds"])
        ref = exhaustive(case, tests)
        error = problem(case, tests, ref, actual)
        if error:
            raise AssertionError(json.dumps(dict(index=index, case=case, error=error,
                                                 expected=ref, actual=actual)))
        checked += len(ref)
        assignments += case["limit"] ** len(case["lengths"])
        feasible += sum(r["total"] is not None for r in ref)
    print(json.dumps(dict(seed=SEED, cases=len(inputs), assignments=assignments,
                          cells=checked, witnesses=feasible, infeasible=checked - feasible,
                          corruptions_caught=caught, mismatches=0), sort_keys=True))


if __name__ == "__main__":
    main()
