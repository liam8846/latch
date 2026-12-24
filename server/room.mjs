// One serialized room. Transport adapters supply sockets, storage and a clock.
import rules from '../target/web/rules.mjs'

export const route=/^\/rooms\/([A-HJ-NP-Z2-9]{8})$/
export const digest=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode(token)))).join('.')
export const nickname=/^[\p{L}\p{N} _-]{1,12}$/u
export function random(n){
  const b=new Uint8Array(1)
  do{crypto.getRandomValues(b)}while(b[0]>=256-256%n)
  return b[0]%n
}
const IDLE=15*60_000
function deal(r,turn,now){
  r.phase='Bidding'
  r.round++
  r.turn=turn
  r.bid=null
  r.result=null
  r.dice=Array.from({length:10},()=>1+random(6))
  r.deadline=now+33000
}
function useGame(r,fn){
  const m=rules.Match.duel(Uint8Array.from(r.dice),Uint8Array.from(r.losses),
    r.turn,r.bid?.count??0,r.bid?.face??0)
  if(!m)throw Error('Invalid room data')
  try{return fn(m)}finally{m.free()}
}
function settle(r,m,timeout,now){
  r.losses=[m.losses(0),m.losses(1)]
  r.result={loser:m.loser(),winner:m.winner(),actual:m.actual(),timeout}
  r.phase='Reveal'
  r.deadline=now+6000
}
export function tick(r,now){
  if(!r||now<r.deadline)return false
  if(r.phase==='Bidding'){
    useGame(r,m=>{m.forfeit();settle(r,m,true,now)})
  }else if(r.phase==='Reveal'){
    if(r.result.winner<0)deal(r,r.result.loser,now)
    else {r.phase='Finished';r.deadline=now+IDLE;r.ready=[false,false]}
  }else r.phase='Closed'
  r.rev++
  return true
}
// The random reconnect token originates in the tab and is never broadcast.
export function enter(room,msg,hash,now){
  if(msg.type==='create'){
    if(room)return 'EXISTS'
    room={phase:'Lobby',rev:0,round:0,players:[],ready:[false,false],
      losses:[0,0],deadline:now+IDLE,turn:0,bid:null,result:null}
  }
  if(!room||room.phase==='Closed')return 'NOT_FOUND'
  let seat=room.players.findIndex(p=>p.hash===hash)
  if(seat<0){
    if(msg.type==='resume')return 'EXPIRED'
    if(room.players.length>=2||room.phase!=='Lobby')return 'FULL'
    if(typeof msg.name!=='string'||!nickname.test(msg.name.trim()))return 'NAME'
    seat=room.players.push({hash,name:msg.name.trim()})-1
    room.rev++
  }
  return {room,seat}
}
export function act(r,seat,msg,now,online){
  if(msg.rev!==r.rev)return 'STALE'
  if(msg.type==='leave'){
    r.phase='Closed'
  }else if(r.phase==='Lobby'||r.phase==='Finished'){
    if(!online.every(Boolean))return 'WAIT'
    if(msg.type==='ready'&&seat===1){
      r.ready[1]=!r.ready[1]
    }else if(msg.type==='start'&&seat===0&&r.ready[1]){
      r.round=0;r.losses=[0,0];r.ready=[false,false]
      deal(r,random(2),now)
    }else return 'WAIT'
  }else{
    if(r.phase!=='Bidding'||seat!==r.turn)return 'TURN'
    const ok=useGame(r,m=>{
      if(msg.type==='raise'){
        const {count,face}=msg
        if(!Number.isInteger(count)||!Number.isInteger(face)||count<1||count>10||
          face<1||face>6||!m.raise(count,face))return false
        r.bid={seat,count,face}
        r.turn=m.turn()
        r.deadline=now+30000
      }else if(msg.type==='challenge'&&m.challenge())settle(r,m,false,now)
      else return false
      return true
    })
    if(!ok)return 'ILLEGAL'
  }
  r.rev++
}
export function view(r,seat,online,now){
  // Explicit whitelist: no credentials, opponent hand or seeds during bidding.
  const out={type:'state',self:seat,rev:r.rev,phase:r.phase,round:r.round,
    online,names:r.players.map(p=>p.name),ready:r.ready,turn:r.turn,
    losses:r.losses,bid:r.bid,result:r.result,deadline:r.deadline,now}
  if(r.phase==='Bidding')out.mine=useGame(r,m=>Array.from(m.visible_dice(seat,seat)))
  if(r.result)out.hands=[r.dice.slice(0,5),r.dice.slice(5)]
  return out
}

export function parse(raw){
  if(typeof raw!=='string'||raw.length>640)return null
  try{
    const m=JSON.parse(raw)
    if(m&&typeof m.type==='string')return m
  }catch{}
  return null
}
export function hello(m){
  return m&&['create','join','resume'].includes(m.type)&&typeof m.token==='string'&&/^[a-f0-9]{64}$/.test(m.token)
}

