"""Deterministically exercise every actual guided controls step in the TS game."""
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
root = Path(__file__).resolve().parents[1]
runner = r"""
const assert=require('node:assert/strict');
const {Tutorial,tutorialSteps}=require('./tutorial.js');
const t=new Tutorial("test",{bird:"r0"},0);
function next(index,input,max=350) {
  assert.equal(t.index,index);
  for(let i=0;i<max && t.index===index&&!t.complete;i++) t.tick(input);
  assert.ok(t.index!==index || t.complete, 'did not advance '+index+' '+JSON.stringify(t.progress()));
}
next(0,{x:1,z:0,buttons:0});
next(1,{x:0,z:0,buttons:1});
next(2,{x:0,z:0,buttons:16});
next(3,{x:0,z:0,buttons:4});
next(4,{x:0,z:0,buttons:32});
t.tick({x:0,z:0,buttons:0,mode:0});
next(5,{x:0,z:0,buttons:0,mode:1});
next(6,{x:0,z:0,buttons:64,mode:1});
next(7,{x:0,z:0,buttons:1,mode:1});
next(8,{x:0,z:0,buttons:128,mode:1});
assert.equal(t.complete,true);
assert.equal(t.skipped,0);
assert.equal(t.state.result,null);
assert.equal(t.state.code,"");
assert.equal(t.state.stake,0);
const s=new Tutorial("skip",{bird:"r0"});
for(let i=0;i<tutorialSteps.length;i++)s.skip();
assert.equal(s.complete,true);
assert.equal(s.skipped,tutorialSteps.length);
const fresh=new Tutorial("restart",{bird:"r0"});
assert.equal(fresh.index,0);
assert.notEqual(fresh.state.id,s.state.id);
console.log("All "+tutorialSteps.length+" actual guided steps passed; skip/restart and no-reward state passed.");
"""
with TemporaryDirectory() as tmp:
    subprocess.run(["node","node_modules/typescript/bin/tsc","src/tutorial.ts","--module","commonjs","--resolveJsonModule","--esModuleInterop","--skipLibCheck","--target","es2022","--outDir",tmp],cwd=root/"frontend",check=True)
    path=Path(tmp)/"run.cjs"
    path.write_text(runner)
    subprocess.run(["node",str(path)],cwd=tmp,check=True)
