// Local nearest-neighbour intent model. Examples are authored separately from the evaluation pack.
const examples = {
  schedule: [
    'deliver today morning',
    'tomorrow evening please',
    'afternoon delivery',
    'kal subah aana',
    'aaj shaam',
    'parso dopahar',
    'कल सुबह',
    'आज शाम',
    'परसों दोपहर',
    'நாளை காலை',
    'இன்று மாலை',
    'நாளை மதியம்',
  ],
  decline: [
    'cancel my order',
    'do not deliver',
    'nahi chahiye',
    'नहीं चाहिए',
    'வேண்டாம்',
  ],
  other: [
    'change my address',
    'refund please',
    'what is the price',
    'payment link',
  ],
}

function grams(text) {
  const result = new Set()
  for (const word of text.split(/\s+/)) {
    const token = '^' + word + '$'
    for (let i = 0; i + 2 < token.length; i++) result.add(token.slice(i, i + 3))
  }
  return result
}

const training = Object.entries(examples).flatMap(([intent, rows]) =>
  rows.map((row) => ({ intent, features: grams(row) })),
)

export function classify(text) {
  const input = grams(text)
  let best = 0.23
  let decision = 'unknown'
  for (const { intent, features } of training) {
    const overlap = features.intersection(input).size
    const score = overlap / Math.sqrt(features.size * input.size)
    if (score > best) {
      best = score
      decision = intent
    }
  }
  return decision
}

const days = [
  ['today', 'aaj', 'आज', 'இன்று'],
  ['tomorrow', 'kal', 'कल', 'நாளை'],
  ['parso', 'parson', 'परसो', 'परसों', 'நாளைமறுநாள்'],
]
const slots = {
  morning: ['morning', 'subah', 'सुबह', 'காலை', 'காலையில்'],
  afternoon: ['afternoon', 'dopahar', 'दोपहर', 'மதியம்', 'மதியத்தில்'],
  evening: ['evening', 'shaam', 'sham', 'शाम', 'மாலை', 'மாலையில்'],
}

export function istDay(now, offset = 0) {
  return new Date(now + 19800000 + offset * 86400000).toISOString().slice(0, 10)
}

export function valid(date, now) {
  return (
    [0, 1, 2, 3].some((n) => istDay(now, n) === date) &&
    new Date(date).getUTCDay() !== 0
  )
}

export function propose(text, now) {
  text = text
    .replace(/\bday after tomorrow\b/g, 'parso')
    .replace(/\b(nahi tha|was not home)\b/g, '')
    .replace(/நாளை மறுநாள்/g, 'நாளைமறுநாள்')
  if (
    classify(text) !== 'schedule' ||
    /\b(no|not|never|nahi|cancel|except|after|before)\b|नहीं|வேண்டாம்/.test(text)
  )
    return null
  const words = text.split(/[^\p{L}\p{M}\d-]+/u)
  const dates = words.filter((w) => /^\d{4}-\d\d-\d\d$/.test(w))
  days.forEach((aliases, i) => {
    if (aliases.some((w) => words.includes(w))) dates.push(istDay(now, i))
  })
  const matches = Object.keys(slots).filter((k) =>
    slots[k].some((w) => words.includes(w)),
  )
  if (dates.length !== 1 || matches.length !== 1 || !valid(dates[0], now))
    return null
  return { date: dates[0], slot: matches[0] }
}
