import { trialVoice, reminderXml } from '../server/voice.js'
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
      wake: async (at) => {
        const alarm = await ctx.storage.getAlarm()
        if (!alarm || at < alarm) await ctx.storage.setAlarm(at)
      },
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
  async alarm() {
    await this.scheduledTick()
  }
  async scheduledTick() {
    if (!this.server) createApp(this.config)
    this.runtime.tokens.clean()
    this.runtime.cleanDemos?.()
    await this.runtime.tick?.()
  }
}
function desk(env) {
  return env.RELAY.getByName('relay-trial')
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (
      request.headers.get('origin') &&
      request.headers.get('origin') !== url.origin
    )
      return new Response('Forbidden', { status: 403 })
    // Serve the public, fixed TwiML without waking the desk or loading customer data.
    if (url.pathname === '/voice.xml') {
      if (!['GET', 'HEAD', 'POST'].includes(request.method))
        return new Response(null, { status: 405 })
      return new Response(request.method === 'HEAD' ? null : reminderXml, {
        headers: {
          'Content-Type': 'text/xml; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      })
    }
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
