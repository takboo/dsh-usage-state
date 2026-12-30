import type { UsageMode } from '../shared/types.ts'
import type { ProviderLoginLookup } from './provider-login.ts'
import type { UsageSource } from './sources/types.ts'

/** What the DSH credential provider tells us about one ref. */
export interface CredentialLookup {
  /** Resolve a ref to its value and the layer it came from (env / store / file). */
  resolve(ref: string): Promise<{ value: string; source: string } | undefined>
  /** Report whether a ref is configured, without reading its value. */
  describe(ref: string): Promise<{ configured: boolean; source?: string; writable: boolean }>
}

export interface CredentialOptions {
  /** Explicit ref chosen in the plugin's settings; wins over every built-in candidate. */
  overrideRef?: string
  /** Explicit Secret Key ref override for a signed AK/SK pair (pairs with `overrideRef`). */
  secretKeyRef?: string
  /** Refs discovered from the provider's own configuration, e.g. its `apiKeyEnv`. */
  preferredRefs?: readonly string[]
  /** Only probe source defaults when the endpoint is a known source origin. */
  allowDefaultRefs?: boolean
  /** Owner route whose stored `llm-pi-ai/<provider>` login may be read (official origins only). */
  loginProvider?: string
  /** Host-only stored login reader. */
  loginLookup?: ProviderLoginLookup
}

export interface ResolvedApiKey {
  apiKey: string
  ref: string
  /** Where the value came from, as reported by the credential provider. */
  origin: string
}

export interface ResolvedSecret {
  value: string
  ref: string
}

import type { CredentialCandidate, CredentialDescription } from '../shared/rpc.ts'

export type { CredentialCandidate, CredentialDescription }

function clean(ref: string | undefined): string | undefined {
  if (ref === undefined) return undefined
  const trimmed = ref.trim()
  return trimmed === '' ? undefined : trimmed
}

/**
 * The refs to probe for one source+mode, most specific first: the user's explicit
 * override, then refs derived from the provider's own configuration, then the
 * source's built-in candidates.
 */
export function orderedCredentialRefs(
  source: UsageSource,
  mode: UsageMode,
  options: CredentialOptions = {},
): string[] {
  if (mode === 'admin') {
    const ref = clean(options.overrideRef)
    return ref === undefined ? [] : [ref]
  }
  const ordered: string[] = []
  // A signed AK/SK pair declares its own two refs. A provider's inference key
  // (for example VOLCES_API_KEY) is a bearer token for model calls, not either
  // half of that pair, so it must never become the access-key candidate. The
  // declared refs are also independent of the model API origin: Volcengine signs
  // a fixed billing endpoint even when the provider profile points at Ark.
  const signed = (source.secretRefs?.(mode)?.length ?? 0) > 0
  for (const candidate of [
    clean(options.overrideRef),
    ...(signed ? [] : (options.preferredRefs ?? [])),
    ...(!signed && options.allowDefaultRefs === false ? [] : source.credentialRefs(mode)),
  ]) {
    const ref = clean(candidate)
    if (ref === undefined || ordered.includes(ref)) continue
    ordered.push(ref)
  }
  return ordered
}

/** Ordered Secret Key refs for a signed pair: explicit override first, then the source's `secretRefs`. */
export function orderedSecretRefs(
  source: UsageSource,
  mode: UsageMode,
  overrideRef?: string,
): string[] {
  const base = source.secretRefs?.(mode)
  if (base === undefined || base.length === 0) return []
  const ordered: string[] = []
  for (const candidate of [clean(overrideRef), ...base]) {
    const ref = clean(candidate)
    if (ref === undefined || ordered.includes(ref)) continue
    ordered.push(ref)
  }
  return ordered
}

/** The first candidate that resolves to a non-blank secret wins. */
export async function resolveApiKey(
  source: UsageSource,
  mode: UsageMode,
  options: CredentialOptions,
  lookup: CredentialLookup,
): Promise<ResolvedApiKey | undefined> {
  if (mode === 'admin') {
    for (const ref of orderedCredentialRefs(source, mode, options)) {
      const resolved = await lookup.resolve(ref)
      if (resolved === undefined || resolved.value.trim() === '') continue
      return { apiKey: resolved.value, ref, origin: resolved.source }
    }
    return undefined
  }

  const ownerRefs = orderedCredentialRefs(source, mode, { ...options, allowDefaultRefs: false })
  for (const ref of ownerRefs) {
    const resolved = await lookup.resolve(ref)
    if (resolved === undefined || resolved.value.trim() === '') continue
    return { apiKey: resolved.value, ref, origin: resolved.source }
  }

  if (options.loginProvider !== undefined && options.loginLookup !== undefined) {
    const login = await options.loginLookup.resolve(options.loginProvider)
    if (login !== undefined) return login
  }

  if (options.allowDefaultRefs !== false) {
    for (const ref of source.credentialRefs(mode)) {
      if (ownerRefs.includes(ref)) continue
      const resolved = await lookup.resolve(ref)
      if (resolved === undefined || resolved.value.trim() === '') continue
      return { apiKey: resolved.value, ref, origin: resolved.source }
    }
  }
  return undefined
}

