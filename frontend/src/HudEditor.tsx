import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject, type PointerEvent } from "react";
import { Swords, ChevronsUp, Wind, Flame, Shield, Layers, Zap, Orbit, ArrowUpLeft, ArrowUpRight, RefreshCw, Eye, EyeOff } from "lucide-react";
import { Scene } from "./Scene";
import { fighter } from "./combat";
import { actions, defaults, type Kit, type Options, type Snapshot } from "./game";
import { HUD_IDS, HUD_ACTIONS, resolveHud, moveHud, hudRectStyle, type HudBounds, type HudId, type HudLayout } from "./hudLayout";
import "./hud-editor.css";

const PreviewScene=memo(Scene);
const icons=[Swords,ChevronsUp,Wind,Flame,Shield,Layers,Zap,Orbit,ArrowUpLeft,ArrowUpRight,ChevronsUp];
const teNames=["దాడి","దూకు","తప్పుకో","ప్రత్యేకం","రక్షణ","కాంబో","బూస్ట్","అల్టిమేట్","ఎడమ కాలు","కుడి కాలు","దూకి దాడి"];
const shortNames=["Attack","Jump","Dodge","Special","Block","Combo","Boost","Ultimate","Left leg","Right leg","Jump atk"];
const actionIndex=(id:HudId)=>HUD_ACTIONS.indexOf(id as typeof HUD_ACTIONS[number]);

export function useHudSize(ref: RefObject<HTMLDivElement|null>): HudBounds {
  const [size,setSize]=useState<HudBounds>({width:0,height:0});
  useLayoutEffect(()=>{
    const node=ref.current;
    if (!node) return;
    const read=()=>{
      const r=node.getBoundingClientRect();
      setSize(old=>Math.abs(old.width-r.width)<.1 && Math.abs(old.height-r.height)<.1 ? old : {width:r.width,height:r.height});
    };
    read();
    const watcher=new ResizeObserver(read);
    watcher.observe(node);
    return ()=>watcher.disconnect();
  },[ref]);
  return size;
}

