import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import "./RoomWalk3D.css";

/*
 * NOVA STAY 44 — Standard & Suite.
 * Two DISTINCT 3D spaces; one reusable movement / collision engine.
 * No hotel-room photo planes, no image-scale zoom, no new booking endpoints.
 * Existing Deluxe 43 remains unchanged.
 */
const EYE_HEIGHT = 1.65;
const BODY_RADIUS = 0.24;
const SPEED = 2.0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const configurations = {
  standard: {
    name: "STANDARD", title: "Standard Oda", tagline: "Sade, sıcak ve konforlu bir oda.",
    width: 7.2, depth: 8.2, ceiling: 3.35,
    start: [-0.9, 3.35],
    barriers: [
      [0.12, 3.25, -1.98, 1.06],     // queen bed
      [-3.35, -1.58, -2.82, -1.13],  // chair
      [-3.42, -2.80, -0.25, 2.05],  // console
      [-3.40, -2.68, -3.62, -2.74], // plant
    ],
  },
  suite: {
    name: "SUITE", title: "Suite Oda", tagline: "Ayrı oturma bölümü ve yatak odası arasında gezin.",
    width: 11.4, depth: 13.2, ceiling: 3.5,
    start: [0.05, 5.38],
    barriers: [
      [-5.48, -1.25, -0.48, -0.26], // partition left
      [1.42, 5.48, -0.48, -0.26],  // partition right
      [-4.42, -2.16, 1.12, 4.00], // living sofa
      [-1.43, 0.18, 2.05, 3.55],  // coffee table
      [1.36, 2.76, 1.44, 3.02],   // armchair
      [1.88, 5.24, -4.75, -1.40], // king bed
      [4.42, 5.42, 2.0, 4.58],    // console
      [-5.25, -4.24, -5.82, -4.69], // plant
    ],
  },
};

