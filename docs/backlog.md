# 待办与验证边界

此处只维护尚未完成的事项。已交付变更见 [Changelog](../CHANGELOG.md)，旧审计 A01–A17 的修复证据见 [归档](archive/audit-follow-up-2026-10-17.md)。本清单不把历史验证当作对新版本的验收。

## 需要真实环境补验

| 项目 | 已有证据 | 完成条件 |
|---|---|---|
| OpenAI Admin 本月消费 | 假 Admin Key、注入 UTC 时钟及严格分页 fixture；源码覆盖独立凭据、固定 HTTPS、失败/取消/跨月、RPC 与双语渲染；2026-11-06 用户在本地 Desktop 重载后确认状态行成功读取非零组织月消费 | 读取成功尚不等于总额对账，仍需在用户授权下核对同 UTC 月范围的 Costs/官方账单；另验新 Admin 设置、tooltip、明暗与窄屏。不以查询时间承诺数据已入账或最终账单 |
| DeepSeek 账号登录余额 | 0.4.9 使用宿主账号服务；假登录覆盖充值/赠送、无登录、换号、签出、晚响应、非法金额、RPC及渲染 | macOS Desktop 0.2.2-rc.3 的真实余额与官方账号设置一致，见[验收记录](compatibility/0.2.2-rc.3.md#macos-desktop-验收)。待实测签出和换号后清除旧账户余额 |
| Kimi Code / Moonshot | 0.4.6 曾对国内 Code 接口读取5h/7d；当前测试覆盖新旧响应与月额度；DSH 0.3.0-rc.2 Desktop 环境已用真实 `KIMI_CODING_API_KEY` 读取 5h／7d 非零窗口 | 月额度、Kimi Code OAuth 登录、国际区域及 Moonshot 余额的真实账户对照 |
| MiniMax | 官方 M Plan `remains_percent` 与 CLI `query_balance`／旧 `token_plan/remains` fixture、区域路由、无限制窗口及错误信封测试 | 真实 MiniMax 订阅密钥与 `sk-api-` 按量密钥的对照验收 |
| RouterHub | 官方 `/v1/balance` 文档契约与美分换算 fixture；DSH 0.3.0-rc.2 Desktop 环境已用真实 `ROUTERHUB_API_KEY` 读取 USD 余额 | 与 RouterHub 控制台钱包余额的人工对账 |
| Sub2API | 固定源码研究和解析测试 | 指定版本实例的真实响应、金额单位与窗口对照 |
| 凭据保存 | React交互覆盖保存、清除、只读、拒绝和pending；0.4.7/0.4.8曾验证平台凭据选择 | 真实DSH服务内完成保存→实际读取→清除，区分宿主优先级与环境遮蔽 |
| OpenCode非零及异常状态 | 历史接口只观察过全0和ok，字段解析有测试 | 实际非零用量和非ok语义的证据 |
| 视觉 | 当前设置页已在 Desktop 0.2.1-rc.5 实测明暗主题、860×1000 窄屏、原生模式下拉及离页草稿丢弃；文档配图来自实机并裁去私有侧栏。另有 SSR 与交互测试，0.4.8 曾验证 input.dock 与 1017 标记共存 | 长名、中文设置页及 warn/critical 视觉；自有控件完整的键盘／焦点与 Tooltip 位置复验 |
| 插件内配置与宿主版本 | macOS Desktop 0.2.2-rc.3 已验收真实账号设置保存、重开和余额行隐藏／恢复。0.2.1-rc.5 已在隔离浏览器完成新入口、草稿／Reset、保存与状态行隐藏／恢复往返。0.2.0-rc.2 的实际包包含相同 slot／form 声明，但本次浏览器停在 fixture 模型名断言，未进入配置页。历史 CI 按[精确候选清单](../.github/dsh-compatibility.json)检查 RPC 与旧入口，不证明新入口兼容 | 排查下界宿主的 fixture 模型未出现，再补齐配置入口、草稿保存及 Reset 实测；后续发布线继续验证 tarball 安装、宿主激活、浏览器与 RPC，再调整支持声明 |

## 发布维护

2026-11-05只读核验：GitHub API仍返回main未受分支保护。当前发版依流程人工等待全部CI通过再推tag；远端required checks/保护规则仍待单独配置。CI和OIDC可用不代表已启用保护。

## 暂缓

- 独立多账户注册：当前仍为每个source+mode一个目标；身份变化隔离不能当成并列多账户支持。
- 点击状态行打开设置：等待合适的平台公开能力与明确需求。
- 新数据源：按用户需求重新核对官方接口、授权和单位后决定；旧研究矩阵不构成实施计划。

<a id="non-goals"></a>

## 范围

产品范围和排除项统一在 [设计共识](design-consensus.md#范围) 维护。这里的活体和视觉检查与自动CI分开；发布成功不会自动关闭这些事项。
