import { createHash, createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import z from "@deepseek-ai/schemastery";
// src/host/sources/normalize.ts
/** Shared normalization helpers for provider payloads. */
/** Numbers and numeric strings to a finite number; anything else is absent. */
function toFiniteNumber(value) {
	if (typeof value === "number") return Number.isFinite(value) ? value : void 0;
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (trimmed === "") return void 0;
		const parsed = Number(trimmed);
		return Number.isFinite(parsed) ? parsed : void 0;
	}
}
/** Clamp to 0..100 and round to one decimal. */
function clampPercent(value) {
	if (!Number.isFinite(value)) return 0;
	return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}
/**
* Percentages arrive in two conventions: 0..1 fractions and 0..100 percentages.
* Values `<= 1` are read as fractions (so a literal "1" means 100%), anything
* larger is read as a percentage. Invalid or negative input yields `null`.
*/
function normalizePercent(value) {
	const parsed = toFiniteNumber(value);
	if (parsed === void 0 || parsed < 0) return null;
	return clampPercent(parsed <= 1 ? parsed * 100 : parsed);
}
function fromNumericInstant(value) {
	if (!Number.isFinite(value) || value <= 0) return void 0;
	return value > 1e12 ? Math.round(value) : Math.round(value * 1e3);
}
/**
* Reset instants arrive as unix seconds, unix milliseconds, numeric strings or
* ISO timestamps; all of them become epoch milliseconds. Missing or nonsense
* values become `undefined` rather than a bogus date.
*/
function normalizeResetAt(value) {
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (trimmed === "") return void 0;
		if (/^\d+(\.\d+)?$/.test(trimmed)) {
			const numeric = toFiniteNumber(trimmed);
			return numeric === void 0 ? void 0 : fromNumericInstant(numeric);
		}
		const parsed = Date.parse(trimmed);
		return Number.isFinite(parsed) ? parsed : void 0;
	}
	const numeric = toFiniteNumber(value);
	return numeric === void 0 ? void 0 : fromNumericInstant(numeric);
}
/** Trim whitespace, trailing slashes and a trailing `/vN` API version segment. */
function normalizeBaseUrl(value) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim().replace(/\/+$/, "");
	if (trimmed === "") return void 0;
	const withoutVersion = trimmed.replace(/\/v\d+$/i, "");
	return withoutVersion === "" ? void 0 : withoutVersion;
}
// src/host/sources/types.ts
var SourceError = class extends Error {
	kind;
	constructor(kind, message) {
		super(message);
		this.name = "SourceError";
		this.kind = kind;
	}
};
// src/host/sources/deepseek.ts
const DEFAULT_BASE_URL$2 = "https://api.deepseek.com";
const BALANCE_PATH$2 = "/user/balance";
/**
* DeepSeek returns one entry per currency and the order is not stable, so a
* fixed "first entry" read makes the displayed balance flip between the real
* value and zero. Rule: prefer an entry with a positive balance, prefer CNY
* among equals (the open platform's primary currency), and fall back to CNY or
* the first entry so the result never depends on response ordering.
*/
function pickBalanceInfo(infos) {
	if (!Array.isArray(infos)) return void 0;
	const entries = [];
	for (const raw of infos) {
		if (raw === null || typeof raw !== "object") continue;
		const entry = raw;
		const amount = toFiniteNumber(entry.total_balance);
		if (amount === void 0) continue;
		const granted = toFiniteNumber(entry.granted_balance);
		const toppedUp = toFiniteNumber(entry.topped_up_balance);
		entries.push({
			amount,
			currency: typeof entry.currency === "string" ? entry.currency : "",
			...granted === void 0 ? {} : { granted },
			...toppedUp === void 0 ? {} : { toppedUp }
		});
	}
	if (entries.length === 0) return void 0;
	const cnyOf = (list) => list.find((entry) => entry.currency.toUpperCase() === "CNY");
	const funded = entries.filter((entry) => entry.amount > 0);
	return cnyOf(funded) ?? funded[0] ?? cnyOf(entries) ?? entries[0];
}
/** DeepSeek balances: API keys and Harness account grants are separate identities. */
const deepseek = {
	id: "deepseek",
	displayName: "DeepSeek",
	modes: ["api", "account"],
	credentialRefs: (mode) => mode === "account" ? [] : ["DEEPSEEK_API_KEY"],
	defaultBaseUrl: (mode) => mode === "account" ? "https://platform.deepseek.com" : DEFAULT_BASE_URL$2,
	request(input) {
		if (input.mode === "account") throw new SourceError("config", "Account balance requires the Harness account service");
		return {
			url: `${normalizeBaseUrl(input.baseUrl) ?? DEFAULT_BASE_URL$2}${BALANCE_PATH$2}`,
			headers: {
				authorization: `Bearer ${input.apiKey}`,
				accept: "application/json"
			}
		};
	},
	parse(payload, mode) {
		if (mode === "account") return parseAccountBalance(payload);
		const root = payload !== null && typeof payload === "object" ? payload : void 0;
		const picked = root === void 0 ? void 0 : pickBalanceInfo(root.balance_infos);
		if (picked === void 0) throw new SourceError("parse", "DeepSeek balance response contains no usable balance_infos");
		return {
			balances: [{
				amount: picked.amount,
				currency: picked.currency,
				...picked.granted === void 0 ? {} : { granted: picked.granted },
				...picked.toppedUp === void 0 ? {} : { toppedUp: picked.toppedUp }
			}],
			windows: []
		};
	}
};
/** Parse the account service's sanitized normal and bonus wallets (major units). */
function parseAccountBalance(payload) {
	const root = payload !== null && typeof payload === "object" ? payload : void 0;
	if (root?.status === "failed") throw new SourceError("http", "Harness account balance is temporarily unavailable");
	if (root?.status !== "ready" || !Array.isArray(root.value) || !Array.isArray(root.bonusWallets)) throw new SourceError("parse", "Invalid Harness account balance response");
	const wallets = /* @__PURE__ */ new Map();
	for (const [rows, field] of [[root.value, "toppedUp"], [root.bonusWallets, "granted"]]) for (const raw of rows) {
		const row = raw !== null && typeof raw === "object" ? raw : void 0;
		const amount = toFiniteNumber(row?.balance);
		const currency = row?.currency;
		if (amount === void 0 || currency !== "CNY" && currency !== "USD") throw new SourceError("parse", "Invalid Harness account wallet");
		const wallet = wallets.get(currency) ?? {
			toppedUp: 0,
			granted: 0
		};
		wallet[field] += amount;
		if (!Number.isFinite(wallet[field])) throw new SourceError("parse", "Invalid Harness account wallet total");
		wallets.set(currency, wallet);
	}
	const picked = pickBalanceInfo([...wallets].map(([currency, wallet]) => ({
		currency,
		total_balance: wallet.toppedUp + wallet.granted,
		granted_balance: wallet.granted,
		topped_up_balance: wallet.toppedUp
	})));
	if (picked === void 0) throw new SourceError("parse", "Harness account has no usable wallets");
	return {
		balances: [picked],
		windows: []
	};
}
// src/host/deepseek-account.ts
function clientMetadata() {
	let version = "";
	try {
		version = createRequire(import.meta.url)("@deepseek-ai/dsh-llm/package.json").version;
	} catch {}
	return {
		version,
		locale: Intl.DateTimeFormat().resolvedOptions().locale,
		timezoneOffsetSeconds: -(/* @__PURE__ */ new Date()).getTimezoneOffset() * 60
	};
}
/** Do not export the grant or its digest across the plugin RPC boundary. */
async function resolveAccountCredential(account) {
	if (typeof account?.getPlatformSession !== "function" || typeof account.getBalance !== "function") return void 0;
	try {
		const session = await account.getPlatformSession();
		if (session === null || typeof session.token !== "string" || session.token.trim() === "") return void 0;
		return {
			apiKey: "",
			ref: "deepseek-account",
			origin: "account",
			identity: createHash("sha256").update(JSON.stringify([session.origin, session.token])).digest("hex")
		};
	} catch {
		return;
	}
}
async function describeAccount(account) {
	return {
		candidates: [],
		configured: await resolveAccountCredential(account) !== void 0,
		source: "account",
		writable: false
	};
}
/** The host service owns authorization, destination validation, timeouts and grant expiry. */
async function readAccountBalance(account, credential, invalidate) {
	const matches = async () => (await resolveAccountCredential(account))?.identity === credential.identity;
	if (account === void 0 || !await matches()) {
		invalidate();
		throw new SourceError("config", "DeepSeek account changed; sign in through Harness account settings");
	}
	let payload;
	try {
		payload = await account.getBalance(clientMetadata());
	} catch {
		if (!await matches()) invalidate();
		throw new SourceError("http", "Harness account balance is temporarily unavailable");
	}
	if (!await matches()) {
		invalidate();
		throw new SourceError("config", "DeepSeek account changed; sign in through Harness account settings");
	}
	if (payload === null) throw new SourceError("auth", "DeepSeek account balance requires a valid Harness login");
	return parseAccountBalance(payload);
}
// src/shared/config.ts
const DEFAULT_CONFIG = {
	models: [],
	order: [],
	providers: {},
	sources: {},
	refresh: {
		intervalMinutes: 5,
		turnEndDelayMs: 2e3,
		minIntervalSeconds: 60
	},
	display: {
		thresholdWarnPercent: 80,
		thresholdCriticalPercent: 95,
		progressBar: true
	}
};
const MODES = [
	"api",
	"account",
	"coding-plan",
	"hidden"
];
const PROVIDER_MODES = [
	"api",
	"account",
	"coding-plan",
	"admin",
	"hidden",
	"auto"
];
function asRecord$10(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function cleanString(value) {
	return typeof value === "string" ? value.trim() : "";
}
function clampInt(value, minimum, maximum, fallback) {
	if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
	return Math.min(maximum, Math.max(minimum, Math.round(value)));
}
function normalizeModels(value) {
	if (!Array.isArray(value)) return [];
	const models = [];
	const seen = /* @__PURE__ */ new Set();
	for (const raw of value) {
		const entry = asRecord$10(raw);
		if (entry === void 0) continue;
		const provider = cleanString(entry.provider);
		const model = cleanString(entry.model);
		if (provider === "" || model === "") continue;
		const identity = `${provider}\u0000${model}`;
		if (seen.has(identity)) continue;
		seen.add(identity);
		const rawMode = cleanString(entry.mode);
		const mode = MODES.includes(rawMode) ? rawMode : "hidden";
		const sourceId = cleanString(entry.sourceId);
		models.push({
			provider,
			model,
			sourceId: sourceId === "" ? null : sourceId,
			mode
		});
	}
	return models;
}
function normalizeSources(value) {
	const root = asRecord$10(value);
	if (root === void 0) return {};
	const sources = {};
	for (const [id, raw] of Object.entries(root)) {
		const entry = asRecord$10(raw);
		if (entry === void 0) continue;
		const config = {};
		const apiKeyRef = cleanString(entry.apiKeyRef);
		if (apiKeyRef !== "") config.apiKeyRef = apiKeyRef;
		const secretKeyRef = cleanString(entry.secretKeyRef);
		if (secretKeyRef !== "") config.secretKeyRef = secretKeyRef;
		const baseUrl = cleanString(entry.baseUrl);
		if (baseUrl !== "") config.baseUrl = baseUrl;
		if (config.apiKeyRef !== void 0 || config.secretKeyRef !== void 0 || config.baseUrl !== void 0) sources[id] = config;
	}
	return sources;
}
function normalizeRefresh(value) {
	const root = asRecord$10(value) ?? {};
	const defaults = DEFAULT_CONFIG.refresh;
	return {
		intervalMinutes: clampInt(root.intervalMinutes, 1, 1440, defaults.intervalMinutes),
		turnEndDelayMs: clampInt(root.turnEndDelayMs, 0, 6e4, defaults.turnEndDelayMs),
		minIntervalSeconds: clampInt(root.minIntervalSeconds, 0, 3600, defaults.minIntervalSeconds)
	};
}
function normalizeDisplay(value) {
	const root = asRecord$10(value) ?? {};
	const defaults = DEFAULT_CONFIG.display;
	const progressBar = typeof root.progressBar === "boolean" ? root.progressBar : defaults.progressBar;
	const thresholdWarnPercent = clampInt(root.thresholdWarnPercent, 1, 100, defaults.thresholdWarnPercent);
	const thresholdCriticalPercent = clampInt(root.thresholdCriticalPercent, 1, 100, defaults.thresholdCriticalPercent);
	if (thresholdWarnPercent >= thresholdCriticalPercent) return {
		...defaults,
		progressBar
	};
	return {
		thresholdWarnPercent,
		thresholdCriticalPercent,
		progressBar
	};
}
function normalizeProviders(value) {
	const root = asRecord$10(value);
	if (root === void 0) return {};
	const providers = {};
	for (const [id, raw] of Object.entries(root)) {
		const entry = asRecord$10(raw);
		if (entry === void 0) continue;
		const rawMode = cleanString(entry.mode);
		const normalized = { mode: PROVIDER_MODES.includes(rawMode) ? rawMode : "auto" };
		const sourceId = cleanString(entry.sourceId);
		if (sourceId !== "") normalized.sourceId = sourceId;
		const baseUrl = cleanString(entry.baseUrl);
		if (baseUrl !== "") normalized.baseUrl = baseUrl;
		const apiKeyRef = cleanString(entry.apiKeyRef);
		if (apiKeyRef !== "") normalized.apiKeyRef = apiKeyRef;
		const secretKeyRef = cleanString(entry.secretKeyRef);
		if (secretKeyRef !== "") normalized.secretKeyRef = secretKeyRef;
		const adminKeyRef = cleanString(entry.adminKeyRef);
		if (adminKeyRef !== "") normalized.adminKeyRef = adminKeyRef;
		providers[id] = normalized;
	}
	return providers;
}
/** Keep the stored order sane and append providers it does not mention. */
function normalizeOrder(value, providers) {
	const order = [];
	if (Array.isArray(value)) for (const raw of value) {
		const id = cleanString(raw);
		if (id === "" || order.includes(id)) continue;
		order.push(id);
	}
	for (const id of Object.keys(providers)) if (!order.includes(id)) order.push(id);
	return order;
}
/**
* Turn whatever the hand-editable settings document contains into a usable
* config. Deliberately never throws: the settings provider calls the schema
* synchronously at registration time, and a dirty section must not block the
* plugin from loading. Malformed pieces fall back to defaults instead.
*
* Legacy per-model entries are migrated into provider entries so an existing
* document keeps the choices its owner already made.
*/
function normalizeConfig(raw) {
	const root = asRecord$10(raw) ?? {};
	const models = normalizeModels(root.models);
	const providers = normalizeProviders(root.providers);
	for (const entry of models) {
		if (providers[entry.provider] !== void 0) continue;
		providers[entry.provider] = {
			mode: entry.mode,
			...entry.sourceId === null ? {} : { sourceId: entry.sourceId }
		};
	}
	return {
		models,
		order: normalizeOrder(root.order, providers),
		providers,
		sources: normalizeSources(root.sources),
		refresh: normalizeRefresh(root.refresh),
		display: normalizeDisplay(root.display)
	};
}
const PROVIDER_HINTS = [
	{
		sourceId: "sub2api",
		pattern: /sub-?2-?api/
	},
	{
		sourceId: "routerhub",
		pattern: /routerhub/
	},
	{
		sourceId: "zai",
		pattern: /(zai|zhipu|bigmodel|glm)/
	},
	{
		sourceId: "kimi",
		pattern: /(kimi|moonshot)/
	},
	{
		sourceId: "minimax",
		pattern: /minimax/
	},
	{
		sourceId: "opencode",
		pattern: /opencode/
	},
	{
		sourceId: "deepseek",
		pattern: /deepseek/
	}
];
/** Volcengine auto-detection accepts only these exact route ids (case-insensitive). */
const VOLCENGINE_PROVIDER_IDS = /* @__PURE__ */ new Set(["volces", "volcengine"]);
const HOST_HINTS = [
	{
		sourceId: "deepseek",
		pattern: /(^|\.)api\.deepseek\.com$/
	},
	{
		sourceId: "zai",
		pattern: /(^|\.)(api\.z\.ai|open\.bigmodel\.cn|bigmodel\.cn)$/
	},
	{
		sourceId: "kimi",
		pattern: /(^|\.)(api\.kimi\.(com|ai)|api\.moonshot\.(cn|ai)|moonshot\.cn)$/
	},
	{
		sourceId: "minimax",
		pattern: /(^|\.)(minimax\.(cn|io)|minimaxi\.com)$/
	},
	{
		sourceId: "routerhub",
		pattern: /(^|\.)routerhub\.si$/
	},
	{
		sourceId: "opencode",
		pattern: /(^|\.)opencode\.ai$/
	},
	{
		sourceId: "sub2api",
		pattern: /(^|\.)(sub2api\.org|pincc\.ai)$/
	},
	{
		sourceId: "volcengine",
		pattern: /(^|\.)(volces\.com|volcengineapi\.com)$/
	}
];
/** Exact official API host only: OpenAI-compatible gateway names do not count. */
function isOfficialOpenAIEndpoint(baseUrl) {
	if (baseUrl === void 0) return false;
	try {
		const url = new URL(baseUrl.trim());
		return (url.protocol === "https:" || url.protocol === "http:") && url.hostname === "api.openai.com";
	} catch {
		return false;
	}
}
/**
* Official OpenAI cannot be polled, regardless of a provider's route label.
* Other sources keep their provider-id priority, followed by endpoint hints.
* A built-in OpenAI id without an endpoint is informational too.
*
* Unknown custom endpoints return `undefined` rather than guessing Sub2API:
* most OpenAI-compatible relays (e.g. routerhub, one-api) do not implement
* `/v1/usage`, so guessing Sub2API produced a permanent 404 "fetch failed".
* A genuine Sub2API deployment is matched by its route id, a known Sub2API host,
* or an explicit `sourceId: 'sub2api'` choice in settings.
*/
function suggestSourceId(providerId, baseUrl) {
	if (isOfficialOpenAIEndpoint(baseUrl)) return "openai";
	const normalized = providerId.trim().toLowerCase();
	if (VOLCENGINE_PROVIDER_IDS.has(normalized)) return "volcengine";
	for (const hint of PROVIDER_HINTS) if (hint.pattern.test(normalized)) return hint.sourceId;
	if (baseUrl === void 0) return normalized === "openai" || normalized === "openai-official" ? "openai" : void 0;
	let host;
	try {
		host = new URL(baseUrl.trim()).host.toLowerCase();
	} catch {
		return;
	}
	for (const hint of HOST_HINTS) if (hint.pattern.test(host)) return hint.sourceId;
}
// src/shared/providers.ts
/**
* The scheme+host of a declared endpoint. A DSH provider profile's `baseURL` is an
* *API* base (`https://api.z.ai/api/paas/v4`), while every adapter here appends its
* own path to a bare origin, so only the origin is usable as our endpoint.
*/
function originOf(url) {
	if (url === void 0) return void 0;
	try {
		const parsed = new URL(url.trim());
		return parsed.origin === "null" ? void 0 : parsed.origin;
	} catch {
		return;
	}
}
/** Kimi Code and Moonshot use distinct keys and billing endpoints. */
function kimiMode(provider, endpoint) {
	const origin = originOf(endpoint);
	if (origin !== void 0) {
		const host = new URL(origin).hostname;
		if (host === "api.kimi.com" || host === "api.kimi.ai") return "coding-plan";
		if (host === "api.moonshot.cn" || host === "api.moonshot.ai") return "api";
	}
	return /(?:^|[^a-z])kimi[-_ ]?(?:for[-_ ]?coding|coding|code)(?:$|[^a-z])/i.test(provider) ? "coding-plan" : "api";
}
function withTarget(resolution) {
	if (resolution.sourceId === null || resolution.mode === null) return resolution;
	return {
		...resolution,
		key: `${resolution.sourceId}:${resolution.mode}`
	};
}
/**
* Resolve one provider. `auto` picks the source the provider id (or its endpoint)
* suggests and that source's primary mode, so a provider DSH already has a key
* for starts working without touching the settings page.
*/
function resolveProvider(input) {
	const entry = input.config.providers[input.provider];
	const accountMode = entry?.mode === "account" || (entry?.mode ?? "auto") === "auto" && input.provider === "deepseek-account";
	let sourceId = entry?.sourceId ?? suggestSourceId(input.provider, accountMode ? void 0 : entry?.baseUrl ?? input.endpointHint) ?? null;
	const defaults = sourceId === null ? void 0 : input.config.sources[sourceId];
	const declared = originOf(input.endpointHint);
	const explicitBaseUrl = entry?.baseUrl ?? defaults?.baseUrl;
	const baseUrl = explicitBaseUrl ?? declared;
	const apiKeyRef = entry?.apiKeyRef ?? defaults?.apiKeyRef;
	const secretKeyRef = entry?.secretKeyRef ?? defaults?.secretKeyRef;
	const base = {
		provider: input.provider,
		...baseUrl === void 0 ? {} : { baseUrl },
		...explicitBaseUrl === void 0 ? {} : { baseUrlPinned: true },
		...apiKeyRef === void 0 ? {} : { apiKeyRef },
		...secretKeyRef === void 0 ? {} : { secretKeyRef }
	};
	if (entry?.mode === "hidden") return {
		...base,
		sourceId: null,
		mode: null,
		reason: "hidden"
	};
	if (!(accountMode && sourceId === "deepseek") && isOfficialOpenAIEndpoint(baseUrl)) sourceId = "openai";
	if (sourceId === null) return {
		...base,
		sourceId: null,
		mode: null,
		reason: "unknown-source"
	};
	const source = input.catalog.find((candidate) => candidate.id === sourceId);
	if (source === void 0) return {
		...base,
		sourceId,
		mode: null,
		reason: "unknown-source"
	};
	if (entry?.mode === "admin" && sourceId === "openai" && source.modes.includes("admin")) return withTarget({
		provider: input.provider,
		sourceId,
		mode: "admin",
		reason: "configured",
		baseUrl: "https://api.openai.com",
		baseUrlPinned: true,
		...entry.adminKeyRef === void 0 ? {} : { apiKeyRef: entry.adminKeyRef }
	});
	if (entry?.mode === "admin") return {
		...base,
		sourceId,
		mode: null,
		reason: "unsupported"
	};
	if (source.unavailable !== void 0) return {
		...base,
		sourceId,
		mode: null,
		reason: "capability-unavailable"
	};
	if (entry?.mode === "api" || entry?.mode === "account" || entry?.mode === "coding-plan") {
		if (!source.modes.includes(entry.mode)) return {
			...base,
			sourceId,
			mode: null,
			reason: "unsupported"
		};
		return withTarget({
			...base,
			sourceId,
			mode: entry.mode,
			reason: "configured"
		});
	}
	if (source.requiresBaseUrl && baseUrl === void 0) return {
		...base,
		sourceId,
		mode: null,
		reason: "needs-endpoint"
	};
	const mode = sourceId === "deepseek" && input.provider === "deepseek-account" ? "account" : sourceId === "kimi" ? kimiMode(input.provider, baseUrl) : source.modes.find((mode) => mode !== "admin");
	if (mode === void 0 || !source.modes.includes(mode)) return {
		...base,
		sourceId,
		mode: null,
		reason: "unsupported"
	};
	return withTarget({
		...base,
		sourceId,
		mode,
		reason: "auto"
	});
}
// src/host/sources/kimi.ts
const MOONSHOT_BASE_URL = "https://api.moonshot.cn";
const MOONSHOT_GLOBAL_BASE_URL = "https://api.moonshot.ai";
const KIMI_CODE_BASE_URL = "https://api.kimi.com";
const KIMI_CODE_GLOBAL_BASE_URL = "https://api.kimi.ai";
/** The Kimi Code quota endpoint rejects requests without the CLI user agent. */
const KIMI_CLI_USER_AGENT = "KimiCLI/1.6";
const WINDOW_RANK$2 = {
	"5h": 0,
	"1d": 1,
	"7d": 2,
	month: 3,
	"month-code": 4
};
function asRecord$9(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function firstFinite(candidates) {
	for (const candidate of candidates) {
		const parsed = toFiniteNumber(candidate);
		if (parsed !== void 0) return parsed;
	}
}
/**
* Moonshot's official /v1/users/me/balance fields are already in yuan.
* https://platform.kimi.com/docs/api/balance
* Amount size never changes the unit; retain the existing two-decimal rounding.
*/
function moonshotBalanceToYuan(value) {
	return Math.round(value * 100) / 100;
}
/** Used percentage from an explicit used/limit pair, or by inverting remaining. */
function percentFrom(record) {
	const limit = toFiniteNumber(record.limit);
	if (limit === void 0 || limit <= 0) return null;
	const used = toFiniteNumber(record.used);
	if (used !== void 0 && used >= 0) return clampPercent(Math.min(1, used / limit) * 100);
	const remaining = toFiniteNumber(record.remaining);
	if (remaining !== void 0 && remaining >= 0 && remaining <= limit) return clampPercent((limit - remaining) / limit * 100);
	return null;
}
/** `{ duration: 5, timeUnit: 'hour' }` -> `5h`, and weekly variants -> `7d`. */
function windowIdFrom(window) {
	if (window === void 0) return void 0;
	const unit = typeof window.timeUnit === "string" ? window.timeUnit.trim().toLowerCase().replace(/^time_unit_/, "") : "";
	const duration = toFiniteNumber(window.duration);
	if (unit === "" || duration === void 0 || duration <= 0) return void 0;
	if (unit.startsWith("hour")) return duration % 24 === 0 ? `${duration / 24}d` : `${duration}h`;
	if (unit.startsWith("day")) return duration === 7 ? "7d" : `${duration}d`;
	if (unit.startsWith("week")) return duration === 1 ? "7d" : `${duration * 7}d`;
	if (unit.startsWith("minute")) return windowIdFrom({
		duration: duration / 60,
		timeUnit: "hour"
	});
	if (unit.startsWith("month")) return "30d";
	return `${duration}${unit.slice(0, 4)}`;
}
function sortWindows$2(windows) {
	return [...windows].sort((a, b) => (WINDOW_RANK$2[a.id] ?? 99) - (WINDOW_RANK$2[b.id] ?? 99));
}
/**
* `GET /v1/users/me/balance` — pay-as-you-go wallet. China settles in CNY and
* Global (`api.moonshot.ai`) in USD; an explicit response currency wins.
*/
function parseMoonshotBalance(payload, input) {
	const root = asRecord$9(payload);
	rejectErrorEnvelope$1(root);
	const nested = root === void 0 ? void 0 : asRecord$9(root.data);
	const value = firstFinite([
		root?.available_balance,
		root?.balance,
		root?.cash_balance,
		nested?.available_balance,
		nested?.balance
	]);
	if (value === void 0 || value < 0) throw new SourceError("parse", "Moonshot balance response contains no usable balance field");
	const declared = root?.currency ?? nested?.currency;
	const currency = typeof declared === "string" && declared.trim() !== "" ? declared.trim().toUpperCase() : (() => {
		try {
			return new URL(input?.baseUrl ?? "").hostname.endsWith(".moonshot.ai") ? "USD" : "CNY";
		} catch {
			return "CNY";
		}
	})();
	return {
		balances: [{
			amount: moonshotBalanceToYuan(value),
			currency
		}],
		windows: []
	};
}
function rejectErrorEnvelope$1(root) {
	if (root?.error != null || root?.status === false || root?.code !== void 0 && root.code !== 0 && root.code !== "0") throw new SourceError("parse", "Kimi response contains an API error");
}
/**
* `GET /coding/v1/usages` — Kimi Code subscription. The top-level `usage` is the
* weekly quota in legacy responses; `limits[]` carries rolling windows. Current
* official client reads ratio pools in `usages` (see docs/adapters.md).
*/
function parseKimiCodeUsage(payload) {
	const root = asRecord$9(payload);
	if (root === void 0) throw new SourceError("parse", "Kimi Code usage response is not a JSON object");
	rejectErrorEnvelope$1(root);
	const found = /* @__PURE__ */ new Map();
	const usages = asRecord$9(root.usages);
	for (const [field, id] of [
		["limit_5h", "5h"],
		["limit_7d", "7d"],
		["limit_month_total", "month"],
		["limit_month_code", "month-code"]
	]) {
		const pool = asRecord$9(usages?.[field]);
		const ratio = toFiniteNumber(pool?.used_ratio);
		if (ratio === void 0 || ratio < 0) continue;
		const usedPercent = clampPercent(Math.min(1, ratio) * 100);
		const resetsAt = normalizeResetAt(pool?.reset_time);
		found.set(id, resetsAt === void 0 ? {
			id,
			usedPercent
		} : {
			id,
			usedPercent,
			resetsAt
		});
	}
	const usage = asRecord$9(root.usage);
	if (usage !== void 0) {
		const usedPercent = percentFrom(usage);
		if (usedPercent !== null && !found.has("7d")) {
			const resetsAt = normalizeResetAt(usage.resetTime ?? usage.reset_at ?? usage.resetsAt);
			found.set("7d", resetsAt === void 0 ? {
				id: "7d",
				usedPercent
			} : {
				id: "7d",
				usedPercent,
				resetsAt
			});
		}
	}
	const limits = Array.isArray(root.limits) ? root.limits : [];
	for (const raw of limits) {
		const row = asRecord$9(raw);
		const detail = row === void 0 ? void 0 : asRecord$9(row.detail);
		if (detail === void 0) continue;
		const usedPercent = percentFrom(detail);
		if (usedPercent === null) continue;
		const id = windowIdFrom(asRecord$9(row?.window));
		if (id === void 0 || found.has(id)) continue;
		const resetsAt = normalizeResetAt(detail.resetTime ?? detail.reset_at ?? detail.resetsAt);
		found.set(id, resetsAt === void 0 ? {
			id,
			usedPercent
		} : {
			id,
			usedPercent,
			resetsAt
		});
	}
	if (found.size === 0) throw new SourceError("parse", "Kimi Code usage response contains no usable quota window");
	return {
		balances: [],
		windows: sortWindows$2(found.values())
	};
}
/**
* Kimi / Moonshot. One vendor, two very different readings: the pay-as-you-go
* wallet in API mode (`api.moonshot.cn`) and the Kimi Code subscription windows in
* coding-plan mode (`api.kimi.com`).
*/
const kimi = {
	id: "kimi",
	displayName: "Kimi / Moonshot",
	modes: ["api", "coding-plan"],
	credentialRefs(mode) {
		return mode === "coding-plan" ? [
			"KIMI_CODING_API_KEY",
			"KIMI_API_KEY",
			"MOONSHOT_API_KEY"
		] : [
			"MOONSHOT_API_KEY",
			"MOONSHOTAI_API_KEY",
			"MOONSHOTAI_CN_API_KEY",
			"KIMI_API_KEY"
		];
	},
	defaultBaseUrl(mode) {
		return mode === "coding-plan" ? KIMI_CODE_BASE_URL : MOONSHOT_BASE_URL;
	},
	request(input) {
		const codingPlan = input.mode === "coding-plan";
		const normalized = normalizeBaseUrl(input.baseUrl) ?? (codingPlan ? KIMI_CODE_BASE_URL : MOONSHOT_BASE_URL);
		const base = codingPlan ? normalized.replace(/\/coding$/i, "") : normalized;
		return {
			url: codingPlan ? `${base}/coding/v1/usages` : `${base}/v1/users/me/balance`,
			headers: {
				authorization: `Bearer ${input.apiKey}`,
				accept: "application/json",
				...codingPlan ? { "user-agent": KIMI_CLI_USER_AGENT } : {}
			},
			redirect: "error"
		};
	},
	/** China and Global keys are not interchangeable; try the sibling official host unless pinned. */
	fallbackRequests(input) {
		if (input.pinnedBaseUrl === true) return [];
		const codingPlan = input.mode === "coding-plan";
		const normalized = normalizeBaseUrl(input.baseUrl);
		if (normalized !== void 0) {
			const host = (() => {
				try {
					return new URL(normalized).hostname;
				} catch {
					return;
				}
			})();
			if (host === void 0 || !/(^|\.)(api\.kimi\.(com|ai)|api\.moonshot\.(cn|ai))$/i.test(host)) return [];
		}
		const base = normalized === void 0 ? codingPlan ? KIMI_CODE_BASE_URL : MOONSHOT_BASE_URL : codingPlan ? normalized.replace(/\/coding$/i, "") : normalized;
		const mirror = codingPlan ? base === KIMI_CODE_GLOBAL_BASE_URL ? KIMI_CODE_BASE_URL : KIMI_CODE_GLOBAL_BASE_URL : base === MOONSHOT_GLOBAL_BASE_URL ? MOONSHOT_BASE_URL : MOONSHOT_GLOBAL_BASE_URL;
		if (mirror === base) return [];
		return [kimi.request({
			...input,
			baseUrl: mirror
		})];
	},
	parse(payload, mode, input) {
		return mode === "coding-plan" ? parseKimiCodeUsage(payload) : parseMoonshotBalance(payload, input);
	}
};
// src/host/sources/minimax.ts
/**
* MiniMax's official CLI selects one usage endpoint from the resolved key:
* `sk-api-` keys read the pay-as-you-go wallet, every other key reads the
* M Plan / Token Plan windows. Probing both with one credential is never needed.
* https://platform.minimax.cn/docs/m-plan/usage-rules
* https://github.com/MiniMax-AI/cli/blob/main/src/client/endpoints.ts
*/
const CN_BASE_URL$1 = "https://api.minimax.cn";
const GLOBAL_BASE_URL$1 = "https://api.minimax.io";
const QUOTA_PATH$2 = "/backend/account/token_plan/remains_percent";
const LEGACY_QUOTA_PATH = "/v1/token_plan/remains";
const BALANCE_PATH$1 = "/account/query_balance";
const AUTH_CODES$1 = /* @__PURE__ */ new Set([
	1003,
	1004,
	1016
]);
const WINDOW_MAX_SECONDS = {
	"5h": 18e3,
	"7d": 604800
};
function asRecord$8(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function isPayAsYouGoKey(apiKey) {
	return apiKey.trim().startsWith("sk-api-");
}
function isMiniMaxHost(hostname) {
	return /(^|\.)(minimax\.(cn|io)|minimaxi\.com)$/i.test(hostname);
}
/**
* pi-ai's built-in routes declare `https://api.minimax.io/anthropic` and
* `https://api.minimaxi.com/anthropic`. MiniMax's account endpoints live at the
* region root, not under the Anthropic protocol prefix.
*/
function regionRoot(baseUrl) {
	const normalized = normalizeBaseUrl(baseUrl);
	if (normalized === void 0) return void 0;
	const withoutAnthropic = normalized.replace(/\/anthropic$/i, "");
	try {
		const url = new URL(withoutAnthropic);
		if (url.protocol !== "https:" && url.protocol !== "http:") return withoutAnthropic;
		if (url.hostname === "api.minimaxi.com" || url.hostname === "www.minimaxi.com") return CN_BASE_URL$1;
		if (/(^|\.)minimax\.io$/i.test(url.hostname)) return GLOBAL_BASE_URL$1;
		if (/(^|\.)minimax\.cn$/i.test(url.hostname)) return CN_BASE_URL$1;
	} catch {
		return withoutAnthropic;
	}
	return withoutAnthropic;
}
function regionCurrency(baseUrl) {
	try {
		return new URL(baseUrl ?? "").hostname.endsWith(".minimax.io") ? "USD" : "CNY";
	} catch {
		return "CNY";
	}
}
function requestsAt(root, apiKey) {
	const headers = {
		authorization: `Bearer ${apiKey}`,
		accept: "application/json"
	};
	if (isPayAsYouGoKey(apiKey)) return [{
		url: `${root}${BALANCE_PATH$1}`,
		headers,
		redirect: "error"
	}];
	return [{
		url: `${root}${QUOTA_PATH$2}`,
		headers,
		redirect: "error"
	}, {
		url: `${root}${LEGACY_QUOTA_PATH}`,
		headers,
		redirect: "error"
	}];
}
/** MiniMax percentages are already 0–100 (`"8%"`, `8`, `0.5` = 0.5%), never 0–1 ratios. */
function percentPoints(value) {
	const parsed = toFiniteNumber(typeof value === "string" ? value.trim().replace(/%$/, "").trim() : value);
	return parsed === void 0 || parsed < 0 ? void 0 : clampPercent(parsed);
}
/**
* Window end: an absolute `end_time` / `weekly_end_time` when present, else `now`
* plus `remains_time` / `weekly_remains_time`. Live payloads report milliseconds
* while older docs/clients use seconds, so a countdown larger than the window
* itself in seconds is read as milliseconds.
*/
function resetsAtOf(row, id, now) {
	const end = normalizeResetAt(row[id === "5h" ? "end_time" : "weekly_end_time"]);
	if (end !== void 0) return end;
	const remains = toFiniteNumber(row[id === "5h" ? "remains_time" : "weekly_remains_time"]);
	if (remains === void 0 || remains <= 0 || now === void 0 || !Number.isFinite(now)) return void 0;
	return Math.round(now + (remains > WINDOW_MAX_SECONDS[id] ? remains : remains * 1e3));
}
function windowFrom(row, prefix, id, now) {
	const status = toFiniteNumber(row[`${prefix}_status`]);
	if (status === 3) return void 0;
	const used = percentPoints(row[`${prefix}_used_percent`]);
	const remaining = percentPoints(row[`${prefix}_remaining_percent`]);
	let usedPercent = used ?? (remaining === void 0 ? void 0 : clampPercent(100 - remaining));
	if (usedPercent === void 0) {
		const total = toFiniteNumber(row[`${prefix}_total_count`]);
		const count = toFiniteNumber(row[`${prefix}_usage_count`]);
		if (total !== void 0 && total > 0 && count !== void 0 && count >= 0 && count <= total) usedPercent = clampPercent((total - count) / total * 100);
		else if (status === 2) usedPercent = 100;
	}
	if (usedPercent === void 0) return void 0;
	const resetsAt = resetsAtOf(row, id, now);
	return resetsAt === void 0 ? {
		id,
		usedPercent
	} : {
		id,
		usedPercent,
		resetsAt
	};
}
function rejectErrorEnvelope(root) {
	const baseResp = asRecord$8(root.base_resp);
	const code = toFiniteNumber(baseResp?.status_code);
	if (code !== void 0 && code !== 0) {
		const message = typeof baseResp?.status_msg === "string" && baseResp.status_msg.trim() !== "" ? baseResp.status_msg.trim() : `MiniMax error ${code}`;
		throw new SourceError(AUTH_CODES$1.has(code) ? "auth" : "http", message);
	}
	const error = asRecord$8(root.error);
	if (error !== void 0) {
		const errorCode = toFiniteNumber(error.code);
		const message = typeof error.message === "string" && error.message.trim() !== "" ? error.message.trim() : `MiniMax error ${errorCode ?? "unknown"}`;
		throw new SourceError(errorCode !== void 0 && AUTH_CODES$1.has(errorCode) ? "auth" : "http", message);
	}
}
function parseMiniMax(payload, input) {
	const root = asRecord$8(payload);
	if (root === void 0) throw new SourceError("parse", "MiniMax response is not a JSON object");
	rejectErrorEnvelope(root);
	const data = asRecord$8(root.data);
	const amount = toFiniteNumber(root.available_amount ?? data?.available_amount);
	if (amount !== void 0) {
		const rawCurrency = root.currency ?? data?.currency;
		return {
			balances: [{
				amount,
				currency: typeof rawCurrency === "string" && rawCurrency.trim() !== "" ? rawCurrency.trim().toUpperCase() : regionCurrency(input?.baseUrl)
			}],
			windows: []
		};
	}
	const remains = Array.isArray(root.model_remains) ? root.model_remains : Array.isArray(data?.model_remains) ? data.model_remains : void 0;
	if (remains !== void 0) {
		const rows = remains.map(asRecord$8).filter((row) => row !== void 0);
		const row = rows.find((candidate) => candidate.model_name === "general") ?? rows[0];
		if (row !== void 0) {
			const windows = [windowFrom(row, "current_interval", "5h", input?.now), windowFrom(row, "current_weekly", "7d", input?.now)].filter((window) => window !== void 0);
			if (windows.length > 0) return {
				balances: [],
				windows
			};
		}
	}
	throw new SourceError("parse", "MiniMax response contains no usable balance or quota window");
}
const minimax = {
	id: "minimax",
	displayName: "MiniMax",
	modes: ["coding-plan"],
	credentialRefs: () => ["MINIMAX_CN_API_KEY", "MINIMAX_API_KEY"],
	defaultBaseUrl: () => CN_BASE_URL$1,
	request(input) {
		return requestsAt(regionRoot(input.baseUrl) ?? CN_BASE_URL$1, input.apiKey)[0];
	},
	fallbackRequests(input) {
		const primaryRoot = regionRoot(input.baseUrl) ?? CN_BASE_URL$1;
		const requests = requestsAt(primaryRoot, input.apiKey);
		const sameOrigin = requests.slice(1);
		if (input.pinnedBaseUrl === true) return sameOrigin;
		const host = (() => {
			if (input.baseUrl === void 0 || input.baseUrl.trim() === "") return void 0;
			try {
				return new URL(input.baseUrl).hostname;
			} catch {
				return null;
			}
		})();
		if (host === null || host !== void 0 && !isMiniMaxHost(host)) return [];
		if (host !== void 0) return sameOrigin;
		const mirrorRoot = primaryRoot === GLOBAL_BASE_URL$1 ? CN_BASE_URL$1 : GLOBAL_BASE_URL$1;
		const seen = /* @__PURE__ */ new Set([requests[0].url]);
		return [...sameOrigin, ...requestsAt(mirrorRoot, input.apiKey)].filter((request) => {
			if (seen.has(request.url)) return false;
			seen.add(request.url);
			return true;
		});
	},
	parse(payload, _mode, input) {
		return parseMiniMax(payload, input);
	}
};
// src/host/sources/opencode.ts
const DEFAULT_BASE_URL$1 = "https://opencode.ai";
const QUOTA_PATH$1 = "/zen/go/v1/usage";
/**
* Cloudflare fronts opencode.ai and answers a non-browser agent with error 1010
* (a flat 403), so the quota request has to present a real Chrome user agent.
*/
const BROWSER_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
/**
* The quota endpoint lives under `/zen/go/v1`. A provider profile declares its
* `baseURL` as the *API* base (`https://opencode.ai/zen/go/v1`), the settings page can
* pin that same string, and a user can paste the documented URL in full — so the base
* can arrive already carrying any suffix of our own path. `normalizeBaseUrl` has
* already dropped a trailing `/vN`; drop whatever of `/zen/go`, `/vN` and `/usage`
* remains, or the path would be appended to itself.
*/
function endpointOrigin(value) {
	return (normalizeBaseUrl(value) ?? DEFAULT_BASE_URL$1).replace(/\/zen\/go(?:\/v\d+)?(?:\/usage)?$/i, "");
}
function asRecord$7(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/**
* The Go plan names its windows by cadence. `rolling` is the 5-hour window,
* `weekly` the 7-day one, and `monthly` the 30-day one — the same canonical ids
* the status line already orders and localises.
*/
const WINDOW_IDS = [
	["rolling", "5h"],
	["weekly", "7d"],
	["monthly", "30d"]
];
function parseUsage(payload) {
	const root = asRecord$7(payload);
	if (root === void 0) throw new SourceError("parse", "OpenCode usage response is not a JSON object");
	const usage = asRecord$7(root.usage) ?? asRecord$7(asRecord$7(root.data)?.usage);
	if (usage === void 0) throw new SourceError("parse", "OpenCode usage response carries no usage windows");
	const windows = [];
	for (const [key, id] of WINDOW_IDS) {
		const entry = asRecord$7(usage[key]);
		if (entry === void 0) continue;
		const percent = toFiniteNumber(entry.percent);
		if (percent === void 0) continue;
		const usedPercent = clampPercent(percent);
		const resetsAt = normalizeResetAt(entry.resetsAt);
		windows.push(resetsAt === void 0 ? {
			id,
			usedPercent
		} : {
			id,
			usedPercent,
			resetsAt
		});
	}
	if (windows.length === 0) throw new SourceError("parse", "OpenCode usage response contains no usable quota window");
	return {
		balances: [],
		windows
	};
}
const opencode = {
	id: "opencode",
	displayName: "OpenCode Zen Go",
	modes: ["coding-plan"],
	credentialRefs: () => ["OPENCODE_GO_API_KEY", "OPENCODE_API_KEY"],
	defaultBaseUrl: () => DEFAULT_BASE_URL$1,
	request(input) {
		return {
			url: `${endpointOrigin(input.baseUrl)}${QUOTA_PATH$1}`,
			headers: {
				authorization: `Bearer ${input.apiKey}`,
				accept: "application/json",
				"user-agent": BROWSER_USER_AGENT
			}
		};
	},
	parse(payload, _mode) {
		return parseUsage(payload);
	}
};
// src/shared/period.ts
/** UTC calendar-month start, independent of the Host/Client local time zone. */
function utcMonthStart(now) {
	const date = new Date(now);
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}
// src/host/sources/openai.ts
const BASE_URL = "https://api.openai.com";
const DAY = 86400;
const MAX_PAGES = 64;
function period(input) {
	const now = input?.now;
	if (input?.mode !== "admin" || typeof now !== "number" || !Number.isFinite(now) || now < 0 || !Number.isFinite(new Date(now).getTime())) throw new SourceError("config", "OpenAI organization costs require admin mode and a reporting instant");
	const monthStart = utcMonthStart(now);
	const date = new Date(monthStart);
	const monthEnd = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
	if (!Number.isFinite(monthEnd)) throw new SourceError("config", "Invalid OpenAI reporting month");
	return {
		monthStart,
		monthEnd,
		start: monthStart / 1e3,
		end: Math.floor(now / 1e3)
	};
}
function invalid() {
	throw new SourceError("parse", "Invalid OpenAI organization costs response");
}
function object(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) invalid();
	return value;
}
/** Daily buckets may end at the captured instant or the next UTC midnight. */
function amountOf(data, range, seen) {
	let total = 0;
	let count = 0;
	for (const raw of data) {
		const bucket = object(raw);
		const start = bucket.start_time;
		const end = bucket.end_time;
		if (bucket.object !== "bucket" || typeof start !== "number" || typeof end !== "number" || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start % DAY !== 0 || start < range.start || start >= range.end || end <= start || end > start + DAY || end !== start + DAY && end !== range.end || end > range.monthEnd / 1e3 || seen.has(start) || !Array.isArray(bucket.results)) invalid();
		seen.add(start);
		for (const rawRow of bucket.results) {
			const row = object(rawRow);
			if (row.object !== "organization.costs.result") invalid();
			const amount = object(row.amount);
			if (typeof amount.value !== "number" || !Number.isFinite(amount.value) || amount.currency !== "USD" && amount.currency !== "usd") invalid();
			total += amount.value;
			count += 1;
			if (!Number.isFinite(total)) invalid();
		}
	}
	return count === 0 ? null : total;
}
function page(payload) {
	const root = object(payload);
	if (root.object !== "page" || !Array.isArray(root.data) || typeof root.has_more !== "boolean") invalid();
	const next = root.next_page;
	if (root.has_more ? typeof next !== "string" || next.length === 0 : next !== null) invalid();
	return {
		data: root.data,
		has_more: root.has_more,
		next_page: next
	};
}
const openai = {
	id: "openai",
	displayName: "OpenAI",
	modes: ["admin"],
	credentialRefs: () => [],
	defaultBaseUrl: () => BASE_URL,
	request(input) {
		const range = period(input);
		if (range.end <= range.start) throw new SourceError("config", "OpenAI reporting interval is empty");
		const url = new URL("/v1/organization/costs", BASE_URL);
		url.searchParams.set("start_time", String(range.start));
		url.searchParams.set("bucket_width", "1d");
		url.searchParams.set("limit", "31");
		return {
			url: url.href,
			headers: {
				authorization: `Bearer ${input.apiKey}`,
				accept: "application/json"
			},
			redirect: "error"
		};
	},
	parse(payload, mode, input) {
		if (mode !== "admin") throw new SourceError("config", "OpenAI organization costs require admin mode");
		const range = period(input);
		const complete = page(payload);
		if (complete.has_more) invalid();
		return {
			balances: [],
			windows: [],
			currentMonthSpend: {
				amount: amountOf(complete.data, range, /* @__PURE__ */ new Set()),
				currency: "USD",
				scope: "organization",
				monthStart: range.monthStart,
				monthEnd: range.monthEnd
			}
		};
	}
};
function active(signal) {
	if (signal?.aborted === true) throw new SourceError("network", "OpenAI organization costs request aborted");
}
/** One bounded, atomic organization-costs read; no generic pagination protocol. */
async function readOpenAICosts(input, fetchPage, signal) {
	try {
		active(signal);
		const captured = { ...input };
		const range = period(captured);
		const complete = {
			object: "page",
			data: [],
			has_more: false,
			next_page: null
		};
		if (range.end > range.start) {
			const first = openai.request(captured);
			const cursors = /* @__PURE__ */ new Set();
			const buckets = /* @__PURE__ */ new Set();
			let request = first;
			for (let index = 0;; index += 1) {
				active(signal);
				const payload = await fetchPage(request);
				active(signal);
				const current = page(payload);
				amountOf(current.data, range, buckets);
				complete.data.push(...current.data);
				if (!current.has_more) break;
				const cursor = current.next_page;
				if (index + 1 >= MAX_PAGES || cursors.has(cursor)) invalid();
				cursors.add(cursor);
				const url = new URL(first.url);
				url.searchParams.set("page", cursor);
				request = {
					...first,
					url: url.href
				};
			}
		}
		active(signal);
		const reading = openai.parse(complete, "admin", captured);
		active(signal);
		return reading;
	} catch (error) {
		throw new SourceError(error instanceof SourceError ? error.kind : "network", "OpenAI organization costs request failed");
	}
}
// src/host/sources/routerhub.ts
/**
* RouterHub's documented read-only wallet endpoint:
* https://routerhub.si/docs#reseller-balance
* `GET /v1/balance` -> `{ "currency": "USD", "available_cents": 1367 }`
* `available_cents` is the wallet's spendable balance in whole cents.
*/
const DEFAULT_BASE_URL = "https://routerhub.si";
const BALANCE_PATH = "/v1/balance";
function asRecord$6(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function parseRouterHubBalance(payload) {
	const root = asRecord$6(payload);
	if (root === void 0) throw new SourceError("parse", "RouterHub balance response is not a JSON object");
	const error = asRecord$6(root.error);
	if (error !== void 0) {
		const code = typeof error.code === "string" ? error.code : "";
		const message = typeof error.message === "string" && error.message.trim() !== "" ? error.message.trim() : `RouterHub error ${code || "unknown"}`;
		throw new SourceError(code === "unauthorized" || code === "invalid_api_key" ? "auth" : "http", message);
	}
	const cents = toFiniteNumber(root.available_cents);
	if (cents === void 0 || cents < 0) throw new SourceError("parse", "RouterHub balance response contains no usable available_cents");
	const currency = typeof root.currency === "string" && root.currency.trim() !== "" ? root.currency.trim().toUpperCase() : "USD";
	return {
		balances: [{
			amount: cents / 100,
			currency
		}],
		windows: []
	};
}
const routerhub = {
	id: "routerhub",
	displayName: "RouterHub",
	modes: ["api"],
	credentialRefs: () => ["ROUTERHUB_API_KEY"],
	defaultBaseUrl: () => DEFAULT_BASE_URL,
	request(input) {
		return {
			url: `${normalizeBaseUrl(input.baseUrl) ?? DEFAULT_BASE_URL}${BALANCE_PATH}`,
			headers: {
				authorization: `Bearer ${input.apiKey}`,
				accept: "application/json"
			},
			redirect: "error"
		};
	},
	parse(payload, _mode) {
		return parseRouterHubBalance(payload);
	}
};
// src/host/sources/sub2api.ts
const USAGE_PATH = "/v1/usage";
const DEFAULT_CURRENCY = "USD";
const WINDOW_RANK$1 = {
	"5h": 0,
	"1d": 1,
	"7d": 2,
	"30d": 3
};
/** Subscription window name -> our canonical id. */
const SUBSCRIPTION_WINDOWS = [
	{
		prefix: "daily",
		id: "1d"
	},
	{
		prefix: "weekly",
		id: "7d"
	},
	{
		prefix: "monthly",
		id: "30d"
	}
];
function asRecord$5(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function currencyOf(value) {
	if (typeof value !== "string") return DEFAULT_CURRENCY;
	const trimmed = value.trim().toUpperCase();
	return trimmed === "" ? DEFAULT_CURRENCY : trimmed;
}
/** `window: "5h" | "1d" | "7d"` as sent by Sub2API; unknown names are kept as-is. */
function rateWindowId(raw) {
	if (typeof raw !== "string") return void 0;
	const key = raw.trim().toLowerCase();
	if (key === "") return void 0;
	if (key === "5h") return "5h";
	if (key === "1d" || key === "24h") return "1d";
	if (key === "7d" || key === "168h") return "7d";
	if (key === "30d" || key === "1mo") return "30d";
	return /^[a-z0-9.]+$/.test(key) ? key : void 0;
}
function sortWindows$1(windows) {
	return [...windows].sort((a, b) => (WINDOW_RANK$1[a.id] ?? 99) - (WINDOW_RANK$1[b.id] ?? 99));
}
function percentFromPair(used, limit) {
	const cap = toFiniteNumber(limit);
	const spent = toFiniteNumber(used);
	if (cap === void 0 || cap <= 0 || spent === void 0) return null;
	return clampPercent(spent / cap * 100);
}
/**
* Sub2API is a self-hosted gateway that redistributes subscription quota as its own
* `sk-` keys. `GET /v1/usage` is the only endpoint an API key can read, it is
* undocumented and its field names have drifted between frontend and backend, so
* every field here is optional and unknown shapes degrade instead of throwing.
*/
const sub2api = {
	id: "sub2api",
	displayName: "Sub2API",
	modes: ["api", "coding-plan"],
	requiresBaseUrl: true,
	credentialRefs: () => ["SUB2API_API_KEY"],
	/** Self-hosted: there is no sensible default endpoint. */
	defaultBaseUrl: () => void 0,
	request(input) {
		const base = normalizeBaseUrl(input.baseUrl);
		if (base === void 0) throw new SourceError("config", "Sub2API requires the base URL of your own instance");
		return {
			url: `${base}${USAGE_PATH}`,
			headers: {
				authorization: `Bearer ${input.apiKey}`,
				accept: "application/json"
			}
		};
	},
	parse(payload, _mode) {
		const root = asRecord$5(payload);
		if (root === void 0) throw new SourceError("parse", "Sub2API usage response is not a JSON object");
		const balances = [];
		const windows = /* @__PURE__ */ new Map();
		const quota = asRecord$5(root.quota);
		const quotaRemaining = quota === void 0 ? void 0 : toFiniteNumber(quota.remaining);
		const quotaLimit = quota === void 0 ? void 0 : toFiniteNumber(quota.limit);
		if (quotaRemaining !== void 0 && quotaRemaining >= 0 && quotaLimit !== void 0 && quotaLimit > 0) balances.push({
			amount: quotaRemaining,
			currency: currencyOf(quota?.unit ?? root.unit)
		});
		else {
			const wallet = toFiniteNumber(root.balance);
			if (wallet !== void 0 && wallet >= 0) balances.push({
				amount: wallet,
				currency: currencyOf(root.unit)
			});
		}
		const rateLimits = Array.isArray(root.rate_limits) ? root.rate_limits : [];
		for (const raw of rateLimits) {
			const entry = asRecord$5(raw);
			if (entry === void 0) continue;
			const id = rateWindowId(entry.window);
			if (id === void 0 || windows.has(id)) continue;
			const usedPercent = percentFromPair(entry.used, entry.limit);
			if (usedPercent === null) continue;
			const resetsAt = normalizeResetAt(entry.reset_at ?? entry.resetAt);
			windows.set(id, resetsAt === void 0 ? {
				id,
				usedPercent
			} : {
				id,
				usedPercent,
				resetsAt
			});
		}
		const subscription = asRecord$5(root.subscription);
		if (subscription !== void 0) for (const { prefix, id } of SUBSCRIPTION_WINDOWS) {
			if (windows.has(id)) continue;
			const usedPercent = percentFromPair(subscription[`${prefix}_usage_usd`], subscription[`${prefix}_limit_usd`]);
			if (usedPercent === null) continue;
			windows.set(id, {
				id,
				usedPercent
			});
		}
		const sorted = sortWindows$1(windows.values());
		if (balances.length === 0 && sorted.length === 0) throw new SourceError("parse", "Sub2API usage response carries neither balance nor quota window");
		return {
			balances,
			windows: sorted
		};
	}
};
// src/host/sources/volcengine.ts
/**
* Volcengine (火山引擎) account balance, read from the Billing OpenAPI.
*
* This vendor is the odd one out among our sources: it authenticates with a
* signed **Access Key / Secret Key pair**, not a bearer token, because its
* OpenAPI predates the token convention the model vendors use. The pair is
* declared as `credentialRefs` + `secretRefs` so the generic credential
* pipeline resolves both halves.
*
* The API key that Ark inference uses (`VOLCES_API_KEY`) cannot read a balance —
* it is scoped to model calls. A balance read needs the AK/SK from the console's
* 「访问控制 → 密钥管理」.
*
* Signing is Volcengine's V4 (an AWS-SigV4-shaped scheme), verified against the
* documented request shape for `QueryBalanceAcct`:
*
*   GET https://billing.volcengineapi.com/?Action=QueryBalanceAcct&Version=2022-01-01
*   -> Result.{AvailableBalance, CashBalance, ArrearsBalance, FreezeAmount, Currency}
*
* Two details are easy to get wrong and both are load-bearing: the signed header
* set for a GET omits `content-type` (there is no body), and the canonical query
* must be sorted by key and RFC 3986 encoded — the exact string used for signing
* is the one sent on the wire.
*/
const HOST = "billing.volcengineapi.com";
const SERVICE = "billing";
const REGION = "cn-north-1";
const VERSION = "2022-01-01";
const ACTION = "QueryBalanceAcct";
/** A GET carries no body, so `content-type` is not part of the signature. */
const SIGNED_HEADERS = "host;x-content-sha256;x-date";
function hmacSha256(key, data) {
	return createHmac("sha256", key).update(data, "utf8").digest();
}
function sha256Hex(data) {
	return createHash("sha256").update(data, "utf8").digest("hex");
}
/** RFC 3986 unreserved-only percent encoding over UTF-8 bytes. Exported for direct vector tests. */
function uriEncode(input) {
	let out = "";
	for (const byte of Buffer.from(input, "utf8")) out += byte >= 65 && byte <= 90 || byte >= 97 && byte <= 122 || byte >= 48 && byte <= 57 || byte === 45 || byte === 95 || byte === 46 || byte === 126 ? String.fromCharCode(byte) : `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
	return out;
}
/** `2026-11-20T13:31:54.000Z` -> `20261120T133154Z` */
function xDateOf(now) {
	return `${new Date(now).toISOString().replace(/[:-]/g, "").slice(0, 15)}Z`;
}
/**
* Build the signed GET for `QueryBalanceAcct`.
*
* `now` is injected rather than read from the clock so tests pin the signature
* output; the request would otherwise differ on every run.
*/
function signBalanceRequest(accessKey, secretKey, now) {
	const xDate = xDateOf(now);
	const shortDate = xDate.slice(0, 8);
	const payloadHash = sha256Hex("");
	const query = [["Action", ACTION], ["Version", VERSION]].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${uriEncode(key)}=${uriEncode(value)}`).join("&");
	const canonicalRequest = [
		"GET",
		"/",
		query,
		`host:${HOST}\nx-content-sha256:${payloadHash}\nx-date:${xDate}\n`,
		SIGNED_HEADERS,
		payloadHash
	].join("\n");
	const credentialScope = `${shortDate}/${REGION}/${SERVICE}/request`;
	const stringToSign = [
		"HMAC-SHA256",
		xDate,
		credentialScope,
		sha256Hex(canonicalRequest)
	].join("\n");
	const signature = hmacSha256(hmacSha256(hmacSha256(hmacSha256(hmacSha256(Buffer.from(secretKey, "utf8"), shortDate), REGION), SERVICE), "request"), stringToSign).toString("hex");
	return {
		query,
		headers: {
			host: HOST,
			"x-date": xDate,
			"x-content-sha256": payloadHash,
			authorization: `HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${SIGNED_HEADERS}, Signature=${signature}`
		}
	};
}
function asRecord$4(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** Error codes that mean "this AK/SK pair is wrong", not "the endpoint failed". */
const AUTH_CODES = /auth|signature|accessdenied|forbidden|credential|accesskey|skewed|expired/i;
const volcengine = {
	id: "volcengine",
	displayName: "Volcengine 火山引擎",
	modes: ["api"],
	/** The Access Key is the primary half; the Secret Key arrives via `secretRefs`. */
	credentialRefs: () => ["VOLC_ACCESS_KEY"],
	secretRefs: () => ["VOLC_SECRET_KEY"],
	defaultBaseUrl: () => `https://${HOST}`,
	/** Signing is bound to the official billing host; user `baseUrl` is ignored. */
	fixedBaseUrl: true,
	request(input) {
		const accessKey = input.apiKey.trim();
		const secretKey = (input.secret ?? "").trim();
		if (accessKey === "" || secretKey === "") throw new SourceError("config", "volcengine needs an Access Key and Secret Key pair (VOLC_ACCESS_KEY / VOLC_SECRET_KEY)");
		const signed = signBalanceRequest(accessKey, secretKey, input.now ?? Date.now());
		return {
			url: `https://${HOST}/?${signed.query}`,
			headers: signed.headers,
			redirect: "error"
		};
	},
	parse(payload, _mode) {
		const root = asRecord$4(payload);
		if (root === void 0) throw new SourceError("parse", "volcengine balance response is not a JSON object");
		const envelope = asRecord$4(asRecord$4(root.ResponseMetadata)?.Error);
		const rawCode = envelope?.Code;
		if (envelope !== void 0 && typeof rawCode === "string" && rawCode.trim() !== "") {
			const code = /^[A-Za-z0-9._-]{1,64}$/.test(rawCode.trim()) ? rawCode.trim() : "Error";
			throw new SourceError(AUTH_CODES.test(code) ? "auth" : "http", `volcengine ${code}`);
		}
		const result = asRecord$4(root.Result) ?? root;
		const available = toFiniteNumber(result.AvailableBalance);
		const cash = toFiniteNumber(result.CashBalance);
		const amount = available ?? cash;
		if (amount === void 0) throw new SourceError("parse", "volcengine balance response contains no Result.AvailableBalance");
		const balance = {
			amount,
			currency: typeof result.Currency === "string" && result.Currency.trim() !== "" ? result.Currency.trim() : "CNY"
		};
		if (cash !== void 0 && cash !== amount) balance.toppedUp = cash;
		return {
			balances: [balance],
			windows: []
		};
	}
};
// src/host/sources/zai.ts
/**
* GLM coding plans are regional and the key only works on its own region's host:
* a China key answers `身份验证失败` on the global host and vice versa, with HTTP
* 200 rather than a redirect. China is the primary because that is where the
* coding plan is sold; the global host is the mirror.
*/
const CN_BASE_URL = "https://open.bigmodel.cn";
const GLOBAL_BASE_URL = "https://api.z.ai";
const QUOTA_PATH = "/api/monitor/usage/quota/limit";
/** Display order for the windows we know; anything else keeps its insertion order after these. */
const WINDOW_RANK = {
	"5h": 0,
	"1d": 1,
	"7d": 2
};
/** Provider window names -> our canonical ids. Unknown names are kept verbatim. */
function canonicalWindowId(raw) {
	const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
	if (/^(five_?hour|fivehour|rolling|5h)$/.test(key)) return "5h";
	if (/^(weekly|week|seven_?day|sevenday|7d)$/.test(key)) return "7d";
	if (/^(daily|day|1d)$/.test(key)) return "1d";
	if (/^month(ly)?$/.test(key)) return "30d";
	return key;
}
function asRecord$3(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** Percentage of one `limits[]` entry: explicit `percentage` first, else currentValue/usage. */
function percentOfLimit(limit) {
	const explicit = toFiniteNumber(limit.percentage);
	if (explicit !== void 0) return clampPercent(explicit);
	const usage = toFiniteNumber(limit.usage);
	const current = toFiniteNumber(limit.currentValue);
	if (usage !== void 0 && usage > 0 && current !== void 0) return clampPercent(current / usage * 100);
	return null;
}
/** The 2026-08 monitor endpoint: `data.limits[]`, mapped by unit (3 = hours, 6 = weeks). */
function parseLimits(data) {
	const body = asRecord$3(data.data);
	const limits = body === void 0 ? void 0 : body.limits;
	if (!Array.isArray(limits)) return void 0;
	const found = /* @__PURE__ */ new Map();
	const unassigned = [];
	for (const raw of limits) {
		const limit = asRecord$3(raw);
		if (limit === void 0) continue;
		if (limit.type !== "TOKENS_LIMIT" && limit.type !== "CREDIT_LIMIT") continue;
		const usedPercent = percentOfLimit(limit);
		if (usedPercent === null) continue;
		const resetsAt = normalizeResetAt(limit.nextResetTime);
		const window = resetsAt === void 0 ? {
			id: "",
			usedPercent
		} : {
			id: "",
			usedPercent,
			resetsAt
		};
		const unit = toFiniteNumber(limit.unit);
		if (unit === 3) {
			if (!found.has("5h")) found.set("5h", {
				...window,
				id: "5h"
			});
		} else if (unit === 6) {
			if (!found.has("7d")) found.set("7d", {
				...window,
				id: "7d"
			});
		} else if (unit === void 0) unassigned.push({
			usedPercent,
			...resetsAt === void 0 ? {} : { resetsAt },
			resetMs: resetsAt ?? 0
		});
	}
	unassigned.sort((a, b) => a.resetMs - b.resetMs);
	for (const item of unassigned) {
		const id = found.has("5h") ? found.has("7d") ? void 0 : "7d" : "5h";
		if (id === void 0) break;
		found.set(id, {
			id,
			usedPercent: item.usedPercent,
			...item.resetsAt === void 0 ? {} : { resetsAt: item.resetsAt }
		});
	}
	return found.size > 0 ? sortWindows(found.values()) : void 0;
}
/** The legacy billing endpoint: `plans[]`, where the reset span decides 5h vs weekly. */
function parsePlans(data) {
	if (!Array.isArray(data.plans)) return void 0;
	const found = /* @__PURE__ */ new Map();
	for (const raw of data.plans) {
		const plan = asRecord$3(raw);
		if (plan === void 0) continue;
		const total = toFiniteNumber(plan.total_units);
		const used = toFiniteNumber(plan.used_units);
		const usedPercent = total !== void 0 && total > 0 && used !== void 0 ? clampPercent(used / total * 100) : normalizePercent(plan.utilization ?? plan.percent ?? plan.used_percentage);
		if (usedPercent === null) continue;
		const resetsAt = normalizeResetAt(plan.period_end);
		const spanMs = resetsAt === void 0 ? NaN : resetsAt - Date.now();
		const id = Number.isFinite(spanMs) && spanMs > 864e5 ? "7d" : "5h";
		found.set(id, resetsAt === void 0 ? {
			id,
			usedPercent
		} : {
			id,
			usedPercent,
			resetsAt
		});
	}
	return found.size > 0 ? sortWindows(found.values()) : void 0;
}
/** A flat `{ five_hour: { utilization, resets_at }, ... }` object (Anthropic-like). */
function parseFlatWindows(data) {
	const found = /* @__PURE__ */ new Map();
	for (const [name, raw] of Object.entries(data)) {
		if (name === "plans" || name === "data") continue;
		const entry = asRecord$3(raw);
		if (entry === void 0) continue;
		const usedPercent = normalizePercent(entry.utilization ?? entry.percent ?? entry.used_percentage);
		if (usedPercent === null) continue;
		const id = canonicalWindowId(name);
		if (found.has(id)) continue;
		const resetsAt = normalizeResetAt(entry.resets_at ?? entry.reset_at ?? entry.resetsAt);
		found.set(id, resetsAt === void 0 ? {
			id,
			usedPercent
		} : {
			id,
			usedPercent,
			resetsAt
		});
	}
	return found.size > 0 ? sortWindows(found.values()) : void 0;
}
/** Recognise the error envelopes these endpoints return with HTTP 200. */
function errorEnvelope(root) {
	const nested = asRecord$3(root.error);
	const rawCode = toFiniteNumber(root.code) ?? toFiniteNumber(nested?.code);
	const rawMessage = typeof root.msg === "string" && root.msg || typeof root.message === "string" && root.message || typeof nested?.message === "string" && nested.message || "";
	if (!(root.success === false || nested !== void 0)) return void 0;
	const message = rawMessage.trim() === "" ? `error ${rawCode ?? "unknown"}` : rawMessage.trim();
	return {
		kind: rawCode === 1e3 ? "auth" : "http",
		message
	};
}
function sortWindows(windows) {
	return [...windows].sort((a, b) => (WINDOW_RANK[a.id] ?? 99) - (WINDOW_RANK[b.id] ?? 99));
}
/**
* z.ai / Zhipu GLM coding plan. The monitor endpoint is the only documented-free
* source of the rolling 5h and weekly windows; the legacy and flat shapes are kept
* as fallbacks because the endpoint is community-reverse-engineered and has already
* changed shape once.
*/
function quotaRequest(base, apiKey) {
	return {
		url: `${base}${QUOTA_PATH}`,
		headers: {
			authorization: `Bearer ${apiKey}`,
			accept: "application/json"
		}
	};
}
// src/host/sources/index.ts
/** Every data source shipped in v1, in the order the settings page lists them. */
const ALL_SOURCES = [
	deepseek,
	{
		id: "zai",
		displayName: "z.ai / GLM",
		modes: ["coding-plan"],
		credentialRefs: () => [
			"ZAI_API_KEY",
			"GLM_API_KEY",
			"ZHIPU_API_KEY"
		],
		defaultBaseUrl: () => CN_BASE_URL,
		request(input) {
			return quotaRequest(normalizeBaseUrl(input.baseUrl) ?? CN_BASE_URL, input.apiKey);
		},
		/**
		* Try the other region unless the user pinned an endpoint themselves: a declared
		* host is a strong hint, but a wrong region guess is exactly what the mirror is
		* there to survive.
		*/
		fallbackRequests(input) {
			if (input.pinnedBaseUrl === true) return [];
			return [quotaRequest((normalizeBaseUrl(input.baseUrl) ?? CN_BASE_URL) === GLOBAL_BASE_URL ? CN_BASE_URL : GLOBAL_BASE_URL, input.apiKey)];
		},
		parse(payload, _mode) {
			const root = asRecord$3(payload);
			if (root === void 0) throw new SourceError("parse", "z.ai quota response is not a JSON object");
			const failure = errorEnvelope(root);
			if (failure !== void 0) throw new SourceError(failure.kind, failure.message);
			const windows = parseLimits(root) ?? parsePlans(root) ?? parseFlatWindows(root);
			if (windows === void 0 || windows.length === 0) throw new SourceError("parse", "z.ai quota response contains no usable 5h/7d window");
			return {
				balances: [],
				windows
			};
		}
	},
	kimi,
	minimax,
	routerhub,
	opencode,
	sub2api,
	openai,
	volcengine
];
function findSource(id) {
	return ALL_SOURCES.find((source) => source.id === id);
}
// src/shared/display.ts
const OPENAI_BILLING_URL = "https://platform.openai.com/settings/organization/billing/overview";
// src/host/catalog.ts
/** Flatten the adapters into plain JSON, because this crosses the RPC boundary. */
function toSourceCatalog(sources = ALL_SOURCES) {
	const catalog = sources.map((source) => {
		const defaultBaseUrl = {};
		const credentialRefs = {};
		const secretCredentialRefs = {};
		for (const mode of source.modes) {
			const base = source.defaultBaseUrl(mode);
			if (base !== void 0) defaultBaseUrl[mode] = base;
			credentialRefs[mode] = [...source.credentialRefs(mode)];
			const secretRefs = source.secretRefs?.(mode);
			if (secretRefs !== void 0 && secretRefs.length > 0) secretCredentialRefs[mode] = [...secretRefs];
		}
		const entry = {
			id: source.id,
			displayName: source.displayName,
			modes: [...source.modes],
			requiresBaseUrl: source.requiresBaseUrl === true,
			defaultBaseUrl,
			credentialRefs
		};
		if (source.fixedBaseUrl === true) entry.fixedBaseUrl = true;
		if (Object.keys(secretCredentialRefs).length > 0) entry.secretCredentialRefs = secretCredentialRefs;
		if (source.id === "openai") entry.unavailable = {
			reason: "openai-public-api",
			billingUrl: OPENAI_BILLING_URL
		};
		return entry;
	});
	if (!catalog.some((entry) => entry.id === "openai")) catalog.push({
		id: "openai",
		displayName: "OpenAI",
		modes: [],
		requiresBaseUrl: false,
		defaultBaseUrl: {},
		credentialRefs: {},
		unavailable: {
			reason: "openai-public-api",
			billingUrl: OPENAI_BILLING_URL
		}
	});
	return catalog;
}
// src/host/credential-fallback.ts
/** Extract one ref from the `refs:` block of a credentials document. */
function refFromCredentialsDocument(text, ref) {
	const lines = text.split(/\r?\n/);
	let inRefs = false;
	for (const line of lines) {
		if (/^[A-Za-z_][A-Za-z0-9_]*:/.test(line)) {
			inRefs = line.startsWith("refs:");
			continue;
		}
		if (!inRefs) continue;
		const match = /^\s+([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line);
		if (match === null || match[1] !== ref) continue;
		const raw = (match[2] ?? "").trim();
		if (raw === "" || raw === "null" || raw === "~") return void 0;
		const unquoted = /^(['"])(.*)\1$/.exec(raw);
		return unquoted === null ? raw : unquoted[2] ?? "";
	}
}
function defaultCredentialsPath() {
	const home = process.env.DSH_HOME;
	const root = home !== void 0 && home.trim() !== "" ? home : join(homedir(), ".dsh");
	return join(root, ".credentials.yaml");
}
/**
* Wrap the platform lookup with the direct fallbacks. The platform answer always
* wins; the fallbacks only run when it reports "not configured".
*/
function withCredentialFallback(platform, deps = {}) {
	const environment = deps.environment ?? process.env;
	const path = deps.credentialsPath ?? defaultCredentialsPath();
	const fromEnvironment = (ref) => {
		const value = environment[ref];
		return typeof value === "string" && value.trim() !== "" ? {
			value,
			source: "env (direct)"
		} : void 0;
	};
	const fromFile = (ref) => {
		try {
			const value = refFromCredentialsDocument(readFileSync(path, "utf8"), ref);
			return value === void 0 ? void 0 : {
				value,
				source: "file (direct)"
			};
		} catch {
			return;
		}
	};
	return {
		resolve: async (ref) => {
			const platformValue = await platform.resolve(ref);
			if (platformValue !== void 0) return platformValue;
			return fromEnvironment(ref) ?? fromFile(ref);
		},
		describe: async (ref) => {
			const described = await platform.describe(ref);
			if (described.configured) return described;
			const fallback = fromEnvironment(ref) ?? fromFile(ref);
			if (fallback === void 0) return described;
			return {
				configured: true,
				source: fallback.source,
				writable: false
			};
		}
	};
}
// src/host/credentials.ts
function clean(ref) {
	if (ref === void 0) return void 0;
	const trimmed = ref.trim();
	return trimmed === "" ? void 0 : trimmed;
}
/**
* The refs to probe for one source+mode, most specific first: the user's explicit
* override, then refs derived from the provider's own configuration, then the
* source's built-in candidates.
*/
function orderedCredentialRefs(source, mode, options = {}) {
	if (mode === "admin") {
		const ref = clean(options.overrideRef);
		return ref === void 0 ? [] : [ref];
	}
	const ordered = [];
	const signed = (source.secretRefs?.(mode)?.length ?? 0) > 0;
	for (const candidate of [
		clean(options.overrideRef),
		...signed ? [] : options.preferredRefs ?? [],
		...!signed && options.allowDefaultRefs === false ? [] : source.credentialRefs(mode)
	]) {
		const ref = clean(candidate);
		if (ref === void 0 || ordered.includes(ref)) continue;
		ordered.push(ref);
	}
	return ordered;
}
/** Ordered Secret Key refs for a signed pair: explicit override first, then the source's `secretRefs`. */
function orderedSecretRefs(source, mode, overrideRef) {
	const base = source.secretRefs?.(mode);
	if (base === void 0 || base.length === 0) return [];
	const ordered = [];
	for (const candidate of [clean(overrideRef), ...base]) {
		const ref = clean(candidate);
		if (ref === void 0 || ordered.includes(ref)) continue;
		ordered.push(ref);
	}
	return ordered;
}
/** The first candidate that resolves to a non-blank secret wins. */
async function resolveApiKey(source, mode, options, lookup) {
	if (mode === "admin") {
		for (const ref of orderedCredentialRefs(source, mode, options)) {
			const resolved = await lookup.resolve(ref);
			if (resolved === void 0 || resolved.value.trim() === "") continue;
			return {
				apiKey: resolved.value,
				ref,
				origin: resolved.source
			};
		}
		return;
	}
	const ownerRefs = orderedCredentialRefs(source, mode, {
		...options,
		allowDefaultRefs: false
	});
	for (const ref of ownerRefs) {
		const resolved = await lookup.resolve(ref);
		if (resolved === void 0 || resolved.value.trim() === "") continue;
		return {
			apiKey: resolved.value,
			ref,
			origin: resolved.source
		};
	}
	if (options.loginProvider !== void 0 && options.loginLookup !== void 0) {
		const login = await options.loginLookup.resolve(options.loginProvider);
		if (login !== void 0) return login;
	}
	if (options.allowDefaultRefs !== false) for (const ref of source.credentialRefs(mode)) {
		if (ownerRefs.includes(ref)) continue;
		const resolved = await lookup.resolve(ref);
		if (resolved === void 0 || resolved.value.trim() === "") continue;
		return {
			apiKey: resolved.value,
			ref,
			origin: resolved.source
		};
	}
}
/**
* The second half of a signed credential pair (Volcengine AK/SK), resolved from
* `overrideRef` (when given) then the source's `secretRefs`. Returns undefined
* for bearer-only sources, and also when the pair is incomplete: a signature
* cannot be built from one half, so a missing secret must fail as "not configured".
*/
async function resolveSecret(source, mode, lookup, overrideRef) {
	for (const ref of orderedSecretRefs(source, mode, overrideRef)) {
		const resolved = await lookup.resolve(ref);
		if (resolved === void 0 || resolved.value.trim() === "") continue;
		return {
			value: resolved.value,
			ref
		};
	}
}
/**
* Status of every candidate, for the settings page. Never returns a secret: only
* whether a ref is configured and which layer provides it. `configured` is true
* only when every half this source+mode requires is ready (both AK and SK for a
* signed pair).
*/
async function describeCredentials(source, mode, options, lookup) {
	const candidates = [];
	let resolvedRef;
	let resolvedSource;
	let resolvedWritable;
	const accept = (candidate) => {
		if (candidates.some((existing) => existing.ref === candidate.ref)) return;
		candidates.push(candidate);
		if (candidate.configured && resolvedRef === void 0) {
			resolvedRef = candidate.ref;
			resolvedSource = candidate.source;
			resolvedWritable = candidate.writable;
		}
	};
	const ownerRefs = orderedCredentialRefs(source, mode, mode === "admin" ? options : {
		...options,
		allowDefaultRefs: false
	});
	const defaultRefs = mode === "admin" || options.allowDefaultRefs === false ? [] : source.credentialRefs(mode).filter((ref) => !ownerRefs.includes(ref));
	const describeRef = async (ref) => {
		const described = await lookup.describe(ref);
		accept({
			ref,
			configured: described.configured,
			writable: described.writable,
			...described.source === void 0 ? {} : { source: described.source }
		});
	};
	for (const ref of ownerRefs) await describeRef(ref);
	if (mode !== "admin" && options.loginProvider !== void 0 && options.loginLookup !== void 0) {
		const login = await options.loginLookup.describe(options.loginProvider);
		if (login !== void 0) accept(login);
	}
	for (const ref of defaultRefs) await describeRef(ref);
	const secretPart = await describeSecret(source, mode, lookup, options.secretKeyRef);
	const secretMissing = secretPart.secretMissing === true;
	return {
		candidates,
		configured: resolvedRef !== void 0 && !secretMissing,
		...resolvedRef === void 0 ? {} : { ref: resolvedRef },
		...resolvedSource === void 0 ? {} : { source: resolvedSource },
		...resolvedWritable === void 0 ? {} : { writable: resolvedWritable },
		...secretPart
	};
}
/**
* Secret half of a signed pair, reported alongside the access key so the settings
* page never calls a half-configured source ready. Bearer-only sources contribute
* nothing here.
*/
async function describeSecret(source, mode, lookup, overrideRef) {
	const refs = orderedSecretRefs(source, mode, overrideRef);
	if (refs.length === 0) return {};
	const secretCandidates = [];
	let firstConfigured;
	for (const ref of refs) {
		const described = await lookup.describe(ref);
		const candidate = {
			ref,
			configured: described.configured,
			writable: described.writable
		};
		if (described.source !== void 0) candidate.source = described.source;
		secretCandidates.push(candidate);
		if (described.configured && firstConfigured === void 0) firstConfigured = candidate;
	}
	return {
		secretCandidates,
		...firstConfigured === void 0 ? {} : { secretRef: firstConfigured.ref },
		secretMissing: firstConfigured === void 0
	};
}
// src/host/provider-refs.ts
const CATALOG = toSourceCatalog();
/**
* Catalog defaults for pi-ai's built-in routes (pi-ai 1.9.0, shipped in DSH
* 0.3.0-rc.2). DSH's Models settings page writes only `{ apiKeyEnv }` unless the
* user overrides Advanced → baseURL, so without these defaults a global
* `moonshotai` route would fall back to the China wallet host and `minimax` /
* `minimax-cn` would have no endpoint hint at all.
*/
const KNOWN_PI_AI_ROUTES = {
	"kimi-coding": {
		baseUrl: "https://api.kimi.com/coding/v1",
		env: ["KIMI_API_KEY"]
	},
	moonshotai: {
		baseUrl: "https://api.moonshot.ai/v1",
		env: ["MOONSHOT_API_KEY"]
	},
	"moonshotai-cn": {
		baseUrl: "https://api.moonshot.cn/v1",
		env: ["MOONSHOT_API_KEY"]
	},
	minimax: {
		baseUrl: "https://api.minimax.io/anthropic",
		env: ["MINIMAX_API_KEY"]
	},
	"minimax-cn": {
		baseUrl: "https://api.minimaxi.com/anthropic",
		env: ["MINIMAX_CN_API_KEY"]
	},
	zai: {
		baseUrl: "https://api.z.ai/api/coding/paas/v4",
		env: ["ZAI_API_KEY"]
	},
	"zai-coding-cn": {
		baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
		env: ["ZAI_CODING_CN_API_KEY"]
	}
};
function asRecord$2(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/**
* Merge `llm.listConfigurableProviders()` over the built-in table so newer pi-ai
* releases can add or move routes without waiting for a plugin release.
*/
function collectProviderCatalog(configurable) {
	const catalog = { ...KNOWN_PI_AI_ROUTES };
	if (!Array.isArray(configurable)) return catalog;
	for (const raw of configurable) {
		const entry = asRecord$2(raw);
		if (entry === void 0) continue;
		const provider = typeof entry.provider === "string" ? entry.provider.trim() : "";
		if (provider === "") continue;
		const previous = catalog[provider];
		const baseUrl = typeof entry.defaultBaseURL === "string" && entry.defaultBaseURL.trim() !== "" ? entry.defaultBaseURL.trim() : previous?.baseUrl;
		const nativeAuth = asRecord$2(entry.nativeAuth);
		const env = Array.isArray(nativeAuth?.env) ? [...new Set(nativeAuth.env.filter((ref) => typeof ref === "string" && ref.trim() !== "").map((ref) => ref.trim()))] : [...previous?.env ?? []];
		catalog[provider] = {
			...baseUrl === void 0 ? {} : { baseUrl },
			...env.length === 0 ? {} : { env }
		};
	}
	return catalog;
}
/** Mirror DSH Settings → Models `deriveKeyRef`: `minimax-cn` -> `MINIMAX_CN_API_KEY`. */
function deriveProviderKeyRef(provider) {
	return `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_API_KEY`;
}
function isOfficialSourceOrigin(sourceId, baseUrl) {
	const origin = originOf(baseUrl);
	if (origin === void 0) return false;
	const source = CATALOG.find((candidate) => candidate.id === sourceId);
	if (source === void 0) return false;
	try {
		const url = new URL(origin);
		if (url.protocol !== "https:") return false;
		if (Object.values(source.defaultBaseUrl).some((candidate) => originOf(candidate) === origin)) return true;
		const host = url.hostname;
		if (sourceId === "kimi") return /(^|\.)(api\.kimi\.(com|ai)|api\.moonshot\.(cn|ai))$/.test(host);
		if (sourceId === "minimax") return /(^|\.)(api\.minimax\.(cn|io)|api\.minimaxi\.com)$/.test(host);
		if (sourceId === "zai") return host === "api.z.ai" || host === "open.bigmodel.cn";
	} catch {
		return false;
	}
	return false;
}
function allowsCatalogCredentialFallback(sourceId, declaredBaseUrl, catalogEntry) {
	if (declaredBaseUrl === void 0) return true;
	const declaredOrigin = originOf(declaredBaseUrl);
	if (declaredOrigin === void 0) return false;
	const catalogOrigin = originOf(catalogEntry.baseUrl);
	if (catalogOrigin !== void 0 && declaredOrigin === catalogOrigin) return true;
	if (catalogEntry.baseUrl !== void 0 && !isOfficialSourceOrigin(sourceId, catalogEntry.baseUrl)) return false;
	return isOfficialSourceOrigin(sourceId, declaredBaseUrl);
}
function uniqueRefs(refs) {
	const out = [];
	for (const ref of refs) {
		const trimmed = ref.trim();
		if (trimmed !== "" && !out.includes(trimmed)) out.push(trimmed);
	}
	return out;
}
/** Discover only the target owner's declared ref, never another provider's key. */
function providerCredentialRefs(input) {
	if (input.mode === "account" || input.mode === "admin" || input.provider === void 0) return [];
	const config = input.config ?? DEFAULT_CONFIG;
	const profile = asRecord$2(asRecord$2(asRecord$2(input.piAiSettings)?.providers)?.[input.provider]);
	const catalogEntry = input.catalog?.[input.provider];
	if (profile === void 0) {
		if (input.sourceId === "deepseek" && ["deepseek", "deepseek-official"].includes(input.provider)) {
			if (input.baseUrl !== void 0 && originOf(input.baseUrl) !== "https://api.deepseek.com") return [];
			const ref = asRecord$2(input.deepseekSettings)?.apiKeyEnv;
			return typeof ref === "string" && ref.trim() !== "" ? [ref.trim()] : [];
		}
		if (catalogEntry === void 0) return [];
		const resolution = resolveProvider({
			provider: input.provider,
			endpointHint: catalogEntry.baseUrl,
			config,
			catalog: CATALOG
		});
		if (resolution.sourceId !== input.sourceId || resolution.mode === null) return [];
		if (input.mode !== void 0 && resolution.mode !== input.mode) return [];
		if (input.baseUrl !== void 0) {
			if (catalogEntry.baseUrl === void 0) {
				if (!isOfficialSourceOrigin(input.sourceId, input.baseUrl)) return [];
			} else if (originOf(input.baseUrl) !== originOf(catalogEntry.baseUrl)) return [];
		}
		return uniqueRefs([deriveProviderKeyRef(input.provider), ...catalogEntry.env ?? []]);
	}
	const declaredBaseUrl = typeof profile.baseURL === "string" && profile.baseURL.trim() !== "" ? profile.baseURL.trim() : void 0;
	const effectiveBaseUrl = declaredBaseUrl ?? catalogEntry?.baseUrl;
	const resolution = resolveProvider({
		provider: input.provider,
		endpointHint: effectiveBaseUrl,
		config,
		catalog: CATALOG
	});
	if (resolution.sourceId !== input.sourceId || resolution.mode === null) return [];
	if (input.mode !== void 0 && resolution.mode !== input.mode) return [];
	if (input.baseUrl !== void 0) {
		if (effectiveBaseUrl === void 0) {
			if (!isOfficialSourceOrigin(input.sourceId, input.baseUrl)) return [];
		} else if (originOf(input.baseUrl) !== originOf(effectiveBaseUrl)) return [];
	}
	if (typeof profile.apiKeyEnv === "string" && profile.apiKeyEnv.trim() !== "") return [profile.apiKeyEnv.trim()];
	if (catalogEntry !== void 0 && allowsCatalogCredentialFallback(input.sourceId, declaredBaseUrl, catalogEntry)) return uniqueRefs([deriveProviderKeyRef(input.provider), ...catalogEntry.env ?? []]);
	return [];
}
/**
* The endpoint each configured DSH provider declares (`llm-pi-ai` profiles carry a
* `baseURL`). Its origin also supplies the account request endpoint, and a
* sanitized origin is shared with the browser for consistent resolution.
*
* When `catalog` is supplied, built-in pi-ai catalog endpoints fill in for live
* routes whose profile omits `baseURL`; an explicit `baseURL` always wins.
*/
function providerEndpointHints(piAiSettings, catalog, activeProviders) {
	const providers = asRecord$2(asRecord$2(piAiSettings)?.providers);
	const hints = {};
	if (catalog !== void 0) {
		const ids = /* @__PURE__ */ new Set([...Object.keys(providers ?? {}), ...activeProviders ?? []]);
		for (const providerId of ids) {
			const baseUrl = catalog[providerId]?.baseUrl;
			if (typeof baseUrl === "string" && baseUrl.trim() !== "") hints[providerId] = baseUrl.trim();
		}
	}
	if (providers === void 0) return hints;
	for (const [providerId, raw] of Object.entries(providers)) {
		const profile = asRecord$2(raw);
		const baseUrl = profile === void 0 ? void 0 : profile.baseURL;
		if (typeof baseUrl !== "string") continue;
		const trimmed = baseUrl.trim();
		if (trimmed !== "") hints[providerId] = trimmed;
	}
	return hints;
}
// src/host/provider-login.ts
/**
* DSH 0.2.3+ / 0.3 `llm-pi-ai` stores interactive API-key logins and OAuth grants
* (e.g. "Sign in with Kimi Code") as credential records addressed by
* `llm-pi-ai/<provider>`, without writing `apiKeyEnv` into the profile.
* Record values stay on the Host and are only ever sent to official origins.
*/
const PROVIDER_ID_PATTERN = /^[a-z][a-z0-9-]*$/;
function asRecord$1(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function nonBlank(value) {
	return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
function createProviderLoginLookup(getCredentials, now = () => Date.now()) {
	const readRecord = async (provider) => {
		if (!PROVIDER_ID_PATTERN.test(provider)) return void 0;
		try {
			const store = getCredentials();
			if (typeof store?.readRecord !== "function") return void 0;
			return asRecord$1(await store.readRecord(`llm-pi-ai/${provider}`));
		} catch {
			return;
		}
	};
	const accessToken = (record) => {
		if (record?.kind === "api-key") {
			const token = nonBlank(record.key);
			return token === void 0 ? void 0 : {
				token,
				source: "login"
			};
		}
		if (record?.kind === "grant") {
			const payload = asRecord$1(record.payload);
			if (payload?.type !== "oauth") return void 0;
			const token = nonBlank(payload.access);
			if (token === void 0) return void 0;
			const expires = typeof payload.expires === "number" && Number.isFinite(payload.expires) ? payload.expires : void 0;
			if (expires !== void 0 && expires <= now()) return void 0;
			return {
				token,
				source: "oauth"
			};
		}
	};
	return {
		async resolve(provider) {
			if (!PROVIDER_ID_PATTERN.test(provider)) return void 0;
			const hit = accessToken(await readRecord(provider));
			return hit === void 0 ? void 0 : {
				apiKey: hit.token,
				ref: `llm-pi-ai/${provider}`,
				origin: hit.source
			};
		},
		async describe(provider) {
			if (!PROVIDER_ID_PATTERN.test(provider)) return void 0;
			const record = await readRecord(provider);
			const hit = accessToken(record);
			if (hit !== void 0) return {
				ref: `llm-pi-ai/${provider}`,
				configured: true,
				source: hit.source,
				writable: false
			};
			const payload = asRecord$1(record?.payload);
			if (record?.kind === "grant" && payload?.type === "oauth" && nonBlank(payload.access) !== void 0) return {
				ref: `llm-pi-ai/${provider}`,
				configured: false,
				source: "oauth (expired)",
				writable: false
			};
		}
	};
}
/**
* A rejected key and a broken endpoint need different copy in the UI, so HTTP
* statuses are classified rather than collapsed into one "failed" bucket.
*/
function failureKindForStatus(status) {
	if (status === 401 || status === 403) return "auth";
	return "http";
}
function messageOf(error) {
	if (error instanceof Error) return error.message;
	return String(error);
}
/**
* The whole network path for one reading: ask the adapter for a request, send it,
* decode JSON, hand the payload back to the adapter's pure parser, and translate
* every failure into a `SourceError` the UI knows how to phrase.
*/
async function readUsage(input, deps) {
	ensureActive(deps.signal);
	const requestInput = {
		mode: input.mode,
		apiKey: input.apiKey,
		...input.secret === void 0 ? {} : { secret: input.secret },
		now: deps.now?.() ?? Date.now(),
		...input.baseUrl === void 0 ? {} : { baseUrl: input.baseUrl },
		...input.pinnedBaseUrl === true ? { pinnedBaseUrl: true } : {}
	};
	if (input.source.id === "openai" && input.mode === "admin") {
		const timeoutMs = deps.timeoutMs ?? 15e3;
		const deadline = timeoutMs > 0 ? Date.now() + timeoutMs : void 0;
		const reading = await readOpenAICosts(requestInput, async (request) => {
			ensureActive(deps.signal);
			const remaining = deadline === void 0 ? 0 : deadline - Date.now();
			if (deadline !== void 0 && remaining <= 0) throw new SourceError("network", "request timed out");
			const payload = await fetchPayload(request, {
				...deps,
				timeoutMs: remaining
			});
			ensureActive(deps.signal);
			if (deadline !== void 0 && Date.now() >= deadline) throw new SourceError("network", "request timed out");
			return payload;
		}, deps.signal);
		ensureActive(deps.signal);
		if (deadline !== void 0 && Date.now() >= deadline) throw new SourceError("network", "request timed out");
		return reading;
	}
	const candidates = [input.source.request(requestInput), ...input.source.fallbackRequests?.(requestInput) ?? []];
	const failures = [];
	for (const [index, request] of candidates.entries()) {
		ensureActive(deps.signal);
		try {
			const payload = await fetchPayload(request, deps);
			ensureActive(deps.signal);
			return input.source.parse(payload, input.mode, {
				...requestInput,
				baseUrl: originOf(request.url) ?? requestInput.baseUrl
			});
		} catch (error) {
			ensureActive(deps.signal);
			const failure = toSourceError(error);
			failures.push(failure);
			if (index === candidates.length - 1) break;
		}
	}
	throw failures.find((failure) => failure.kind !== "network") ?? failures[0] ?? new SourceError("network", "no endpoint tried");
}
function toSourceError(error) {
	return error instanceof SourceError ? error : new SourceError("network", messageOf(error));
}
function ensureActive(signal) {
	if (signal?.aborted === true) throw new SourceError("network", "request aborted");
}
async function fetchPayload(request, deps) {
	ensureActive(deps.signal);
	const timeoutMs = deps.timeoutMs ?? 15e3;
	const timeout = timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : void 0;
	const controller = deps.signal !== void 0 && timeout !== void 0 ? new AbortController() : void 0;
	const abortOwner = () => controller?.abort(deps.signal?.reason);
	const abortTimeout = () => controller?.abort(timeout?.reason);
	if (controller !== void 0) {
		deps.signal?.addEventListener("abort", abortOwner, { once: true });
		timeout?.addEventListener("abort", abortTimeout, { once: true });
	}
	const signal = controller?.signal ?? deps.signal ?? timeout;
	try {
		let response;
		try {
			response = await deps.fetch(request.url, {
				headers: request.headers,
				...signal === void 0 ? {} : { signal },
				...request.redirect === void 0 ? {} : { redirect: request.redirect }
			});
		} catch (error) {
			throw new SourceError("network", messageOf(error));
		}
		ensureActive(deps.signal);
		ensureActive(signal);
		if (!response.ok) throw new SourceError(failureKindForStatus(response.status), `HTTP ${response.status}`);
		try {
			const payload = await response.json();
			ensureActive(deps.signal);
			ensureActive(signal);
			return payload;
		} catch (error) {
			if (error instanceof SyntaxError) throw new SourceError("parse", `invalid JSON: ${messageOf(error)}`);
			throw new SourceError("network", messageOf(error));
		}
	} finally {
		deps.signal?.removeEventListener("abort", abortOwner);
		timeout?.removeEventListener("abort", abortTimeout);
	}
}
/** Adapt `readUsage` to the shape `UsageStateStore` expects. */
function createTargetReader(deps) {
	return (target, credentials, source, signal) => readUsage({
		source,
		mode: target.mode,
		apiKey: credentials.apiKey,
		...credentials.secret === void 0 ? {} : { secret: credentials.secret.value },
		...credentials.baseUrl === void 0 ? {} : { baseUrl: credentials.baseUrl },
		...credentials.baseUrlPinned === true ? { pinnedBaseUrl: true } : {}
	}, signal === void 0 ? deps : {
		...deps,
		signal
	});
}
// src/host/refresh.ts
function toSnapshotError(error, secrets) {
	const kind = error instanceof SourceError ? error.kind : "unknown";
	if (!(error instanceof Error)) return { kind };
	let message = error.message;
	for (const secret of secrets ?? []) {
		if (secret === void 0 || secret === "") continue;
		message = message.replaceAll(secret, "[redacted]");
	}
	return message === "" ? { kind } : {
		kind,
		detail: message
	};
}
function targetSignature(target, now) {
	return JSON.stringify(target === void 0 ? null : [
		target.key,
		target.sourceId,
		target.provider,
		target.mode,
		target.baseUrl,
		target.baseUrlPinned === true,
		target.apiKeyRef,
		target.preferredRefs,
		target.mode === "admin" ? utcMonthStart(now) : void 0
	]);
}
/**
* Holds the last known reading of every configured source and decides when to
* refresh it.
*
* The rules that matter for a plugin polling somebody else's billing endpoint:
* a reading that succeeded is reused until the minimum interval has passed; a
* failed attempt is never throttled (a retry may follow immediately); concurrent
* callers share one in-flight request; and a failure never replaces a good
* reading — it only marks it stale, so the status line can never show invented
* numbers.
*/
var UsageStateStore = class {
	deps;
	readings = /* @__PURE__ */ new Map();
	succeededAt = /* @__PURE__ */ new Map();
	identities = /* @__PURE__ */ new Map();
	generations = /* @__PURE__ */ new Map();
	targetSignatures = /* @__PURE__ */ new Map();
	inflight = /* @__PURE__ */ new Map();
	requests = /* @__PURE__ */ new Map();
	owner = new AbortController();
	turnEndCancel;
	idleCancel;
	idleIntervalMs;
	stopped = false;
	constructor(deps) {
		this.deps = deps;
	}
	/** Clear an account grant immediately when the host signs out. */
	clear(key) {
		this.invalidate(key);
	}
	invalidate(key) {
		this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
		this.requests.get(key)?.abort();
		this.requests.delete(key);
		this.identities.delete(key);
		this.readings.delete(key);
		this.succeededAt.delete(key);
		this.inflight.delete(key);
	}
	currentTargets() {
		const targets = this.deps.targets().map((target) => ({ ...target }));
		const active = new Set(targets.map((target) => target.key));
		for (const key of this.targetSignatures.keys()) {
			if (active.has(key)) continue;
			this.invalidate(key);
			this.targetSignatures.delete(key);
		}
		for (const target of targets) {
			const signature = targetSignature(target, this.deps.clock.now());
			const previous = this.targetSignatures.get(target.key);
			if (previous !== void 0 && previous !== signature) this.invalidate(target.key);
			this.targetSignatures.set(target.key, signature);
		}
		return targets;
	}
	/** Everything known so far, keyed by target key. */
	snapshots() {
		if (this.stopped) return {};
		this.currentTargets();
		const result = {};
		for (const [key, snapshot] of this.readings) result[key] = snapshot;
		return result;
	}
	snapshot(key) {
		if (this.stopped) return void 0;
		this.currentTargets();
		return this.readings.get(key);
	}
	/** Refresh every configured target; failures are captured, never thrown. */
	async refreshAll() {
		if (this.stopped) return;
		await Promise.all(this.deps.targets().map((target) => this.refresh(target.key)));
	}
	/**
	* Refresh one target. Returns the cached snapshot when the minimum interval has
	* not elapsed yet, unless `force` is set.
	*/
	async refresh(key, options = {}) {
		if (this.stopped) return this.stoppedSnapshot(key);
		const signal = this.owner.signal;
		const target = this.currentTargets().find((candidate) => candidate.key === key);
		if (target === void 0) return {
			sourceId: key.split(":")[0] ?? "",
			mode: key.endsWith(":account") ? "account" : key.endsWith(":coding-plan") ? "coding-plan" : key.endsWith(":admin") ? "admin" : "api",
			balances: [],
			windows: [],
			fetchedAt: this.deps.clock.now(),
			error: {
				kind: "config",
				detail: `unknown target ${key}`
			}
		};
		const signature = targetSignature(target, this.deps.clock.now());
		const generationAtLookup = this.generations.get(key) ?? 0;
		const source = this.deps.findSource(target.sourceId);
		if (source === void 0) return this.fail(target, {
			kind: "config",
			detail: `unknown source ${target.sourceId}`
		}, this.readings.get(key));
		let credential;
		try {
			credential = await this.deps.credentials.resolve(target);
		} catch (error) {
			if (signal.aborted) return this.stoppedSnapshot(key);
			if (signature !== targetSignature(this.currentTargets().find((candidate) => candidate.key === key), this.deps.clock.now()) || (this.generations.get(key) ?? 0) !== generationAtLookup) return this.refresh(key, options);
			return this.fail(target, toSnapshotError(error), this.readings.get(key));
		}
		if (signal.aborted) return this.stoppedSnapshot(key);
		if (signature !== targetSignature(this.currentTargets().find((candidate) => candidate.key === key), this.deps.clock.now())) return this.refresh(key, options);
		const identity = createHash("sha256").update(JSON.stringify([
			target.sourceId,
			target.mode,
			source.fixedBaseUrl === true ? source.defaultBaseUrl(target.mode) : credential?.baseUrl ?? target.baseUrl ?? source.defaultBaseUrl(target.mode),
			source.fixedBaseUrl !== true && (credential?.baseUrlPinned === true || target.baseUrlPinned === true),
			credential?.ref ?? target.apiKeyRef,
			credential?.apiKey,
			credential?.secret?.ref,
			credential?.secret?.value,
			credential?.identity
		])).digest("hex");
		if ((this.generations.get(key) ?? 0) !== generationAtLookup && this.identities.get(key) !== identity) return this.refresh(key, options);
		if (this.identities.get(key) !== identity) {
			this.invalidate(key);
			this.identities.set(key, identity);
		}
		if (credential === void 0) return this.fail(target, {
			kind: "config",
			detail: target.mode === "account" ? "Sign in through Harness account settings" : "no credential configured"
		}, this.readings.get(key));
		const cached = this.readings.get(key);
		const lastSuccess = this.succeededAt.get(key);
		if (options.force !== true && cached !== void 0 && (options.onlyIfMissing === true || cached.error === void 0 && lastSuccess !== void 0 && this.deps.clock.now() - lastSuccess < this.deps.policy().minIntervalSeconds * 1e3)) return cached;
		const running = this.inflight.get(key);
		if (running !== void 0) return running;
		const generation = this.generations.get(key) ?? 0;
		const request = new AbortController();
		this.requests.set(key, request);
		const promise = this.run(target, credential, source, generation, request.signal, signal).finally(() => {
			if (this.inflight.get(key) === promise) this.inflight.delete(key);
			if (this.requests.get(key) === request) this.requests.delete(key);
		});
		this.inflight.set(key, promise);
		return promise;
	}
	async run(target, credential, source, generation, signal, lifetimeSignal) {
		const previous = this.readings.get(target.key);
		try {
			const reading = await this.deps.read(target, credential, source, signal);
			if (lifetimeSignal.aborted) return this.stoppedSnapshot(target.key);
			this.currentTargets();
			if (this.generations.get(target.key) !== generation) return this.refresh(target.key);
			const fetchedAt = this.deps.clock.now();
			const snapshot = {
				sourceId: target.sourceId,
				mode: target.mode,
				balances: reading.balances,
				windows: reading.windows,
				...reading.currentMonthSpend === void 0 ? {} : { currentMonthSpend: reading.currentMonthSpend },
				fetchedAt
			};
			this.readings.set(target.key, snapshot);
			this.succeededAt.set(target.key, fetchedAt);
			return snapshot;
		} catch (error) {
			if (lifetimeSignal.aborted) return this.stoppedSnapshot(target.key);
			this.currentTargets();
			if (this.generations.get(target.key) !== generation) return this.refresh(target.key);
			return this.fail(target, toSnapshotError(error, [credential.apiKey, credential.secret?.value]), previous);
		}
	}
	stoppedSnapshot(key) {
		return {
			sourceId: key.split(":")[0] ?? "",
			mode: key.endsWith(":account") ? "account" : key.endsWith(":coding-plan") ? "coding-plan" : key.endsWith(":admin") ? "admin" : "api",
			balances: [],
			windows: [],
			fetchedAt: this.deps.clock.now(),
			error: {
				kind: "config",
				detail: "refresh stopped"
			}
		};
	}
	fail(target, error, previous) {
		const snapshot = previous === void 0 ? {
			sourceId: target.sourceId,
			mode: target.mode,
			balances: [],
			windows: [],
			fetchedAt: this.deps.clock.now(),
			error
		} : {
			...previous,
			stale: true,
			error
		};
		this.readings.set(target.key, snapshot);
		return snapshot;
	}
	/**
	* A turn just finished: refresh shortly, so the provider has time to settle the
	* request we just paid for. Repeated calls within the window collapse into one.
	*/
	onTurnEnd() {
		if (this.turnEndCancel !== void 0) return;
		const cancel = this.deps.clock.after(this.deps.policy().turnEndDelayMs, () => {
			this.turnEndCancel = void 0;
			this.refreshAll();
		});
		this.turnEndCancel = cancel;
	}
	/** Apply a live policy edit without leaving the previous idle timer running. */
	reconfigure() {
		if (this.stopped) return;
		this.currentTargets();
		if (this.idleCancel === void 0) return;
		if (this.idleIntervalMs === this.deps.policy().intervalMinutes * 6e4) return;
		this.idleCancel();
		this.idleCancel = void 0;
		this.start();
	}
	/** Start the idle fallback timer; returns a stop function. */
	start() {
		this.stopped = false;
		if (this.owner.signal.aborted) this.owner = new AbortController();
		if (this.idleCancel === void 0) {
			const intervalMs = this.deps.policy().intervalMinutes * 6e4;
			this.idleIntervalMs = intervalMs;
			this.idleCancel = this.deps.clock.every(intervalMs, () => {
				this.refreshAll();
			});
		}
		return () => this.stop();
	}
	stop() {
		this.stopped = true;
		this.owner.abort();
		for (const key of this.targetSignatures.keys()) this.invalidate(key);
		this.turnEndCancel?.();
		this.turnEndCancel = void 0;
		this.idleCancel?.();
		this.idleCancel = void 0;
	}
};
// src/host/service.ts
/** Cordis service key the RPC gateway resolves. */
const USAGE_STATE_SERVICE = "usageState";
/** RPC namespace; the wire endpoint is `<namespace>/<method>`. */
const USAGE_STATE_RPC_NAMESPACE = "usageState";
/**
* The browser-facing face of the plugin. Tiny on purpose: one poll method and one
* credential-status method. Configuration is *not* here — the settings namespace
* already carries it to the browser over the platform's own transport.
*/
var UsageStateService = class {
	deps;
	constructor(deps) {
		this.deps = deps;
	}
	/**
	* Initialize a missing account identity, otherwise report cached readings.
	* The host owns periodic/turn refreshes; polling this method cannot shorten
	* that cadence. Forcing is reserved for an explicit refresh.
	*
	* Settled rather than all: one unreachable provider must not blank the whole
	* status line for the others.
	*/
	async getState(force) {
		const options = force === true ? { force: true } : { onlyIfMissing: true };
		await Promise.allSettled(this.deps.targets().map((target) => this.deps.store.refresh(target.key, options)));
		return {
			sources: this.deps.catalog(),
			snapshots: this.deps.store.snapshots(),
			...this.deps.endpointHints === void 0 ? {} : { endpointHints: this.deps.endpointHints() },
			checkedAt: this.deps.now()
		};
	}
	/** Credential status per target key, never a secret value. */
	async describeCredentials() {
		const credentials = {};
		for (const target of this.deps.targets()) credentials[target.key] = await this.deps.describe(target);
		return { credentials };
	}
};
// src/host/settings.ts
/**
* The plugin's `Config`, which the 0.2 loader resolves from this module export
* (`entry.fiber.runtime.Config`), validates with `Config['~standard']`, and hands
* to `apply` as its second argument.
*
* Two deliberate choices, both about staying compatible with documents this
* plugin does not fully control:
*
* - **A volatile root.** The loader hands a volatile schema's value over as a live
*   reference, commits edits into it in place, and announces them as
*   `loader/volatile-update`. A non-volatile schema would instead find the config
*   "changed" on every settings write and remount the plugin.
* - **`any`, not a field-by-field object.** The settings service projects form
*   values *through* the schema, so a declared object schema silently drops every
*   field it does not declare — including keys a hand-edited document carries, and
*   including keys a future version adds. Validation stays where it has always
*   been: `normalizeConfig`, which is deliberately lenient, so a dirty document
*   still loads instead of failing the entry.
*/
const Config = z.any().volatile();
/**
* Keep a live snapshot of the plugin's own config.
*
* `reference` is `apply`'s second argument. On a host that does not model volatile
* config (or when the entry carries no schema) the loader passes nothing, and the
* plugin keeps its own defaults — the same graceful degradation the 0.1 path got
* from `ctx.inject(['settings'], …)`, which 0.2 no longer offers.
*/
function installUsageStateSettings(ctx, reference, onConfig) {
	if (reference === void 0) return;
	const publish = () => {
		onConfig(normalizeConfig(reference.get()));
	};
	publish();
	ctx.on("loader/volatile-update", () => {
		publish();
	});
}
// src/host/targets.ts
function targetKey(sourceId, mode) {
	return `${sourceId}:${mode}`;
}
/**
* The set of readings the plugin should keep fresh, in display order.
*
* Balance and quota are account-level, so several providers (or legacy per-model
* entries) sharing one source and mode collapse into a single target — the status
* line never shows the same account twice. Providers that are hidden, map to no
* known source, or ask for a mode the source cannot serve are skipped silently.
*/
function resolveTargets(rawConfig, options = {}) {
	const config = normalizeConfig(rawConfig);
	const sources = options.sources ?? ALL_SOURCES;
	const catalog = toSourceCatalog(sources);
	const targets = [];
	const seen = /* @__PURE__ */ new Set();
	const push = (sourceId, mode, endpoint) => {
		const source = sources.find((candidate) => candidate.id === sourceId);
		if (source === void 0 || !source.modes.includes(mode)) return;
		const key = targetKey(sourceId, mode);
		if (seen.has(key)) return;
		seen.add(key);
		targets.push({
			key,
			sourceId,
			provider: endpoint?.provider,
			mode,
			...source.fixedBaseUrl === true || endpoint?.baseUrl === void 0 ? {} : { baseUrl: endpoint.baseUrl },
			...source.fixedBaseUrl !== true && endpoint?.pinned === true ? { baseUrlPinned: true } : {},
			...endpoint?.apiKeyRef === void 0 ? {} : { apiKeyRef: endpoint.apiKeyRef },
			...endpoint?.secretKeyRef === void 0 ? {} : { secretKeyRef: endpoint.secretKeyRef }
		});
	};
	/**
	* The live runtime's provider ids, when known. `undefined` means the host
	* could not answer; an empty list is authoritative and stops stale targets.
	*/
	const live = options.providers === void 0 ? void 0 : new Set(options.providers);
	/**
	* Whether a stored entry may still produce requests. The entry itself is kept — a
	* provider that comes back keeps the mode the user chose for it — but a provider
	* DSH no longer has must not keep an account being polled behind an invisible row.
	*/
	const pollable = (provider) => live === void 0 || live.has(provider);
	const providers = /* @__PURE__ */ new Set();
	for (const provider of [...config.order, ...Object.keys(config.providers)]) if (pollable(provider)) providers.add(provider);
	for (const provider of options.providers ?? []) providers.add(provider);
	for (const provider of providers) {
		const resolution = resolveProvider({
			provider,
			config,
			catalog,
			...options.endpointHints?.[provider] === void 0 ? {} : { endpointHint: options.endpointHints[provider] }
		});
		if (resolution.sourceId !== null && resolution.mode !== null) push(resolution.sourceId, resolution.mode, {
			provider,
			...resolution.baseUrl === void 0 ? {} : { baseUrl: resolution.baseUrl },
			...resolution.baseUrlPinned === true ? { pinned: true } : {},
			...resolution.apiKeyRef === void 0 ? {} : { apiKeyRef: resolution.apiKeyRef },
			...resolution.secretKeyRef === void 0 ? {} : { secretKeyRef: resolution.secretKeyRef }
		});
	}
	return targets;
}
// src/index.ts
const name = "usage-state";
/**
* No static `inject`: the cordis timer service was renamed `timer` → `std:timer`
* in DSH 0.4, and a static declaration can only ever match one generation (the
* fiber waits for the named service instead of activating). The clock resolves
* the service at runtime and falls back to global timers, so one build serves
* DSH 0.2 / 0.3 / 0.4 hosts. See `timerService()` below.
*/
const inject = [];
/** The shared volatile-reference protocol (`cosmokit.volatile.write`). */
const VOLATILE_WRITE = Symbol.for("cosmokit.volatile.write");
/** Whether a loader config value is a live volatile reference rather than data. */
function isVolatileRef(value) {
	return typeof value === "object" && value !== null && VOLATILE_WRITE in value && typeof value.get === "function";
}
/**
* Detach a loader config: volatile fields are live references, and a snapshot is
* only useful once they are read out. Mirrors the platform's own `plainConfig`,
* including its refusal to guard against cycles (config cannot contain one).
*/
function plainConfig(value) {
	if (isVolatileRef(value)) return plainConfig(value.get());
	if (Array.isArray(value)) return value.map((item) => plainConfig(item));
	if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plainConfig(item)]));
	return value;
}
/**
* Another plugin's resolved config, by profile entry id.
*
* DSH 0.1 answered this from `settings.get(namespace)`; 0.2 derives every
* namespace from the entry that owns it, so the resolved value lives on that
* entry's fiber (the same place the platform's settings service reads it).
* A host without a config editor degrades to `undefined`, which is what this
* plugin's provider refinement has always done when a namespace was absent.
*/
function readNamespace(ctx, namespace) {
	const editor = ctx.get("configEditor");
	if (typeof editor?.entries !== "function") return void 0;
	try {
		const entry = editor.entries().find((candidate) => candidate.options?.id === namespace);
		return entry?.fiber?.config === void 0 ? void 0 : plainConfig(entry.fiber.config);
	} catch {
		return;
	}
}
/**
* Credential access through the host's credential provider. A provider that is
* absent or throws must degrade to "not configured" — never to a crash inside a
* refresh loop.
*/
function createCredentialLookup(ctx, fallback = {}) {
	const platform = {
		resolve: async (ref) => {
			try {
				const provider = ctx.get("credentials");
				if (provider === void 0) return void 0;
				return await provider.resolve(ref);
			} catch {
				return;
			}
		},
		describe: async (ref) => {
			try {
				const provider = ctx.get("credentials");
				if (provider === void 0) return {
					configured: false,
					writable: false
				};
				return await provider.describe(ref);
			} catch {
				return {
					configured: false,
					writable: false
				};
			}
		}
	};
	return fallback === false ? platform : withCredentialFallback(platform, fallback);
}
/**
* Publish the service under the name the RPC gateway resolves.
*
* The binding shape is exact and unforgiving (`dsh-api-gateway`'s `readBinding`):
*   - `service` must be the service OBJECT itself, not its name;
*   - `serviceKey` must be the registered name;
*   - `namespace` must equal the RPC namespace.
* A mismatch fails every dispatch with `gateway/binding-invalid` — which looks
* like "the plugin silently returns nothing" from the browser. Non-enumerable so
* it stays out of any serialization of the service.
*/
function provideUsageState(ctx, service) {
	Object.defineProperty(service, "typertRemote", {
		configurable: false,
		enumerable: false,
		writable: false,
		value: {
			service,
			serviceKey: USAGE_STATE_SERVICE,
			namespace: USAGE_STATE_RPC_NAMESPACE
		}
	});
	ctx.provide(USAGE_STATE_SERVICE, service);
	return service;
}
function isTurnEnd(event) {
	return event !== null && typeof event === "object" && event.type === "turn/end";
}
function asRecord(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** Wire the whole host half; exported so tests can drive it with a fake context. */
function createUsageState(ctx, deps = {}) {
	const now = deps.now ?? (() => Date.now());
	const fetchImpl = deps.fetch ?? globalThis.fetch;
	const catalog = toSourceCatalog(ALL_SOURCES);
	const lookup = createCredentialLookup(ctx, deps.credentialFallback ?? {});
	const loginLookup = createProviderLoginLookup(() => ctx.get("credentials"), now);
	let config = DEFAULT_CONFIG;
	let reconfigure = () => {};
	installUsageStateSettings(ctx, deps.config, (next) => {
		config = next;
		reconfigure();
	});
	/**
	* The plugin's own configuration says nothing about which providers exist, so
	* ask the host's LLM runtime. This is what makes zero configuration work: a
	* provider nobody configured still resolves to its suggested source.
	*/
	const providerCatalog = () => {
		try {
			const llm = ctx.get("llm");
			return collectProviderCatalog(typeof llm?.listConfigurableProviders === "function" ? llm.listConfigurableProviders() : void 0);
		} catch {
			return collectProviderCatalog();
		}
	};
	const providerFacts = () => {
		let ids;
		try {
			const llm = ctx.get("llm");
			if (typeof llm?.listProviders === "function") {
				ids = [];
				for (const provider of llm.listProviders()) if (typeof provider?.id === "string" && provider.id !== "") ids.push(provider.id);
			}
		} catch {
			ids = void 0;
		}
		return {
			ids,
			hints: providerEndpointHints(readNamespace(ctx, "llm-pi-ai"), providerCatalog(), ids)
		};
	};
	/**
	* 0.4 renamed the cordis timer service `timer` → `std:timer`; resolve at
	* runtime so a single build serves every declared host generation.
	*/
	const timerService = () => {
		for (const name of ["std:timer", "timer"]) {
			const service = ctx.get(name);
			if (service !== void 0 && typeof service.timeout === "function" && typeof service.interval === "function") return service;
		}
		try {
			const mixin = ctx;
			if (typeof mixin.timeout === "function" && typeof mixin.interval === "function") {
				const timeout = mixin.timeout;
				const interval = mixin.interval;
				return {
					timeout: (callback, delay) => timeout(callback, delay),
					interval: (callback, delay) => interval(callback, delay)
				};
			}
		} catch {}
	};
	const targets = () => {
		const { ids, hints } = providerFacts();
		const piAiSettings = readNamespace(ctx, "llm-pi-ai");
		const providerRoutes = providerCatalog();
		return resolveTargets(config, {
			providers: ids,
			endpointHints: hints
		}).map((target) => ({
			...target,
			preferredRefs: providerCredentialRefs({
				sourceId: target.sourceId,
				provider: target.provider,
				baseUrl: target.baseUrl,
				mode: target.mode,
				config,
				deepseekSettings: readNamespace(ctx, "llm-deepseek") ?? readNamespace(ctx, "llm-deepseek-api-key"),
				piAiSettings,
				catalog: providerRoutes
			})
		}));
	};
	const hasExplicitCredentialRef = (target) => {
		if (target.apiKeyRef !== void 0) return true;
		if (target.provider === void 0) return false;
		const declared = asRecord(asRecord(asRecord(readNamespace(ctx, "llm-pi-ai"))?.providers)?.[target.provider])?.apiKeyEnv;
		return typeof declared === "string" && declared.trim() !== "";
	};
	const optionsFor = (target) => {
		const overrideRef = target.apiKeyRef;
		if (target.mode === "admin") return {
			...overrideRef === void 0 ? {} : { overrideRef },
			preferredRefs: [],
			allowDefaultRefs: false
		};
		const source = findSource(target.sourceId);
		const origin = originOf(target.baseUrl);
		const defaultOrigins = source === void 0 ? [] : [
			originOf(source.defaultBaseUrl(target.mode)),
			...(source.fallbackRequests?.({
				mode: target.mode,
				apiKey: ""
			}) ?? []).map((request) => originOf(request.url)),
			...source.id === "minimax" ? ["https://api.minimaxi.com"] : []
		];
		const officialOrigin = target.baseUrl === void 0 || origin !== void 0 && defaultOrigins.includes(origin);
		const signed = (source?.secretRefs?.(target.mode)?.length ?? 0) > 0;
		return {
			...overrideRef === void 0 ? {} : { overrideRef },
			...target.secretKeyRef === void 0 ? {} : { secretKeyRef: target.secretKeyRef },
			preferredRefs: target.preferredRefs ?? [],
			allowDefaultRefs: (target.preferredRefs?.length ?? 0) === 0 && officialOrigin,
			...!signed && target.mode !== "account" && target.provider !== void 0 && officialOrigin && !hasExplicitCredentialRef(target) ? {
				loginProvider: target.provider,
				loginLookup
			} : {}
		};
	};
	const account = () => ctx.get("deepseekAccount");
	const httpReader = createTargetReader({
		fetch: fetchImpl,
		now
	});
	const store = new UsageStateStore({
		clock: {
			now,
			after: (ms, fn) => {
				const timer = timerService();
				if (timer !== void 0) return timer.timeout(fn, ms);
				const handle = setTimeout(fn, ms);
				return () => clearTimeout(handle);
			},
			every: (ms, fn) => {
				const timer = timerService();
				if (timer !== void 0) return timer.interval(fn, ms);
				const handle = setInterval(fn, ms);
				return () => clearInterval(handle);
			}
		},
		policy: () => config.refresh,
		targets,
		findSource,
		credentials: { resolve: async (target) => {
			if (target.sourceId === "deepseek" && target.mode === "account") return resolveAccountCredential(account());
			const source = findSource(target.sourceId);
			if (source === void 0) return void 0;
			const resolved = await resolveApiKey(source, target.mode, optionsFor(target), lookup);
			if (resolved === void 0) return void 0;
			const needsSecret = (source.secretRefs?.(target.mode)?.length ?? 0) > 0;
			const secret = needsSecret ? await resolveSecret(source, target.mode, lookup, target.secretKeyRef) : void 0;
			if (needsSecret && secret === void 0) return void 0;
			const withSecret = secret === void 0 ? resolved : {
				...resolved,
				secret
			};
			if (target.baseUrl === void 0 || source.fixedBaseUrl === true) return withSecret;
			return {
				...withSecret,
				baseUrl: target.baseUrl,
				...target.baseUrlPinned === true ? { baseUrlPinned: true } : {}
			};
		} },
		read: (target, credential, source, signal) => target.sourceId === "deepseek" && target.mode === "account" ? readAccountBalance(account(), credential, () => store.clear(target.key)) : httpReader(target, credential, source, signal)
	});
	reconfigure = () => store.reconfigure();
	ctx.on("deepseek-account/signed-out", () => store.clear("deepseek:account"));
	const service = new UsageStateService({
		store,
		targets,
		catalog: () => catalog,
		endpointHints: () => Object.fromEntries(Object.entries(providerFacts().hints).flatMap(([provider, endpoint]) => {
			const origin = originOf(endpoint);
			return origin === void 0 ? [] : [[provider, origin]];
		})),
		describe: async (target) => {
			if (target.sourceId === "deepseek" && target.mode === "account") return describeAccount(account());
			const source = findSource(target.sourceId);
			if (source === void 0) return {
				candidates: [],
				configured: false
			};
			return describeCredentials(source, target.mode, optionsFor(target), lookup);
		},
		now
	});
	ctx.on("session/event", (...args) => {
		if (isTurnEnd(args[1])) store.onTurnEnd();
	});
	ctx.effect(() => store.start(), "dsh-usage-state: refresh scheduling");
	return provideUsageState(ctx, service);
}
/**
* Cordis entry point. The second argument is the loader's resolved config for this
* entry — a live reference, because the exported schema is a volatile root.
*/
function apply(ctx, config) {
	createUsageState(ctx, { config });
}
export { Config, apply, createCredentialLookup, createUsageState, inject, isVolatileRef, name, plainConfig, provideUsageState };
