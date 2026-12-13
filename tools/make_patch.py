"""Rebuild play/patch.json before publishing a content update. Pass its increasing revision."""
import hashlib
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "play"
paths = ["index.html", "game.css", "game.js", "defense.js",
         "art/frontier.webp", "art/frontier-joi.webp", "art/frontier-cast.webp",
         "art/frontier-defense.webp",
         "art/desert-ground.webp", "art/homestead-defense.webp"]
files = []
for path in paths:
    data = (root / path).read_bytes()
    files.append(dict(path=path, bytes=len(data), sha256=hashlib.sha256(data).hexdigest()))
manifest = dict(revision=int(sys.argv[1]), minEngine=2, files=files)
(root / "patch.json").write_text(json.dumps(manifest, indent=2) + "\n")
