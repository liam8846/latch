const $=s=>document.querySelector(s)
const names=['你','赤狐','夜鴉','灰狼']
const dots=[[],[5],[3,7],[3,5,7],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]]
let game,quantity,face,timer,history,roll
let table,covered=false,overhead=false
function marks(i){
 return '<span class="marks" aria-label="已喝 '+game.losses(i)+' 瓶">'+[1,2].map(n=>'<i class="'+(game.losses(i)>=n?'used':'')+'"></i>').join('')+'</span>'
}
function peek(){
 if(!table||!game||game.loser()>=0||!game.dice(0).length)return
 covered=!covered
 table.cover(covered)
 $('#peek').textContent=covered?'偷看':'蓋骰'
 $('#mine').classList.toggle('covered',covered)
}
function die(n,cls=''){
 const type=n===1?'red one':n===4?'red':''
 const pips=dots[n].map(k=>'<i style="grid-area:'+Math.ceil(k/3)+'/'+((k-1)%3+1)+'"></i>').join('')
 return '<span role="img" aria-label="'+(n?n+' 點':'未知')+'" class="die '+type+' '+cls+(n?'':' hidden')+'">'+(n?pips:'?')+'</span>'
}
function hand(seat,shown){
 return Array.from(game.dice(seat),d=>die(d,shown?(d===game.face()?'hit':'miss'):'')).join('')
}
function start(){
 clearTimeout(timer)
 game?.free()
 game=new wasm_bindgen.Match(crypto.getRandomValues(new Uint32Array(1))[0])
 fresh()
}
function fresh(){
 history=['','','',''];roll=true;quantity=2;face=1
 render()
}
function controls(){
 const human=game.turn()===0 && game.loser()<0 && (!game.remote||duel.canPlay())
 const allowed=n=>dots.some((_,f)=>game.legal(n,f))
 $('#minus').disabled=!human||!allowed(quantity-1)
 $('#plus').disabled=!human||!allowed(quantity+1)
 $('strong').textContent=quantity
 $('#faces').querySelectorAll('button').forEach((b,i)=>{
   b.disabled=!human||!game.legal(quantity,i+1)
   b.setAttribute('aria-pressed',face===i+1)
 })
 $('#raise').disabled=!human||!game.legal(quantity,face)
 $('#raise').textContent=human?'喊 '+quantity+' 顆 '+face+' 點':'等候中'
 $('#challenge').disabled=!human||!game.count()
}
function adjust(delta){
 quantity+=delta
 if(!game.legal(quantity,face)) face=game.face()+1
 controls()
}
function render(){
 clearTimeout(timer)
 const actor=game.turn(),loser=game.loser(),reveal=loser>=0
 const n=game.count(),f=game.face(),last=game.bidder()
 const total=names.reduce((s,_,i)=>s+game.dice(i).length,0)
 const end=game.winner()>=0 || (!game.remote&&game.losses(0)===2)
 const watching=game.remote&&!game.dice(0).length
 table?.turn(reveal?-1:actor)
 if(roll||reveal){
   if(!table)effects.round([],loser,false,(game.elapsed?.()??0)/1000)
   covered=false;$('#peek').textContent='蓋骰'
   $('#mine').classList.remove('covered')
   table?.update(game,roll)
 }
 $('#peek').hidden=reveal||watching
 $('#mine').hidden=!!watching
 $('#again').hidden=!reveal||!table
 $('#lives').innerHTML=watching?'已出局 · 觀戰中':'你 '+marks(0)
 document.body.classList.toggle('revealed',reveal)
 $('#round').textContent='第 '+game.round()+' 輪'
 $('#total').textContent='全桌 '+total+' 顆'
 if(n) history[last]=n+' 顆 '+f+' 點'
 $('#seats').classList.toggle('online',!!game.remote)
 $('#seats').innerHTML=names.slice(1).map((name,i)=>{
   const j=i+1,alive=game.dice(j).length>0
   if(game.remote&&!alive)return ''
   const status=reveal&&loser===j?(game.losses(j)===2?'出局':'喝下毒藥'):actor===j&&!reveal?'思考中…':history[j]
   return '<div style="grid-column:'+j+'" class="seat '+(!alive?'out':actor===j&&!reveal?'active':'')+'"><div class="portrait" style="background-position:'+i*50+'% center"></div><div class="profile"><div class="name">'+name+marks(j)+'</div><div class="hand">'+hand(j,reveal)+'</div><div class="history">'+(alive?status:'已出局')+'</div></div></div>'
 }).join('')
 const mine=$('#mine .hand')
 if(roll||reveal){
   mine.classList.toggle('rolling',roll)
   mine.innerHTML=hand(0,reveal)
   roll=false
 }
 $('#tray').hidden=reveal||watching
 $('#next').hidden=!reveal
 let label,title,tip
 if(reveal){
   label=game.timeout?'本輪逾時':names[actor]+' 質疑'+names[last]+'喊的 '+n+' 顆 '+f+' 點'
   title=game.timeout?names[actor]+' 未出手':'開出 '+game.actual()+' 顆 '+die(f)
   const who=names[loser],out=game.losses(loser)===2
   tip=(game.timeout?'逾時':actor===loser?'質疑失敗':'質疑成功')+' · '+who+(out?'喝下第二瓶，出局':'喝下第一瓶毒藥')
   if(end)tip+=game.winner()===0?'，你獲勝了！':game.remote?'，'+names[game.winner()]+' 獲勝！':'，本局落敗'
   else if(game.remote&&out&&loser===0)tip+='，可留桌觀戰'
   $('#next').textContent=end?'再玩一局':'下一輪　→'
   $('#next').onclick=()=>{if(end)start();else if(game.deal())fresh()}
   if(game.remote){
     $('#next').hidden=!game.finished
     $('#next').textContent='再玩一局'
     $('#next').onclick=duel.open
   }
 }else{
   label=actor?names[actor]+' 的回合':'輪到你了'
   title=n?names[last]+' 喊了 '+n+' 顆 '+die(f):actor?'等待開喊':'由你先喊'
   tip=!n?'猜全桌至少有幾顆相同點數':actor?'等待對手加碼或質疑':n===total&&f===6?'已達最高喊點，請質疑':'提高數量或點數，或質疑上一手'
   if(watching)tip='觀戰中 · 剩下 '+total/5+' 位玩家'
   if(n){quantity=Math.min(total,n+Number(f===6));face=f===6?1:f+1}
   controls()
   if(actor&&!game.remote) timer=setTimeout(think,1250)
 }
 $('#label').textContent=label
 $('h1').innerHTML=title
 $('#tip').textContent=tip
}
function think(){
 if(document.querySelector('dialog[open]')||document.hidden){timer=setTimeout(think,400);return}
 if(game.bot()) render()
}
async function boot(){
 await wasm_bindgen({module_or_path:Uint8Array.from(atob('WASM_BYTES'),x=>x.charCodeAt(0))})
 for(let f=1;f<=6;f++){
   const b=document.createElement('button')
   b.innerHTML=die(f);b.setAttribute('aria-label',f+' 點')
   b.onclick=()=>{face=f;controls()}
   $('#faces').append(b)
 }
 $('#minus').onclick=()=>adjust(-1)
 $('#plus').onclick=()=>adjust(1)
 $('#raise').onclick=()=>{if(game.remote)duel.send('raise',{count:quantity,face});else if(!game.turn()&&game.raise(quantity,face))render()}
 $('#challenge').onclick=()=>{if(game.remote)duel.send('challenge');else if(!game.turn()&&game.challenge())render()}
 $('#reset').onclick=()=>{ $('#confirm').returnValue='';$('#confirm').showModal() }
 $('#confirm').onclose=()=>{if($('#confirm').returnValue==='yes')start()}
 $('#help').onclick=()=>$('#rules').showModal()
 $('#sfx').onclick=async()=>{
   const enabled=await effects.toggle($('#sfx'))
   if(enabled&&game){
     if(!game.count()&&game.round()===1){
       covered=false;$('#peek').textContent='蓋骰'
       $('#mine').classList.remove('covered')
       if(table)table.restartThrow()
       else effects.round([],-1,false)
     }else if(game.loser()>=0&&table)$('#again').click()
   }
 }
 const music=$('#bgm')
 music.volume=.6
 $('#music').onclick=async()=>{
   if(!music.paused)music.pause()
   else try{await music.play()}catch{$('#music').textContent='無法播放';return}
   $('#music').setAttribute('aria-pressed',!music.paused)
   $('#music').textContent=music.paused?'♫ 音樂':'♫ 暫停'
 }
 try{
   table=createTable($('#scene'),peek)
   document.body.classList.add('depth')
 }catch(error){
   console.warn('3D unavailable',error)
   document.body.style.setProperty('--portraits','url('+playerAtlas+')')
   $('#tools').classList.add('flat')
 }
 $('#peek').onclick=peek
 $('#again').onclick=()=>{
   if(overhead)$('#zoom').click()
   table.replay()
 }
 $('#zoom').onclick=()=>{
   overhead=!overhead
   document.body.classList.toggle('above',overhead)
   table.view(overhead)
   $('#zoom').textContent=overhead?'入座':'俯視'
 }
 document.addEventListener('keydown',e=>{
   if(e.code==='Space'&&!e.repeat&&e.target===document.body){e.preventDefault();peek()}
 })
 start()
 duel.init()
}
boot().catch(e=>{$('h1').textContent='載入失敗，請重新整理';console.error(e)})
