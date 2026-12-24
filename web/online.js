// Canonical server seats 0/1 become local positions 0 (you) and 2 (opposite).
const duel=(()=>{
 const endpoint=SERVER_ORIGIN
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 const storage='latch.duel.v1'
 const errors={FULL:'房間已滿',NOT_FOUND:'找不到房間，請確認房號',EXPIRED:'座位已失效',
   NAME:'請使用 1–12 字的中英文、數字、空格或底線',EXISTS:'房號已使用，請重新建房',
   TURN:'請等對方出手',STALE:'桌況已更新',WAIT:'等待雙方就緒',ILLEGAL:'請提高喊點',BUSY:'連線繁忙'}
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
   for(let i=0;i<2;i++){
     const row=document.createElement('p')
     row.textContent=(i?'來賓　':'房主　')+(state.names[i]??'等待加入')+(state.self===i?'（你）':'')+
       (!state.online[i]&&state.names[i]?' · 斷線':state.ready[i]?' · 已準備':'')
     $('#members').append(row)
   }
   const host=state.self===0,all=state.online.every(Boolean)
   $('#ready').textContent=host?'開始對戰':state.ready[1]?'取消準備':'準備好了'
   $('#ready').hidden=!['Lobby','Finished'].includes(state.phase)
   $('#returnTable').hidden=state.phase==='Lobby'
   if($('#ready').hidden)return notify('對戰倒數仍在繼續')
   $('#ready').disabled=pending||!all||(host&&!state.ready[1])
   notify(!all?'等待另一位玩家入座':state.ready[1]?'等待房主開始':host?'等待來賓準備':'準備好後請按上方按鈕')
 }
 function open(){
   if(state){lobby();show();return}
   entry()
   if(!endpoint&&location.protocol==='file:'){
     notify('雙人模式需要房間服務，請用主機提供的網址開啟遊戲。')
     $('#create').disabled=$('#join').disabled=true
   }
   show()
 }
 function stop(text=''){
   clearTimeout(retry)
   if(ws){const old=ws;ws=null;old.close()}
   state=session=null;pending=false;attempts=0;store()
   $('#multiplayer').textContent='雙人連線'
   $('#reset').hidden=false;$('#clock').hidden=true
   names[2]='夜鴉'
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
   const local=i=>i<0?-1:i===s.self?0:2
   const other=1-s.self
   return {
     remote:true,timeout:s.result?.timeout,finished:s.phase==='Finished',
     free(){},turn:()=>local(s.turn),round:()=>s.round,
     count:()=>s.bid?.count??0,face:()=>s.bid?.face??0,bidder:()=>local(s.bid?.seat??0),
     losses:i=>s.losses[i===0?s.self:other],winner:()=>local(s.result?.winner??-1),
     loser:()=>local(s.result?.loser??-1),actual:()=>s.result?.actual??0,
     dice:i=>i===0?s.mine??s.hands[s.self]:i===2?s.hands?.[other]??[0,0,0,0,0]:[],
     legal:(n,f)=>s.phase==='Bidding'&&wasm_bindgen.Match.valid_bid(10,s.bid?.count??0,s.bid?.face??0,n,f)
   }
 }
 function clock(){
   if(!state||!game.remote)return
   const waiting=!state.online[1-state.self]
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
   if(s.phase==='Lobby'){lobby();show();return}
   if(prev?.rev===s.rev){
     if($('#lobby').open)lobby()
     if(game.remote)controls()
     clock();return
   }
   const newRoll=!game.remote||prev?.round!==s.round||prev?.phase==='Finished'&&s.phase==='Bidding'
   if($('#lobby').open&&s.phase!=='Finished')$('#lobby').close()
   // Nicknames are inserted in HTML by the existing renderer. Restrict their alphabet.
   names[2]=s.names[1-s.self].replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,12)||'對手'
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
   $('#ready').onclick=()=>send(state.self?'ready':'start')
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

