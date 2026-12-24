// Pre-simulate before displaying the throw. Number the cubes once, before
// playback, so that their final top faces match the seeded Rust hand.
function castDice(seed){
 const fallback=seed===1
 const C=CANNON
 function rand(){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   return seed/4294967296
 }
 let best,score=-Infinity
 for(let attempt=0;attempt<5;attempt++){
   const world=new C.World({gravity:new C.Vec3(0,-28,0),allowSleep:true})
   world.defaultContactMaterial.friction=.46
   world.defaultContactMaterial.restitution=.31
   world.solver.iterations=12
   function box(mass,x,y,z,a,b,c){
     const body=new C.Body({mass,shape:new C.Box(new C.Vec3(a,b,c)),position:new C.Vec3(x,y,z)})
     world.addBody(body)
     return body
   }
   box(0,0,-.1,0,3,.1,2)
   for(const dir of [-1,1]){
     box(0,dir*2.11,.9,0,.06,1,1.3)
     box(0,0,.9,dir*1.11,2.2,1,.06)
   }
   let collisions=0
   const impacts=[]
   const bodies=Array.from({length:5},(_,j)=>{
     const die=box(1,(j-2)*.78,1.02+rand()*.44,(j%2-.5)*.72,.265,.265,.265)
     die.quaternion.setFromEuler(rand()*5,rand()*5,rand()*5)
     die.velocity.set((2-j)*1.25+rand()-.5,rand()*1.8,(j%2? -1:1)*(1+rand()*2))
     die.angularVelocity.set(16*rand()-8,13*rand()-6,18*rand()-9)
     die.angularDamping=.25;die.sleepSpeedLimit=.08;die.sleepTimeLimit=.18
     die.addEventListener('collide',e=>{
       if(e.body.mass)collisions++
       const speed=Math.abs(e.contact.getImpactVelocityAlongNormal())
       if(speed>1.2&&(!e.body.mass||die.id<e.body.id)){
         impacts.push({at:world.time,speed,x:die.position.x})
       }
     })
     return die
   })
   const frames=[]
   for(let i=0;i<270;i++){
     world.step(1/120)
     if(i%2===0)frames.push(bodies.map(b=>[...b.position.toArray(),...b.quaternion.toArray()]))
     if(bodies.every(b=>b.sleepState===C.Body.SLEEPING))break
   }
   const tops=[],axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
   let quality=collisions?0:-10
   for(const b of bodies){
     const heights=axes.map(a=>b.quaternion.vmult(new C.Vec3(...a)).y)
     const peak=Math.max(...heights)
     tops.push(heights.indexOf(peak))
     if(peak<.999||b.position.y>.28||b.velocity.length()>.1)quality-=100
   }
   if(quality>score){score=quality;best={frames,tops,collisions,impacts}}
   if(score===0)break
 }
 // A rare cocked die is re-thrown before showing the clip.
 if(score<0 && !fallback) return castDice(1)
 return best
}
// Cube face order is +X, -X, +Y, -Y, +Z, -Z. Use proper quarter-turns.
function labelDice(labels,top){
 return [[2,3,1,0,4,5],[3,2,0,1,4,5],[0,1,2,3,4,5],[0,1,3,2,5,4],[0,1,5,4,2,3],[0,1,4,5,3,2]][top].map(i=>labels[i])
}