/**
 * The second half of a signed credential pair (Volcengine AK/SK), resolved from
 * `overrideRef` (when given) then the source's `secretRefs`. Returns undefined
 * for bearer-only sources, and also when the pair is incomplete: a signature
 * cannot be built from one half, so a missing secret must fail as "not configured".
 */
export async function resolveSecret(
  source: UsageSource,
  mode: UsageMode,
  lookup: CredentialLookup,
  overrideRef?: string,
): Promise<ResolvedSecret | undefined> {
  for (const ref of orderedSecretRefs(source, mode, overrideRef)) {
    const resolved = await lookup.resolve(ref)
    if (resolved === undefined || resolved.value.trim() === '') continue
    return { value: resolved.value, ref }
  }
  return undefined
}

/**
 * Status of every candidate, for the settings page. Never returns a secret: only
 * whether a ref is configured and which layer provides it. `configured` is true
 * only when every half this source+mode requires is ready (both AK and SK for a
 * signed pair).
 */
export async function describeCredentials(
  source: UsageSource,
  mode: UsageMode,
  options: CredentialOptions,
  lookup: CredentialLookup,
): Promise<CredentialDescription> {
  const candidates: CredentialCandidate[] = []
  let resolvedRef: string | undefined
  let resolvedSource: string | undefined
  let resolvedWritable: boolean | undefined

  const accept = (candidate: CredentialCandidate): void => {
    if (candidates.some(existing => existing.ref === candidate.ref)) return
    candidates.push(candidate)
    if (candidate.configured && resolvedRef === undefined) {
      resolvedRef = candidate.ref
      resolvedSource = candidate.source
      resolvedWritable = candidate.writable
    }
  }

  const ownerRefs = orderedCredentialRefs(source, mode, mode === 'admin' ? options : { ...options, allowDefaultRefs: false })
  const defaultRefs = mode === 'admin' || options.allowDefaultRefs === false
    ? []
    : source.credentialRefs(mode).filter(ref => !ownerRefs.includes(ref))

  const describeRef = async (ref: string): Promise<void> => {
    const described = await lookup.describe(ref)
    accept({
      ref,
      configured: described.configured,
      writable: described.writable,
      ...(described.source === undefined ? {} : { source: described.source }),
    })
  }

  for (const ref of ownerRefs) await describeRef(ref)
  if (mode !== 'admin' && options.loginProvider !== undefined && options.loginLookup !== undefined) {
    const login = await options.loginLookup.describe(options.loginProvider)
    if (login !== undefined) accept(login)
  }
  for (const ref of defaultRefs) await describeRef(ref)

  const secretPart = await describeSecret(source, mode, lookup, options.secretKeyRef)
  const secretMissing = secretPart.secretMissing === true

  return {
    candidates,
    configured: resolvedRef !== undefined && !secretMissing,
    ...(resolvedRef === undefined ? {} : { ref: resolvedRef }),
    ...(resolvedSource === undefined ? {} : { source: resolvedSource }),
    ...(resolvedWritable === undefined ? {} : { writable: resolvedWritable }),
    ...secretPart,
  }
}

/**
 * Secret half of a signed pair, reported alongside the access key so the settings
 * page never calls a half-configured source ready. Bearer-only sources contribute
 * nothing here.
 */
async function describeSecret(
  source: UsageSource,
  mode: UsageMode,
  lookup: CredentialLookup,
  overrideRef: string | undefined,
): Promise<Pick<CredentialDescription, 'secretCandidates' | 'secretRef' | 'secretMissing'>> {
  const refs = orderedSecretRefs(source, mode, overrideRef)
  if (refs.length === 0) return {}
  const secretCandidates: CredentialCandidate[] = []
  let firstConfigured: CredentialCandidate | undefined
  for (const ref of refs) {
    const described = await lookup.describe(ref)
    const candidate: CredentialCandidate = { ref, configured: described.configured, writable: described.writable }
    if (described.source !== undefined) candidate.source = described.source
    secretCandidates.push(candidate)
    if (described.configured && firstConfigured === undefined) firstConfigured = candidate
  }
  return {
    secretCandidates,
    ...(firstConfigured === undefined ? {} : { secretRef: firstConfigured.ref }),
    secretMissing: firstConfigured === undefined,
  }
}
