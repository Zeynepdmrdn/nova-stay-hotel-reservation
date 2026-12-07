import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import "./RoomWalk3D.css";

/*
 * NOVA STAY – Deluxe room spatial walkthrough (prototype).
 * These are REAL 3D coordinates and 3D objects; no image scaling or zoom trick.
 * The 4 waypoints are positions inside one continuous room.
 * This is a designed 3D prototype, NOT a photorealistic scan/360 camera capture.
 */
const EYE_LEVEL = 1.65;
// CC0 assets downloaded locally during installation (offline-ready after download).
const MODEL_ASSETS = [
  { id: 'modern_arm_chair_01', x: 2.12, z: -1.78, width: 1.23, yaw: -Math.PI / 2, hide: 'seat' },
  { id: 'modern_coffee_table_02', x: 2.19, z: -.18, width: .95, yaw: Math.PI / 2, hide: 'table' },
  { id: 'potted_plant_01', x: 3.32, z: 3.40, width: .88, yaw: .20, hide: 'plant' },
];

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const radians = (degrees) => (degrees * Math.PI) / 180;

function createRoom(THREE_NS = THREE) {
  const T = THREE_NS;
  const group = new T.Group();
  const palette = {
    limestone: 0xece3d3, warmer: 0xe0d1bb, white: 0xfff9ec,
    brass: 0xa98248, brassLight: 0xd3b67e, walnut: 0x553b2b,
    olive: 0x394f3b, sage: 0x8f9a7b, midnight: 0x1e2e27,
    textile: 0xd9cdb7, sky: 0xaad4e4, glass: 0xb3dbdf,
  };
  const mat = (color, roughness = 0.72, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const limestone = mat(palette.limestone, 0.95);
  const warmer = mat(palette.warmer, 0.88);
  const plasterWhite = mat(palette.white, 0.91);
  const brass = mat(palette.brass, 0.3, 0.77);
  const goldLight = mat(palette.brassLight, 0.3, 0.63);
  const walnut = mat(palette.walnut, 0.56);
  const olive = mat(palette.olive, 0.81);
  const sage = mat(palette.sage, 0.95);
  const fabric = mat(palette.textile, 0.99);
  const fabricBump = new T.TextureLoader().load('/room3d/textures/linen-bump.png');
  fabricBump.wrapS = fabricBump.wrapT = T.RepeatWrapping;
  fabricBump.repeat.set(2,2);
  const linen = new T.MeshStandardMaterial({color:0xe5ded1,roughness:.97,bumpMap:fabricBump,bumpScale:.035});
  const duvet = new T.MeshStandardMaterial({color:0xf6f1e8,roughness:.97,bumpMap:fabricBump,bumpScale:.027});
  const velour = new T.MeshStandardMaterial({color:0x3f6051,roughness:.88,bumpMap:fabricBump,bumpScale:.019});
  const paleLinen = mat(0xf4ecdd, 0.98);
  const black = mat(0x1e2520, 0.28, 0.34);
  const glass = new T.MeshPhysicalMaterial({ color: 0xc2e0e6, transparent: true, opacity: 0.32, roughness: 0.13, metalness: 0, depthWrite: false, side: T.DoubleSide });

  const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (w,h,d,m,x,y,z) => add(new T.BoxGeometry(w,h,d),m,x,y,z);
  const rounded = (w,h,d,r,m,x,y,z) => add(new RoundedBoxGeometry(w,h,d,5,r),m,x,y,z);
  const cylinder = (r1,r2,h,m,x,y,z,segments=24) => add(new T.CylinderGeometry(r1,r2,h,segments),m,x,y,z);
  const sphere = (r,m,x,y,z,sx=1,sy=1,sz=1) => { const mesh = add(new T.SphereGeometry(r,16,12),m,x,y,z); mesh.scale.set(sx,sy,sz); return mesh; };

  // Hand-drawn deterministic wood planks: crisp at normal navigation distance.
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 1024; woodCanvas.height = 1024;
  const c = woodCanvas.getContext('2d');
  c.fillStyle = '#ad8969'; c.fillRect(0,0,1024,1024);
  for(let i=0;i<18;i++) {
    const py=i*60; c.fillStyle= i%3===0?'#b89775': i%3===1?'#ae8968':'#a98261';
    c.fillRect(0,py,1024,58);
    c.strokeStyle='rgba(46,23,11,.2)';c.lineWidth=2;c.beginPath();c.moveTo(0,py);c.lineTo(1024,py);c.stroke();
    let seed=7345+i*97;
    for(let k=0;k<20;k++) {seed=(seed*1664525+1013904223)>>>0;const xx=seed%1024;
      c.strokeStyle=`rgba(79,44,22,${.045+(k%4)*.018})`;
      c.beginPath();c.moveTo(xx,py+7+(k%7)*6);c.bezierCurveTo(xx+37,py+2+(k%7)*6,xx+70,py+18+(k%7)*6,xx+130,py+7+(k%7)*6);c.stroke();
    }
    if(i%2===0) {c.beginPath();c.moveTo(512,py);c.lineTo(512,py+58);c.stroke();}
  }
  const woodMap=new T.CanvasTexture(woodCanvas); woodMap.colorSpace=T.SRGBColorSpace;
  woodMap.wrapS=T.RepeatWrapping;woodMap.wrapT=T.RepeatWrapping;woodMap.repeat.set(2.2,2.2);
  const floor=new T.Mesh(new T.PlaneGeometry(8.8,9.8),new T.MeshStandardMaterial({map:woodMap,roughness:0.72}));
  floor.rotation.x=-Math.PI/2; floor.receiveShadow=true;group.add(floor);
  box(8.8,.22,9.8,walnut,0,-.15,0);
  // Real walls + floor-to-ceiling picture window cutout on right.
  box(.22,3.42,9.8,limestone,-4.4,1.70,0);
  box(8.8,3.42,.22,limestone,0,1.70,-4.8);
  box(8.8,3.42,.22,limestone,0,1.70,4.8);
  box(.22,3.42,2.6,limestone,4.4,1.70,-3.65);
  box(.22,3.42,3.8,limestone,4.4,1.70,2.98);
  box(.22,.55,3.4,limestone,4.4,.275,-.6);
  box(.22,.43,3.4,limestone,4.4,3.19,-.6);
  box(8.8,.16,9.8,plasterWhite,0,3.48,0);
  // Baseboard, headboard wall and elegant bronze strips.
  box(8.48,.11,.055,plasterWhite,0,.09,-4.68);
  box(.04,.12,9.42,plasterWhite,-4.27,.09,0);
  box(5.35,2.78,.12,walnut,-1.52,1.42,-4.60);
  for(let i=0;i<10;i++) box(.019,2.76,.15,goldLight,-4.0+i*.54,1.42,-4.50);
  box(5.45,.052,.18,brass,-1.53,2.86,-4.49);
  box(5.45,.052,.18,brass,-1.53,.34,-4.49);

  // Right window: sky / treetops behind transparent glass.
  const vista=new T.MeshBasicMaterial({color:0x87bdd1,side:T.DoubleSide});
  box(.01,2.45,3.4,vista,4.6,1.76,-.6);
  const greenery=mat(0x658a76,1);
  for(let i=0;i<7;i++) sphere(.54+(i%3)*.13,greenery,4.57,.6+(i%3)*.26,-2.2+i*.57,1,1.08,1.3);
  box(.018,2.48,3.43,glass,4.37,1.77,-.6);
  for(let z of [-2.3,-.6,1.10]) box(.08,2.75,.05,brass,4.29,1.70,z);
  box(.075,.07,3.5,brass,4.3,2.97,-.6);
  box(.075,.07,3.5,brass,4.3,.55,-.6);
  // Curtains gather at window edges.
  for (let z of [-2.38,1.16]) {
    box(.32,2.78,.34,fabric,4.01,1.73,z);
    for (let i=0;i<5;i++) box(.06,2.76,.035,warmer,3.87,1.72,z-.13+i*.065);
  }

  // Premium king bed: softened textile geometry, 3D layered duvet and real fabric bump.
  // Geometry remains physically correct when walking around it (not a 2D billboard).
  const bedX=-1.20,bedZ=-1.78;
  rounded(3.18,.29,2.85,.12,walnut,bedX,.34,bedZ);
  rounded(3.02,.43,2.69,.17,linen,bedX,.63,bedZ);
  rounded(2.94,.25,2.51,.13,duvet,bedX,.89,bedZ+.17);
  // Folded sage throw at the foot of the bed with relaxed edges.
  rounded(2.96,.095,.84,.044,velour,bedX,1.045,bedZ+.94);
  for(const x of [bedX-.70,bedX+.70]) {
    const cushion=rounded(1.11,.24,.56,.11,duvet,x,1.12,bedZ-.77);
    cushion.rotation.y=x<bedX?-.055:.055;
    const backCushion=rounded(.97,.13,.44,.063,linen,x,1.27,bedZ-.9);
    backCushion.rotation.y=x<bedX?-.055:.055;
  }
  // Three upholstered curved headboard panels.
  rounded(3.45,1.24,.23,.095,velour,bedX,1.32,-3.73);
  for(const xx of [-2.26,-1.20,-.14]) box(.024,1.09,.032,brass,xx,1.32,-3.59);
  for(const xx of [-3.10,.72]) {
    rounded(.70,.49,.62,.055,walnut,xx,.50,-3.39);
    rounded(.74,.053,.66,.015,brass,xx,.79,-3.39);
    cylinder(.080,.080,.18,goldLight,xx,1.00,-3.39);
    cylinder(.19,.145,.29,duvet,xx,1.23,-3.39);
    const lamp=new T.PointLight(0xffd6a3,2.2,3.2,2);lamp.position.set(xx,1.33,-3.3);group.add(lamp);
  }
  // Layered area rug: top is a fine textile, not a solid colored block.
  rounded(3.65,.026,3.05,.012,linen,-1.17,.026,-.97);
  rounded(3.48,.025,2.89,.01,fabric,-1.17,.05,-.97);

  // Window-side lounge, coffee table, brass floor lamp.
  const fallback = {};
  const loungeStart = group.children.length;
  box(1.40,.26,1.0,olive,2.12,.50,-1.78);
  box(1.37,.73,.19,olive,2.12,.92,-2.23);
  for(const x of [1.44,2.8]) box(.16,.6,1.0,olive,x,.72,-1.8);
  box(1.06,.20,.68,fabric,2.12,.77,-1.72);
  fallback.seat = group.children.slice(loungeStart);
  const tableStart = group.children.length;
  cylinder(.43,.43,.08,walnut,2.19,.52,-.18);
  cylinder(.038,.038,.47,brass,2.19,.27,-.18);
  cylinder(.56,.52,.07,warmer,2.19,.05,-.18);
  cylinder(.10,.10,.07,paleLinen,2.25,.60,-.15);
  cylinder(.055,.055,.08,goldLight,2.25,.68,-.15);
  cylinder(.15,.15,.055,plasterWhite,2.02,.60,-.29);
  cylinder(.17,.17,.07,plasterWhite,2.02,.66,-.29);
  fallback.table = group.children.slice(tableStart);
  cylinder(.16,.16,.15,olive,3.45,.24,-3.18);
  cylinder(.035,.035,1.5,brass,3.45,1.03,-3.18);
  sphere(.27,paleLinen,3.45,1.85,-3.18,1.03,.7,1.03);

  // Credenza, art, TV, vase near entry.
  box(2.0,.69,.49,walnut,-2.70,.59,2.63);
  box(2.06,.06,.55,warmer,-2.70,.97,2.63);
  box(1.75,.99,.09,black,-2.7,1.82,2.79);
  box(1.85,1.09,.035,brass,-2.7,1.82,2.72);
  box(1.7,.94,.02,black,-2.7,1.82,2.69);
  cylinder(.15,.12,.31,plasterWhite,-1.98,1.16,2.64);
  for(let i=0;i<5;i++) sphere(.12,sage,-1.99+(i-2)*.10,1.44+(i%2)*.12,2.6+(i%3)*.04,.6,1.55,.65);
  // A large, calm abstract artwork on left wall.
  box(.12,1.2,1.78,brass,-4.24,1.99,-1.25);
  box(.126,1.10,1.66,paleLinen,-4.16,1.99,-1.25);
  for(let i=0;i<5;i++) box(.13,.085,.85,i%2===0?sage:goldLight,-4.08,1.59+i*.18,-1.3+(i-2)*.08);
  // Greenery plant in corner: distinct leaf volumes.
  const plantStart = group.children.length;
  cylinder(.32,.22,.54,warmer,3.32,.27,3.40);
  cylinder(.035,.044,1.26,walnut,3.32,1.16,3.4);
  for(let i=0;i<16;i++) {
    const a=i*2.399;const spread=.24+(i%4)*.1;
    sphere(.24,i%2?olive:sage,3.32+Math.cos(a)*spread,1.26+(i%6)*.16,3.4+Math.sin(a)*spread,1.05,.35,.7).rotation.y=a;
  }
  fallback.plant = group.children.slice(plantStart);
  // Recessed lights and sculptural ceiling trim.
  box(6.8,.035,7.8,warmer,0,3.365,0);
  box(6.54,.042,7.54,plasterWhite,0,3.34,0);
  for(const [x,z] of [[-2.9,3.2],[2.85,3.2],[-2.9,-3.1],[2.85,-3.1]]) {
    cylinder(.17,.17,.02,brass,x,3.305,z);
    const spotlight=new T.SpotLight(0xffe6b9,4.7,7,radians(51),.72,2);
    spotlight.position.set(x,3.23,z);spotlight.target.position.set(x,0,z);group.add(spotlight,spotlight.target);
  }
  // Tasteful ring chandelier close to the foreground, visible from various views.
  const ring=new T.Mesh(new T.TorusGeometry(.53,.018,9,52),goldLight);
  ring.position.set(.65,2.79,1.06);ring.rotation.x=Math.PI/2; group.add(ring);
  for(let i=0;i<3;i++) {
    const a=i*Math.PI*2/3;
    cylinder(.009,.009,.43,brass,.65+Math.cos(a)*.48,3.10,1.06+Math.sin(a)*.48);
  }
  const ringGlow=new T.PointLight(0xffedd0,4.0,6,2);ringGlow.position.set(.65,2.85,1.06);group.add(ringGlow);

  const ambient=new T.HemisphereLight(0xe8effa,0x80664d,1.52);group.add(ambient);
  const sun=new T.DirectionalLight(0xffe8c8,2.28);
  sun.position.set(5.7,7.9,-.5);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.camera.left=-9;sun.shadow.camera.right=9;
  sun.shadow.camera.top=9;sun.shadow.camera.bottom=-9;
  sun.shadow.camera.near=.5;sun.shadow.camera.far=24;
  sun.shadow.bias=-.00015;
  group.add(sun,sun.target);

  // The camera now moves anywhere in walkable floor space; no fixed waypoints.
  return {group, floor, woodMap, fallback};
}

// Walkable space is defined in world metres. Furniture has padded collision boxes
// so the camera cannot walk through the bed or tables.
const BARRIERS = [
  { x0: -3.02, x1: .64, z0: -3.47, z1: -.06 },   // king bed
  { x0: 1.06, x1: 3.19, z0: -2.58, z1: -.96 },    // lounge sofa
  { x0: 1.30, x1: 3.05, z0: -1.01, z1: .69 },     // coffee table
  { x0: -4.00, x1: -1.39, z0: 2.05, z1: 3.22 },   // TV/credenza
  { x0: 3.02, x1: 3.84, z0: 2.99, z1: 3.86 },     // plant
  { x0: 2.97, x1: 3.89, z0: -3.64, z1: -2.64 },   // lamp
];
const LIMIT = { x0: -4.02, x1: 4.02, z0: -4.36, z1: 4.36 };
const START = { x: .05, z: 3.55 };
const MOVE_SPEED = 2.05; // metres / second
const TOUCH_STEP = .29;  // each click is a small physical step, never zoom
const clampPosition = (x,z) =>
  x > LIMIT.x0 && x < LIMIT.x1 && z > LIMIT.z0 && z < LIMIT.z1 &&
  !BARRIERS.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

function ScreenArrow({ direction, children, label, onPress, onRelease, extraClass = '' }) {
  return (
    <button
      className={`nrw-pad-key ${extraClass}`}
      type="button"
      aria-label={label}
      onPointerDown={e=>{e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); onPress(direction);}}
      onPointerUp={()=>onRelease(direction)}
      onPointerCancel={()=>onRelease(direction)}
      onLostPointerCapture={()=>onRelease(direction)}
      onContextMenu={e=>e.preventDefault()}
    >{children}</button>
  );
}

