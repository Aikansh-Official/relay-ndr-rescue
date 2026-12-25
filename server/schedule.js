const copy = {
  en: [
    'Delivery failed. Please choose a date within the next three days or today, except Sunday, and a morning, afternoon or evening slot.',
    'Confirm delivery?',
    'Delivery rescheduled.',
    'Booking unverified.',
    'morning',
    'afternoon',
    'evening',
  ],
  hinglish: [
    'Delivery nahi hui. Aaj se agle 3 din tak Sunday chhod kar date aur subah, dopahar ya shaam batayein.',
    'Delivery confirm karein?',
    'Delivery reschedule ho gayi.',
    'Booking verify nahi hui.',
    'subah',
    'dopahar',
    'shaam',
  ],
  hi: [
    'डिलीवरी नहीं हुई। आज से अगले तीन दिनों में रविवार छोड़कर तारीख और सुबह, दोपहर या शाम बताएं।',
    'डिलीवरी पक्की करें?',
    'डिलीवरी का समय बदल गया है।',
    'बुकिंग की पुष्टि नहीं हुई।',
    'सुबह',
    'दोपहर',
    'शाम',
  ],
  ta: [
    'டெலிவரி ஆகவில்லை. இன்று முதல் அடுத்த மூன்று நாட்களுக்குள் ஞாயிறு தவிர தேதி மற்றும் காலை, மதியம் அல்லது மாலை தெரிவிக்கவும்.',
    'டெலிவரியை உறுதி செய்யவா?',
    'டெலிவரி மாற்றப்பட்டது.',
    'பதிவை உறுதி செய்ய முடியவில்லை.',
    'காலை',
    'மதியம்',
    'மாலை',
  ],
}
export function language(text, fallback) {
  if (/[ऀ-ॿ]/.test(text)) return 'hi'
  if (/[஀-௿]/.test(text)) return 'ta'
  if (/\b(kal|aaj|parso|subah|shaam|dopahar|haan)\b/.test(text))
    return 'hinglish'
  if (/today|tomorrow|morning|afternoon|evening/.test(text)) return 'en'
  return fallback
}
export function reply({ lang, state, plan }) {
  if (state === 'stopped') return { messages: [] }
  const words = Object.hasOwn(copy, lang) ? copy[lang] : copy.en
  const index = { asking: 0, confirm: 1, done: 2, pending: 3 }[state]
  const slot =
    plan && words[4 + ['morning', 'afternoon', 'evening'].indexOf(plan.slot)]
  const detail = plan ? ' ' + plan.date + ' · ' + slot : ''
  return { messages: [{ text: words[index] + detail }] }
}
