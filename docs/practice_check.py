"""Run seeded practice rounds with the shipped TypeScript engine. Needs npm ci."""

import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
runner = """
const assert=require('node:assert/strict')
global.matchMedia=()=>({matches:false})
global.Audio=class {}
global.fetch=()=>{throw Error("practice tried to access a network")}
let seed=8293
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
const {Practice}=require('./practice.js')
for (let level=0; level<3; level++) {
 let seen=new Set(), stages=new Set(), buffs=new Set()
 for(let i=0; i<80;i++){
  const game=new Practice('local',{bird:'r'+i%20},level,i%8)
  let s=game.state; stages.add(s.arena)
  for(let t=0;t<2180&&!s.result;t++){
    let [a,b]=s.f
    const x=b.x-a.x,z=b.z-a.z,d=Math.max(.01,Math.hypot(x,z))
    const buttons=[1,16,0,256,512,1024,4,8,32,16][Math.floor(t/36)%10]
    s=game.tick({x:x/d,z:z/d,buttons})
    assert.equal(s.stake,0);assert.equal(s.code,'')
    assert.equal(s.arena,i%8)
    for(let f of s.f){
      assert(f.hp>=0&&f.hp<=100&&f.sp>=0&&f.sp<=100&&f.meter>=0&&f.meter<=100)
      assert(Math.hypot(f.x,f.z)<5.000001)
      assert(f.cd.length===10&&f.cd.every(t=>t>=0))
    }
    if(b.buff) buffs.add(b.boost)
    seen.add(b.move)
    if(b.air) seen.add('jump-attack')
  }
  assert.equal(s.state,'completed')
 }
 assert.equal(stages.size,8)
 console.log(['Easy','Medium','Hard'][level], '80 complete rounds', [...seen].join(', '),[...buffs].join(', '))
 for(const name of ['left','right','attack','special','block','jump-attack','dodge','combo','boost','ultimate'])assert(seen.has(name),name)
}
"""
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(
        [
            "node",
            "node_modules/typescript/bin/tsc",
            "src/practice.ts",
            "--module",
            "commonjs",
            "--resolveJsonModule",
            "--esModuleInterop",
            "--skipLibCheck",
            "--target",
            "es2022",
            "--outDir",
            tmp,
        ],
        cwd=root / "frontend",
        check=True,
    )
    script = Path(tmp) / "test.cjs"
    script.write_text(runner)
    subprocess.run(["node", str(script)], cwd=tmp, check=True)
