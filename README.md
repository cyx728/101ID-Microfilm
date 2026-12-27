# 下一帧 · THE NEXT FRAME

北京一零一中国际部第二届微电影节，2026 — 2027。

[进入电影节](https://cyx728.github.io/101ID-Microfilm/)　·　[参赛报名](https://cyx728.github.io/101ID-Microfilm/#/register)　·　[电影节进程](https://cyx728.github.io/101ID-Microfilm/#/stage)　·　[下载中心](https://cyx728.github.io/101ID-Microfilm/#/downloads)

## 先试一次投稿

**公开站为模拟模式。** 请使用虚构信息和临时密码。提交后会显示「无后端，提交仅为模拟」。模拟回执不能作为组委会收件凭证。

1. 从「参赛报名」选择主竞赛、AI 影像或影像广场，填写作品信息。取消勾选意向报名即可直接创建投稿作品。也可以进入「我的作品」，点击「用示例体验」。
2. 在「电影节进程」选择阶段，勾选任务、填写说明后点击「保存进度」。工作坊阶段上传的主竞赛大纲可在投稿时继续使用。
3. 在对应轮次选择影片和附件，核对材料后点击提交。回到「我的作品」查看、保存该版本的回执。可以撤下未提交的草稿，已提交材料的历史版本随回执保留。
4. 从页脚的「模拟模式」可清空本标签页的体验记录。模拟记录只暂存在当前标签页，模拟文件只记录文件名、大小等信息，不上传文件内容。请通过组委会指定的收件入口正式投稿。

## 时间线与材料

| 阶段 | 时间 |
| --- | --- |
| [电影节启幕](https://cyx728.github.io/101ID-Microfilm/#/stage/launch) | 2026 年 12 月 28 日 |
| [初期报名与工作坊](https://cyx728.github.io/101ID-Microfilm/#/stage/prepare) | 2026 年 12 月底至 2027 年 2 月中旬 |
| [首轮 Priority](https://cyx728.github.io/101ID-Microfilm/#/stage/priority) | 2027 年 3 月 29 日截止 |
| [第二轮常规投稿](https://cyx728.github.io/101ID-Microfilm/#/stage/regular) | 2027 年 5 月 14 日截止 |
| [金荷奖红毯与颁奖典礼](https://cyx728.github.io/101ID-Microfilm/#/stage/awards) | 2027 年 5 月至 6 月 |

主竞赛需准备成片、登记表和作品大纲。AI 影像需准备成片、登记表和 AI 创作过程说明。竞赛影片为 MP4 或 MOV，分辨率不低于 1080p，画幅为 16:9。影像广场提供独立展映入口。

下载中心提供主视觉、金荷奖标志、两组深浅配色的学校标识、三份可编辑的创作参考稿和 [启幕与投稿日历](assets/resources/festival.ics)。参考稿用于整理材料，正式表格及具体安排以组委会通知为准。

## 本地预览

**离线演示**　将整个前端目录保存到电脑，保留目录结构，用 Chrome 或 Edge 双击打开 `index.html`。如果文件位于云盘，请先确保所有素材已下载到本机。浏览器会在本机载入独立的预览脚本，支持观看宣传片、下载资料和模拟投稿。

**静态预览**　也可在本目录启动任一静态 HTTP 服务。例如已有 Python 3 时运行以下命令，然后打开 [本机预览](http://127.0.0.1:4317/)。

```sh
python -m http.server 4317 --bind 127.0.0.1
```

网页使用原生 HTML、CSS 与 JavaScript 模块，无需安装前端依赖。站内链接使用哈希路由，支持在 GitHub Pages 的项目子目录直接刷新。

## 维护

- `lib/content.mjs` 管理活动文案、时间和下载卡片。更改日期时同步更新 `lib/pages.mjs` 的移动时间线和 `assets/resources/festival.ics`。
- `lib/rules.mjs` 管理各单元的材料、文件规格和任务编号。更改规则时与本地收件服务同步。
- `lib/data.mjs` 管理模式切换。静态站不请求收件接口，也不会探测访问者的本机端口。仅配套服务动态返回的页面使用同源 API。
- `assets/` 中的图像、标志、影片和文档供本次电影节使用。标题字体由 Noto Serif SC 子集提供，见 [字体许可](assets/OFL.txt)。

通过 HTTP 或 HTTPS 打开的网页直接使用 `lib/` 源文件。直接从磁盘打开时，`lib/start.js` 会改用 `assets/offline.js`，避免本地模块、字体及下载受到文件地址的限制。修改脚本、字体、字幕或下载素材后，请在本目录重新生成并提交离线脚本。增删下载项时同步更新 `tools/file-entry.mjs` 中的资源列表。

```sh
npx --yes esbuild@0.28.1 tools/file-entry.mjs --bundle --target=es2022 --format=iife --loader:.woff=dataurl --loader:.vtt=text --loader:.docx=binary --loader:.ics=binary --loader:.png=binary --loader:.jpg=binary --minify --legal-comments=inline --charset=utf8 --outfile=assets/offline.js
```

请勿将名单、报名信息、投稿文件、访问凭据或后端运行数据放入公开站目录。
