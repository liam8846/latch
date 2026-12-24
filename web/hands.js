const ease01=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
function makeSleeve({T,node,mesh,oval,taper,surface,coat,hide,brass,bronze},body,s,drinking){
 const V=T.Vector3,shoulder=new V(s*1.23,1.54,.1)
 const upper=taper(body,coat,[0,0,0],[0,1,0],.385,.32)
 const lower=taper(body,coat,[0,0,0],[0,1,0],.33,.247)
 const seam=oval(body,coat,0,0,0,.325,.315,.33)
 oval(body,coat,...shoulder.toArray(),.39,.43,.405)
 const cuff=taper(body,bronze,[0,0,0],[0,1,0],.258,.255)
 function bone(obj,a,b){
   const diff=b.clone().sub(a)
   obj.position.lerpVectors(a,b,.5)
   obj.scale.y=diff.length()+.04
   obj.quaternion.setFromUnitVectors(new V(0,1,0),diff.normalize())
 }
 const hand=node(body)
 const wrist=node(hand,s*.32,-.78,-.23)
 oval(hand,hide,s*.254,-.75,-.12,.151,.298,.23)
 for(let f=0;f<4;f++){
   const y=-.56-f*.119
   oval(hand,hide,s*.216,y,.123,.105,.076,.175,.21)
   oval(hand,hide,s*.095,y,.236,.17,.069,.082)
 }
 oval(hand,hide,-s*.17,-.615,-.135,.107,.185,.119,s*.75)
 oval(hand,hide,s*.042,-.73,-.253,.247,.18,.109,s*.31)
 const flask=node(hand)
 flask.visible=drinking
 const glass=surface(0x376142,.13,.17)
 const liquid=surface(0x447a24,.22,.1,{emissive:0x182e06})
 const band=(mat,y,h,r,r2=r)=>taper(flask,mat,[0,y,0],[0,y+h,0],r,r2)
 band(glass,-1.12,.61,.235)
 band(liquid,-1.06,.5,.246)
 band(glass,-.51,.18,.234,.102)
 band(glass,-.33,.32,.1)
 band(brass,-.08,.08,.137)
 band(brass,-1.12,.056,.245)
 band(brass,-.54,.042,.246)
 oval(flask,brass,0,-.746,.253,.108,.125,.018)
 const home=new V(s*1.01,1.14,1.87)
 return (mouth,lift,tilt)=>{
   const v=drinking?lift:0
   hand.position.copy(home).lerp(mouth,v)
   hand.position.z+=.46*Math.sin(v*Math.PI)
   hand.rotation.set(drinking?-.48*v-tilt*1.63:-1.28,0,drinking?s*(.74*v+.36*tilt):s*.18)
   liquid.color.setHex(0x447a24).lerp(glass.color,ease01((tilt-.64)/.35))
   if(!drinking)hand.position.set(s*.91,.54,1.31)
   hand.updateMatrix()
   const end=wrist.position.clone().applyMatrix4(hand.matrix)
   const axis=end.clone().sub(shoulder),d=axis.length()
   axis.normalize()
   const bend=new V(s*.48,-1,-.25)
   bend.addScaledVector(axis,-bend.dot(axis)).normalize()
   const elbow=shoulder.clone().lerp(end,.52).addScaledVector(bend,Math.sqrt(Math.max(.04,1.34**2-d*d*.25)))
   elbow.y=Math.max(.34,elbow.y)
   bone(upper,shoulder,elbow);bone(lower,elbow,end)
   seam.position.copy(elbow)
   bone(cuff,elbow.clone().lerp(end,.88),elbow.clone().lerp(end,.956))
 }
}

// Gloved left hand. Finger joints follow the curved wall of the cup.
function glovedGrip({T,mesh,surface,grain,brass},group){
 const leather=surface(0x563023,.61,.02,{map:grain,bumpMap:grain,bumpScale:.018})
 const seam=surface(0x25160e,.67),sleeve=surface(0x253032,.92,0,{map:grain})
 const palm=new T.Group();group.add(palm)
 const ball=new T.SphereGeometry(1,18,12)
 function pad(parent,mat,x,y,z,a,b,c){
   const o=mesh(parent,ball,mat,x,y,z);o.scale.set(a,b,c);return o
 }
 function link(parent,material,r1,r2){
   return mesh(parent,new T.CylinderGeometry(r2,r1,1,20),material)
 }
 function span(m,a,b){
   const delta=b.clone().sub(a)
   m.position.lerpVectors(a,b,.5);m.scale.y=delta.length()
   m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize())
 }
 pad(palm,leather,-.87,.86,.14,.218,.466,.48)
 pad(palm,leather,-.825,.86,.454,.242,.36,.36).rotation.x=.31
 for(let k=0;k<4;k++){
   pad(palm,leather,-.935,1.151-k*.198,-.055,.134,.128,.198)
   pad(palm,seam,-1.075,1.139-k*.188,.122,.013,.012,.164)
 }
 const digits=[]
 for(let f=0;f<5;f++){
   const finger=[]
   for(let j=0;j<3;j++){
     const radius=(f===4?.133:.112-.005*f)-j*.009
     finger.push({bone:link(palm,leather,radius,radius-.009),
       knuckle:pad(palm,leather,0,0,0,radius,radius,radius),
       crease:link(palm,seam,radius+.001,radius+.001)})
   }
   digits.push(finger)
 }
 const wrist=new T.Vector3(-.889,.79,.48)
 const arm=link(group,sleeve,.52,.344),cuff=link(group,leather,.406,.377)
 const buckle=link(group,brass,.413,.417)
 const piping=link(group,seam,.403,.404)
 const ridges=Array.from({length:4},(_,k)=>link(group,sleeve,.398+k*.024,.38+k*.017))
 return (cup,grip,withdraw)=>{
   const visible=withdraw<.995
   for(const p of [palm,arm,cuff,buckle,piping,...ridges])p.visible=visible
   if(!visible)return
   palm.position.copy(cup.position);palm.quaternion.copy(cup.quaternion)
   palm.position.x-=1.1*withdraw;palm.position.z+=3.4*withdraw
   palm.position.y+=.54*Math.sin(withdraw*Math.PI)
   for(const [f,finger] of digits.entries()){
     const thumb=f===4
     function point(j){
       const y=thumb?.78+j*.127:1.17-f*.202+.024*Math.sin(j)
       const phi=thumb?-.74-j*.345:.07+j*(.37-f*.026)
       const r=.936-.102*y+(1-grip)*j*.104
       return new T.Vector3(-r*Math.cos(phi),y,-r*Math.sin(phi))
     }
     for(const [j,{bone,knuckle,crease}] of finger.entries()){
       const a=point(j),b=point(j+1)
       span(bone,a,b);knuckle.position.copy(b)
       span(crease,a.clone().lerp(b,.72),a.clone().lerp(b,.78))
     }
   }
   const end=wrist.clone().applyQuaternion(palm.quaternion).add(palm.position)
   const base=new T.Vector3(-4.38,.18,4.72)
   span(arm,base,end)
   const axis=base.clone().sub(end).normalize()
   const at=d=>end.clone().addScaledVector(axis,d)
   span(cuff,at(.55),at(.01))
   span(buckle,at(.46),at(.396))
   span(piping,at(.14),at(.1))
   ridges.forEach((part,k)=>span(part,at(.78+k*.28),at(.56+k*.28)))
 }
}
