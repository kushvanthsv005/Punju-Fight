// Normalized centers, independent of screen resolution. All eleven actions
// are stored even when their visibility is off; joystick and boost stay usable.
export const HUD_ACTIONS = ["a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","a10"] as const;
export const HUD_IDS = ["joystick","boost",...HUD_ACTIONS] as const;
export type HudId = typeof HUD_IDS[number];
export type HudPoint = { x: number; y: number };
export type HudLayout = Record<HudId,HudPoint>;
export type HudBounds = { width: number; height: number };
export type HudRect = HudPoint & { width: number; height: number };
export type HudRects = Record<HudId,HudRect>;

const GAP = 4;
const clamp = (n:number,min:number,max:number) => Math.max(min,Math.min(max,n));

export function sanitizeHudLayout(value: unknown): HudLayout | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string,unknown>;
  const output = {} as HudLayout;
  for (const id of HUD_IDS) {
    const p = input[id] as Partial<HudPoint> | undefined;
    if (!p || typeof p.x !== "number" || typeof p.y !== "number" ||
        !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    output[id] = {x:clamp(p.x,0,1),y:clamp(p.y,0,1)};
  }
  return output;
}

export function hudSize(id: HudId, b: HudBounds) {
  if (id === "joystick") {
    const size = clamp(Math.round(b.height*.37),76,106);
    return {width:size,height:size};
  }
  if (id === "boost") return {width:clamp(Math.round(b.width*.13),84,110),height:44};
  return {width:clamp(Math.round(b.width*.07),50,68),height:clamp(Math.round(b.height*.17),44,56)};
}

export function hudIntersects(a: HudRect, b: HudRect) {
  return Math.abs(a.x-b.x) < (a.width+b.width)/2+GAP-1e-6 &&
    Math.abs(a.y-b.y) < (a.height+b.height)/2+GAP-1e-6;
}

function at(id: HudId, p: HudPoint, b: HudBounds): HudRect | null {
  const {width,height}=hudSize(id,b);
  if (width>b.width || height>b.height) return null;
  return {width,height,x:clamp(p.x,width/2,b.width-width/2),y:clamp(p.y,height/2,b.height-height/2)};
}

function nearest(id: HudId, p: HudPoint, other: HudRect[], b: HudBounds): HudRect | null {
  const wanted=at(id,p,b);
  if (!wanted) return null;
  if (!other.some(o=>hudIntersects(o,wanted))) return wanted;
  // Reflow on actual viewport resize: choose the closest available position,
  // with edges included; never shrink targets below touch-safe dimensions.
  let best: HudRect | null=null, distance=Infinity;
  const {width,height}=wanted;
  const xs=[width/2,b.width-width/2,wanted.x];
  const ys=[height/2,b.height-height/2,wanted.y];
  for(let x=width/2;x<b.width-width/2;x+=6) xs.push(x);
  for(let y=height/2;y<b.height-height/2;y+=6) ys.push(y);
  // Exact neighboring edges reduce unnecessary reflow on small viewports.
  for(const o of other) {
    xs.push(clamp(o.x-(o.width+width)/2-GAP,width/2,b.width-width/2));
    xs.push(clamp(o.x+(o.width+width)/2+GAP,width/2,b.width-width/2));
    ys.push(clamp(o.y-(o.height+height)/2-GAP,height/2,b.height-height/2));
    ys.push(clamp(o.y+(o.height+height)/2+GAP,height/2,b.height-height/2));
  }
  for(const x of xs) for(const y of ys) {
    const d=(x-wanted.x)**2+(y-wanted.y)**2;
    if (d>=distance) continue;
    const r={x,y,width,height};
    if (!other.some(o=>hudIntersects(o,r))) { best=r;distance=d; }
  }
  return best;
}

function defaults(b: HudBounds): Record<HudId,HudPoint> {
  const joy=hudSize("joystick",b), boost=hudSize("boost",b), a=hudSize("a0",b);
  const p = {} as Record<HudId,HudPoint>;
  p.joystick={x:joy.width/2,y:b.height-joy.height/2};
  p.boost=b.height>=joy.height+boost.height+GAP
    ? {x:boost.width/2,y:b.height-joy.height-GAP-boost.height/2}
    : {x:joy.width+GAP+boost.width/2,y:b.height-boost.height/2};
  const room=b.width-Math.max(joy.width,boost.width)-GAP;
  const cols=clamp(Math.floor((room+GAP)/(a.width+GAP)),3,6);
  const rows=Math.ceil(HUD_ACTIONS.length/cols);
  const ordering: HudId[]=["a6","a7","a3","a5","a8","a9","a4","a2","a1","a10","a0"];
  ordering.forEach((id,i)=>{
    const col=i%cols,row=Math.floor(i/cols);
    p[id]={x:b.width-a.width/2-(cols-1-col)*(a.width+GAP),
      y:b.height-a.height/2-(rows-1-row)*(a.height+GAP)};
  });
  return p;
}

function pack(desired: Record<HudId,HudPoint>,b:HudBounds): HudRects | null {
  const out={} as HudRects;
  const placed: HudRect[]=[];
  for (const id of HUD_IDS) {
    const r=nearest(id,desired[id],placed,b);
    if (!r) return null;
    out[id]=r;placed.push(r);
  }
  return out;
}

export function resolveHud(layout: HudLayout | null,b: HudBounds): HudRects | null {
  if (!Number.isFinite(b.width) || !Number.isFinite(b.height) || b.width<100 || b.height<44) return null;
  const valid=sanitizeHudLayout(layout);
  const baseline=defaults(b);
  if (!valid) return pack(baseline,b);
  const desired={} as Record<HudId,HudPoint>;
  for (const id of HUD_IDS) desired[id]={x:valid[id].x*b.width,y:valid[id].y*b.height};
  // If a very small screen cannot accommodate a custom arrangement, use a
  // safe fitted default; if even that cannot fit, the old game layout stays.
  return pack(desired,b) || pack(baseline,b);
}

export function layoutFromRects(rects:HudRects,b:HudBounds): HudLayout {
  const out={} as HudLayout;
  for(const id of HUD_IDS) out[id]={x:rects[id].x/b.width,y:rects[id].y/b.height};
  return out;
}

// Dragging never moves a different control unexpectedly. Reject a collision,
// allowing the player to drag past it into a free location.
export function moveHud(layout:HudLayout|null,b:HudBounds,id:HudId,point:HudPoint): HudLayout|null {
  const rects=resolveHud(layout,b);
  if (!rects) return null;
  const moved=at(id,point,b);
  if (!moved || HUD_IDS.some(key=>key!==id&&hudIntersects(moved,rects[key]))) return null;
  return layoutFromRects({...rects,[id]:moved},b);
}

export function hudRectStyle(r:HudRect|undefined) {
  return r ? {left:r.x-r.width/2,top:r.y-r.height/2,width:r.width,height:r.height} : {};
}