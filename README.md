# <img src="icon.svg" width="46" alt=""> 头像工坊 · Avatar Studio

在 **DeepSeek Harness** 里，给自己和 AI 换上会动的头像。等回复时，拍拍 AI 的头，或者把你的头像拖过去，跟它击个掌。

[安装](#安装) · [在 B 站看宣传片](https://www.bilibili.com/video/BV1S8UxztE4x/) · [使用指南](docs/guide.zh.md) · [English](docs/guide.md) · [反馈问题](https://github.com/BlackRasion/dsh-chat-avatars/issues)

![四个助手并行整理新闻的演示。科技组已完成，纸飞机正飞向主 AI，另外三组还在工作。](docs/media/handoff.webp)

几个助手同时干活时，不用挨个点进对话。看输入框上方的**协作栏**就知道谁还在忙、谁在等你确认。上图中，科技组先交了稿，绿勾亮起，纸飞机飞回主 AI。

## 安装

支持 DeepSeek Harness **桌面端（Desktop）和网页版（Web）**，需要 DSH 0.3.0-rc.2 或更高版本。

在 DSH 里打开 **插件 → 添加插件**，粘贴下面的地址，点击 **安装**。

```text
https://github.com/BlackRasion/dsh-chat-avatars
```

启用「头像工坊」后，回到对话，**点击标题栏里的主 AI 头像**。也可以从 **设置 → 头像工坊** 进入。

<details>
<summary>在线安装失败，或窗口显示旧版 0.1.x？</summary>

下载 [0.3.0 安装包（ZIP）](https://github.com/BlackRasion/dsh-chat-avatars/releases/download/v0.3.0/dsh-chat-avatars-0.3.0.zip)，解压到准备长期保留的位置。打开「添加插件」，粘贴含有 `package.json` 的文件夹的完整路径，点击「安装」。安装后请保留该文件夹。

如果 DSH 提示同名冲突，先备份再移除旧版。0.1.x 的设置不会自动迁移，请保留原图并记下设置。

</details>

## 第一次打开，试试击掌

1. 在 **个人头像** 里选「我」，拖进一张照片、动图或视频。滚轮缩放，拖动调整位置。视频可以截取最长 15 秒，静音循环播放。
2. 点一下 **试试击掌**，说不定这回是猫爪碰上了熊掌。满意了再点 **保存**，同一工作区里的对话都会用上这套头像。
3. 回到聊天，把你的头像拖向同一轮回复里的主 AI，看到亮圈就松手。想试试「贴贴」或「合拍」，右键点头像就能打开动作菜单。

## 一次给整支队伍换头像

在 **团队套装** 里选一套喜欢的风格。新加入的助手会自动分到头像，单独指定过的头像会保留。默认套装叫「蓝色大肥鱼」，主 AI 会在海边跳舞。

<details>
<summary>看看五套头像和协作预览</summary>

![团队套装页，可选林间来客、海上天文台、电波小队、花园野餐和蓝色大肥鱼，下方是模拟分工。](docs/media/team.webp)

</details>

## 常见问题

**只想换头像，怎么关掉声音和互动？**

打开 **互动体验**，分别关掉「互动音效」和「头像互动」。协作栏可以单独关闭。默认拍拍头有声音，助手自动交接时静音。

**换电脑或换客户端，怎么带走我的头像？**

头像、收藏和历史保存在本机，桌面端和网页版不会自动同步。在 **个人头像 → 头像库** 里点 **导出配置**，到新环境导入 `.avatar` 文件，预览后再保存。清理本地数据或重装前也建议先导出。

**我的照片会发给 AI 吗？**

不会。头像工坊在本地处理图片和视频，拍拍头、击掌也不会发送消息或调用模型。导出的备份没有加密，可能含裁剪框外的原图。勾选导出成员时还会包含会话编号，请勿公开分享。

---

**[在 B 站观看《一拍即合》](https://www.bilibili.com/video/BV1S8UxztE4x/)** · 头像工坊宣传片 · 1 分 44 秒

[![点击前往 B 站观看《一拍即合》](docs/media/cover.webp)](https://www.bilibili.com/video/BV1S8UxztE4x/)

[版本下载](https://github.com/BlackRasion/dsh-chat-avatars/releases) · [更新记录](CHANGELOG.md) · [开发与测试](docs/development.md) · [MIT 许可](LICENSE)

头像工坊由社区独立开发。「蓝色大肥鱼」为社区创作素材，不在代码的 MIT 许可范围内。
