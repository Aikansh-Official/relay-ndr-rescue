import { DatabaseSync } from 'node:sqlite'
import { createApp } from './app.js'
import { localSecret } from './store.js'
import { provider } from './ai.js'
const db = new DatabaseSync('pilot.sqlite')
// Re-read the ignored local file when the developer saves their key.
import { watchFile } from 'node:fs'
let model = provider(db)
watchFile('key.txt', { interval: 2500, persistent: false }, () => {
  model = provider(db)
})
const ai = (text, now) => (model ? model(text, now) : Promise.resolve(null))
ai.available = () => !!model
const app = createApp({
  db,
  secret: localSecret(),
  ai,
  enabled: process.env.ENABLE_EVAL_HOOKS === 'true',
  consoleEnabled: true,
  publicOrigin: process.env.PUBLIC_ORIGIN,
})
app.listen(3000, '127.0.0.1', () =>
  console.log('Pilot listening on http://127.0.0.1:3000'),
)
