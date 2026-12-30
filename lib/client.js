window.__ModuleLoader__.load({
	id: "dsh-usage-state",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_dom = require("react-dom");
		let react_jsx_runtime = require("react/jsx-runtime");
		// src/client/contribution.ts
		/** Absent or boolean — the one parameter this plugin's RPC takes. */
		const forceSchema = { parse: (value) => value === void 0 ? void 0 : value === true };
		/**
		* A strict codec built without zod: `schema` is what the wire decodes through, and
		* `create()` is the factory the platform's registry calls to obtain it.
		*/
		const booleanOrUndefined = {
			mode: "strict",
			typeSymbol: "dsh-usage-state#Force",
			create: () => forceSchema
		};
		const srcJson = { mode: "src-json" };
		/** Must mirror `src/host/typert.ts`: the wire endpoint is `<namespace>/<method>`. */
		const CONTRIBUTION = {
			package: "dsh-usage-state",
			descriptors: [{
				id: "dsh-usage-state#usageState/getState",
				service: "usageState",
				namespace: "usageState",
				method: "getState",
				invocation: { kind: "direct" },
				parameters: [{
					name: "force",
					wire: "force",
					source: "json",
					acceptsUndefined: true,
					codec: booleanOrUndefined
				}],
				result: srcJson
			}, {
				id: "dsh-usage-state#usageState/describeCredentials",
				service: "usageState",
				namespace: "usageState",
				method: "describeCredentials",
				invocation: { kind: "direct" },
				parameters: [],
				result: srcJson
			}]
		};
		// src/client/controls.tsx
		/** Plugin-owned controls: native semantics, with only theme aliases shared with the shell. */
		function ControlStyles() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: `
.dsh-usage-state-button, .dsh-usage-state-input, .dsh-usage-state-switch, .dsh-usage-state-select {
  box-sizing: border-box; font-family: inherit; color: var(--dsw-alias-label-primary);
}
.dsh-usage-state-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 30px; padding: 0 10px; border: 1px solid transparent; border-radius: 5px;
  font-size: 13px; line-height: 20px; background: transparent; cursor: pointer;
}
.dsh-usage-state-button[data-size="sm"] { height: 26px; padding: 0 8px; border-radius: 4px; font-size: 12px; line-height: 18px; }
.dsh-usage-state-button[data-variant="outline"] { border-color: var(--dsw-alias-border-l2); }
.dsh-usage-state-button[data-variant="primary"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border-color: var(--dsw-alias-brand-primary); }
.dsh-usage-state-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dsh-usage-state-button:active:not(:disabled) { background: var(--dsw-alias-bg-layer-1); }
.dsh-usage-state-button:disabled, .dsh-usage-state-input:disabled, .dsh-usage-state-switch:disabled, .dsh-usage-state-select:disabled { opacity: .45; cursor: not-allowed; }
.dsh-usage-state-input, .dsh-usage-state-select {
  min-width: 0; max-width: 100%; height: 28px; padding: 0 7px; border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 4px; background: var(--dsw-alias-bg-layer-1); font-size: 12px; line-height: 20px;
}
.dsh-usage-state-select { cursor: pointer; }
.dsh-usage-state-input::placeholder { color: var(--dsw-alias-label-secondary); }
.dsh-usage-state-button:focus-visible, .dsh-usage-state-input:focus-visible, .dsh-usage-state-switch:focus-visible, .dsh-usage-state-select:focus-visible, .dsh-usage-state-settings summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
}
.dsh-usage-state-switch {
  position: relative; flex: 0 0 auto; width: 36px; height: 20px; padding: 2px;
  border: 0; border-radius: 999px; background: var(--dsw-alias-border-l1); cursor: pointer;
}
.dsh-usage-state-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); }
.dsh-usage-state-switch > span { display: block; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-bg-overlay); }
.dsh-usage-state-switch[aria-checked="true"] > span { transform: translateX(16px); }
.dsh-usage-state-tag { display: inline-flex; align-items: center; border-radius: 4px; padding: 1px 5px; font-size: 11px; line-height: 17px; white-space: nowrap; }
.dsh-usage-state-tag[data-tone="neutral"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.dsh-usage-state-tag[data-tone="success"] { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); color: var(--dsw-alias-state-success-primary); }
.dsh-usage-state-tag[data-tone="warning"] { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); color: var(--dsw-alias-state-warn-primary); }
` });
		}
		function Button({ variant = "outline", size = "md", className = "", type = "button", ...props }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				...props,
				type,
				className: `dsh-usage-state-button ${className}`,
				"data-variant": variant,
				"data-size": size
			});
		}
		function Input({ className = "", ...props }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				...props,
				className: `dsh-usage-state-input ${className}`
			});
		}
		function Switch({ checked, disabled, label, onChange }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
				style: {
					display: "inline-flex",
					alignItems: "center",
					gap: "8px"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					role: "switch",
					className: "dsh-usage-state-switch",
					"aria-checked": checked,
					"aria-label": label,
					disabled,
					onClick: () => {
						if (!disabled) onChange(!checked);
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { "aria-hidden": "true" })
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: label })]
			});
		}
		function Tag({ tone = "neutral", children }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: "dsh-usage-state-tag",
				"data-tone": tone,
				children
			});
		}
		/**
		* Resolve the body element that should own the fixed-position bubble.
		*
		* The composer seat uses `will-change: transform` (and sticky positioning), which
		* makes it the containing block for `position: fixed` descendants. A bubble kept
		* inside that subtree is positioned against the seat, ends up far from the anchor
		* and can flash scrollbars/layout on every hover. Portaling to the owner document's
		* body restores viewport-relative coordinates; it stays hidden until placed.
		*/
		function tooltipPortalTarget(anchor, enabled = true) {
			if (!enabled || anchor === null) return null;
			const body = anchor.ownerDocument?.body;
			return body != null && body.nodeType === 1 ? body : null;
		}
		/**
		* Hover/focus description for a status segment.
		*
		* While closed the bubble stays as a hidden child of the anchor (SSR/test friendly).
		* Once open in a browser it is portaled to the body as a `pointer-events: none`
		* fixed layer, so hovering cannot trigger a leave/enter loop and the composer's
		* transformed ancestor cannot shift it.
		*/
		function Tooltip({ label, side = "top", portal = true, children }) {
			const id = (0, react.useId)();
			const anchor = (0, react.useRef)(null);
			const bubble = (0, react.useRef)(null);
			const hovered = (0, react.useRef)(false);
			const focused = (0, react.useRef)(false);
			const [open, setOpen] = (0, react.useState)(false);
			const [position, setPosition] = (0, react.useState)();
			const close = () => {
				setOpen(false);
				setPosition(void 0);
			};
			(0, react.useEffect)(() => {
				if (!open) return;
				const node = anchor.current;
				const tooltip = bubble.current;
				const document = node?.ownerDocument;
				const view = document?.defaultView;
				if (node === null || tooltip === null || document === void 0 || view === null || view === void 0) return;
				const place = () => {
					const rect = node.getBoundingClientRect();
					const size = tooltip.getBoundingClientRect();
					const below = side === "bottom" ? rect.bottom + size.height <= view.innerHeight - 8 : rect.top - size.height < 8;
					setPosition({
						left: Math.max(8, Math.min(rect.left + (rect.width - size.width) / 2, view.innerWidth - size.width - 8)),
						top: Math.max(8, Math.min(below ? rect.bottom : rect.top - size.height, view.innerHeight - size.height - 8)),
						side: below ? "bottom" : "top"
					});
				};
				const dismiss = (event) => {
					if (event.key === "Escape") close();
				};
				place();
				view.addEventListener("resize", place);
				view.addEventListener("scroll", place, true);
				document.addEventListener("keydown", dismiss);
				return () => {
					view.removeEventListener("resize", place);
					view.removeEventListener("scroll", place, true);
					document.removeEventListener("keydown", dismiss);
				};
			}, [
				open,
				side,
				label
			]);
			const portalTarget = open ? tooltipPortalTarget(anchor.current, portal) : null;
			const tooltip = /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				ref: bubble,
				id,
				role: "tooltip",
				hidden: !open,
				"data-side": position?.side ?? side,
				style: {
					position: "fixed",
					zIndex: 1100,
					pointerEvents: "none",
					left: position?.left ?? 0,
					top: position?.top ?? 0,
					visibility: position === void 0 ? "hidden" : void 0,
					width: "max-content",
					maxWidth: "min(50vw, 360px)",
					paddingTop: (position?.side ?? side) === "bottom" ? "6px" : 0,
					paddingBottom: (position?.side ?? side) === "top" ? "6px" : 0,
					fontSize: "13px",
					lineHeight: "20px",
					fontWeight: 400,
					whiteSpace: "pre-line",
					overflowWrap: "anywhere"
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						display: "block",
						padding: "3px 7px",
						borderRadius: "4px",
						background: "var(--dsw-alias-bg-overlay)",
						color: "var(--dsw-alias-label-primary)",
						border: "1px solid var(--dsw-alias-border-l1)"
					},
					children: label
				})
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				ref: anchor,
				"data-usage-tooltip-anchor": "",
				tabIndex: 0,
				"aria-describedby": id,
				style: { display: "inline-flex" },
				onMouseEnter: () => {
					hovered.current = true;
					setOpen(true);
				},
				onMouseLeave: () => {
					hovered.current = false;
					if (!focused.current) close();
				},
				onFocus: () => {
					focused.current = true;
					setOpen(true);
				},
				onBlur: () => {
					focused.current = false;
					if (!hovered.current) close();
				},
				onKeyDown: (event) => {
					if (event.key === "Escape") close();
				},
				children: [children, portalTarget === null ? tooltip : (0, react_dom.createPortal)(tooltip, portalTarget)]
			});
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
		function asRecord(value) {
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
				const entry = asRecord(raw);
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
			const root = asRecord(value);
			if (root === void 0) return {};
			const sources = {};
			for (const [id, raw] of Object.entries(root)) {
				const entry = asRecord(raw);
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
			const root = asRecord(value) ?? {};
			const defaults = DEFAULT_CONFIG.refresh;
			return {
				intervalMinutes: clampInt(root.intervalMinutes, 1, 1440, defaults.intervalMinutes),
				turnEndDelayMs: clampInt(root.turnEndDelayMs, 0, 6e4, defaults.turnEndDelayMs),
				minIntervalSeconds: clampInt(root.minIntervalSeconds, 0, 3600, defaults.minIntervalSeconds)
			};
		}
		function normalizeDisplay(value) {
			const root = asRecord(value) ?? {};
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
			const root = asRecord(value);
			if (root === void 0) return {};
			const providers = {};
			for (const [id, raw] of Object.entries(root)) {
				const entry = asRecord(raw);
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
			const root = asRecord(raw) ?? {};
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
		/**
		* Display order: the configured order first, then any provider the caller knows
		* about that the order does not mention yet (so a newly configured provider never
		* disappears from the page).
		*/
		function orderProviders(providers, config) {
			const ordered = config.order.filter((provider) => providers.includes(provider));
			const missing = providers.filter((provider) => !ordered.includes(provider));
			return [...ordered, ...missing];
		}
		// src/client/provider-rows.ts
		/**
		* Whether a stored entry that the model catalog does not list still deserves a row.
		* A provider DSH has but whose model list failed is real, just unreadable, so its row
		* stays; one that is routable with zero models looks deleted in DSH's own model list,
		* so its row goes with it.
		*/
		function stillConfigured(registry, provider) {
			return registry.routable.includes(provider) && registry.failed.includes(provider);
		}
		function buildProviderRows(input) {
			const grouped = /* @__PURE__ */ new Map();
			for (const model of input.models) {
				const existing = grouped.get(model.provider);
				if (existing === void 0) grouped.set(model.provider, {
					providerName: model.providerName,
					models: [{
						id: model.model,
						name: model.name
					}]
				});
				else existing.models.push({
					id: model.model,
					name: model.name
				});
			}
			for (const provider of [...input.config.order, ...Object.keys(input.config.providers)]) {
				if (grouped.has(provider)) continue;
				if (input.registry !== void 0 && !stillConfigured(input.registry, provider)) continue;
				grouped.set(provider, {
					providerName: provider,
					models: []
				});
			}
			return orderProviders([...grouped.keys()], input.config).map((provider) => {
				const group = grouped.get(provider);
				const entry = input.config.providers[provider];
				const endpointHint = input.endpointHints?.[provider];
				const resolution = resolveProvider({
					provider,
					config: input.config,
					catalog: input.catalog,
					...endpointHint === void 0 ? {} : { endpointHint }
				});
				const sourceId = resolution.sourceId ?? entry?.sourceId ?? suggestSourceId(provider, entry?.baseUrl ?? endpointHint) ?? null;
				const modes = [
					"auto",
					...(sourceId === null ? void 0 : input.catalog.find((candidate) => candidate.id === sourceId))?.modes ?? ["api", "coding-plan"],
					"hidden"
				];
				return {
					provider,
					providerName: group?.providerName ?? provider,
					models: group?.models ?? [],
					resolution,
					selected: entry?.mode ?? "auto",
					modes: [...new Set(modes)]
				};
			});
		}
		/** Swap a provider with its neighbour; `undefined` when the move is impossible. */
		function reorderProviders(order, provider, delta) {
			const index = order.indexOf(provider);
			if (index < 0) return void 0;
			const target = index + delta;
			if (target < 0 || target >= order.length) return void 0;
			const next = [...order];
			const moved = next[index];
			const displaced = next[target];
			if (moved === void 0 || displaced === void 0) return void 0;
			next[index] = displaced;
			next[target] = moved;
			return next;
		}
		// src/client/hooks.ts
		/** Re-render on every store publication. */
		function useStoreState(store) {
			const [state, setState] = (0, react.useState)(() => store.getSnapshot());
			(0, react.useEffect)(() => store.subscribe(() => setState(store.getSnapshot())), [store]);
			return state;
		}
		/** A settings snapshot, kept current with the host document. */
		function useSettingsValue(scope) {
			const [snapshot, setSnapshot] = (0, react.useState)(() => scope.getSnapshot());
			(0, react.useEffect)(() => scope.subscribe(() => setSnapshot(scope.getSnapshot())), [scope]);
			return snapshot;
		}
		/**
		* A ticking clock, so reset countdowns stay honest without re-rendering on
		* every frame. The client composition has no timer service, so this is a plain
		* interval cleaned up with the effect.
		*/
		function useNow(intervalMs = 3e4) {
			const [now, setNow] = (0, react.useState)(() => Date.now());
			(0, react.useEffect)(() => {
				const timer = setInterval(() => setNow(Date.now()), intervalMs);
				return () => clearInterval(timer);
			}, [intervalMs]);
			return now;
		}
		// src/client/settings-draft.ts
		/** Page-local configuration edits. Only Save crosses the existing form seam. */
		function useSettingsDraft(settings) {
			const snapshot = useSettingsValue(settings);
			const [draft, setDraft] = (0, react.useState)();
			const current = (0, react.useRef)(draft);
			const busy = (0, react.useRef)(false);
			const [pending, setPending] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)();
			const [resetKey, setResetKey] = (0, react.useState)(0);
			const replace = (next) => {
				current.current = next;
				setDraft(next);
			};
			const stage = (ops) => {
				const accepted = settings.getSnapshot();
				if (busy.current || !accepted.writable || accepted.status !== "ready" || accepted.revision === void 0 || ops.length === 0) return;
				const previous = current.current;
				const value = structuredClone(previous?.value ?? accepted.value ?? {});
				for (const op of ops) {
					let parent = value;
					for (const field of op.path.slice(0, -1)) {
						const child = Object.hasOwn(parent, field) ? parent[field] : void 0;
						const next = child !== null && typeof child === "object" && !Array.isArray(child) ? child : {};
						Object.defineProperty(parent, field, {
							value: next,
							enumerable: true,
							writable: true,
							configurable: true
						});
						parent = next;
					}
					const field = op.path.at(-1);
					if (field === void 0) continue;
					if (op.op === "unset") delete parent[field];
					else Object.defineProperty(parent, field, {
						value: structuredClone(op.value),
						enumerable: true,
						writable: true,
						configurable: true
					});
				}
				replace({
					value,
					ops: [...previous?.ops ?? [], ...structuredClone(ops)],
					revision: previous?.revision ?? accepted.revision
				});
				setError(void 0);
			};
			const reset = () => {
				if (busy.current) return;
				replace(void 0);
				setError(void 0);
				setResetKey((key) => key + 1);
			};
			const save = async () => {
				const submitted = current.current;
				const accepted = settings.getSnapshot();
				if (busy.current || submitted === void 0 || !accepted.writable || accepted.status !== "ready") return;
				busy.current = true;
				setPending(true);
				setError(void 0);
				try {
					await settings.mutate(submitted.ops, submitted.revision);
					replace(void 0);
					setResetKey((key) => key + 1);
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : String(cause));
				} finally {
					busy.current = false;
					setPending(false);
				}
			};
			return {
				snapshot,
				config: normalizeConfig(draft?.value ?? snapshot.value ?? {}),
				dirty: draft !== void 0,
				stale: draft !== void 0 && snapshot.revision !== draft.revision,
				pending,
				error,
				resetKey,
				stage,
				save,
				reset
			};
		}
		// src/client/SettingsSection.tsx
		const SECTION = {
			display: "flex",
			flexDirection: "column",
			gap: "8px",
			minWidth: 0
		};
		const ROW = {
			display: "flex",
			alignItems: "center",
			gap: "8px",
			flexWrap: "wrap",
			minWidth: 0
		};
		const MUTED = {
			color: "var(--dsw-alias-label-secondary)",
			fontSize: "12px",
			lineHeight: "18px",
			overflowWrap: "anywhere"
		};
		/**
		* The card header is a two-column grid, never a wrapping flex row: the name
		* column absorbs the squeeze (and ellipsizes) so the controls keep the same
		* right edge on every card, whatever the provider is called.
		*/
		const HEADER = {
			display: "grid",
			gridTemplateColumns: "minmax(0, 1fr) auto",
			alignItems: "center",
			gap: "8px",
			minWidth: 0
		};
		/** The name is already truncated by the time it is painted; the tooltip keeps it readable. */
		const NAME = {
			minWidth: 0,
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap"
		};
		const CONTROLS = {
			display: "flex",
			alignItems: "center",
			gap: "2px",
			flexShrink: 0
		};
		/** Models are listed for orientation only, so the line stays short. */
		const MAX_MODELS_SHOWN = 6;
		function modeLabel(mode, t) {
			if (mode === "account") return t("modeAccount");
			if (mode === "api") return t("modeApi");
			if (mode === "admin") return t("modeAdmin");
			if (mode === "coding-plan") return t("modeCodingPlan");
			if (mode === "hidden") return t("modeHidden");
			return t("modeAuto");
		}
		function windowModeLabel(mode, t) {
			return modeLabel(mode, t);
		}
		function invalidCredentialRef(ref) {
			return ref !== void 0 && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(ref);
		}
		/** Keep partial input text while staging immediately; only the page Save writes. */
		function DraftInput(props) {
			const [draft, setDraft] = (0, react.useState)(props.value);
			const [editing, setEditing] = (0, react.useState)(false);
			const shown = editing ? draft : props.value;
			(0, react.useEffect)(() => {
				setEditing(false);
			}, [props.resetKey]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
				type: props.type ?? "text",
				"aria-label": props.label,
				"aria-invalid": props.invalid,
				value: shown,
				placeholder: props.placeholder,
				disabled: props.disabled,
				onChange: (event) => {
					if (props.disabled) return;
					const value = event.target.value;
					setEditing(true);
					setDraft(value);
					props.onCommit(value.trim());
				},
				onBlur: () => setEditing(false),
				onKeyDown: (event) => {
					if (event.key === "Enter") event.target.blur();
				},
				style: {
					width: props.width ?? "280px",
					maxWidth: "100%"
				}
			});
		}
		/**
		* Credential status and writes for one account. The candidate names are shown on
		* purpose: the user has to know what to call the environment variable or stored
		* credential — and when DSH already provides one, there is nothing to do here.
		*/
		function CredentialPanel(props) {
			const { t } = props;
			const [draftForRef, setDraft] = (0, react.useState)({
				ref: void 0,
				value: ""
			});
			const [note, setNote] = (0, react.useState)(void 0);
			const [pending, setPending] = (0, react.useState)(false);
			const busy = (0, react.useRef)(false);
			const candidates = props.secret === true ? props.description?.secretCandidates ?? [] : props.description?.candidates ?? [];
			const configuredRef = props.secret === true ? props.refOverride ?? props.description?.secretRef ?? candidates.find((candidate) => candidate.configured)?.ref ?? props.refs[0] : props.refOverride ?? props.description?.ref ?? candidates.find((candidate) => candidate.configured)?.ref ?? props.refs[0];
			const draft = draftForRef.ref === configuredRef ? draftForRef.value : "";
			const candidate = candidates.find((value) => value.ref === configuredRef);
			const sameDescription = props.secret === true ? props.description?.secretRef === configuredRef : props.description?.ref === configuredRef;
			const permission = candidate?.writable ?? (sameDescription ? props.description?.writable : void 0);
			const invalidRef = props.refOverride !== void 0 && invalidCredentialRef(props.refOverride);
			const writable = permission === true && !invalidRef;
			const configured = candidate?.configured ?? (sameDescription && (props.secret === true ? props.description?.secretMissing === false : props.description?.configured === true));
			const save = async () => {
				if (busy.current || props.routeChanged || !writable || props.credentials === void 0 || configuredRef === void 0 || draft.trim() === "") return;
				busy.current = true;
				setPending(true);
				setNote(void 0);
				try {
					const result = await props.credentials.set(configuredRef, draft.trim());
					if (!result.ok) {
						setNote(t("credentialFailed", { message: result.error.message }));
						return;
					}
					setDraft({
						ref: configuredRef,
						value: ""
					});
					setNote(t("credentialSaved"));
					props.onChanged();
				} catch (error) {
					setNote(t("credentialFailed", { message: error instanceof Error ? error.message : String(error) }));
				} finally {
					busy.current = false;
					setPending(false);
				}
			};
			const clear = async () => {
				if (busy.current || props.routeChanged || !writable || props.credentials === void 0 || configuredRef === void 0) return;
				busy.current = true;
				setPending(true);
				setNote(void 0);
				try {
					const result = await props.credentials.unset(configuredRef);
					if (!result.ok) {
						setNote(t("credentialFailed", { message: result.error.message }));
						return;
					}
					setNote(t("credentialSaved"));
					props.onChanged();
				} catch (error) {
					setNote(t("credentialFailed", { message: error instanceof Error ? error.message : String(error) }));
				} finally {
					busy.current = false;
					setPending(false);
				}
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					flexDirection: "column",
					gap: "6px"
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: ROW,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t(props.secret === true ? "secretCredential" : props.accessKey === true ? "accessKeyCredential" : props.admin === true ? "adminCredential" : "credential")
							}),
							(candidates.length === 0 ? props.refs.map((ref) => ({
								ref,
								configured: false
							})) : candidates).map((candidate) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								style: ROW,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
									style: { fontSize: "11px" },
									children: candidate.ref
								}), candidate.configured ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: "success",
									children: t("credentialConfigured", { source: candidate.source ?? "" })
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
									tone: "neutral",
									children: t("credentialMissing")
								})]
							}, candidate.ref)),
							invalidRef ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								role: "alert",
								style: MUTED,
								children: t("credentialRefInvalid")
							}) : permission === false ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("credentialLocked")
							}) : permission === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("credentialChecking")
							}) : null
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: ROW,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
								type: "password",
								autoComplete: "off",
								value: draft,
								disabled: pending || props.routeChanged || !writable || props.credentials === void 0,
								placeholder: t("credentialPlaceholder"),
								"aria-label": t(props.secret === true ? "secretCredential" : props.accessKey === true ? "accessKeyCredential" : props.admin === true ? "adminCredential" : "credential"),
								onChange: (event) => {
									if (!pending && !props.routeChanged && writable) setDraft({
										ref: configuredRef,
										value: event.target.value
									});
								},
								style: { maxWidth: "280px" }
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
								size: "sm",
								variant: "primary",
								disabled: pending || props.routeChanged || !writable || props.credentials === void 0 || configuredRef === void 0 || draft.trim() === "",
								onClick: () => void save(),
								children: t("credentialSave")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
								size: "sm",
								variant: "outline",
								disabled: pending || props.routeChanged || !writable || props.credentials === void 0 || configuredRef === void 0 || !configured,
								onClick: () => void clear(),
								children: t("credentialClear")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: MUTED,
						children: props.routeChanged ? t("credentialSaveConfigFirst") : t(props.secret === true ? "secretCredentialHint" : props.admin === true ? "adminCredentialHint" : "credentialHint")
					}),
					note === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						role: "status",
						style: MUTED,
						children: note
					})
				]
			});
		}
		/** What this row currently resolves to, in one short phrase. */
		function resolutionLabel(row, catalog, t) {
			const { resolution } = row;
			if (resolution.reason === "hidden") return t("modeHidden");
			if (resolution.reason === "needs-endpoint") return t("needsEndpoint");
			if (resolution.reason === "unknown-source") return t("unknownSource");
			if (resolution.reason === "capability-unavailable") return t("openaiUsageUnavailable");
			if (resolution.reason === "unsupported" || resolution.mode === null || resolution.sourceId === null) return t("modeUnsupported");
			const target = `${catalog.find((entry) => entry.id === resolution.sourceId)?.displayName ?? resolution.sourceId} · ${windowModeLabel(resolution.mode, t)}`;
			return resolution.reason === "auto" ? t("detectedAs", { target }) : t("showsAs", { target });
		}
		function ProviderCard(props) {
			const { t, row } = props;
			const entry = props.config.providers[row.provider];
			const resolvedSource = row.resolution.sourceId === null ? void 0 : props.catalog.find((candidate) => candidate.id === row.resolution.sourceId);
			const refMode = row.resolution.mode ?? resolvedSource?.modes[0];
			const refs = refMode === void 0 ? [] : [...resolvedSource?.credentialRefs[refMode] ?? []];
			const secretRefs = refMode === void 0 ? [] : [...resolvedSource?.secretCredentialRefs?.[refMode] ?? []];
			const accountMode = row.resolution.mode === "account";
			const adminMode = row.selected === "admin";
			const modelNames = row.models.map((model) => model.name);
			const listed = modelNames.slice(0, MAX_MODELS_SHOWN).join(" · ");
			const suffix = modelNames.length > MAX_MODELS_SHOWN ? ", …" : "";
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-usage-provider": row.provider,
				style: {
					...SECTION,
					gap: "4px",
					padding: "9px 0",
					borderBottom: "1px solid var(--dsw-alias-border-l2)"
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: HEADER,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							style: NAME,
							title: row.providerName === row.provider ? row.providerName : `${row.providerName} · ${row.provider}`,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: row.providerName }), row.providerName === row.provider ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								style: MUTED,
								children: [" ", row.provider]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							style: CONTROLS,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
									size: "sm",
									variant: "ghost",
									"aria-label": t("moveUp"),
									disabled: props.disabled || props.index === 0,
									onClick: () => props.onMove(-1),
									children: "↑"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
									size: "sm",
									variant: "ghost",
									"aria-label": t("moveDown"),
									disabled: props.disabled || props.index === props.total - 1,
									onClick: () => props.onMove(1),
									children: "↓"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
									className: "dsh-usage-state-select",
									"aria-label": t("modeSelectLabel", { provider: row.providerName }),
									disabled: props.disabled,
									value: row.selected,
									onChange: (event) => {
										const mode = event.target.value;
										if (!props.disabled && row.modes.includes(mode)) props.onMode(mode);
									},
									style: { width: "min(34vw, 150px)" },
									children: [row.modes.includes(row.selected) ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
										value: row.selected,
										disabled: true,
										children: [
											modeLabel(row.selected, t),
											" — ",
											t("modeUnsupported")
										]
									}), row.modes.map((mode) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: mode,
										children: modeLabel(mode, t)
									}, mode))]
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						style: MUTED,
						children: [
							row.resolution.reason === "capability-unavailable" ? t("state.capability-unavailable") : resolutionLabel(row, props.catalog, t),
							accountMode ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" · ", t(props.description?.configured ? "accountConnected" : "accountSignInRequired")] }) : null,
							resolvedSource?.unavailable === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" · ", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
								href: resolvedSource.unavailable.billingUrl,
								target: "_blank",
								rel: "noopener noreferrer",
								style: { color: "inherit" },
								children: t("openaiBilling")
							})] })
						]
					}),
					props.failure === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						style: MUTED,
						children: [
							"⚠ ",
							t(accountMode && props.failure.kind === "config" ? "accountSignInRequired" : accountMode && props.failure.kind === "auth" ? "accountAuthFailed" : `error.${props.failure.kind}`),
							props.failure.detail === void 0 ? "" : ` — ${props.failure.detail}`
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("summary", {
						style: {
							...MUTED,
							cursor: "pointer"
						},
						children: [
							t("advanced"),
							" · ",
							t("modelCount", { count: modelNames.length })
						]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							...SECTION,
							padding: "8px 0 2px"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: modelNames.length === 0 ? t("noModels") : t("modelsPrefix", { list: `${listed}${suffix}` })
							}),
							adminMode || resolvedSource?.unavailable === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("openaiUsageUnavailable")
							}) }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: ROW,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: t("sourceLabel")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
									className: "dsh-usage-state-select",
									"aria-label": t("sourceLabel"),
									disabled: props.disabled,
									value: entry?.sourceId ?? "",
									onChange: (event) => {
										if (props.disabled) return;
										const value = event.target.value;
										if (value === "") props.onClearField([
											"providers",
											row.provider,
											"sourceId"
										]);
										else props.onField([
											"providers",
											row.provider,
											"sourceId"
										], value);
									},
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "",
										children: t("sourceAuto")
									}), props.catalog.map((candidate) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: candidate.id,
										children: candidate.displayName
									}, candidate.id))]
								})]
							}),
							adminMode ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: t("adminWarning")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: ROW,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: MUTED,
										children: t("adminKeyRef")
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
										resetKey: props.resetKey,
										disabled: props.disabled,
										value: entry?.adminKeyRef ?? "",
										invalid: invalidCredentialRef(entry?.adminKeyRef),
										label: t("adminKeyRef"),
										width: "220px",
										onCommit: (value) => {
											if (value === "") props.onClearField([
												"providers",
												row.provider,
												"adminKeyRef"
											]);
											else props.onField([
												"providers",
												row.provider,
												"adminKeyRef"
											], value);
										}
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: t("adminKeyRefHint")
								}),
								entry?.adminKeyRef === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									role: "status",
									style: MUTED,
									children: t("adminKeyRefRequired")
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CredentialPanel, {
									t,
									admin: true,
									refs: [entry.adminKeyRef],
									refOverride: entry.adminKeyRef,
									description: props.description,
									credentials: props.credentials,
									routeChanged: props.credentialRouteChanged,
									onChanged: props.onCredentialChanged
								})
							] }) : accountMode ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("accountHint")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [resolvedSource?.fixedBaseUrl === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("fixedEndpointHint")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: ROW,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: MUTED,
										children: t("baseUrl")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
										resetKey: props.resetKey,
										disabled: props.disabled,
										value: entry?.baseUrl ?? "",
										label: t("baseUrl"),
										placeholder: row.resolution.baseUrl ?? (row.resolution.mode === null ? t("baseUrlPlaceholder") : resolvedSource?.defaultBaseUrl[row.resolution.mode] ?? t("baseUrlPlaceholder")),
										width: "320px",
										onCommit: (value) => {
											if (value === "") props.onClearField([
												"providers",
												row.provider,
												"baseUrl"
											]);
											else props.onField([
												"providers",
												row.provider,
												"baseUrl"
											], value);
										}
									}),
									row.resolution.baseUrl !== void 0 && row.resolution.baseUrlPinned !== true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: MUTED,
										children: t("baseUrlInherited", { baseUrl: row.resolution.baseUrl })
									}) : null,
									resolvedSource?.requiresBaseUrl === true && row.resolution.baseUrl === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
										tone: "warning",
										children: t("baseUrlRequired")
									}) : null
								]
							}), resolvedSource?.unavailable !== void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: ROW,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: MUTED,
											children: t("apiKeyRef")
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
											resetKey: props.resetKey,
											disabled: props.disabled,
											value: entry?.apiKeyRef ?? "",
											invalid: invalidCredentialRef(row.resolution.apiKeyRef),
											label: t("apiKeyRef"),
											width: "220px",
											onCommit: (value) => {
												if (value === "") props.onClearField([
													"providers",
													row.provider,
													"apiKeyRef"
												]);
												else props.onField([
													"providers",
													row.provider,
													"apiKeyRef"
												], value);
											}
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: MUTED,
											children: t("apiKeyRefHint")
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CredentialPanel, {
									t,
									accessKey: secretRefs.length > 0,
									refs,
									refOverride: row.resolution.apiKeyRef,
									description: props.description,
									credentials: props.credentials,
									routeChanged: props.credentialRouteChanged,
									onChanged: props.onCredentialChanged
								}),
								secretRefs.length === 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: ROW,
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												style: MUTED,
												children: t("secretKeyRef")
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
												resetKey: props.resetKey,
												disabled: props.disabled,
												value: entry?.secretKeyRef ?? "",
												invalid: invalidCredentialRef(row.resolution.secretKeyRef),
												label: t("secretKeyRef"),
												width: "220px",
												onCommit: (value) => {
													if (value === "") props.onClearField([
														"providers",
														row.provider,
														"secretKeyRef"
													]);
													else props.onField([
														"providers",
														row.provider,
														"secretKeyRef"
													], value);
												}
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												style: MUTED,
												children: t("secretKeyRefHint")
											})
										]
									}),
									props.description?.secretMissing === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										style: ROW,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tag, {
											tone: "warning",
											children: t("secretKeyMissing")
										})
									}) : null,
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CredentialPanel, {
										t,
										secret: true,
										refs: secretRefs,
										refOverride: row.resolution.secretKeyRef,
										description: props.description,
										credentials: props.credentials,
										routeChanged: props.credentialRouteChanged,
										onChanged: props.onCredentialChanged
									})
								] })
							] })] })
						]
					})] })
				]
			});
		}
		/**
		* The plugin's settings page: one row per provider. The reading is account-level,
		* so per-model configuration was both long and redundant. Everything the plugin
		* can work out on its own — which source, which mode, which key — is left to
		* "auto"; only deviations are written to the settings document.
		*/
		function SettingsSection(props) {
			const { t } = props;
			const draft = useSettingsDraft(props.settings);
			const { snapshot, config } = draft;
			const state = useStoreState(props.usageState);
			(0, react.useEffect)(() => {
				props.usageState.refreshModels();
				props.usageState.refreshCredentials();
			}, [props.usageState]);
			if (snapshot.status === "unavailable") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				style: MUTED,
				children: t("unavailable")
			});
			const accepted = normalizeConfig(snapshot.value ?? {});
			const disabled = draft.pending || !snapshot.writable || snapshot.status !== "ready" || snapshot.revision === void 0;
			const routing = (config, provider) => {
				const entry = config.providers[provider];
				const target = resolveProvider({
					provider,
					config,
					catalog: state.catalog,
					endpointHint: state.endpointHints?.[provider]
				});
				return JSON.stringify([
					entry?.mode ?? "auto",
					entry?.sourceId,
					entry?.baseUrl,
					entry?.apiKeyRef,
					entry?.secretKeyRef,
					entry?.adminKeyRef,
					target.sourceId,
					target.mode,
					target.baseUrl,
					target.apiKeyRef,
					target.secretKeyRef
				]);
			};
			const rows = buildProviderRows({
				models: state.models,
				config,
				catalog: state.catalog,
				registry: state.modelRegistry,
				endpointHints: state.endpointHints
			});
			const invalidRefs = rows.some((row) => invalidCredentialRef(row.selected === "admin" ? config.providers[row.provider]?.adminKeyRef : row.resolution.apiKeyRef) || invalidCredentialRef(config.providers[row.provider]?.secretKeyRef));
			const write = (path, value) => draft.stage([{
				op: "set",
				path,
				value
			}]);
			const clear = (path) => draft.stage([{
				op: "unset",
				path
			}]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-usage-state-settings",
				style: {
					...SECTION,
					gap: "18px",
					width: "100%",
					maxWidth: "760px",
					fontSize: "13px"
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ControlStyles, {}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
						style: {
							...SECTION,
							gap: "6px"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: ROW,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
									size: "sm",
									variant: "outline",
									onClick: () => void props.usageState.refresh(true),
									children: t("refreshNow")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: state.checkedAt === void 0 ? t("neverChecked") : t("lastChecked", { time: new Date(state.checkedAt).toLocaleTimeString() })
								}),
								state.error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: t("refreshFailed", { message: state.error })
								}),
								state.modelsError === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: state.modelsError
								}),
								state.credentialsError === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: t("credentialFailed", { message: state.credentialsError })
								})
							]
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						style: {
							...SECTION,
							gap: "2px"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("sectionProviders") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("sectionProvidersHint")
							}),
							rows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: MUTED,
								children: t("empty")
							}) : null,
							rows.map((row, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProviderCard, {
								t,
								row,
								config,
								catalog: state.catalog,
								credentials: props.credentials,
								description: row.resolution.key === void 0 ? void 0 : state.credentials[row.resolution.key],
								failure: row.resolution.key === void 0 ? void 0 : state.snapshots[row.resolution.key]?.error,
								index,
								total: rows.length,
								disabled,
								resetKey: draft.resetKey,
								credentialRouteChanged: routing(config, row.provider) !== routing(accepted, row.provider),
								onMode: (mode) => write([
									"providers",
									row.provider,
									"mode"
								], mode),
								onMove: (delta) => {
									const next = reorderProviders(rows.map((candidate) => candidate.provider), row.provider, delta);
									if (next !== void 0) write(["order"], next);
								},
								onField: (path, value) => write(path, value),
								onClearField: (path) => clear(path),
								onCredentialChanged: () => {
									props.usageState.invalidate();
									props.usageState.refreshCredentials();
									props.usageState.refresh(true);
								}
							}, row.provider))
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
						style: SECTION,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("sectionDisplay") }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: ROW,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: MUTED,
										children: t("thresholdWarn")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
										type: "number",
										resetKey: draft.resetKey,
										disabled,
										value: String(config.display.thresholdWarnPercent),
										label: t("thresholdWarn"),
										width: "90px",
										onCommit: (value) => write(["display", "thresholdWarnPercent"], Number(value))
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: MUTED,
										children: t("thresholdCritical")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
										type: "number",
										resetKey: draft.resetKey,
										disabled,
										value: String(config.display.thresholdCriticalPercent),
										label: t("thresholdCritical"),
										width: "90px",
										onCommit: (value) => write(["display", "thresholdCriticalPercent"], Number(value))
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: ROW,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: MUTED,
									children: t("intervalMinutes")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DraftInput, {
									type: "number",
									resetKey: draft.resetKey,
									disabled,
									value: String(config.refresh.intervalMinutes),
									label: t("intervalMinutes"),
									width: "90px",
									onCommit: (value) => write(["refresh", "intervalMinutes"], Number(value))
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Switch, {
								disabled,
								checked: config.display.progressBar,
								label: t("progressBar"),
								onChange: (next) => write(["display", "progressBar"], next)
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("footer", {
						style: {
							...SECTION,
							gap: "6px",
							borderTop: "1px solid var(--dsw-alias-border-l2)",
							paddingTop: "10px"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: ROW,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
										size: "sm",
										variant: "primary",
										disabled: disabled || !draft.dirty || invalidRefs,
										onClick: () => {
											if (!invalidRefs) draft.save();
										},
										children: t(draft.pending ? "settingsSaving" : "settingsSave")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
										size: "sm",
										variant: "ghost",
										disabled: draft.pending || !draft.dirty,
										onClick: draft.reset,
										children: t("settingsReset")
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: MUTED,
										children: t(!snapshot.writable ? "settingsReadOnly" : draft.dirty ? "settingsDirty" : "settingsPristine")
									})
								]
							}),
							invalidRefs ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								role: "alert",
								style: MUTED,
								children: t("credentialRefInvalid")
							}) : null,
							draft.stale ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								role: "status",
								style: MUTED,
								children: t("settingsStale")
							}) : null,
							draft.error === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								role: "alert",
								style: {
									...MUTED,
									color: "var(--dsw-alias-state-error-primary)"
								},
								children: t("settingsFailed", { message: draft.error })
							})
						]
					})
				]
			});
		}
		// src/shared/period.ts
		/** UTC calendar-month start, independent of the Host/Client local time zone. */
		function utcMonthStart(now) {
			const date = new Date(now);
			return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
		}
		// src/shared/display.ts
		const OPENAI_BILLING_URL = "https://platform.openai.com/settings/organization/billing/overview";
		const CURRENCY_SYMBOLS = {
			CNY: "¥",
			USD: "$"
		};
		/** `¥66.28`, `$6.80`, `EUR 1.50`; an unknown code keeps its numeric form. */
		function formatBalance(balance) {
			const amount = balance.amount.toFixed(2);
			const currency = balance.currency.trim().toUpperCase();
			if (currency === "") return amount;
			const symbol = CURRENCY_SYMBOLS[currency];
			return symbol === void 0 ? `${currency} ${amount}` : `${symbol}${amount}`;
		}
		/** One decimal only when it carries information: `42%`, `42.5%`. */
		function formatPercent(percent) {
			const rounded = Math.round(percent * 10) / 10;
			return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
		}
		/** Compact, language-neutral age of a kept reading: `45s`, `12m`, `4h12m`, `3d`. */
		function formatAge(since, now) {
			return formatCountdown(now, since) ?? "0s";
		}
		/** Compact, language-neutral remaining time: `5d`, `3d4h`, `4h12m`, `12m`, `45s`. */
		function formatCountdown(resetsAt, now) {
			if (resetsAt === void 0) return void 0;
			const seconds = Math.floor(Math.max(0, resetsAt - now) / 1e3);
			const days = Math.floor(seconds / 86400);
			if (days >= 1) {
				const hours = Math.floor(seconds % 86400 / 3600);
				return hours === 0 ? `${days}d` : `${days}d${hours}h`;
			}
			const hours = Math.floor(seconds / 3600);
			if (hours >= 1) return `${hours}h${Math.floor(seconds % 3600 / 60)}m`;
			const minutes = Math.floor(seconds / 60);
			return minutes >= 1 ? `${minutes}m` : `${seconds}s`;
		}
		function severityOf(usedPercent, display) {
			if (usedPercent >= display.thresholdCriticalPercent) return "critical";
			if (usedPercent >= display.thresholdWarnPercent) return "warn";
			return "normal";
		}
		/**
		* The status line's content, as data: numbers formatted, states named, nothing
		* localized. The browser turns `state` and window ids into copy.
		*
		* A stale reading stays visible (with the label flagged) because hiding it would
		* look like "no usage"; a failure with no previous reading shows the error state
		* instead of a misleading zero.
		*/
		function describeStatus(input) {
			const { status, snapshot, display, now } = input;
			if (status.kind === "hidden") return [];
			if (status.kind === "loading") return [{
				kind: "state",
				state: "loading"
			}];
			if (status.kind === "unconfigured") return [{
				kind: "state",
				state: "unconfigured"
			}];
			if (status.kind === "needs-endpoint") return [{
				kind: "state",
				state: "needs-endpoint"
			}];
			if (status.kind === "unsupported") return [{
				kind: "state",
				state: "unsupported"
			}];
			if (status.kind === "capability-unavailable") return [{
				kind: "state",
				state: "capability-unavailable"
			}];
			if (snapshot?.currentMonthSpend !== void 0 && snapshot.currentMonthSpend.monthStart !== utcMonthStart(now)) return [{
				kind: "label",
				text: input.sourceLabel
			}, {
				kind: "state",
				state: "loading"
			}];
			const label = snapshot?.stale === true ? {
				kind: "label",
				text: input.sourceLabel,
				stale: true,
				staleSince: snapshot.fetchedAt,
				...snapshot.error === void 0 ? {} : { errorKind: snapshot.error.kind },
				...snapshot.error?.detail === void 0 ? {} : { errorDetail: snapshot.error.detail }
			} : {
				kind: "label",
				text: input.sourceLabel
			};
			if (snapshot === void 0) return [label, {
				kind: "state",
				state: "loading"
			}];
			if (snapshot.balances.length === 0 && snapshot.windows.length === 0 && snapshot.currentMonthSpend === void 0) return [label, snapshot.error === void 0 ? {
				kind: "state",
				state: "loading"
			} : {
				kind: "state",
				state: "error",
				errorKind: snapshot.error.kind,
				...snapshot.error.detail === void 0 ? {} : { errorDetail: snapshot.error.detail }
			}];
			const segments = [label];
			if (snapshot.currentMonthSpend !== void 0) {
				const spend = snapshot.currentMonthSpend;
				segments.push({
					kind: "spend",
					...spend,
					amount: spend.amount === null ? null : formatBalance({
						amount: spend.amount,
						currency: spend.currency
					})
				});
			}
			for (const balance of snapshot.balances) segments.push({
				kind: "balance",
				amount: formatBalance(balance),
				currency: balance.currency,
				...balance.granted === void 0 ? {} : { granted: balance.granted },
				...balance.toppedUp === void 0 ? {} : { toppedUp: balance.toppedUp }
			});
			for (const window of snapshot.windows) {
				const segment = {
					kind: "window",
					windowId: window.id,
					percent: formatPercent(window.usedPercent),
					severity: severityOf(window.usedPercent, display)
				};
				if (window.resetsAt !== void 0 && window.resetsAt > now) segment.resetsAt = window.resetsAt;
				if (display.progressBar) segment.progress = Math.min(100, Math.max(0, window.usedPercent));
				segments.push(segment);
			}
			return segments;
		}
		// src/client/status-text.ts
		/**
		* Window ids are data, not copy: `5h` is the same in every language. When the
		* dictionary has no entry the raw id is shown rather than the lookup key.
		*/
		function windowLabel(id, t) {
			const key = `window.${id}`;
			const text = t(key);
			return text === key ? id : text;
		}
		/** Join the pieces of a tooltip, dropping the ones that do not apply. */
		function tooltipOf(pieces) {
			const present = pieces.filter((piece) => piece !== void 0 && piece !== "");
			return present.length === 0 ? void 0 : present.join(" · ");
		}
		function failureReason(kind, detail, t) {
			if (kind === void 0) return detail;
			return detail === void 0 ? t(`error.${kind}`) : `${t(`error.${kind}`)}: ${detail}`;
		}
		function localTime(epochMs) {
			return new Date(epochMs).toLocaleTimeString();
		}
		/**
		* Turn the host's language-neutral segments into render-ready parts.
		*
		* Every part also carries a tooltip: the line has room for one number per window,
		* while the useful context (which source and mode this reading belongs to, when it
		* was last refreshed, when a window resets, how a balance splits) does not fit.
		*/
		function statusParts(input) {
			const { segments, t, now, sourceLabel, modeLabel } = input;
			const context = tooltipOf([sourceLabel === void 0 ? void 0 : t("tipSource", { source: sourceLabel }), modeLabel === void 0 ? void 0 : t("tipMode", { mode: modeLabel })]);
			const parts = [];
			for (const segment of segments) switch (segment.kind) {
				case "label": {
					const staleHint = segment.stale === true ? t("staleHint") : void 0;
					const tooltip = tooltipOf([
						staleHint,
						segment.staleSince === void 0 ? void 0 : t("tipUpdated", { age: formatAge(segment.staleSince, now) }),
						failureReason(segment.errorKind, segment.errorDetail, t),
						context
					]);
					parts.push({
						kind: "label",
						text: segment.text,
						stale: segment.stale === true,
						...tooltip === void 0 ? {} : { tooltip }
					});
					if (segment.staleSince !== void 0) parts.push({
						kind: "age",
						text: t("staleAgo", { age: formatAge(segment.staleSince, now) }),
						...staleHint === void 0 ? {} : { tooltip: staleHint }
					});
					break;
				}
				case "balance": {
					const split = segment.granted === void 0 && segment.toppedUp === void 0 ? void 0 : t("tipBalanceSplit", {
						granted: segment.granted === void 0 ? "—" : String(segment.granted),
						toppedUp: segment.toppedUp === void 0 ? "—" : String(segment.toppedUp)
					});
					parts.push({
						kind: "balance",
						text: segment.amount,
						currency: segment.currency,
						...tooltipOf([split, context]) === void 0 ? {} : { tooltip: tooltipOf([split, context]) }
					});
					break;
				}
				case "spend": {
					const start = new Date(segment.monthStart).toISOString();
					const end = new Date(segment.monthEnd).toISOString();
					parts.push({
						kind: "spend",
						text: t("organizationSpend", {
							month: start.slice(0, 7),
							amount: segment.amount ?? t("spendNoData")
						}),
						tooltip: tooltipOf([
							t("tipSpendPeriod", {
								start,
								end
							}),
							input.fetchedAt === void 0 ? void 0 : t("tipSpendAsOf", { time: new Date(input.fetchedAt).toISOString() }),
							t("tipSpendScope"),
							t("tipSpendCaveat"),
							context
						])
					});
					break;
				}
				case "window": {
					const countdown = formatCountdown(segment.resetsAt, now);
					const resetHint = segment.resetsAt === void 0 ? void 0 : t("tipResets", { time: localTime(segment.resetsAt) });
					parts.push({
						kind: "window",
						id: segment.windowId,
						text: `${windowLabel(segment.windowId, t)} ${segment.percent}`,
						percent: segment.percent,
						severity: segment.severity,
						...countdown === void 0 ? {} : { countdown },
						...segment.progress === void 0 ? {} : { progress: segment.progress },
						...tooltipOf([resetHint, context]) === void 0 ? {} : { tooltip: tooltipOf([resetHint, context]) }
					});
					break;
				}
				case "state": {
					const reason = segment.state === "capability-unavailable" ? t("openaiUsageUnavailable") : failureReason(segment.errorKind, segment.errorDetail, t);
					parts.push({
						kind: "state",
						state: segment.state,
						text: t(`state.${segment.state}`),
						...segment.errorKind === void 0 ? {} : { errorKind: segment.errorKind },
						...segment.errorDetail === void 0 ? {} : { errorDetail: segment.errorDetail },
						...tooltipOf([reason, context]) === void 0 ? {} : { tooltip: tooltipOf([reason, context]) }
					});
					break;
				}
			}
			return parts;
		}
		// src/client/StatusLine.tsx
		/**
		* The composer mount point: one full-width line in the composer stack, directly
		* above the input card.
		*
		* `conversation.input.dock` is a stretched column child (`.composerStack` is a column
		* flex with no `align-items`), so the width comes from the card's own custom
		* property, exactly like the platform's queued-message dock in that slot. It is
		* **not** the row below the card: `conversation.composer.dock` there is one centered
		* flex row shared with the platform's stats pill and the context meter, where a
		* contribution can only ever be a pill beside them (revisions 19 and 20).
		*/
		const DOCK_STYLE = {
			display: "flex",
			alignItems: "center",
			justifyContent: "center",
			gap: "6px",
			/**
			* Exactly the typography the platform's own stats row uses under the card
			* (`StatsPills.module.css`, `.root`), copied expression for expression:
			*
			*   font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px)
			*   line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px))
			*
			* `font: inherit` looked right in the dock row (the platform's pills inherit there)
			* but not above the card: this element is a child of `.composerStack`, so it
			* inherited the *input card's* `--dsh-content-font-size` (14px) and rendered a size
			* larger than the row below it. Font family is deliberately left alone, so a
			* UI-font plugin still applies.
			*/
			fontSize: "calc(var(--dsh-content-font-size-secondary, 13px) - 1px)",
			lineHeight: "calc(20px + var(--dsh-content-font-delta-secondary, 0px))",
			fontVariantNumeric: "tabular-nums",
			whiteSpace: "nowrap",
			flexWrap: "wrap",
			rowGap: "2px",
			width: "100%",
			maxWidth: "var(--dsh-composer-card-max-width)",
			margin: "0 auto",
			padding: "0 var(--dsh-composer-side-clearance)"
		};
		const LABEL_STYLE = { color: "var(--dsw-alias-label-tertiary)" };
		const SEPARATOR_STYLE = { color: "var(--dsw-alias-separator-primary, var(--dsw-alias-label-dimmed))" };
		/**
		* One segment and the separator that introduces it, boxed together.
		*
		* The line wraps between these boxes, never inside one: with the separator as a
		* sibling of the segments, a wrap ended a line on a dangling `·` while the segment it
		* introduces moved to the next line.
		*/
		const PART_STYLE = {
			display: "inline-flex",
			alignItems: "center",
			gap: "6px"
		};
		/**
		* The platform's own ring geometry (`ContextMeter.module.css`): a 14x14 viewBox with
		* two circles of radius 5.5 and a 2px stroke, the filled one rotated so the arc
		* starts at twelve o'clock.
		*/
		const RING_RADIUS = 5.5;
		const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
		/**
		* How full a window is, drawn rather than typed.
		*
		* This replaced an eight-cell `█`/`░` text bar. Those glyphs are not covered by the
		* shell's UI font, so a fallback served them at roughly twice the advance width and
		* three bars wrapped the line — and pinning them to a monospace stack only made the
		* width predictable, not small. An SVG ring has no glyph metrics at all, and it
		* matches the context meter sitting in the platform's stats row.
		*
		* The stroke uses `currentColor`, so the severity colour on the segment carries into
		* the ring; the track copies the platform's `--dsw-alias-border-l3`.
		*/
		function ProgressRing({ percent }) {
			const filled = RING_CIRCUMFERENCE * Math.min(100, Math.max(0, percent)) / 100;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				viewBox: "0 0 14 14",
				width: "14",
				height: "14",
				"aria-hidden": "true",
				style: { flex: "none" },
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "7",
					cy: "7",
					r: RING_RADIUS,
					fill: "none",
					stroke: "var(--dsw-alias-border-l3)",
					strokeWidth: "2"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
					cx: "7",
					cy: "7",
					r: RING_RADIUS,
					fill: "none",
					stroke: "currentColor",
					strokeWidth: "2",
					strokeLinecap: "round",
					strokeDasharray: `${filled} ${RING_CIRCUMFERENCE}`,
					transform: "rotate(-90 7 7)"
				})]
			});
		}
		function severityColor(severity) {
			if (severity === "critical") return "var(--dsw-alias-state-error-primary)";
			if (severity === "warn") return "var(--dsw-alias-state-warn-primary)";
			return "var(--dsw-alias-label-secondary)";
		}
		/** Wrap one part in the plugin tooltip when it has something more to say. */
		function withTooltip(node, tooltip, key) {
			if (tooltip === void 0) return node;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Tooltip, {
				label: tooltip,
				side: "top",
				children: node
			}, `tip-${key}`);
		}
		function renderPart(part, t, key) {
			switch (part.kind) {
				case "label": return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: LABEL_STYLE,
					children: [part.stale ? "⚠ " : "", part.text]
				}, key);
				case "age": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: LABEL_STYLE,
					children: part.text
				}, key);
				case "balance":
				case "spend": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: { color: "var(--dsw-alias-label-secondary)" },
					children: part.text
				}, key);
				case "window": return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: {
						color: severityColor(part.severity),
						display: "inline-flex",
						alignItems: "center",
						gap: "4px"
					},
					children: [
						part.progress === void 0 ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProgressRing, { percent: part.progress }),
						part.text,
						part.countdown === void 0 ? "" : ` (${part.countdown})`
					]
				}, key);
				case "state": return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: LABEL_STYLE,
					children: [part.text, part.state === "capability-unavailable" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" · ", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
						href: OPENAI_BILLING_URL,
						target: "_blank",
						rel: "noopener noreferrer",
						style: { color: "inherit" },
						children: t("openaiBilling")
					})] }) : null]
				}, key);
			}
		}
		/** Map a provider resolution onto what the line can say about it. */
		function statusOf(resolution, catalogEmpty) {
			switch (resolution.reason) {
				case "hidden": return { kind: "hidden" };
				case "needs-endpoint": return { kind: "needs-endpoint" };
				case "capability-unavailable": return { kind: "capability-unavailable" };
				case "unknown-source":
				case "unsupported":
					if (resolution.sourceId === null) return { kind: "unconfigured" };
					if (catalogEmpty) return { kind: "loading" };
					return { kind: "unsupported" };
				case "auto":
				case "configured":
					if (resolution.key === void 0 || resolution.sourceId === null || resolution.mode === null) return { kind: "unconfigured" };
					return {
						kind: "ready",
						key: resolution.key,
						sourceId: resolution.sourceId,
						mode: resolution.mode
					};
			}
		}
		/**
		* One read-only usage line: balance in API mode, 5h/7d quota in coding-plan mode.
		*
		* It reports the account's **current** reading, so it has exactly one home: the
		* line above the composer. There is no per-turn copy — an account-level number
		* cannot honestly describe a single turn (see `slots.ts`).
		*/
		function StatusLine(props) {
			const t = props.t;
			const now = useNow(3e4);
			const state = useStoreState(props.usageState);
			const config = useSettingsValue(props.settings).value;
			const selection = props.useProjection?.("modelSelection");
			const current = selection?.next ?? selection?.lastUsed ?? null;
			if (config === void 0 || current === null) return null;
			const status = statusOf(resolveProvider({
				provider: current.provider,
				config,
				catalog: state.catalog,
				endpointHint: state.endpointHints?.[current.provider]
			}), state.catalog.length === 0);
			if (status.kind === "hidden") return null;
			const kept = status.kind === "ready" ? state.snapshots[status.key] : void 0;
			const snapshot = kept === void 0 || state.error === void 0 ? kept : {
				...kept,
				stale: true,
				error: {
					kind: "network",
					detail: state.error
				}
			};
			const sourceLabel = status.kind === "ready" ? state.catalog.find((entry) => entry.id === status.sourceId)?.displayName ?? status.sourceId : "";
			const fullParts = statusParts({
				segments: state.catalog.length === 0 && state.status === "error" && state.error !== void 0 ? [{
					kind: "state",
					state: "error",
					errorDetail: state.error
				}] : describeStatus({
					sourceLabel,
					status,
					snapshot,
					display: config.display,
					now
				}),
				t: status.kind === "ready" && status.mode === "account" ? (key, params) => t(key === "error.config" ? "accountSignInRequired" : key === "error.auth" ? "accountAuthFailed" : key, params) : t,
				now,
				...snapshot === void 0 ? {} : { fetchedAt: snapshot.fetchedAt },
				...sourceLabel === "" ? {} : { sourceLabel },
				...status.kind === "ready" ? { modeLabel: status.mode === "account" ? t("modeAccount") : status.mode === "api" ? t("modeApi") : status.mode === "admin" ? t("modeAdmin") : t("modeCodingPlan") } : {}
			});
			if (fullParts.length === 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-usage-state": "dock",
				style: DOCK_STYLE,
				children: fullParts.map((part, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					"data-usage-part": index === 0 ? "first" : "following",
					style: PART_STYLE,
					children: [index > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: SEPARATOR_STYLE,
						"aria-hidden": "true",
						children: "·"
					}) : null, withTooltip(renderPart(part, t, index), part.tooltip, index)]
				}, index))
			});
		}
		// src/client/locales.ts
		const LOCALE_NS = "usage-state";
		const zh = {
			nav: "余额与额度",
			title: "余额与额度",
			intro: "为每个供应商选择显示账户余额（账号登录或 API Key 模式）或套餐额度（Coding Plan 模式）。数据由宿主定时刷新，密钥交给 DSH 凭据库保存，本插件不另存明文。",
			refreshNow: "立即刷新",
			refreshing: "刷新中…",
			lastChecked: "更新于 {time}",
			neverChecked: "尚未获取",
			configSummary: "展示当前供应商的账户余额与 Coding Plan 额度。",
			settingsSave: "保存设置",
			settingsReset: "重置",
			settingsDirty: "有未保存的修改；保存后才会生效。",
			settingsPristine: "更改设置后保存；离开页面会丢弃未保存的修改。",
			settingsStale: "设置已在别处更新。草稿仍保留，保存可能被拒绝；请重置后重新编辑。",
			settingsSaving: "保存中…",
			settingsReadOnly: "当前设置只读。",
			modeSelectLabel: "{provider} 的显示模式",
			modelCount: "{count} 个模型",
			credentialSaveConfigFirst: "供应商路由有未保存的修改，请先保存设置，再修改密钥。",
			unavailable: "当前连接不支持读写设置。",
			empty: "还没有发现任何供应商。请先在 DSH 里配置模型供应商。",
			sectionProviders: "供应商",
			sectionProvidersHint: "每个供应商设置一次；默认「自动」识别数据源，保存后生效。",
			sectionDisplay: "显示",
			modeAuto: "自动",
			modeApi: "API Key 余额",
			modeAdmin: "组织月消费（Admin Key）",
			adminCredential: "Admin Key",
			adminWarning: "Admin Key 权限较高，请创建专用密钥，仅授予只读 Usage 权限。只查询组织消费，不读取预付余额或 ChatGPT/Codex 订阅额度。",
			adminKeyRef: "Admin 凭据名（必填）",
			adminKeyRefHint: "只使用显式指定的 Admin 凭据；不自动发现，不复用推理 API Key 或供应商接口地址。",
			adminKeyRefRequired: "请先填写专用 Admin 凭据名并保存设置，再粘贴 Admin Key。",
			adminCredentialHint: "Admin Key 立即写入 DSH 凭据库，不属于设置草稿；重置不会撤回密钥修改。",
			modeAccount: "账号余额",
			accountConnected: "已连接 Harness 登录账号",
			accountSignInRequired: "请先在 Harness 账号设置中登录",
			accountAuthFailed: "账号登录已失效，请重新登录",
			accountHint: "使用 Harness 当前登录账号查询充值与赠送余额，登录由 Harness 管理，无需 API Key。",
			modeCodingPlan: "Coding Plan",
			modeHidden: "隐藏",
			modeUnsupported: "该数据源不支持此模式",
			moveUp: "上移",
			moveDown: "下移",
			sourceLabel: "数据源",
			sourceAuto: "自动",
			detectedAs: "自动识别为 {target}",
			showsAs: "显示 {target}",
			needsEndpoint: "需要先填写接口地址",
			unknownSource: "没有可用的数据源",
			openaiUsageUnavailable: "OpenAI 未提供可供普通项目/API Key 查询预付余额或 ChatGPT/Codex 订阅额度的已文档化公共端点。API 余额请查看官方 Billing；订阅额度请在 ChatGPT/Codex 中查看。",
			openaiBilling: "OpenAI Billing",
			notConfigured: "未配置",
			advanced: "高级",
			modelsPrefix: "模型：{list}",
			noModels: "（目录里没有模型）",
			baseUrl: "接口地址",
			baseUrlPlaceholder: "https://…",
			baseUrlInherited: "正在使用供应商接口地址 {baseUrl}；留空可继续复用。",
			baseUrlRequired: "此数据源必须填写你自己实例的接口地址",
			apiKeyRef: "凭据名（可选）",
			apiKeyRefHint: "留空则自动探测；填写后优先使用该凭据名。",
			secretKeyRef: "Secret Key 凭据名（可选）",
			secretKeyRefHint: "留空默认读取 VOLC_SECRET_KEY；须与上方 Access Key 属于同一火山账号。修改凭据名后先保存设置，再填写密钥。",
			secretKeyMissing: "Secret Key 未配置",
			fixedEndpointHint: "固定请求官方账单接口 https://billing.volcengineapi.com（不随模型接口地址变化）",
			credential: "密钥",
			accessKeyCredential: "Access Key ID",
			secretCredential: "Secret Access Key",
			credentialConfigured: "已配置（来源：{source}）",
			credentialMissing: "未配置",
			credentialLocked: "当前凭据来源无法在此修改",
			credentialChecking: "正在确认密钥权限，暂不可编辑…",
			credentialRefInvalid: "凭据名必须以字母或下划线开头，且只能包含字母、数字和下划线，例如 OAI_USAGE_READONLY；不支持连字符、空格或中文。",
			credentialPlaceholder: "粘贴密钥…",
			credentialSave: "立即保存密钥",
			credentialClear: "立即清除密钥",
			credentialSaved: "已保存",
			credentialFailed: "保存失败：{message}",
			credentialHint: "密钥立即写入 DSH 凭据库（~/.dsh/.credentials.yaml），不属于设置草稿，重置不会撤回。",
			secretCredentialHint: "与同一火山账号的 Access Key ID 配对使用，立即写入 DSH 凭据库；不是方舟的模型推理 API Key。建议仅授账单只读权限（如 BillingReadOnlyAccess / BillingCenterReadOnlyAccess，以控制台实际名称为准）。",
			intervalMinutes: "空闲刷新间隔（分钟）",
			thresholdWarn: "黄色阈值（已用 %）",
			thresholdCritical: "红色阈值（已用 %）",
			progressBar: "显示进度环",
			settingsFailed: "无法保存设置：{message}",
			refreshFailed: "刷新失败：{message}",
			"state.loading": "读取中…",
			"state.unconfigured": "未配置",
			"state.unsupported": "模式不支持",
			"state.capability-unavailable": "OpenAI：API Key 无法读取余额或订阅额度",
			"state.needs-endpoint": "需要先填写接口地址",
			"state.error": "获取失败",
			"error.config": "缺少密钥或接口地址",
			"error.auth": "密钥无效",
			"error.http": "接口返回错误",
			"error.network": "网络不可达",
			"error.parse": "返回内容无法解析",
			"error.unknown": "未知错误",
			staleHint: "当前显示的是上一次成功获取的值",
			staleAgo: "{age} 前",
			tipSource: "数据源 {source}",
			tipMode: "模式 {mode}",
			tipUpdated: "上次成功更新 {age} 前",
			tipResets: "重置于 {time}",
			tipBalanceSplit: "赠送 {granted} · 充值 {toppedUp}",
			tipMore: "悬停查看详情",
			organizationSpend: "组织 {month} 消费 {amount}",
			spendNoData: "暂无数据",
			tipSpendPeriod: "UTC 月份区间 [{start}, {end})，结束时刻不含在内",
			tipSpendAsOf: "数据获取于 {time}",
			tipSpendScope: "整个组织的消费，非当前模型或会话费用",
			tipSpendCaveat: "上报可能延迟；这不是余额、不是实时费用，也不是最终账单",
			"window.5h": "5h",
			"window.1d": "1d",
			"window.7d": "7d",
			"window.30d": "30d",
			"window.month": "月总额度",
			"window.month-code": "编程月用量"
		};
		const en = {
			nav: "Balance & Quota",
			title: "Balance & Quota",
			intro: "Choose what to show for each provider: account balance (account sign-in or API Key mode) or coding-plan quota (Coding Plan mode). The host owns refresh timing, and DSH stores credentials — this plugin keeps no separate plaintext copy.",
			refreshNow: "Refresh now",
			refreshing: "Refreshing…",
			lastChecked: "Updated {time}",
			neverChecked: "Not fetched yet",
			configSummary: "Account balances and coding-plan quota for the current provider.",
			settingsSave: "Save settings",
			settingsReset: "Reset",
			settingsDirty: "Unsaved changes; save to apply.",
			settingsPristine: "Save to apply changes; leaving this page discards unsaved edits.",
			settingsStale: "Settings changed elsewhere. Your draft is kept; saving may be refused. Reset to reload before editing again.",
			settingsSaving: "Saving…",
			settingsReadOnly: "These settings are read-only.",
			modeSelectLabel: "Mode for {provider}",
			modelCount: "{count} models",
			credentialSaveConfigFirst: "This provider has unsaved routing changes. Save settings before editing its key.",
			unavailable: "This connection does not serve settings.",
			empty: "No providers found yet. Configure an LLM provider in DSH first.",
			sectionProviders: "Providers",
			sectionProvidersHint: "One setting per provider. “Auto” detects the data source; save to apply changes.",
			sectionDisplay: "Display",
			modeAuto: "Auto",
			modeApi: "API Key balance",
			modeAdmin: "Organization spend (Admin Key)",
			adminCredential: "Admin Key",
			adminWarning: "Admin Keys are high-privilege. Create a dedicated key with read-only Usage permission. This reads organization spend, not prepaid balance or ChatGPT/Codex subscription quota.",
			adminKeyRef: "Admin credential name (required)",
			adminKeyRefHint: "Uses only the explicit Admin credential: no automatic discovery, inference API key reuse, or provider endpoint inheritance.",
			adminKeyRefRequired: "Enter a dedicated Admin credential name and save settings before pasting the Admin Key.",
			adminCredentialHint: "Admin Keys are written immediately to the DSH credential store, outside the settings draft. Reset does not undo key changes.",
			modeAccount: "Account balance",
			accountConnected: "Connected to the Harness account",
			accountSignInRequired: "Sign in through Harness account settings",
			accountAuthFailed: "Account sign-in expired; sign in again",
			accountHint: "Reads recharge and bonus wallets for the account signed into Harness. Harness manages sign-in; no API key is needed.",
			modeCodingPlan: "Coding plan",
			modeHidden: "Hidden",
			modeUnsupported: "This data source does not serve that mode",
			moveUp: "Move up",
			moveDown: "Move down",
			sourceLabel: "Source",
			sourceAuto: "Auto",
			detectedAs: "Detected {target}",
			showsAs: "Shows {target}",
			needsEndpoint: "Needs an endpoint first",
			unknownSource: "No data source available",
			openaiUsageUnavailable: "OpenAI provides no documented public endpoint for normal project/API keys to read prepaid balance or ChatGPT/Codex subscription quota. Check official Billing for API balances; check ChatGPT/Codex for subscription quota.",
			openaiBilling: "OpenAI Billing",
			notConfigured: "Not configured",
			advanced: "Advanced",
			modelsPrefix: "Models: {list}",
			noModels: "(no models in the catalog)",
			baseUrl: "Endpoint",
			baseUrlPlaceholder: "https://…",
			baseUrlInherited: "Using the provider endpoint {baseUrl}; leave blank to keep using it.",
			baseUrlRequired: "This data source needs the endpoint of your own instance",
			apiKeyRef: "Credential name (optional)",
			apiKeyRefHint: "Leave blank to auto-detect; when set, this ref is tried first.",
			secretKeyRef: "Secret Key credential name (optional)",
			secretKeyRefHint: "Defaults to VOLC_SECRET_KEY. Must belong to the same Volcengine account as the Access Key above; save settings after changing ref names.",
			secretKeyMissing: "Secret Key not configured",
			fixedEndpointHint: "Always calls official billing https://billing.volcengineapi.com (independent of model endpoint)",
			credential: "API key",
			accessKeyCredential: "Access Key ID",
			secretCredential: "Secret Access Key",
			credentialConfigured: "Configured ({source})",
			credentialMissing: "Not configured",
			credentialLocked: "This credential source cannot be edited here",
			credentialChecking: "Checking credential permissions; editing is not available yet…",
			credentialRefInvalid: "Credential names must start with a letter or underscore and contain only letters, digits, and underscores, e.g. OAI_USAGE_READONLY; hyphens, spaces, and non-ASCII characters are not supported.",
			credentialPlaceholder: "Paste the key…",
			credentialSave: "Save key now",
			credentialClear: "Clear key now",
			credentialSaved: "Saved",
			credentialFailed: "Could not save: {message}",
			credentialHint: "Keys are written immediately to the DSH credential store (~/.dsh/.credentials.yaml), outside the settings draft. Reset does not undo key changes.",
			secretCredentialHint: "Used together with the Access Key ID from the same Volcengine account and written immediately to the DSH credential store; this is not an Ark model-inference API key. Grant a read-only billing permission (e.g. BillingReadOnlyAccess / BillingCenterReadOnlyAccess, whichever the console lists).",
			intervalMinutes: "Idle refresh interval (minutes)",
			thresholdWarn: "Amber threshold (used %)",
			thresholdCritical: "Red threshold (used %)",
			progressBar: "Show progress ring",
			settingsFailed: "Could not save settings: {message}",
			refreshFailed: "Refresh failed: {message}",
			"state.loading": "Reading…",
			"state.unconfigured": "Not configured",
			"state.unsupported": "Mode not supported",
			"state.capability-unavailable": "OpenAI: balance/quota unavailable via API key",
			"state.needs-endpoint": "Needs an endpoint first",
			"state.error": "Unavailable",
			"error.config": "Missing key or endpoint",
			"error.auth": "Key rejected",
			"error.http": "The endpoint returned an error",
			"error.network": "Network unreachable",
			"error.parse": "The response could not be parsed",
			"error.unknown": "Unknown error",
			staleHint: "Showing the last value that was fetched successfully",
			staleAgo: "{age} ago",
			tipSource: "Source {source}",
			tipMode: "Mode {mode}",
			tipUpdated: "Last successful update {age} ago",
			tipResets: "Resets at {time}",
			tipBalanceSplit: "Granted {granted} · Topped up {toppedUp}",
			tipMore: "Hover for details",
			organizationSpend: "Organization {month} spend {amount}",
			spendNoData: "No data",
			tipSpendPeriod: "UTC calendar month [{start}, {end}), end exclusive",
			tipSpendAsOf: "Fetched as of {time}",
			tipSpendScope: "Organization-wide spend, not the current model or session cost",
			tipSpendCaveat: "Reporting may be delayed; not a balance, not real-time cost, and not a final invoice",
			"window.5h": "5h",
			"window.1d": "1d",
			"window.7d": "7d",
			"window.30d": "30d",
			"window.month": "Monthly total",
			"window.month-code": "Monthly code"
		};
		// src/client/remote.ts
		/**
		* Reading a remote namespace off the client context.
		*
		* `ctx.remote.<namespace>` is a service proxy: plain property access throws
		* `cannot get property "remote.<ns>" without inject` unless the name is declared
		* in the plugin's `inject` list. That cannot work for the namespace this plugin
		* contributes itself (`remote.usageState`) — it only exists after `$mount`, so
		* declaring it would deadlock. `ctx.get()` is the inject-free accessor and returns
		* `undefined` while the namespace is absent.
		*/
		function remoteService(ctx, name) {
			try {
				const service = ctx.get(name);
				return service === void 0 ? void 0 : service;
			} catch {
				return;
			}
		}
		// src/client/settings-form.ts
		async function requireAccepted(write) {
			if (!await write) throw new Error("The host did not accept the settings write");
		}
		/** Materialize a touched legacy provider before a leaf edit masks its model entry. */
		function preserveLegacyProviders(value, ops) {
			const stored = normalizeConfig({ providers: (value !== null && typeof value === "object" && !Array.isArray(value) ? value : {}).providers }).providers;
			const config = normalizeConfig(value);
			const migrated = [...new Set(ops.filter((op) => op.path[0] === "providers" && op.path.length > 2).map((op) => op.path[1]))].filter((provider) => !Object.hasOwn(stored, provider) && Object.hasOwn(config.providers, provider));
			if (migrated.length === 0) return ops;
			const before = [{
				op: "set",
				path: ["order"],
				value: config.order
			}];
			for (const provider of migrated) for (const [field, fieldValue] of Object.entries(config.providers[provider])) before.push({
				op: "set",
				path: [
					"providers",
					provider,
					field
				],
				value: fieldValue
			});
			return [...before, ...ops];
		}
		/**
		* Present one `configForms` entry as the settings scope the components consume.
		*
		* Two things the platform form does not do for us:
		*
		* - **Decoding.** The host hands the stored section through unchanged, because this
		*   plugin's schema declares no fields on purpose (see `host/settings.ts`). So
		*   `normalizeConfig` runs here, keeping the single lenient decoder the plugin has
		*   always had. A namespace the platform has not answered yet keeps `value`
		*   undefined, which is what makes the status line stay silent instead of drawing
		*   defaults the host never accepted.
		* - **Snapshot identity.** `useSettingsValue` stores whatever `getSnapshot()`
		*   returns, so a fresh object per call would re-render forever. The decoded
		*   snapshot is cached against the platform snapshot it came from.
		*/
		function usageStateSettings(form) {
			let source;
			let decoded;
			const snapshot = () => {
				const next = form.getSnapshot();
				if (decoded === void 0 || next !== source) {
					source = next;
					decoded = {
						status: next.status,
						value: next.value === void 0 ? void 0 : normalizeConfig(next.value),
						revision: next.revision,
						writable: next.writable,
						mode: next.mode
					};
				}
				return decoded;
			};
			return {
				getSnapshot: snapshot,
				subscribe: (listener) => form.subscribe(listener),
				set: async (field, value) => {
					await requireAccepted(form.set(field, value));
				},
				unset: async (field) => {
					await requireAccepted(form.unset(field));
				},
				mutate: async (ops, expectedRevision) => {
					await requireAccepted(form.mutate(preserveLegacyProviders(form.getSnapshot().value, ops), expectedRevision));
				}
			};
		}
		// src/client/slots.ts
		const STATUS_LINE_SLOTS = [{
			name: "conversation.input.dock",
			id: "usage-state",
			order: 200,
			locale: "usage-state"
		}];
		// src/client/store.ts
		/** Flatten the DSH model catalog into the rows the settings page lists. */
		function flattenCatalog(catalog) {
			if (catalog === void 0) return [];
			const rows = [];
			for (const group of catalog.groups) for (const model of group.models) rows.push({
				provider: group.id,
				providerName: group.name,
				model: model.id,
				name: model.name
			});
			return rows;
		}
		function messageOf(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/**
		* The registry view of a catalog result, or `undefined` when it does not carry one
		* (a host older than `routableProviders`). Unknown is not the same as empty: the
		* settings page keeps stored entries visible while the registry is unknown, so a
		* failed or unavailable catalog can never hide configuration that needs clearing.
		*/
		function registryOf(catalog) {
			if (catalog?.routableProviders === void 0) return void 0;
			return {
				routable: [...catalog.routableProviders],
				failed: (catalog.failures ?? []).map((failure) => failure.id)
			};
		}
		/**
		* The browser's mirror of the host's readings.
		*
		* Two rules keep the status line honest: a failed refresh never clears what is
		* already displayed (it only records why), and concurrent callers share one
		* in-flight call so a component re-render cannot multiply RPC traffic.
		*/
		var UsageStateClientStore = class {
			deps;
			listeners = /* @__PURE__ */ new Set();
			state = {
				status: "idle",
				catalog: [],
				snapshots: {},
				credentials: {},
				checkedAt: void 0,
				models: [],
				modelRegistry: void 0,
				error: void 0,
				credentialsError: void 0,
				modelsError: void 0
			};
			generation = 0;
			inflightGeneration = 0;
			inflightForce = false;
			inflight;
			forcedAfterInflight;
			constructor(deps) {
				this.deps = deps;
			}
			getSnapshot() {
				return this.state;
			}
			subscribe(listener) {
				this.listeners.add(listener);
				return () => {
					this.listeners.delete(listener);
				};
			}
			publish(patch) {
				this.state = {
					...this.state,
					...patch
				};
				for (const listener of [...this.listeners]) listener();
			}
			/** A provider/credential identity changed: its previous RPC cannot restore old values. */
			invalidate() {
				this.generation++;
				this.forcedAfterInflight = void 0;
				this.publish({
					status: "loading",
					snapshots: {},
					credentials: {},
					checkedAt: void 0,
					error: void 0,
					credentialsError: void 0
				});
			}
			refresh(force = false) {
				const generation = this.generation;
				if (this.inflight !== void 0 && this.inflightGeneration === generation) {
					if (!force || this.inflightForce) return this.inflight;
					if (this.forcedAfterInflight === void 0) {
						const queued = this.inflight.then(() => {
							if (this.generation === generation) return this.refresh(true);
						}).finally(() => {
							if (this.forcedAfterInflight === queued) this.forcedAfterInflight = void 0;
						});
						this.forcedAfterInflight = queued;
					}
					return this.forcedAfterInflight;
				}
				this.publish({ status: "loading" });
				const run = (async () => {
					try {
						const result = await this.deps.getState(force);
						if (generation !== this.generation) return;
						if (!result.ok) {
							this.publish({
								status: "error",
								error: result.error.message
							});
							return;
						}
						this.publish({
							status: "ready",
							catalog: result.value.sources,
							endpointHints: result.value.endpointHints ?? {},
							snapshots: result.value.snapshots,
							checkedAt: result.value.checkedAt,
							error: void 0
						});
					} catch (error) {
						if (generation === this.generation) this.publish({
							status: "error",
							error: messageOf(error)
						});
					}
				})().finally(() => {
					if (this.inflight === run) this.inflight = void 0;
				});
				this.inflightGeneration = generation;
				this.inflightForce = force;
				this.inflight = run;
				return run;
			}
			/** Load the model catalog once per settings-page visit. */
			async refreshModels() {
				if (this.deps.modelCatalog === void 0) return;
				try {
					const result = await this.deps.modelCatalog();
					if (!result.ok) {
						this.publish({
							modelsError: result.error.message,
							modelRegistry: void 0
						});
						return;
					}
					this.publish({
						models: flattenCatalog(result.value),
						modelRegistry: registryOf(result.value),
						modelsError: void 0
					});
				} catch (error) {
					this.publish({
						modelsError: messageOf(error),
						modelRegistry: void 0
					});
				}
			}
			async refreshCredentials() {
				const generation = this.generation;
				try {
					const result = await this.deps.describeCredentials();
					if (generation !== this.generation) return;
					if (!result.ok) {
						this.publish({ credentialsError: result.error.message });
						return;
					}
					this.publish({
						credentials: result.value.credentials,
						credentialsError: void 0
					});
				} catch (error) {
					if (generation === this.generation) this.publish({ credentialsError: messageOf(error) });
				}
			}
			/**
			* Record that the RPC contribution never mounted.
			*
			* Without this the only symptom is an empty catalog, which every surface reads
			* as "nothing configured yet" — the real cause has to be nameable, because it is
			* a plugin/host contract failure, not something the user can configure away.
			*/
			failRemote(message) {
				this.publish({
					status: "error",
					error: message,
					catalog: [],
					snapshots: {}
				});
			}
		};
		// src/client/index.tsx
		const inject = [
			"slots",
			"locale",
			"configForms",
			"remote"
		];
		const USAGE_STATE_NS = "usage-state";
		const POLL_INTERVAL_MS = 3e4;
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(LOCALE_NS, {
				zh,
				en
			}), "dsh-usage-state: dictionaries");
			const settings = usageStateSettings(ctx.configForms.get(USAGE_STATE_NS));
			const usageStateRemote = () => remoteService(ctx, "remote:usageState") ?? remoteService(ctx, "remote.usageState");
			const store = new UsageStateClientStore({
				getState: async (force) => {
					const service = usageStateRemote();
					if (service === void 0) return {
						ok: false,
						error: { message: "remote not mounted" }
					};
					return service.getState(force);
				},
				describeCredentials: async () => {
					const service = usageStateRemote();
					if (service === void 0) return {
						ok: false,
						error: { message: "remote not mounted" }
					};
					return service.describeCredentials();
				},
				modelCatalog: async () => {
					const models = remoteService(ctx, "remote:models") ?? remoteService(ctx, "remote.models");
					if (models !== void 0) return models.catalog();
					const session = remoteService(ctx, "remote.session");
					if (session === void 0) return {
						ok: false,
						error: { message: "model catalog unavailable" }
					};
					return session.modelCatalog();
				}
			});
			ctx.effect(() => {
				let dispose;
				let cancelled = false;
				ctx.remote.$mount(CONTRIBUTION).then((off) => {
					if (cancelled) {
						off();
						return;
					}
					dispose = off;
					store.refresh(false);
					store.refreshModels();
					store.refreshCredentials();
				}, (error) => {
					const message = error instanceof Error ? error.message : String(error);
					console.error("dsh-usage-state: remote contribution did not mount", error);
					store.failRemote(message);
				});
				return () => {
					cancelled = true;
					dispose?.();
				};
			}, "dsh-usage-state: remote contribution");
			ctx.effect(() => {
				const timer = setInterval(() => {
					store.refresh(false);
					if (store.getSnapshot().models.length === 0) store.refreshModels();
				}, POLL_INTERVAL_MS);
				const configurationIdentity = () => {
					const config = settings.getSnapshot().value;
					return config === void 0 ? void 0 : JSON.stringify([
						config.order,
						config.providers,
						config.sources
					]);
				};
				let configuredIdentity = configurationIdentity();
				const disposers = [
					ctx.on("api-session/status", (...args) => {
						if (args[1] === false) store.refresh(false);
					}),
					ctx.on("connection/reset", () => {
						store.refresh(true);
					}),
					settings.subscribe(() => {
						const nextIdentity = configurationIdentity();
						if (nextIdentity !== configuredIdentity) {
							configuredIdentity = nextIdentity;
							store.invalidate();
						}
						store.refresh(false);
						store.refreshCredentials();
					})
				];
				return () => {
					clearInterval(timer);
					for (const dispose of disposers) dispose();
				};
			}, "dsh-usage-state: refresh loop");
			const seat = () => ({
				usageState: store,
				settings
			});
			for (const slot of STATUS_LINE_SLOTS) ctx.slots.inject(slot.name, () => ctx.slots.register({
				name: slot.name,
				id: slot.id,
				order: slot.order,
				locale: slot.locale,
				inject: seat
			}, (props) => (0, react.createElement)(StatusLine, props)));
			ctx.slots.inject("plugins.row.config", () => ctx.slots.register({
				name: "plugins.row.config",
				key: "dsh-usage-state#usage-state",
				locale: LOCALE_NS,
				inject: () => ({
					...seat(),
					credentials: remoteService(ctx, "remote:credentials") ?? remoteService(ctx, "remote.credentials")
				})
			}, (props) => props.view === "summary" ? props.t("configSummary") : (0, react.createElement)(SettingsSection, props)));
		}
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
