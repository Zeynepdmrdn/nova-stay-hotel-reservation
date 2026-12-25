import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createEnsuiteBathroom } from "./EnsuiteBathroom3D";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import "./RoomWalk3D.css";
import "./EnsuiteBathroomControls.css";

/*
 * NOVA STAY – Deluxe room spatial walkthrough (42 visual / logic quality pass).
 * These are REAL 3D coordinates and 3D objects; no image scaling or zoom trick.
 * The 4 waypoints are positions inside one continuous room.
 * This is a designed 3D prototype, NOT a photorealistic scan/360 camera capture.
 */
const EYE_LEVEL = 1.65;
// CC0 assets downloaded locally during installation (offline-ready after download).
const MODEL_ASSETS = [
  { id: 'modern_arm_chair_01', x: -2.66, z: -2.02, width: 1.16, yaw: Math.PI / 2, hide: 'seat' },
  { id: 'modern_coffee_table_02', x: -1.02, z: -2.22, width: .95, yaw: Math.PI / 2, hide: 'table' },
  { id: 'potted_plant_01', x: -3.18, z: -3.56, width: .88, yaw: .20, hide: 'plant' },
];

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const radians = (degrees) => (degrees * Math.PI) / 180;

function createRoom() {
  const T = THREE;
  const group = new T.Group();
  // NOVA STAY 43 — room realism, chair orientation and collision polish. All furniture occupies
  // actual 3D space; imagery is used only as material and the distant view
  // outside the window, never as a room-wide zooming photograph.
  const txLoader = new T.TextureLoader();
  function texture(file, rx = 1, ry = 1, srgb = true) {
    const map = txLoader.load(`/room3d/textures/${file}`);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(rx, ry);
    map.anisotropy = 8;
    if (srgb) map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  const colorMat = (c, roughness = 0.65, metalness = 0) => new T.MeshStandardMaterial({color:c, roughness, metalness});
  // 43: consistent PBR limestone; dedicated color, normal and roughness maps.
  // Tone and joint spacing match the approved Deluxe interior direction.
  const floorColor = texture('limestone-floor-color.jpg',2.35,2.65);
  const floorNormal = texture('limestone-floor-normal.jpg',2.35,2.65,false);
  const floorRough = texture('limestone-floor-roughness.jpg',2.35,2.65,false);
  const oak = new T.MeshStandardMaterial({
    map:floorColor, normalMap:floorNormal, normalScale:new T.Vector2(.32,.32),
    roughnessMap:floorRough, roughness:1, metalness:0
  });
  const walnut = new T.MeshStandardMaterial({map:texture('walnut-panels.jpg',1.2,1.2),bumpMap:texture('walnut-panels-height.jpg',1.2,1.2,false),bumpScale:.008,roughness:.48});
  const plaster = new T.MeshStandardMaterial({map:texture('plaster.jpg',3,2),roughness:.97});
  const fabricBump = texture('fabric-height.jpg',4,4,false);
  const linen = new T.MeshStandardMaterial({map:texture('linen-cream.jpg',2,2),bumpMap:fabricBump,bumpScale:.016,roughness:.92});
  const white = colorMat(0xfff8ef,.93);
  const duvet = new T.MeshStandardMaterial({color:0xfff9f2,bumpMap:fabricBump,bumpScale:.014,roughness:.94});
  const velvet = new T.MeshStandardMaterial({map:texture('olive-velvet.jpg',2,2),bumpMap:fabricBump,bumpScale:.012,roughness:.92});
  const rug = new T.MeshStandardMaterial({map:texture('rug-weave-color.jpg',3,2),
    bumpMap:texture('rug-weave-height.jpg',3,2,false),bumpScale:.014,roughness:.99});
  const brass = colorMat(0xaf8651,.29,.8);
  const lightBrass = colorMat(0xd4b27c,.32,.65);
  const darkMetal = colorMat(0x342b22,.35,.6);
  const stone = new T.MeshStandardMaterial({
    color:0xf4e5d5,
    map:texture('limestone-floor-color.jpg',1,1),
    normalMap:texture('limestone-floor-normal.jpg',1,1,false),
    normalScale:new T.Vector2(.09,.09),
    roughness:.38,metalness:0
  });
  const blackGlass = new T.MeshPhysicalMaterial({color:0x101715,roughness:.29,metalness:.04,clearcoat:.58,clearcoatRoughness:.25});
  const glass = new T.MeshPhysicalMaterial({color:0xd6eff0,transparent:true,opacity:.08,roughness:.05,metalness:0,side:T.DoubleSide,depthWrite:false});

  function add(geometry, material, x, y, z, parent=group) {
    const mesh = new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  const box=(w,h,d,m,x,y,z,parent=group)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,parent);
  const rounded=(w,h,d,r,m,x,y,z,parent=group)=>add(new RoundedBoxGeometry(w,h,d,8,r),m,x,y,z,parent);
  const cylinder=(r1,r2,h,m,x,y,z,parent=group,seg=32)=>add(new T.CylinderGeometry(r1,r2,h,seg),m,x,y,z,parent);
  const sphere=(r,m,x,y,z,sx=1,sy=1,sz=1,parent=group)=>{const mesh=add(new T.SphereGeometry(r,28,18),m,x,y,z,parent);mesh.scale.set(sx,sy,sz);return mesh;};
  function areaShadow(x,z,sx,sz,opacity=.30){
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
    const c=canvas.getContext('2d');const g=c.createRadialGradient(64,64,10,64,64,64);
    g.addColorStop(0,`rgba(40,24,15,${opacity})`);g.addColorStop(1,'rgba(40,24,15,0)');
    c.fillStyle=g;c.fillRect(0,0,128,128);
    const t=new T.CanvasTexture(canvas);
    const shadow=add(new T.PlaneGeometry(sx,sz),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,side:T.DoubleSide}),x,.014,z);
    shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
  }

  // Spatial shell: 8.8 × 9.8 metres; bedroom, lounge and a balcony-facing vista.
  const floor=add(new T.PlaneGeometry(8.8,9.8),oak,0,0,0);floor.rotation.x=-Math.PI/2;floor.castShadow=false;
  box(8.8,.23,9.8,stone,0,-.13,0);
  box(.20,3.52,9.8,plaster,-4.40,1.75,0);
  box(.20,3.52,9.8,plaster,4.40,1.75,0);
  // Entrance-side wall is split to accommodate a real walk-through bathroom door.
  // The bathroom module builds the remaining wall, door frame and attached annex.
  // Front balcony window: the opening has real geometry and depth.
  box(2.05,3.52,.20,plaster,-3.38,1.75,-4.82);
  box(2.05,3.52,.20,plaster,3.38,1.75,-4.82);
  box(4.78,.44,.20,plaster,0,3.30,-4.82);
  box(4.78,.30,.20,plaster,0,.15,-4.82);
  // Distant scene is a photographic BACKDROP outside the room, not a 2D interior.
  const vista = new T.MeshBasicMaterial({map:texture('balcony-vista.jpg'),side:T.DoubleSide});
  const bg=box(4.75,3.0,.03,vista,0,1.65,-5.47);bg.castShadow=false;
  box(4.74,2.76,.014,glass,0,1.76,-4.72).castShadow=false;
  // Sliding bronze doors, handles, threshold and detailed tracks.
  for(const x of [-2.39,0,2.39]) box(.055,2.93,.12,darkMetal,x,1.69,-4.67);
  for(const y of [.35,3.12]) box(4.82,.06,.12,darkMetal,0,y,-4.66);
  for(const x of [-.06,.06]) {box(.035,2.52,.03,brass,x,1.80,-4.61);box(.04,.28,.08,brass,x+.12,1.46,-4.57);}
  box(4.76,.025,.36,stone,0,.045,-4.58);
  // Window curtains are pleated flowing fabric, not rectangular slabs.
  function curtain(cx){
    const width=.85, height=2.93, segments=28;
    const vertices=[],uv=[],faces=[];
    for(let j=0;j<=36;j++){
      const v=j/36;
      for(let i=0;i<=segments;i++){
        const u=i/segments;
        const x=cx+(u-.5)*width;
        const z=-4.49+.08*Math.sin(u*Math.PI*9)*(0.35+v*.65);
        vertices.push(x,.34+height*v,z);uv.push(u*1.5,v*2);
      }
    }
    for(let j=0;j<36;j++)for(let i=0;i<segments;i++){
      const a=j*(segments+1)+i,b=a+segments+1;faces.push(a,b,a+1,a+1,b,b+1);
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(faces);geometry.computeVertexNormals();
    const material=linen.clone();material.transparent=true;material.opacity=.81;material.side=T.DoubleSide;material.depthWrite=false;
    add(geometry,material,0,0,0);
  }
  curtain(-2.17);curtain(2.17);

  // Soft roof coves, wall plinth and wood-lined right side.
  box(8.8,.13,9.8,white,0,3.50,0);
  box(7.55,.05,8.45,plaster,0,3.41,0);
  box(7.30,.02,8.20,white,0,3.39,0);
  for(const x of [-4.21,4.21])box(.025,.15,9.2,white,x,.08,0);
  for(const z of [-4.65,4.65])box(8.42,.15,.024,white,0,.08,z);
  // Vertical dark walnut behind the forest-green padded headboard.
  box(.10,2.95,3.98,walnut,4.25,1.77,-.69);
  for(let i=0;i<6;i++)box(.045,2.80,.016,lightBrass,4.16,1.76,-2.51+i*.70);
  // Slim golden cove: recessed light line emits a warm indirect glow.
  const warmStrip=new T.MeshBasicMaterial({color:0xf0bd7b});
  box(.031,.028,8.20,warmStrip,3.87,3.27,0);
  box(7.55,.023,.038,warmStrip,0,3.27,4.05);
  for(const z of [-2.8,1.25]){
    const s=new T.PointLight(0xffe8c4,1.3,4,2);s.position.set(3.73,3.08,z);group.add(s);
  }

  // Footprint and bed fallback: sculpted textile surfaces, no cylindrical pillows.
  // A downloadable detailed GLB bed replaces this whole group when available.
  const fallback={};
  const bedRoot=new T.Group();bedRoot.position.set(2.75,0,-.70);bedRoot.rotation.y=-Math.PI/2;group.add(bedRoot);
  rounded(2.22,.24,2.67,.085,walnut,0,.29,0,bedRoot);
  rounded(2.11,.28,2.54,.085,linen,0,.47,0,bedRoot);
  rounded(2.05,.23,2.48,.075,white,0,.62,0,bedRoot);
  // Mattress topper is a finely subdivided quilt mesh with irregular folds.
  function cloth(w,d,centerZ,height,amp,material){
    const geom=new T.PlaneGeometry(w,d,42,52);
    geom.rotateX(-Math.PI/2);
    const pos=geom.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      const waves=Math.sin((x+z)*12)*amp*.35+Math.sin(z*19+x*2)*amp*.45 + Math.sin(x*5-z*6)*amp*.18;
      pos.setY(i,height+waves);
    }
    pos.needsUpdate=true;geom.computeVertexNormals();
    const mesh=add(geom,material,0,0,centerZ,bedRoot);mesh.material.side=T.DoubleSide;
    return mesh;
  }
  cloth(2.08,2.30,.11,.795,.021,duvet);
  // Bed drape: curved downturned duvet at foot. Soft shadow fades into the rug.
  rounded(2.12,.15,.53,.045,duvet,0,.70,1.07,bedRoot);
  cloth(2.13,.71,.94,.836,.017,velvet);
  const pearl= colorMat(0xeee8dd,.96);
  for(const xx of [-.54,.54]) {
    // Ellipsoidal + warped vertices create realistically puffy cushions.
    const pillowG=new T.SphereGeometry(.52,34,24);
    const pp=pillowG.attributes.position;
    for(let j=0;j<pp.count;j++){
      const px=pp.getX(j),py=pp.getY(j),pz=pp.getZ(j);
      pp.setXYZ(j,px*1.10,py*.25+Math.sin(px*9)*.009,pz*.76);
    }
    pp.needsUpdate=true;pillowG.computeVertexNormals();
    add(pillowG,duvet,xx,.94,-.72,bedRoot);
    const c=sphere(.37,velvet,xx,1.075,-1.05,.92,.20,.53,bedRoot);c.rotation.z=.1*(xx<0?-1:1);
  }
  // Forest-green padded wall panel behind the model bed.
  rounded(.17,1.48,2.56,.075,velvet,4.08,1.44,-.7);
  for(let z of [-1.45,-.71,.03])box(.023,1.32,.02,brass,3.98,1.43,z);
  // Nightstand & lamps on either side, 3D metal and linen surfaces.
  for(const z of [-2.22,.80]){
    rounded(.72,.48,.57,.035,walnut,3.69,.49,z);
    box(.77,.035,.61,stone,3.69,.75,z);
    cylinder(.080,.090,.16,brass,3.68,.86,z);
    cylinder(.17,.135,.28,linen,3.68,1.03,z);
    const lamp=new T.PointLight(0xffd4a7,1.5,3.8,2);
    lamp.position.set(3.55,1.14,z);group.add(lamp);
  }
  fallback.bed=[bedRoot];
  areaShadow(2.55,-.70,3.3,3.8,.48);
  // Wool rug beneath bed, softly raised and textured.
  const bedroomRug=rounded(3.22,.014,3.75,.006,rug,1.53,.013,-.37);bedroomRug.castShadow=false;

  // Left-side TV console: lacquered walnut with real grain and marble surface.
  const tvStart=group.children.length;
  rounded(.51,.77,2.70,.048,walnut,-3.65,.46,.55);
  rounded(.60,.045,2.78,.023,stone,-3.65,.87,.55);
  for(const z of [-.26,.53,1.32])box(.035,.50,.014,brass,-3.35,.53,z);
  const screen=rounded(.075,1.22,1.98,.025,blackGlass,-4.17,1.78,.48);
  screen.material.metalness=.025;screen.material.roughness=.29;
  box(.022,1.29,2.07,darkMetal,-4.21,1.78,.48);
  cylinder(.12,.13,.29,stone,-3.62,1.03,-.48);
  for(let i=0;i<6;i++)sphere(.09,i%2?velvet:colorMat(0x87947a),-3.59,1.29+(i%3)*.11,-.48+(i-3)*.06,.5,1.7,.65);
  areaShadow(-3.60,.55,1.35,3.10,.36);

  // Lounge by the balcony: existing genuine GLTF chair and coffee table load on top.
  const loungeStart=group.children.length;
  rounded(1.33,.26,1.17,.08,walnut,-2.68,.37,-2.05);
  rounded(1.29,.25,1.10,.10,linen,-2.68,.64,-2.06);
  rounded(1.32,.72,.23,.08,linen,-2.68,.94,-2.54);
  sphere(.42,velvet,-2.72,.80,-2.38,.62,.35,.42);
  fallback.seat=group.children.slice(loungeStart);
  const tableStart=group.children.length;
  cylinder(.45,.45,.075,stone,-1.02,.50,-2.22);
  cylinder(.04,.04,.47,brass,-1.02,.25,-2.22);
  cylinder(.28,.28,.03,brass,-1.02,.035,-2.22);
  fallback.table=group.children.slice(tableStart);
  areaShadow(-1.02,-2.20,1.45,1.45,.30);
  areaShadow(-2.68,-2.04,1.65,1.55,.29);
  // Tall floor lamp, realistic tapered linen shade.
  cylinder(.22,.22,.04,brass,-3.25,.03,-.94);
  cylinder(.027,.030,1.58,brass,-3.25,.83,-.94);
  cylinder(.24,.17,.43,linen,-3.25,1.78,-.94);
  const loungeLamp=new T.PointLight(0xffe3bb,1.1,3.7,2);loungeLamp.position.set(-3.19,1.69,-.95);group.add(loungeLamp);
  // Corner greenery gets replaced by the CC0 photoscanned plant.
  const plantStart=group.children.length;
  cylinder(.28,.22,.49,stone,-3.18,.24,-3.56);
  cylinder(.038,.045,.94,walnut,-3.18,.89,-3.56);
  for(let i=0;i<15;i++){
    const a=i*2.4;
    const leaf=sphere(.28,i%2?velvet:colorMat(0x778665),-3.18+Math.cos(a)*(.16+(i%3)*.1),1.08+(i%5)*.15,-3.56+Math.sin(a)*(.16+(i%3)*.1),.72,.33,.62);
    leaf.rotation.y=a;
  }
  fallback.plant=group.children.slice(plantStart);

  // Wall art: linen canvas within the far side wall, correct 3D geometry.
  const art=box(.055,1.18,1.06,linen,4.24,1.83,2.56);
  box(.058,1.25,1.13,brass,4.28,1.83,2.56);
  for(let i=0;i<5;i++)box(.065,.055,.55,i%2?velvet:stone,4.18,1.57+i*.14,2.56+(i-2)*.035);
  // 46: coordinated entrance gallery. Thin relief artwork mounted on the rear wall;
  // no change to walkable footprint or the visitor's collision boundaries.
  const galleryFrame=colorMat(0x574439,.55,.12);
  const canvasMat=colorMat(0xede5d8,.98);
  const inkA=colorMat(0xa39a87,.94), inkB=colorMat(0x737e70,.94);
  for(const x of [-2.60,2.60]){
    box(1.18,1.16,.055,galleryFrame,x,1.87,4.66);
    box(1.07,1.04,.057,canvasMat,x,1.87,4.62);
    const arch=add(new T.TorusGeometry(.28,.040,10,48,Math.PI),inkA,x,1.78,4.58);
    arch.rotation.z=Math.PI / 2;
    sphere(.17,inkB,x+.23,1.76,4.57,.62,1.42,.10);
  }
  // Real three-dimensional shade, mounting arm and gentle local light.
  for(const x of [-1.34,1.34]){
    box(.36,.10,.12,lightBrass,x,2.19,4.60);
    cylinder(.13,.18,.29,linen,x,1.98,4.48);
    const s=new T.PointLight(0xffdfb7,.53,2.6,2);
    s.position.set(x,1.94,4.40);group.add(s);
  }
  // Indirect ceiling lights & sun; soft shadow maps and warm bounced fill.
  for(const [x,z] of [[-2.96,2.8],[2.75,2.7],[-2.96,-2.92],[2.75,-2.9]]){
    cylinder(.115,.115,.02,lightBrass,x,3.35,z);
    const spot=new T.SpotLight(0xffe3c3,1.6,8,Math.PI/3,.92,1.6);
    spot.position.set(x,3.29,z);spot.target.position.set(x,0,z);group.add(spot,spot.target);
  }
  const hemi=new T.HemisphereLight(0xe8f0ff,0x927b64,.88);group.add(hemi);
  const ambient=new T.AmbientLight(0xfff1df,.13);group.add(ambient);
  const sun=new T.DirectionalLight(0xffefd9,2.55);
  sun.position.set(-.75,8.2,-8.0);sun.target.position.set(.15,0,0);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-8;sun.shadow.camera.right=8;
  sun.shadow.camera.top=9;sun.shadow.camera.bottom=-9;
  sun.shadow.camera.near=.5;sun.shadow.camera.far=26;
  sun.shadow.bias=-.0002;sun.shadow.normalBias=.017;
  sun.shadow.radius=3;
  sun.shadow.blurSamples=8;
  group.add(sun,sun.target);

  return {group,floor,fallback};
}

