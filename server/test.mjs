import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import rules from '../target/web/rules.mjs'
import {dailyLimit,presence,command,enter,act,tick,view,hello,parse} from './room.mjs'

rules.initSync({module:readFileSync(new URL('../target/web/latch_bg.wasm',import.meta.url))})
assert.ok(dailyLimit(new Error('Daily request limit exceeded')))
assert.ok(dailyLimit('You have reached your quota for today'))
for(const msg of ['429 Too Many Requests','CPU limit exceeded','timeout','daily limit configuration'])
  assert.equal(dailyLimit(msg),false)
const both=[true,true]
assert.equal(parse('['),null)
assert.equal(hello({type:'create',token:'bad'}),false)
const {room:r}=enter(null,{type:'create',name:'甲'},'first',0)
assert.equal(enter(r,{type:'join',name:'乙'},'second',0).seat,1)
assert.equal(act(r,0,{type:'start',rev:r.rev},0,[true,false]),'WAIT')
assert.equal(enter(r,{type:'resume'},'third',0),'EXPIRED')
const send=(seat,type,data={})=>act(r,seat,{rev:r.rev,type,...data},10,both)
assert.equal(send(0,'start'),'WAIT')
assert.equal(send(1,'ready'),undefined)
assert.equal(send(0,'start'),undefined)
const a=r.turn,b=1-a
for(const i of [a,b]){
 const v=view(r,i,both,10)
 assert.deepEqual(v.mine,r.dice.slice(i*5,i*5+5))
 for(const field of ['players','dice','hands','hash','token'])assert.ok(!(field in v))
}
assert.equal(send(b,'raise',{count:1,face:1}),'TURN')
assert.equal(send(a,'challenge'),'ILLEGAL')
assert.equal(send(a,'raise',{count:11,face:1}),'ILLEGAL')
assert.equal(send(a,'raise',{count:1,face:r.dice[0]}),undefined)
assert.equal(send(b,'raise',{count:1,face:r.dice[0]}),'ILLEGAL')
assert.equal(send(b,'challenge',{rev:1}),'STALE')
assert.equal(send(b,'challenge'),undefined)
assert.equal(r.result.loser,b)
assert.deepEqual(view(r,a,both,10).hands.flat(),r.dice)
tick(r,r.deadline)
assert.equal(enter(r,{type:'resume'},'second',20).seat,1)
assert.equal(r.turn,b)
assert.equal(tick(r,r.deadline-1),false)
tick(r,r.deadline)
assert.equal(r.result.timeout,true)
assert.equal(r.result.winner,a)
tick(r,r.deadline)
assert.equal(r.phase,'Finished')
send(1,'ready');send(0,'start')
assert.deepEqual(r.losses,[0,0])
assert.equal(r.round,1)
send(1,'leave')
assert.equal(r.players[1].left,true)
send(0,'leave')
assert.equal(r.phase,'Closed')
console.log('Room validation, private views, challenge, reconnect, timeout, rematch and leave passed.')


for(const size of [2,3,4]){
 const {room}=enter(null,{type:'create',name:'P0'},'0',0)
 const online=Array(size).fill(true)
 const action=(i,type,args={})=>act(room,i,{type,rev:room.rev,...args},10,online)
 assert.equal(action(0,'start'),'WAIT')
 for(let i=1;i<size;i++)assert.equal(enter(room,{type:'join',name:'P'+i},String(i),0).seat,i)
 if(size===4)assert.equal(enter(room,{type:'join',name:'P4'},'4',0),'FULL')
 const readyRev=room.rev
 for(let i=1;i<size;i++){
   assert.equal(action(0,'start'),'WAIT')
   assert.equal(action(i,'ready',{rev:readyRev,phase:'Lobby',round:0,value:true}),undefined)
 }
 assert.equal(action(0,'start'),undefined)
 assert.equal(enter(room,{type:'join',name:'new'},'new',1),'STARTED')
 const first=room.turn
 for(let i=0;i<size-1;i++){
   const bidder=(first+i)%size
   for(let loss=1;loss<=2;loss++){
     const total=5*(size-i)
     assert.equal(room.dice.length,total)
     assert.equal(room.turn,bidder)
     for(let j=0;j<size;j++){
       const state=view(room,j,online,10)
       assert.equal(state.mine.length,room.losses[j]===2?0:5)
       assert.equal(state.hands,undefined)
       assert.equal(enter(room,{type:'resume'},String(j),10).seat,j)
     }
     assert.equal(action(bidder,'raise',{count:total+1,face:2}),'ILLEGAL')
     assert.equal(action(bidder,'raise',{count:total,face:1+room.dice[0]%6}),undefined)
     assert.equal(action(room.turn,'challenge'),undefined)
     assert.equal(room.losses[bidder],loss)
     assert.equal(room.result.loser,bidder)
     assert.deepEqual(view(room,bidder,online,10).hands.flat(),room.dice)
     tick(room,room.deadline)
   }
 }
 assert.equal(room.phase,'Finished')
 assert.equal(room.result.winner,(first+size-1)%size)
 for(let i=1;i<size;i++)action(i,'ready')
 action(0,'start')
 assert.deepEqual(room.losses,Array(size).fill(0))
 assert.equal(room.dice.length,size*5)
 console.log(size+' seats passed')
}

const lobby=enter(null,{type:'create',name:'A'},'a',0).room
for(const name of ['B','C'])enter(lobby,{type:'join',name},name,0)
const offline=[false,true,true]
presence(lobby,offline,0)
presence(lobby,[true,true,true],29999)
assert.equal(lobby.transferAt,null)
presence(lobby,offline,30000)
assert.equal(presence(lobby,offline,59999),false)
assert.equal(presence(lobby,offline,60000),true)
assert.equal(lobby.host,1)
assert.equal(presence(lobby,offline,60000),false)
assert.equal(act(lobby,2,{type:'reset',rev:lobby.rev},60000,offline),'WAIT')
assert.equal(act(lobby,1,{type:'reset',rev:lobby.rev},60000,offline),undefined)
assert.equal(lobby.players[0].name,'B')
const ready={type:'ready',value:true,round:0,phase:'Lobby',match:0,rev:lobby.rev,id:'b'.repeat(32)}
assert.equal(command(lobby,1,ready,61000,both),undefined)
assert.equal(command(lobby,1,ready,61000,both),'DUPLICATE')
assert.equal(command(lobby,1,{...ready,value:false},61000,both),'CONFLICT')
act(lobby,0,{type:'start',rev:lobby.rev},62000,both)
const at=lobby.deadline
assert.equal(tick(lobby,at),true)
assert.equal(tick(lobby,at),false)
assert.equal(lobby.losses.reduce((a,b)=>a+b),1)
console.log('Host grace, takeover, duplicate command and repeated alarm passed')
