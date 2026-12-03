# Firefly 插件施工规范：Marketplace v2

适用范围：Firefly 1.2.0、Plugin SDK 1.2.0 和本仓库的 `marketplace-v2` 分支。线上直装目录是 [marketplace/registry.json](../marketplace/registry.json)，安装包在 [marketplace/packages](../marketplace/packages/)；本规范不覆盖其他分发方式。

## 1. 开工前

- 从最新 `marketplace-v2` 建工作分支，PR 也以该分支为目标。写清插件 ID、目标宿主、用户入口、需要的权限和可验证的验收条件。
- 使用 Node.js 24 和 `npm ci`。新插件用 `npm run new-plugin dev.example.my-plugin`。ID 采用反向域名形式，长度 6–64 字符，按 [宿主契约](../schema/host-contract.json) 校验，不能重名；更新已有插件时保留 ID。

## 2. 源码和权限

- 在 `plugins/<id>/` 维护 `firefly.plugin.json`、`.cjs` 或 `.mjs` 入口、`README.md`、`LICENSE`、`catalog.json`。README 写用途、用法、限制及权限；catalog 写 1–20 条实际能力。保留第三方许可证和上游来源，涉及复用时更新 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。
- Manifest 按 [schema](../schema/manifest.schema.json) 填写：`schemaVersion: 1`、实际兼容的 `sdk` 范围、`main`、`native: false`、工具的风险和运行模式、所需权限。宿主安装后默认停用，清单不填写 `defaultEnabled`；市场目录中的 `apiVersion: 2` 也不是插件 manifest 字段。
- 入口实现 `activate(ctx)` 和 `deactivate(reason)`。校验工具入参，停用时清理插件持有的资源。默认不联网、不读写文件、不执行命令；仅声明功能所需权限，按宿主风险枚举准确标注，不用 `safe`。工具风险与权限授权分别核对。确需额外权限时，说明用途、访问范围与拒绝后的行为，不绕过宿主审批。
- 带窗口或附加运行时资源时，用 `package-files.json` 的 `files` 清单声明：最多 128 项，每项最多 2 MiB，须为普通 UTF-8 文本，不接受符号链接、隐藏路径、越界路径或大小写重复项。线上包不收录原生二进制、混淆代码或运行时下载并执行的代码。不要提交真实密钥或个人数据。

## 3. 打包与验收

```bash
npm ci
npm test
npm run build
npm run build:repository-catalog
npm run check
```

- 在 `test/` 用 `createTestHost()` 覆盖正常输入、坏入参、权限拒绝和停用。涉及窗口或存储时，加测关闭重开、升级迁移和失败恢复；在目标 Firefly 版本验证从市场安装后默认停用，再验证启用、实际入口和停用。未做实机测试就写明。
- 插件内容变动时，审查构建生成的 `marketplace/registry.json`、新增 `.ffplugin` 和对应 SHA-256；同时提交构建产生的根目录 `registry.json` 变更，使分支上的校验一致。不要手改哈希或提交 `dist/`。根目录生成文件并非本规范的线上直装目录。
- 已发布的同版本包不得改字节；任何包内容变化（包括包内文案）都要提升 SemVer。不覆盖旧包，保留给仍缓存旧目录的客户端。宿主能力不满足时先保留源码并注明限制，不为凑齐目录而强行收录。

## 4. 提交与发布

一个分支完成一项改动。PR 正文写明目标宿主、权限与兼容性变化、验证结果和未验项。等待 Windows / Linux CI，不直推发布分支。纯文档 PR 不改插件版本、目录或安装包。文档、构建成功或 PR 合并都不能代替上线验证：发布后从目标宿主重新读取 v2 目录，确认包可下载、哈希匹配、安装后仍默认停用。
