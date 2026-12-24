// Rotate server seats into the local first-person view.
const duel=(()=>{
 const endpoint=SERVER_ORIGIN||(['liam652.com','latch-liam652-git.pages.dev'].includes(location.hostname)?'https://latch-duel.cloudflare-easeful573.workers.dev':'')
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 const storage='latch.duel.v1'
 const errors={FULL:'房間已滿（4 人）',STARTED:'對戰已開始，請等下一桌',NOT_FOUND:'找不到房間，請確認房號',EXPIRED:'座位已失效',
   NAME:'請使用 1–12 字的中英文、數字、空格或底線',EXISTS:'房號已使用，請重新建房',
   TURN:'請等對方出手',STALE:'桌況已更新',WAIT:'等待全員就緒',ILLEGAL:'請提高喊點',BUSY:'連線繁忙'}
 let session,ws,state,pending=false,deadline=0,retry,attempts=0
 const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
 function store(){
   try{if(session)sessionStorage.setItem(storage,JSON.stringify(session));else sessionStorage.removeItem(storage)}catch{}
 }
 function notify(s){$('#network').textContent=s}
 function show(){
   if(!$('#lobby').open)$('#lobby').showModal()
 }
 function entry(text=''){
   $('#entry').hidden=false;$('#waiting').hidden=true
   $('#create').disabled=$('#join').disabled=false
   $('#back').textContent='返回單人';notify(text)
 }
 function lobby(){
   $('#entry').hidden=true;$('#waiting').hidden=false
   $('#copy').textContent=session.code
   $('#back').textContent='離開牌桌，返回單人'
   $('#members').replaceChildren()
   const size=state.names.length
   const waiting=state.phase==='Lobby'
   for(let i=0;i<(waiting?4:size);i++){
     const row=document.createElement('p')
     row.textContent=(i?'座位 '+(i+1)+'　':'房主　')+(state.names[i]??'空位')+(state.self===i?'（你）':'')+
       (!state.online[i]&&state.names[i]?' · 斷線':state.ready[i]?' · 已準備':'')
     $('#members').append(row)
   }
   const host=state.self===0,all=state.online.every(Boolean)
   const ready=state.ready.slice(1).filter(Boolean).length
   const canStart=all&&size>=2&&ready===size-1
   $('#ready').textContent=host?'開始對戰 · '+size+' 人':state.ready[state.self]?'取消準備':'準備好了'
   $('#ready').hidden=!waiting&&state.phase!=='Finished'
   $('#clearOffline').hidden=$('#ready').hidden||all||state.online.findIndex(Boolean)!==state.self
   $('#returnTable').hidden=waiting
   if($('#ready').hidden)return notify('對戰倒數仍在繼續，離桌後無法接回')
   $('#ready').disabled=pending||!all||(host&&!canStart)
   notify(!all?'有玩家離線，等待重連':size<2?'分享上方房號，至少兩人即可開局':
     canStart?'全員就緒，等待房主開始':'已入座 '+size+' / 4 · 來賓已準備 '+ready+' / '+(size-1))
 }
 function open(){
   if(state){lobby();show();return}
   entry()
   if(!endpoint&&location.protocol==='file:'){
     notify('多人模式需要房間服務，請用主機提供的網址開啟遊戲。')
     $('#create').disabled=$('#join').disabled=true
   }
   show()
 }
 function stop(text=''){
   clearTimeout(retry)
   if(ws){const old=ws;ws=null;old.close()}
   state=session=null;pending=false;attempts=0;store()
   $('#multiplayer').textContent='多人連線'
   $('#reset').hidden=false;$('#clock').hidden=true
   names.splice(1,3,'赤狐','夜鴉','灰狼')
   if(game.remote)start()
   if(text){entry(text);show()}else $('#lobby').close()
 }
 function canPlay(){return !pending&&ws?.readyState===1&&state?.phase==='Bidding'&&state.self===state.turn}
 function send(type,args={}){
   if(pending||ws?.readyState!==1||!state)return
   pending=true
   ws.send(JSON.stringify({type,rev:state.rev,...args}))
   $('#ready').disabled=true
   if(game.remote)controls()
 }
 function asGame(s){
   const count=s.names.length
   const positions=count===2?[0,2]:count===3?[0,1,3]:[0,1,2,3]
   const local=i=>i<0?-1:positions[(i-s.self+count)%count]
   const seats=Array(4).fill(-1)
   s.names.forEach((name,i)=>{
     const pos=local(i)
     seats[pos]=i
     if(pos)names[pos]=name.replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,12)||'對手'
   })
   const total=s.losses.filter(n=>n<2).length*5
   return {
     remote:true,timeout:s.result?.timeout,finished:s.phase==='Finished',
     free(){},turn:()=>local(s.turn),round:()=>s.round,
     count:()=>s.bid?.count??0,face:()=>s.bid?.face??0,bidder:()=>local(s.bid?.seat??0),
     losses:i=>s.losses[seats[i]]??2,winner:()=>local(s.result?.winner??-1),
     loser:()=>local(s.result?.loser??-1),actual:()=>s.result?.actual??0,
     dice:i=>{
       const seat=seats[i]
       if(seat<0)return []
       if(s.hands)return s.hands[seat]
       if(s.losses[seat]>=2)return []
       return i===0?s.mine:[0,0,0,0,0]
     },
     legal:(n,f)=>s.phase==='Bidding'&&wasm_bindgen.Match.valid_bid(total,s.bid?.count??0,s.bid?.face??0,n,f)
   }
 }
 function clock(){
   if(!state||!game.remote)return
   const waiting=!state.online[state.turn]&&state.phase==='Bidding'
   const time=Math.max(0,Math.ceil((deadline-performance.now())/1000))
   $('#clock').textContent=ws?.readyState!==1?'重新連線中':
     (waiting?'對手離線 · ':'')+(state.phase==='Finished'?'已結算':time+' 秒')
 }
 function apply(s){
   if(s.phase==='Closed'){stop('房間已關閉');return}
   if(state&&s.rev<state.rev)return
   const prev=state;state=s;pending=false;attempts=0
   deadline=performance.now()+s.deadline-s.now
   store()
   $('#multiplayer').textContent=session.code;$('#reset').hidden=true
   if(s.phase==='Lobby'){if(game.remote){names.splice(1,3,'赤狐','夜鴉','灰狼');start();$('#clock').hidden=true}lobby();show();return}
   if(prev?.rev===s.rev){
     if($('#lobby').open)lobby()
     if(game.remote)controls()
     clock();return
   }
   const newRoll=!game.remote||prev?.round!==s.round||prev?.phase==='Finished'&&s.phase==='Bidding'
   if($('#lobby').open&&s.phase!=='Finished')$('#lobby').close()
   game.free();game=asGame(s)
   if(newRoll)fresh()
   else if(s.phase!=='Finished'||prev?.phase==='Bidding')render()
   if(s.phase==='Finished'){
     $('#next').hidden=false;$('#next').textContent='再玩一局';$('#next').onclick=open
     if($('#lobby').open)lobby()
   }
   $('#clock').hidden=false;clock()
 }
 function connect(type){
   clearTimeout(retry)
   pending=true
   const url=new URL('/rooms/'+session.code,endpoint||location.origin)
   url.protocol=url.protocol==='https:'?'wss:':'ws:'
   const socket=ws=new WebSocket(url)
   const watchdog=setTimeout(()=>socket.close(),9000)
   socket.onopen=()=>socket.send(JSON.stringify({type,name:session.name,token:session.token}))
   socket.onmessage=e=>{
     if(socket!==ws)return
     clearTimeout(watchdog)
     const msg=JSON.parse(e.data)
     if(msg.type==='state')apply(msg)
     else if(!state||['EXPIRED','INVALID'].includes(msg.error))stop(errors[msg.error]||'請重新加入房間')
     else notify(errors[msg.error]||'請稍後再試')
   }
   socket.onclose=e=>{
     clearTimeout(watchdog)
     if(socket!==ws)return
     if(e.code===4001){stop('座位已在其他分頁接續');return}
     if(!state&&type!=='resume'){stop('無法連上房間服務，請確認網址及網路。');return}
     pending=true
     if(game.remote)controls()
     if(!state||state.phase==='Lobby'){show();$('#entry').hidden=true;$('#ready').disabled=true;notify('重連中…')}
     retry=setTimeout(()=>connect('resume'),Math.min(8000,1000*2**attempts++))
   }
 }
 function enter(type){
   const name=$('#nickname').value.trim()
   if(!/^[\p{L}\p{N} _-]{1,12}$/u.test(name))return notify(errors.NAME)
   const code=type==='create'?Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>alphabet[v%32]).join(''):$('#code').value.trim().toUpperCase()
   if(!/^[A-HJ-NP-Z2-9]{8}$/.test(code))return notify('請輸入八碼房號')
   session={code,name,token:id()}
   $('#create').disabled=$('#join').disabled=true;notify('正在連線…')
   connect(type)
 }
 function init(){
   $('#multiplayer').disabled=false;$('#multiplayer').onclick=open
   $('#create').onclick=()=>enter('create');$('#join').onclick=()=>enter('join')
   $('#copy').onclick=async()=>{
     try{await navigator.clipboard.writeText(session.code);notify('已複製房號')}
     catch{const r=document.createRange();r.selectNodeContents($('#copy'));getSelection().removeAllRanges();getSelection().addRange(r);notify('已選取房號，可手動複製')}
   }
   $('#ready').onclick=()=>state.self?send('ready',{value:!state.ready[state.self],phase:state.phase,round:state.round}):send('start')
   $('#clearOffline').onclick=()=>send('reset')
   $('#returnTable').onclick=()=>$('#lobby').close()
   $('#back').onclick=()=>{
     if(state&&ws?.readyState===1)ws.send(JSON.stringify({type:'leave',rev:state.rev}))
     stop()
   }
   $('#lobby').oncancel=e=>{if(session&&(!state||state.phase==='Lobby'))e.preventDefault()}
   setInterval(clock,250)
   try{session=JSON.parse(sessionStorage.getItem(storage))}catch{}
   if(session&&(endpoint||location.protocol!=='file:'))connect('resume')
 }
 return {init,send,canPlay,open}
})()

