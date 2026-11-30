// luau-code-search: find code in a Roblox / Luau project by meaning, not by exact names.
//
//   node code-search.mjs search <root> "<question>" [-k 8] [--json]   refreshes the index first, then searches
//   node code-search.mjs index  <root>                                 refresh only (the first run embeds everything)
//   node code-search.mjs config <api-key>                              saves the key to ~/.luau-code-search/config.json
//   node code-search.mjs check                                         tests the key and the embedding server
//
// Files: *.luau / *.lua under <root>, minus vendored and generated folders (SKIP_DIRS) and files over 200 KB. Each file
// is cut at top-level function boundaries into chunks of roughly 20-80 lines; every chunk is embedded with its path,
// so "the trash can" also matches Trash.luau. The index lives outside the project, in
// ~/.luau-code-search/index/<folder>-<hash>.json, and a file is re-embedded only when its sha1 changes.
//
// Embeddings come from an OpenAI-compatible endpoint (default: Gaxia's gateway, Qwen3-Embedding-4B). Chunks of code
// are sent there to be embedded; the gateway logs request counts, not text. Key: $LUAU_CODE_SEARCH_KEY, or the config
// file. URL: $LUAU_CODE_SEARCH_URL, the config file, or the default below. Needs Node 18+ and nothing else.
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const HOME = path.join(os.homedir(), '.luau-code-search')
const CONFIG = path.join(HOME, 'config.json')
const DEFAULT_URL = 'https://ai.gaxia-studio.com/v1'
const DIMS = 2000
const INDEX_VERSION = `qwen3-embedding-4b@${DIMS}/chunks-v1`
const QUERY_INSTRUCT = "Instruct: Given a question about a Roblox game's Luau code, retrieve the code that answers it\nQuery: "
const SKIP_DIRS = new Set(['.git', 'node_modules', 'Packages', 'DevPackages', 'ServerPackages', '_Index'])
const MAX_FILE = 200_000
const MIN_LINES = 20, MAX_LINES = 80, OVERLAP = 10
const MAX_CHARS = 6000 // well inside the model's 8192-token context
const BATCH = 16
const SAVE_EVERY_MS = 20_000 // a long first index survives being stopped: the next run carries on

function usage() {
  console.error('usage: code-search.mjs search <root> "<question>" [-k N] [--json] | index <root> | config <api-key> | check')
  process.exit(2)
}

function settings() {
  let cfg = {}
  try { cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')) } catch {}
  const key = process.env.LUAU_CODE_SEARCH_KEY || cfg.key
  const url = (process.env.LUAU_CODE_SEARCH_URL || cfg.url || DEFAULT_URL).replace(/\/+$/, '')
  if (!key) throw new Error(`no API key. Ask the key's owner for one, then run: node code-search.mjs config <api-key>`)
  return { key, url }
}

function indexFile(root) {
  const abs = path.resolve(root)
  const hash = crypto.createHash('sha1').update(abs.toLowerCase()).digest('hex').slice(0, 10)
  return path.join(HOME, 'index', `${path.basename(abs)}-${hash}.json`)
}

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) yield* walk(path.join(dir, e.name))
    } else if (/\.(luau|lua)$/.test(e.name)) {
      yield path.join(dir, e.name)
    }
  }
}

// A top-level declaration starts a new piece: function X / local function X / X.y = function / X = function.
const BOUNDARY = /^(local\s+)?function\b|^[\w.:]+\s*=\s*function\b/

