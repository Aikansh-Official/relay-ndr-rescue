import {setTimeout as wait} from 'node:timers/promises'
const base='https://d2fx6o52qv8n2b.cloudfront.net/v1/'

export function sandbox(key,awb) {
  async function request(path,body,id) {
    const headers={Authorization:'Bearer '+key}
    if (body) Object.assign(headers,{'Content-Type':'application/json','Idempotency-Key':id})
    for (let i=0;i<3;i++) {
      const res=await fetch(base+path,{
        method:body?'POST':'GET',headers,body:JSON.stringify(body),
        redirect:'error',signal:AbortSignal.timeout(7000)
      })
      if (res.ok) return res.json()
      if (body || res.status<500 || i===2) throw Error('Sandbox request failed')
      await wait(300*2**i+Math.random()*200)
    }
  }
  const path='shipments/'+awb
  return {
    async open() {
      const data=await request('ndr?status=open&awb='+awb)
      const rows=Array.isArray(data)?data:data.items??data.events??data.data
      return rows?.find(x=>x.awb===awb && (!x.status || x.status==='open'))
    },
    book:(plan,id)=>request(path+'/reattempt',{...plan,note:'Customer confirmed'},id),
    async verified(plan) {
      const shipment=await request(path)
      if (shipment.awb!==awb || !Array.isArray(shipment.timeline)) return false
      const events=shipment.timeline.filter(e=>['reattempt','reattempt_scheduled'].includes(e.type))
      const payload=events[0]?.payload??events[0]
      return events.length===1 && payload.date===plan.date && payload.slot===plan.slot
    }
  }
}
