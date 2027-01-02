import {useEffect,useRef,useState} from 'react';
import {GameScene, DEFAULT_GRAPHICS_SETTINGS, type GraphicsSettings} from '../world/GameScene';
import type { AttributeName, CharacterStatsSnapshot } from '../world/combat/CharacterStats';
import { SKILL_SLOT_BINDINGS } from '../world/combat/SkillSlots';
import { getSkillDefinition } from '../world/combat/SkillDefinitions';
import { loadControlSettings, type ControlSettings } from '../world/input/ControlSettings';

type RealmId = 'shattered-reach' | 'hollow-march';
type GameMode = 'developer' | 'playing';
const DEVELOPER_MODE_ENABLED = true;
type DebugStats = { fps:number; renderedTiles:number; renderedFloors:number; terrainPlanes:number; visibleDecorations:number; totalDecorations:number; drawCalls:number; triangles:number };
type InputDebugState = { lastInputEvent:string; inputAgeMs:number|null; lastPointerEvent:string; pointerAgeMs:number|null; pointerX:number; pointerY:number; mouseMoveHeld:boolean; mouseSteerPointerTracked:boolean; mouseSteerMagnitude:number; heldKeys:string; virtualStickMagnitude:number; moveTargetActive:boolean; skillAimActive:boolean; skillAimMode:string; movementLocked:boolean; playerAttacking:boolean; movementSpeed:number; movementResetReason:string };
type DeveloperStatValues = { power:number; toughness:number; agility:number; maxHealth:number; armor:number; hpRegen:number; attackSpeed:number; cooldownReduction:number; moveSpeed:number };
type SkillCooldownView = { index:number; remaining:number; duration:number };
const DEFAULT_DEVELOPER_STATS:DeveloperStatValues = { power:10, toughness:10, agility:10, maxHealth:0, armor:0, hpRegen:0, attackSpeed:0, cooldownReduction:0, moveSpeed:0 };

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
  const [gameMode,setGameMode]=useState<GameMode>('developer');
  const [assetStatus,setAssetStatus]=useState('Preparing environment…');
  const [debugStats,setDebugStats]=useState<DebugStats>({fps:0,renderedTiles:0,renderedFloors:0,terrainPlanes:0,visibleDecorations:0,totalDecorations:0,drawCalls:0,triangles:0});
  const [inputDebugState,setInputDebugState]=useState<InputDebugState>({lastInputEvent:'—',inputAgeMs:null,lastPointerEvent:'—',pointerAgeMs:null,pointerX:0,pointerY:0,mouseMoveHeld:false,mouseSteerPointerTracked:false,mouseSteerMagnitude:0,heldKeys:'—',virtualStickMagnitude:0,moveTargetActive:false,skillAimActive:false,skillAimMode:'—',movementLocked:false,playerAttacking:false,movementSpeed:0,movementResetReason:'—'});
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [settingsTab,setSettingsTab]=useState<'controls'|'graphics'|'display'|'developer'>('controls');
  const [controlSettings,setControlSettings]=useState<ControlSettings>(()=>loadControlSettings());
  const [characterOpen,setCharacterOpen]=useState(false);
  const [fullscreen,setFullscreen]=useState(false);
  const [characterStats,setCharacterStats]=useState<CharacterStatsSnapshot|null>(null);
  const [skillCooldowns,setSkillCooldowns]=useState<SkillCooldownView[]>([]);
  const [developerStatValues,setDeveloperStatValues]=useState<DeveloperStatValues>({...DEFAULT_DEVELOPER_STATS});
  const [graphicsSettings,setGraphicsSettings]=useState<GraphicsSettings>(()=>{
    try {
      const saved=window.localStorage.getItem('echo-realms-graphics');
      return saved ? {...DEFAULT_GRAPHICS_SETTINGS,...JSON.parse(saved)} : {...DEFAULT_GRAPHICS_SETTINGS};
    } catch { return {...DEFAULT_GRAPHICS_SETTINGS}; }
  });
  const realm=realms.find(item=>item.id===activeRealm);

  useEffect(()=>{
    if(!activeRealm)return;
    const host=hostRef.current;
    if(!host)return;
    const scene=new GameScene(host,setAssetStatus,activeRealm==='shattered-reach'?0:1,graphicsSettings,controlSettings);
    sceneRef.current=scene;
    scene.setDeveloperMode(gameMode==='developer');
    setReady(true);
    const statsTimer=window.setInterval(()=>{setDebugStats(scene.getDebugStats());setInputDebugState(scene.getInputDebugState());setCharacterStats(scene.getPlayerStats());setSkillCooldowns(scene.getSkillCooldowns());},100);
    setCharacterStats(scene.getPlayerStats());
    setSkillCooldowns(scene.getSkillCooldowns());
    return()=>{
      window.clearInterval(statsTimer);
      sceneRef.current=null;
      scene.dispose();
      setReady(false);
      setCharacterStats(null);
      setSkillCooldowns([]);
    };
  },[activeRealm]);


  useEffect(()=>{
    if(!DEVELOPER_MODE_ENABLED) { setGameMode('playing'); sceneRef.current?.setDeveloperMode(false); return; }
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const target=event.target as HTMLElement|null;
      if(target && (target.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(target.tagName))) return;
      if(event.code==='KeyC') { event.preventDefault(); setCharacterOpen(open=>!open); setSettingsOpen(false); return; }
      if(event.code!=='Backquote') return;
      event.preventDefault();
      setGameMode(current=>{ const next=current==='developer'?'playing':'developer'; sceneRef.current?.setDeveloperMode(next==='developer'); return next; });
    };
    window.addEventListener('keydown',onKeyDown);
    return ()=>window.removeEventListener('keydown',onKeyDown);
  },[]);

  useEffect(()=>{
    try { window.localStorage.setItem('echo-realms-graphics',JSON.stringify(graphicsSettings)); } catch { /* Storage may be unavailable in private browsing. */ }
    sceneRef.current?.applyGraphicsSettings(graphicsSettings);
  },[graphicsSettings]);

  useEffect(()=>{
    try { window.localStorage.setItem('echo-realms-controls',JSON.stringify(controlSettings)); } catch { /* Storage may be unavailable in private browsing. */ }
    sceneRef.current?.setControlSettings(controlSettings);
  },[controlSettings]);

  useEffect(()=>{
    if(gameMode!=='developer' || !ready) return;
    sceneRef.current?.setDeveloperPlayerStats(
      {power:developerStatValues.power,toughness:developerStatValues.toughness,agility:developerStatValues.agility},
      {maxHealth:developerStatValues.maxHealth,armor:developerStatValues.armor,hpRegen:developerStatValues.hpRegen,
        attackSpeed:developerStatValues.attackSpeed/100,cooldownReduction:developerStatValues.cooldownReduction/100,
        moveSpeed:developerStatValues.moveSpeed/100}
    );
    setCharacterStats(sceneRef.current?.getPlayerStats()??null);
  },[developerStatValues,gameMode,ready]);

  useEffect(()=>{
    const syncFullscreen=()=>setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange',syncFullscreen);
    return ()=>document.removeEventListener('fullscreenchange',syncFullscreen);
  },[]);

  const toggleFullscreen=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else if(document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch { /* Fullscreen is optional and browser-controlled. */ }
  };

  const updateGraphics=<K extends keyof GraphicsSettings>(key:K,value:GraphicsSettings[K])=>{
    setGraphicsSettings(current=>({...current,[key]:value}));
  };

  const updateControlSettings=<K extends keyof ControlSettings>(key:K,value:ControlSettings[K])=>{
    setControlSettings(current=>({...current,[key]:value}));
  };

  const slotLabel=(slot:typeof SKILL_SLOT_BINDINGS[number])=>controlSettings.desktopProfile==='keyboard-only'?slot.keyboardOnlyLabel:slot.mouseKeyboardLabel;

  const updateDeveloperStat=(key:keyof DeveloperStatValues,value:number)=>{
    const next={...developerStatValues,[key]:Number.isFinite(value)?value:0};
    setDeveloperStatValues(next);
    if(gameMode==='developer') {
      sceneRef.current?.setDeveloperPlayerStats(
        {power:next.power,toughness:next.toughness,agility:next.agility},
        {maxHealth:next.maxHealth,armor:next.armor,hpRegen:next.hpRegen,
          attackSpeed:next.attackSpeed/100,cooldownReduction:next.cooldownReduction/100,moveSpeed:next.moveSpeed/100}
      );
      setCharacterStats(sceneRef.current?.getPlayerStats()??null);
    }
  };

  const resetDeveloperStats=()=>{
    setDeveloperStatValues({...DEFAULT_DEVELOPER_STATS});
    sceneRef.current?.setDeveloperPlayerStats(
      {power:10,toughness:10,agility:10},
      {maxHealth:0,armor:0,hpRegen:0,attackSpeed:0,cooldownReduction:0,moveSpeed:0}
    );
    setCharacterStats(sceneRef.current?.getPlayerStats()??null);
  };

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

  return <main className="shell game-shell">
    <header className="topbar">
      <div className="brand"><span className="sigil">E</span><div><strong>ECHO REALMS</strong><small>PROCEDURAL INSTANCE</small></div></div>
      <div className="realm-label"><span className="status-dot"/> {realm?.name}</div>
      <div className="top-actions"><button className="character-toggle" type="button" onClick={()=>{setCharacterOpen(open=>!open);setSettingsOpen(false);}} aria-expanded={characterOpen}>CHARACTER <span>[C]</span></button><button className="graphics-toggle" type="button" onClick={()=>{setSettingsOpen(open=>!open);setCharacterOpen(false);}} aria-expanded={settingsOpen}>SETTINGS <span>⚙</span></button><span className="build-tag">FOUNDATION BUILD</span></div>
    </header>
    <section className="viewport-wrap">
      <div className="scene-host" ref={hostRef}/>
      <div className={"mode-indicator "+gameMode} role="status"><span className="mode-indicator-dot"/>{gameMode==="developer"?"DEVELOPER MODE":"PLAYING MODE"}{DEVELOPER_MODE_ENABLED&&<span className="mode-shortcut">` TOGGLE</span>}</div>
      {DEVELOPER_MODE_ENABLED&&<button className="mode-toggle-mobile" type="button" onClick={()=>setGameMode(current=>{const next=current==="developer"?"playing":"developer";sceneRef.current?.setDeveloperMode(next==="developer");return next;})}>{gameMode==="developer"?"ENTER PLAYING MODE":"ENTER DEVELOPER MODE"}</button>}
      <div className="vignette"/>
      <div className="location-card"><span className="eyebrow">CURRENT REALM</span><h1>{realm?.name}</h1><p>A newly formed instance awaits.</p></div>
      {controlSettings.showDebugMonitor&&<div className="debug-monitor" aria-label="Live rendering and input diagnostics">
        <div className="debug-panel-heading">LIVE DEBUG MONITOR · {ready?'WORLD ONLINE':'INITIALIZING'}</div>
        <div className="debug-metrics">
          <div className="debug-metric debug-fps"><strong>{debugStats.fps.toFixed(0)}</strong><span>FPS</span></div>
          <div className="debug-metric"><strong>{debugStats.drawCalls.toLocaleString()}</strong><span>DRAW CALLS</span></div>
          <div className="debug-metric"><strong>{debugStats.triangles.toLocaleString()}</strong><span>TRIANGLES</span></div>
          <div className="debug-metric"><strong>{debugStats.renderedTiles.toLocaleString()}</strong><span>TILES</span></div>
          <div className="debug-metric"><strong>{debugStats.renderedFloors.toLocaleString()}</strong><span>FLOORS</span></div>
          <div className="debug-metric"><strong>{debugStats.terrainPlanes.toLocaleString()}</strong><span>TERRAIN</span></div>
          <div className="debug-metric"><strong>{debugStats.visibleDecorations}/{debugStats.totalDecorations}</strong><span>DECOR</span></div>
        </div>
        <div className="debug-input-grid">
          <span>LAST INPUT</span><strong>{inputDebugState.lastInputEvent}</strong><span>INPUT AGE</span><strong>{inputDebugState.inputAgeMs===null?'—':`${inputDebugState.inputAgeMs.toFixed(0)} ms`}</strong>
          <span>LAST POINTER</span><strong>{inputDebugState.lastPointerEvent} · {inputDebugState.pointerX},{inputDebugState.pointerY}</strong><span>POINTER AGE</span><strong>{inputDebugState.pointerAgeMs===null?'—':`${inputDebugState.pointerAgeMs.toFixed(0)} ms`}</strong>
          <span>MOUSE STEER</span><strong>{inputDebugState.mouseMoveHeld?'HELD':'RELEASED'} · {inputDebugState.mouseSteerMagnitude.toFixed(2)} · {inputDebugState.mouseSteerPointerTracked?'TRACKED':'NOT TRACKED'}</strong>
          <span>KEYS / STICK</span><strong>{inputDebugState.heldKeys} / {inputDebugState.virtualStickMagnitude.toFixed(2)}</strong>
          <span>MOVE TARGET</span><strong>{inputDebugState.moveTargetActive?'ACTIVE':'NONE'}</strong>
          <span>CLEAVE / LOCK</span><strong>{inputDebugState.skillAimActive?`AIMING (${inputDebugState.skillAimMode})`:'INACTIVE'} / {inputDebugState.movementLocked?'LOCKED':'FREE'}</strong>
          <span>PLAYER SPEED</span><strong>{inputDebugState.movementSpeed.toFixed(2)} m/s · {inputDebugState.playerAttacking?'ATTACKING':'NOT ATTACKING'}</strong>
          <span>MOVE RESET</span><strong>{inputDebugState.movementResetReason}</strong>
        </div>
        <small className="asset-status">{assetStatus}</small>
      </div>}
      {gameMode==="developer"&&<div className="controls-hint"><span className="desktop-hint">W A S D</span><span className="mobile-hint">LEFT STICK</span> PAN <i/> <span>SCROLL</span> ZOOM</div>}
      {gameMode==="developer"&&<><VirtualJoystick onMove={(x,y)=>sceneRef.current?.setVirtualJoystick(x,y)}/>
      <MobileZoomControls onZoomIn={()=>sceneRef.current?.adjustZoom(1)} onZoomOut={()=>sceneRef.current?.adjustZoom(-1)} onReset={()=>sceneRef.current?.resetZoom()}/></>}
      {gameMode==="playing"&&<VirtualJoystick onMove={(x,y)=>sceneRef.current?.setVirtualJoystick(x,y)}/>}
      {gameMode==='playing'&&<div className="combat-hud" aria-label="Combat status and equipped skills">
        <section className="hud-health" aria-label="Player health">
          <div className="hud-health-orb"><span>HP</span></div>
          <div className="hud-health-info">
            <div className="hud-health-heading"><strong>HEALTH</strong><b>{characterStats?Math.ceil(characterStats.currentHealth):'—'} <i>/</i> {characterStats?.maxHealth??'—'}</b></div>
            <div className="hud-health-track"><i style={{width:`${characterStats?Math.max(0,Math.min(100,characterStats.currentHealth/Math.max(1,characterStats.maxHealth)*100)):100}%`}}/></div>
          </div>
        </section>
        <section className="hud-experience" aria-label="Experience progress">
          <div className="hud-xp-heading"><strong>LEVEL {characterStats?.level??1}</strong><span>{characterStats?.level===100?'MAX LEVEL':`${characterStats?.experience.toLocaleString()??0} / ${characterStats?.experienceToNextLevel.toLocaleString()??100} XP`}</span></div>
          <div className="hud-xp-track"><i style={{width:`${Math.max(0,Math.min(100,(characterStats?.experienceProgress??0)*100))}%`}}/></div>
        </section>
        <section className="hud-skills" aria-label="Equipped skills">
          <div className="hud-skill-placeholders" aria-label="Active skill slots">
            {SKILL_SLOT_BINDINGS.map(slot=>{
              const cooldown=skillCooldowns[slot.index];
              const hotkey=slotLabel(slot);
              const equipped=slot.skillId!==null;
              return <div className="hud-skill-entry" key={slot.index}>
                <button className={`hud-skill-slot ${equipped?'equipped':'empty'}`} type="button" disabled={!equipped}
                  onPointerDown={event=>{
                    if(!equipped||!slot.skillId)return;
                    const definition=getSkillDefinition(slot.skillId);
                    const aimInput=event.pointerType==='touch'?definition?.aim.touch:definition?.aim.mouseKeyboard;
                    if(aimInput==='relative-drag'||aimInput==='world-pointer'){
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      if(event.pointerType==='touch') sceneRef.current?.beginSkillAim(slot.skillId,'touch',event.clientX,event.clientY);
                      else if(controlSettings.desktopProfile==='mouse-keyboard') sceneRef.current?.beginSkillAim(slot.skillId,'mouse',event.clientX,event.clientY);
                      else sceneRef.current?.requestSkillSlot(slot.index,'hud');
                    } else {
                      sceneRef.current?.requestSkillSlot(slot.index,event.pointerType==='touch'?'touch':'hud');
                    }
                  }}
                  onPointerMove={event=>sceneRef.current?.updateSkillAim(event.clientX,event.clientY)}
                  onPointerUp={event=>{sceneRef.current?.updateSkillAim(event.clientX,event.clientY);sceneRef.current?.finishSkillAim(true)}}
                  onPointerCancel={()=>sceneRef.current?.finishSkillAim(false)}
                  onLostPointerCapture={()=>sceneRef.current?.finishSkillAim(false)}
                  onClick={event=>{if(event.detail===0)sceneRef.current?.requestSkillSlot(slot.index,'accessible')}}
                  aria-label={equipped?`${slot.name}, hold and aim, release to activate, hotkey ${hotkey}`:`Skill slot ${slot.index+1}, empty, hotkey ${hotkey}`}
                  title={equipped?`${slot.name} · hold to aim · [${hotkey}]`:`Skill slot ${slot.index+1} · [${hotkey}]`}>
                  <span>{slot.icon??'＋'}</span>
                  {cooldown && cooldown.remaining>0 && <span className="hud-skill-cooldown">{cooldown.remaining.toFixed(1)}</span>}
                </button>
                {equipped && <span className="hud-skill-name">{slot.name?.toUpperCase()}</span>}
                <span className="hud-skill-key hud-slot-hotkey">[{hotkey}]</span>
              </div>;
            })}
          </div>
          <div className="hud-basic-skill">
            <button className="hud-skill-slot basic" type="button" aria-label={controlSettings.desktopProfile==='mouse-keyboard'&&controlSettings.clickToAttack?"Basic attack, hold to attack, left mouse button or Space":"Basic attack, hold to attack, Space"}
              onPointerDown={event=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);sceneRef.current?.setAttackHeld(true);}}
              onPointerUp={()=>sceneRef.current?.setAttackHeld(false)}
              onPointerCancel={()=>sceneRef.current?.setAttackHeld(false)}
              onContextMenu={event=>event.preventDefault()}
              onLostPointerCapture={()=>sceneRef.current?.setAttackHeld(false)}>
              <span className="hud-sword-mark">⚔</span>
            </button>
            <strong>BASIC ATTACK</strong>
            <span className="hud-skill-key">{controlSettings.desktopProfile==='mouse-keyboard'&&controlSettings.clickToAttack?'[LMB / SPACE]':'[SPACE]'}</span>
          </div>
        </section>
      </div>}
      {characterOpen&&<aside className="character-panel" aria-label="Character stats">
        <div className="character-panel-header"><div><span className="eyebrow">PLAYER PROFILE</span><h2>The Knight</h2></div><button type="button" className="graphics-close" onClick={()=>setCharacterOpen(false)} aria-label="Close character menu">×</button></div>
        {characterStats?<>
          <div className="character-level-row"><strong>LEVEL {characterStats.level}</strong><span>{characterStats.unspentAttributePoints} ATTRIBUTE POINTS</span></div>
          <div className="character-xp"><div><span>EXPERIENCE</span><strong>{characterStats.level>=100?'MAX LEVEL':`${characterStats.experience.toLocaleString()} / ${characterStats.experienceToNextLevel.toLocaleString()} XP`}</strong></div><div className="character-xp-track"><i style={{width:`${Math.max(0,Math.min(100,characterStats.experienceProgress*100))}%`}}/></div></div>
          <div className="character-health"><div><span>MAX HEALTH</span><strong>{Math.round(characterStats.currentHealth)} / {characterStats.maxHealth}</strong></div><div className="character-health-track"><i style={{width:`${Math.max(0,Math.min(100,characterStats.currentHealth/Math.max(1,characterStats.maxHealth)*100))}%`}}/></div></div>
          <section className="character-stat-section"><h3>ATTRIBUTES</h3>
            {([{key:'power',label:'Power',description:'Physical damage'},{key:'toughness',label:'Toughness',description:'Max HP and defense'},{key:'agility',label:'Agility',description:'Attack speed and evasion'}] as {key:AttributeName;label:string;description:string}[]).map(item=><div className="character-attribute" key={item.key}><div><strong>{item.label}</strong><small>{item.description}</small></div><b>{characterStats.attributes[item.key]}</b><button type="button" disabled={characterStats.unspentAttributePoints<=0} aria-label={`Increase ${item.label}`} onClick={()=>{sceneRef.current?.allocatePlayerAttribute(item.key);setCharacterStats(sceneRef.current?.getPlayerStats()??null);}}>+</button></div>)}
          </section>
          <section className="character-stat-section"><h3>COMBAT</h3><div className="character-detail-grid">
            <div><span>PHYSICAL DAMAGE</span><strong>+{Math.round((characterStats.physicalDamageMultiplier-1)*100)}%</strong></div>
            <div><span>ATTACK SPEED</span><strong>{characterStats.attackSpeedMultiplier.toFixed(2)}×</strong></div>
            <div><span>ARMOR</span><strong>{characterStats.armor}</strong></div>
            <div><span>DAMAGE REDUCTION</span><strong>{(characterStats.armor/(characterStats.armor+100)*100).toFixed(1)}%</strong></div>
            <div><span>EVADE CHANCE</span><strong>{(characterStats.evadeChance*100).toFixed(1)}%</strong></div>
          </div></section>
          <section className="character-stat-section"><h3>SURVIVAL <small>ITEM BONUSES ONLY</small></h3><div className="character-detail-grid">
            <div><span>HP REGEN</span><strong>{characterStats.hpRegen.toFixed(1)} / SEC</strong></div>
            <div><span>COOLDOWN REDUCTION</span><strong>{(characterStats.cooldownReduction*100).toFixed(0)}%</strong></div>
            <div><span>MOVE SPEED</span><strong>{characterStats.moveSpeedMultiplier.toFixed(2)}×</strong></div>
          </div></section>

        </>:<p className="character-loading">Loading character statistics…</p>}
        <p className="character-menu-hint">Press C to close · Attribute points are earned through leveling.</p>
      </aside>}
      {settingsOpen&&<aside className="settings-panel" aria-label="Game settings">
        <div className="settings-panel-header">
          <div><span className="eyebrow">CONFIGURATION</span><h2>Settings</h2></div>
          <button type="button" className="graphics-close" onClick={()=>setSettingsOpen(false)} aria-label="Close settings">×</button>
        </div>
        <nav className="settings-tabs" aria-label="Settings sections">
          <button type="button" className={settingsTab==='controls'?'active':''} onClick={()=>setSettingsTab('controls')}>Controls</button>
          <button type="button" className={settingsTab==='graphics'?'active':''} onClick={()=>setSettingsTab('graphics')}>Graphics</button>
          <button type="button" className={settingsTab==='display'?'active':''} onClick={()=>setSettingsTab('display')}>Display</button>
          <button type="button" className={settingsTab==='developer'?'active':''} onClick={()=>setSettingsTab('developer')}>Developer</button>
        </nav>
        {settingsTab==='controls'&&<div className="settings-section">
          <h3>DESKTOP CONTROL PROFILE</h3>
          <p className="settings-intro">Choose how you want to control the knight. Your selection is saved on this device.</p>
          <div className="control-profile-options">
            <button type="button" className={controlSettings.desktopProfile==='mouse-keyboard'?'selected':''} onClick={()=>updateControlSettings('desktopProfile','mouse-keyboard')} aria-pressed={controlSettings.desktopProfile==='mouse-keyboard'}>
              <strong>Mouse &amp; Keyboard</strong><small>Click to move. Mouse can also attack.</small>
              <span>MOVE · LEFT CLICK</span><span>SKILLS · Q W E R T</span>
            </button>
            <button type="button" className={controlSettings.desktopProfile==='keyboard-only'?'selected':''} onClick={()=>updateControlSettings('desktopProfile','keyboard-only')} aria-pressed={controlSettings.desktopProfile==='keyboard-only'}>
              <strong>Keyboard Only</strong><small>Play without needing a mouse.</small>
              <span>MOVE · W A S D</span><span>SKILLS · I O J K L</span>
            </button>
          </div>
          {controlSettings.desktopProfile==='mouse-keyboard'?<label className="settings-check-row">
            <span><strong>Left-click to attack</strong><small>Hold left-click on an enemy to repeat basic attacks. Ground clicks still move.</small></span>
            <input type="checkbox" checked={controlSettings.clickToAttack} onChange={event=>updateControlSettings('clickToAttack',event.target.checked)}/>
          </label>:<div className="settings-info-row"><strong>Basic attack</strong><span>SPACE or the on-screen attack button</span></div>}
          {controlSettings.desktopProfile==='mouse-keyboard'&&<div className="settings-info-row"><strong>Basic attack</strong><span>SPACE, the on-screen button, or left-click when enabled</span></div>}
          <label className="settings-check-row">
            <span><strong>Show debug monitor</strong><small>Display rendering, mouse, keyboard, skill and player-movement diagnostics in either game mode.</small></span>
            <input type="checkbox" checked={controlSettings.showDebugMonitor} onChange={event=>updateControlSettings('showDebugMonitor',event.target.checked)}/>
          </label>
          <div className="settings-info-row"><strong>Mobile</strong><span>Left joystick movement · on-screen skill and attack buttons</span></div>
          <p className="settings-footnote">The selected desktop profile does not remove touch controls. Mobile devices continue to use the touch interface.</p>
        </div>}
        {settingsTab==='graphics'&&<div className="settings-section">
          <h3>RENDERING &amp; QUALITY</h3>
          <div className="graphics-options">
            <label className="graphics-option"><span><strong>Render Scale</strong><small>Lower values improve performance.</small></span><output>{graphicsSettings.pixelRatio.toFixed(2)}×</output><input type="range" min="0.5" max="2" step="0.25" value={graphicsSettings.pixelRatio} onChange={event=>updateGraphics('pixelRatio',Number(event.target.value))}/></label>
            <label className="graphics-option graphics-check"><span><strong>Antialiasing</strong><small>Smoother edges; may cost performance.</small></span><input type="checkbox" checked={graphicsSettings.antialias} onChange={event=>updateGraphics('antialias',event.target.checked)}/></label>
            <label className="graphics-option graphics-check"><span><strong>Dynamic Shadows</strong><small>Disable to reduce GPU workload.</small></span><input type="checkbox" checked={graphicsSettings.shadows} onChange={event=>updateGraphics('shadows',event.target.checked)}/></label>
            <label className="graphics-option"><span><strong>Shadow Resolution</strong><small>Higher resolution costs more GPU memory.</small></span><select value={graphicsSettings.shadowMapSize} onChange={event=>updateGraphics('shadowMapSize',Number(event.target.value) as GraphicsSettings['shadowMapSize'])}><option value="512">512</option><option value="1024">1024</option><option value="2048">2048</option></select></label>
            <label className="graphics-option"><span><strong>Shadow Filtering</strong><small>Soft shadows are smoother but more expensive.</small></span><select value={graphicsSettings.shadowType} onChange={event=>updateGraphics('shadowType',event.target.value as GraphicsSettings['shadowType'])}><option value="basic">Basic</option><option value="pcf">PCF</option><option value="soft">Soft PCF</option></select></label>
            <label className="graphics-option"><span><strong>Tone Mapping</strong><small>Controls scene color response.</small></span><select value={graphicsSettings.toneMapping} onChange={event=>updateGraphics('toneMapping',event.target.value as GraphicsSettings['toneMapping'])}><option value="none">Off</option><option value="linear">Linear</option><option value="aces">ACES Filmic</option></select></label>
            <label className="graphics-option"><span><strong>Exposure</strong><small>Adjust overall scene brightness.</small></span><output>{graphicsSettings.exposure.toFixed(2)}</output><input type="range" min="0.5" max="2" step="0.05" value={graphicsSettings.exposure} onChange={event=>updateGraphics('exposure',Number(event.target.value))}/></label>
            <label className="graphics-option graphics-check"><span><strong>Distance Fog</strong><small>Atmospheric depth effect.</small></span><input type="checkbox" checked={graphicsSettings.fog} onChange={event=>updateGraphics('fog',event.target.checked)}/></label>
            <label className="graphics-option"><span><strong>Render Distance</strong><small>Fog distance and visual range.</small></span><output>{graphicsSettings.renderDistance}</output><input type="range" min="50" max="180" step="10" value={graphicsSettings.renderDistance} onChange={event=>updateGraphics('renderDistance',Number(event.target.value))}/></label>
          </div>
        </div>}
        {settingsTab==='display'&&<div className="settings-section">
          <h3>DISPLAY</h3>
          <div className="settings-action-row"><div><strong>Fullscreen</strong><small>Use the available browser fullscreen mode.</small></div><button type="button" onClick={toggleFullscreen}>{fullscreen?'EXIT FULLSCREEN':'ENTER FULLSCREEN'}</button></div>
          <div className="settings-action-row"><div><strong>Camera Zoom</strong><small>Restore the default camera distance.</small></div><button type="button" onClick={()=>sceneRef.current?.resetZoom()}>RESET ZOOM</button></div>
        </div>}
        {settingsTab==='developer'&&<div className="settings-section">
          <h3>DEVELOPER TOOLS</h3>
          <div className="settings-action-row"><div><strong>Developer Mode</strong><small>Enable camera inspection and free stat overrides.</small></div><button type="button" onClick={()=>setGameMode(current=>{const next=current==='developer'?'playing':'developer';sceneRef.current?.setDeveloperMode(next==='developer');return next;})}>{gameMode==='developer'?'EXIT DEVELOPER MODE':'ENTER DEVELOPER MODE'}</button></div>
          {gameMode==='developer'?<>
                      <section className="character-stat-section developer-stat-section">
                        <div className="developer-stat-heading"><h3>DEVELOPER STAT OVERRIDES</h3><button type="button" onClick={resetDeveloperStats}>RESET</button></div>
                        <p className="developer-stat-note">Free testing values · only editable in Developer Mode</p>
                        <div className="developer-stat-group"><strong>CORE ATTRIBUTES</strong>
                          <label><span>Power</span><input type="number" min="1" max="999" step="1" value={developerStatValues.power} onChange={event=>updateDeveloperStat('power',Number(event.target.value))}/></label>
                          <label><span>Toughness</span><input type="number" min="1" max="999" step="1" value={developerStatValues.toughness} onChange={event=>updateDeveloperStat('toughness',Number(event.target.value))}/></label>
                          <label><span>Agility</span><input type="number" min="1" max="999" step="1" value={developerStatValues.agility} onChange={event=>updateDeveloperStat('agility',Number(event.target.value))}/></label>
                        </div>
                        <div className="developer-stat-group"><strong>COMBAT & EQUIPMENT BONUSES</strong>
                          <label><span>Max Health Bonus</span><input type="number" min="0" max="100000" step="10" value={developerStatValues.maxHealth} onChange={event=>updateDeveloperStat('maxHealth',Number(event.target.value))}/></label>
                          <label><span>Armor Bonus</span><input type="number" min="0" max="10000" step="1" value={developerStatValues.armor} onChange={event=>updateDeveloperStat('armor',Number(event.target.value))}/></label>
                          <label><span>Attack Speed</span><input type="number" min="-75" max="500" step="5" value={developerStatValues.attackSpeed} onChange={event=>updateDeveloperStat('attackSpeed',Number(event.target.value))}/><i>%</i></label>
                          <label><span>Cooldown Reduction</span><input type="number" min="0" max="75" step="5" value={developerStatValues.cooldownReduction} onChange={event=>updateDeveloperStat('cooldownReduction',Number(event.target.value))}/><i>%</i></label>
                          <label><span>HP Regen</span><input type="number" min="0" max="1000" step="0.5" value={developerStatValues.hpRegen} onChange={event=>updateDeveloperStat('hpRegen',Number(event.target.value))}/></label>
                          <label><span>Move Speed</span><input type="number" min="-75" max="500" step="5" value={developerStatValues.moveSpeed} onChange={event=>updateDeveloperStat('moveSpeed',Number(event.target.value))}/><i>%</i></label>
                        </div>
                      </section>
          </>:<p className="settings-footnote">Enter Developer Mode to edit test stats.</p>}
        </div>}
      </aside>}
    </section>
    <footer className="bottombar">
      <div className="footer-mark"><span className="status-dot"/> {ready?'WORLD ONLINE':'LOADING'}</div>
      <div className="footer-center">INSTANCE GENERATED · EXPLORE THE REALM</div>
      <button className="realm-button" onClick={()=>setActiveRealm(null)}>RETURN TO GATE <span>↗</span></button>
    </footer>
  </main>;
}