// Pieces cut at top-level boundaries; small neighbours merged up to MIN_LINES, long ones split into overlapping windows.
export function chunk(text) {
  const lines = text.split(/\r?\n/)
  const starts = [0]
  lines.forEach((l, i) => { if (i > 0 && BOUNDARY.test(l)) starts.push(i) })
  const pieces = starts.map((s, i) => [s, (starts[i + 1] ?? lines.length) - 1])
  const merged = []
  for (const p of pieces) {
    const last = merged.at(-1)
    if (last && last[1] - last[0] + 1 < MIN_LINES && p[1] - last[0] + 1 <= MAX_LINES) last[1] = p[1]
    else merged.push([...p])
  }
  const out = []
  for (const [s, e] of merged) {
    for (let a = s; a <= e; a += MAX_LINES - OVERLAP) {
      const b = Math.min(e, a + MAX_LINES - 1)
      const body = lines.slice(a, b + 1).join('\n')
      if (body.trim()) out.push({ start: a + 1, end: b + 1, text: body.slice(0, MAX_CHARS) })
      if (b === e) break
    }
  }
  return out
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Vectors cut to DIMS and re-normalised. Waits out the rate limit (429) a few times; other errors say what to do.
async function embed(texts) {
  const { key, url } = settings()
  for (let attempt = 1; ; attempt++) {
    let r
    try {
      r = await fetch(`${url}/embeddings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: 'qwen3-embedding-4b', input: texts }),
        signal: AbortSignal.timeout(120_000),
      })
    } catch (e) {
      throw new Error(`cannot reach ${url} (${e?.message ?? e}). The embedding server may be off; try again later and use grep meanwhile.`)
    }
    if (r.status === 429 && attempt <= 5) {
      const wait = Number(r.headers.get('retry-after')) || 60
      process.stderr.write(`\nrate limited, waiting ${wait}s...\n`)
      await sleep(wait * 1000)
      continue
    }
    if (r.status === 401) throw new Error('API key rejected (mistyped or revoked). Ask the key\'s owner, then: node code-search.mjs config <api-key>')
    if (!r.ok) throw new Error(`embedding server ${r.status}: ${(await r.text()).slice(0, 200)}`)
    return (await r.json()).data.sort((a, b) => a.index - b.index).map((d) => {
      const v = d.embedding.slice(0, DIMS)
      const n = Math.hypot(...v)
      return v.map((x) => x / n)
    })
  }
}

const pack = (v) => Buffer.from(new Float32Array(v).buffer).toString('base64')
const unpack = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.length / 4) }

function load(file) {
  try {
    const idx = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (idx.version === INDEX_VERSION) return idx
  } catch {}
  return null
}

async function index(root, quiet = false) {
  const abs = path.resolve(root)
  if (!fs.existsSync(abs)) throw new Error(`no such folder: ${abs}`)
  const file = indexFile(abs)
  const old = load(file)?.files ?? {}
  const files = {}
  const todo = []
  let kept = 0
  for (const f of walk(abs)) {
    if (fs.statSync(f).size > MAX_FILE) continue
    const rel = path.relative(abs, f).split(path.sep).join('/')
    const text = fs.readFileSync(f, 'utf8')
    const sha = crypto.createHash('sha1').update(text).digest('hex')
    if (old[rel]?.sha === sha) { files[rel] = old[rel]; kept++; continue }
    files[rel] = { sha, chunks: chunk(text).map((c) => ({ start: c.start, end: c.end, doc: `File: ${rel} (lines ${c.start}-${c.end})\n${c.text}` })) }
    todo.push(...files[rel].chunks)
  }
  // Saves only files whose chunks are all embedded, so a stopped run never leaves a half-embedded file behind.
  const save = () => {
    const done = {}
    for (const [rel, f] of Object.entries(files)) {
      if (f.chunks.every((c) => c.vec)) done[rel] = { sha: f.sha, chunks: f.chunks.map(({ start, end, vec }) => ({ start, end, vec })) }
    }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ version: INDEX_VERSION, root: abs, builtAt: new Date().toISOString(), files: done }))
  }
  const t = performance.now()
  let saved = Date.now()
  // A terminal gets a live counter; an agent's captured output gets one line per ~30 s instead of one per batch.
  let said = Date.now()
  const progress = (n) => {
    if (process.stderr.isTTY) process.stderr.write(`\rembedded ${n}/${todo.length} chunks`)
    else if (Date.now() - said > 30_000) { console.error(`embedded ${n}/${todo.length} chunks`); said = Date.now() }
  }
  if (todo.length > 400) console.error(`embedding ${todo.length} chunks, about ${Math.ceil(todo.length / 400)} min...`)
  for (let i = 0; i < todo.length; i += BATCH) {
    const vecs = await embed(todo.slice(i, i + BATCH).map((c) => c.doc))
    vecs.forEach((v, j) => { todo[i + j].vec = pack(v) })
    progress(Math.min(i + BATCH, todo.length))
    if (Date.now() - saved > SAVE_EVERY_MS) { save(); saved = Date.now() }
  }
  if (todo.length && process.stderr.isTTY) process.stderr.write('\n')
  save()
  const removed = Object.keys(old).filter((k) => !files[k]).length
  ;(quiet ? console.error : console.log)(`${Object.keys(files).length} files (${kept} unchanged, ${removed} removed), ${todo.length} chunks embedded in ` +
    `${((performance.now() - t) / 1000).toFixed(1)}s -> ${file}`)
}

async function search(root, query, k, json) {
  const abs = path.resolve(root)
  await index(abs, true)
  const idx = load(indexFile(abs))
  const [q] = await embed([QUERY_INSTRUCT + query])
  const hits = []
  for (const [rel, f] of Object.entries(idx.files)) {
    for (const c of f.chunks) {
      const v = unpack(c.vec)
      let s = 0
      for (let i = 0; i < DIMS; i++) s += q[i] * v[i]
      hits.push({ file: rel, start: c.start, end: c.end, score: s })
    }
  }
  if (!hits.length) return console.log(`no .luau/.lua files under ${abs}`)
  hits.sort((a, b) => b.score - a.score)
  const top = hits.slice(0, k)
  if (json) return console.log(JSON.stringify({ root: abs, query, results: top.map((h) => ({ ...h, score: +h.score.toFixed(3) })) }))
  for (const h of top) {
    const lines = fs.existsSync(path.join(abs, h.file)) ? fs.readFileSync(path.join(abs, h.file), 'utf8').split(/\r?\n/) : []
    const head = lines.slice(h.start - 1, h.end).filter((l) => l.trim()).slice(0, 2).map((l) => '    ' + l.trim().slice(0, 110))
    console.log(`${h.score.toFixed(3)}  ${h.file}:${h.start}-${h.end}\n${head.join('\n')}`)
  }
}

const [cmd, arg, ...rest] = process.argv.slice(2)
try {
  if (cmd === 'config' && arg) {
    fs.mkdirSync(HOME, { recursive: true })
    let cfg = {}
    try { cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')) } catch {}
    fs.writeFileSync(CONFIG, JSON.stringify({ ...cfg, key: arg }, null, 2) + '\n', { mode: 0o600 })
    console.log(`key saved to ${CONFIG}`)
  } else if (cmd === 'check') {
    const { url } = settings()
    const [v] = await embed(['local function AwardCoins(player, amount)'])
    console.log(`ok: ${url} answered with a ${v.length}-dim vector`)
  } else if (cmd === 'index' && arg) {
    await index(arg)
  } else if (cmd === 'search' && arg) {
    let k = 8, json = false
    const words = []
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '-k') k = Number(rest[++i]) || 8
      else if (rest[i] === '--json') json = true
      else words.push(rest[i])
    }
    if (!words.length) usage()
    await search(arg, words.join(' '), k, json)
  } else {
    usage()
  }
} catch (e) {
  console.error(e.message ?? e)
  process.exit(1)
}