// Load locally cached third-party CC0 glTF furniture (the installer downloads it).
// Each model is genuine textured geometry, not a photo rectangle.
function loadPremiumModels(group, fallback, onUpdate, cancelled) {
  const loader = new GLTFLoader();
  let successful = 0;
  for (const asset of MODEL_ASSETS) {
    const url = `/room3d/models/${asset.id}/${asset.id}_1k.gltf`;
    loader.load(url, (gltf) => {
      if (cancelled()) return;
      const model = gltf.scene;
      model.traverse((o) => {
        if (o.isMesh) {o.castShadow = true; o.receiveShadow = true;}
      });
      // Keep imported authoring origin irrelevant; normalize uniformly in metres.
      const raw = new THREE.Box3().setFromObject(model);
      const dim = new THREE.Vector3(); raw.getSize(dim);
      if (!dim.x || !dim.y || !dim.z) return;
      const mult = asset.width / Math.max(dim.x, dim.z);
      if (!Number.isFinite(mult) || mult <= 0) return;
      model.scale.multiplyScalar(mult);
      // Place on the floor based on transformed model bounds.
      const bounds = new THREE.Box3().setFromObject(model);
      const center = new THREE.Vector3();bounds.getCenter(center);
      model.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z));
      const wrapper = new THREE.Group();
      wrapper.position.set(asset.x,0,asset.z);wrapper.rotation.y = asset.yaw;
      wrapper.add(model); group.add(wrapper);
      for (const mesh of fallback[asset.hide] || []) mesh.visible=false;
      successful += 1; onUpdate(successful);
    }, undefined, (err) => {
      // 404 when assets weren't downloaded: preserve original simple prop,
      // never break hotel navigation or the rest of the scene.
      console.warn(`NOVA STAY premium model missing: ${asset.id}`,err);
    });
  }
}

