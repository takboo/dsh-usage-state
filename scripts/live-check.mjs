// Live acceptance: read real quota through the plugin's own readUsage path.
// Prints only the normalized reading; the key is resolved in-process and never logged.
import { readFileSync } from 'node:fs'
import { readUsage } from '../src/host/read.ts'
import { ALL_SOURCES } from '../src/host/sources/index.ts'

const text = readFileSync(process.env.HOME + '/.dsh/.credentials.yaml', 'utf8')
function ref(name) {
  const line = text.split('\n').find(l => l.startsWith('  ' + name + ':'))
  return line === undefined ? undefined : line.slice(line.indexOf(':') + 1).trim().replace(/^["']|["']$/g, '')
}
const sources = Object.fromEntries(ALL_SOURCES.map(s => [s.id, s]))
const targets = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ['minimax:MINIMAX_CN_API_KEY', 'zai:ZAI_CODING_CN_API_KEY']

for (const target of targets) {
  const [id, refName] = target.split(':')
  const key = ref(refName)
  if (!key) { console.log(id, '-> no credential ref', refName); continue }
  const t0 = Date.now()
  try {
    const reading = await readUsage({ source: sources[id], mode: 'coding-plan', apiKey: key }, { fetch, timeoutMs: 15000 })
    console.log(id, '->', JSON.stringify(reading), '(' + (Date.now() - t0) + 'ms)')
  } catch (error) {
    console.log(id, '-> ERROR', error.kind, String(error.message).split(key).join('<key>').slice(0, 300), '(' + (Date.now() - t0) + 'ms)')
  }
}
