import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createEnsuiteBathroom } from "./EnsuiteBathroom3D";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import "./RoomWalk3D.css";
import "./EnsuiteBathroomControls.css";

/*
 * NOVA STAY 45 — Suite foundation (Standard unchanged).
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
    name: "SUITE", title: "Suite Oda", tagline: "Ayrı oturma salonundan yatak odasına gerçekten yürüyün.",
    // More believable ~110 m2 suite, with 2 clear zones and a 2.5m passage.
    width: 9.6, depth: 11.5, ceiling: 3.25,
    start: [0, 4.85],
    barriers: [], // Suite barriers are generated from its actual 3D furniture layout below.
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
  const ivory = simple(kind === "suite" ? 0xe7d6c2 : 0xf5eee4, .92);
  const white = simple(kind === "suite" ? 0xf1e6d7 : 0xfffaf1, .94);
  const brass = simple(0xa77c45, .38, .68);
  const bronze = simple(0x45372e, .36, .6);
  const velvet = new THREE.MeshStandardMaterial({ map: tx("olive-velvet.jpg", 2, 2), roughness: .88 });
  const plaster = new THREE.MeshStandardMaterial({ map: tx("plaster.jpg", 3, 2), color: kind === "suite" ? 0xdfc7aa : 0xffffff, roughness: .96 });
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
  const collisionBarriers = kind === "suite" ? [] : spec.barriers.map(b => [...b]);
  const markCollision = (x, z, width, depth) => {
    collisionBarriers.push([x-width/2, x+width/2, z-depth/2, z+depth/2]);
    return collisionBarriers.length - 1;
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
  // The bathroom module owns the rear wall and hinged walk-through door.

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
    const duvet=m(cover,white,0,0,.24,root);duvet.material.side=THREE.DoubleSide;
    rounded(w+.02,.12,.48,.045,kind === "suite" ? linen : wool,0,.78,d/2-.3,root);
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

  // 46: real wall-mounted relief panels (not flat room photographs).
  // All objects are thin and live on walls or above occupants.
  const frameMaterial=simple(0x665044,.48,.18);
  const artwork=simple(0xf4ecdf,.96);
  const warmArt=simple(0xcab19a,.91);
  const sageArt=simple(0x899586,.94);
  function galleryPanel(x, z, width, height, y=1.78){
    // Rear wall planes face the guest's entry viewpoint.
    box(width+.09,height+.09,.045,frameMaterial,x,y,z);
    box(width,height,.05,artwork,x,y,z-.036);
    const shape=m(new THREE.TorusGeometry(width*.19,.028,10,48,Math.PI*1.28),warmArt,x-.12,y-.08,z-.072);
    shape.rotation.z=-.35;
    cushion(x+width*.20,y+.09,z-.078,width*.20,height*.28,.015,sageArt);
  }
  function pendant(x,z,drop=0){
    cylinder(.11,.11,.025,bronze,x,H-.04,z);
    cylinder(.013,.013,.42+drop,bronze,x,H-.27-drop*.5,z);
    cylinder(.30,.19,.24,linen,x,H-.61-drop,z);
    const bulb=new THREE.PointLight(0xffdfbb,.65,3.3,2);
    bulb.position.set(x,H-.73-drop,z);group.add(bulb);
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
    // A subtle reading pendant and an entry-facing pair of linen artworks.
    pendant(-2.38,-1.82,.05);
    galleryPanel(-1.10,D/2-.14,.72,.94,1.82);
    galleryPanel(.15,D/2-.14,.72,.94,1.82);
    // Understated linen artwork and pale wooden night accent.
    rounded(.06,1.08,1.35,.02,linen,side-.15,1.95,2.36);
    box(.066,.92,.03,brass,side-.20,1.95,2.36);
  } else {
    // NOVA STAY 45 / Suite: compact lounge + genuinely separate sleeping room.
    // The beige/sand, walnut, olive and linen palette remains one consistent interior.
    const partitionZ = -.42;
    const leftOpening = -1.25, rightOpening = 1.25;
    const leftWallWidth = side + leftOpening;
    const rightWallWidth = side - rightOpening;
    const leftWallCenter = (-side + leftOpening) / 2;
    const rightWallCenter = (rightOpening + side) / 2;
    box(leftWallWidth, H, .16, plaster, leftWallCenter, H/2, partitionZ);
    box(rightWallWidth, H, .16, plaster, rightWallCenter, H/2, partitionZ);
    markCollision(leftWallCenter, partitionZ, leftWallWidth, .16);
    markCollision(rightWallCenter, partitionZ, rightWallWidth, .16);
    box(rightOpening-leftOpening, .24, .20, walnut, 0, H-.14, partitionZ);
    for (const x of [leftOpening,rightOpening]) box(.07,H,.21,brass,x,H/2,partitionZ);

    // Continuous walnut feature wall behind the upholstered headboard.
    const bedX=3.22, bedZ=-3.03;
    box(.082,2.70,3.74,walnut,side-.15,1.49,bedZ);
    createBed(bedX,bedZ,true);
    // Bed footprint is rotated: its length extends along X, width along Z.
    markCollision(bedX,bedZ,2.70,2.33);
    for(const z of [bedZ-1.55,bedZ+1.55]){
      bedside(bedX,z);
      markCollision(bedX,z,.77,.64);
    }
    rounded(2.90,.018,3.50,.006,wool,1.85,.018,bedZ).castShadow=false;

    // Bedroom: wardrobe + low media console, not duplicated in the lounge.
    function wardrobe(x,z){
      const caseMat=new THREE.MeshStandardMaterial({map:tx("walnut-panels.jpg",1.1,1.3),roughness:.50});
      const doors=new THREE.MeshStandardMaterial({color:0xd7c7ae,metalness:.02,roughness:.74});
      rounded(.55,2.40,1.44,.035,caseMat,x,1.20,z);
      for(const dz of [-.355,.355]){
        box(.027,2.20,.664,doors,x+.295,1.20,z+dz);
        rounded(.034,.31,.025,.010,brass,x+.321,1.16,z+dz+(dz<0?.23:-.23));
      }
      box(.62,.10,1.52,brass,x,2.45,z);
    }
    wardrobe(-4.33,-1.49);
    markCollision(-4.33,-1.49,.67,1.58);
    consoleUnit(-4.30,-3.80,1.56);
    markCollision(-4.30,-3.80,.64,1.72);
    fallback.plant=indoorPlant(-4.04,-5.00);
    const bedroomPlantCollider=markCollision(-4.04,-5.00,.66,.66);
    assets.push({id:"potted_plant_01",x:-4.04,z:-5.00,width:.72,yaw:.13,hide:"plant",collisionIndex:bedroomPlantCollider});

    // Living room: properly proportioned 2.55m sofa (three independent 3D seats).
    // Soft silhouettes, double seams, armrests, feet and textile bump mapping.
    const sofaX=-3.34, sofaZ=2.30;
    const upholstery=new THREE.MeshStandardMaterial({
      map:tx("linen-cream.jpg",2.5,3),
      bumpMap:tx("fabric-height.jpg",2.5,3,false),bumpScale:.007,
      roughness:.94,color:0xe3d2bf,
    });
    const accent=new THREE.MeshStandardMaterial({
      map:tx("olive-velvet.jpg",2,2),roughness:.89,color:0xaec0a8,
    });
    // Long dimension follows Z; occupants face the center of the suite (+X).
    rounded(1.63,.20,2.68,.085,walnut,sofaX,.24,sofaZ);
    for(const z of [sofaZ-1.04,sofaZ,sofaZ+1.04]){
      rounded(1.36,.29,.87,.13,upholstery,sofaX+.06,.53,z);
      rounded(.26,.78,.83,.105,upholstery,sofaX-.64,.91,z);
    }
    for(const z of [sofaZ-1.18,sofaZ+1.18]){
      rounded(1.67,.39,.21,.085,upholstery,sofaX,.67,z);
      cylinder(.037,.037,.16,brass,sofaX-.51,.10,z);
      cylinder(.037,.037,.16,brass,sofaX+.51,.10,z);
    }
    for(const z of [sofaZ-.73,sofaZ+.74]){
      const pillow=rounded(.42,.42,.14,.07,accent,sofaX-.28,.92,z);
      pillow.rotation.y=z>sofaZ?.19:-.13;
    }
    const sofaCollider=markCollision(sofaX,sofaZ,1.78,2.94);
    // Distinct beige woven lounge rug.
    rounded(3.60,.017,3.46,.008,wool,-.42,.017,2.36).castShadow=false;

    // True textured glTF models from the existing Poly Haven CC0 library.
    fallback.table=coffee(-.52,2.48);
    const tableCollider=markCollision(-.52,2.48,1.02,1.03);
    fallback.chair=chair(2.14,2.30);
    const chairCollider=markCollision(2.14,2.30,1.18,1.17);
    assets.push({id:"modern_coffee_table_02",x:-.52,z:2.48,width:1.06,yaw:.15,hide:"table",collisionIndex:tableCollider});
    assets.push({id:"modern_arm_chair_01",x:2.14,z:2.30,width:1.12,yaw:Math.PI/2,hide:"chair",collisionIndex:chairCollider});
    // TV and lounge console occupy only the RIGHT wall, facing the couch.
    consoleUnit(4.12,1.40,1.68);
    markCollision(4.12,1.40,.72,1.80);

    // Suite-only hospitality gallery and sculpted lounge pendant.
    // Unlike the Standard room, this marks the living zone before the bedroom.
    pendant(-.52,2.48,.10);
    galleryPanel(-2.35,D/2-.14,.95,1.10,1.86);
    galleryPanel(-.95,D/2-.14,.95,1.10,1.86);
    galleryPanel(.45,D/2-.14,.95,1.10,1.86);
    // Tailored bolster pillows across the three-seat upholstered sofa.
    for(const z of [sofaZ-.88,sofaZ,sofaZ+.88]){
      cushion(sofaX-.15,.92,z,.22,.30,.52,upholstery);
    }
    // Practical minibar: actual three-dimensional cabinet, fridge door, shelf, kettle and cup.
    function minibar(x,z){
      rounded(.67,1.07,1.02,.048,walnut,x,.56,z);
      box(.035,.68,.89,simple(0x888e8b,.44,.50),x-.36,.49,z);
      rounded(.027,.07,.32,.015,brass,x-.387,.79,z);
      rounded(.79,.055,1.10,.020,brightStone,x,1.12,z);
      const kettle=new THREE.Group();
      kettle.position.set(x,1.15,z+.20);group.add(kettle);
      m(new THREE.LatheGeometry([
        new THREE.Vector2(.10,0),new THREE.Vector2(.15,.04),
        new THREE.Vector2(.17,.16),new THREE.Vector2(.15,.25),
        new THREE.Vector2(.09,.29),
      ],24),simple(0x9caca9,.24,.68),0,0,0,kettle);
      cylinder(.065,.065,.026,bronze,x,1.46,z+.20);
      const handle=m(new THREE.TorusGeometry(.13,.023,12,28,Math.PI*1.2),bronze,x+.14,1.31,z+.20);
      handle.rotation.y=Math.PI/2;
      for(const cupZ of [z-.30,z-.07]){
        cylinder(.065,.052,.105,ivory,x,1.22,cupZ);
        m(new THREE.TorusGeometry(.044,.014,9,16),ivory,x+.068,1.22,cupZ).rotation.y=Math.PI/2;
      }
    }
    minibar(4.08,4.61);
    markCollision(4.08,4.61,.82,1.17);
    // Lobby-side floor lamp casts a warm pool of light, not a flat white wash.
    cylinder(.18,.23,.045,bronze,-4.18,.04,4.84);
    cylinder(.026,.026,1.51,brass,-4.18,.80,4.84);
    cylinder(.22,.31,.30,linen,-4.18,1.70,4.84);
    const readingLight=new THREE.PointLight(0xffd8a5,.82,3.5,2);
    readingLight.position.set(-4.18,1.65,4.84);group.add(readingLight);
    markCollision(-4.18,4.84,.47,.47);

    // Brand palette: balanced, believable warm lights and real sunlit contact shadows.
    for(const x of [-2.9,2.9]){
      box(.055,.62,.055,brass,x,1.96,partitionZ+.15);
      const s=new THREE.PointLight(0xffd5a7,.62,3,2);
      s.position.set(x,1.96,partitionZ+.37);group.add(s);
    }
    // Model-to-collider association is retained when the real glTF replaces fallback.
    void sofaCollider;
  }
  return {group,floor,assets,fallback,collisionBarriers};
}

function canStand(x,z,spec,ensuite){
  const annexResult = ensuite?.isBathroomPosition(x,z,BODY_RADIUS);
  if (annexResult !== null && annexResult !== undefined) return annexResult;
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
      parent.updateWorldMatrix(true,true);
      if(Number.isInteger(a.collisionIndex) && room.collisionBarriers[a.collisionIndex]){
        const occupied=new THREE.Box3().setFromObject(parent);
        if(!occupied.isEmpty()) room.collisionBarriers[a.collisionIndex]=[
          occupied.min.x,occupied.max.x,occupied.min.z,occupied.max.z
        ];
      }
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
  const [doorOpen,setDoorOpen]=useState(false);
  const [doorMessage,setDoorMessage]=useState("");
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
      created=makeRoom(spec,kind);
      const ensuite=createEnsuiteBathroom({roomGroup:created.group,rearZ:spec.depth/2,ceiling:spec.ceiling,roomWidth:spec.width,doorX:kind==="suite"?1.35:1.1,style:kind});
      scene.add(created.group);
      const collisionSpec={...spec,barriers:created.collisionBarriers};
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
        if(canStand(newX,pz,collisionSpec,ensuite))camera.position.x=newX;
        if(canStand(camera.position.x,newZ,collisionSpec,ensuite))camera.position.z=newZ;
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
        const doorHit=ray.intersectObjects([ensuite.door,ensuite.knob,ensuite.knobBack],false)[0];
        if(doorHit){
          if(ensuite.toggle(camera.position)){setDoorOpen(ensuite.isOpen());setDoorMessage("");}
          else setDoorMessage("Banyo kapısına yaklaşın; banyodan çıkmadan kapatamazsınız.");
          return;
        }
        const hit=ray.intersectObjects([created.floor,ensuite.floor],false)[0];
        if(hit&&canStand(hit.point.x,hit.point.z,collisionSpec,ensuite))target={x:hit.point.x,z:hit.point.z};
      };
      const wheel=e=>{e.preventDefault();target=null;move(Math.sign(e.deltaY)*-1,0,Math.min(.48,Math.max(.14,Math.abs(e.deltaY)*.0024)));};
      const keyDown=e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const active=document.activeElement;
        if(active?.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(active?.tagName))return;
        const key=e.key.toLowerCase();
        if(key==="f"){
          e.preventDefault();
          if(ensuite.toggle(camera.position)){setDoorOpen(ensuite.isOpen());setDoorMessage("");}
          else setDoorMessage("Banyo kapısına yaklaşın; banyodan çıkmadan kapatamazsınız.");
          return;
        }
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
        ensuite.update(dt);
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
            if(canStand(xx,z,collisionSpec,ensuite))camera.position.x=xx;
            if(canStand(camera.position.x,zz,collisionSpec,ensuite))camera.position.z=zz;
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
          setPositionName(ensuite.isInside(camera.position)?"Özel banyo":kind==="suite" ? (camera.position.z>-.4?"Oturma alanı":"Yatak odası") :
            (camera.position.z>2.3?"Giriş":camera.position.z<-2?"Pencere önü":"Yatak ve oturma alanı"));
        }
        renderer.render(scene,camera);
      };
      orient();draw(performance.now());
      engineRef.current={press,toggleBathroomDoor:()=>{
        if(ensuite.toggle(camera.position)){setDoorOpen(ensuite.isOpen());setDoorMessage("");}
        else setDoorMessage("Banyo kapısına yaklaşın; banyodan çıkmadan kapatamazsınız.");
      },reset:()=>{
        camera.position.set(spec.start[0],EYE_HEIGHT,spec.start[1]);ensuite.reset();setDoorOpen(false);setDoorMessage("");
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
          <p>{spec.tagline} W/A/S/D ile yürü, fareyle etrafına bak. Giriş tarafındaki banyo kapısına yaklaşın; F tuşuyla veya kapıya tıklayarak açın. Tekerlek fotoğrafı büyütmez; fiziksel olarak ilerletir.</p>
        </div>
        <button type="button" className="nrw-quit" onClick={onBack}>← Oda kapılarına dön</button>
      </div>
      <div className="nrw-screen">
        <div ref={rootRef} className="nrw-canvas" tabIndex={-1}/>
        {loading&&!error&&<div className="nrw-loading">{spec.title} ve 3B mobilyalar yükleniyor…</div>}
        {error&&<div className="nrw-error" role="alert">{error}</div>}
        {!error&&<div className="nrw-viewport-top"><span>✦ NOVA STAY</span><span>3B SERBEST GEZİ · {spec.name} · ÖZEL BANYOLU</span></div>}
        {!error&&<div className="nrw-hint"><span className="nrw-hint-icon">✥</span><span>Fareyle etrafına bak<br/>Oklarla veya tekerlekle odanın içinde yürü</span></div>}
        {!error&&<div className="nrw-walk-pad" role="group" aria-label="Oda içinde hareket">
          <Arrow direction="forward" extraClass="nrw-pad-up" label="İleri yürü" onPress={press} onRelease={release}>↑</Arrow>
          <Arrow direction="left" extraClass="nrw-pad-left" label="Sola yürü" onPress={press} onRelease={release}>←</Arrow>
          <Arrow direction="back" extraClass="nrw-pad-down" label="Geri yürü" onPress={press} onRelease={release}>↓</Arrow>
          <Arrow direction="right" extraClass="nrw-pad-right" label="Sağa yürü" onPress={press} onRelease={release}>→</Arrow>
        </div>}
        {!error&&<button className="nrw-bathroom-control" type="button" disabled={loading} onClick={()=>engineRef.current?.toggleBathroomDoor()}>{doorOpen?"Banyo kapısını kapat":"Banyo kapısını aç"} · F</button>}
        {!error&&doorMessage&&<div className="nrw-bathroom-feedback" role="status">{doorMessage}</div>}
        {!error&&<div className="nrw-viewpoint-label"><span className="nrw-dot"/><span>{positionName}</span><small>{metres.toFixed(1)} m yürüdünüz · {loaded}/{kind==="suite"?3:2} gerçek glTF model</small></div>}
      </div>
      <div className="nrw-free-controls">
        <span><strong>Gerçek 3B hareket:</strong> W/A/S/D veya yön okları · Fareyle bak · Tekerlekle ileri/geri yürü · Zemine tıkla</span>
        <button type="button" onClick={()=>engineRef.current?.reset()} disabled={!!error}>↺ Girişe dön</button>
      </div>
      <div className="nrw-footer">
        <p><strong>{spec.title} · {kind === "suite" ? "46. Suite görsel yenileme" : "46. Standard görsel yenileme"}</strong><span>{kind==="suite"?"Ayrı lounge, yatak odası, gardırop ve minibar; aradaki geçitten yürüyerek ilerleyin.":"Kompakt queen yataklı, açık meşe ve krem tonlarında farklı bir oda."} Rezervasyon mevcut API üzerinden yapılır.</span></p>
        <div className="nrw-footer-actions"><button type="button" className="nrw-choose" onClick={onChoose}>Bu Odayı Seç →</button></div>
      </div>
    </section>
  );
}
