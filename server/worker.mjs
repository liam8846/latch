import core from '../target/web/latch_bg.wasm'
import rules from '../target/web/rules.mjs'
import {act,enter,view,tick,route,digest,parse,hello} from './room.mjs'

rules.initSync({module:core})
export default {
  fetch(request,env){
    const path=route.exec(new URL(request.url).pathname)
    if(!path||request.method!=='GET'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')
      return new Response(null,{status:404})
    if(!env.PAGES_ORIGIN||request.headers.get('Origin')!==env.PAGES_ORIGIN)
      return new Response(null,{status:403})
    return env.ROOMS.get(env.ROOMS.idFromName(path[1])).fetch(request)
  }
}

export class DiceRoom {
  constructor(ctx){
    this.ctx=ctx
    ctx.blockConcurrencyWhile(async()=>{this.room=await ctx.storage.get('room')})
  }
  fetch(){
    if(this.ctx.getWebSockets().length>=8)return new Response(null,{status:429})
    const [client,server]=Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({until:Date.now()+5000})
    this.schedule()
    return new Response(null,{status:101,webSocket:client})
  }
  clients(){
    const seats=[null,null]
    for(const socket of this.ctx.getWebSockets()){
      const a=socket.deserializeAttachment()
      if(socket.readyState===1&&a?.seat!=null)seats[a.seat]=socket
    }
    return seats
  }
  schedule(){
    let next=this.room?.deadline??Infinity
    for(const socket of this.ctx.getWebSockets()){
      const until=socket.deserializeAttachment()?.until
      if(!until)continue
      if(until<=Date.now()){socket.serializeAttachment(null);socket.close(1008)}
      else next=Math.min(next,until)
    }
    if(Number.isFinite(next))this.ctx.storage.setAlarm(next)
    else this.ctx.storage.deleteAlarm()
  }
  publish(){
    const r=this.room
    if(r){
      const clients=this.clients(),online=clients.map(Boolean)
      clients.forEach((ws,i)=>{
        if(!ws)return
        ws.send(JSON.stringify(view(r,i,online,Date.now())))
        if(r.phase==='Closed'){ws.serializeAttachment(null);ws.close(1000)}
      })
      if(r.phase==='Closed'){
        this.room=null
        this.ctx.storage.delete('room')
      }else this.ctx.storage.put('room',r)
    }
    this.schedule()
  }
  async webSocketMessage(ws,raw){
    const msg=parse(raw),a=ws.deserializeAttachment()
    if(!a)return
    function reject(error){
      ws.send(JSON.stringify({type:'error',error}))
      ws.close(1008)
    }
    if(!msg)return reject('INVALID')
    if(a.seat==null){
      if(a.checking||!hello(msg))return reject('INVALID')
      ws.serializeAttachment({...a,checking:true})
      const hash=await digest(msg.token)
      if(ws.readyState!==1||a.until<=Date.now())return
      const entry=enter(this.room,msg,hash,Date.now())
      if(typeof entry==='string')return reject(entry)
      this.room=entry.room
      const old=this.clients()[entry.seat]
      if(old){old.serializeAttachment(null);old.close(4001,'Replaced')}
      ws.serializeAttachment({seat:entry.seat})
      tick(this.room,Date.now())
    }else{
      if(!this.room||this.clients()[a.seat]!==ws)return
      const now=Date.now()
      if(!a.last||now-a.last>=1000){a.last=now;a.burst=0}
      if(++a.burst>20)return reject('INVALID')
      ws.serializeAttachment(a)
      if(!tick(this.room,now)){
        const online=this.clients().map(Boolean)
        const error=act(this.room,a.seat,msg,now,online)
        if(error){
          ws.send(JSON.stringify({type:'error',error}))
          ws.send(JSON.stringify(view(this.room,a.seat,online,now)))
          return
        }
      }
    }
    this.publish()
  }
  alarm(){
    if(tick(this.room,Date.now()))this.publish()
    else this.schedule()
  }
  webSocketClose(ws){
    ws.serializeAttachment(null)
    this.publish()
  }
  webSocketError(ws){this.webSocketClose(ws)}
}
