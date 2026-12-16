"""Rebuild play/patch.json before publishing a content update. Pass its increasing revision."""
import hashlib
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "play"
# The installed Android shell requires these four entry files in every patch.
paths = ["index.html", "game.css", "game.js", "victory-skit.js", "pot-slip.ogg", "defense.js", "ducks.webp", "pot-duck-wai.webp",
         "pond-lotus.webp", "pond-maple.webp", "pond-lantern.webp", "base-complete.ogg", "welcome-pond.webp", "pond-music.ogg",
         "water-run.ogg", "duck-drop.ogg", "land.ogg", "quack1.ogg",
         "pots.webp"] + [f"wai-{skin}.webp" for skin in ("copper", "clay", "gold", "jade", "sakura", "royal")]
paths += ["outfits-board.webp"] + [f"outfit-{name}.webp" for name in ("sailor", "chef", "pilot", "wizard", "monarch")]
paths += [f"pot-slip-{sheet}.webp" for sheet in range(10)]
files = []
for path in paths:
    data = (root / path).read_bytes()
    files.append(dict(path=path, bytes=len(data), sha256=hashlib.sha256(data).hexdigest()))
manifest = dict(revision=int(sys.argv[1]), minEngine=2, files=files)
(root / "patch.json").write_text(json.dumps(manifest, indent=2) + "\n")
