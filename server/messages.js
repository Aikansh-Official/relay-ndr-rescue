import { reply as schedule } from './schedule.js'
export { language } from './schedule.js'
const lines = {
  address: [
    'Send house number and street, landmark, city, six-digit PIN, separated by commas.',
    'House number aur street, landmark, city, 6 digit PIN comma se alag bhejein.',
    'मकान और सड़क, लैंडमार्क, शहर, छह अंकों का पिन अल्पविराम से अलग भेजें।',
    'வீடு மற்றும் தெரு, அடையாளம், நகரம், ஆறு இலக்க அஞ்சல் குறியீட்டை காற்புள்ளியால் பிரித்து அனுப்பவும்.',
  ],
  prepaid: [
    'Cash unavailable? Switch to online payment?',
    'Cash nahi hai? Online payment karein?',
    'नकद नहीं है? ऑनलाइन भुगतान करें?',
    'பணம் இல்லையா? இணையத்தில் செலுத்த வேண்டுமா?',
  ],
  rto: [
    'Was this order refused by mistake? Would you like to return it?',
    'Order galti se refuse hua? Return karna hai?',
    'क्या ऑर्डर गलती से मना हुआ? वापस भेजें?',
    'தவறுதலாக மறுத்தீர்களா? திருப்பி அனுப்ப வேண்டுமா?',
  ],
  confirm: [
    'Confirm this change?',
    'Yeh change confirm karein?',
    'इस बदलाव की पुष्टि करें?',
    'இந்த மாற்றத்தை உறுதி செய்யவா?',
  ],
  bad: [
    'PIN unavailable or unverified. Check and resend.',
    'PIN verify nahi hua. Dobara bhejein.',
    'पिन सत्यापित नहीं हुआ। फिर भेजें।',
    'அஞ்சல் குறியீடு சரிபார்க்கப்படவில்லை. மீண்டும் அனுப்பவும்.',
  ],
  done: [
    'Change verified.',
    'Change verify ho gaya.',
    'बदलाव सत्यापित हुआ।',
    'மாற்றம் உறுதி செய்யப்பட்டது.',
  ],
  pending: [
    'Change unverified.',
    'Abhi verify nahi hua.',
    'अभी पुष्टि नहीं हुई।',
    'இன்னும் உறுதியாகவில்லை.',
  ],
  closed: [
    'Understood. We’ll end this chat.',
    'Theek hai, chat yahin band karte hain.',
    'ठीक है, बातचीत यहीं समाप्त करते हैं।',
    'சரி, உரையாடலை முடிக்கிறோம்.',
  ],
  reminder: [
    'Do you still need help with your delivery?',
    'Delivery mein madad chahiye?',
    'डिलीवरी में सहायता चाहिए?',
    'டெலிவரிக்கு உதவி வேண்டுமா?',
  ],
  redirect: [
    'I can help with delivery changes only.',
    'Sirf delivery changes mein madad kar sakte hain.',
    'मैं सिर्फ डिलीवरी में सहायता कर सकता हूँ।',
    'டெலிவரி மாற்றங்களுக்கு மட்டும் உதவ முடியும்.',
  ],
}
export function say(item, key) {
  return lines[key][
    Math.max(0, ['en', 'hinglish', 'hi', 'ta'].indexOf(item.lang))
  ]
}
export function reply(item) {
  const { state, action, plan } = item
  if (state === 'stopped' || state === 'human') return { messages: [] }
  if (
    action === 'reattempt' &&
    ['asking', 'confirm', 'pending', 'done'].includes(state)
  )
    return schedule(item)
  let text = say(item, state === 'asking' ? action : state)
  if (state === 'confirm')
    text +=
      ' ' +
      (action === 'address'
        ? Object.values(plan).join(', ')
        : say(item, action))
  return { messages: [{ text }] }
}
