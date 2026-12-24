// The renderer receives only the public dice and the human hand.
function createTable(canvas,onPeek){
 const T=THREE, scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,80)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=.98
 scene.background=new T.Color(0x130d09)
 const tau=Math.PI*2
 function surface(color,roughness=.55,metalness=0,extra={}){
   return new T.MeshStandardMaterial({color,roughness,metalness,...extra})
 }
 function mesh(parent,geo,mat,x=0,y=0,z=0){
   const m=new T.Mesh(geo,mat)
   m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m
 }
 function cylinder(parent,mat,top,bottom,h,y,x=0,z=0){
   return mesh(parent,new T.CylinderGeometry(top,bottom,h,48),mat,x,y,z)
 }
 function ring(parent,mat,r,y,b=.018){
   const o=mesh(parent,new T.TorusGeometry(r,b,8,80),mat,0,y,0)
   o.rotation.x=Math.PI/2;return o
 }
 function texture(size,paint){
   const el=document.createElement('canvas');el.width=el.height=size
   paint(el.getContext('2d'),size)
   const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
   return t
 }
 const grain=texture(512,(ctx,w)=>{
   const data=ctx.createImageData(w,w)
   for(let i=0;i<data.data.length;i+=4){
     const v=150+Math.random()*104
     data.data.set([v,v,v,255],i)
   }
   ctx.putImageData(data,0,0)
 })
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(4,4)
 const wood=texture(512,(ctx,w)=>{
   ctx.fillStyle='#522611';ctx.fillRect(0,0,w,w)
   for(let i=0;i<2600;i++){
     const y=Math.random()*w
     ctx.strokeStyle=i%3?'#1b0b0540':'#fcbe692c'
     ctx.beginPath();ctx.moveTo(0,y)
     ctx.bezierCurveTo(130,y+Math.sin(y*.04)*11,270,y+Math.sin(y*.09)*9,512,y)
     ctx.stroke()
   }
 })
 wood.wrapS=wood.wrapT=T.RepeatWrapping;wood.repeat.set(3,5)
 // Softboxes and distant window reflections for the polished metal edges.
 const room=texture(512,(ctx,w)=>{
   ctx.fillStyle='#251711';ctx.fillRect(0,0,w,w)
   for(let i=0;i<10;i++){
     ctx.fillStyle=['#ffe7b5','#66442e','#a0b1c6'][i%3]
     ctx.fillRect(i*51,115,8+i*2,148)
   }
   ctx.fillStyle='#655037';ctx.fillRect(0,0,w,92)
 })
 room.mapping=T.EquirectangularReflectionMapping
 scene.environment=room
 const brass=surface(0xe7a955,.24,.81)
 const bronze=surface(0x966330,.4,.48),mahogany=surface(0xffffff,.42,.03,{map:wood,bumpMap:wood,bumpScale:.02})
 const felt=surface(0x236153,.96,0,{map:grain,bumpMap:grain,bumpScale:.025})
 const key=new T.SpotLight(0xffe4bf,374,36,.81,.62,2)
 key.position.set(-4,10,4);key.castShadow=true
 key.shadow.mapSize.set(1536,1536);key.shadow.normalBias=.014;key.shadow.bias=-.00018
 key.shadow.camera.near=2;key.shadow.camera.far=24
 scene.add(key,new T.HemisphereLight(0xffefd7,0x573a2b,.76))
 const rim=new T.DirectionalLight(0xafd6ff,1.6);rim.position.set(2,4,-6);scene.add(rim)
 const back=new T.PointLight(0xffac53,82,13);back.position.set(-2,6,-8);scene.add(back)
 const edge=new T.PointLight(0xb0d8ff,62,12);edge.position.set(5,5,-7);scene.add(edge)
 const table=new T.Group();scene.add(table)
 cylinder(table,mahogany,6.35,6.35,.4,-.235)
 cylinder(table,felt,5.94,5.94,.04,-.02)
 for(const r of [5.94,6.24])ring(table,brass,r,0,.03)
 ring(table,mahogany,6.13,-.05,.16)
 for(const r of [5.56,5.61,1.94,2.03])ring(table,bronze,r,.004,.009)
 const goldInk=surface(0xb29255,.8,.15)
 for(let i=0;i<32;i++){
   const a=i*tau/32
   const mark=mesh(table,new T.BoxGeometry(.042,.008,i%4?.08:.24),goldInk,Math.sin(a)*5.85,.004,Math.cos(a)*5.85)
   mark.rotation.y=a
 }
 const halo=texture(128,(ctx,w)=>{
   const g=ctx.createRadialGradient(64,64,0,64,64,64)
   g.addColorStop(0,'#fff');g.addColorStop(.4,'#ffffff77');g.addColorStop(1,'#ffffff00')
   ctx.fillStyle=g;ctx.fillRect(0,0,w,w)
 })
 function shadow(parent,r){
   const o=mesh(parent,new T.PlaneGeometry(r,r),new T.MeshBasicMaterial({map:halo,color:0x140a04,opacity:.82,transparent:true,depthWrite:false}),0,.016)
   o.rotation.x=-Math.PI/2;o.castShadow=false;return o
 }
 const lights=[]
 function candle(x,z,h){
   const g=new T.Group();scene.add(g);g.position.set(x,0,z)
   shadow(g,1.6);cylinder(g,bronze,.43,.36,.09,.06);ring(g,brass,.4,.11,.04)
   cylinder(g,surface(0xffe1a3,.78),.21,.22,h,h/2+.1)
   cylinder(g,surface(0x1d1007),.018,.018,.15,h+.16)
   const flame=mesh(g,new T.SphereGeometry(.076,12,12),new T.MeshBasicMaterial({color:0xffefb3,toneMapped:false}),0,h+.31)
   flame.scale.y=2.4;flame.castShadow=false
   const glow=new T.Sprite(new T.SpriteMaterial({map:halo,color:0xff7922,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
   glow.scale.set(1.3,1.3,1);glow.position.copy(flame.position);glow.position.z+=.12;g.add(glow)
   const lamp=new T.PointLight(0xff8627,6,6,2);lamp.position.copy(flame.position);lamp.position.y+=.5;g.add(lamp);lights.push(lamp)
 }
 // Rounded edges share continuous normals; fixed opposite faces sum to seven.
 const cube=new T.BoxGeometry(1,1,1,10,10,10),pos=cube.attributes.position,norm=cube.attributes.normal
 for(let i=0;i<pos.count;i++){
   const v=new T.Vector3().fromBufferAttribute(pos,i),inner=v.clone().clampScalar(-.39,.39)
   const normal=v.sub(inner).normalize();inner.addScaledVector(normal,.11)
   pos.setXYZ(i,...inner.toArray());norm.setXYZ(i,...normal.toArray())
 }
 const ivory=[0,1,2,3,4,5,6].map(n=>{
   const map=texture(256,(ctx,w)=>{
     ctx.fillStyle='#fff2d1';ctx.fillRect(0,0,w,w)
     for(const p of [[],[5],[3,7],[3,5,7],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]][n]){
       const x=62+(p-1)%3*66,y=62+Math.floor((p-1)/3)*66,r=n===1?37:23
       const g=ctx.createLinearGradient(x,y-r,x,y+r)
       g.addColorStop(0,n===1||n===4?'#640500':'#0c0805')
       g.addColorStop(1,n===1||n===4?'#da3015':'#30271e')
       ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()
     }
   })
   return surface(0xffffff,.46,0,{map,bumpMap:map,bumpScale:.035})
 })
 const sides=[null,[3,4,1,6,2,5],[3,4,2,5,6,1],[6,1,3,4,2,5],[1,6,4,3,2,5],[3,4,5,2,1,6],[4,3,6,1,2,5]]
 const lit=ivory.map(m=>{const copy=m.clone();copy.emissive.setHex(0xffaa16);copy.emissiveIntensity=.37;return copy})
 const seats=[]
 for(let i=0;i<4;i++){
   const group=new T.Group(),cup=new T.Group();scene.add(group);group.add(cup)
   const leather=surface([0x592311,0x78341b,0x26374a,0x3d2924][i],.58,.03,{map:grain,bumpMap:grain,bumpScale:.02})
   cylinder(cup,leather,.71,.91,1.64,.84)
   cylinder(cup,bronze,.72,.74,.075,1.65)
   cylinder(cup,leather,.63,.63,.03,1.7)
   for(const [y,r] of [[.08,.91],[.17,.9],[.32,.874],[1.36,.75],[1.52,.73],[1.69,.71],[1.72,.5]])ring(cup,brass,r,y,y===.08?.055:.024)
   const badge=mesh(cup,new T.OctahedronGeometry(.31),brass,0,.84,.81)
   for(let k=0;k<10;k++){
     const a=k*tau/10
     mesh(cup,new T.SphereGeometry(.033,8,6),brass,.792*Math.sin(a),1.16,.792*Math.cos(a))
   }
   badge.scale.set(.78,1.1,.18)
   const seal=mesh(cup,new T.OctahedronGeometry(.25),brass,0,1.72)
   seal.scale.y=.15
   const contact=shadow(cup,2.65)
   const dice=Array.from({length:5},()=>{
     const d=mesh(group,cube,ivory[0])
     return {d,shade:shadow(group,1.35)}
   })
   seats.push({group,cup,contact,dice})
 }
 const props=new T.Group();scene.add(props)
 for(const side of [-1,1]){
   candle(side*5.23,1.53,side===1?1.45:1.05)
   candle(side*4.55,2.12,.59)
   for(let i=0;i<16;i++){
     const x=side*(3.88+(i%3)*.32),z=2.82+(i%3)*.24
     cylinder(props,i%2?brass:bronze,.23,.23,.056,.04+Math.floor(i/3)*.06,x+.04*Math.sin(i),z)
   }
 }
 const inn=populateInn({T,scene,mesh,surface,brass,bronze,mahogany,grain,halo})
 const glove=glovedGrip({T,mesh,surface,grain,brass},seats[0].group)
 let lost=-1,priorOpen=1
 let angle=0,tilt=0,overhead=false,shown=false,covered=false,active=0
 let stamp=0,flip=0,from=0,amount=0,queued=false
 const gone=[false,false,false]
 const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
 for(const [i,seat] of seats.entries()){
   const side=i-2
   seat.group.position.set(i?side*3.31:0,0,i?(side?-1.43:-3.4):3.74)
   seat.group.scale.setScalar(i?.68:1)
   const border=surface(0x482313,.5)
   for(const s of [-1,1]){
     mesh(seat.group,new T.BoxGeometry(4.32,.14,.1),border,0,.07,s*1.1)
     mesh(seat.group,new T.BoxGeometry(.1,.14,2.12),border,s*2.1,.07,0)
     mesh(seat.group,new T.BoxGeometry(4.32,.018,.1),bronze,0,.149,s*1.1)
     mesh(seat.group,new T.BoxGeometry(.1,.018,2.12),bronze,s*2.1,.149,0)
   }
 }
 function resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   camera.aspect=w/h
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.45))
   renderer.setSize(w,h,false)
   draw()
 }
 function queue(){
   if(queued||document.hidden)return
   queued=true
   requestAnimationFrame(()=>{queued=false;draw()})
 }
 function draw(){
   const now=performance.now()
   const seconds=motion?Math.max(0,(now-stamp)/1000):10
   const a=motion?Math.min(1,(now-flip)/510):1
   amount=from+(Number(covered)-from)*a*a*(3-2*a)
   const ar=camera.aspect
   const portrait=Math.max(0,Math.min(1,(1.36-ar)*1.55))
   const drink=lost>0&&!overhead?(ease01((seconds-1.38)/.92)-ease01((seconds-3.83)/1.03)):0
   document.body.classList.toggle('closeup',drink>.17)
   document.body.classList.toggle('shaking',!shown&&seconds<1.56)
   camera.fov=overhead?Math.max(59,Math.atan(.55/ar)*360/Math.PI):62+portrait*12-14*drink
   camera.position.set(0,overhead?11.7:4.6+portrait*.85,overhead?2.2:8.48+portrait*1.94)
   camera.rotation.order='YXZ'
   camera.rotation.set(overhead?-1.38:-.38+tilt+.108*drink,angle-(lost-2)*.34*drink,0,'YXZ')
   camera.updateProjectionMatrix()
   inn.animate(motion?now/1000:1,active,gone,angle,lost,seconds)
   let moving=a<1||seconds<(lost>0?5:2.4)
   seats.forEach(({group,cup,contact,dice,path,time},i)=>{
     if(!path||!group.visible)return
     const release=shown?ease01((seconds-.25)/.78):0
     const open=i?Number(shown):shown?priorOpen*(1-ease01(seconds/.25))+release:(1-amount)*ease01((seconds-1.12)/.69)
     const elapsed=motion?Math.max(0,(now-time)/1000-(i?.26:1.36)):10
     const rise=Math.min(1,elapsed*2.6)
     const lift=i?open:Math.sin(open*Math.PI)
     cup.visible=!i||!shown||rise<1
     cup.position.set(i?0:-3.07*open,lift*(i?rise*3.5:1.7),0)
     cup.rotation.set(0,i?(2-i)*.34:.27,i?0:lift*.26)
     cup.scale.setScalar(i?.94:.89)
     contact.visible=lift<.13
     if(!i){
       const shaking=shown?0:ease01(seconds/.19)*(1-ease01((seconds-.83)/.32))
       const phase=seconds*23
       const toss=release*release
       cup.position.set(-1.99*open-1.08*toss+shaking*.42*Math.sin(phase),
         .04+shaking*(.66+.13*Math.cos(phase*2))+open*(1.05*(1-toss)+.92*Math.sin(toss*Math.PI)),
         -.67*open*(1-toss)+.08*Math.sin(phase)*shaking)
       cup.rotation.set(-.69*open*(1-toss),.16,-.21*open*(1-toss)+.29*shaking*Math.cos(phase))
       contact.visible=cup.position.y<.15
       glove(cup,1-ease01((seconds-1.03)/.36)*release,ease01((seconds-1.04)/.78)*release)
     }
     const idx=Math.min(path.frames.length-1,Math.floor(elapsed*60))
     if(idx<path.frames.length-1)moving=true
     dice.forEach(({d,shade},j)=>{
       d.visible=shade.visible=i?shown&&seconds>.26:open>.42
       const [x,y,z,qx,qy,qz,qw]=path.frames[idx][j]
       d.position.set(x,y+.008,z)
       d.quaternion.set(qx,qy,qz,qw)
       d.scale.setScalar(.53)
       shade.position.x=x;shade.position.z=z
       shade.scale.setScalar(.56);shade.material.opacity=.78/(1+Math.max(0,y-.27)*6)
     })
   })
   lights.forEach((l,i)=>l.intensity=5.9+.5*Math.sin(now*.009+i))
   renderer.render(scene,camera)
   if(moving)queue()
 }
 setInterval(()=>{if(motion&&!document.hidden)queue()},80)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue()})
 let press
 canvas.onpointerdown=e=>{press=[e.clientX,e.clientY,angle,tilt];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
   if(!press)return
   angle=T.MathUtils.clamp(press[2]+(e.clientX-press[0])*.002,-.52,.52)
   tilt=T.MathUtils.clamp(press[3]+(e.clientY-press[1])*.002,-.36,.34)
   queue()
 }
 canvas.onpointercancel=()=>press=null
 canvas.onpointerup=e=>{
   if(press&&Math.hypot(e.clientX-press[0],e.clientY-press[1])<6){
     const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
     ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera)
     if(ray.intersectObject(seats[0].group,true).length)onPeek()
   }
   press=null
 }
 inn.ready(queue)
 new ResizeObserver(resize).observe(canvas);resize()
 return {
   turn(actor){active=actor;queue()},
   update(game,deal){
     shown=game.loser()>=0
     lost=game.loser()
     if(!deal&&!shown)return
     priorOpen=1-amount
     covered=false;amount=from=0;angle=tilt=0
     seats.forEach((seat,i)=>{
       const hand=game.dice(i)
       seat.group.visible=!!hand.length
       if(i)gone[i-1]=!hand.length
       if(!hand.length)return
       if(deal){
         seat.path=castDice(game.pathSeed?.(i)??crypto.getRandomValues(new Uint32Array(1))[0])
       }
       seat.dice.forEach(({d},j)=>{
         if(hand[j])d.material=labelDice(sides[hand[j]],seat.path.tops[j]).map(n=>
             shown&&hand[j]===game.face()&&n===game.face()?lit[n]:ivory[n])
       })
     })
     const elapsed=game.elapsed?.()??0
     stamp=performance.now()-elapsed
     seats.forEach((seat,i)=>{
       if(deal||i)seat.time=stamp
       if(game.remote&&shown&&!i)seat.time=stamp-5000
     })
     effects.round(seats,lost,motion,elapsed/1000)
     draw()
   },
   restartThrow(){
     if(shown)return
     covered=false;amount=from=0;stamp=performance.now()
     seats[0].time=stamp
     effects.round(seats,-1,motion);draw()
   },
   replay(){
     if(!shown)return
     angle=tilt=0;priorOpen=0;stamp=performance.now()
     seats.slice(1).forEach(s=>s.time=stamp)
     effects.round(seats,lost,motion);draw()
   },
   cover(value){from=amount;covered=value;flip=performance.now();effects.peek(value);draw()},
   view(value){overhead=value;angle=tilt=0;draw()}
 }
}
