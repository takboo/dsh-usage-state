import { z } from "zod";
// src/host/typert.ts
/**
* The host half of the Typert RPC contract.
*
* Three requirements here are not obvious and are load-bearing:
*  - the module must export a NAMED `TYPERT`, and `package.json` must expose it
*    as `exports["./typert"]` — that is where the loader looks;
*  - `package` must equal the npm package name exactly;
*  - every parameter and result codec must be "strict" and carry a zod **v4**
*    schema (the loader checks `'_zod' in schema`), which is why zod is a runtime
*    dependency rather than a dev one.
*
* `model` is mandatory even when empty.
*/
const TYPERT_PACKAGE = "dsh-usage-state";
const TYPERT_SERVICE = "usageState";
const TYPERT_NAMESPACE = "usageState";
function strictCodec(name, schema) {
	return {
		mode: "strict",
		typeSymbol: `${TYPERT_PACKAGE}#${name}`,
		schema,
		create: () => schema
	};
}
const usageModeSchema = z.enum([
	"api",
	"account",
	"coding-plan",
	"admin"
]);
const balanceSchema = z.object({
	amount: z.number(),
	currency: z.string(),
	granted: z.number().optional(),
	toppedUp: z.number().optional()
});
const quotaWindowSchema = z.object({
	id: z.string(),
	usedPercent: z.number(),
	resetsAt: z.number().optional()
});
const snapshotErrorSchema = z.object({
	kind: z.enum([
		"config",
		"auth",
		"http",
		"network",
		"parse",
		"unknown"
	]),
	detail: z.string().optional()
});
const snapshotSchema = z.object({
	sourceId: z.string(),
	mode: usageModeSchema,
	balances: z.array(balanceSchema),
	windows: z.array(quotaWindowSchema),
	currentMonthSpend: z.object({
		amount: z.number().nullable(),
		currency: z.literal("USD"),
		scope: z.literal("organization"),
		monthStart: z.number(),
		monthEnd: z.number()
	}).optional(),
	fetchedAt: z.number(),
	stale: z.boolean().optional(),
	error: snapshotErrorSchema.optional()
});
const catalogEntrySchema = z.object({
	id: z.string(),
	displayName: z.string(),
	modes: z.array(usageModeSchema),
	requiresBaseUrl: z.boolean(),
	defaultBaseUrl: z.record(z.string(), z.string()),
	credentialRefs: z.record(z.string(), z.array(z.string())),
	secretCredentialRefs: z.record(z.string(), z.array(z.string())).optional(),
	fixedBaseUrl: z.boolean().optional(),
	unavailable: z.object({
		reason: z.literal("openai-public-api"),
		billingUrl: z.literal("https://platform.openai.com/settings/organization/billing/overview")
	}).optional()
});
const credentialCandidateSchema = z.object({
	ref: z.string(),
	configured: z.boolean(),
	source: z.string().optional(),
	writable: z.boolean().optional()
});
const credentialDescriptionSchema = z.object({
	candidates: z.array(credentialCandidateSchema),
	configured: z.boolean(),
	secretCandidates: z.array(credentialCandidateSchema).optional(),
	secretRef: z.string().optional(),
	secretMissing: z.boolean().optional(),
	ref: z.string().optional(),
	source: z.string().optional(),
	writable: z.boolean().optional()
});
const usageStateViewSchema = z.object({
	sources: z.array(catalogEntrySchema),
	snapshots: z.record(z.string(), snapshotSchema),
	endpointHints: z.record(z.string(), z.string()).optional(),
	checkedAt: z.number()
});
const credentialReportSchema = z.object({ credentials: z.record(z.string(), credentialDescriptionSchema) });
const TYPERT = {
	package: TYPERT_PACKAGE,
	face: "host",
	schemas: [],
	model: {
		services: [],
		events: [],
		objects: []
	},
	invocations: [{
		id: `${TYPERT_PACKAGE}#${TYPERT_NAMESPACE}/getState`,
		service: TYPERT_SERVICE,
		namespace: TYPERT_NAMESPACE,
		method: "getState",
		invocation: { kind: "direct" },
		parameters: [{
			name: "force",
			wire: "force",
			source: "json",
			acceptsUndefined: true,
			codec: strictCodec("Force", z.boolean().optional())
		}],
		result: strictCodec("UsageStateView", usageStateViewSchema)
	}, {
		id: `${TYPERT_PACKAGE}#${TYPERT_NAMESPACE}/describeCredentials`,
		service: TYPERT_SERVICE,
		namespace: TYPERT_NAMESPACE,
		method: "describeCredentials",
		invocation: { kind: "direct" },
		parameters: [],
		result: strictCodec("CredentialReport", credentialReportSchema)
	}]
};
export { TYPERT, TYPERT_NAMESPACE, TYPERT_PACKAGE, TYPERT_SERVICE, credentialReportSchema, strictCodec, usageStateViewSchema };
