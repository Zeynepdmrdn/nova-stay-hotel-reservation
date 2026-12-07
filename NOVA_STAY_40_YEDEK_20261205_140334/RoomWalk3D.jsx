import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import "./RoomWalk3D.css";

/*
 * NOVA STAY – Deluxe room spatial walkthrough (prototype).
 * These are REAL 3D coordinates and 3D objects; no image scaling or zoom trick.
 * The 4 waypoints are positions inside one continuous room.
 * This is a designed 3D prototype, NOT a photorealistic scan/360 camera capture.
 */
const WAYPOINTS = [
  { name: "Giriş", detail: "Odaya giriş", x: 0.05, z: 3.55, lookX: -0.7, lookZ: -2.2 },
  { name: "Yatak önü", detail: "Yatak ve dekorasyon", x: -0.85, z: 0.35, lookX: -0.9, lookZ: -3.4 },
  { name: "Pencere yanı", detail: "Gün ışığı ve oturma alanı", x: 2.22, z: -1.08, lookX: -1.3, lookZ: -2.2 },
  { name: "Oturma alanı", detail: "Koltuk ve kahve köşesi", x: 2.25, z: 1.95, lookX: 1.9, lookZ: -1.95 },
];
const EYE_LEVEL = 1.65;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const radians = (degrees) => (degrees * Math.PI) / 180;
function yawTo(from, to) { return Math.atan2(to.x - from.x, -(to.z - from.z)); }
function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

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

  // Large king bed; geometries are solid and physically anchored.
  const bedX=-1.2, bedZ=-1.78;
  box(2.95,.30,2.65,walnut,bedX,.36,bedZ);
  box(2.79,.39,2.54,fabric,bedX,.67,bedZ);
  box(2.77,.22,2.23,paleLinen,bedX,.90,bedZ+.14);
  box(2.78,.12,1.0,sage,bedX,1.018,bedZ+1.02);
  for(const x of [bedX-.7,bedX+.7]) {
    const pillow=box(1.05,.17,.49,plasterWhite,x,1.02,bedZ-.75);pillow.rotation.y = x < bedX ? -.05 : .05;
    box(.95,.07,.37,warmer,x,1.14,bedZ-.74);
  }
  // Upholstered headboard and side bedsides with shaded brass lamps.
  box(3.46,1.15,.20,olive,bedX,1.12,-3.74);
  for (const xx of [-3.08,.72]) {
    box(.63,.46,.56,walnut,xx,.53,-3.40); box(.68,.045,.59,brass,xx,.79,-3.40);
    cylinder(.10,.10,.20,goldLight,xx,1.0,-3.40);
    cylinder(.22,.12,.28,paleLinen,xx,1.20,-3.40);
    const glow = new T.PointLight(0xffdca8,9,3.0,2);glow.position.set(xx,1.22,-3.4);group.add(glow);
  }
  // Two plush rugs (rug edge is separate so a user sees depth while moving).
  box(3.6,.035,2.85,fabric,-1.17,.025,-1.11);
  box(3.35,.038,2.54,warmer,-1.17,.048,-1.12);

  // Window-side lounge, coffee table, brass floor lamp.
  box(1.40,.26,1.0,olive,2.12,.50,-1.78);
  box(1.37,.73,.19,olive,2.12,.92,-2.23);
  for(const x of [1.44,2.8]) box(.16,.6,1.0,olive,x,.72,-1.8);
  box(1.06,.20,.68,fabric,2.12,.77,-1.72);
  cylinder(.43,.43,.08,walnut,2.19,.52,-.18);
  cylinder(.038,.038,.47,brass,2.19,.27,-.18);
  cylinder(.56,.52,.07,warmer,2.19,.05,-.18);
  cylinder(.10,.10,.07,paleLinen,2.25,.60,-.15);
  cylinder(.055,.055,.08,goldLight,2.25,.68,-.15);
  cylinder(.15,.15,.055,plasterWhite,2.02,.60,-.29);
  cylinder(.17,.17,.07,plasterWhite,2.02,.66,-.29);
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
  cylinder(.32,.22,.54,warmer,3.32,.27,3.40);
  cylinder(.035,.044,1.26,walnut,3.32,1.16,3.4);
  for(let i=0;i<16;i++) {
    const a=i*2.399;const spread=.24+(i%4)*.1;
    sphere(.24,i%2?olive:sage,3.32+Math.cos(a)*spread,1.26+(i%6)*.16,3.4+Math.sin(a)*spread,1.05,.35,.7).rotation.y=a;
  }
  // Recessed lights and sculptural ceiling trim.
  box(6.8,.035,7.8,warmer,0,3.365,0);
  box(6.54,.042,7.54,plasterWhite,0,3.34,0);
  for(const [x,z] of [[-2.9,3.2],[2.85,3.2],[-2.9,-3.1],[2.85,-3.1]]) {
    cylinder(.17,.17,.02,brass,x,3.305,z);
    const spotlight=new T.SpotLight(0xffe6b9,20,7,radians(51),.72,2);
    spotlight.position.set(x,3.23,z);spotlight.target.position.set(x,0,z);group.add(spotlight,spotlight.target);
  }
  // Tasteful ring chandelier close to the foreground, visible from various views.
  const ring=new T.Mesh(new T.TorusGeometry(.53,.018,9,52),goldLight);
  ring.position.set(.65,2.79,1.06);ring.rotation.x=Math.PI/2; group.add(ring);
  for(let i=0;i<3;i++) {
    const a=i*Math.PI*2/3;
    cylinder(.009,.009,.43,brass,.65+Math.cos(a)*.48,3.10,1.06+Math.sin(a)*.48);
  }
  const ringGlow=new T.PointLight(0xffedd0,18,6,2);ringGlow.position.set(.65,2.85,1.06);group.add(ringGlow);

  const ambient=new T.HemisphereLight(0xdff1ff,0x866a49,2.6);group.add(ambient);
  const sun=new T.DirectionalLight(0xffefce,3.4);
  sun.position.set(5.7,7.9,-.5);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.camera.left=-9;sun.shadow.camera.right=9;
  sun.shadow.camera.top=9;sun.shadow.camera.bottom=-9;
  sun.shadow.camera.near=.5;sun.shadow.camera.far=24;
  sun.shadow.bias=-.00015;
  group.add(sun,sun.target);

  // Floor walk-markers are real 3D clickable items, not static UI overlays.
  const markers=[];
  const arrowMat = new T.MeshBasicMaterial({color:0xfff6de,side:T.DoubleSide});
  WAYPOINTS.forEach((wp,i) => {
    const marker=new T.Group();
    marker.position.set(wp.x,.075,wp.z);
    const disc=new T.Mesh(new T.CylinderGeometry(.29,.29,.018,32),new T.MeshStandardMaterial({color:0x244338,metalness:.23,roughness:.46,transparent:true,opacity:.89}));disc.rotation.y=0;
    const ring2=new T.Mesh(new T.TorusGeometry(.235,.014,8,40),goldLight);
    ring2.rotation.x=-Math.PI/2;ring2.position.y=.023;
    const tri=new T.Mesh(new T.ConeGeometry(.105,.26,3),arrowMat);
    tri.rotation.x=-Math.PI/2;tri.position.y=.034;
    marker.add(disc,ring2,tri);marker.userData={waypoint:i};
    marker.traverse((obj)=>{if(obj.isMesh)obj.userData.waypoint=i;});
    group.add(marker); markers.push(marker);
  });
  return {group,markers,woodMap};
}

