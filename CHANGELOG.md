# 更新日志（Changelog）

用户可见的变更按版本记录于此。当前设计见 [设计共识](https://github.com/takboo/dsh-usage-state/blob/main/docs/design-consensus.md)，发布验证流程见 [发布与验收](https://github.com/takboo/dsh-usage-state/blob/main/docs/release.md)。

格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。0.3.0起发布npm，之前仅GitHub分发。已发布日期按 [npm registry](https://registry.npmjs.org/dsh-usage-state) 的UTC记录；历史比较引用说明见文末。

## [Unreleased]

## [0.4.18] - 2026-12-21

本版 DSH 0.3 兼容迁移与 Kimi/MiniMax/RouterHub 数据源由 [@litaolemo](https://github.com/litaolemo) 在 [#55](https://github.com/takboo/dsh-usage-state/pull/55) 贡献，MiniMax 实测细节来自 [@ttxs69](https://github.com/ttxs69) 的 [#45](https://github.com/takboo/dsh-usage-state/pull/45)。

### Added

- 新增 RouterHub 数据源：读取官方只读接口 `GET {base}/v1/balance`，将 `available_cents` 按美分换算为 USD 余额展示。
- 新增 MiniMax 数据源：沿用官方 CLI 的密钥分流，`sk-api-` 按量密钥读取 `/account/query_balance` 钱包余额（国内 CNY、国际 USD，保留零与欠费），订阅密钥读取 `/backend/account/token_plan/remains_percent`（兼容旧 `/v1/token_plan/remains`）的 5h／7d 已用百分比与重置时间；无限制窗口（`status: 3`）不展示，未固定端点时可回退同区域旧路径及另一官方区域。
- 自动发现 DSH 0.3 `llm-pi-ai` 的托管登录记录 `llm-pi-ai/<provider>`（交互式 API Key 与未过期的 OAuth grant，如 Kimi Code 订阅登录）；仅用于官方厂商 origin，过期 grant 不用于读取、不自行刷新，只读状态在设置页可见。

### Fixed

- 修复鼠标悬浮在状态行余额/额度上时整个界面闪烁：提示气泡打开时通过 `react-dom` portal 挂到 `ownerDocument.body`，避免 `composerSeat` 的 `will-change: transform` 把 `position: fixed` 工具提示的包含块变成输入区、错位并撑出滚动条；气泡增加 `pointer-events: none` 防止悬浮事件来回触发，关闭时清理位置以便下次重新测量。关闭状态仍保留内联隐藏节点以兼容 SSR。
- 修复未知自定义网关被一律误判为 Sub2API 的问题：不再对未识别的 OpenAI 兼容中转站自动轮询 `/v1/usage`（避免长期显示 `Sub2API · 获取失败 HTTP 404`）。未知网关现在显示未配置，可在供应商高级设置中显式选择 Sub2API 或其他数据源；已知 Sub2API 域名（`sub2api.org`、`pincc.ai`）和路由名仍自动识别。
- 兼容 DSH `0.3.0-rc.2`：放宽 `engines.dsh` 与 `@deepseek-ai/dsh-settings` peer；模型目录改用 `remote.models.catalog()`（保留旧宿主 `remote.session.modelCatalog()` 回退）；Client 构建与测试升级到 React 19.3。
- 补齐 pi-ai 内建路由目录端点（来自 `llm.listConfigurableProviders()` 及 pi-ai 1.9 基线）：DSH 设置页只写 `apiKeyEnv` 而未写 `baseURL` 时，`moonshotai` 不再误用国内余额地址，`minimax` / `minimax-cn` 不再落入未知来源；凭据发现同时识别 DSH 设置页派生的 `<ROUTE>_API_KEY` 与 pi-ai 原生环境变量。
- Moonshot 国际站（`api.moonshot.ai`）与 MiniMax 国际站（`api.minimax.io`）在响应未显式携带币种时按 USD 解析（含国内主站鉴权失败后镜像回退成功的路径），不再硬编码为 CNY；Kimi／Moonshot 在未固定端点且非自定义 origin 时支持国内／国际官方镜像回退。
- 已显式声明 `apiKeyEnv`（或插件内 `apiKeyRef`）但缺值时，与 pi-ai 语义一致地报未配置，不再回退到同路由的托管登录记录。
- 自定义 `baseURL` 时官方密钥不再回退发往自定义 origin（凭据边界修复）：内建 pi-ai 路由配置自定义 `baseURL` 且未声明 `apiKeyEnv` 时，禁止回退使用官方适配器目录环境变量与派生 `<ROUTE>_API_KEY`。
- 设置页凭据面板仅校验用户手填的凭据名覆盖，不再把宿主只读登录记录 `llm-pi-ai/<provider>` 误报为非法凭据名。

### Engineering

- 对齐共享插件工程基座 `v0.2.0-rc.1`（`5380365eedf23e199ce7e8d0cb96b183b8660a80`）：升级 `mise.toml` 接入 `setup` / `check`（含 `check:shell`）/ `verify:host` 串行 DAG，补齐 EGM L1 文档（`docs/README.md`、`docs/workflow.md`、`src/README.md`）与根 `.rgignore` 历史降噪，并由基座 `locked-run.mjs` 替代本地 `verify-engineering.mjs` 脚手架。
- 将 DSH `0.3.0-rc.2` 纳入精确兼容候选；开发依赖对齐 `@deepseek-ai/cordis` 4.2、`@deepseek-ai/schemastery` 3.20 与 React 19 类型。
- 将 DSH `0.3.0-rc.4` 纳入精确兼容回归矩阵。
- 修复 DSH 0.3 浏览器兼容性巡检漏记模型目录响应的问题。巡检同时识别新旧 RPC 路径，超时只列出实际缺失的证据。

## [0.4.17] - 2026-11-17

### Added

- 显式支持 DSH `0.2.2-rc.3`，同步宿主版本约束与 `dsh-settings` peer。在 macOS Desktop 使用已发布的 `0.4.16` 实测账号余额、设置保存与恢复。[验收记录](https://github.com/takboo/dsh-usage-state/blob/main/docs/compatibility/0.2.2-rc.3.md#macos-desktop-验收)

### Engineering

- 修复兼容性巡检的 Draft PR 补查误报。已合并的本仓库机器人候选 PR 即使正文缺少标记，也会按已处理跳过。
- 手动触发兼容性巡检时，`check` 模式可留空 `tag`，按定时巡检规则扫描候选。
- 将 DSH `0.2.2-rc.3` 纳入精确 RPC 回归矩阵，并保存原巡检证据。
- 更新锁定的开发依赖 `tsdown` 至 `0.23.7`，同步其传递依赖。三个预构建 bundle 重建后字节一致。

## [0.4.16] - 2026-11-12

### Engineering

- 锁定共享插件工程基座 v0.1.0-rc.3，提供隔离 CLI 安装与拒绝、Web 插件行为的同包复验入口。
- 将 DSH 0.2.2-rc.2 纳入精确 RPC 回归矩阵，复验隔离 Web 的模型切换、余额展示和插件设置。

## [0.4.15] - 2026-11-06

### Fixed

- 旧 `models` 配置首次编辑供应商字段时，在同一次保存中补齐迁移出的模式和来源并保留供应商顺序，避免窄路径写入遮蔽旧配置后丢失余额路由。
- 普通模式在识别为 OpenAI 官方端点时仍保留接口地址编辑／清除入口，可恢复网关地址继承；余额能力限制与密钥面板继续按有效来源显示。
- OpenAI Admin Costs 请求省略会排除当天费用桶的当前秒 `end_time`，避免有当日消费却显示“暂无数据”；保留 UTC 月份／桶校验及完整分页，并覆盖脱敏 curl 对照、Host 产物、RPC 与金额展示回归。
- 设置页按 DSH 凭据名格式校验普通 API Key 与 Admin 引用：不合法时明确提示并阻止保存配置和密钥写入／清除，不再让连字符等非法名称落到权限等待或远端写入错误。
- API Key 自动发现绑定到实际目标的 owner provider，不再跨同 source+mode 的其他路由选密钥；自定义 origin 不再自动接收来源不明的适配器默认密钥，显式凭据覆盖仍可使用。
- 插件停止或卸载时取消在途 HTTP，并在凭据查询、响应和镜像重试边界阻止旧生命周期继续请求或写回。
- OpenAI 官方端点不再误判为 Sub2API 并探测 `/v1/usage`；官方自动／普通 API Key 模式明确显示余额查询能力限制及账单入口，不读取普通密钥、不构造余额请求、不伪造零余额。
- 设置页在路由草稿未保存或目标凭据权限尚未确认时禁用密钥操作；未提交密钥绑定凭据名，不会随配置修改串到另一个引用。

### Changed

- 设置入口迁移到插件管理的行内配置页，不再注册独立设置侧栏；使用宿主标题与导航，供应商改为紧凑行、模式下拉和折叠高级项，减少常驻控件与重复容器。兼容性浏览器脚本同步验证新入口，不回退旧导航。
- 配置编辑改为页面草稿与统一保存／重置；按首次编辑 revision 原子提交窄路径操作，失败或冲突保留草稿，不静默覆盖外部修改。凭据保存／清除保持独立即时生效。
- 设置页和状态行改用插件自有语义控件与宿主主题 token，移除 Harness UI primitives 运行时导入及开发依赖；补充控件交互与产物依赖回归。
- 规范开发 Node 从 24.21.0 升级至 24.22.2，使用其自带的 npm 11.19.1；新增项目级 mise 配置，与 CI 共用同一份 Node 版本文件，不改写全局配置。

### Added

- OpenAI 官方来源新增显式“组织月消费（Admin Key）”：独立手动 Admin 凭据、固定官方 HTTPS Costs API、严格完整分页、组织级 USD 当前 UTC 月消费；自动／普通密钥模式不启用，不将消费当余额。
- 消费读数区分明确零与暂无数据，显示实际月份、组织范围和查询时间／延迟提示；凭据／身份或 UTC 月份变化取消旧请求并清缓存，Client 跨月先隐藏过期金额。
- 原创余额/额度 SVG 图标，补齐 `./icon` 导出、发布白名单及源码/实际 tarball 的资源检查。
- 项目 `AGENTS.md`：实现边界、按任务读取的文档入口和可复现验证流程。

## [0.4.14] - 2026-11-05

### Changed

- 更新锁定的开发依赖：`@types/node` 26.6.5 → 26.6.6、`tsdown` 0.23.2 → 0.23.4，并同步其传递依赖。使用规范 Node24.21.0/npm11.19.1 重建，三个预构建 bundle 与0.4.13一致。

### Compatibility

- 纳入 DSH 0.2.2-alpha.3 与 0.2.2-rc.1 的原始自动检查证据，并加入精确 RPC 回归矩阵；保留 rc.1–rc.5 与 alpha.2，共8个候选。
- 本版继续包含0.4.13的 Sub2API 来源识别、凭据复用与端点继承修复。宿主支持声明保持不变；真实 Desktop 账号、厂商余额、凭据落盘、模型推理和完整视觉验收继续在 Backlog 单独跟踪。

## [0.4.13] - 2026-11-04

### Fixed

- `sub2api-kimi`、`sub2api-glm` 等网关路由优先识别为 Sub2API，不再因模型厂商关键词选择官方余额接口。
- 凭据发现复用完整的供应商来源与模式解析，遵守手动数据源覆盖及隐藏设置，正确复用供应商声明的凭据名。
- 高级设置显示已继承的供应商接口地址，仅在实际缺少端点时提示填写；手动选择 Sub2API 无需重复配置供应商已有端点。

## [0.4.12] - 2026-11-02

### Changed

- 运行依赖 Zod 从 4.6.5 更新至 4.6.7，使 npm 安装获得本次依赖维护更新。
- 更新 Cordis、schemastery、Node 类型、React DOM 18 和 tsdown 的锁定依赖；使用规范 Node24.21.0/npm11.19.1 重建并提交三个 bundle。产物差异仅涉及构建工具生成的文件边界注释。

### Compatibility

- 合并 DSH 0.2.1-rc.4 与 0.2.2-alpha.2 的原始自动检查证据，并纳入精确 RPC 回归矩阵；保留 rc.1/rc.2/rc.3/rc.5。alpha.2 仅为回归候选，不扩大包的宿主支持声明。
- 本次维护未新增真实 Desktop 账号、厂商余额、凭据落盘、模型推理或完整视觉验收；这些边界继续在 Backlog 单独跟踪。

## [0.4.11] - 2026-10-30

### Changed

- 插件管理、组件详情和设置统一使用中文“余额与额度”、英文“Balance & Quota”；通过官方 locale metadata 导出提供双语名称和简洁说明。npm 包名、配置与 RPC 标识保持不变。
- npm 安装说明突出账户余额、套餐额度、已用比例和重置倒计时；双语 README 同步展示名称与 rc.5 验证边界。

### Fixed

- 兼容性 Draft PR 的中断恢复接受 GitHub 签名的 web-flow committer，并要求候选 tree 完全一致，防止覆盖额外内容；补充签名、内容与分页去重回归。

### Compatibility

- 纳入 rc.5 精确回归候选和原检查证据；自动生成、按版本去重、历史补建及权限隔离经专项审查与验证。支持范围下界不变。
- 隔离 Web 使用 fixture 验证安装、RPC、模型切换、状态行和设置；真实 Desktop 账号、厂商余额、凭据落盘及完整视觉验收仍单独跟踪。

## [0.4.10] - 2026-10-24

### Compatibility

- 完成 DSH 0.2.1-rc.3 兼容性复验：实际 tarball 在隔离 Web 宿主安装并激活；设置页、getState/describeCredentials、文件凭据优先级、输入框上方状态行及隐藏/API配置往返均通过。
- 新版 DeepSeek API Key 动态 `/models` 目录可在插件设置及模型选择器中显示，切换新目录模型仍显示同一供应商余额；账号服务的 `getPlatformSession()` / `getBalance(client)` 契约保留。
- CI 兼容矩阵新增精确 0.2.1-rc.3，保留 rc.1/rc.2 和原锁定基线；344 项完整回归及 rc.3 的 19 项真实 Typert host/browser 与产物契约测试通过。
- 未发现需要修改运行代码的兼容问题，三个预构建入口沿用0.4.9。现有 engines.dsh 与 dsh-settings peer 范围已覆盖rc.3，支持下界不变。浏览器余额与模型目录使用fixture；真实Desktop登录钱包、凭据落盘和完整视觉验收不计入本次验证。

## [0.4.9] - 2026-10-23

### Added

- DeepSeek 新增账号余额模式：`deepseek-account` 使用 Harness 登录服务读取充值与赠送钱包，`deepseek-official` 保持 API Key 余额；凭据、缓存及登录提示分别处理，账号模式无需 API Key。
- 退出登录、换号与晚返回响应隔离；非法钱包不当成零，失败只保留同一登录身份的上次成功余额。

### Documentation

- 重写当前文档入口、架构、排查和待办，归档旧审计、研究与设计过程；删除重复研究索引和过时发布操作，集中保留真实验证边界。

## [0.4.8] - 2026-10-17

### Compatibility

- 完成 DSH 0.2.1-rc.2 兼容性复验：隔离 tarball 安装与宿主启动、设置页、模型目录、getState/describeCredentials、已保存凭据优先级和隐藏/API配置往返均通过；输入区状态行可与新增的1017模型标记同时显示。
- 未发现新的运行兼容性问题，源码及三个预构建入口与0.4.7一致。现有 `^0.2.0-rc.2 || ^0.2.1-rc.1` 已覆盖rc.2，保留支持下界及peer范围，更新中英兼容性声明。
- CI将0.2.1-rc.1与0.2.1-rc.2纳入独立矩阵，分别运行精确版本的真实Typert host/browser及产物契约测试；333项基线测试及rc.2的18项契约测试通过。浏览器验证使用本地模拟余额与模型流，不访问真实厂商账户。

## [0.4.7] - 2026-10-17

### Fixed

- 每次读取/描述凭据时获取当前宿主服务，修复插件早于凭据服务启动时永久缓存“服务不可用”的问题；服务激活或重载后不再继续使用直接回退凭据。DSH 0.2.1-rc.1 的已保存凭据优先级和可写状态因此得到保留。

### Compatibility

- 明确声明 DSH `^0.2.0-rc.2 || ^0.2.1-rc.1`，同步 dsh-settings peer；保留原开发锁定基线。新旧宿主的隔离 tarball 安装、启动、客户端设置装配及 RPC 均复验。
- CI 增加精确 0.2.1-rc.1 的真实 Typert host/browser 校验；测试 helper 显式选取 browser 条件，兼容上游新增的 Node/browser 双入口。
- 333 项本地测试通过，包括先失败后修复的服务延迟激活/替换回归；新旧平台各 18 项贡献/产物/宿主契约测试通过。真实账户与厂商接口不属于本次兼容性测试，余额使用本地 fixture。

## [0.4.6] - 2026-10-14

### Fixed

- Kimi Code provider（kimi-code/kimi-coding/kimi-for-coding）和api.kimi.com/api.kimi.ai自动选择Coding Plan用量，Moonshot保持API余额；显式模式选择优先。
- Kimi用量兼容官方客户端usages比例池（5h/7d/月总额度/编程月用量）及旧usage/limits计数；TIME_UNIT_MINUTE的300分钟归一为5h，新套餐无周额度时不虚构7d。
- Kimi Code完整API地址不再重复拼接coding路径；Moonshot与Kimi Code的provider凭据按模式筛选，HTTP200错误信封及非法读数不会覆盖成功值。

### Validation

- 新增provider→凭据→请求→RPC回归、月额度状态行渲染及真实tarball的Kimi预构建运行冒烟，纳入现有CI/Release的Node24与Node20门禁。
- 使用既有KIMI_CODING_API_KEY对官方接口完成只读实测，成功读取5h/7d窗口；未将密钥或账户响应写入仓库。月额度形态依官方客户端固定源码和去身份fixture验证。

## [0.4.5] - 2026-10-10

### Fixed

- provider级凭据覆盖贯通读取、描述和保存；显式provider端点/ref优先于legacy source默认，固定端点不尝试镜像。
- Moonshot余额按官方人民币元解析；DeepSeek跳过非法金额，无有效读数时报parse并保留同身份旧成功值；响应体超时/中断归network。
- 宿主按有效目标签名、私有凭据摘要和generation隔离缓存/在途；拒绝配置切换、ABA、晚lookup和晚HTTP的旧结果，目标移除及stop不再触发后续查询。已解析密钥的原文回显在快照错误边界精确替换。
- legacy models仅通过normalize迁移，权威空provider目录停止轮询；普通getState只初始化缺失/变更身份，浏览器30s轮询不缩短5min宿主idle，间隔修改会重调timer。
- origin-only endpointHints传到设置页和状态行；默认provider按可见顺序排序；旧值tooltip含原因，RPC断线标年龄/陈旧。客户端配置身份失效后拒绝旧RPC，普通请求中的显式刷新排一次，已有force则共享。
- 配置写入false/rejection、凭据保存/清除失败与pending均有反馈；配置只读和凭据权限分开，未编辑输入框失焦不写回旧草稿。

### Engineering

- 新增标准Ubuntu CI、Dependabot和默认verify的手动Release；action固定完整SHA，npm OIDC与GitHub附档分离权限，复用同一已验证tarball和checksum。
- 修复Release在job级env使用runner.temp导致整份工作流无法解析的问题，tarball路径改在runner步骤中设置；CI新增固定版本/checksum的actionlint检查表达式上下文。
- Dependabot保留React18与TypeScript JavaScript编译API兼容线，忽略这些依赖的自动major更新；纳入tsdown0.23.0、unrun0.3.1和Zod4.6.5。Zod测试验证固定v4依赖及真实codec行为，不再要求旧补丁号4.5.1。
- 新增metadata、已提交产物、实际tarball、稳定发布tag和预构建runtime门禁；必要产物缺失改为硬失败，不再skip。规范工具链固定Node24.21.0/npm11.19.1，锁文件根版本同步包版本。
- schemastery peer/dev下界更正为3.18.3（3.18.2缺少volatile能力），锁定解析版本3.18.4；没有扩大DSH发布线范围。
- 版本升至0.4.5，交付此前Unreleased整改；新增稳定版本tag自动派发可信main上的Release，手动触发仍默认verify。npm经OIDC发布同一已验证tarball，GitHub Release附相同字节与checksum。

### Documentation

- 精简中英README，增加任务导航、领域术语、开发指南和用户排查；明确0.4.5包含整改，0.4.4及更早版本仍有旧版问题。
- 双语README增加CI/npm状态徽章，恢复修复版npm安装指引并记录0.4.5版本说明。
- 设计、架构、适配器、平台和发布文档同步本地实现及验证边界；A01–A17状态归入唯一Backlog，历史研究与修订1–24保留。
- 0.4.4发布日期和历史提交引用已校正；真实账户、视觉及实际凭据写入验证仍未新增。

## [0.4.4] - 2026-10-06

- 更新README中的SVG进度环、输入框上方独立行和版本导航文案，拆分维护文档的职责。
- CHANGELOG自本版起随npm包发布；预构建lib与0.4.3相同，无预构建运行代码变更。

## [0.4.3] - 2026-10-05

- **进度显示改为SVG圆环**：平台ContextMeter同款几何（14×14、r=5.5、2px描边、12点起弧），替代文字条（字形回落问题见修订21/23）。阈值变色经currentColor传导到环，沿用display.progressBar配置键。
- 字号/行高照抄平台统计行的显式表达式（修订22）。
- 分隔符与它引导的段落同盒，折行不再留下孤立的分隔符（修订21）。
- 显示模型从文字bar改为数值progress。

## [0.4.2] - 2026-10-05

- 状态行迁到conversation.input.dock，位于输入框上方、与输入卡片同宽、order=200；保留原生统计行（修订20）。
- 此前GitHub开发阶段对共享dock的适配记录在修订19，最终随本版迁为上方独立行；不把该后续提交误列为npm0.4.1已发布内容。

## [0.4.1] - 2026-10-05

- **修复0.4.0读数全缺**：客户端RPC贡献参数codec缺少0.2要求的create()，remote.usageState未挂载，界面误报Mode not supported（修订18）。0.4.0用户应升级至最新兼容版。
- 挂载失败记录console.error和store错误；catalog未到时显示读取中。
- 新增真实0.2 registry契约测试，源码与构建产物各一条。

## [0.4.0] - 2026-10-05

- 迁移到DSH0.2的Config/configForms/configEditor设置模型；旧settingsScope/settings.register已移除（修订17）。支持范围收紧为 `>=0.2.0-rc.2 <0.3.0-0`。
- 新增dsh-settings与schemastery peer声明，并在patch中提供config:{}。
- 本版仍有客户端RPC挂载缺陷，随后由0.4.1修复。

## [0.3.2] - 2026-09-30

- 仅放宽engines.dsh，源码与产物未改（修订16）。
- 0.1线末版；声称的0.2兼容后来被真机推翻。DSH0.2不能使用本版，需最新兼容0.4系列。

## [0.3.1] - 2026-09-22

- 移除React runtime peer，浏览器React由平台模块表提供；React仍作开发依赖（修订15）。

## [0.3.0] - 2026-09-22

- 移除回合行，账户当前读数只在输入区域显示（修订13）。
- 首次发布npm，去掉private并声明engines.dsh；进入dsh-market收录链路（修订14）。

## [0.2.3] - 2026-09-22

- 设置页头部改两列网格，长provider名截断，不挤走控件（修订12）。
- README补充上游行为参考与致谢。

## [0.2.2] - 2026-09-21

- 三处健壮性修复，宿主不再轮询已删provider。

## [0.2.1] - 2026-09-21

- 修复已删provider仍留在设置页的幽灵行。

## [0.2.0] - 2026-09-21

- 新增OpenCode Zen Go来源，5h/7d/30d；同源模式合并路由（修订11）。

## 0.1.0 - 2026-09-21

- 首版：四家适配器、宿主缓存/RPC、输入区域状态行、provider配置与中英UI。
- 首版完整发布提交尚未确认，不链接不存在的版本标签。

## 历史引用说明

0.4.5起建立版本tag/Release；更早发布没有保存这些引用。0.3.0至0.4.4的比较端点来自各npm版本的gitHead；0.2系列引用对应实现提交，不能替代当时没有保存的正式发布产物。早期日期沿用历史版本记录。今后版本应按发布流程建立稳定引用。

[Unreleased]: https://github.com/takboo/dsh-usage-state/compare/v0.4.18...HEAD
[0.4.18]: https://github.com/takboo/dsh-usage-state/compare/v0.4.17...v0.4.18
[0.4.17]: https://github.com/takboo/dsh-usage-state/compare/v0.4.16...v0.4.17
[0.4.16]: https://github.com/takboo/dsh-usage-state/compare/v0.4.15...v0.4.16
[0.4.15]: https://github.com/takboo/dsh-usage-state/compare/v0.4.14...v0.4.15
[0.4.14]: https://github.com/takboo/dsh-usage-state/compare/v0.4.13...v0.4.14
[0.4.13]: https://github.com/takboo/dsh-usage-state/compare/v0.4.12...v0.4.13
[0.4.12]: https://github.com/takboo/dsh-usage-state/compare/v0.4.11...v0.4.12
[0.4.11]: https://github.com/takboo/dsh-usage-state/compare/v0.4.10...v0.4.11
[0.4.10]: https://github.com/takboo/dsh-usage-state/compare/v0.4.9...v0.4.10
[0.4.9]: https://github.com/takboo/dsh-usage-state/compare/v0.4.8...v0.4.9
[0.4.8]: https://github.com/takboo/dsh-usage-state/compare/v0.4.7...v0.4.8
[0.4.7]: https://github.com/takboo/dsh-usage-state/compare/v0.4.6...v0.4.7
[0.4.6]: https://github.com/takboo/dsh-usage-state/compare/v0.4.5...v0.4.6
[0.4.5]: https://github.com/takboo/dsh-usage-state/compare/3ad9a71e2f7e4b9a05c69bc529e396a364ae6aeb...v0.4.5
[0.4.4]: https://github.com/takboo/dsh-usage-state/compare/885541638ffa4da05b39bd1864085ba6d9acc288...3ad9a71e2f7e4b9a05c69bc529e396a364ae6aeb
[0.4.3]: https://github.com/takboo/dsh-usage-state/compare/0d2d4376d0db990fb36df5d6124e5b7894974d62...885541638ffa4da05b39bd1864085ba6d9acc288
[0.4.2]: https://github.com/takboo/dsh-usage-state/compare/e5ef97375d01faf9073ef5e4c7522f6ff59514f9...0d2d4376d0db990fb36df5d6124e5b7894974d62
[0.4.1]: https://github.com/takboo/dsh-usage-state/compare/d93e2c7cdbbba76346d753171b2a4c8408793fc2...e5ef97375d01faf9073ef5e4c7522f6ff59514f9
[0.4.0]: https://github.com/takboo/dsh-usage-state/compare/d9e08c8765ff89b9dc57b8ac56ee4c61412176d6...d93e2c7cdbbba76346d753171b2a4c8408793fc2
[0.3.2]: https://github.com/takboo/dsh-usage-state/compare/9f8b863339ebf552478e48c93cc80641f5e2ecb5...d9e08c8765ff89b9dc57b8ac56ee4c61412176d6
[0.3.1]: https://github.com/takboo/dsh-usage-state/compare/098a31c5b01c600a42ce5bc86d51627ec97b2b16...9f8b863339ebf552478e48c93cc80641f5e2ecb5
[0.3.0]: https://github.com/takboo/dsh-usage-state/compare/dd37b3d...098a31c5b01c600a42ce5bc86d51627ec97b2b16
[0.2.3]: https://github.com/takboo/dsh-usage-state/compare/7adb90e...dd37b3d
[0.2.2]: https://github.com/takboo/dsh-usage-state/compare/e4d40d7...7adb90e
[0.2.1]: https://github.com/takboo/dsh-usage-state/compare/c01a64f...e4d40d7
[0.2.0]: https://github.com/takboo/dsh-usage-state/commit/c01a64f