function makeRoom(spec, kind) {
  const group = new THREE.Group();
  const fallback = {};
  const txLoader = new THREE.TextureLoader();
  const tx = (file, rx = 1, ry = 1, srgb = true) => {
    const tex = txLoader.load(`/room3d/textures/${file}`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const simple = (c, rough = .7, metal = 0) => new THREE.MeshStandardMaterial({color: c, roughness: rough, metalness: metal});
  const ivory = simple(0xf5eee4, .92);
  const white = simple(0xfffaf1, .94);
  const brass = simple(0xa77c45, .38, .68);
  const bronze = simple(0x45372e, .36, .6);
  const velvet = new THREE.MeshStandardMaterial({ map: tx("olive-velvet.jpg", 2, 2), roughness: .88 });
  const plaster = new THREE.MeshStandardMaterial({ map: tx("plaster.jpg", 3, 2), roughness: .96 });
  const walnut = new THREE.MeshStandardMaterial({ map: tx("walnut-panels.jpg", 2, 2), bumpMap: tx("walnut-panels-height.jpg", 2, 2, false), bumpScale: .008, roughness: .52 });
  const linen = new THREE.MeshStandardMaterial({ map: tx("linen-cream.jpg", 2, 2), bumpMap: tx("fabric-height.jpg", 2, 2, false), bumpScale: .012, roughness: .95 });
  const wool = new THREE.MeshStandardMaterial({ map: tx("rug-weave-color.jpg", 2, 2), bumpMap: tx("rug-weave-height.jpg", 2, 2, false), bumpScale: .01, roughness: .97 });
  const brightStone = new THREE.MeshStandardMaterial({ map: tx("limestone-floor-color.jpg", 2.5, 3), normalMap: tx("limestone-floor-normal.jpg", 2.5, 3, false), normalScale: new THREE.Vector2(.24, .24), roughnessMap: tx("limestone-floor-roughness.jpg", 2.5, 3, false), roughness: 1 });
  const oak = new THREE.MeshStandardMaterial({ map: tx("oak-floor.jpg", 2.3, 3), bumpMap: tx("oak-floor-height.jpg", 2.3, 3, false), bumpScale: .006, roughness: .69 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xdde9e8, transparent: true, opacity: .12, roughness: .09, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  const tvMat = new THREE.MeshPhysicalMaterial({ color: 0x111816, metalness: .05, roughness: .22, clearcoat: .65 });
  const m = (geo, mat, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, mat, x, y, z, p = group) => m(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p);
  const rounded = (w, h, d, r, mat, x, y, z, p = group) => m(new RoundedBoxGeometry(w, h, d, 6, r), mat, x, y, z, p);
  const cylinder = (r1, r2, h, mat, x, y, z, p = group) => m(new THREE.CylinderGeometry(r1, r2, h, 32), mat, x, y, z, p);
  const cushion = (x, y, z, width, height, depth, mat, p = group) => {
    const obj = m(new THREE.SphereGeometry(1, 28, 20), mat, x, y, z, p);
    obj.scale.set(width / 2, height / 2, depth / 2);
    return obj;
  };
  const {width: W, depth: D, ceiling: H} = spec;
  const back = -D / 2;
  const side = W / 2;
  const floor = m(new THREE.PlaneGeometry(W, D), kind === "suite" ? brightStone : oak, 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  box(W, .21, D, ivory, 0, -.13, 0);
  box(.18, H, D, plaster, -side, H / 2, 0);
  box(.18, H, D, plaster, side, H / 2, 0);
  box(W, H, .18, plaster, 0, H / 2, D / 2);

  // Real window/door frame geometry, glass and exterior balcony depth.
  const windowW = kind === "suite" ? 4.9 : 3.55;
  const wallPart = (W - windowW) / 2;
  box(wallPart, H, .18, plaster, -(windowW + wallPart) / 2, H / 2, back);
  box(wallPart, H, .18, plaster, (windowW + wallPart) / 2, H / 2, back);
  box(windowW, .40, .18, plaster, 0, H - .20, back);
  box(windowW, .30, .18, plaster, 0, .15, back);
  const vista = new THREE.MeshBasicMaterial({ map: tx("balcony-vista.jpg"), side: THREE.DoubleSide });
  const scenery = box(windowW + .25, 2.74, .03, vista, 0, 1.67, back - 1.72);
  scenery.castShadow = false;
  const glazing = box(windowW - .10, H - .60, .015, glass, 0, H / 2, back + .08);
  glazing.castShadow = false;
  for (const x of [-windowW/2, 0, windowW/2]) box(.052, H - .46, .11, bronze, x, H/2, back+.12);
  for (const y of [.34, H-.23]) box(windowW, .048, .12, bronze, 0, y, back+.12);
  box(windowW + .3, .17, 1.35, brightStone, 0, -.08, back - .73);
  for(const x of [-windowW/2+.13, windowW/2-.13]){
    box(.045, 1.09, .045, bronze, x, .53, back - 1.40);
  }
  box(windowW, .06, .06, bronze, 0, 1.08, back-1.40);
  for (const z of [back-.50, back-.92]) box(windowW, .035, .035, bronze, 0, .66, z);
  // Cream curtains: pleated mesh, not billboard photography.
  for(const baseX of [-windowW/2+.29, windowW/2-.29]){
    const g = new THREE.PlaneGeometry(.72, H-.68, 24, 32);
    const ps = g.attributes.position;
    for(let i=0;i<ps.count;i++) {
      const xx=ps.getX(i), yy=ps.getY(i);
      ps.setZ(i, .06 * Math.sin(xx * 31) * (.65 + .2 * yy));
    }
    g.computeVertexNormals();
    const curtain=m(g, linen.clone(), baseX, H/2, back+.31);
    curtain.material.side=THREE.DoubleSide;
  }
  box(W, .12, D, white, 0, H + .02, 0);
  const cove = new THREE.MeshBasicMaterial({color: 0xf1cc99});
  for(const x of [-side+.40, side-.40]) box(.032, .035, D-.85, cove, x, H-.11, 0);
  for(const z of [-D/2+.5, D/2-.5]) box(W-.85, .035, .03, cove, 0, H-.11, z);
  for(const [x,z] of [[-side+.8,2.2],[side-.8,2.2],[-side+.8,-2.2],[side-.8,-2.2]]){
    cylinder(.12,.12,.022,brass,x,H-.08,z);
    const l=new THREE.SpotLight(0xffddbb,1.3,7,Math.PI/3,.86,1.7);
    l.position.set(x,H-.11,z);l.target.position.set(x,0,z);group.add(l,l.target);
  }
  group.add(new THREE.HemisphereLight(0xe5ecff,0x9d8068,.92));
  group.add(new THREE.AmbientLight(0xffead9,.24));
  const sun=new THREE.DirectionalLight(0xffefd6,2.45);
  sun.position.set(-2.7,8.5,back-4);
  sun.target.position.set(0,0,0);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-12;sun.shadow.camera.right=12;
  sun.shadow.camera.top=12;sun.shadow.camera.bottom=-12;
  sun.shadow.camera.near=.5;sun.shadow.camera.far=35;
  sun.shadow.normalBias=.018;
  group.add(sun,sun.target);

  function createBed(x,z,king=false) {
    const root = new THREE.Group();
    root.position.set(x,0,z);root.rotation.y=-Math.PI/2;group.add(root);
    const w=king?2.22:1.77, d=king?2.53:2.15;
    rounded(w+.09,.23,d+.12,.075,walnut,0,.28,0,root);
    rounded(w,.29,d,.08,linen,0,.50,0,root);
    rounded(w-.02,.20,d-.06,.07,white,0,.68,0,root);
    // Spatial cloth mesh with subtle, physically visible folds.
    const cover=new THREE.PlaneGeometry(w+.015,d*.74,34,38);
    cover.rotateX(-Math.PI/2);
    const a=cover.attributes.position;
    for(let i=0;i<a.count;i++){
      const xx=a.getX(i),zz=a.getZ(i);
      const r=Math.sin(xx*8+zz*14)*.014+Math.sin(zz*23)*.009;
      a.setY(i,.79+r);
    }
    cover.computeVertexNormals();
    const duvet=m(cover,linen,0,0,.24,root);duvet.material.side=THREE.DoubleSide;
    rounded(w+.02,.12,.48,.045,velvet,0,.78,d/2-.3,root);
    for(const xx of [-w*.24,w*.24]){
      cushion(xx,.96,-d*.29,w*.40,.23,.43,white,root);
      cushion(xx,1.03,-d*.47,w*.35,.22,.25,velvet,root);
    }
    // Headboard in actual 3D, wood and upholstering.
    rounded(w+.18,1.40,.20,.065,velvet,0,1.17,-d/2-.18,root);
    for(const px of [-w*.35,0,w*.35]) box(.022,1.22,.022,brass,px,1.19,-d/2-.07,root);
    return root;
  }
  function bedside(x,z) {
    rounded(.67,.46,.54,.05,walnut,x,.45,z);
    box(.68,.035,.58,brightStone,x,.70,z);
    cylinder(.07,.08,.16,brass,x,.80,z);
    cylinder(.15,.11,.25,linen,x,.99,z);
    const light=new THREE.PointLight(0xffd9b7,1.1,3.1,2);light.position.set(x,1.02,z);group.add(light);
  }
  function consoleUnit(x,z,length=2.15) {
    rounded(.48,.66,length,.04,walnut,x,.39,z);
    rounded(.55,.04,length+.06,.02,brightStone,x,.77,z);
    const screen=rounded(.055,1.04,length*.70,.02,tvMat,x+(x<0?.42:-.42),1.60,z);
    screen.castShadow=false;
  }
  function indoorPlant(x,z) {
    const before = group.children.length;
    cylinder(.27,.22,.44,brightStone,x,.23,z);
    cylinder(.035,.04,.88,walnut,x,.82,z);
    for(let i=0;i<13;i++){
      const angle=i*2.38;
      cushion(x+Math.cos(angle)*(.17+i%3*.05),1.08+(i%4)*.14,z+Math.sin(angle)*(.17+i%3*.05),.45,.17,.31,i%3===0?velvet:simple(0x819070,.94));
    }
    return group.children.slice(before);
  }
  function chair(x,z) {
    const before = group.children.length;
    rounded(1.09,.25,1.05,.09,walnut,x,.34,z);
    rounded(1.08,.24,1.03,.10,linen,x,.63,z);
    rounded(1.08,.65,.21,.065,linen,x,.88,z-.45);
    cushion(x,.81,z-.33,.63,.28,.38,velvet);
    return group.children.slice(before);
  }
  function coffee(x,z) {
    const before=group.children.length;
    cylinder(.41,.41,.07,brightStone,x,.49,z);
    cylinder(.035,.035,.45,brass,x,.24,z);
    cylinder(.29,.29,.04,brass,x,.04,z);
    return group.children.slice(before);
  }

  const assets = [];
  if(kind === "standard"){
    // Compact queen bedroom, bright oak and a small reading corner.
    box(.07,2.74,3.15,oak,side-.16,1.57,-.55);
    createBed(1.52,-.60,false);
    for (const z of [-2.03,1.09]) bedside(3.02,z);
    rounded(1.75,.015,2.38,.005,wool,-.04,.016,-.60).castShadow=false;
    consoleUnit(-3.11,.52,2.02);
    fallback.chair=chair(-2.38,-1.82);
    fallback.plant=indoorPlant(-2.98,-3.16);
    assets.push({ id:"modern_arm_chair_01",x:-2.38,z:-1.82,width:1.0,yaw:Math.PI,hide:"chair" });
    assets.push({ id:"potted_plant_01",x:-2.98,z:-3.16,width:.72,yaw:.32,hide:"plant" });
    // Understated linen artwork and pale wooden night accent.
    rounded(.06,1.08,1.35,.02,linen,side-.15,1.95,2.36);
    box(.066,.92,.03,brass,side-.20,1.95,2.36);
  } else {
    // Suite is architecturally distinct: a lounge and a bedroom separated
    // by a REAL dividing wall with a 2.67-metre walk-through opening.
    const doorwayZ=-.37;
    const openingL=-1.25,openingR=1.42;
    box(4.43,H,.18,plaster,-(side-4.43/2),H/2,doorwayZ);
    box(4.28,H,.18,plaster,(side-4.28/2),H/2,doorwayZ);
    box(openingR-openingL,.25,.20,walnut,(openingL+openingR)/2,H-.13,doorwayZ);
    box(.055,H,.23,brass,openingL,H/2,doorwayZ);
    box(.055,H,.23,brass,openingR,H/2,doorwayZ);
    // King bed in sleeping zone, far from the lounge.
    box(.075,2.8,4.45,walnut,side-.16,1.55,-3.22);
    createBed(3.38,-3.12,true);
    for(const z of [-4.90,-1.40]) bedside(4.97,z);
    rounded(3.75,.02,3.62,.007,wool,2.08,.016,-3.09).castShadow=false;
    // Living zone: substantial lounge sofa, separate table, floor lamp, media wall.
    rounded(1.42,.23,2.70,.09,walnut,-3.29,.32,2.60);
    rounded(1.43,.29,2.68,.09,linen,-3.29,.61,2.60);
    rounded(.22,.78,2.72,.08,velvet,-4.06,.94,2.60);
    for(const z of [1.68,2.61,3.53]) cushion(-3.40,.84,z,.86,.38,.78,linen);
    rounded(3.45,.02,3.42,.01,wool,-.54,.018,2.78).castShadow=false;
    fallback.table=coffee(-.58,2.73);
    fallback.chair=chair(2.03,2.31);
    fallback.plant=indoorPlant(-4.72,-5.31);
    consoleUnit(4.94,3.20,2.23);
    assets.push({id:"modern_coffee_table_02",x:-.58,z:2.73,width:1.0,yaw:.15,hide:"table"});
    assets.push({id:"modern_arm_chair_01",x:2.03,z:2.31,width:1.08,yaw:-Math.PI/2,hide:"chair"});
    assets.push({id:"potted_plant_01",x:-4.72,z:-5.31,width:.80,yaw:.15,hide:"plant"});
    // Warm vertical wall sconces on the suite's interior partition.
    for(const x of [-3.0,3.0]){
      box(.045,.70,.06,brass,x,1.88,doorwayZ+.13);
      const l=new THREE.PointLight(0xffe8c5,.85,3.8,2);l.position.set(x,1.9,doorwayZ+.40);group.add(l);
    }
  }
  return {group,floor,assets,fallback};
}

function canStand(x,z,spec){
  const {width: W,depth: D,barriers} = spec;
  if(Math.abs(x)>W/2-.20-BODY_RADIUS || Math.abs(z)>D/2-.20-BODY_RADIUS) return false;
  return !barriers.some(([x0,x1,z0,z1])=>{
    const nx=clamp(x,x0,x1),nz=clamp(z,z0,z1);
    return (nx-x)**2+(nz-z)**2 < BODY_RADIUS**2;
  });
}

function Arrow({direction, label, children, onPress, onRelease, extraClass=""}) {
  return <button type="button" className={`nrw-pad-key ${extraClass}`} aria-label={label}
    onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);onPress(direction);}}
    onPointerUp={()=>onRelease(direction)} onPointerCancel={()=>onRelease(direction)}
    onLostPointerCapture={()=>onRelease(direction)} onContextMenu={e=>e.preventDefault()}>{children}</button>;
}

function loadFurniture(room, onCount, cancelled){
  const loader=new GLTFLoader();
  let count=0;
  for(const a of room.assets){
    loader.load(`/room3d/models/${a.id}/${a.id}_1k.gltf`,gltf=>{
      if(cancelled())return;
      const mesh=gltf.scene;
      mesh.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      const bounds=new THREE.Box3().setFromObject(mesh);
      const d=new THREE.Vector3();bounds.getSize(d);
      if(!d.x||!d.z||!d.y)return;
      const scale=a.width/Math.max(d.x,d.z);
      if(!Number.isFinite(scale)||scale<=0)return;
      mesh.scale.multiplyScalar(scale);
      const fit=new THREE.Box3().setFromObject(mesh);
      const center=new THREE.Vector3();fit.getCenter(center);
      mesh.position.sub(new THREE.Vector3(center.x,fit.min.y,center.z));
      const parent=new THREE.Group();
      parent.position.set(a.x,0,a.z);parent.rotation.y=a.yaw;parent.add(mesh);
      room.group.add(parent);
      for(const fallback of room.fallback[a.hide]||[])fallback.visible=false;
      count++;onCount(count);
    },undefined,()=>{
      // Keep fallback geometry; the room stays functional offline.
    });
  }
}

export default function RoomWalkOther3D({room,onBack,onChoose,variant="standard"}) {
  const kind=variant==="suite"?"suite":"standard";
  const spec=configurations[kind];
  const rootRef=useRef(null);
  const engineRef=useRef(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [metres,setMetres]=useState(0);
  const [loaded,setLoaded]=useState(0);
  const [positionName,setPositionName]=useState("Giriş");
  useEffect(()=>{
    const root=rootRef.current;
    if(!root)return undefined;
    let renderer,scene,camera,created,canvas,observer,frame,environment,pmrem,env,stopped=false;
    const disposers=[];
    setLoading(true);setError("");setLoaded(0);setMetres(0);
    try {
      renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,window.innerWidth<750?1.35:1.65));
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure=1.0;
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      scene=new THREE.Scene();scene.background=new THREE.Color(0xe3d9cd);
      created=makeRoom(spec,kind);scene.add(created.group);
      pmrem=new THREE.PMREMGenerator(renderer);
      environment=new RoomEnvironment();
      env=pmrem.fromScene(environment,.045);
      scene.environment=env.texture;scene.environmentIntensity=.60;
      pmrem.dispose();pmrem=null;
      environment.dispose();environment=null;
      camera=new THREE.PerspectiveCamera(63,1,.06,80);
      camera.position.set(spec.start[0],EYE_HEIGHT,spec.start[1]);
      canvas=renderer.domElement;
      canvas.tabIndex=0;
      canvas.setAttribute("aria-label",`${spec.title} içinde gerçek 3B serbest gezi`);
      root.appendChild(canvas);
      loadFurniture(created,setLoaded,()=>stopped);
      let yaw=0,pitch=-.04,dragging=false,movedPointer=false,lastX=0,lastY=0,downX=0,downY=0;
      let total=0,lastFrame=performance.now(),lastHud=0,walkF=0,walkS=0,target=null;
      const keys=new Set(),held=new Map();
      const orient=()=>{
        camera.lookAt(camera.position.clone().add(new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))));
      };
      const move=(forward,side,step)=>{
        const dx=Math.sin(yaw)*forward+Math.cos(yaw)*side;
        const dz=-Math.cos(yaw)*forward+Math.sin(yaw)*side;
        const norm=Math.hypot(dx,dz);
        if(norm<.001)return 0;
        const px=camera.position.x,pz=camera.position.z;
        const newX=px+dx/norm*step,newZ=pz+dz/norm*step;
        if(canStand(newX,pz,spec))camera.position.x=newX;
        if(canStand(camera.position.x,newZ,spec))camera.position.z=newZ;
        const distance=Math.hypot(camera.position.x-px,camera.position.z-pz);
        total+=distance;
        return distance;
      };
      const movement=(direction)=>({forward:direction==="forward"?1:direction==="back"?-1:0,
        side:direction==="right"?1:direction==="left"?-1:0});
      const press=(direction,down)=>{
        if(!down){held.delete(direction);return;}
        target=null;
        if(held.has(direction))return;
        const v=movement(direction);
        move(v.forward,v.side,.24);
        held.set(direction,performance.now()+180);
      };
      const pointerDown=e=>{
        if(e.button!==undefined&&e.button!==0)return;
        dragging=true;movedPointer=false;downX=lastX=e.clientX;downY=lastY=e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
      };
      const pointerMove=e=>{
        if(!dragging)return;
        const dx=e.clientX-lastX,dy=e.clientY-lastY;
        lastX=e.clientX;lastY=e.clientY;
        if(Math.hypot(e.clientX-downX,e.clientY-downY)>5)movedPointer=true;
        if(movedPointer){yaw-=dx*.0042;pitch=clamp(pitch-dy*.0035,-1.13,1.08);orient();}
      };
      const pointerUp=e=>{
        if(!dragging)return;
        dragging=false;
        if(movedPointer)return;
        const rect=canvas.getBoundingClientRect();
        if(rect.width<1||rect.height<1)return;
        const pos=new THREE.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
        const ray=new THREE.Raycaster();ray.setFromCamera(pos,camera);
        const hit=ray.intersectObject(created.floor,false)[0];
        if(hit&&canStand(hit.point.x,hit.point.z,spec))target={x:hit.point.x,z:hit.point.z};
      };
      const wheel=e=>{e.preventDefault();target=null;move(Math.sign(e.deltaY)*-1,0,Math.min(.48,Math.max(.14,Math.abs(e.deltaY)*.0024)));};
      const keyDown=e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const active=document.activeElement;
        if(active?.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(active?.tagName))return;
        const key=e.key.toLowerCase();
        if(["w","s","a","d","arrowup","arrowdown","arrowleft","arrowright","q","e"].includes(key)){
          e.preventDefault();target=null;keys.add(key);
        }
      };
      const keyUp=e=>keys.delete(e.key.toLowerCase());
      const blur=()=>{keys.clear();held.clear();};
      canvas.addEventListener("pointerdown",pointerDown);
      canvas.addEventListener("pointermove",pointerMove);
      canvas.addEventListener("pointerup",pointerUp);
      canvas.addEventListener("pointercancel",pointerUp);
      canvas.addEventListener("wheel",wheel,{passive:false});
      window.addEventListener("keydown",keyDown);
      window.addEventListener("keyup",keyUp);
      window.addEventListener("blur",blur);
      disposers.push(()=>{
        canvas.removeEventListener("pointerdown",pointerDown);
        canvas.removeEventListener("pointermove",pointerMove);
        canvas.removeEventListener("pointerup",pointerUp);
        canvas.removeEventListener("pointercancel",pointerUp);
        canvas.removeEventListener("wheel",wheel);
        window.removeEventListener("keydown",keyDown);
        window.removeEventListener("keyup",keyUp);
        window.removeEventListener("blur",blur);
      });
      const resize=()=>{
        const w=Math.max(1,root.clientWidth||850),h=Math.max(1,root.clientHeight||500);
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      };
      resize();
      observer=new ResizeObserver(resize);observer.observe(root);
      const draw=(now)=>{
        frame=requestAnimationFrame(draw);
        const dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
        const forward=(keys.has("w")||keys.has("arrowup")?1:0)-(keys.has("s")||keys.has("arrowdown")?1:0);
        const side=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
        let f=forward,s=side;
        for(const [direction,start] of held){
          if(now<start)continue;
          const v=movement(direction);f+=v.forward;s+=v.side;
        }
        if(keys.has("q"))yaw-=dt*1.35;
        if(keys.has("e"))yaw+=dt*1.35;
        const blend=1-Math.exp(-11*dt);
        walkF+=(clamp(f,-1,1)-walkF)*blend;
        walkS+=(clamp(s,-1,1)-walkS)*blend;
        const moved=move(walkF,walkS,SPEED*dt);
        if(target&&!f&&!s){
          const dx=target.x-camera.position.x,dz=target.z-camera.position.z,len=Math.hypot(dx,dz);
          if(len<.17)target=null;
          else{
            const x=camera.position.x,z=camera.position.z,step=Math.min(SPEED*dt,len);
            const xx=x+dx/len*step,zz=z+dz/len*step;
            if(canStand(xx,z,spec))camera.position.x=xx;
            if(canStand(camera.position.x,zz,spec))camera.position.z=zz;
            const gained=Math.hypot(camera.position.x-x,camera.position.z-z);
            total+=gained;
            if(gained<.0005)target=null;
            else yaw+=Math.atan2(Math.sin(Math.atan2(dx,-dz)-yaw),Math.cos(Math.atan2(dx,-dz)-yaw))*Math.min(1,dt*5);
          }
        }
        if(moved>.0001)camera.position.y=EYE_HEIGHT+.007*Math.sin(total*11);
        else camera.position.y+=(EYE_HEIGHT-camera.position.y)*Math.min(1,dt*7);
        orient();
        if(now-lastHud>250){
          lastHud=now;setMetres(Math.floor(total*10)/10);
          setPositionName(kind==="suite" ? (camera.position.z>-.4?"Oturma alanı":"Yatak odası") :
            (camera.position.z>2.3?"Giriş":camera.position.z<-2?"Pencere önü":"Yatak ve oturma alanı"));
        }
        renderer.render(scene,camera);
      };
      orient();draw(performance.now());
      engineRef.current={press,reset:()=>{
        camera.position.set(spec.start[0],EYE_HEIGHT,spec.start[1]);
        yaw=0;pitch=-.04;target=null;walkF=0;walkS=0;keys.clear();held.clear();orient();
      }};
      setLoading(false);
      return ()=>{
        stopped=true;
        cancelAnimationFrame(frame);
        observer?.disconnect();
        for(const fn of disposers)fn();
        engineRef.current=null;
        const geometry=new Set(),materials=new Set(),textures=new Set();
        created.group.traverse(o=>{
          if(!o.isMesh)return;
          geometry.add(o.geometry);
          for(const mat of Array.isArray(o.material)?o.material:[o.material])materials.add(mat);
        });
        for(const mat of materials){
          for(const key of ["map","normalMap","bumpMap","roughnessMap","aoMap","metalnessMap","emissiveMap","alphaMap"]){
            if(mat[key])textures.add(mat[key]);
          }
          mat.dispose();
        }
        for(const texture of textures)texture.dispose();
        for(const geo of geometry)geo.dispose();
        env?.dispose();pmrem?.dispose();environment?.dispose();
        renderer?.dispose();renderer?.forceContextLoss?.();
        if(canvas?.parentNode===root)root.removeChild(canvas);
      };
    }catch(e){
      console.error("NOVA STAY Standard/Suite 3B:",e);
      setLoading(false);setError("3D oda açılmadı. WebGL ve donanım hızlandırması ayarlarını kontrol edin.");
      pmrem?.dispose();environment?.dispose();env?.dispose();
      renderer?.dispose();
      if(canvas?.parentNode===root)root.removeChild(canvas);
      return undefined;
    }
  },[kind]);
  const press=(d)=>engineRef.current?.press(d,true);
  const release=(d)=>engineRef.current?.press(d,false);
  return (
    <section className="nrw" aria-label={`${spec.title} içinde 3B serbest gezi`}>
      <div className="nrw-heading">
        <div>
          <span className="nrw-eyebrow">NOVA STAY · {spec.name} · SERBEST GEZİ</span>
          <h2>{spec.title} İçinde Gezin.</h2>
          <p>{spec.tagline} W/A/S/D ile yürü, fareyle etrafına bak. Tekerlek fotoğrafı büyütmez; fiziksel olarak ilerletir.</p>
        </div>
        <button type="button" className="nrw-quit" onClick={onBack}>← Oda kapılarına dön</button>
      </div>
      <div className="nrw-screen">
        <div ref={rootRef} className="nrw-canvas" tabIndex={-1}/>
        {loading&&!error&&<div className="nrw-loading">{spec.title} ve 3B mobilyalar yükleniyor…</div>}
        {error&&<div className="nrw-error" role="alert">{error}</div>}
        {!error&&<div className="nrw-viewport-top"><span>✦ NOVA STAY</span><span>3B SERBEST GEZİ · {spec.name} 44</span></div>}
        {!error&&<div className="nrw-hint"><span className="nrw-hint-icon">✥</span><span>Fareyle etrafına bak<br/>Oklarla veya tekerlekle odanın içinde yürü</span></div>}
        {!error&&<div className="nrw-walk-pad" role="group" aria-label="Oda içinde hareket">
          <Arrow direction="forward" extraClass="nrw-pad-up" label="İleri yürü" onPress={press} onRelease={release}>↑</Arrow>
          <Arrow direction="left" extraClass="nrw-pad-left" label="Sola yürü" onPress={press} onRelease={release}>←</Arrow>
          <Arrow direction="back" extraClass="nrw-pad-down" label="Geri yürü" onPress={press} onRelease={release}>↓</Arrow>
          <Arrow direction="right" extraClass="nrw-pad-right" label="Sağa yürü" onPress={press} onRelease={release}>→</Arrow>
        </div>}
        {!error&&<div className="nrw-viewpoint-label"><span className="nrw-dot"/><span>{positionName}</span><small>{metres.toFixed(1)} m yürüdünüz · {loaded}/{kind==="suite"?3:2} ek 3D model</small></div>}
      </div>
      <div className="nrw-free-controls">
        <span><strong>Gerçek 3B hareket:</strong> W/A/S/D veya yön okları · Fareyle bak · Tekerlekle ileri/geri yürü · Zemine tıkla</span>
        <button type="button" onClick={()=>engineRef.current?.reset()} disabled={!!error}>↺ Girişe dön</button>
      </div>
      <div className="nrw-footer">
        <p><strong>{spec.title} · 44. Gezilebilir tasarım</strong><span>{kind==="suite"?"Oturma ve yatak bölümleri ayrı; aradaki geçitten yürüyerek ilerleyin.":"Kompakt queen yataklı, açık meşe ve krem tonlarında farklı bir oda."} Rezervasyon mevcut API üzerinden yapılır.</span></p>
        <div className="nrw-footer-actions"><button type="button" className="nrw-choose" onClick={onChoose}>Bu Odayı Seç →</button></div>
      </div>
    </section>
  );
}
