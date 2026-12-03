"""Build a new Obsidian vault and a standalone reader from grounded source notes."""
import argparse
import base64
import hashlib
import json
import re
import shutil
import tempfile
from collections import defaultdict
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit
from star_atlas import write_atlas

ASSETS = Path(__file__).resolve().parents[1] / "assets"


def check_url(url):
    parsed = urlsplit(url)
    if (parsed.scheme not in {"https", "http"} or not parsed.hostname or
            parsed.username or parsed.password or re.search(r"[\s<>\\]", url)):
        raise ValueError("原作链接必须是普通网页地址")


def source_key(url):
    """Identify a work even if it came from two collection pages with different share tags."""
    u = urlsplit(url)
    host, path = u.hostname.lower().removeprefix("www."), u.path.rstrip("/")
    if host == "douyin.com" or host.endswith(".douyin.com"):
        m = re.fullmatch(r"/(?:video|note)/(\d+)", path)
        if m:
            return ("douyin.com", m[1])
    if host == "xiaohongshu.com" or host.endswith(".xiaohongshu.com"):
        m = re.fullmatch(r"/(?:explore|discovery/item)/([0-9a-fA-F]{24})", path)
        if m:
            return ("xiaohongshu.com", m[1].lower())
    query = tuple(sorted((k,v) for k,v in parse_qsl(u.query,keep_blank_values=True)
                         if not k.lower().startswith("utm_")))
    return (host, u.port, path, query)


def required(record, *keys):
    for key in keys:
        if not isinstance(record.get(key), str) or not record[key].strip():
            raise ValueError(f"缺少有效字段 {key}")


def validate(data):
    required(data, "title", "scope")
    topics, items = data["topics"], data["items"]
    for group in topics:
        required(group, "name", "intro")
    topic_names = {group["name"] for group in topics}
    if len(topic_names) != len(topics):
        raise ValueError("主题名称重复")
    ids, works = set(), {}
    for item in items:
        required(item, "id", "topic", "title", "url", "source", "platform", "evidence", "summary")
        check_url(item["url"])
        original = source_key(item["url"])
        if original in works:
            raise ValueError(f"同一原作只能对应一篇笔记。请合并 {works[original]} 和 {item['id']}，并保留一个主主题。")
        works[original] = item["id"]
        if item["id"] in ids or item["topic"] not in topic_names:
            raise ValueError(f"作品重复或缺少对应主题 {item['id']}")
        ids.add(item["id"])
        paragraphs = article_paragraphs(item)
        if not isinstance(paragraphs, list) or not paragraphs or not all(isinstance(p, str) and p.strip() for p in paragraphs):
            raise ValueError("每篇已读笔记须有连贯的正文段落")
        table=item.get("table")
        if table is not None:
            cols=table["columns"]
            if not isinstance(cols,list) or not cols or not all(isinstance(v,str) and v.strip() for v in cols) or not table["rows"] or not all(
                    isinstance(row,list) and len(row)==len(cols) and all(isinstance(v,str) for v in row) for row in table["rows"]):
                raise ValueError("笔记内的表格需要列名和等宽的数据行")
    if {item["topic"] for item in items} != topic_names:
        raise ValueError("每个主题都应有可读笔记")
    for item in items:
        if any(key not in ids or key == item["id"] for key in item.get("related", [])):
            raise ValueError("相关笔记引用无效")
    for item in data.get("pending", []):
        required(item, "title", "reason")
        if item.get("url"):
            check_url(item["url"])


def key(value):
    return hashlib.sha256(value.encode()).hexdigest()[:12]


def name(title, ident, used):
    clean = re.sub(r'[<>:"/\\|?*#^\[\]\x00-\x1f]', " ", title).strip(" .")[:54]
    clean = clean.rstrip(" .") or "笔记"
    if re.fullmatch(r"(?i:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?", clean):
        clean = "_" + clean
    result = clean
    while result.casefold() in used:
        result += " · " + key(ident)[:6]
    used.add(result.casefold())
    return result


def plain(value):
    # Source text is data, never raw Markdown/HTML or an Obsidian embed.
    line = " ".join(str(value).split())
    return re.sub(r'([\\`*{}\[\]<>_#!|~^$])', r'\\\1', line)


def wiki(path, label):
    label = re.sub(r'[\[\]|\r\n]', ' ', label)
    return f"[[{path}|{label}]]"


