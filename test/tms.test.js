import test from 'node:test'
import assert from 'node:assert/strict'
import {sandbox} from '../server/tms.js'

test('adapter sends operation identity and requires exactly one matching event',async t=>{
  const plan={date:'2026-12-28',slot:'morning'}
  const timeline=[]
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,options})
    return Response.json({awb:'A1',timeline})
  })
  const api=sandbox('test','A1')
  await api.book(plan,'op1')
  assert.equal(calls[0].options.headers['Idempotency-Key'],'op1')
  assert.equal(calls[0].options.redirect,'error')
  assert.equal(await api.verified(plan),false)
  timeline.push({type:'reattempt',payload:plan})
  assert.equal(await api.verified(plan),true)
  assert.equal(await api.verified({...plan,slot:'evening'}),false)
  timeline.push(timeline[0])
  assert.equal(await api.verified(plan),false)
  assert.equal(calls[1].options.method,'GET')
})
