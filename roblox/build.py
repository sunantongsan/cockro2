"""Build a standalone Roblox place from the game's original sprites and puzzle rules."""
import argparse
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path


HERE = Path(__file__).resolve().parent
PLAY = HERE.parent / "play"
SRC = HERE / "src"
COUNT = 30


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
        ducks = []
        for y, row in enumerate(board["grid"], 1):
            for x, duck in enumerate(row, 1):
                if duck:
                    entry = {"x": x, "y": y, "dir": duck["dir"], "mascot": bool(duck.get("mascot"))}
                    entry.update({k: True for k in ("sleepy", "egg", "stubborn") if duck.get(k)})
                    if "key" in duck:
                        entry["key"] = duck["key"] + 1
                    ducks.append(entry)
        level["ducks"] = ducks
        level["locks"] = [{"dir": lock["dir"], "lane": lock["lane"] + 1, "key": lock["id"] + 1}
                          for lock in board.get("locks", [])]
        level["wakeTaps"] = sum(bool(d.get("sleepy")) for d in ducks)
        if "gates" in board:
            level["gates"] = {k: [lane + 1 for lane in v] for k, v in board["gates"].items()}
        result.append(level)
    return result


def build(path):
    root = ET.Element("roblox", version="4")
    for value in ("null","nil"):
        ET.SubElement(root,"External").text = value
    object_node(root,"Workspace","Workspace")
    replicated, _ = object_node(root,"ReplicatedStorage","ReplicatedStorage")
    shared, _ = object_node(replicated,"Folder","PotDuck")
    object_node(shared, "RemoteEvent","Finish")
    _, gui = object_node(root, "StarterGui", "StarterGui")
    property_node(gui, "token", "ScreenOrientation", 3)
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
    ET.ElementTree(root).write(path,encoding="utf-8",xml_declaration=False)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    build(args.output)
