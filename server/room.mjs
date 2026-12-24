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
  while(r.losses[turn]===2)turn=(turn+1)%r.players.length
  r.turn=turn
  r.bid=null
  r.result=null;r.hands=null
  r.dice=Array.from({length:r.losses.filter(n=>n<2).length*5},()=>1+random(6))
  r.deadline=now+(r.players[turn].left?1000:33000)
}
function useGame(r,fn){
  const m=rules.Match.table(Uint8Array.from(r.dice),Uint8Array.from(r.losses),
    r.turn,r.bid?.count??0,r.bid?.face??0)
  if(!m)throw Error('Invalid room data')
  try{return fn(m)}finally{m.free()}
}
function settle(r,m,timeout,now){
  r.losses=r.players.map((_,i)=>m.losses(i))
  r.hands=r.players.map((_,i)=>Array.from(m.visible_dice(i,i)))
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
    else {r.phase='Finished';r.deadline=now+IDLE;r.ready.fill(false)}
  }else r.phase='Closed'
  r.rev++
  return true
}
// The random reconnect token originates in the tab and is never broadcast.
export function enter(room,msg,hash,now){
  if(msg.type==='create'){
    if(room)return 'EXISTS'
    room={phase:'Lobby',rev:0,round:0,players:[],ready:[],
      losses:[],deadline:now+IDLE,turn:0,bid:null,result:null}
  }
  if(!room||room.phase==='Closed')return 'NOT_FOUND'
  let seat=room.players.findIndex(p=>p.hash===hash)
  if(room.players[seat]?.left)return 'EXPIRED'
  if(seat<0){
    if(msg.type==='resume')return 'EXPIRED'
    if(room.phase!=='Lobby')return 'STARTED'
    if(room.players.length>=4)return 'FULL'
    if(typeof msg.name!=='string'||!nickname.test(msg.name.trim()))return 'NAME'
    seat=room.players.push({hash,name:msg.name.trim()})-1
    room.ready=room.players.map((_,i)=>room.ready[i]??false)
    room.losses=room.players.map(()=>0)
    room.rev++
  }
  return {room,seat}
}
function resetLobby(r,now){
  r.phase=r.players.length?'Lobby':'Closed'
  r.round=0;r.turn=0;r.ready=r.players.map(()=>false);r.losses=r.players.map(()=>0)
  r.result=r.hands=r.dice=r.bid=null
  r.deadline=now+IDLE
}
export function act(r,seat,msg,now,online){
  if(!r.players[seat])return 'INVALID'
  // Simultaneous ready clicks are independent, but stale game actions never are.
  if(msg.rev!==r.rev&&!(msg.type==='ready'&&typeof msg.value==='boolean'&&msg.round===r.round&&msg.phase===r.phase))return 'STALE'
  if(msg.type==='leave'){
    if(r.phase==='Lobby'||r.phase==='Finished'){
      r.players.splice(seat,1)
      resetLobby(r,now)
    }else{
      r.players[seat].left=true
      if(r.players.every(p=>p.left))r.phase='Closed'
      else if(r.phase==='Bidding'&&r.turn===seat)r.deadline=Math.min(r.deadline,now+1000)
    }
  }else if(r.phase==='Lobby'||r.phase==='Finished'){
    if(msg.type==='reset'&&seat===online.findIndex(Boolean)&&online.some(v=>!v)){
      r.players=r.players.filter((_,i)=>online[i])
      resetLobby(r,now)
      r.rev++
      return
    }
    if(r.players.length<2||!r.players.every((_,i)=>online[i]))return 'WAIT'
    if(msg.type==='ready'&&seat>0){
      r.ready[seat]=typeof msg.value==='boolean'?msg.value:!r.ready[seat]
    }else if(msg.type==='start'&&seat===0&&r.ready.slice(1).every(Boolean)){
      r.round=0;r.losses.fill(0);r.ready.fill(false)
      deal(r,random(r.players.length),now)
    }else return 'WAIT'
  }else{
    if(r.phase!=='Bidding'||seat!==r.turn)return 'TURN'
    const ok=useGame(r,m=>{
      if(msg.type==='raise'){
        const {count,face}=msg
        if(!Number.isInteger(count)||!Number.isInteger(face)||count<1||count>r.dice.length||
          face<1||face>6||!m.raise(count,face))return false
        r.bid={seat,count,face}
        r.turn=m.turn()
        r.deadline=now+(r.players[r.turn].left?1000:30000)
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
  if(r.result)out.hands=r.hands??[r.dice.slice(0,5),r.dice.slice(5)]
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