export function HudEditor({opts,kit,arena,onSave,onCancel}: {
  opts:Options;kit:Kit;arena:number;
  onSave:(layout:HudLayout|null,visible:boolean[])=>void;onCancel:()=>void;
}) {
  const t=(a:string,b:string)=>opts.te?b:a;
  const [draft,setDraft]=useState<HudLayout|null>(opts.hudLayout);
  const draftRef=useRef(draft);
  const [visible,setVisible]=useState([...opts.visibleActions]);
  const [selected,setSelected]=useState<HudId>("a0");
  const [blocked,setBlocked]=useState(false);
  const [portrait,setPortrait]=useState(()=>matchMedia("(orientation: portrait)").matches);
  const drag=useRef<{id:HudId;pointer:number;ox:number;oy:number}|null>(null);
  const space=useRef<HTMLDivElement>(null);
  const size=useHudSize(space);
  const rects=useMemo(()=>resolveHud(draft,size),[draft,size]);
  const chosenIndex=actionIndex(selected);
  const count=visible.filter(Boolean).length;
  const name=(id:HudId)=>{
    if(id==="joystick")return t("Joystick","జాయ్‌స్టిక్");
    if(id==="boost")return t("Boost type","బూస్ట్ రకం");
    const i=actionIndex(id);
    return opts.te?teNames[i]:actions[i];
  };
  const previewOptions=useMemo(()=>({...opts,quality:"Low",reduce:true}),[opts]);
  const snap=useMemo<Snapshot>(()=>{
    const player={bird:"r0",...kit}, other={bird:"r1"};
    const peer={ready:false,stake:0,online:true,lag:0,again:false};
    return {id:"hud-preview",code:"",state:"ready",version:0,pause:0,frames:0,arena,stake:0,result:null,
      people:[{...peer,name:"You",kit:player},{...peer,name:"Preview",kit:other}],
      f:[fighter(player,0),fighter(other,1)]};
  },[kit.bird,kit.blade,kit.guard,kit.skin,arena]);
  useEffect(()=>{
    const q=matchMedia("(orientation: portrait)");
    const change=()=>setPortrait(q.matches);
    q.addEventListener("change",change);
    return ()=>q.removeEventListener("change",change);
  },[]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();onCancel();}};
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[onCancel]);

  function update(id:HudId,x:number,y:number) {
    const next=moveHud(draftRef.current,size,id,{x,y});
    setBlocked(!next);
    if(next){draftRef.current=next;setDraft(next);}
  }
  function down(e:PointerEvent<HTMLButtonElement>,id:HudId) {
    if (!rects||!space.current) return;
    e.preventDefault();
    e.currentTarget.focus({preventScroll:true});
    e.currentTarget.setPointerCapture(e.pointerId);
    const bounds=space.current.getBoundingClientRect(),r=rects[id];
    drag.current={id,pointer:e.pointerId,ox:e.clientX-bounds.left-r.x,oy:e.clientY-bounds.top-r.y};
    setSelected(id);setBlocked(false);
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const d=drag.current;
    if(!d||d.pointer!==e.pointerId||!space.current)return;
    const r=space.current.getBoundingClientRect();
    update(d.id,e.clientX-r.left-d.ox,e.clientY-r.top-d.oy);
  }
  function end(e:PointerEvent<HTMLButtonElement>) {
    if(drag.current?.pointer===e.pointerId)drag.current=null;
  }
  function reset() {
    drag.current=null;draftRef.current=null;setDraft(null);
    setVisible([...defaults.visibleActions]);setSelected("a0");setBlocked(false);
  }
  function toggle() {
    if(chosenIndex<0 || (visible[chosenIndex]&&count===1))return;
    setVisible(old=>old.map((v,i)=>i===chosenIndex?!v:v));
  }

  return <main className="match hud-editor" data-hud-editor aria-label="Customize battle HUD">
    <PreviewScene snap={snap} opts={previewOptions} />
    <header className="hud-toolbar">
      <h1>{t("Customize battle HUD","కంట్రోల్స్ అమరిక")}</h1>
      <div className="hud-toolbar-buttons">
        <button onClick={reset}>{t("Reset","రీసెట్")}</button>
        <button onClick={onCancel}>{t("Cancel","రద్దు")}</button>
        <button className="primary" disabled={!rects||portrait} onClick={()=>onSave(draft,[...visible])}>{t("Save","సేవ్")}</button>
      </div>
    </header>
    <div className="hud-editor-instructions">
      <div><b>{name(selected)}</b> · <span aria-live="polite">{blocked?t("Keep controls apart","కంట్రోల్స్ మధ్య ఖాళీ ఉంచండి"):t("Drag or use arrow keys","లాగండి లేదా బాణాలతో జరపండి")}</span></div>
      <button disabled={chosenIndex<0||(visible[chosenIndex]&&count===1)} aria-label="Toggle selected action visibility" onClick={toggle}>
        {chosenIndex<0 ? <Eye size={14}/> : visible[chosenIndex]?<EyeOff size={14}/>:<Eye size={14}/>}
        {chosenIndex<0?t("Always shown","ఎప్పుడూ కనిపిస్తుంది"):visible[chosenIndex]?t("Hide selected","దాచు"):t("Show selected","చూపించు")}
        <small>{count}/11</small>
      </button>
    </div>
    <div className="hud-space hud-editor-space" ref={space}>
      <div className="hud-safe-label">{t("Usable control area","కంట్రోల్స్ ప్రాంతం")}</div>
      {!portrait && rects && HUD_IDS.map(id=>{
        const i=actionIndex(id),Icon=i>=0?icons[i]:RefreshCw,hidden=i>=0&&!visible[i];
        return <button key={id} data-hud-id={id} aria-label={name(id)+(hidden?t(" — hidden in battle"," — దాచబడింది"):"")}
          aria-pressed={selected===id} data-hud-hidden={hidden?"true":undefined}
          className={"hud-edit-control "+(id==="joystick"?"hud-edit-joy":id==="boost"?"hud-edit-boost":"hud-edit-action")+(hidden?" is-hidden":"")+(selected===id?" is-selected":"")}
          style={hudRectStyle(rects[id])} onPointerDown={e=>down(e,id)} onPointerMove={move}
          onPointerUp={end} onLostPointerCapture={end} onClick={()=>setSelected(id)}
          onKeyDown={e=>{
            const dx=e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0,dy=e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0;
            if(dx||dy){e.preventDefault();setSelected(id);const r=rects[id],n=e.shiftKey?18:6;update(id,r.x+dx*n,r.y+dy*n);}
          }}>
          {id==="joystick"?<span className="hud-joy-knob"/>:<><Icon size={id==="boost"?15:19}/><span>{id==="boost"?t("Boost type","బూస్ట్ రకం"):opts.te?teNames[i]:shortNames[i]}</span></>}
        </button>;
      })}
      {(portrait||!rects)&&<div className="hud-unavailable" role="status">
        {portrait?t("Rotate your phone to landscape to edit all controls.","కంట్రోల్స్ మార్చడానికి ఫోన్ అడ్డంగా తిప్పండి."):t("Screen too small for safe placement. Expand the window or rotate your phone.","సురక్షిత అమరికకు స్క్రీన్ చిన్నది.")}
      </div>}
    </div>
  </main>;
}
