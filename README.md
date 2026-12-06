<p align="center"><b>简体中文</b> · <a href="#english">English</a></p>

# Firefly 插件市场 v2

这是 [Firefly](https://github.com/Firefly-0423/Firefly-Agent) 的插件贡献基线。本 README 从 Firefly 1.2.0 的 v2 插件市场写起，采用 Plugin SDK 1.2.0。当前没有上架插件；仓库保留规范、清单校验、脚手架和可复现的打包流程。

- [贡献与接入指南](CONTRIBUTING.md)：选题、最小权限、来源及验收。
- [仓库施工规范](AGENTS.md)：分支、实现、测试与发布纪律。
- [市场目录](marketplace/registry.json)：Firefly 读取的 v2 格式，目前为空。第一份贡献会创建 `plugins/<id>/`，构建将生成 `marketplace/packages/`。

## 开始贡献

使用 Node.js 24，新建工作分支并向 `marketplace-v2` 提 PR：

```bash
npm ci
npm run new-plugin dev.example.my-plugin
npm test
npm run build
npm run build:repository-catalog
npm run check
```

按贡献指南声明宿主版本、权限与数据边界。已发布版本的包字节不可覆盖；包内改动须升版本。CI 通过不等于已在目标宿主安装和启用。

仓库工具采用 [MIT](LICENSE)，历史来源见 [NOTICE](NOTICE) 和 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

<a id="english"></a>

# Firefly plugin marketplace v2

This contribution guide starts with the v2 marketplace in [Firefly 1.2.0](https://github.com/Firefly-0423/Firefly-Agent/releases/tag/v1.2.0) and uses Plugin SDK 1.2.0. The [v2 catalog](marketplace/registry.json) starts empty. This branch retains specifications, scaffolding, validation and reproducible packaging.

Read the [contribution guide](CONTRIBUTING.md) and [repository rules](AGENTS.md), use Node.js 24, and target `marketplace-v2` with a focused PR.
