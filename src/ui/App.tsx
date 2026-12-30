import {useEffect,useRef,useState} from 'react';
import {GameScene} from '../world/GameScene';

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

export default function App(){
  const hostRef=useRef<HTMLDivElement>(null);
  const sceneRef=useRef<GameScene|null>(null);
  const[ready,setReady]=useState(false);
  const[assetStatus,setAssetStatus]=useState('Loading environment models…');
  const[realm,setRealm]=useState('The Shattered Reach');
  const realmNames=['The Shattered Reach','The Hollow March','The Archive of Forms'];
  useEffect(()=>{
    const host=hostRef.current;
    if(!host)return;
    const scene=new GameScene(host,setAssetStatus);
    sceneRef.current=scene;
    setReady(true);
    return()=>{sceneRef.current=null;scene.dispose();setReady(false)};
  },[]);
  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="sigil">E</span><div><strong>ECHO REALMS</strong><small>WORLD INSTANCE 01</small></div></div>
      <div className="realm-label"><span className="status-dot"/> {realm}</div>
      <div className="top-actions"><span className="build-tag">FOUNDATION BUILD</span></div>
    </header>
    <section className="viewport-wrap">
      <div className="scene-host" ref={hostRef}/>
      <div className="vignette"/>
      <div className="location-card"><span className="eyebrow">CURRENT REALM</span><h1>{realm}</h1><p>A quiet place before the worlds awaken.</p></div>
      <div className="scene-status"><span>{ready?'WORLD ONLINE':'INITIALIZING WORLD'}</span><small className="asset-status">{assetStatus}</small></div>
      <div className="controls-hint"><span className="desktop-hint">W A S D</span><span className="mobile-hint">LEFT STICK</span> PAN <i/> <span>SCROLL</span> ZOOM</div>
      <VirtualJoystick onMove={(x,y)=>sceneRef.current?.setVirtualJoystick(x,y)}/>\n      <MobileZoomControls onZoomIn={()=>sceneRef.current?.adjustZoom(1)} onZoomOut={()=>sceneRef.current?.adjustZoom(-1)} onReset={()=>sceneRef.current?.resetZoom()}/>
    </section>
    <footer className="bottombar">
      <div className="footer-mark"><span className="status-dot"/> CLIENT RUNTIME ACTIVE</div>
      <div className="footer-center">THE REALMS ARE NOT YET MAPPED</div>
      <button className="realm-button" onClick={()=>{sceneRef.current?.changeRealm();setRealm(v=>realmNames[(realmNames.indexOf(v)+1)%realmNames.length])}}>CHANGE REALM <span>↗</span></button>
    </footer>
  </main>;
}