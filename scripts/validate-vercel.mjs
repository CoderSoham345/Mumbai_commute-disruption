import fs from 'node:fs'
import path from 'node:path'

const CRON_FIELD_PATTERNS = [
  /^(\*|\*\/[1-9]\d*|[0-5]?\d(-[0-5]?\d)?(,[0-5]?\d(-[0-5]?\d)?)*)$/, // minute 0-59
  /^(\*|\*\/[1-9]\d*|([01]?\d|2[0-3])(-([01]?\d|2[0-3]))?(,([01]?\d|2[0-3])(-([01]?\d|2[0-3]))?)*)$/, // hour 0-23
  /^(\*|\*\/[1-9]\d*|([1-9]|[12]\d|3[01])(-([1-9]|[12]\d|3[01]))?(,([1-9]|[12]\d|3[01])(-([1-9]|[12]\d|3[01]))?)*)$/, // day 1-31
  /^(\*|\*\/[1-9]\d*|([1-9]|1[0-2])(-([1-9]|1[0-2]))?(,([1-9]|1[0-2])(-([1-9]|1[0-2]))?)*)$/, // month 1-12
  /^(\*|\*\/[1-9]\d*|[0-6](-[0-6])?(,[0-6](-[0-6])?)*)$/, // weekday 0-6
]

export function isValidCronExpression(expr) {
  if (typeof expr !== 'string') return false
  const fields = expr.trim().split(/\s+/)
  if (fields.length !== 5) return false
  return fields.every((field, idx) => CRON_FIELD_PATTERNS[idx].test(field))
}

export function validateVercelBuffer(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    throw new Error('vercel.json contains a leading UTF-8 BOM (0xEF 0xBB 0xBF). Re-save as UTF-8 without BOM.')
  }

  let parsed
  try {
    parsed = JSON.parse(buf.toString('utf8'))
  } catch (err) {
    throw new Error(`vercel.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`)
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('vercel.json must be a JSON object.')
  }

  if (parsed.crons !== undefined) {
    if (!Array.isArray(parsed.crons)) {
      throw new Error('vercel.json "crons" must be an array.')
    }
    for (let i = 0; i < parsed.crons.length; i++) {
      const cron = parsed.crons[i]
      if (typeof cron !== 'object' || cron === null) {
        throw new Error(`vercel.json crons[${i}] must be an object.`)
      }
      if (typeof cron.path !== 'string' || !cron.path.startsWith('/')) {
        throw new Error(`vercel.json crons[${i}].path must be a string starting with "/".`)
      }
      if (!isValidCronExpression(cron.schedule)) {
        throw new Error(`vercel.json crons[${i}].schedule "${String(cron.schedule)}" is not a valid 5-field cron expression.`)
      }
    }
  }

  return parsed
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
if (isMain) {
  const target = path.resolve(process.cwd(), 'vercel.json')
  try {
    const buf = fs.readFileSync(target)
    validateVercelBuffer(buf)
    console.log('vercel.json validation passed.')
  } catch (err) {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }
}
