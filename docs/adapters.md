# 数据源适配器

当前支持DeepSeek、z.ai、Kimi/Moonshot、MiniMax、RouterHub、OpenCode、Sub2API和火山引擎（Volcengine）；OpenAI官方普通 API Key 仅说明余额查询限制，显式 `admin` 模式可查询组织级本月消费（不是余额）。用户排查见 [指南](https://github.com/takboo/dsh-usage-state/blob/main/docs/troubleshooting.md)，代码入口见 [架构](https://github.com/takboo/dsh-usage-state/blob/main/docs/architecture.md)，未验证项见 [待办](https://github.com/takboo/dsh-usage-state/blob/main/docs/backlog.md)。本文随npm分发。

## HTTP来源契约

[UsageSource](https://github.com/takboo/dsh-usage-state/blob/main/src/host/sources/types.ts) 定义id、modes、credentialRefs、可选secretRefs、defaultBaseUrl、可选fixedBaseUrl、request、可选fallbackRequests及parse。request纯构造url/headers，parse纯解析；网络由 [read.ts](https://github.com/takboo/dsh-usage-state/blob/main/src/host/read.ts) 执行，单请求默认15秒超时。签名型来源的 `request` 额外接收 `RequestInput.secret`（AK/SK 对的另一半），同样只用于构造请求、不做网络。

HTTP401/403归auth；JSON语法错归parse，响应体超时/中断归network。仅未固定端点时按Adapter声明尝试镜像。无有效金额/窗口抛SourceError，不以伪造零覆盖成功值。金额必须根据官方字段主单位解析，百分比与计数按明确口径转换。

`requiresApiKey`字段本身不会增加免密钥读取能力。HTTP来源仍需完成凭据解析；DeepSeek账号模式使用下面单独的宿主服务通道。

## 字段语义

| 来源/模式 | 请求与鉴权 | 归一化语义 |
|---|---|---|
| DeepSeek账号 | `deepseekAccount.getBalance(client)`；不构造HTTP、不读取API Key | `value`为充值钱包，`bonusWallets`为赠送钱包；同币种求和，保留toppedUp/granted，优先有余额/CNY |
| DeepSeek API Key | GET `{base}/user/balance`，Bearer | 多币种balance_infos；优先有余额/CNY，保留赠送/充值拆分；非法total跳过，无有效行报parse |
| 火山引擎（Volcengine） | 固定 GET `https://billing.volcengineapi.com/?Action=QueryBalanceAcct&Version=2022-01-01`，火山 V4 HMAC-SHA256 签名（AK 在 `Authorization` 的 `Credential` 中，SK 只参与 HMAC 派生、不进 URL）；`redirect: 'error'` | 只返回账户余额：`AvailableBalance` 优先、缺失回退 `CashBalance`；`CashBalance` 与总额不同时给 `toppedUp`；`Currency` 默认 `CNY`；`windows` 为空 |
| z.ai Coding Plan | `/api/monitor/usage/quota/limit`，Key | 国内/国际端点与错误信封；保留5h/7d已用百分比，跳过无效窗口 |
| Kimi Code | GET `https://api.kimi.com/coding/v1/usages`，Bearer，UA `KimiCLI/1.6`；`.com`/`.ai` 镜像 | usages比例池或旧usage/limits计数；支持5h/7d/月总/编程月；仅显示实际返回窗口 |
| Moonshot | GET `{base}/v1/users/me/balance`，Bearer；`.cn`/`.ai` 镜像 | available_balance单位为元，不按数值大小推测分/元；`api.moonshot.cn` 为 CNY，`api.moonshot.ai` 为 USD（响应显式币种优先） |
| MiniMax | `sk-api-` 密钥 GET `{root}/account/query_balance`；其他密钥 GET `{root}/backend/account/token_plan/remains_percent`（兼容旧 `/v1/token_plan/remains`）；Bearer，`redirect: 'error'` | 按量余额保留零与欠费，`minimax.io` 默认 USD、国内默认 CNY；套餐解析 5h/7d 已用百分比与毫秒重置时间，`status: 3` 无限制窗口跳过 |
| RouterHub | GET `https://routerhub.si/v1/balance`，Bearer，`redirect: 'error'` | `available_cents` 单位为美分，除以 100 转为 USD 主单位余额；不接受负数或非法金额 |
| OpenCode Zen Go | GET `{base}/zen/go/usage`，Bearer及浏览器UA | rolling/weekly/monthly归一为5h/7d/30d；percent已是0–100 |
| OpenAI Admin | 固定 GET `https://api.openai.com/v1/organization/costs`，独立手动 Admin Bearer | 整个组织当前 UTC 月已报告 USD 消费，分页完整成功后才发布；null区别于明确零，非余额 |
| Sub2API | GET `{base}/v1/usage`，Bearer；需实例地址 | Key配额/余额与实例实际返回的订阅窗口；不把无限值当可用金额 |

自定义 OpenAI 兼容网关不再默认猜测为 Sub2API：路由名含 `sub2api`、命中已知 Sub2API 域名（`sub2api.org`、`pincc.ai`），或在供应商高级设置中显式选择 `Sub2API` 数据源时才会查询 `/v1/usage`。RouterHub 契约见 [官方文档](https://routerhub.si/docs#reseller-balance)，解析与测试见 [routerhub.ts](https://github.com/takboo/dsh-usage-state/blob/main/src/host/sources/routerhub.ts) 和 [routerhub.test.ts](https://github.com/takboo/dsh-usage-state/blob/main/tests/sources/routerhub.test.ts)。

厂商语义优先依 [DeepSeek官方余额接口](https://api-docs.deepseek.com/api/get-user-balance) 与 [Moonshot官方余额定义](https://platform.kimi.com/docs/api/balance.md)。Kimi契约与兼容样本见 [实现](https://github.com/takboo/dsh-usage-state/blob/main/src/host/sources/kimi.ts) 和 [源测试](https://github.com/takboo/dsh-usage-state/blob/main/tests/sources/kimi.test.ts)。社区接口与历史逆向证据在 [归档](https://github.com/takboo/dsh-usage-state/blob/main/docs/archive/README.md)，使用前重新核验。

## 签名型来源（AK/SK HMAC）

火山引擎是唯一的签名型来源：账单 OpenAPI 用 Access Key / Secret Key 对请求做火山 V4 HMAC-SHA256 签名，而不是 Bearer Token。Ark 推理使用的 `VOLCES_API_KEY` 只有模型调用权限，读不了账户余额，因此它永远不会进入 AK/SK 候选。

- **凭据引用规则**：AK 来自 `credentialRefs`（默认 `VOLC_ACCESS_KEY`）加可选 `apiKeyRef` 覆盖；SK 来自 `secretRefs`（默认 `VOLC_SECRET_KEY`）加可选 `secretKeyRef` 覆盖。探测顺序都是显式 ref 在前、默认 ref 在后；两侧都要求非空值，缺任一半即视为"未配置"，不发起 HTTP 请求，也绝不拼出空 SK 的签名。签名源还豁免供应商推理 Key 的自动发现与路由登录记录——那些属于模型调用，不属于账单账号；这一豁免不受 `allowDefaultRefs === false` 影响（固定官方来源与模型 API 端点无关）。
- **签名结构**：SignedHeaders 固定 `host;x-content-sha256;x-date`（GET 无 body，不含 `content-type`），查询参数按 key 排序并做 RFC 3986 编码（空格为 `%20`，UTF-8 逐字节大写 `%XX`），签名用的规范串与线上 URL 完全一致；Region `cn-north-1`、Service `billing`。已知签名向量固定在 [volcengine.test.ts](https://github.com/takboo/dsh-usage-state/blob/main/tests/sources/volcengine.test.ts)。
- **错误信封**：账单接口的业务错误也包在 HTTP 200 里。只有 `ResponseMetadata.Error.Code` 为非空字符串才算失败；错误详情只带通过 `^[A-Za-z0-9._-]{1,64}$` 白名单校验的 `Code` 本身（不匹配则折叠为 `Error`），**不回显服务端 `Message`**——它可能引用请求字段，属于不可信文本。
- **`fixedBaseUrl` 为何不可覆盖**：签名绑定官方账单 host `billing.volcengineapi.com`，模型端点（如 `ark.cn-beijing.volces.com`）上的凭据签不出账单请求。该来源因此忽略一切端点覆盖：轮询目标不携带 `baseUrl`，缓存身份使用固定官方端点，设置页以固定端点提示替代端点输入框。

`RequestInput.secret` 即宿主解析出的 SK 明文，只在 Host 内存中参与签名，不进入 RPC、配置或错误详情；失败快照的错误文案在替换 AK 与 SK 之后才下发。

## DSH 0.3 pi-ai 路由目录与托管登录

DSH 0.3 的 Models 设置页为内建 pi-ai 路由保存密钥时通常只写 `providers.<route>.apiKeyEnv = <ROUTE>_API_KEY`，不写目录自带的 `baseURL`；通过 OAuth／交互式登录的凭据则写入凭据记录 `llm-pi-ai/<route>`，不写 `apiKeyEnv`。

- Host 合并 `llm.listConfigurableProviders()` 的 `defaultBaseURL` / `nativeAuth.env` 与 pi-ai 1.9 内建表（[provider-refs.ts](https://github.com/takboo/dsh-usage-state/blob/main/src/host/provider-refs.ts)），仅在供应商未显式声明 `baseURL` 时补齐目录端点；显式 `baseURL` 始终优先。
- 凭据查找顺序为：插件内显式 `apiKeyRef` → 供应商声明的 `apiKeyEnv` → DSH 派生 `<ROUTE>_API_KEY` 与 pi-ai 原生环境变量 → 同路由 `llm-pi-ai/<route>` 登录记录 →（仅官方 origin）数据源默认凭据名。已声明的 `apiKeyEnv` 缺值时不回退到其他密钥。
- `llm-pi-ai/<route>` 记录支持 `{ kind: 'api-key', key }` 与 `{ kind: 'grant', payload: { type: 'oauth', access, expires } }`。过期 OAuth grant 不用于查询，也不由本插件刷新（刷新属于 pi-ai 带锁的 `modify()` 路径）；自定义 origin 覆盖绝不接收该路由的登录记录。

MiniMax 契约见 [MiniMax M Plan 用量说明](https://platform.minimax.cn/docs/m-plan/usage-rules) 与 [MiniMax 官方 CLI](https://github.com/MiniMax-AI/cli/blob/main/src/client/endpoints.ts)，归一化与 fixture 见 [minimax.ts](https://github.com/takboo/dsh-usage-state/blob/main/src/host/sources/minimax.ts) 与 [minimax.test.ts](https://github.com/takboo/dsh-usage-state/blob/main/tests/sources/minimax.test.ts)。

## OpenAI Admin 本月消费

仅 provider 显式 `mode: 'admin'` 且有效来源为 `openai` 时启用；独立 `adminKeyRef` 映射到内部目标，不继承 source/provider 的 `apiKeyRef`、推理环境引用或默认 Admin 名称。普通模式继续不可查询余额。组织 owner 创建 Admin Key，建议最小只读 Usage 权限；403 不触发提权。

固定 GET `https://api.openai.com/v1/organization/costs`、Bearer、`redirect: 'error'`；不接受任何网关、端点、HTTP、端口、镜像或项目过滤。一次读取只捕获一次注入时钟：`start_time` 是当前 UTC 月初秒，`bucket_width=1d`，省略 `end_time`，避免显式当前秒截断导致当天整日桶被排除；返回桶仍须符合捕获时钟和月份校验。月初首个不足一秒的区间不请求并返回暂无数据。分页沿用同一请求参数和捕获时钟，最多64页，不保证服务端省略上界时的跨页快照一致性；整次查询受一个总超时约束，超时截止时间用真实墙钟而不是报告用注入时钟计算。

严格校验 `page`／`bucket`／`organization.costs.result`，金额必须是有限数值主单位且币种为 USD（接受 usd），允许有符号／亚分金额，先求和再显示舍入；不把请求量乘价格。拒绝非法币种、溢出、重复／重叠／跨月桶和矛盾／循环游标。当天桶可截至查询秒或下个 UTC 零点；空中间页继续翻页。所有页成功才产生结果，任一页失败／取消不能发布部分合计。

归一化为独立 `currentMonthSpend`，`balances/windows` 为空；完整月边界为毫秒 `[monthStart,monthEnd)`，`amount:null` 表示完整查询无金额行，明确零保留0。每次重查整月，不做增量账本。组织范围、实际 UTC 月份、查询时间与可能入账延迟在提示中可见，不承诺快照一致性、入账 SLA 或最终发票。月份进入缓存身份，跨月清旧值并拒绝晚响应；Client 在下一次Host轮询前也隐藏过期月金额。

契约依据：[Costs reference](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/costs.md)、[Admin keys](https://help.openai.com/en/articles/9687866-admin-and-audit-logs-api-for-the-api-platform)、[RBAC](https://developers.openai.com/api/docs/guides/rbac.md)。真实组织核对仍在待办，不由fixture代替。

## DeepSeek Harness 账号与 API Key

自动识别 `deepseek-account → deepseek:account`，`deepseek-official → deepseek:api`。账号模式忽略API Key ref与余额端点覆盖，无服务或无登录时不回退。Host通过 `getPlatformSession()` 的issuer/token摘要隔离身份，原始token不进入通用Key字段、RPC、配置或错误详情；读取前后复核身份，签出事件清缓存。

账号服务负责目的地址、登录协议、超时和grant失效。client元数据使用Host包版本、Host locale与时区；无可解析版本时留空。`getBalance()` 返回安全投影：`status: ready`、充值钱包数组value、赠送钱包数组bonusWallets；每行含CNY/USD及主单位balance。金额/数组非法报parse，真实零保留；同币种充值与赠送合计为显示余额。

`status: failed`保守归http，因为Host已折叠底层失败；插件无法再细分网络与协议错误。null表示登录不可用。失败只保留同一登录身份的上次成功值；身份改变后清除。契约核对来源为2026-10-23安装的Desktop包 `dsh-deepseek-account-platform` 和 `dsh-llm-deepseek-account`，以及 [官方账号服务文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/credentials/deepseek-account-platform/README.md)。真实账户验收范围见待办，不由契约核对代替。

## 增加或修改来源

1. 核对官方接口、鉴权、单位和错误形状；未文档化契约标明来源、日期及不确定性，fixture去除账户信息。
2. 在 [sources](https://github.com/takboo/dsh-usage-state/blob/main/src/host/sources/index.ts) 注册，使用 [模板](https://github.com/takboo/dsh-usage-state/blob/main/src/host/sources/_template.ts)；模式必须是来源确实支持的读数。
3. 如需自动发现，更新共享provider/source规则并测命名冲突；新模式同步线上类型、Host codec、两UI及目录。
4. 覆盖实际装配链、非法字段/真实0、身份切换与失败；保证凭据描述和读取采用同一有效选择。
5. 按 [开发流程](https://github.com/takboo/dsh-usage-state/blob/main/docs/development.md) 完成typecheck、build、test、pack；更新双语README、当前文档与Changelog，未做的真实验收留在待办。
