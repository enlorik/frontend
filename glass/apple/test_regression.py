"""Fixed A24 gate. Read only the accepted reference; never regenerate it in CI."""
import argparse
import hashlib
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASELINE = ROOT / "A24-BASELINE.json"
REFERENCE = ROOT / "regression-reference"


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def key(row):
    return (row["width"], row["dpr"], row["scene"], row["baseline"])


def compare_metrics(report, reference):
    require(report["browser"] == reference["version"],
            "Browser version changed; inspect the original reference and qualify the new version explicitly")
    require(report["platform"] == reference["platform"] and report["arch"] == reference["arch"],
            "Reference and candidate OS/architecture differ")
    rows = {key(row): row for row in report["cases"]}
    require(len(rows) == len(report["cases"]) == len(reference["cases"]), "Incomplete or duplicate matrix")
    result = []
    for expected in reference["cases"]:
        k = key(expected)
        actual = rows[k]["initial"]
        require(actual["optical"]["imagePixels"] == expected["optical"]["imagePixels"], f"{k}: pixel dimensions")
        require(all(abs(actual["box"][part] - value) <= .25 for part, value in expected["box"].items()), f"{k}: registration/box")
        for region in ("edge", "center", "corner"):
            old, new = expected["optical"][region], actual["optical"][region]
            require(old["samples"] == new["samples"], f"{k}/{region}: sample registration")
            require(abs(old["mean"] - new["mean"]) <= 2, f"{k}/{region}: mean changed")
            require(abs(old["detail"] - new["detail"]) <= max(.5, old["detail"] * .10),
                    f"{k}/{region}: optical detail changed")
        minimum = min(l["minimum"] for l in actual["contrast"])
        require(math.isfinite(minimum) and minimum >= 4.5, f"{k}: actual contrast")
        require(minimum >= expected["minimumContrast"] - .15, f"{k}: contrast regressed relative to frozen capture")
        result.append({"case": k, "minimumContrast": minimum, "currentP95": rows[k]["timing"]["p95"],
                       "referenceP95": expected["previousP95"]})
    require(len(report["defaults"]) == 2, "Ordinary high-density URL coverage missing")
    for row in report["defaults"]:
        require(row["width"] == 390 and row["dpr"] == 3 and row["mode"] == "solid-default", "Incorrect default workload")
        require(row["initial"]["optical"]["center"]["detail"] < 1, "Default is not opaque")
        require(row["syncTiming"]["p95"] <= max(30, row["opticalSyncTiming"]["p95"] * .75), "Default update budget/relative improvement")
    require({row["scene"] for row in report["defaults"]} == {"media", "stripes"}, "Default scene coverage")
    return result


def compare_images(results, entries):
    from PIL import Image, ImageChops, ImageStat

    comparisons = []
    for entry in entries:
        ref_path = REFERENCE / entry["reference"]
        require(sha(ref_path) == entry["referenceSha256"], f"Frozen reference modified: {ref_path.name}")
        ref = Image.open(ref_path).convert("RGB")
        actual = Image.open(results / entry["file"]).convert("RGB")
        require(list(actual.size) == entry["nativeSize"] and list(ref.size) == entry["referenceSize"], entry["file"] + ": size")
        if entry["kind"] == "overview":
            actual = actual.resize(ref.size, Image.Resampling.BOX)
        else:
            require(actual.size == ref.size, "Native rim must not be rescaled")
        diff = ImageChops.difference(ref, actual)
        mae = sum(ImageStat.Stat(diff).mean) / 3
        hist = diff.histogram()
        fraction = sum(sum(hist[i * 256 + 17:(i + 1) * 256]) for i in range(3)) / (ref.width * ref.height * 3)
        limit = .3 if entry["kind"] == "overview" else .75
        # Both average and localized changes are bounded; exact pixel hashes
        # would reject negligible compositor rounding but never replace the reference.
        require(mae <= limit and fraction <= .005, f'{entry["file"]}: MAE {mae:.4f}, >16 fraction {fraction:.5f}')
        comparisons.append({"file": entry["file"], "reference": entry["reference"], "mae": mae,
                            "fractionAbove16": fraction, "sourceSha256": entry["sourceSha256"],
                            "candidateSha256": sha(results / entry["file"])})
    return comparisons


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", required=True, choices=["chromium", "firefox", "webkit"])
    parser.add_argument("--results", type=Path, default=ROOT / "results")
    args = parser.parse_args()
    baseline = json.loads(BASELINE.read_text())
    actual = json.loads((args.results / f"browser-matrix-{args.engine}.json").read_text())
    require(actual["engine"] == args.engine, "Wrong engine result")
    require(actual["physicalDevice"] is False, "Unexpected device qualification")
    summary = {"commit": actual["commit"], "referenceCommit": baseline["sourceCommit"], "engine": args.engine,
               "browser": actual["browser"], "cpu": actual["cpu"], "platform": actual["platform"],
               "defaults": actual["defaults"], "cases": [], "images": []}
    try:
        summary["cases"] = compare_metrics(actual, baseline["engines"][args.engine])
        if args.engine == "chromium":
            # The ordinary path must resolve to the already accepted solid
            # material, not simply hide the expensive canvas behind opacity.
            default_rims = [dict(entry, file=entry["file"].replace("-solid-", "-default-"))
                            for entry in baseline["images"]
                            if entry["kind"] == "rim" and "-solid-390-dpr3-" in entry["file"]]
            summary["images"] = compare_images(args.results, baseline["images"] + default_rims)
        summary["passed"] = True
    except Exception as exc:
        summary["passed"] = False
        summary["error"] = str(exc)
        raise
    finally:
        (args.results / f"regression-{args.engine}.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(f'{args.engine}: {len(summary["cases"])} fixed metric cases, {len(summary["images"])} image comparisons')


if __name__ == "__main__":
    main()
