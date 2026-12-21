# P2-3：插件工具交互契约（本地验收）
基线 main@a8c22ea6。当前两个市场目录均为 0；没有复活或安装任何历史工具、没有发布包。只覆盖外仓；宿主源码与 wire 统计见 Firefly-Agent P2-3 施工记录。

| 维度 | 当前作者/宿主约定 | 离线检查 |
|---|---|---|
| 独立命名空间 | 作者只注册 manifest 中本插件的工具名；宿主通过现有 pluginToolId 将完整插件 ID 和工具名变成规范 ID。不要让两个提供方共享执行身份。 | 新脚手架测试跑真实 v2 测试宿主；旧样本 11 个全名唯一。 |
| 成对动词 | 只合并同一权限、作用与对象的动作。例如把同一集合的列表变体表述为筛选器。历史兼容名不可让只读路径抵达写入。 | study-cards（9）：new/due/list 可建模成 list_cards 的队列筛选，不把 create 和 new 混为同一写入；drawai 的 read/apply 不可合并权限。样本是说明，不是迁移/运行旧插件。 |
| 参数语义与路径 | 用 cardId/elementId/documentPath 标明实体；绝对路径工具拒绝盘符相对、当前盘根相对等歧义输入；显式工作区相对 API 应在已授权根实际解析校验。即使路径是绝对的也不代表获准。 | 记录 drawai 的 id/ids 历史别名；不修改旧包协议。脚手架 trim 只有 text，不读路径。 |
| 可自愈错误 | 返回失败状态、简短原因、合法的参数示例；不返回原始入参、密钥、栈、环境或本机内部地址。未知副作用禁止建议重试。 | 脚手架 invalid 分支生成 JSON 型 reason，测试对错类型实调并用示例实调同一离线 handler。当前 1.2.x reason 仍然是字符串。 |
| 输出格式 | 大输出工具可提供可选 response_format=concise/detailed；简洁仍须保留截断/页码/计数/状态。在不拥有的 MCP 上不注入伪造字段。 | trim 有既有固定上限、单字段输出，不凭空引入无效开关。旧 DrawAI 读取带分页时，不得把预览说成完整。 |

可复现：`node --test test/aci-history.test.mjs test/new-plugin.test.mjs`；市场构建/校验按仓根 AGENTS.md。历史样本来自固定 Git 标签，数据在 test/aci-history.fixture.json 中，并不要求签出/执行旧源码。市场为空不能当作 11 个旧工具的实机兼容验证。
