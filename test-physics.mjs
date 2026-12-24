import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as C from './web/vendor/cannon/dist/cannon-es.js'
const {castDice,labelDice}=new Function('CANNON',fs.readFileSync('web/physics.js','utf8')+';return {castDice,labelDice}')(C)
let total=0,stack=0,miss=0
for(let seed=1;seed<=160;seed++){
 const path=castDice(seed)
 assert.ok(path.impacts.length>0)
 for(const hit of path.impacts){
   assert.ok(hit.at>=0&&hit.at<=path.frames.length/60)
   assert.ok(hit.speed>1.2&&Math.abs(hit.x)<2.05)
 }
 total+=path.collisions
 if(!path.collisions)miss++
 path.frames.at(-1).forEach(([x,y,z,...q],j)=>{
   if(y>.28)stack++
   const world=new C.Quaternion(...q)
   const top=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
     .findIndex(a=>world.vmult(new C.Vec3(...a)).y>.999)
   assert.equal(top,path.tops[j])
   assert.equal(labelDice([3,4,1,6,2,5],top)[top],1)
   assert.ok(Math.abs(x)<2.05&&Math.abs(z)<1.05)
 })
}
console.log({total,stack,miss})
assert.equal(stack+miss,0)
