// Rotate server seats into the local first-person view.
const duel=(()=>{
 const preview='m6-preview.latch-liam652-git.pages.dev'
 const endpoint=SERVER_ORIGIN||(location.hostname===preview?'https://latch-duel-preview.cloudflare-easeful573.workers.dev':'')||(['liam652.com','latch-liam652-git.pages.dev'].includes(location.hostname)?'https://latch-duel.cloudflare-easeful573.workers.dev':'')
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 const storage='latch.duel.v1'
 const roomCode=/^[A-HJ-NP-Z2-9]{8}$/
 let offset=Infinity
 let invitation=''
 const errors={FULL:'房間已滿（4 人）',STARTED:'對戰已開始，請等下一桌',NOT_FOUND:'找不到房間，請確認房號',EXPIRED:'座位已失效',
   NAME:'請使用 1–12 字的中英文、數字、空格或底線',EXISTS:'房號已使用，請重新建房',
   TURN:'請等對方出手',STALE:'桌況已更新',WAIT:'等待全員就緒',ILLEGAL:'請提高喊點',BUSY:'連線繁忙'}
 let session,ws,state,pending=false,deadline=0,retry,attempts=0
 const id=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
 function store(){
   try{if(session)sessionStorage.setItem(storage,JSON.stringify(session));else sessionStorage.removeItem(storage)}catch{}
 }
 function notify(s){$('#network').textContent=s}
 function clearInvitation(){
   const url=new URL(location.href)
   if(url.searchParams.has('room')){
     url.searchParams.delete('room')
     window.history.replaceState(window.history.state,'',url)
   }
   invitation=''
   $('#lobbyTitle').textContent='私人牌桌 · 2–4 人'
 }
 function inviteURL(){
   const url=new URL('/',location.origin)
   url.searchParams.set('room',session.code)
   return url.href
 }
 async function shareInvitation(native){
   if(state?.phase!=='Lobby'||state.names.length>=4)return
   const url=inviteURL(),current=session
   $('#linkFallback').hidden=true
   if(native){
     try{await navigator.share({title:'LATCH · 吹牛骰子',text:'來我的牌桌玩吹牛骰子！',url});return}
     catch(e){if(e.name==='AbortError'||session!==current)return}
   }
   try{
     await navigator.clipboard.writeText(url)
     if(session===current)notify('已複製邀請連結，貼給朋友即可加入')
   }catch{
     if(session!==current||$('#inviteActions').hidden)return
     const input=$('#linkFallback')
     input.value=url;input.hidden=false;input.focus();input.select()
     notify('請手動複製上方邀請連結')
   }
 }
 function show(){
   if(!$('#lobby').open)$('#lobby').showModal()
 }
 function unavailable(type,reason){
   clearTimeout(retry)
   const old=ws
   ws=null
   old?.close()
   pending=true
   if(game.remote)controls()
   $('#entry').hidden=$('#waiting').hidden=true
   $('#outage').hidden=false
   const quota=reason==='DAILY_LIMIT'
   $('#lobbyTitle').textContent=quota?'酒館今日的多人牌桌暫時客滿。':'多人連線暫時無法使用'
   const when=(new Date().getUTCHours()>=16?'今日':'明日')+'上午 08:00'
   $('#outageReason').textContent=quota?'預計於'+when+' 恢復服務（台灣時間）。':
     reason==='BUSY'?'連線請求過多，請稍後再試。':
     !navigator.onLine?'目前沒有網路，連上網路後可再試。':
     '無法連上牌桌，請確認網路或稍後再試。若今日額度已用完，將於 '+when+' 重置。'
   $('#soloHint').textContent=game.remote||type==='resume'?
     '你仍然可以進行單人練習。切換後會放棄原座位，另開一局。':quota?'你仍然可以進行單人練習。':'單人模式可離線遊玩，隨時可以再試多人連線。'
   notify('')
   $('#retryOnline').disabled=false
   $('#retryOnline').onclick=()=>{
     $('#retryOnline').disabled=true
     notify('正在重新連線…')
     attempts=0
     connect(type)
   }
   show()
   $('#solo').focus()
 }
 function entry(text=''){
   $('#entry').hidden=false;$('#waiting').hidden=true
   $('#lobbyTitle').textContent=invitation?'朋友的邀請':'私人牌桌 · 2–4 人'
   $('#invited').hidden=$('#otherRoom').hidden=!invitation
   $('#inviteCode').textContent=invitation
   $('#manual').hidden=!!invitation
   $('#join').classList.toggle('gold',!!invitation)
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
   $('#inviteActions').hidden=!waiting||size>=4||location.protocol==='file:'
   if($('#inviteActions').hidden)$('#linkFallback').hidden=true
   for(let i=0;i<(waiting?4:size);i++){
     const row=document.createElement('p')
     row.textContent=(i===state.host?'房主　':'座位 '+(i+1)+'　')+(state.names[i]??'空位')+(state.self===i?'（你）':'')+
       (!state.online[i]&&state.names[i]?' · 斷線':state.ready[i]?' · 已準備':'')
     $('#members').append(row)
   }
   const host=state.self===state.host,all=state.online.every(Boolean)
   const ready=state.ready.filter((v,i)=>v&&i!==state.host).length
   const canStart=all&&size>=2&&ready===size-1
   $('#ready').textContent=host?'開始對戰 · '+size+' 人':state.ready[state.self]?'取消準備':'準備好了'
   $('#ready').hidden=!waiting&&state.phase!=='Finished'
   $('#clearOffline').hidden=$('#ready').hidden||all||!host
   $('#returnTable').hidden=waiting
   if($('#ready').hidden)return notify('對戰倒數仍在繼續，離桌後無法接回')
   $('#ready').disabled=pending||!all||(host&&!canStart)
   notify(state.transferAt?'房主離線，30 秒內未重連將自動交接':!all?'有玩家離線，等待重連':size<2?'分享邀請連結或房號，至少兩人即可開局':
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
   $('#outage').hidden=true
   $('#linkFallback').hidden=true
   if(!text)clearInvitation()
   if(ws){const old=ws;ws=null;old.close()}
   offset=Infinity;state=session=null;pending=false;attempts=0;store()
   $('#multiplayer').textContent='多人連線'
   $('#reset').hidden=false;$('#clock').hidden=true
   names.splice(1,3,'赤狐','夜鴉','灰狼')
   if(game.remote)start()
   if(text){entry(text);show()}else $('#lobby').close()
 }
 function canPlay(){return !pending&&ws?.readyState===1&&state?.phase==='Bidding'&&state.self===state.turn}
 function packet(type,args={}){
   return {type,id:id().slice(0,32),match:state.match,rev:state.rev,...args}
 }
 function send(type,args={}){
   if(pending||ws?.readyState!==1||!state)return
   pending=true
   session.outbox=packet(type,args)
   store()
   ws.send(JSON.stringify(session.outbox))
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
     // The public clock seeds cosmetic trajectories only, never die values.
     pathSeed:i=>(s.dealtAt+Math.imul(seats[i]+1,0x9e3779b1))>>>0,
     elapsed:()=>Math.max(0,performance.now()-offset-((s.result?s.revealedAt:s.dealtAt)??s.now)),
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
   $('#clock').textContent=!ws?'已暫停連線':ws.readyState!==1?'重新連線中':
     (waiting?'對手離線 · ':'')+(state.phase==='Finished'?'已結算':time+' 秒')
 }
 function apply(s){
   if(s.phase==='Closed'){stop('房間已關閉');return}
   if(state&&s.rev<state.rev)return
   if(!$('#outage').hidden){
     $('#outage').hidden=true
     $('#lobbyTitle').textContent='私人牌桌 · 2–4 人'
     $('#lobby').close()
   }
   if(invitation)clearInvitation()
   const prev=state;state=s;pending=false;attempts=0
   if(session.outbox){
     const sent=session.outbox
     if(sent.rev===s.rev&&sent.match===s.match&&ws.resuming){
       ws.send(JSON.stringify(sent))
       pending=true
     }else delete session.outbox
   }
   ws.resuming=false
   const received=performance.now()
   const transit=ws.helloAt?Math.min(500,(received-ws.helloAt)/2):0
   ws.helloAt=0
   offset=Math.min(offset,received-s.now-transit)
   deadline=offset+s.deadline
   store()
   $('#multiplayer').textContent=session.code;$('#reset').hidden=true
   if(s.phase==='Lobby'){if(game.remote){names.splice(1,3,'赤狐','夜鴉','灰狼');start();$('#clock').hidden=true}lobby();show();return}
   if(prev?.rev===s.rev){
     if($('#lobby').open)lobby()
     if(game.remote)controls()
     clock();return
   }
   const newRoll=!game.remote||prev?.match!==s.match||prev?.round!==s.round||prev?.phase==='Finished'&&s.phase==='Bidding'
   if($('#lobby').open&&s.phase!=='Finished')$('#lobby').close()
   game.free();game=asGame(s)
   if(newRoll)fresh()
   else if(s.phase==='Bidding'||prev?.phase==='Bidding')render()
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
   socket.resuming=type==='resume'
   let lastSeen=performance.now()
   const ping=setInterval(()=>{
     if(socket!==ws||socket.readyState!==1)return
     if(performance.now()-lastSeen>35000)socket.close(4000)
     else socket.send('ping')
   },15000)
   const watchdog=setTimeout(()=>socket.close(),9000)
   socket.onopen=()=>{
     if(socket!==ws)return
     socket.helloAt=performance.now()
     socket.send(JSON.stringify({type,name:session.name,token:session.token}))
   }
   socket.onmessage=e=>{
     if(socket!==ws)return
     clearTimeout(watchdog)
     lastSeen=performance.now()
     if(e.data==='pong')return
     const msg=JSON.parse(e.data)
     if(msg.type==='state')apply(msg)
     else if(['DAILY_LIMIT','BUSY'].includes(msg.error))unavailable(state?'resume':type,msg.error)
     else if(invitation&&msg.error==='NOT_FOUND')stop('找不到房間，邀請可能已失效，請向朋友索取新連結')
     else if(!state||['EXPIRED','INVALID','NOT_FOUND'].includes(msg.error))stop(errors[msg.error]||'請重新加入房間')
     else notify(errors[msg.error]||'請稍後再試')
   }
   socket.onclose=e=>{
     clearInterval(ping)
     clearTimeout(watchdog)
     if(socket!==ws)return
     if(e.code===4001){stop('座位已在其他分頁接續');return}
     const mode=state?'resume':type
     if(e.code===4029||e.code===4429)return unavailable(mode,e.code===4029?'DAILY_LIMIT':'BUSY')
     if(mode!=='resume'||attempts>=3||!$('#outage').hidden)return unavailable(mode)
     pending=true
     if(game.remote)controls()
     if(!state||state.phase==='Lobby'){show();$('#entry').hidden=true;$('#ready').disabled=true;notify('重連中…')}
     retry=setTimeout(()=>connect('resume'),Math.min(8000,1000*2**attempts++)+Math.random()*350)
   }
 }
 function enter(type){
   const name=$('#nickname').value.trim()
   if(!/^[\p{L}\p{N} _-]{1,12}$/u.test(name))return notify(errors.NAME)
   const code=type==='create'?Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>alphabet[v%32]).join(''):invitation||$('#code').value.trim().toUpperCase()
   if(!roomCode.test(code))return notify('請輸入八碼房號')
   session={code,name,token:id()}
   $('#create').disabled=$('#join').disabled=true;notify('正在連線…')
   connect(type)
 }
 function init(){
   $('#solo').onclick=()=>stop()
   $('#multiplayer').disabled=false;$('#multiplayer').onclick=open
   $('#create').onclick=()=>enter('create');$('#join').onclick=()=>enter('join')
   $('#inviteLink').onclick=()=>shareInvitation(false)
   $('#shareLink').hidden=typeof navigator.share!=='function'
   $('#shareLink').onclick=()=>shareInvitation(true)
   $('#otherRoom').onclick=()=>{
     if(session)return
     clearInvitation();entry();$('#code').focus()
   }
   $('#nickname').onkeydown=e=>{
     if(invitation&&e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#join').click()}
   }
   $('#copy').onclick=async()=>{
     try{await navigator.clipboard.writeText(session.code);notify('已複製房號')}
     catch{const r=document.createRange();r.selectNodeContents($('#copy'));getSelection().removeAllRanges();getSelection().addRange(r);notify('已選取房號，可手動複製')}
   }
   $('#ready').onclick=()=>state.self!==state.host?send('ready',{value:!state.ready[state.self],phase:state.phase,round:state.round}):send('start')
   $('#clearOffline').onclick=()=>send('reset')
   $('#returnTable').onclick=()=>$('#lobby').close()
   $('#back').onclick=()=>{
     if(state&&ws?.readyState===1)ws.send(JSON.stringify(packet('leave')))
     stop()
   }
   $('#lobby').oncancel=e=>{
     if(!$('#outage').hidden||session&&(!state||state.phase==='Lobby'))e.preventDefault()
     else if(invitation)clearInvitation()
   }
   setInterval(clock,250)
   const codes=new URL(location.href).searchParams.getAll('room')
   if(codes.length&&location.protocol!=='file:'){
     const code=codes[0].trim().toUpperCase()
     if(codes.length===1&&roomCode.test(code)){
       invitation=code
       entry();show();$('#nickname').focus()
     }else{
       clearInvitation();entry('邀請連結格式錯誤，請向朋友索取新連結');show()
     }
     return
   }
   try{session=JSON.parse(sessionStorage.getItem(storage))}catch{}
   if(session&&(!roomCode.test(session.code)||typeof session.code!=='string'||!(/^[a-f0-9]{64}$/).test(session.token))){
     stop('座位資料無效，請重新加入');return
   }
   if(session&&(endpoint||location.protocol!=='file:'))connect('resume')
 }
 return {init,send,canPlay,open}
})()

