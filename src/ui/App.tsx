import {useEffect,useRef,useState} from 'react';
import {GameScene} from '../world/GameScene';

type RealmId = 'shattered-reach' | 'hollow-march';
type DebugStats = { fps:number; renderedTiles:number; renderedFloors:number; terrainPlanes:number; visibleDecorations:number; totalDecorations:number; drawCalls:number; triangles:number };

function VirtualJoystick({onMove}:{onMove:(x:number,y:number)=>void}) {
  const baseRef=useRef<HTMLDivElement>(null);
  const pointerRef=useRef<number|null>(null);
  const [offset,setOffset]=useState({x:0,y:0});
  const update=(event:React.PointerEvent<HTMLDivElement>)=>{
    const base=baseRef.current;
    if(!base)return;
    const rect=base.getBoundingClientRect();
    const radius=rect.width*0.34;
    const dx=event.clientX-(rect.left+rect.width/2);
    const dy=event.clientY-(rect.top+rect.height/2);
    const length=Math.hypot(dx,dy);
    const scale=length>radius?radius/length:1;
    const x=dx*scale;
    const y=dy*scale;
    setOffset({x,y});
    onMove(x/radius,-y/radius);
  };
  const end=(event:React.PointerEvent<HTMLDivElement>)=>{
    if(pointerRef.current!==event.pointerId)return;
    pointerRef.current=null;
    setOffset({x:0,y:0});
    onMove(0,0);
  };
  return <div className="mobile-joystick" aria-label="Movement joystick">
    <div
      ref={baseRef}
      className="joystick-base"
      onPointerDown={event=>{pointerRef.current=event.pointerId;event.currentTarget.setPointerCapture(event.pointerId);update(event)}}
      onPointerMove={event=>{if(pointerRef.current===event.pointerId)update(event)}}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={()=>{pointerRef.current=null;setOffset({x:0,y:0});onMove(0,0)}}
    >
      <div className="joystick-ring"/>
      <div className="joystick-knob" style={{transform:`translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`}}/>
    </div>
    <span className="joystick-caption">MOVE</span>
  </div>;
}

function MobileZoomControls({onZoomIn,onZoomOut,onReset}:{onZoomIn:()=>void;onZoomOut:()=>void;onReset:()=>void}) {
  return <div className="mobile-zoom-controls" aria-label="Camera zoom controls">
    <button className="zoom-button zoom-in" type="button" aria-label="Zoom in" onClick={onZoomIn}>+</button>
    <button className="zoom-button zoom-reset" type="button" aria-label="Reset zoom" onClick={onReset}>1:1</button>
    <button className="zoom-button zoom-out" type="button" aria-label="Zoom out" onClick={onZoomOut}>−</button>
    <span className="zoom-caption">ZOOM</span>
  </div>;
}

const realms:{id:RealmId;name:string;subtitle:string;description:string;character:string}[]=[
  {id:'shattered-reach',name:'The Shattered Reach',subtitle:'THE BROKEN FRONTIER',description:'A weathered expanse of stone, dust, and forgotten paths. The old world has fractured, but its echoes remain.',character:'SHATTERED REACH'},
  {id:'hollow-march',name:'The Hollow March',subtitle:'THE OVERGROWN WILDS',description:'Dark grasslands and quiet woodland reclaim the remnants of a world left untended.',character:'HOLLOW MARCH'}
];

