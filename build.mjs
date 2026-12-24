import {execFileSync} from 'node:child_process'
import {readdirSync,statSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const run=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'})
run('cargo','build','--locked','--release','--target','wasm32-unknown-unknown')
run('target/tools/bin/wasm-bindgen'+(process.platform==='win32'?'.exe':''),
 'target/wasm32-unknown-unknown/release/latch.wasm','--target','no-modules','--out-dir','target/web')
const read=file=>readFileSync(file,'utf8')
const bytes=file=>readFileSync(file,'base64')
// The server uses the same Wasm rules as the offline game.
writeFileSync('target/web/rules.mjs',read('target/web/latch.js')+'\nexport default wasm_bindgen;\n')
const clips=Object.fromEntries(['Shake','Clack','Lift','Gulp','Taproom'].map(name=>[name,bytes('sound/game/'+name+'.mp3')]))
const page=read('web/index.html')
 .replace('MUSIC_BYTES',()=>bytes('sound/LastCall.mp3'))
 .replace('/*THREE*/',()=>read('web/vendor/build/three.min.js'))
 .replace('/*SCENE*/',()=>[
   'const CANNON=(()=>{',
   read('web/vendor/cannon/dist/cannon-es.js').replace('export {','return {'), '})()',
   read('web/physics.js'),
   read('web/audio.js').replace('/*CLIPS*/{}',()=>JSON.stringify(clips)),
   "const playerAtlas='data:image/png;base64,"+bytes('web/players.png')+"'",
   read('web/hands.js'),read('web/characters.js'),
   read('web/patrons.js').replace('INN_TEXTURE','data:image/png;base64,'+bytes('web/inn.png')),
   read('web/scene.js')].join('\n'))
 .replace('</body>',()=> '<!-- cannon-es '+read('web/vendor/cannon/LICENSE')+' -->\n</body>')
 .replace('</body>',()=> '<!-- Three.js '+read('web/vendor/LICENSE')+' -->\n</body>')
 .replace('/*STYLE*/',()=>(read('web/table.css')+read('web/depth.css')+read('web/online.css')).replace('url(players.png)','var(--portraits)'))
 .replace('/*BINDINGS*/',()=>read('target/web/latch.js'))
 .replace('/*GAME*/',()=>read('web/online.js').replace('SERVER_ORIGIN',()=>JSON.stringify(process.env.LATCH_SERVER||''))+'\n'+read('web/game.js').replace('WASM_BYTES',bytes('target/web/latch_bg.wasm')))
if(Buffer.byteLength(page)>25*1024*1024) throw Error('Pages asset too large')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/index.html',page)
const files=readdirSync('dist',{recursive:true,withFileTypes:true})
if(files.length>20000||files.some(f=>!f.isFile()||statSync(f.parentPath+'/'+f.name).size>25*1024*1024))
 throw Error('Unexpected directory or oversized Pages release')
if(files.length!==1||files[0].name!=='index.html'||!page.includes('wasm_bindgen')||page.includes('WASM_BYTES'))
 throw Error('Expected a self-contained game in dist/index.html')
