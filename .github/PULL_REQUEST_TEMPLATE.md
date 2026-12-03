## 改动 / Changes

- 用途与范围 / Purpose and scope:
- 插件 ID、旧版 → 新版、目标宿主（如适用） / Plugin ID, old → new version, target host (if applicable):
- 权限、兼容性或数据影响 / Permission, compatibility, or data impact:

## 验证 / Verification

- 已运行的命令与结果 / Commands and results:
- Firefly 实机验证（版本与结果，或未跑原因） / Firefly smoke test (version and result, or why not run):
- 未验证项 / Unverified items:

## 自查 / Checklist

按改动勾选；不适用项请注明。/ Check applicable items and explain omissions.

- [ ] 目标是 `marketplace-v2`；插件投稿只涉及一个插件 / correct base; one plugin per plugin PR
- [ ] 使用 `firefly.plugin.json`，风险、运行模式及权限与实际一致；宿主默认停用，无 `defaultEnabled` 字段 / correct manifest; honest risks, modes and permissions; disabled by the host
- [ ] 测试覆盖行为变化及相关边界；用途、权限和第三方许可已说明 / coverage for changed behavior and relevant boundaries; purpose, permissions and licenses documented
- [ ] 产物变更已跑 `npm run build:repository-catalog` 和 `npm run check`；新增包与目录一起提交，未覆盖已发布版本 / generated catalog and new packages committed; published bytes unchanged

完整项目见 [v2 测试与审核清单](../docs/review-checklist.md)。/ See the v2 review and testing checklist in the target branch.