export default function App(){
  const hostRef=useRef<HTMLDivElement>(null);
  const sceneRef=useRef<GameScene|null>(null);
  const [activeRealm,setActiveRealm]=useState<RealmId|null>(null);
  const [selectedRealm,setSelectedRealm]=useState<RealmId>('hollow-march');
  const [ready,setReady]=useState(false);
  const [assetStatus,setAssetStatus]=useState('Preparing environment…');
  const [debugStats,setDebugStats]=useState<DebugStats>({fps:0,renderedTiles:0,renderedFloors:0,terrainPlanes:0,visibleDecorations:0,totalDecorations:0,drawCalls:0,triangles:0});
  const realm=realms.find(item=>item.id===activeRealm);

  useEffect(()=>{
    if(!activeRealm)return;
    const host=hostRef.current;
    if(!host)return;
    const scene=new GameScene(host,setAssetStatus,activeRealm==='shattered-reach'?0:1);
    sceneRef.current=scene;
    setReady(true);
    const statsTimer=window.setInterval(()=>setDebugStats(scene.getDebugStats()),250);
    return()=>{
      window.clearInterval(statsTimer);
      sceneRef.current=null;
      scene.dispose();
      setReady(false);
    };
  },[activeRealm]);

  if(!activeRealm){
    return <main className="shell realm-select-shell">
      <header className="topbar">
        <div className="brand"><span className="sigil">E</span><div><strong>ECHO REALMS</strong><small>REALM ACCESS TERMINAL</small></div></div>
        <div className="top-actions"><span className="build-tag">FOUNDATION BUILD</span></div>
      </header>
      <section className="realm-select-screen">
        <div className="realm-select-heading">
          <span className="eyebrow">THE PATHS ARE OPEN</span>
          <h1>Choose Your Realm</h1>
          <p>Each passage leads to a newly formed instance. No two journeys are quite the same.</p>
        </div>
        <div className="realm-choice-grid">
          {realms.map(item=><button
            type="button"
            key={item.id}
            className={`realm-choice ${selectedRealm===item.id?'selected':''} realm-choice-${item.id}`}
            onClick={()=>setSelectedRealm(item.id)}
            aria-pressed={selectedRealm===item.id}
          >
            <span className="realm-choice-glow"/>
            <span className="realm-choice-content">
              <span className="realm-choice-kicker">{item.subtitle}</span>
              <span className="realm-choice-name">{item.name}</span>
              <span className="realm-choice-description">{item.description}</span>
              <span className="realm-choice-select">{selectedRealm===item.id?'SELECTED':'SELECT REALM'} <span>↗</span></span>
            </span>
          </button>)}
        </div>
        <button className="enter-realm-button" type="button" onClick={()=>setActiveRealm(selectedRealm)}>
          ENTER REALM <span>↗</span>
        </button>
        <p className="instance-note">A fresh procedural instance is generated every time you enter.</p>
      </section>
      <footer className="bottombar">
        <div className="footer-mark"><span className="status-dot"/> CLIENT RUNTIME READY</div>
        <div className="footer-center">THE REALMS ARE NOT YET MAPPED</div>
        <span className="build-tag">INSTANCE GATE · ONLINE</span>
      </footer>
    </main>;
  }

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="sigil">E</span><div><strong>ECHO REALMS</strong><small>PROCEDURAL INSTANCE</small></div></div>
      <div className="realm-label"><span className="status-dot"/> {realm?.name}</div>
      <div className="top-actions"><span className="build-tag">FOUNDATION BUILD</span></div>
    </header>
    <section className="viewport-wrap">
      <div className="scene-host" ref={hostRef}/>
      <div className="vignette"/>
      <div className="location-card"><span className="eyebrow">CURRENT REALM</span><h1>{realm?.name}</h1><p>A newly formed instance awaits.</p></div>
      <div className="scene-status"><span>{ready?'WORLD ONLINE':'INITIALIZING WORLD'}</span><div className="debug-panel" aria-label="Developer rendering diagnostics">
        <div className="debug-panel-heading">RENDER DIAGNOSTICS</div>
        <div className="debug-metrics">
          <div className="debug-metric debug-fps"><strong>{debugStats.fps.toFixed(0)}</strong><span>FPS</span></div>
          <div className="debug-metric"><strong>{debugStats.renderedTiles.toLocaleString()}</strong><span>TILES VISIBLE</span></div>
          <div className="debug-metric"><strong>{debugStats.renderedFloors.toLocaleString()}</strong><span>FLOOR MESHES</span></div>
          <div className="debug-metric"><strong>{debugStats.terrainPlanes.toLocaleString()}</strong><span>TERRAIN PLANES</span></div>
          <div className="debug-metric"><strong>{debugStats.visibleDecorations}/{debugStats.totalDecorations}</strong><span>DECORATIONS</span></div>
          <div className="debug-metric"><strong>{debugStats.drawCalls.toLocaleString()}</strong><span>DRAW CALLS</span></div>
          <div className="debug-metric"><strong>{debugStats.triangles.toLocaleString()}</strong><span>TRIANGLES</span></div>
        </div>
        <small className="asset-status">{assetStatus}</small>
      </div></div>
      <div className="controls-hint"><span className="desktop-hint">W A S D</span><span className="mobile-hint">LEFT STICK</span> PAN <i/> <span>SCROLL</span> ZOOM</div>
      <VirtualJoystick onMove={(x,y)=>sceneRef.current?.setVirtualJoystick(x,y)}/>
      <MobileZoomControls onZoomIn={()=>sceneRef.current?.adjustZoom(1)} onZoomOut={()=>sceneRef.current?.adjustZoom(-1)} onReset={()=>sceneRef.current?.resetZoom()}/>
    </section>
    <footer className="bottombar">
      <div className="footer-mark"><span className="status-dot"/> CLIENT RUNTIME ACTIVE</div>
      <div className="footer-center">INSTANCE GENERATED · EXPLORE THE REALM</div>
      <button className="realm-button" onClick={()=>setActiveRealm(null)}>RETURN TO GATE <span>↗</span></button>
    </footer>
  </main>;
}
