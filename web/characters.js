// Landmarks in a 1086 x 362 reference grid. Each contour is a closed
// cross-section [row, left, right, depth, muzzle depth, muzzle width, centre].
function tailor({T,mesh,surface,node,oval,taper,brass,bronze,grain,atlas},body,index){
 const bird=index===1, wolf=index===2, side=index-1
 const ox=index*362, mid=[182,182,185][index], eyeY=bird?106:136
 const coat=surface([0x641f18,0x242331,0x293424][index],.79,0,{map:grain,bumpMap:grain,bumpScale:.025})
 const hide=surface(0x351d13,.56,.02,{map:grain,bumpMap:grain,bumpScale:.02})
 const weave=surface(0xffffff,.83,0,{map:atlas,bumpMap:atlas,bumpScale:.014,side:T.DoubleSide})
 const edge=surface(0x0c0908,.42)
 const chest=node(body),head=node(chest,0,3.27,0)
 function loft(parent,rows,sx,sy,anchor,offset,origin=mid,segments=72){
   const vertices=[],tex=[],indices=[]
   for(let j=0;j<=4*(rows.length-1);j++){
     const k=Math.min(rows.length-2,Math.floor(j/4)),f=j/4-k
     const [y,l,r,d,protrusion,width,nose]=rows[k].map((a,i)=>a+(rows[k+1][i]-a)*f)
     for(let u=0;u<=segments;u++){
       const theta=Math.PI*2*u/segments-Math.PI
       const cos=Math.cos(theta),x=(l+r)/2+Math.sin(theta)*(r-l)/2
       const bump=protrusion*Math.exp(-Math.pow((x-nose)/width,2))*Math.max(0,cos)
       vertices.push((x-origin)*sx,(anchor-y)*sy,offset+d*cos+bump)
       tex.push((ox+x)/1086,1-y/362)
       if(j&&u){
         const b=j*(segments+1)+u,a=b-segments-1
         indices.push(a-1,b-1,a,b-1,b,a)
       }
     }
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
   geo.setIndex(indices);geo.computeVertexNormals()
   return mesh(parent,geo,weave)
 }
 const rows=bird?[
 [20,167,195,.09,0,40,177],[30,143,223,.43,0,50,182],[54,111,250,.77,.04,63,180],
 [86,93,269,.92,.03,62,184],[105,77,278,.84,.11,33,197],
 [127,67,282,.86,.38,27,202],[154,60,285,.81,.65,25,211],
 [179,62,296,.74,.84,19,217],[207,85,276,.69,1.02,9,221],
 [212,90,271,.66,.11,12,221],[247,157,254,.48,0,50,180],[268,199,227,.1,0,50,180]
 ]:wolf?[
 [25,171,194,.12,0,40,179],[44,125,235,.51,0,44,180],[81,93,267,.81,0,45,175],
 [112,76,287,.89,.06,38,190],[135,61,296,.77,.22,29,193],
 [158,52,300,.75,.44,40,194],[187,66,295,.63,.78,46,196],
 [213,81,275,.53,1.05,42,197],[229,121,237,.43,1.02,38,197],
 [241,159,221,.33,.91,39,195],[252,177,207,.09,.56,36,194]
 ]:[
 [37,163,191,.13,0,40,180],[48,129,222,.5,0,40,180],[78,96,266,.73,0,50,180],
 [111,76,279,.83,.07,38,184],[136,61,287,.73,.22,26,185],
 [154,47,298,.66,.43,34,189],[177,63,282,.56,.73,41,193],
 [204,98,255,.44,1.14,38,197],[220,145,225,.34,1.09,35,195],[235,176,207,.09,.66,30,194]
 ]
 const sx=wolf?.0085:.008, sy=.0092
 loft(head,rows,sx,sy,eyeY,0)
 if(!bird){
   const ears=wolf?[[[5,92,102],[22,86,119],[66,85,147],[102,78,146]],[[4,269,276],[30,234,284],[77,218,289],[102,228,289]]]:
    [[[2,68,76],[18,66,101],[55,67,135],[100,81,122]],[[2,282,290],[20,254,294],[58,224,290],[101,237,278]]]
   for(const ear of ears)loft(head,ear.map(([y,l,r],j)=>[y,l,r,.02+j*.08,0,20,180]),sx,sy,eyeY,-.07,mid,28)
   const noseY=wolf?216:204
   oval(head,edge,(197-mid)*sx,(eyeY-noseY)*sy,1.54,wolf?.15:.124,.092,.084)
   for(const s of [-1,1])for(let k=0;k<5;k++){
     const line=new T.QuadraticBezierCurve3(new T.Vector3(.1+s*.22,-.64-k*.028,1.21),
       new T.Vector3(.1+s*.51,-.55-k*.03,1.28),new T.Vector3(.1+s*(.79+.04*k),-.53-.085*k,.97))
     mesh(head,new T.TubeGeometry(line,8,.003,3),surface(0xb7956a,.84)).castShadow=false
   }
 }else{
   const lens=mesh(head,new T.TorusGeometry(.148,.014,8,32),brass,.50,-.084,.704)
   lens.rotation.y=.58
 }
 const eyes=[]
 for(const [x,y] of bird?[[151,102],[241,109]]:wolf?[[153,135],[230,134]]:[[146,139],[224,138]]){
   const xx=(x-mid)*sx
   const socket=node(head,xx,(eyeY-y)*sy,bird?(x<180?.836:.655):wolf?.772:.717)
   socket.rotation.y=xx*.9
   const eyelid=oval(socket,edge,0,0,.016,.079,.004,.029)
   oval(socket,surface(0xeca243,.21,.02,{emissive:0x67310b}),0,0,.016,.048,.039,.032)
   oval(socket,edge,0,0,.046,.022,.036,.012)
   oval(socket,new T.MeshBasicMaterial({color:0xffe7b5}),.014,.018,.059,.009,.009,.009)
   eyes.push(eyelid)
 }
 // A fitted waistcoat with shoulders tapering down into the seated torso.
 loft(chest,[[200,97,255,.62,.04,28,178],[234,89,262,.72,.08,52,180],
 [263,42,301,.8,.1,47,180],[280,6,352,.85,.13,47,180],[324,18,347,.83,.11,49,180],
 [360,49,322,.74,.1,55,181]],.0096,.017,351,.01)
 oval(chest,coat,0,.18,0,1.25,1,.75)
 for(let k=0;k<3;k++)oval(chest,bronze,.12,.31+k*.255,.91,.046,.05,.03)
 const armSide=side===1?-1:1
 const arms=[-1,1].map(s=>makeSleeve({T,node,mesh,oval,taper,surface,coat,hide,brass,bronze},body,s,s===armSide))
 const mouth=new T.Vector3(bird?.312:.104,bird?-.94:wolf?-1.005:-.873,bird?1.78:1.5)
 return {body,head,chest,eyes,arms,mouth,side}
}
