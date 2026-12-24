import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {WebSocketServer} from './vendor/ws/wrapper.mjs'
import rules from '../target/web/rules.mjs'
import {command,presence as reconcile,enter,view,tick,route,digest,parse,hello} from './room.mjs'

rules.initSync({module:readFileSync(new URL('../target/web/latch_bg.wasm',import.meta.url))})
const html=readFileSync(new URL('../dist/index.html',import.meta.url))
const rooms=new Map(),limits=new Map()
const server=createServer((req,res)=>{
  if(req.method!=='GET'||req.url.split('?')[0]!=='/'){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  res.end(html)
})
const hub=new WebSocketServer({noServer:true,maxPayload:2048})
server.on('upgrade',(req,socket,head)=>{
  const ip=req.socket.remoteAddress
  const path=route.exec(req.url)
  if(!path||req.headers.origin!=='http://'+req.headers.host||limits.get(ip)>=80){
    socket.destroy();return
  }
  limits.set(ip,(limits.get(ip)??0)+1)
  hub.handleUpgrade(req,socket,head,ws=>connect(ws,path[1]))
})
setInterval(()=>limits.clear(),60000).unref()
function online(t){return t.room.players.map(p=>t.clients.get(p.hash)?.readyState===1)}
function publish(t){
  const presence=online(t)
  reconcile(t.room,presence,Date.now())
  t.room.players.forEach(({hash},i)=>{
    const c=t.clients.get(hash)
    if(!presence[i])return
    if(c.bufferedAmount>65536){c.terminate();return}
    c.send(JSON.stringify(view(t.room,i,presence,Date.now())))
    if(t.room.phase==='Closed')c.close(1000)
  })
  if(t.room.phase==='Closed')rooms.delete(t.code)
}
setInterval(()=>{
  const now=Date.now()
  for(const t of rooms.values()){
    if(t.emptySince&&now-t.emptySince>120000){rooms.delete(t.code);continue}
    if(tick(t.room,now)||reconcile(t.room,online(t),now))publish(t)
  }
},250).unref()
function connect(ws,code){
  let t,hash,checking=false,burst=0,last=Date.now()
  const timeout=setTimeout(()=>ws.close(1008),5000)
  function fail(error,close=false){
    ws.send(JSON.stringify({type:'error',error}))
    if(close)ws.close(1008)
  }
  ws.on('error',()=>ws.terminate())
  ws.on('message',async (raw,binary)=>{
    if(Date.now()-last>=1000){burst=0;last=Date.now()}
    if(t&&!binary&&raw.toString()==='ping'&&++burst<=20)return ws.send('pong')
    const msg=parse(binary?null:raw.toString())
    if(!msg||++burst>20)return fail('INVALID',true)
    if(!t){
      if(checking||!hello(msg))return fail('INVALID',true)
      checking=true
      hash=await digest(msg.token)
      if(ws.readyState!==1)return
      const existing=rooms.get(code)
      if(!existing&&rooms.size>=512)return fail('BUSY',true)
      const entry=enter(existing?.room,msg,hash,Date.now())
      if(typeof entry==='string')return fail(entry,true)
      clearTimeout(timeout)
      t=existing??{room:entry.room,clients:new Map(),code}
      rooms.set(code,t)
      const old=t.clients.get(hash)
      t.clients.set(hash,ws);t.emptySince=0
      old?.close(4001,'Replaced')
      tick(t.room,Date.now())
    }else{
      const seat=t.room.players.findIndex(p=>p.hash===hash&&!p.left)
      if(seat<0||t.clients.get(hash)!==ws)return ws.close(1008)
      const now=Date.now()
      if(!tick(t.room,now)){
        const error=command(t.room,seat,msg,now,online(t))
        if(error){if(error!=="DUPLICATE")fail(error);ws.send(JSON.stringify(view(t.room,seat,online(t),now)));return}
      }
    }
    publish(t)
  })
  ws.on('close',()=>{
    clearTimeout(timeout)
    if(!t||t.clients.get(hash)!==ws)return
    t.clients.delete(hash)
    if(!online(t).some(Boolean))t.emptySince=Date.now()
    if(t.room.phase!=='Closed')publish(t)
  })
}
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||8787)
server.listen(port,host,()=>console.log('Latch http://'+host+':'+port+'/'))

