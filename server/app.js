import express from 'express'
import helmet from 'helmet'
import {rateLimit} from 'express-rate-limit'
import {z} from 'zod'
import {createHash,randomUUID} from 'node:crypto'
import {language,reply} from './messages.js'
import {propose,valid} from './intent.js'
import {sandbox} from './tms.js'

const start=z.strictObject({
  awb:z.string().regex(/^[\w-]{1,80}$/),
  tms_api_key:z.string().regex(/^[!-~]{1,512}$/)
})
const turn=z.strictObject({text:z.string().trim().min(1).max(600)})
const yes=/^(yes|confirm|yes please|haan|han|हाँ|हां|जी हाँ|ஆம்|சரி)[.!।]*$/
const stop=/\b(stop|unsubscribe)\b|बंद करो|நிறுத்து/

export function createApp({db,enabled=false,connect=sandbox,now=Date.now}) {
  const app=express()
  app.use(helmet())
  app.get('/health',(_,res)=>res.json({ok:true}))
  if (!enabled) return app

  db.exec('CREATE TABLE IF NOT EXISTS cases (ref TEXT PRIMARY KEY, snapshot TEXT NOT NULL)')
  const load=db.prepare('SELECT snapshot FROM cases WHERE ref=?')
  const save=db.prepare('INSERT OR REPLACE INTO cases VALUES (?,?)')
  const sessions=new Map()
  const busy=new Set()
  const root='/api/eval/conversations'
  app.use(root,rateLimit({limit:90,windowMs:60000}),express.json({limit:'4kb'}))
  app.post(root,async(req,res)=>{
    const {awb,tms_api_key:key}=start.parse(req.body)
    const api=connect(key,awb)
    const event=await api.open()
    if (!event) return res.sendStatus(404)
    if (!['CUSTOMER_NOT_REACHABLE','FUTURE_DELIVERY_REQUESTED'].includes(event.reason_code)) return res.sendStatus(422)
    const ref=createHash('sha256').update(JSON.stringify([key,awb])).digest('hex')
    const record=load.get(ref)
    const item=record?JSON.parse(record.snapshot):{state:'asking',lang:event.customer?.preferred_language}
    if (!record) save.run(ref,JSON.stringify(item))
    const id=randomUUID()
    sessions.set(id,{ref,api,seen:item.proposal})
    setTimeout(()=>sessions.delete(id),1800000).unref()
    res.json({conversation_id:id,...reply(item)})
  })
  app.post(root+'/:id/messages',async(req,res)=>{
    const session=sessions.get(req.params.id)
    if (!session) return res.sendStatus(404)
    const {ref,api}=session
    const text=turn.parse(req.body).text.toLowerCase()
    const item=JSON.parse(load.get(ref).snapshot)
    const persist=()=>save.run(ref,JSON.stringify(item))
    if (stop.test(text)) {
      item.state='stopped'
      persist()
      return res.json(reply(item))
    }
    if (busy.has(ref)) return res.sendStatus(409)
    if (['done','stopped'].includes(item.state)) return res.json(reply(item))
    item.lang=language(text,item.lang)
    if (item.state==='confirm' && yes.test(text) && session.seen!==item.proposal) {
      session.seen=item.proposal
      return res.json(reply(item))
    }
    const confirming=item.state==='confirm' && yes.test(text) && valid(item.plan.date,now())
    if (!confirming && item.state!=='pending') {
      item.proposal=randomUUID()
      session.seen=item.proposal
      item.plan=propose(text,now())
      item.state=item.plan?'confirm':'asking'
      persist()
      return res.json(reply(item))
    }
    busy.add(ref)
    try {
      if (confirming) {
        item.state='pending'
        item.operation=randomUUID()
        persist()
        // A timeout can mean the write committed. Only a fresh read can settle it.
        await api.book(item.plan,item.operation).catch(()=>{})
      }
      const verified=await api.verified(item.plan).catch(()=>false)
      if (JSON.parse(load.get(ref).snapshot).state==='stopped') return res.json({messages:[]})
      if (verified) item.state='done'
      persist()
      res.json(reply(item))
    } finally {
      busy.delete(ref)
    }
  })
  app.use((err,req,res,next)=>{
    const invalid=err instanceof z.ZodError || err.status===400
    res.status(invalid?400:err.status===413?413:502).json({error:invalid?'Invalid request':'Request unavailable'})
  })
  return app
}

