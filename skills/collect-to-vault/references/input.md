# 输入约定

输入是 UTF-8 JSON。顶层 title 是书名，scope 是读者需要知道的实际来源和覆盖范围，topics 按阅读顺序列出主题，items 按推荐阅读顺序排列，pending 收录已发现且尚缺正文的作品。空收藏也可导出；若账号页尚未读通，不要把它当空收藏。

一条原作只写一条 item，topic 只选一个主主题。media 可写已核实的「视频」或「图文」，未知时省略。paragraphs 按作品的内容组织自然段，开头点明这条收藏值得读什么，关键信息和时间点放在对应句子里。summary 用作列表摘要。旧输入的 sections 仍可读取。related 只填其他作品的 ID。url 指向原作，source 保留原题，evidence 写明可核对的位置。作者信息缺失时留空。

```json
{
  "title": "我的收藏手记",
  "scope": "小红书 · 指定专辑，共 2 条",
  "topics": [{"name":"构图", "intro":"结合取景和现场判断来安排主体的位置。"}],
  "items": [{
    "id":"平台及作品ID", "title":"如何给主体留出视线空间", "topic":"构图",
    "platform":"小红书", "author":"作者名", "source":"平台显示的原题",
    "url":"https://example.org/work/1", "evidence":"图文正文和配图 2",
    "summary":"一段有具体信息、能独立读懂的结论。",
    "paragraphs":["从原作的一个具体画面或结论说起。","接着解释这个做法的条件和效果。"],
    "related":[]
  }],
  "pending":[{"title":"另一个收藏作品","reason":"已下架","url":""}]
}
```

title 用可辨认的学习标题，source 保留原题。迁移旧标题时，可先用 learning_title 设置显示名。需要展示原作里的结构化数据，可以给该作品加 table；columns 是表头字符串数组，rows 是对应的字符串行数组。表格跟在第一个自然段后面，不另外生成条目。

每个完成项必须真正读到内容；输入只含元数据时移入 pending。不要把中间 JSON 或逐字稿作为技能包的一部分。只交付用户要求的本地知识库。

有可使用的原视频封面或截图时，cover 填相对于输入 JSON 的本地 JPG、PNG 或 WebP 路径。单张不超过 12 MB。导出器将图片复制进 Obsidian 封面墙。没有封面时保留文字卡片；take 可选，用作卡片上的一句摘要。
