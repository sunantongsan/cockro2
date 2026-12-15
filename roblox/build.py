"""Build a standalone Roblox place from the game's original sprites and puzzle rules."""
import argparse
import base64
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image
import zstandard

HERE = Path(__file__).resolve().parent
PLAY = HERE.parent / "play"
SRC = HERE / "src"
COUNT = 3


def property_node(parent, kind, name, value):
    ET.SubElement(parent, kind, name=name).text = str(value)


def object_node(parent, kind, name):
    item = ET.SubElement(parent, "Item", {"class": kind})
    props = ET.SubElement(item, "Properties")
    property_node(props, "string", "Name", name)
    return item, props


def script_node(parent, kind, name, source):
    _, props = object_node(parent, kind, name)
    property_node(props, "ProtectedString", "Source", source)


def lua(value):
    if isinstance(value, list):
        return "{" + ",".join(lua(v) for v in value) + "}"
    if isinstance(value, dict):
        return "{" + ",".join(k + "=" + lua(v) for k, v in value.items()) + "}"
    return json.dumps(value, ensure_ascii=False)


def load_levels():
    program = """
global.window = {};
require(process.argv[1]);
const levels = Array.from({length: Number(process.argv[2])}, (_,i)=>window.DuckRules.generate(i+1));
process.stdout.write(JSON.stringify(levels));
"""
    data = subprocess.check_output(["node", "-e", program, str(PLAY / "defense.js"), str(COUNT)])
    result = []
    for board in json.loads(data):
        level = {key: board[key] for key in ("cols", "rows")}
        level["ducks"] = [
            {"x": x+1, "y": y+1, "dir": duck["dir"], "mascot": bool(duck.get("mascot"))}
            for y, row in enumerate(board["grid"]) for x, duck in enumerate(row) if duck
        ]
        if "gates" in board:
            level["gates"] = {k: [lane + 1 for lane in v] for k, v in board["gates"].items()}
        result.append(level)
    return result


def raster(parent, name, image, size):
    layer, _ = object_node(parent, "Folder", name)
    image = image.resize(size, Image.Resampling.LANCZOS)
    compressed = zstandard.ZstdCompressor(level=12).compress(image.tobytes())
    data = base64.b64encode(compressed).decode("ascii")
    # Use numbered StringValues below the engine's string-property size limit.
    for n, start in enumerate(range(0, len(data), 80000)):
        _, props = object_node(layer, "StringValue", f"{n:03d}")
        property_node(props, "string", "Value", data[start:start+80000])
    return [*size, (len(data)+79999)//80000]


def pack_art(shared, art_dir):
    art, _ = object_node(shared, "Folder", "Art")
    sheet = Image.open(PLAY / "ducks.webp").convert("RGBA")
    silver = Image.open(PLAY / "pots.webp").convert("RGBA")
    images = [
        ("Welcome", Image.open(PLAY / "welcome-pond.webp"), (480,852), (112,199)),
        ("Lotus", Image.open(PLAY / "pond-lotus.webp"), (450,810), (96,173)),
        ("Celebration", Image.open(PLAY / "pot-duck-wai.webp"), (320,320), (96,96)),
        ("Duck", sheet.crop((256,0,512,256)), (144,144), (48,48)),
        ("DuckLook", sheet.crop((512,0,768,256)), (144,144), (48,48)),
        ("PotLook", silver.crop((512,0,768,256)), (168,168), (56,56)),
        ("Pot", silver.crop((256,0,512,256)), (168,168), (56,56)),
    ]
    sizes = {}
    for name, img, full, small in images:
        holder, _ = object_node(art, "Folder", name)
        rgba = img.convert("RGBA")
        # Fit the Android background with the same centered cover crop as CSS.
        if name in ("Lotus","Welcome"):
            from PIL import ImageOps
            rgba = ImageOps.fit(rgba, full, method=Image.Resampling.LANCZOS)
        if art_dir:
            art_dir.mkdir(parents=True,exist_ok=True)
            rgba.resize(full, Image.Resampling.LANCZOS).save(art_dir / (name+".png"))
        sizes[name] = {k: raster(holder,k,rgba,size) for k,size in (("Full",full),("Small",small))}
    script_node(shared, "ModuleScript", "Sizes", "return " + lua(sizes))


def build(path, art_dir=None):
    root = ET.Element("roblox", version="4")
    for value in ("null","nil"):
        ET.SubElement(root,"External").text = value
    object_node(root,"Workspace","Workspace")
    replicated, _ = object_node(root,"ReplicatedStorage","ReplicatedStorage")
    shared, _ = object_node(replicated,"Folder","PotDuck")
    object_node(shared, "RemoteEvent","Finish")
    pack_art(shared, art_dir)
    for name in ("Rules","Artwork"):
        script_node(shared,"ModuleScript",name,(SRC / (name+".lua")).read_text())
    script_node(shared, "ModuleScript","Levels","return " + lua(load_levels()))
    service, _ = object_node(root, "ServerScriptService","ServerScriptService")
    script_node(service,"Script","PondProgress",(SRC / "Progress.server.lua").read_text())
    starter, _ = object_node(root, "StarterPlayer","StarterPlayer")
    scripts, _ = object_node(starter,"StarterPlayerScripts","StarterPlayerScripts")
    script_node(scripts,"LocalScript","PotDuck",(SRC / "Pond.client.lua").read_text())
    for i,obj in enumerate(root.iter("Item")):
        obj.set("referent",f"RBX{i:07d}")
    path.parent.mkdir(parents=True,exist_ok=True)
    ET.ElementTree(root).write(path,encoding="utf-8",xml_declaration=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    parser.add_argument("--art-dir",type=Path)
    args=parser.parse_args()
    build(args.output,args.art_dir)
