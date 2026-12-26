import { trialVoice } from '../server/voice.js'
import { DurableObject } from 'cloudflare:workers'
import { handleAsNodeRequest } from 'cloudflare:node'
import { createServer } from 'node:http'
import { createApp } from '../server/app.js'
import { provider } from '../server/ai.js'
import { database, sessionStore } from './database.js'
import pilot from './pilot.json'

export class Relay extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const db = database(ctx.storage)
    const secret = Buffer.from(env.STORAGE_KEY, 'hex')
    this.runtime = {
      ...pilot,
      voice: trialVoice(env),
      password: env.DESK_PASSWORD,
      tokens: sessionStore(db, secret, 'deskSession', 8 * 3600000),
      sessions: sessionStore(db, secret, 'evalSession', 1800000),
    }
    this.config = {
      worker: this.runtime,
      db,
      secret,
      ai: provider(db, env.GEMINI_API_KEY || ''),
      enabled: true,
      consoleEnabled: true,
    }
  }
  initialize(origin) {
    if (!this.server) {
      const app = createApp({ ...this.config, publicOrigin: origin })
      this.server = createServer(app)
      this.server.listen(8080)
    }
  }
  async fetch(request) {
    const url = new URL(request.url)
    this.initialize(url.protocol === 'https:' ? url.origin : undefined)
    return handleAsNodeRequest(8080, request)
  }
  async scheduledTick() {
    if (!this.server) createApp(this.config)
    this.runtime.tokens.clean()
    await this.runtime.tick?.()
  }
}
function desk(env) {
  return env.RELAY.getByName('pilot')
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (
      request.headers.get('origin') &&
      request.headers.get('origin') !== url.origin
    )
      return new Response('Forbidden', { status: 403 })
    const headers = new Headers(request.headers)
    headers.set(
      'x-forwarded-for',
      headers.get('cf-connecting-ip') || '127.0.0.1',
    )
    headers.set('host', url.host)
    return desk(env).fetch(new Request(request, { headers }))
  },
  async scheduled(event, env) {
    await desk(env).scheduledTick()
  },
}
