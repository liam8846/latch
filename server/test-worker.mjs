// Run against the Wrangler dry-run bundle using local workerd, never a live room.
import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {WebSocket} from './vendor/ws/wrapper.mjs'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
const {Miniflare,convertV4MiniflareOptions}=createRequire(resolve(process.env.MF_ROOT||'target/cf','package.json'))('miniflare')
const root=resolve('target/m5')
const mf=new Miniflare(convertV4MiniflareOptions({workers:[{
 name:'latch',compatibilityDate:'2026-01-01',
 modulesRoot:root,modules:readdirSync(root).sort().reverse().filter(f=>/\.wasm$|^worker.js$/.test(f)).map(f=>({
   type:f.endsWith('.wasm')?'CompiledWasm':'ESModule',path:resolve(root,f)
 })),
 durableObjects:{ROOMS:{className:'DiceRoom',useSQLite:true}},
 bindings:{PAGES_ORIGIN:'https://liam652.com'}
}]}))
const code='ABCDEFGH'
const uid=()=>randomUUID().replaceAll('-','')
const expire=setTimeout(()=>{console.error('timeout');process.exit(1)},20000)
const peers=[]
async function client(type,token=uid()+uid()){
 const url=await mf.ready
 const ws=new WebSocket('ws://'+url.host+'/rooms/'+code,{origin:'https://liam652.com'})
 const p={ws,token,queue:[],send:m=>ws.send(JSON.stringify(m))}
 p.wait=async predicate=>{
   for(;;){
     const msg=p.queue.shift()??await new Promise(resolve=>p.resolve=resolve)
     if(predicate(msg))return msg
   }
 }
 ws.on('message',raw=>{
   const msg=JSON.parse(raw)
   if(p.resolve){const done=p.resolve;p.resolve=null;done(msg)}
   else p.queue.push(msg)
 })
 await once(ws,'open')
 p.send({type,name:'Player',token})
 p.s=await p.wait(()=>true)
 peers.push(p)
 return p
}
function action(state,type,args={}){return {type,match:state.match,rev:state.rev,id:uid(),...args}}
const rev=n=>m=>m.rev===n
try{
 const a=await client('create'),b=await client('join'),c=await client('join')
 const last=await Promise.all([client('join'),client('join')])
 assert.equal(last.filter(p=>p.s.error==='FULL').length,1)
 const d=last.find(p=>p.s.self===3)
 const players=[a,b,c,d]
 let s=await a.wait(rev(4))
 for(const p of players.slice(1))p.send(action(s,'ready',{value:true,phase:'Lobby',round:0}))
 s=await a.wait(rev(7))
 a.send(action(s,'start'))
 const privateStates=await Promise.all(players.map(p=>p.wait(rev(8))))
 for(const m of privateStates){
   assert.equal(m.mine.length,5)
   for(const f of ['hands','dice','players','receipts','hash','token'])assert.ok(!(f in m))
 }
 s=privateStates[0]
 const bidder=players[s.turn],next=(s.turn+1)%4
 const raise=action(s,'raise',{count:1,face:privateStates[s.turn].mine[0]})
 players[next].send(raise)
 await players[next].wait(m=>m.error==='TURN')
 bidder.send({...raise,dice:[6]})
 await bidder.wait(m=>m.error==='INVALID')
 bidder.send(raise)
 s=await bidder.wait(rev(9))
 const old=players[next],closed=once(old.ws,'close')
 const current=await client('resume',old.token)
 assert.equal((await closed)[0],4001)
 assert.deepEqual(current.s.mine,privateStates[next].mine)
 const challenge=action(s,'challenge')
 current.send(challenge)
 const result=await current.wait(rev(10))
 assert.equal(result.losses[next],1)
 assert.deepEqual(result.hands,privateStates.map(m=>m.mine))
 await mf.unsafeEvictDurableObject('latch','DiceRoom',{name:code,webSockets:'hibernate'})
 current.send(challenge)
 const replay=await current.wait(rev(10))
 assert.deepEqual(replay.losses,result.losses)
 assert.deepEqual(replay.result,result.result)
 current.send({...challenge,type:'start'})
 await current.wait(m=>m.error==='CONFLICT')
 current.send({...challenge,id:uid()})
 await current.wait(m=>m.error==='STALE')
 const refreshed=await client('resume',current.token)
 assert.deepEqual(refreshed.s.hands,result.hands)
 const nextRound=await refreshed.wait(rev(11))
 assert.equal(nextRound.phase,'Bidding')
 assert.equal(nextRound.losses[next],1)
 console.log('workerd: last-seat race, privacy, turn, replacement, hibernation, duplicate, conflict, reveal reconnect and alarm passed')
}finally{
 clearTimeout(expire)
 for(const p of peers)p.ws.terminate()
 await mf.dispose()
}
