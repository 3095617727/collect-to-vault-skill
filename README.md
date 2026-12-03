# 收藏成书

把抖音、小红书等平台的收藏整理成可以回看、查找和学习的 Obsidian 知识库。一条原作保留为一篇笔记，标题告诉你能学什么，正文保留作者、出处与回看线索。

**[在线体验交互星图](https://3095617727.github.io/collect-to-vault-skill/)**　·　**[下载技能](https://github.com/3095617727/collect-to-vault-skill/releases/latest/download/collect-to-vault.zip)**　·　**[下载 Obsidian 公开示例](https://github.com/3095617727/collect-to-vault-skill/releases/latest/download/obsidian-public-demo.zip)**

[![从星系总览展开一个主题](docs/preview.gif)](https://3095617727.github.io/collect-to-vault-skill/)

## 用自己的收藏建库

1. 下载技能包并解压，将整个 `collect-to-vault` 文件夹放进 Codex 项目的 `.agents/skills/` 目录。
2. 在这个项目里新开对话，输入「把我最近两个月的抖音视频收藏整理成 Obsidian 知识库」。
3. 使用可读取本人收藏的连接器、已登录浏览器或自己提供的导出。遇到登录由本人完成。平台未提供收藏时间时，技能会说明可确认的范围。

导出器使用 Python 3.9+，仅需标准库。已有整理好的数据时，进入技能目录执行：

```sh
python scripts/build.py "本批.json" "我的收藏手记"
```

输入字段和封面路径的写法见[输入约定](skills/collect-to-vault/references/input.md)。输出到新目录，保留已有笔记。

## 先看效果

- **浏览器**　打开[交互星图](https://3095617727.github.io/collect-to-vault-skill/)，点主题看笔记依次展开，再点标题阅读全文。也可以直接进入[在线阅读册](https://3095617727.github.io/collect-to-vault-skill/reader.html)。
- **Obsidian**　解压示例包，把「界面设计手记」作为本地仓库打开。首页是封面墙，左栏「查看关系图谱」可以进入星图。首次打开时，仅在信任插件的前提下为这个库启用「收藏成书 · 关系图谱」。使用 Obsidian 1.9 或更高版本。
- **离线**　直接打开示例库里的「打开阅读册.html」也能阅读和搜索。

公开示例包含 3 个主题、6 篇基于 [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS) 和 [W3C WAI](https://www.w3.org/WAI/) 文档编写的笔记。每篇附原文。在线演示和下载包均不包含个人收藏或平台登录信息。主题 Minimal 的 MIT [许可证](skills/collect-to-vault/assets/Minimal/LICENSE)随包保留。
