function populateInn({T,scene,mesh,surface,brass,bronze,mahogany,grain,halo}){
 const unit=new T.SphereGeometry(1,26,18)
 function node(parent,x=0,y=0,z=0){
   const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g
 }
 function oval(parent,mat,x,y,z,a,b,c,rz=0){
   const o=mesh(parent,unit,mat,x,y,z);o.scale.set(a,b,c);o.rotation.z=rz;return o
 }
 function block(parent,mat,x,y,z,w,h,d){
   return mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z)
 }
 function taper(parent,material,start,end,r1,r2,flat=1){
   const a=new T.Vector3(...start),b=new T.Vector3(...end),dir=b.clone().sub(a)
   const part=mesh(parent,new T.CylinderGeometry(r2,r1,dir.length(),18),material)
   part.position.lerpVectors(a,b,.5)
   part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
   part.scale.z=flat
   return part
 }
 const cloth=color=>surface(color,.88,.01,{map:grain,bumpMap:grain,bumpScale:.014})
 const cream=cloth(0xf5d7ac)
 const map=new T.TextureLoader().load('INN_TEXTURE',()=>invalidate?.())
 let invalidate
 map.colorSpace=T.SRGBColorSpace
 // A curved distant wall and separate foreground timbers give parallax on head turns.
 const shell=new T.CylinderGeometry(24,24,25,80,1,true,Math.PI-1.76,3.52)
 const uv=shell.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i))
 const wall=mesh(scene,shell,new T.MeshBasicMaterial({map,side:T.BackSide,color:0xddc5a7,toneMapped:false}),0,4,4)
 wall.castShadow=false
 const timber=surface(0x623418,.82,0,{map:mahogany.map})
 block(scene,mahogany,0,-4.2,-3,48,.24,38)
 for(let j=-6;j<7;j++)block(scene,timber,j*1.7,-4,-3,.05,.08,38)
 for(const s of [-1,1]){
   for(const x of [4.9,14]){
     block(scene,timber,s*x,3,-12,.65,18,.7)
     block(scene,timber,s*x,2,-12,1,.28,1)
     block(scene,bronze,s*x,2.4,-12,.72,.12,.76)
     block(scene,timber,s*(x+1.1),7.4,-12,.38,4,.52).rotation.z=-s*.72
   }
   const bar=node(scene,s*10,0,-10)
   block(bar,mahogany,0,-1.76,0,12,4.58,2)
   for(let k=-5;k<6;k++)block(bar,timber,k,-1.76,1,.11,4.56,.15)
   block(bar,mahogany,0,.61,0,12,.22,2.2)
   for(let i=0;i<10;i++){
     const x=i-4.7,h=.6+(i%3)*.22
     const glass=surface(i%2?0x224132:0x542910,.17,.22)
     taper(bar,glass,[x,.7,.3],[x,h+.7,.3],.21,.18)
     taper(bar,glass,[x,h+.7,.3],[x,h+.88,.3],.18,.07)
     taper(bar,glass,[x,h+.88,.3],[x,h+1.21,.3],.07,.07)
     taper(bar,bronze,[x,h+1.15,.3],[x,h+1.22,.3],.08,.08)
     taper(bar,cream,[x,.79,.3],[x,1.03,.3],.216,.208)
   }
 }
 block(scene,timber,0,9,-12,38,.68,.74)
 const atlas=new T.TextureLoader().load(playerAtlas,()=>invalidate?.())
 atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4
 const players=[-1,0,1].map((s,i)=>{
   const body=node(scene,s*5.43,0,s?-3.36:-6.3)
   body.rotation.y=-s*.59
   block(body,mahogany,0,.8,-.92,2.9,4,.32)
   for(const dir of [-1,1]){
     taper(body,mahogany,[dir*1.43,-1,-.9],[dir*1.43,2.84,-.9],.12,.12)
     oval(body,bronze,dir*1.43,2.95,-.9,.16,.22,.16)
   }
   return tailor({T,node,mesh,oval,taper,surface,brass,bronze,grain,atlas},body,i)
 })
 return {
   ready(fn){invalidate=fn},
   animate(t,active,eliminated,look,loser,elapsed){
     players.forEach(({body,chest,head,eyes,arms,mouth,side},i)=>{
       body.visible=!eliminated[i]
       const u=loser===i+1?elapsed-1.55:-1
       const lift=ease01(u/.86)-ease01((u-2.18)/1.04)
       const tilt=ease01((u-.88)/.56)-ease01((u-1.75)/.43)
       const flinch=ease01((u-2.34)/.3)-ease01((u-2.7)/.65)
       chest.position.y=Math.sin(t*1.64+i*3)*.025-.09*flinch
       chest.rotation.x=(active===i+1?.06:0)-.075*tilt+.1*flinch
       head.rotation.y=side*.185+.053*Math.sin(t*.8+i)+look*.18
       head.rotation.x=.055+.027*Math.sin(t*1.3+i)-.37*tilt+.18*flinch
       head.rotation.z=.031*Math.cos(t*.8+i*3)+.045*lift
       eyes.forEach(e=>{e.visible=(t+1.72*i)%4.95<.135||tilt>.79;e.scale.y=.052})
       chest.updateMatrix();head.updateMatrix()
       const lip=mouth.clone().applyMatrix4(head.matrix).applyMatrix4(chest.matrix)
       arms.forEach(arm=>arm(lip,lift,tilt))
     })
   }
 }
}
