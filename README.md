<div align="center">
  <img src="icon.svg" width="84" alt="眨眼比耶的蓝色大肥鱼，发梢卷成鲸尾">
  <h1>头像工坊 · Avatar Studio</h1>
  <p>给你的 DeepSeek Harness 团队一张熟悉的脸。</p>
  <p><a href="#安装">安装</a> · <a href="docs/guide.zh.md">使用指南</a> · <a href="docs/guide.md">English</a> · <a href="https://github.com/BlackRasion/dsh-chat-avatars/releases">版本下载</a></p>
</div>

[![一拍即合。两张头像靠近击掌，四位助手在周围待命。](docs/media/cover.webp)](https://github.com/BlackRasion/dsh-chat-avatars/releases/download/v0.3.0/one-beat-720p.mp4)

<p align="center"><a href="https://github.com/BlackRasion/dsh-chat-avatars/releases/download/v0.3.0/one-beat-720p.mp4">《一拍即合》宣传片 · 1 分 44 秒</a>　·　<a href="https://github.com/BlackRasion/dsh-chat-avatars/releases/download/v0.3.0/one-beat-1080p60.mp4">下载 1080p60</a></p>

在对话中看见 AI 正在思考、查找资料还是等你确认。分派任务时，协作栏会显示谁还在忙。收到结果，一架小纸飞机把工作交回主 AI。

**Avatar Studio** is a community plugin for DeepSeek Harness Web. Give yourself and your agents distinct animated portraits, follow the team above the composer and drag two avatars together for a high five. [English guide](docs/guide.md)

## 安装

需要 **DeepSeek Harness Web**。插件声明支持 0.3.0-rc.2 起的版本，本次安装验证使用 0.3.0-rc.4。插件包名沿用 `dsh-chat-avatars`。

1. 在 DSH 中打开 **插件 → 添加插件**。粘贴本仓库地址，确认来源与版本后安装。本次正式版为 0.3.0。若仍显示 0.1.x，请取消并改用下方的本地安装。
2. 在「已安装插件」中找到蓝发鲸尾图标的 **头像工坊**，确认已启用。回到对话，点标题栏头像，或进入 **设置 → 头像工坊**。
3. 选一套团队头像，点 **保存**。打开同一工作区的其他会话，头像会跟着你走。

```text
https://github.com/BlackRasion/dsh-chat-avatars
```

**本地安装**　下载已构建的 [0.3.0 安装包](https://github.com/BlackRasion/dsh-chat-avatars/releases/download/v0.3.0/dsh-chat-avatars-0.3.0.zip)。解压 ZIP 后，在添加插件窗口填入含 `package.json` 的插件目录的绝对路径。保留安装目录。使用命令行时，将下面的路径替换为下载的 `.tgz` 绝对路径。

```sh
dsh plugin --profile web add "file:/absolute/path/dsh-chat-avatars-0.3.0.tgz"
```

**升级与卸载**　从头像工坊升级时，先在头像库导出配置。0.1.x 的设置不会自动迁移，请保留原图并记录设置。DSH 提示同名冲突时，先移除旧插件再安装新版。命令行移除用 `dsh plugin --profile web remove dsh-chat-avatars`。其他 profile 请替换 `web`。

## 试试这三件事

| 在哪里 | 试一试 |
| --- | --- |
| 个人头像 | 拖入一张照片、动图或视频。滚轮缩放，拖动构图，点星星收藏。可将最长 15 秒的视频选段制成无声循环。 |
| 团队套装 | 从五套主题中选择一套。新助手自动分配头像，手动指定的成员保留原图。相同头像同时出现时才加徽章。 |
| 对话 | 轻点拍拍头，按住蓄力，拖向同轮另一张头像，看到亮圈松手击掌。右键或按 Enter 打开更多动作。 |

![工坊的团队套装预览，使用示例任务演示助手分工](docs/media/team.webp)

**想安静一点？** 在「互动体验」里关闭音效、头像互动或协作栏。互动音效默认开启，子智能体自动交接音默认关闭。工作状态取决于宿主实际提供的数据。套装预览中的任务为模拟示例。

## 数据与隐私

头像、收藏和历史保存在当前浏览器的 IndexedDB，按工作区区分。头像互动不会发送聊天消息、调用模型或上传图片。换浏览器、站点或端口以及清理站点数据之前，请先导出配置。`.avatar` 备份未经加密，可能含裁剪之外的原图。勾选成员导出时还会包含会话标识，请勿公开分享。

## 开发与反馈

使用符合 DSH 要求的 Node.js，运行 `npm ci` 和 `npm run check`。打开 `dist/avatar-studio.html` 即可离线试用。详见[开发与隔离验收](docs/development.md)及[版本说明](CHANGELOG.md)。

[反馈问题](https://github.com/BlackRasion/dsh-chat-avatars/issues)时请附 DSH 版本、浏览器和复现步骤。请遮盖对话、文件路径与头像等个人信息。

代码采用 [MIT](LICENSE) 许可。「蓝色大肥鱼」为社区创作素材，未列入代码许可。头像工坊由社区独立开发。
