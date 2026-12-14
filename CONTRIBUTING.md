# 投稿与审核 / Contributing

本文适用于 `main` 分支的 v2 插件市场。旧 v1 历史已归档至 `legacy-v1-main` 标签，GitHub Release 旧发布线不在当前范围。仓库级开发纪律见 [AGENTS.md](AGENTS.md)，测试与审核门槛见 [v2 测试与审核清单](docs/review-checklist.md)。

## 1. 先做接入设计

**插件为 Firefly 增加可执行能力。** 先回答「停用后少了哪个工具、窗口或持久化能力？」如果只是教模型如何使用现有能力，去 [firefly-skills](https://github.com/Firefly-0423/firefly-skills)；如果只是贡献者约定，放文档。不要因为有可参考的上游就收录。

开工前在 PR 或已有讨论中回答：

| 项 | 必须写清 |
| --- | --- |
| 场景与接口 | 谁在什么场景用、当前缺什么、为什么不是现有工具或 Skill；插件 ID、入口、输入／输出、错误与取消、不做什么 |
| 宿主与权限 | 目标 Firefly 版本、匹配的 SDK、所需工具／窗口／工作区能力、最小权限；拒绝授权时如何表现 |
| 数据与生命周期 | 数据位置、升级与失败恢复、停用后的资源清理；会不会写文件、联网或执行命令 |
| 参考与验收 | 上游 URL、固定提交、所参考文件、文件级许可证、采用与不采用的部分；至少一个能客观判定成功的任务 |

先做最小可测试工具。没有宿主能力就缩小范围或暂缓，不用 Electron、命令或任意本机路径补权限。例：1.2.1 的 [SDK 窗口接口](https://github.com/Firefly-0423/Firefly-Agent/blob/v1.2.1/plugin-sdk/src/types.ts#L348-L370) 提供窗口与消息通信，不等于有原生打开／保存文件对话框。

## 2. 实现、验证、提交

1. 从最新 `main` 新建工作分支。用 Node.js 24 和 `npm ci`，以 `npm run new-plugin <id>` 生成骨架。ID 为 6–64 字符的反向域名，已发布 ID 不复用、不随意改名。
2. 用 `activate(ctx)` / `deactivate(reason)` 注册并释放资源；插件私有数据使用 `ctx.dataDir`。在 `firefly.plugin.json` 声明 `schemaVersion: 1`、匹配 SDK、`native: false`、真实工具风险与最小权限；不填旧版 `defaultEnabled` 或 `safe`。附 `README.md`、`LICENSE`、`catalog.json`（1–20 条可用能力）。
3. 默认离线，不读写用户文件、不执行命令。窗口消息验证输入；禁用时释放窗口、监听器与定时器。附加资源通过 `package-files.json` 声明，最多 128 个、每项最多 2 MiB，仅普通 UTF-8 文件。拒绝原生二进制、混淆、运行时下载执行、链接及异常路径。
4. 用 `createTestHost()` 覆盖正常／坏入参／边界；涉及授权、窗口或数据时覆盖拒绝、停用、失败恢复和升级。依次运行 `npm test`、`npm run build`、`npm run build:repository-catalog`、`npm run check`。纯文档至少核对链接和 `git diff --check`。
5. 提交生成的 v2 市场索引和新 `.ffplugin`（如有），不手改哈希、不覆盖旧包，不运行旧 Release 工作流。准备好后提正式 PR 到 `main`。Windows／Linux CI 之外，涉及宿主的改动要真机核对安装、默认停用、启用、主要流程与停用；未跑的项目单独写明。包内变更须提升 SemVer。

## 3. 外部参考候选，不是收录承诺

默认只借鉴设计，不复制代码、素材或依赖。采用第三方文件前，锁定提交并核对文件级许可，保留版权与许可声明，必要时更新 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

| GitHub 参考 | 值得借鉴 | 第一版边界 |
| --- | --- | --- |
| [Microsoft PowerRename](https://github.com/microsoft/PowerToys/blob/main/doc/devdocs/modules/powerrename.md)（[MIT](https://github.com/microsoft/PowerToys/blob/main/LICENSE)） | 批量改名前看预览和冲突 | 首个候选：只接收给定文件名，输出重命名计划和冲突；不读目录、不实际改名、不搬 Windows 扩展 |
| [Raycast Format JSON](https://github.com/raycast/extensions/blob/main/extensions/json-format/README.md)（[扩展清单](https://github.com/raycast/extensions/blob/main/extensions/json-format/package.json)） | 粘贴输入到结果预览的流程 | 先与已有 JSON 工具对照，只有无损格式化带来新价值才做；不搬剪贴板或 Raycast UI |
| [diagrams.net / draw.io](https://github.com/jgraph/drawio) | 可编辑图的交互与格式互通 | 只供未来画布能力对照，不复制运行时、模板或素材，不承诺上架 |

新候选在实现 PR 中补固定提交和文件许可；此表是方向，不是许可审批。

## 4. 目录与退役

当前基线允许空目录；不必为了保留空目录添加占位文件。第一份插件贡献由脚手架创建源码目录、由构建器创建市场包目录。之后下架应单独提交，写明受影响的 ID／版本、历史包可取位置、旧客户端缓存影响及回滚方式。原则上保持发布 URL 可用；若像本次重置一样主动移除旧包，要明确告知旧分支 URL 会失效，并提供固定历史提交。下架不等于卸载，不自动迁移或删除本地数据。

## Contributing (English)

- Open a focused PR against `main` (legacy v1 is archived at tag `legacy-v1-main`). Explain what callable capability disappears when the plugin is disabled, what already exists, the target host/SDK, inputs and outcomes, minimal permissions, data lifetime, and acceptance criteria.
- On Node.js 24, run `npm ci` and scaffold with `npm run new-plugin <id>`. Match the 1.2 SDK, declare real risks, use `native: false`, release resources on deactivation and keep private data in `ctx.dataDir`. Do not assume capabilities absent from the target host.
- Include manifest, capability catalog, README and license. Cite pinned upstream files and verify their licenses before copying anything. Prefer original implementations.
- Run tests, build, rebuild the repository catalog and run `npm run check`. Separate CI from real-host installation, permission, update and lifecycle results. Keep released bytes immutable. V2 uses the repository index and packages, not GitHub Releases.
- Retire listings separately and document old URLs, historical artifacts, installed-data impact and rollback. An empty catalog is supported; do not add placeholder files to source or package directories.
