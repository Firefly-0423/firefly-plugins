# Firefly 插件仓库施工规范

本文件是仓库根目录的开发与审核指令入口，面向贡献者、维护者和在本仓库工作的编码代理。仅覆盖 Firefly 1.2.0+ / Plugin SDK 1.2.0 的 v2 插件市场（`main` 分支）；旧 v1 历史已归档至 `legacy-v1-main` 标签。

## 1. 施工范围与分支

- 从上游最新 `main` 创建工作分支，PR 也以该分支为目标。没有上游写权限时从 fork 提交。不要直推发布分支、强推或改写共享历史，不覆盖他人已有改动。
- 一个 PR 只处理一项明确任务。普通插件新增或更新保持单插件单 PR；跨插件改动另开 PR 并说明共同原因。开工前明确插件 ID、目标宿主、使用入口、权限和验收条件。涉及公共契约、权限模型或市场格式时，先在 Issue 或现有讨论里对齐范围并在 PR 关联；小修不强制另开 Issue。沿用同目录已有写法，不夹带无关格式化。
- 本仓负责插件、市场目录和构建校验，不在此绕过宿主限制或改宿主接口。遇到宿主能力缺口，说明受影响版本和功能，未满足时不要把插件加进线上目录。

## 2. 插件接口与安全

- 使用 Node.js 24、`npm ci`。用 `npm run new-plugin dev.example.my-plugin` 起步。ID 采用 6–64 字符的反向域名形式，并满足 [宿主契约](schema/host-contract.json)；一旦发布不要随意改 ID。
- 插件位于 `plugins/<id>/`，包含 `firefly.plugin.json`、`.cjs` 或 `.mjs` 入口、`README.md`、`LICENSE`、`catalog.json`。清单按 [manifest schema](schema/manifest.schema.json) 声明 `schemaVersion: 1`、`sdk`、`main`、`native: false`、工具风险、运行模式和权限。市场目录的 `apiVersion: 2` 不是插件清单字段；宿主默认停用新插件，不在清单填写 `defaultEnabled`。
- 实现 `activate(ctx)` / `deactivate(reason)`；入口校验参数，停用时清理插件自己的窗口、监听器、定时器等资源。默认不联网、不读写文件、不执行命令。确有需要时只声明必要权限，风险与实际行为一致，不用 `safe`，不绕过宿主审批。README 写清用法、限制、数据访问范围、保留方式和拒绝授权时的表现；catalog 写 1–20 条实际能力。
- UI 或附加运行时资源通过 `package-files.json` 的 `files` 清单登记：最多 128 项，每项最多 2 MiB，仅普通 UTF-8 文本；禁止链接、隐藏路径、路径穿越和大小写重复项。线上包禁止原生模块、混淆代码和运行时下载执行的代码。不得提交真实密钥、个人数据或本机私有配置。第三方材料保留许可证和来源，必要时更新 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 3. 验收与 CI

按 [v2 测试与审核清单](docs/review-checklist.md) 选择验证层级；投稿步骤见 [CONTRIBUTING.md](CONTRIBUTING.md)。

- 先跑与改动直接相关的测试。插件行为变更须用 `createTestHost()` 覆盖正常输入、边界、坏入参与停用；涉及权限、窗口、持久化时，加测拒绝授权、关闭重开、失败恢复和已有数据升级。涉及安装或宿主交互时，用目标 Firefly 实机核对市场安装、默认停用、启用、主要功能与停用；没跑实机就如实写明。
- 修复缺陷时补能复现原问题的回归测试。测试应可单独运行、重复运行，不依赖顺序、真实网络、个人凭据或机器绝对路径；用固定输入和临时目录隔离状态。失败信息要能看出预期和实际行为。
- 涉及插件或产物时依次运行：`npm ci`、`npm test`、`npm run build`、`npm run build:repository-catalog`、`npm run check`。检查 Windows / Linux 的 PR CI。纯文档变更检查相对链接和 `git diff --check`，不改包、目录或插件版本。
- 客户端用 [marketplace/registry.json](marketplace/registry.json) 和 `marketplace/packages/` 直装；空基线中包目录由首份贡献的构建创建。插件变更提交构建生成的市场目录及新增 `.ffplugin`，根目录 `registry.json` 如被构建更新也随源码提交，保持校验一致。不要手填哈希、覆盖已发布字节或提交 `dist/`。同版本的已发布包不可变；包内文案变化也要递增 SemVer，常规变更保留旧包供缓存旧目录的客户端使用；单独退役 PR 若移除包，需要记录受影响的 URL、固定历史版本和回滚方式。

## 4. 审核、交付与发布

- 提交标题用 `type(scope): 中文描述`，一条只讲一件事。PR 正文写用途、目标宿主、权限与兼容性影响、已跑的检查与未验证项。改动准备好就开正式 PR，不默认开草稿；未完成的检查如实标明，不把本地通过说成 CI 或实机通过。
- 审查用简体中文，按严重程度报告。P0（例如绕过权限、安装或升级破坏数据、市场不可安装、包或哈希不一致）未修复不得建议合并；不阻塞的小问题可注明后续项。每条审查结论都标出位置、触发条件和影响，不评论无关风格，不把猜测当缺陷。
- 合并与发布由维护者决定；没有明确授权，不自行合并、不触发发布。上线后从目标 Firefly 核对 v2 目录可读、包可下载、哈希匹配，安装后仍默认停用。未验证线上结果，不宣布发布完成。

参考：[GoogleTest 贡献指南](https://github.com/google/googletest/blob/main/CONTRIBUTING.md)和[测试入门](https://google.github.io/googletest/primer.html)中的变更与测试原则；不引入其 C++ 工具链或贡献者协议。
