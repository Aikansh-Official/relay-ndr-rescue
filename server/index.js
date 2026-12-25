import {DatabaseSync} from 'node:sqlite'
import {createApp} from './app.js'

const db=new DatabaseSync('pilot.sqlite')
const app=createApp({db,enabled:process.env.ENABLE_EVAL_HOOKS==='true'})
app.listen(3000,'127.0.0.1',()=>console.log('Pilot listening on http://127.0.0.1:3000'))