def note_text(text):
    return "---\ncssclasses: [shelf-page]\n---\n\n" + text.strip() + "\n"


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")


def article_paragraphs(item):
    if "paragraphs" in item:
        return item["paragraphs"]
    return [p for section in item.get("sections", []) for p in section["paragraphs"]]


def render_note(item, topic_path, note_link, illustration=""):
    home = wiki("首页", "首页")
    topic = wiki(topic_path, item["topic"])
    source = f"[{plain(item['source'])}](<{item['url']}>)"
    author = " · ".join(plain(v) for v in (item["platform"],item.get("author"),item.get("published")) if v)
    blocks = [f"{home}　/　{topic}", "# " + plain(item.get("learning_title") or item["title"]), author+"　·　"+source]
    for idx, p in enumerate(article_paragraphs(item)):
        blocks.append(plain(p))
        if idx == 0 and item.get("table"):
            tab=item["table"]
            row=lambda cells:"| "+" | ".join(plain(cell) for cell in cells)+" |"
            blocks.append("\n".join([row(tab["columns"]),row(["---"]*len(tab["columns"])),*(row(r) for r in tab["rows"])]))
        if idx == 0 and illustration:
            blocks.append(illustration)
    blocks.append("*"+plain(item["evidence"])+"*")
    related = list(dict.fromkeys(item.get("related", [])))
    if related:
        blocks.append(f"> [!note]- 相关收藏（{len(related)}）\n" +
                      "\n".join("> - " + note_link(other) for other in related))
    return note_text("\n\n".join(blocks)).replace("cssclasses: [shelf-page]",
        "cssclasses: [shelf-page]\nsource_id: "+json.dumps(item["id"],ensure_ascii=False),1)


def copy_cover(value, source_dir, root, ident):
    if not value:
        return ""
    if source_dir is None or not isinstance(value,str) or Path(value).is_absolute() or Path(value).drive:
        raise ValueError("封面必须是相对于本批 JSON 的本地图片")
    base=Path(source_dir).resolve()
    picture=(base/value).resolve()
    if base not in picture.parents or not picture.is_file() or picture.stat().st_size>12*1024*1024:
        raise ValueError("封面不在本批材料目录中、文件不存在或超过 12 MB")
    with picture.open("rb") as stream:
        sig=stream.read(12)
    ext=(".jpg" if sig.startswith(b"\xff\xd8\xff") else ".png" if sig.startswith(b"\x89PNG\r\n\x1a\n")
         else ".webp" if sig[:4]==b"RIFF" and sig[8:12]==b"WEBP" else "")
    if not ext:
        raise ValueError("仅支持 JPEG、PNG、WebP 图片")
    target="插图/封面/"+key(ident)+ext
    (root/target).parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(picture, root/target)
    return target