// Walkable space is defined in world metres. Furniture has padded collision boxes
// so the camera cannot walk through the bed or tables.
const BARRIERS = [
  {x0:1.20,x1:4.18,z0:-2.24,z1:.84}, // upholstered king bed and side lamps
  {x0:-3.54,x1:-1.95,z0:-3.05,z1:-1.40}, // lounge chair
  {x0:-1.72,x1:-.38,z0:-2.88,z1:-1.55}, // marble coffee table
  {x0:-4.20,x1:-3.12,z0:-1.05,z1:2.04}, // TV console
  {x0:-3.70,x1:-2.76,z0:-4.05,z1:-2.97}, // plant
];
const LIMIT = { x0: -4.02, x1: 4.02, z0: -4.36, z1: 4.36 };
const AVATAR_RADIUS = .24; // real body clearance, not zero-radius camera
const START = { x: -.40, z: 3.55 };
const MOVE_SPEED = 2.05; // metres / second
const TOUCH_STEP = .29;  // each click is a small physical step, never zoom
const clampPosition = (x,z,ensuite) => {
  const annexResult = ensuite?.isBathroomPosition(x,z,AVATAR_RADIUS);
  if (annexResult !== null && annexResult !== undefined) return annexResult;
  if (x < LIMIT.x0 + AVATAR_RADIUS || x > LIMIT.x1 - AVATAR_RADIUS ||
      z < LIMIT.z0 + AVATAR_RADIUS || z > LIMIT.z1 - AVATAR_RADIUS) return false;
  return !BARRIERS.some(b => {
    const nearX = clamp(x,b.x0,b.x1), nearZ = clamp(z,b.z0,b.z1);
    return (x-nearX)**2 + (z-nearZ)**2 < AVATAR_RADIUS**2;
  });
};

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
    const url = asset.url || `/room3d/models/${asset.id}/${asset.id}_1k.gltf`;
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
  const [doorOpen,setDoorOpen]=useState(false);
  const [doorMessage,setDoorMessage]=useState('');

  useEffect(()=>{
    const root=mount.current;
    if(!root)return undefined;
    let renderer,observer,frame,scene,camera,group,canvas,envTarget,pmrem,roomEnvironment;
    const remove=[];
    try {
      scene=new THREE.Scene();
      scene.background=new THREE.Color(0xe3d8c8);
      camera=new THREE.PerspectiveCamera(62,1,.055,65);
      const created=createRoom();
      group=created.group;
      const ensuite = createEnsuiteBathroom({ roomGroup: group, rearZ: 4.82, ceiling: 3.52, roomWidth: 8.8, doorX: 1.12, style: "deluxe" });
      scene.add(group);
      let modelLoadStopped=false;
       loadPremiumModels(group, created.fallback, setRealModelCount, () => modelLoadStopped);
      remove.push(() => { modelLoadStopped=true; });
      renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure=.96;
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      // Physically based image lighting for the imported GLB furniture,
      // glass/metal, linen and polished stone. No fake 2D room backdrop.
      pmrem=new THREE.PMREMGenerator(renderer);
      roomEnvironment=new RoomEnvironment();
      envTarget=pmrem.fromScene(roomEnvironment,.045);
      scene.environment=envTarget.texture;
      scene.environmentIntensity=.66;
      pmrem.dispose(); pmrem=null;
      roomEnvironment.dispose(); roomEnvironment=null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,window.innerWidth<700?1.3:1.7));
      renderer.setSize(root.clientWidth||900,root.clientHeight||500,false);
      canvas=renderer.domElement;
      canvas.setAttribute('aria-label','Deluxe odada 3D serbest yürüyüş. Gerçek model ve PBR malzemeler.');
      canvas.tabIndex=0;
      root.appendChild(canvas);

      camera.position.set(START.x,EYE_LEVEL,START.z);
      let yaw=-.12,pitch=-.08,dragging=false,downX=0,downY=0,lastX=0,lastY=0,dragged=false;
      let travelled=0,lastHud=0,walkF=0,walkS=0;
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
        if(clampPosition(oldX+dx,oldZ,ensuite))camera.position.x=oldX+dx;
        if(clampPosition(camera.position.x,oldZ+dz,ensuite))camera.position.z=oldZ+dz;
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
      // Mouse wheel moves the CAMERA through 3D space: never scales a photo.
      const wheelWalk=e=>{
        e.preventDefault();
        clickedDestination=null;
        const step=clamp(-e.deltaY * .0035,-.55,.55);
        if(step!==0)moveBy(Math.sign(step),0,Math.abs(step));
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
        const doorHit=ray.intersectObjects([ensuite.door, ensuite.knob, ensuite.knobBack],false)[0];
        if(doorHit){
          if(ensuite.toggle(camera.position)) setDoorOpen(ensuite.isOpen());
          else setDoorMessage("Kapıyı açmak için yaklaşın; kapıyı kapatmak için banyodan çıkın.");
          return;
        }
        const hit=ray.intersectObjects([created.floor,ensuite.floor],false)[0];
        if(hit && clampPosition(hit.point.x,hit.point.z,ensuite)){
          const dest=hit.point.clone();
          clickedDestination={x:dest.x,z:dest.z};
        }
      };
      const keyDown=e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const node=document.activeElement;
        if(node?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(node?.tagName))return;
        const key=e.key.toLowerCase();
        if(key==='f'){
          e.preventDefault();
          if(ensuite.toggle(camera.position)){setDoorOpen(ensuite.isOpen());setDoorMessage("");}
          else setDoorMessage("Banyo kapısına yaklaşın. İçerideyken kapı kapanmaz.");
          return;
        }
        if(['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright','q','e'].includes(key)){
          e.preventDefault();clickedDestination=null;keys.add(key);
        }
      };
      const keyUp=e=>keys.delete(e.key.toLowerCase());
      const loseFocus=()=>{keys.clear();held.clear();};
      canvas.addEventListener('pointerdown',pointerDown);
      canvas.addEventListener('wheel',wheelWalk,{passive:false});
      canvas.addEventListener('pointermove',pointerMove);
      canvas.addEventListener('pointerup',pointerUp);
      canvas.addEventListener('pointercancel',pointerUp);
      window.addEventListener('keydown',keyDown);
      window.addEventListener('keyup',keyUp);
      window.addEventListener('blur',loseFocus);
      remove.push(()=>{
        canvas.removeEventListener('pointerdown',pointerDown);
        canvas.removeEventListener('wheel',wheelWalk);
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
        ensuite.update(dt);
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
        const ease=1-Math.exp(-dt*11);
        walkF+=(clamp(f,-1,1)-walkF)*ease;
        walkS+=(clamp(s,-1,1)-walkS)*ease;
        const moved=moveBy(walkF,walkS,MOVE_SPEED*dt);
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
            if(clampPosition(xx,pz,ensuite))camera.position.x=xx;
            if(clampPosition(camera.position.x,zz,ensuite))camera.position.z=zz;
            const gain=Math.hypot(camera.position.x-px,camera.position.z-pz);
            travelled+=gain;
            if(gain<.0004)clickedDestination=null;
            else yaw += Math.atan2(Math.sin(Math.atan2(dx,-dz)-yaw),Math.cos(Math.atan2(dx,-dz)-yaw)) * Math.min(1,dt*6);
          }
        }
        if(moved>.0001)camera.position.y=EYE_LEVEL+Math.sin(travelled*11)*.008;
        else camera.position.y+=(EYE_LEVEL-camera.position.y)*Math.min(1,dt*8);
        look();
        if(now-lastHud>230){
          lastHud=now;
          setMetres(Math.floor(travelled*10)/10);
          const z=camera.position.z,x=camera.position.x;
          setLocationName(ensuite.isInside(camera.position)?'Özel banyo':z>2.25?'Giriş':x>1.0&&z<.8?'Yatak yanı':z<-1.5?'Balkon ve oturma alanı':'Odanın içi');
        }
        renderer.render(scene,camera);
      }
      look();draw(performance.now());
      engine.current={toggleBathroomDoor:()=>{
        if(ensuite.toggle(camera.position)){setDoorOpen(ensuite.isOpen());setDoorMessage("");}
        else setDoorMessage("Banyo kapısına yaklaşın. İçerideyken kapatamazsınız.");
      },press,reset:()=>{
        camera.position.set(START.x,EYE_LEVEL,START.z);
        ensuite.reset();setDoorOpen(false);setDoorMessage("");
        yaw=-.12;pitch=-.08;clickedDestination=null;walkF=0;walkS=0;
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
        envTarget?.dispose();pmrem?.dispose();roomEnvironment?.dispose();
        renderer?.dispose();renderer?.forceContextLoss?.();
        if(canvas?.parentNode===root)root.removeChild(canvas);
      };
    }catch(err){
      console.error('NOVA STAY serbest gezi:',err);
      setError('3B sahne açılamadı. Tarayıcıda WebGL/donanım hızlandırmasını kontrol edin.');
      setLoading(false);
      envTarget?.dispose();pmrem?.dispose();roomEnvironment?.dispose();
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
          <p>W/A/S/D ile yürüyün, fareyle bakın. Giriş tarafındaki banyo kapısına yaklaşıp F tuşuyla veya kapıya tıklayarak açın.</p>
        </div>
        <button type="button" className="nrw-quit" onClick={onBack}>← Oda kapılarına dön</button>
      </div>
      <div className="nrw-screen">
        <div ref={mount} className="nrw-canvas" tabIndex={-1}/>
        {loading&&!error&&<div className="nrw-loading">Deluxe oda, dokular ve mobilyalar hazırlanıyor…</div>}
        {error&&<div className="nrw-error" role="alert">{error}</div>}
        {!error&&<div className="nrw-viewport-top"><span>✦ NOVA STAY</span><span>3B SERBEST GEZİ · DELUXE · ÖZEL BANYOLU</span></div>}
        {!error&&<div className="nrw-hint"><span className="nrw-hint-icon">✥</span><span>Fareyle etrafına bak<br/>Oklarla veya tekerlekle gerçekten yürü</span></div>}
        {!error&&<div className="nrw-walk-pad" role="group" aria-label="Oda içinde yürüme kontrolü">
          <ScreenArrow direction="forward" extraClass="nrw-pad-up" label="İleri yürü" onPress={press} onRelease={release}>↑</ScreenArrow>
          <ScreenArrow direction="left" extraClass="nrw-pad-left" label="Sola yürü" onPress={press} onRelease={release}>←</ScreenArrow>
          <ScreenArrow direction="back" extraClass="nrw-pad-down" label="Geri yürü" onPress={press} onRelease={release}>↓</ScreenArrow>
          <ScreenArrow direction="right" extraClass="nrw-pad-right" label="Sağa yürü" onPress={press} onRelease={release}>→</ScreenArrow>
        </div>}
        {!error&&<button className="nrw-bathroom-control" type="button" disabled={loading} onClick={()=>engine.current?.toggleBathroomDoor()}>{doorOpen ? "Banyo kapısını kapat" : "Banyo kapısını aç"} · F</button>}
        {!error&&doorMessage&&<div className="nrw-bathroom-feedback" role="status">{doorMessage}</div>}
        {!error&&<div className="nrw-viewpoint-label"><span className="nrw-dot"/><span>{locationName}</span><small>{metres.toFixed(1)} m yürüdünüz · {realModelCount}/3 varlık yüklü</small></div>}
      </div>
      <div className="nrw-free-controls">
        <span><strong>Serbest yürüyüş:</strong> W/A/S/D veya oklar · Fareyle bak · Tekerlekle fiziksel ileri/geri git · Zemine tıklayarak ilerle</span>
        <button type="button" onClick={()=>engine.current?.reset()} disabled={!!error}>↺ Girişe dön</button>
      </div>
      <div className="nrw-footer">
        <p><strong>Deluxe Oda · İç mimari görsel yenileme</strong><span>Oda gerçekten 3B ve gezilebilir. Koltuk yönü, zemin ve çarpışmalar iyileştirildi. Pencere dışındaki manzara hâlâ bir fotoğraf; tam foto-gerçekçilik henüz sağlanmadı.</span></p>
        <div className="nrw-footer-actions">
          <button type="button" className="nrw-choose" onClick={onChoose}>Bu Odayı Seç →</button>
        </div>
      </div>
    </section>
  );
}
