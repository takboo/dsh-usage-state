# 用户排查

适用于当前0.4系列。先记录插件版本、DSH版本及安装来源；GitHub浮动分支与同号npm包的内容可能不同。安装方式见 [README](../README.md)，尚缺验证见 [待办](backlog.md)。

## 先检查

1. 插件装在实际使用的web profile，DSH满足package的支持声明。
2. 安装或改宿主后已重启，插件未被启动恢复停用。
3. 当前会话已选择模型，provider未隐藏。
4. 在“插件 → 余额与额度 → 配置”中查看路由 id、检测模式、来源和错误；区分账号登录与 API Key。0.4.15 起迁移入口，0.4.14 及更早版本仍在“设置 → 余额与额度”。

## DeepSeek 两种身份

| 场景 | 处理 |
|---|---|
| `deepseek-account` | 保持自动或选择账号余额；在Harness账号设置登录。插件读取充值与赠送钱包，不要求填写API Key |
| 账号模式仍提示登录 | 确认Host提供 `deepseekAccount.getPlatformSession/getBalance` 且已有有效登录；旧宿主缺服务时需升级宿主 |
| `deepseek-official` | 保持自动或选择API Key余额；检查对应凭据ref和Key |
| 账号余额与API Key余额不同 | 两条路由按实际身份独立查询；确认比较的是当前模型的相应账户 |
| 切换模式后金额变化 | 账号模式与API Key模式使用独立缓存；显式选择的模式决定展示身份 |

## 其他问题

| 症状 | 检查与处理 |
|---|---|
| 设置页/状态行没有出现 | 核对profile、模型、隐藏设置及启动日志；开发安装先构建。无模型或槽位未开放时可不显示 |
| 一直读取中或remote挂载失败 | 检查客户端控制台/宿主日志。维护者按 [平台说明](platform-notes.md) 检查真实RPC贡献，入口存在不能证明已挂载 |
| API Key未配置，但模型可用 | 核对来源和ref；未知来源可显式选择，凭据服务可用后应采用宿主回答 |
| OpenAI官方提示余额查询不可用 | 这是普通 API Key 的能力限制，不是密钥无效或余额为零；可查看官方账单，或显式选择本月已消费（Admin）并设置独立 Admin 凭据。不要把 Admin Key 填进推理密钥栏、使用浏览器 token，或改成 Sub2API 绕过 |
| 提示缺接口地址 | Sub2API优先继承供应商已有端点；先核对供应商配置及设置页的继承提示，仅在缺少地址或需要覆盖时在高级区填写实例地址 |
| 密钥无效 | 核对产品及区域；z.ai国内/国际Key分开，OpenCode Go需要相应订阅；账号模式失效应重新登录 |
| Kimi / Moonshot 余额或区域不符 | `kimi-coding` 读取订阅窗口（支持 API Key 或 Kimi Code OAuth 登录），`moonshotai` 读取国际站 USD 余额，`moonshotai-cn` 读取国内站 CNY 余额；DSH 0.3 未显式填写 `baseURL` 时会按内建路由目录选择对应区域 |
| MiniMax 显示余额或套餐窗口 | `sk-api-` 按量密钥查询 `/account/query_balance`（国内 CNY／国际 USD），其他密钥查询 M Plan／Token Plan 5h／7d 窗口；Scale 等无 5h 限制的档位只显示周窗口 |
| 自定义中转站显示“未配置” | 普通 OpenAI 兼容网关不再被自动当作 Sub2API 探测 `/v1/usage`；RouterHub（`routerhub.si`）会自动识别，其他自建 Sub2API 请在“高级 → 数据源”中手动选择 Sub2API 并保存 |
| z.ai / GLM 提示“身份验证失败” | 用同一 Key 直接请求 `open.bigmodel.cn` 与 `api.z.ai` 的 `/api/monitor/usage/quota/limit` 核对；两侧都返回 `code: 1000` 说明 Key 已失效、被撤销或区域不匹配，需在平台后台重新生成并更新凭据 |
| 凭据名不合法 | 使用 `OAI_USAGE_READONLY` 这类名称，须匹配 `[A-Za-z_][A-Za-z0-9_]*`；连字符、空格、中文和数字开头均不支持。设置页会阻止保存与密钥写入／清除，修正后先保存设置，无需重启 |
| Admin 显示暂无数据，但 curl 有当日消费 | 0.4.15 已省略 `end_time=当前秒`：实测这个参数可能让 Costs API 排除当天日桶。比较请求时不要把当天桶的次日零点结束误当成未来消费；同时核对已保存的 Admin 凭据及首个有效供应商 owner。空金额行不等于零消费 |
| Admin 出现 UTC calendar month / Organization-wide spend 提示 | 这是月份范围、查询时间与组织消费口径说明，不是错误；结束边界不包含在内，消费不是余额或当前会话费用，数据可能延迟 |
| Key输入框不可编辑 | 检查宿主返回的 writable 和来源。配置写权限与凭据权限分别判断；若修改了来源／端点／凭据名，先保存配置再编辑对应密钥 |
| 修改后状态行未变化 | 配置先留在页面草稿，点击保存才生效；立即刷新只查询已保存配置 |
| 配置保存失败或冲突 | 保留草稿供核对；外部修改导致 revision 变化时先重置，再重新修改，避免覆盖。离开页面会丢弃配置草稿，但不会撤回已保存／清除的密钥 |
| 旧值及⚠ | 悬停查看年龄/原因。同身份失败保留旧值；换端点、ref、Key或登录身份会清旧值 |
| RPC断线 | 恢复连接后重试。旧数字只代表上次成功读数 |
| 金额或窗口异常 | 保留脱敏响应形状供维护者核对；余额按厂商主单位解析，只显示实际返回窗口 |

凭据优先级依宿主版本而异，见 [平台说明](platform-notes.md#凭据服务)。`env (direct)`/`file (direct)`表示插件使用了直接回退，不代表密钥被发送到浏览器。凭据文件位于所用DSH home，不一定是默认目录。

旧版问题与修复版本统一查 [Changelog](../CHANGELOG.md)。DSH0.1使用历史插件0.3.2；0.4.0有RPC挂载缺陷，应升级到最新兼容版。

## 恢复与报告

在目标profile执行 `dsh plugin --profile web remove dsh-usage-state` 并重启可移除插件；使用其他profile时换成实际名称。

[报告问题](https://github.com/takboo/dsh-usage-state/issues)提供插件/DSH版本、安装来源、provider id、模式、自定义端点与脱敏错误、复现步骤。账号截图只保留用量区域；密钥、登录grant、完整凭据文件和带token的URL留在本机。
