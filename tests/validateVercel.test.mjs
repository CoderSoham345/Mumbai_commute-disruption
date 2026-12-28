import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { isValidCronExpression, validateVercelBuffer } from '../scripts/validate-vercel.mjs'

test('accepts valid vercel.json without BOM', () => {
  const buf = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'))
  const parsed = validateVercelBuffer(buf)
  assert.ok(Array.isArray(parsed.crons))
})

test('rejects UTF-8 BOM prefix', () => {
  const bom = Buffer.from([0xef, 0xbb, 0xbf])
  const body = Buffer.from('{"crons":[]}', 'utf8')
  assert.throws(() => validateVercelBuffer(Buffer.concat([bom, body])), /UTF-8 BOM/)
})

test('rejects invalid JSON', () => {
  assert.throws(() => validateVercelBuffer(Buffer.from('{invalid', 'utf8')), /not valid JSON/)
})

test('validates 5-field cron expressions and path', () => {
  assert.equal(isValidCronExpression('*/5 * * * *'), true)
  assert.equal(isValidCronExpression('0 0 * * *'), true)
  assert.equal(isValidCronExpression('* * * *'), false)
  assert.equal(isValidCronExpression('99 * * * *'), false)

  assert.throws(
    () => validateVercelBuffer(Buffer.from(JSON.stringify({ crons: [{ path: 'api/test', schedule: '0 * * * *' }] }))),
    /starting with "\/"/
  )
  assert.throws(
    () => validateVercelBuffer(Buffer.from(JSON.stringify({ crons: [{ path: '/api/test', schedule: 'bad cron' }] }))),
    /not a valid 5-field cron/
  )
})
