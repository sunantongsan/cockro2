#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf android/build/gameAssets
python3 - android/build/gameAssets <<'PYTHON'
import hashlib, json, shutil, sys
from pathlib import Path
dest = Path(sys.argv[1])
meta = json.loads(Path("play/patch.json").read_text())
for f in meta["files"]:
    src = Path("play") / f["path"]
    data = src.read_bytes()
    assert len(data) == f["bytes"] and hashlib.sha256(data).hexdigest() == f["sha256"], src
    target = dest / f["path"]
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
shutil.copy("play/patch.json", dest)
PYTHON
