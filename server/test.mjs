import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import rules from '../target/web/rules.mjs'
import {enter,act,tick,view,hello,parse} from './room.mjs'

rules.initSync({module:readFileSync(new URL('../target/web/latch_bg.wasm',import.meta.url))})
const both=[true,true]
assert.equal(parse('['),null)
assert.equal(hello({type:'create',token:'bad'}),false)
const {room:r}=enter(null,{type:'create',name:'甲'},'first',0)
assert.equal(enter(r,{type:'join',name:'乙'},'second',0).seat,1)
assert.equal(enter(r,{type:'join',name:'丙'},'third',0),'FULL')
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
assert.equal(r.phase,'Closed')
console.log('Room validation, private views, challenge, reconnect, timeout, rematch and leave passed.')

