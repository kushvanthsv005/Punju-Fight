"""Run the actual pure HUD geometry with Node after TypeScript compilation."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
root=Path(__file__).resolve().parents[1]
script=r"""
const assert=require('node:assert/strict');
const {HUD_IDS,HUD_ACTIONS,sanitizeHudLayout,resolveHud,moveHud,layoutFromRects,hudIntersects}=require('./hudLayout.js');
function verify(rects,b){
 assert.ok(rects,'safe arrangement must fit '+JSON.stringify(b));
 assert.equal(Object.keys(rects).length,13);
 for(const id of HUD_IDS){
  const r=rects[id];
  assert.ok(r.width>=44&&r.height>=44,id);
  assert.ok(r.x-r.width/2>=-1e-6&&r.x+r.width/2<=b.width+1e-6,id);
  assert.ok(r.y-r.height/2>=-1e-6&&r.y+r.height/2<=b.height+1e-6,id);
  for(const other of HUD_IDS)if(other!==id)assert.ok(!hudIntersects(r,rects[other]),id+' '+other);
 }
}
const sizes=[{width:624,height:142},{width:724,height:162},{width:828,height:288},{width:899,height:302},{width:624,height:114},{width:340,height:500},{width:1260,height:590}];
for(const b of sizes)verify(resolveHud(null,b),b);
const b=sizes[0],d=resolveHud(null,b);
assert.equal(moveHud(null,b,'a0',{x:d.a1.x,y:d.a1.y}),null,'reject overlap with another action');
let moved;
for(let x=150;x<290&&!moved;x+=12)for(let y=30;y<100&&!moved;y+=12)moved=moveHud(null,b,'a0',{x,y});
assert.ok(moved,'drag to free point');
assert.notDeepEqual(moved.a0,layoutFromRects(d,b).a0);
const after=resolveHud(moved,b);
verify(after,b);
assert.ok(Math.abs(after.a0.x-moved.a0.x*b.width)<.000001);
assert.ok(Math.abs(after.a0.y-moved.a0.y*b.height)<.000001);
for(const size of sizes)verify(resolveHud(moved,size),size);
assert.equal(sanitizeHudLayout({a0:{x:0,y:0}}),null);
assert.equal(sanitizeHudLayout({...moved,a1:{x:NaN,y:0}}),null);
assert.deepEqual(sanitizeHudLayout({...moved,a1:{x:-10,y:12}}).a1,{x:0,y:1});
const same=Object.fromEntries(HUD_IDS.map(id=>[id,{x:.5,y:.5}]));
verify(resolveHud(same,b),b);
assert.equal(resolveHud(moved,{width:80,height:30}),null);
assert.equal(HUD_ACTIONS.length,11);
console.log('HUD 13-control safe geometry, drag, collision rejection, sanitize and resize passed at seven bounds.');
"""
with TemporaryDirectory() as tmp:
    subprocess.run(["node","node_modules/typescript/bin/tsc","src/hudLayout.ts","--module","commonjs","--skipLibCheck","--target","es2022","--outDir",tmp],cwd=root/"frontend",check=True)
    p=Path(tmp)/"check.cjs"
    p.write_text(script)
    subprocess.run(["node",str(p)],cwd=tmp,check=True)
