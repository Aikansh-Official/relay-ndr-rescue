import { z } from 'zod'
import { readFileSync, existsSync } from 'node:fs'
import { istDay } from './intent.js'

// Only known non-identifying vocabulary crosses the provider boundary.
const safe = new Set(
  'today tomorrow day after next morning evening afternoon later again delivery deliver please reschedule come home office work before after back available unavailable can cannot not no cash pay online prepaid payment change address wrong update order ordered never cancel return want dont did didn t i will be at in on the is it my this to me for instead ready kal parso aaj shaam sham subah dopahar ghar nahi hai hu ho aana dena bhej kar do paas paise bhai chahiye mujhe nahi karna abhi se baad mai main din fir kab milega आज कल परसों शाम सुबह दोपहर आना नहीं पैसे घर भेज देना चाहिए ऑनलाइन कल दिन भुगतान இன்று நாளை காலை மாலை மதியம் பணம் இல்லை வேண்டும் வேண்டாம் அனுப்புங்கள்'.split(
    ' ',
  ),
)
export function sanitize(text) {
  if (
    /[\p{N}@:/]|landmark|street|road|flat|house|sector|nagar|lane|pincode|गली|सड़क|தெரு/iu.test(
      text,
    )
  )
    return ''
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\p{M}]+/gu)
      ?.filter((w) => safe.has(w))
      .join(' ') || ''
  )
}
const shape = z.strictObject({
  action: z.enum(['reattempt', 'address', 'prepaid', 'rto', 'clarify']),
  day: z.int().min(-1).max(3),
  slot: z.enum(['morning', 'afternoon', 'evening', 'unknown']),
})
export function provider(db, configuredKey) {
  const key =
    configuredKey ??
    (
      process.env.GEMINI_API_KEY ||
      (existsSync('key.txt') ? readFileSync('key.txt', 'utf8') : '')
    ).trim()
  if (!key) return null
  db.exec(
    'CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY,n INTEGER,tokens INTEGER)',
  )
  return async (text, now) => {
    const input = sanitize(text)
    if (!input) return null
    const day = istDay(now)
    const quota = db
      .prepare(
        'INSERT INTO usage VALUES(?,1,0) ON CONFLICT(day) DO UPDATE SET n=n+1 WHERE n<20 RETURNING n',
      )
      .get(day)
    if (!quota) return null
    const schema = z.toJSONSchema(shape)
    delete schema.$schema
    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
      {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'Classify a masked delivery message. Day is offset from today, -1 for absent, conflicting or out of range. Use unknown for unspecified slot. Never infer consent. Ambiguous or negated requests: clarify.',
              },
            ],
          },
          contents: [{ parts: [{ text: input }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            temperature: 0,
          },
        }),
      },
    )
    if (!r.ok) throw Error('Provider unavailable')
    const data = await r.json()
    db.prepare('UPDATE usage SET tokens=tokens+? WHERE day=?').run(
      data.usageMetadata?.totalTokenCount || 0,
      day,
    )
    return shape.parse(JSON.parse(data.candidates[0].content.parts[0].text))
  }
}
