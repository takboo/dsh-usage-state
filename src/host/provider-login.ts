import type { CredentialCandidate } from '../shared/rpc.ts'
import type { ResolvedApiKey } from './credentials.ts'

/**
 * DSH 0.2.3+ / 0.3 `llm-pi-ai` stores interactive API-key logins and OAuth grants
 * (e.g. "Sign in with Kimi Code") as credential records addressed by
 * `llm-pi-ai/<provider>`, without writing `apiKeyEnv` into the profile.
 * Record values stay on the Host and are only ever sent to official origins.
 */
const PROVIDER_ID_PATTERN = /^[a-z][a-z0-9-]*$/

export interface ProviderLoginLookup {
  resolve(provider: string): Promise<ResolvedApiKey | undefined>
  describe(provider: string): Promise<CredentialCandidate | undefined>
}

interface CredentialRecordStoreLike {
  readRecord(key: string): Promise<unknown>
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function nonBlank(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

export function createProviderLoginLookup(
  getCredentials: () => unknown,
  now: () => number = () => Date.now(),
): ProviderLoginLookup {
  const readRecord = async (provider: string): Promise<Record<string, unknown> | undefined> => {
    if (!PROVIDER_ID_PATTERN.test(provider)) return undefined
    try {
      const store = getCredentials() as CredentialRecordStoreLike | undefined
      if (typeof store?.readRecord !== 'function') return undefined
      return asRecord(await store.readRecord(`llm-pi-ai/${provider}`))
    } catch {
      return undefined
    }
  }

  const accessToken = (record: Record<string, unknown> | undefined): { token: string; source: 'login' | 'oauth' } | undefined => {
    if (record?.kind === 'api-key') {
      const token = nonBlank(record.key)
      return token === undefined ? undefined : { token, source: 'login' }
    }
    if (record?.kind === 'grant') {
      const payload = asRecord(record.payload)
      if (payload?.type !== 'oauth') return undefined
      const token = nonBlank(payload.access)
      if (token === undefined) return undefined
      const expires = typeof payload.expires === 'number' && Number.isFinite(payload.expires) ? payload.expires : undefined
      // Refreshing an expired grant belongs to pi-ai's locked `modify()` path,
      // never to a read-only balance poller.
      if (expires !== undefined && expires <= now()) return undefined
      return { token, source: 'oauth' }
    }
    return undefined
  }

  return {
    async resolve(provider) {
      if (!PROVIDER_ID_PATTERN.test(provider)) return undefined
      const hit = accessToken(await readRecord(provider))
      return hit === undefined ? undefined : { apiKey: hit.token, ref: `llm-pi-ai/${provider}`, origin: hit.source }
    },
    async describe(provider) {
      if (!PROVIDER_ID_PATTERN.test(provider)) return undefined
      const record = await readRecord(provider)
      const hit = accessToken(record)
      if (hit !== undefined) {
        return { ref: `llm-pi-ai/${provider}`, configured: true, source: hit.source, writable: false }
      }
      const payload = asRecord(record?.payload)
      if (record?.kind === 'grant' && payload?.type === 'oauth' && nonBlank(payload.access) !== undefined) {
        return { ref: `llm-pi-ai/${provider}`, configured: false, source: 'oauth (expired)', writable: false }
      }
      return undefined
    },
  }
}
