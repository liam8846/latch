// All source clips are Sound recordings. The browser only plays decoded files.
const effects=(()=>{
 const data=/*CLIPS*/{}
 const buffers={},voices=new Set()
 let ctx,enabled=false,room=null
 function stopActions(){
   for(const source of voices)source.stop()
   voices.clear()
 }
 function silence(){
   stopActions()
   room?.stop()
   room=null
 }
 function play(name,delay,volume,pan=0,rate=1,offset=0,limit){
   if(!enabled||document.hidden)return
   const source=ctx.createBufferSource(),gain=ctx.createGain()
   source.buffer=buffers[name]
   source.playbackRate.value=rate
   gain.gain.value=volume
   source.connect(gain)
   if(pan&&ctx.createStereoPanner){
     const position=ctx.createStereoPanner()
     position.pan.value=pan
     gain.connect(position).connect(ctx.destination)
   }else gain.connect(ctx.destination)
   if(name==='Taproom'){
     source.loop=true
     room=source
   }else{
     voices.add(source)
     source.onended=()=>voices.delete(source)
   }
   if(limit===undefined)source.start(ctx.currentTime+delay,offset)
   else source.start(ctx.currentTime+delay,offset,limit)
 }
 function ambience(){
   if(!room)play('Taproom',0,.32)
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)silence()
   else if(enabled)ambience()
 })
 async function toggle(button){
   button.disabled=true
   try{
     if(enabled){
       enabled=false
       silence()
     }else{
       ctx??=new AudioContext()
       await ctx.resume()
       await Promise.all(Object.entries(data).map(async ([name,bytes])=>{
         if(!buffers[name])buffers[name]=await ctx.decodeAudioData(
           Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)).buffer)
       }))
       enabled=true
       ambience()
     }
     button.textContent=enabled?'音效 開':'音效 關'
     button.setAttribute('aria-pressed',String(enabled))
     return enabled
   }catch(error){
     enabled=false;silence()
     button.textContent='重試音效'
     console.warn('Audio unavailable',error)
     return false
   }finally{button.disabled=false}
 }
 function round(seats,loser,motion,elapsed=0){
   function cue(name,time,...args){
     if(time+0.15>=elapsed)play(name,Math.max(0,time-elapsed),...args)
   }
   stopActions()
   if(!enabled||document.hidden)return
   const reveal=loser>=0
   if(!reveal)cue('Shake',0,.82,-.17)
   if(reveal)cue('Lift',0,.78,-.16)
   const hits=[]
   seats.forEach(({path,group},i)=>{
     if(!group.visible||Boolean(i)!==reveal)return
     for(const hit of path.impacts){
       const pan=i?(i-2)*.55+hit.x*.05:hit.x*.18
       hits.push({...hit,pan})
     }
   })
   // Keep the strongest contact in each short cluster across all trays.
   const selected=[]
   for(const hit of hits.sort((a,b)=>b.speed-a.speed)){
     if(selected.every(other=>Math.abs(other.at-hit.at)>.079))selected.push(hit)
     if(selected.length===5)break
   }
   const start=reveal?.26:motion?1.36:1.1
   if(!seats.length)cue('Clack',start,.33)
   for(const {at,speed,pan} of selected){
     const level=Math.min(1,speed/8)
     cue('Clack',start+at,.085+.265*level,pan,.91+level*.14)
   }
   if(loser>0){
     // Grip at 1.55 s, touch the lip at 2.41 s, lower at 3.73 s.
     const pan=(loser-2)*.35
     cue('Gulp',motion?2.24:1.05,.65,pan)
     cue('Lift',motion?4.67:2.5,.28,pan,.94,.854)
   }
 }
 function peek(cover){
   if(cover)play('Lift',.32,.34,-.12,1,.86)
   else play('Lift',0,.44,-.22,1,0,.51)
 }
 return {toggle,round,peek}
})()
