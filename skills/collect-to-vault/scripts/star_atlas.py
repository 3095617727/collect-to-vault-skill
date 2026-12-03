"""Export the real collection as a scene for the global Obsidian graph."""
import json
import shutil
from pathlib import Path

PLUGIN_ID = "collect-to-vault-graph"
PLUGIN_ASSETS = Path(__file__).resolve().parents[1] / "assets" / PLUGIN_ID
COLORS = ("#EEC77C", "#E0BD95", "#B1C6A4", "#D3AB86", "#ECE0AC", "#CFBE99")


def write_atlas(root, data, files, topic_paths):
    topics = {t["name"]: [] for t in data["topics"]}
    if not topics:
        return
    ids = {i["id"] for i in data["items"]}
    pairs = set()
    for i in data["items"]:
        key = i["id"]
        topics[i["topic"]].append(dict(key=key, file=files[key]+".md",
            label=i.get("learning_title") or i.get("short") or i["title"], title=i.get("learning_title") or i["title"],
            summary=i.get("take") or i.get("summary") or "", author=i.get("author",""),
            original=i.get("source",""), media=i.get("media","作品")))
        for other in i.get("related", []):
            if other in ids and other != key:
                pairs.add(tuple(sorted((key,other))))
    catalog = {"version":2, "title":data["title"],
        "topics":[dict(name=k,notes=v) for k,v in topics.items()], "links":sorted(pairs)}
    settings = root/".obsidian"
    dest = settings/"plugins"/PLUGIN_ID
    dest.mkdir(parents=True,exist_ok=True)
    for filename in ("manifest.json","styles.css"):
        shutil.copyfile(PLUGIN_ASSETS/filename,dest/filename)
    script = "\n".join((PLUGIN_ASSETS/f).read_text(encoding="utf-8") for f in ("scene.js","main.js"))
    (dest/"main.js").write_text(script,encoding="utf-8")
    (dest/"data.json").write_text(json.dumps(catalog,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    config_file = settings/"graph.json"
    config = json.loads(config_file.read_text(encoding="utf-8-sig")) if config_file.exists() else {}
    colors = []
    for ix,(name,notes) in enumerate(topics.items()):
        paths = [topic_paths[name]+".md"]+[n["file"] for n in notes]
        colors.append({"query":" OR ".join('path:"'+p+'"' for p in paths),
                       "color":{"a":1,"rgb":int(COLORS[ix%len(COLORS)][1:],16)}})
    queries = {c["query"] for c in colors}
    colors.extend(c for c in config.get("colorGroups",[]) if c.get("query") not in queries)
    config.update(search='path:"笔记/" OR path:"主题/"',colorGroups=colors,showAttachments=False,
                  hideUnresolved=True,showOrphans=False)
    config_file.write_text(json.dumps(config,ensure_ascii=False,indent=2),encoding="utf-8")
