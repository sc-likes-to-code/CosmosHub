#!/usr/bin/env node

/**
 * CosmosHub — Rebuild missing daily Markdown archives from the persistent index.
 *
 * Between 1 Nov 2026 and the commit-archive.js fix, each run wrote its archive
 * file into a new month folder that `git status --porcelain` reported only as a
 * folder, so the file was never committed. Every article from those runs is still
 * in data/news-index.json with its archivedDate and collection, so the archives
 * can be rebuilt from it.
 *
 * Usage: node scripts/rebuild-archives.js [--from YYYY-MM-DD] [--to YYYY-MM-DD]
 * Only days whose archive file does not exist are written.
 */

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadIndex, updateArchiveFile, determineCollection } from './ingest.js'

function argValue(name) {
  const i = process.argv.indexOf(name)
  return i !== -1 ? process.argv[i + 1] : null
}

const from = argValue('--from') || '2026-11-01'
const to = argValue('--to') || '9999-12-31'

const index = loadIndex(resolve(process.cwd(), 'data/news-index.json'))
const byDay = new Map()

for (const a of Object.values(index.articles)) {
  if (!a.archivedDate || a.archivedDate < from || a.archivedDate > to) continue
  if (!byDay.has(a.archivedDate)) byDay.set(a.archivedDate, { morning: [], evening: [] })
  const slot = a.collection === 'evening' ? 'evening' : 'morning'
  byDay.get(a.archivedDate)[slot].push({
    title: a.title,
    canonicalUrl: a.canonicalUrl,
    category: a.category,
    pubDate: a.pubDate,
    source: { name: a.source, key: a.sourceKey }
  })
}

const newestFirst = (x, y) => (Date.parse(y.pubDate) || 0) - (Date.parse(x.pubDate) || 0) || x.title.localeCompare(y.title)

let written = 0
for (const day of [...byDay.keys()].sort()) {
  const [year, month] = day.split('-')
  const archivePath = resolve(process.cwd(), `news-archive/${year}/${month}/${day}.md`)
  if (existsSync(archivePath)) {
    console.log(`• ${day}: archive already exists, left as is`)
    continue
  }
  for (const type of ['morning', 'evening']) {
    const items = byDay.get(day)[type]
    if (items.length === 0) continue
    items.sort(newestFirst)
    updateArchiveFile(archivePath, day, determineCollection(type).label, type, items)
  }
  written++
  const { morning, evening } = byDay.get(day)
  console.log(`✓ ${day}: rebuilt (${morning.length} morning, ${evening.length} evening)`)
}

console.log(`Done. ${written} archive file(s) rebuilt.`)