export default function RoomWalk3D({ room, onBack, onChoose }) {
  const mount=useRef(null);
  const engine=useRef(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [metres,setMetres]=useState(0);
  const [locationName,setLocationName]=useState('Giriş');
  const [realModelCount,setRealModelCount]=useState(0);

  useEffect(()=>{
    const root=mount.current;
    if(!root)return undefined;
    let renderer,observer,frame,scene,camera,group,canvas;
    const remove=[];
    try {
      scene=new THREE.Scene();
      scene.background=new THREE.Color(0xd1c5b5);
      camera=new THREE.PerspectiveCamera(69,1,.055,65);
      const created=createRoom();
      group=created.group;
      scene.add(group);
      let modelLoadStopped=false;
      loadPremiumModels(group, created.fallback, setRealModelCount, () => modelLoadStopped);
      remove.push(() => { modelLoadStopped=true; });
      renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.06;
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));
      renderer.setSize(root.clientWidth||900,root.clientHeight||500,false);
      canvas=renderer.domElement;
      canvas.setAttribute('aria-label','Deluxe odada serbest yürüyüş. Fareyle etrafınıza bakın, oklarla ilerleyin.');
      canvas.tabIndex=0;
      root.appendChild(canvas);

      camera.position.set(START.x,EYE_LEVEL,START.z);
      let yaw=-.12,pitch=-.08,dragging=false,downX=0,downY=0,lastX=0,lastY=0,dragged=false;
      let travelled=0,lastHud=0;
      const held=new Map();
      const keys=new Set();
      let clickedDestination=null;
      const look=()=>{
        const v=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
        camera.lookAt(camera.position.clone().add(v));
      };
      const moveBy=(forward,side,amount)=>{
        // Movement is relative to where you are LOOKING, not a photo enlargement.
        const vx=Math.sin(yaw)*forward+Math.cos(yaw)*side;
        const vz=-Math.cos(yaw)*forward+Math.sin(yaw)*side;
        const n=Math.hypot(vx,vz);
        if(n<.01)return 0;
        const dx=vx/n*amount,dz=vz/n*amount;
        const oldX=camera.position.x,oldZ=camera.position.z;
        // Independent axes allow sliding along beds and walls.
        if(clampPosition(oldX+dx,oldZ))camera.position.x=oldX+dx;
        if(clampPosition(camera.position.x,oldZ+dz))camera.position.z=oldZ+dz;
        const moved=Math.hypot(camera.position.x-oldX,camera.position.z-oldZ);
        travelled+=moved;
        return moved;
      };
      const movementVector=(direction)=>({forward:direction==='forward'?1:direction==='back'?-1:0,side:direction==='left'?-1:direction==='right'?1:0});
      const press=(direction,down)=>{
        if(!down){held.delete(direction);return;}
        clickedDestination=null;
        if(held.has(direction))return;
        // A quick tap still takes one visible step; holding continues to walk.
        const v=movementVector(direction);
        moveBy(v.forward,v.side,TOUCH_STEP);
        held.set(direction,performance.now()+190);
      };
      const pointerDown=e=>{
        if(e.button!==undefined&&e.button!==0)return;
        dragging=true;dragged=false;
        downX=lastX=e.clientX;downY=lastY=e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
      };
      const pointerMove=e=>{
        if(!dragging)return;
        const dx=e.clientX-lastX,dy=e.clientY-lastY;
        lastX=e.clientX;lastY=e.clientY;
        if(Math.hypot(e.clientX-downX,e.clientY-downY)>5)dragged=true;
        if(dragged){yaw-=dx*.0042;pitch=clamp(pitch-dy*.0035,-1.14,1.14);look();clickedDestination=null;}
      };
      const pointerUp=e=>{
        if(!dragging)return;
        dragging=false;
        if(dragged)return;
        // Clicking visible floor chooses a REAL destination. Camera travels there,
        // and cannot cut through furniture. User can alternatively use arrows.
        const rect=canvas.getBoundingClientRect();
        if(rect.width<1||rect.height<1)return;
        const p=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
        const ray=new THREE.Raycaster();ray.setFromCamera(p,camera);
        const hit=ray.intersectObject(created.floor,false)[0];
        if(hit && clampPosition(hit.point.x,hit.point.z)){
          const dest=hit.point.clone();
          clickedDestination={x:dest.x,z:dest.z};
        }
      };
      const keyDown=e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const node=document.activeElement;
        if(node?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(node?.tagName))return;
        const key=e.key.toLowerCase();
        if(['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright','q','e'].includes(key)){
          e.preventDefault();clickedDestination=null;keys.add(key);
        }
      };
      const keyUp=e=>keys.delete(e.key.toLowerCase());
      const loseFocus=()=>{keys.clear();held.clear();};
      canvas.addEventListener('pointerdown',pointerDown);
      canvas.addEventListener('pointermove',pointerMove);
      canvas.addEventListener('pointerup',pointerUp);
      canvas.addEventListener('pointercancel',pointerUp);
      window.addEventListener('keydown',keyDown);
      window.addEventListener('keyup',keyUp);
      window.addEventListener('blur',loseFocus);
      remove.push(()=>{
        canvas.removeEventListener('pointerdown',pointerDown);
        canvas.removeEventListener('pointermove',pointerMove);
        canvas.removeEventListener('pointerup',pointerUp);
        canvas.removeEventListener('pointercancel',pointerUp);
        window.removeEventListener('keydown',keyDown);
        window.removeEventListener('keyup',keyUp);
        window.removeEventListener('blur',loseFocus);
      });
      observer=new ResizeObserver(()=>{
        const w=root.clientWidth||900,h=root.clientHeight||500;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      });observer.observe(root);
      let last=performance.now();
      function draw(time){
        frame=window.requestAnimationFrame(draw);
        const now=time||performance.now();
        const dt=Math.max(0,Math.min((now-last)/1000,.05));last=now;
        const keyF=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0);
        const keyS=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);
        let f=keyF,s=keyS;
        for(const [direction,after] of held){
          if(now<after)continue;
          const v=movementVector(direction);
          f+=v.forward;s+=v.side;
        }
        if(keys.has('q'))yaw-=dt*1.30;
        if(keys.has('e'))yaw+=dt*1.30;
        const moved=moveBy(f,s,MOVE_SPEED*dt);
        if(clickedDestination && !f && !s){
          const dx=clickedDestination.x-camera.position.x;
          const dz=clickedDestination.z-camera.position.z;
          const len=Math.hypot(dx,dz);
          if(len<.15){clickedDestination=null;}
          else {
            // Walk toward the chosen point in short physical increments.
            const px=camera.position.x,pz=camera.position.z;
            const step=Math.min(len,MOVE_SPEED*dt);
            const xx=px+dx/len*step,zz=pz+dz/len*step;
            if(clampPosition(xx,pz))camera.position.x=xx;
            if(clampPosition(camera.position.x,zz))camera.position.z=zz;
            const gain=Math.hypot(camera.position.x-px,camera.position.z-pz);
            travelled+=gain;
            if(gain<.0004)clickedDestination=null;
            else yaw += Math.atan2(Math.sin(Math.atan2(dx,-dz)-yaw),Math.cos(Math.atan2(dx,-dz)-yaw)) * Math.min(1,dt*6);
          }
        }
        if(moved>0 || f||s)camera.position.y=EYE_LEVEL+Math.sin(travelled*13)*.014;
        else camera.position.y+=(EYE_LEVEL-camera.position.y)*Math.min(1,dt*8);
        look();
        if(now-lastHud>230){
          lastHud=now;
          setMetres(Math.floor(travelled*10)/10);
          const z=camera.position.z,x=camera.position.x;
          setLocationName(z>2.25?'Giriş':x>1.0&&z<.5?'Pencere ve oturma alanı':z<.6?'Yatak yanı':'Odanın içi');
        }
        renderer.render(scene,camera);
      }
      look();draw(performance.now());
      engine.current={press,reset:()=>{
        camera.position.set(START.x,EYE_LEVEL,START.z);
        yaw=-.12;pitch=-.08;clickedDestination=null;
        held.clear();keys.clear();look();
      }};
      setLoading(false);
      return ()=>{
        window.cancelAnimationFrame(frame);
        observer?.disconnect();remove.forEach(fn=>fn());engine.current=null;
        const geometries=new Set(),materials=new Set(),textures=new Set();
        group?.traverse(obj=>{
          if(!obj.isMesh)return;
          geometries.add(obj.geometry);
          for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])materials.add(mat);
        });
        for(const mat of materials){for(const key of ['map','bumpMap','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap'])if(mat[key])textures.add(mat[key]);mat.dispose();}
        for(const tex of textures)tex.dispose();
        for(const geo of geometries)geo.dispose();
        renderer?.dispose();renderer?.forceContextLoss?.();
        if(canvas?.parentNode===root)root.removeChild(canvas);
      };
    }catch(err){
      console.error('NOVA STAY serbest gezi:',err);
      setError('3B sahne açılamadı. Tarayıcıda WebGL/donanım hızlandırmasını kontrol edin.');
      setLoading(false);
      if(renderer){renderer.dispose();renderer.domElement.remove();}
      return undefined;
    }
  },[]);
  const press=(direction)=>engine.current?.press(direction,true);
  const release=(direction)=>engine.current?.press(direction,false);
  return (
    <section className="nrw" aria-label="Deluxe oda içinde serbest üç boyutlu gezi">
      <div className="nrw-heading">
        <div>
          <span className="nrw-eyebrow">NOVA STAY · DELUXE · SERBEST GEZİ</span>
          <h2>Odanın İçinde Yürüyün.</h2>
          <p>W / A / S / D ile yürüyün; fareyi sürükleyerek bakın. Telefondaysanız ekrandaki yön tuşlarını kullanın.</p>
        </div>
        <button type="button" className="nrw-quit" onClick={onBack}>← Oda kapılarına dön</button>
      </div>
      <div className="nrw-screen">
        <div ref={mount} className="nrw-canvas" tabIndex={-1}/>
        {loading&&!error&&<div className="nrw-loading">Deluxe oda ve mobilyalar hazırlanıyor…</div>}
        {error&&<div className="nrw-error" role="alert">{error}</div>}
        {!error&&<div className="nrw-viewport-top"><span>✦ NOVA STAY</span><span>3B SERBEST GEZİ · PBR DELUXE</span></div>}
        {!error&&<div className="nrw-hint"><span className="nrw-hint-icon">✥</span><span>Fareyle etrafına bak<br/>Yön oklarıyla odanın içinde yürü</span></div>}
        {!error&&<div className="nrw-walk-pad" role="group" aria-label="Oda içinde yürüme kontrolü">
          <ScreenArrow direction="forward" extraClass="nrw-pad-up" label="İleri yürü" onPress={press} onRelease={release}>↑</ScreenArrow>
          <ScreenArrow direction="left" extraClass="nrw-pad-left" label="Sola yürü" onPress={press} onRelease={release}>←</ScreenArrow>
          <ScreenArrow direction="back" extraClass="nrw-pad-down" label="Geri yürü" onPress={press} onRelease={release}>↓</ScreenArrow>
          <ScreenArrow direction="right" extraClass="nrw-pad-right" label="Sağa yürü" onPress={press} onRelease={release}>→</ScreenArrow>
        </div>}
        {!error&&<div className="nrw-viewpoint-label"><span className="nrw-dot"/><span>{locationName}</span><small>{metres.toFixed(1)} m yürüdünüz · {realModelCount}/3 gerçek model</small></div>}
      </div>
      <div className="nrw-free-controls">
        <span><strong>Serbest yürüyüş:</strong> W/A/S/D veya yön tuşları · Q/E bakış yönü · Fare/parmakla bakış · Zemine tıklayarak ilerle</span>
        <button type="button" onClick={()=>engine.current?.reset()} disabled={!!error}>↺ Girişe dön</button>
      </div>
      <div className="nrw-footer">
        <p><strong>Deluxe Oda · Gezilebilir 3B prototip</strong><span>Serbest yürüyüş korunur; gerçek 3B mobilya modelleri yüklendikçe sahnede görünür. Bu, fotoğraftan oluşturulmuş bir oda taraması değildir.</span></p>
        <button type="button" className="nrw-choose" onClick={onChoose}>Bu Odayı Seç →</button>
      </div>
    </section>
  );
}