export default function RoomWalk3D({ room, onBack, onChoose }) {
  const mount = useRef(null);
  const engine = useRef(null);
  const [positionIndex, setPositionIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const root=mount.current;
    if(!root) return undefined;
    let renderer,observer,frame;
    const remove=[];
    try {
      const scene=new THREE.Scene();scene.background=new THREE.Color(0xd1c5b5);
      const camera=new THREE.PerspectiveCamera(69,1,.055,65);
      const {group,markers}=createRoom();scene.add(group);
      renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.20;
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
      renderer.setSize(root.clientWidth||900,root.clientHeight||500,false);
      renderer.domElement.setAttribute("aria-label","Deluxe oda içi gerçek üç boyutlu gezi alanı");
      root.appendChild(renderer.domElement);
      let yaw=0,pitch=0;
      let moving=null, current=0,dragging=false,downX=0,downY=0,lastX=0,lastY=0,wasDrag=false;
      let viewYaw=0,viewPitch=0;
      const markerMat = markers.map(m=>m.children[0].material);
      const jump=(index)=>{
        if(index===current||index<0||index>=WAYPOINTS.length)return;
        const target=WAYPOINTS[index];
        const nextYaw=yawTo({x:target.x,z:target.z},{x:target.lookX,z:target.lookZ});
        const shortest=wrapAngle(nextYaw-yaw);
        moving={from:camera.position.clone(),to:new THREE.Vector3(target.x,EYE_LEVEL,target.z),start:performance.now(),oldYaw:yaw,endYaw:yaw+shortest};
        current=index;setPositionIndex(index);
      };
      const first=WAYPOINTS[0];camera.position.set(first.x,EYE_LEVEL,first.z);
      yaw=yawTo({x:first.x,z:first.z},{x:first.lookX,z:first.lookZ});
      const updateLook=()=>{
        const direction=new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
        camera.lookAt(camera.position.clone().add(direction));
      };
      const pick=(event)=>{
        const bounds=renderer.domElement.getBoundingClientRect();
        const mouse=new THREE.Vector2((event.clientX-bounds.left)/bounds.width*2-1,-((event.clientY-bounds.top)/bounds.height*2-1));
        const raycaster=new THREE.Raycaster();raycaster.setFromCamera(mouse,camera);
        const markerObjs=markers.flatMap(m=>m.children.filter(o=>o.isMesh));
        const hits=raycaster.intersectObjects(markerObjs,false);
        if(hits.length)jump(hits[0].object.userData.waypoint);
      };
      const pointerDown=(e)=>{
        if(e.button!==undefined&&e.button!==0)return;
        dragging=true;wasDrag=false;downX=lastX=e.clientX;downY=lastY=e.clientY;
        renderer.domElement.setPointerCapture?.(e.pointerId);
      };
      const pointerMove=(e)=>{
        if(!dragging||moving)return;
        const dx=e.clientX-lastX,dy=e.clientY-lastY;
        lastX=e.clientX;lastY=e.clientY;
        if(Math.hypot(e.clientX-downX,e.clientY-downY)>5)wasDrag=true;
        if(wasDrag){yaw-=dx*.0042;pitch=clamp(pitch-dy*.0035,-1.14,1.14);updateLook();}
      };
      const pointerUp=(e)=>{
        if(!dragging)return;
        dragging=false;
        if(!wasDrag)pick(e);
      };
      const keyDown=(e)=>{
        if(!root.contains(document.activeElement))return;
        if(e.key==='ArrowUp'||e.key==='w'||e.key==='W') {e.preventDefault();jump(Math.min(current+1,WAYPOINTS.length-1));}
        else if(e.key==='ArrowDown'||e.key==='s'||e.key==='S'){e.preventDefault();jump(Math.max(current-1,0));}
        else if(e.key==='ArrowLeft'||e.key==='a'||e.key==='A'){e.preventDefault();yaw-=.12;updateLook();}
        else if(e.key==='ArrowRight'||e.key==='d'||e.key==='D'){e.preventDefault();yaw+=.12;updateLook();}
      };
      const canvas=renderer.domElement;
      canvas.tabIndex=0;
      canvas.addEventListener('pointerdown',pointerDown);
      canvas.addEventListener('pointermove',pointerMove);
      canvas.addEventListener('pointerup',pointerUp);
      canvas.addEventListener('pointercancel',pointerUp);
      window.addEventListener('keydown',keyDown);
      remove.push(()=>{
        canvas.removeEventListener('pointerdown',pointerDown);
        canvas.removeEventListener('pointermove',pointerMove);
        canvas.removeEventListener('pointerup',pointerUp);
        canvas.removeEventListener('pointercancel',pointerUp);
        window.removeEventListener('keydown',keyDown);
      });
      observer=new ResizeObserver(()=>{
        const w=root.clientWidth||900,h=root.clientHeight||500;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      });observer.observe(root);
      const clock=new THREE.Clock();
      function draw(time){
        frame=window.requestAnimationFrame(draw);
        const now=time||performance.now();
        if(moving){
          const f=clamp((now-moving.start)/1050,0,1),e=f*f*(3-2*f);
          camera.position.lerpVectors(moving.from,moving.to,e);
          yaw=moving.oldYaw+(moving.endYaw-moving.oldYaw)*e;
          pitch*=(1-e*.075);
          if(f>=1){moving=null;pitch=0;}
          updateLook();
        }
        markers.forEach((marker,i)=>{
          marker.visible=i!==current;
          marker.position.y=.080+Math.sin(now*.0025+i)*.014;
        });
        renderer.render(scene,camera);
      }
      updateLook();draw(performance.now());
      engine.current={go:jump,look:(r)=>{yaw+=r;updateLook();},reset:()=>{const wp=WAYPOINTS[current];yaw=yawTo({x:wp.x,z:wp.z},{x:wp.lookX,z:wp.lookZ});pitch=0;updateLook();}};
      setLoading(false);
      return ()=>{
        window.cancelAnimationFrame(frame);observer?.disconnect();remove.forEach(fn=>fn());engine.current=null;
        const geometries=new Set(),materials=new Set(),textures=new Set();
        group.traverse(o=>{if(!o.isMesh)return; geometries.add(o.geometry);const list=Array.isArray(o.material)?o.material:[o.material];list.forEach(m=>materials.add(m));});
        materials.forEach(m=>{if(m.map)textures.add(m.map);m.dispose();});
        textures.forEach(t=>t.dispose());geometries.forEach(g=>g.dispose());
        renderer?.dispose(); renderer?.forceContextLoss?.();
        if(canvas.parentNode===root)root.removeChild(canvas);
      };
    }catch(err){
      console.error("NOVA STAY room viewer:",err);
      setError("3B oda açılmadı. Tarayıcınızda WebGL donanım hızlandırmasının açık olduğundan emin olun.");
      setLoading(false);
      if(renderer){renderer.dispose();renderer.domElement.remove();}
      return undefined;
    }
  }, []);

  return (
    <section className="nrw" aria-label="Deluxe odada üç boyutlu sanal tur">
      <div className="nrw-heading">
        <div><span className="nrw-eyebrow">NOVA STAY • DELUXE ODA • GERÇEK 3B MEKÂN</span><h2>Odanın İçindesiniz.</h2><p>Fotoğrafı yakınlaştırmıyoruz. Oklarla odanın farklı noktalarına geçiyorsunuz.</p></div>
        <button type="button" className="nrw-quit" onClick={onBack}>← Oda kapılarına dön</button>
      </div>
      <div className="nrw-screen">
        <div ref={mount} className="nrw-canvas" tabIndex={-1} />
        {loading && !error && <div className="nrw-loading">Deluxe odanız hazırlanıyor…</div>}
        {error && <div className="nrw-error" role="alert">{error}</div>}
        {!error && <div className="nrw-viewport-top"><span>✦ NOVA STAY</span><span>3B ODA DENEYİMİ · 01 / 01</span></div>}
        {!error && <div className="nrw-hint"><span className="nrw-hint-icon">✥</span><span>Fareyle / parmağınla etrafına bak<br/>Yerdeki altın çerçeveli oklara dokun</span></div>}
        <div className="nrw-viewpoint-label"><span className="nrw-dot"/><span>{WAYPOINTS[positionIndex].name}</span><small>{WAYPOINTS[positionIndex].detail}</small></div>
      </div>
      <nav className="nrw-controls" aria-label="Oda içinde gezinme">
        <button type="button" className="nrw-nav" disabled={positionIndex===0||!!error} onClick={()=>engine.current?.go(positionIndex-1)}>← Geri</button>
        <div className="nrw-waypoints" role="group" aria-label="Odada gidilecek nokta">
          {WAYPOINTS.map((w,i)=><button key={w.name} type="button" aria-current={i===positionIndex?"step":undefined} className={i===positionIndex?'is-current':''} disabled={!!error} onClick={()=>engine.current?.go(i)}><span>{String(i+1).padStart(2,'0')}</span>{w.name}</button>)}
        </div>
        <button type="button" className="nrw-nav nrw-nav-next" disabled={positionIndex===WAYPOINTS.length-1||!!error} onClick={()=>engine.current?.go(positionIndex+1)}>İleri →</button>
      </nav>
      <div className="nrw-footer">
        <p><strong>Deluxe Oda · 3B prototip</strong><span>Burada sabit fotoğraf yok; kamera odanın içinde fiziksel olarak yer değiştirir. Grafik kalitesi sonraki tasarım aşamasında iyileştirilebilir.</span></p>
        <button type="button" className="nrw-choose" onClick={onChoose}>Bu Odayı Seç →</button>
      </div>
    </section>
  );
}