def build(data, root, source_dir=None):
    def write(rel, value):
        (root / rel).write_text(value, encoding="utf-8")

    for subdir in ("主题", "笔记", "插图", ".obsidian/snippets"):
        (root / subdir).mkdir(parents=True, exist_ok=True)
    items, topics = data["items"], data["topics"]
    pending = data.get("pending", [])
    by_topic = defaultdict(list)
    files = {}
    labels = {}
    used_notes, used_topics = set(), set()
    for item in items:
        ident = item["id"]
        files[ident] = "笔记/" + name(item["title"], ident, used_notes)
        labels[ident] = item.get("learning_title") or item["title"]
        by_topic[item["topic"]].append(item)
    topic_paths = {t["name"]: "主题/" + name(t["name"], t["name"], used_topics) for t in topics}
    home = wiki("首页", "首页")
    map_link = wiki("主题地图.canvas", "主题地图")
    def note_link(ident):
        return wiki(files[ident], labels[ident])

    front = ["# " + plain(data["title"]), plain(data["scope"]),
             f"{len(items)} 篇笔记　·　{len(topics)} 个主题　·　{map_link}"]
    if topics:
        front.append("　/　".join(wiki(topic_paths[t["name"]],t["name"]) for t in topics))
    cards=[]
    for item in items:
        ident=item["id"]
        cover=copy_cover(item.get("cover"),source_dir,root,ident)
        credit=" · ".join(plain(x) for x in (item["topic"],item.get("author")) if x)
        title=note_link(ident)
        cards.append((f"- ![[{cover}]]\n  - {title}" if cover else f"- {title}")+
                     f"\n  - {plain(item.get('take') or item['summary'])}\n  - {credit}")
    if cards:
        front.append("\n".join(cards))
    nodes = [{"id": "home", "type": "file", "file": "首页.md", "x": 0, "y": 0, "width": 330, "height": 230}]
    edges = []
    row = 0
    for group in topics:
        topic = group["name"]
        group_path = topic_paths[topic]
        link = wiki(group_path, topic)
        notes = by_topic[topic]
        body = [home + "　/　" + map_link, "# " + plain(topic), "> " + plain(group["intro"])]
        gid = "t" + key(topic)
        nodes.append({"id":gid,"type":"file","file":group_path+".md","x":430,"y":row,"width":350,"height":220,"color":"4"})
        edges.append({"id":"h"+gid,"fromNode":"home","fromSide":"right","toNode":gid,"toSide":"left"})
        for n, item in enumerate(notes):
            ident = item["id"]
            body.append(f"### {note_link(ident)}\n\n{plain(item['summary'])}")
            # Topic notes index every item; the canvas shows up to three entry points apiece.
            if n < 3:
                nid = "n" + key(ident)
                nodes.append({"id":nid,"type":"file","file":files[ident]+".md","x":900,"y":row,"width":380,"height":180})
                edges.append({"id":"e"+nid,"fromNode":gid,"fromSide":"right","toNode":nid,"toSide":"left"})
                row += 215
            write(files[ident]+".md", render_note(item, group_path, note_link))
        write(group_path+".md", note_text("\n\n".join(body)))
        row += 80
    if pending:
        front.append("## 待补读")
        for item in pending:
            title = plain(item["title"])
            if item.get("url"):
                title = f"[{title}](<{item['url']}>)"
            front.append(f"{title}　·　{plain(item['reason'])}")
    if not items and not pending:
        front.append("这个收藏夹目前是空的。")
    write("首页.md","---\ncssclasses: [shelf-wall, list-cards, cards-cover]\n---\n\n"+"\n\n".join(front)+"\n")
    write_json(root/"主题地图.canvas", {"nodes":nodes, "edges":edges})
    shutil.copy2(ASSETS/"cover.jpg", root/"插图/藏书票.jpg")
    shutil.copytree(ASSETS/"Minimal", root/".obsidian/themes/Minimal")
    shutil.copy2(ASSETS/"shelf.css", root/".obsidian/snippets/shelf.css")
    shutil.copy2(ASSETS/"cover-wall.css", root/".obsidian/snippets/cover-wall.css")
    write_json(root/".obsidian/appearance.json", {"cssTheme":"Minimal","enabledCssSnippets":["shelf","cover-wall"],"theme":"obsidian","accentColor":"#aa834f"})
    write_json(root/".obsidian/app.json", {"showInlineTitle":False, "defaultViewMode":"preview", "propertiesInDocument":"hidden"})
    write_atlas(root, data, files, topic_paths)
    leaf = {"id":"a1b41eaf8d9f2231","type":"leaf","state":{"type":"markdown","state":{"file":"首页.md","mode":"preview","source":False},"title":"首页","icon":"lucide-file"}}
    write_json(root/".obsidian/workspace.json", {"main":{"id":"bf131eaf8d9f2231","type":"split","direction":"vertical","children":[{"id":"be121eaf8d9f2231","type":"tabs","children":[leaf]}]},"active":leaf["id"],"lastOpenFiles":["首页.md"]})
    reader = (ASSETS/"reader.html").read_text(encoding="utf-8")
    cover = base64.b64encode((ASSETS/"cover.jpg").read_bytes()).decode()
    public = {**data, "items":[{k:v for k,v in i.items() if k!="cover" and (k!="sections" or "paragraphs" not in i)} for i in items]}
    payload = json.dumps(public, ensure_ascii=False).replace("<", "\\u003c")
    write("打开阅读册.html", reader.replace("{{COVER_IMAGE}}",cover).replace("{{SHELF_DATA}}",payload))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = json.loads(args.input.read_text(encoding="utf-8-sig"))
    validate(data)
    dest = args.output.resolve()
    if dest.exists():
        parser.error("输出目录已存在。请另选一个新目录，以保留原库中的手写修改。")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        root = Path(temp)/"vault"
        build(data, root,args.input.resolve().parent)
        root.rename(dest)
    print(f"{len(data['items'])} 篇笔记，{len(data['topics'])} 个主题，{len(data.get('pending', []))} 篇待补读")


if __name__ == "__main__":
    main()
