#!/usr/bin/env python3
"""Convert Blizzard's heroprotocol tables to the JSON the viewer loads.

    python3 tools/build_protocols.py path/to/heroprotocol protocols

Each protocolNNNNN.py is parsed as data, never imported or executed. Builds that
share a table share one file, named after the first build that used it. index.json
lists [firstBuild, tableBuild] in build order; a replay uses the last entry that is
not newer than its own base build.
"""
import ast
import json
import re
import sys
from pathlib import Path

WANT = {
    "typeinfos", "game_event_types", "tracker_event_types", "game_eventid_typeid",
    "tracker_eventid_typeid", "svaruint32_typeid", "replay_userid_typeid",
    "replay_header_typeid", "game_details_typeid", "replay_initdata_typeid",
}


def table(path):
    out = {}
    for node in ast.parse(path.read_text()).body:
        if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", None) in WANT:
            out[node.targets[0].id] = ast.literal_eval(node.value)
    return out


def main(source, dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    for old in dest.glob("*.json"):
        old.unlink()
    versions = sorted(
        (int(re.search(r"\d+", p.name).group()), p)
        for p in (Path(source) / "heroprotocol" / "versions").glob("protocol[0-9]*.py")
    )
    first_build, index = {}, []
    for build, path in versions:
        data = table(path)
        missing = WANT - set(data)
        if missing:
            print(f"skipping {build}: no {', '.join(sorted(missing))}")
            continue
        text = json.dumps(data, separators=(",", ":"))
        if text not in first_build:
            first_build[text] = build
            (dest / f"{build}.json").write_text(text)
        if not index or index[-1][1] != first_build[text]:
            index.append([build, first_build[text]])
    (dest / "index.json").write_text(
        json.dumps({"newest": versions[-1][0], "tables": index}, separators=(",", ":")) + "\n"
    )
    print(f"{len(versions)} builds, {len(first_build)} tables, newest {versions[-1][0]}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
