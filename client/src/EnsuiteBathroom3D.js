import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ensuitePassable } from "./EnsuiteNavigation.mjs";

/**
 * Physically connected en-suite bathroom appended beyond a room's entrance-side wall.
 * Single shared THREE.Scene, camera, renderer and movement system.
 * The door is a real hinged mesh; no scene switch, teleports or photo billboards.
 * Deliberately architectural 3D, not a photographic representation of a real hotel.
 */
export function createEnsuiteBathroom({ roomGroup, rearZ, ceiling, roomWidth, doorX = 1.15, style = "standard" }) {
  const suite = style === "suite";
  const deluxe = style === "deluxe";
  const width = suite ? 4.25 : deluxe ? 3.85 : 3.45;
  const depth = suite ? 4.25 : deluxe ? 3.85 : 3.5;
  const height = Math.min(ceiling, 3.1);
  const centerX = doorX;
  const centerZ = rearZ + depth / 2;
  const doorWidth = 1.06;
  const doorHeight = 2.32;
  const half = width / 2;
  const left = centerX - half;
  const right = centerX + half;
  const back = rearZ + depth;
  const palette = suite
    ? { wall: 0xeee6dc, floor: 0xc9bba9, cabinet: 0x694b3c, metal: 0xc49d65 }
    : deluxe
      ? { wall: 0xf0ede6, floor: 0xcfc8b9, cabinet: 0x715547, metal: 0xb99b75 }
      : { wall: 0xf6f4ef, floor: 0xdedbd4, cabinet: 0xa78668, metal: 0xa7aaa9 };
  const mat = (color, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wallMat = mat(palette.wall, .9);
  const floorMat = mat(palette.floor, .78);
  const groutMat = mat(0xaaa59e, .85);
  const white = mat(0xf9f9f6, .25);
  const ceramic = mat(0xf6f6f2, .18);
  const cabinet = mat(palette.cabinet, .58);
  const hardware = mat(palette.metal, .32, .62);
  const dark = mat(0x2a302f, .38, .25);
  const towel = mat(0xe7e3dd, .95);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xd8f3f2, roughness: .06, metalness: 0, transparent: true, opacity: .19, depthWrite: false, side: THREE.DoubleSide });
  const mirror = new THREE.MeshPhysicalMaterial({ color: 0xc2d5d8, metalness: .78, roughness: .065, clearcoat: 1 });
  const light = new THREE.MeshBasicMaterial({ color: 0xffeacf });
  const root = new THREE.Group();
  root.name = `NovaStay_Ensuite_${style}`;
  roomGroup.add(root);
  const mesh = (geometry, material, x, y, z, parent = root) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  };
  const cube = (w, h, d, material, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);
  const round = (w, h, d, r, material, x, y, z, parent) => mesh(new RoundedBoxGeometry(w, h, d, 5, r), material, x, y, z, parent);
  const cyl = (radiusTop, radiusBottom, h, material, x, y, z, parent) => mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, h, 24), material, x, y, z, parent);

  // Bathroom has its own real, raycastable floor within the existing room scene.
  const floor = mesh(new THREE.PlaneGeometry(width, depth), floorMat, centerX, .018, centerZ);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  floor.name = "EnsuiteFloor";
  cube(width, .18, depth, floorMat, centerX, -.105, centerZ);
  cube(width, .14, depth, wallMat, centerX, height + .045, centerZ);
  cube(.15, height, depth, wallMat, left, height / 2, centerZ);
  cube(.15, height, depth, wallMat, right, height / 2, centerZ);
  cube(width, height, .15, wallMat, centerX, height / 2, back);
  // Complete the bedroom's original rear wall on both sides of the attached bathroom.
  // Without these pieces, the room would have holes into empty space.
  const roomLeft = -roomWidth / 2;
  const roomRight = roomWidth / 2;
  if (left > roomLeft) cube(left - roomLeft, ceiling, .18, wallMat, (left + roomLeft) / 2, ceiling / 2, rearZ);
  if (right < roomRight) cube(roomRight - right, ceiling, .18, wallMat, (right + roomRight) / 2, ceiling / 2, rearZ);
  // Rear entrance wall is shared by bedroom and ensuite. Leave a genuine 1.06 m opening.
  cube((width - doorWidth) / 2, height, .16, wallMat, left + (width - doorWidth) / 4, height / 2, rearZ);
  cube((width - doorWidth) / 2, height, .16, wallMat, right - (width - doorWidth) / 4, height / 2, rearZ);
  cube(doorWidth, height - doorHeight, .17, wallMat, doorX, doorHeight + (height - doorHeight) / 2, rearZ);
  // Doorframe, threshold, and real hinged door panel (rotates about its side edge).
  cube(.07, doorHeight, .20, cabinet, doorX - doorWidth / 2, doorHeight / 2, rearZ);
  cube(.07, doorHeight, .20, cabinet, doorX + doorWidth / 2, doorHeight / 2, rearZ);
  cube(doorWidth + .12, .075, .2, cabinet, doorX, doorHeight + .035, rearZ);
  cube(doorWidth, .024, .30, floorMat, doorX, .02, rearZ);
  const hinge = new THREE.Group();
  hinge.position.set(doorX - doorWidth / 2 + .025, 0, rearZ);
  root.add(hinge);
  const door = round(doorWidth - .08, doorHeight - .05, .062, .018, cabinet,
    (doorWidth - .08) / 2, doorHeight / 2, 0, hinge);
  door.name = "NovaStay_Interactive_Bathroom_Door";
  const knob = cyl(.045, .045, .11, hardware, doorWidth - .23, 1.04, -.075, hinge);
  knob.rotation.x = Math.PI / 2;
  knob.name = "NovaStay_Bathroom_Door_Handle";
  const knobBack = cyl(.045, .045, .11, hardware, doorWidth - .23, 1.04, .075, hinge);
  knobBack.rotation.x = Math.PI / 2;
  // Recessed ceiling lights and local illumination.
  for (const x of [left + .85, right - .85]) {
    cyl(.14, .14, .025, hardware, x, height - .045, centerZ);
    cyl(.105, .105, .027, light, x, height - .059, centerZ);
    const spot = new THREE.SpotLight(0xffead3, .85, 5, Math.PI / 3, .75, 1.1);
    spot.position.set(x, height - .14, centerZ);
    spot.target.position.set(x, 0, centerZ);
    root.add(spot, spot.target);
  }
  // Tiled wall texture is represented by shallow real grout lines, not black panels.
  for (let level = .53; level < height - .2; level += .53) {
    cube(width - .18, .008, .009, groutMat, centerX, level, back - .077);
  }
  // Vanity and basin (right side). Sink bowl, faucet and large framed mirror.
  const vanityX = right - .59;
  const vanityZ = rearZ + 1.12;
  round(.96, .68, .65, .045, cabinet, vanityX, .43, vanityZ);
  round(1.03, .07, .73, .025, white, vanityX, .81, vanityZ);
  const bowl = mesh(new THREE.CylinderGeometry(.29, .18, .105, 42), ceramic, vanityX, .87, vanityZ);
  bowl.name = "BathroomSink";
  cyl(.026, .026, .26, hardware, vanityX, 1.04, vanityZ - .27);
  cyl(.018, .018, .27, hardware, vanityX, 1.15, vanityZ - .14).rotation.x = Math.PI / 2;
  // Mirror is attached to the side wall (thin along X), not a floating
  // horizontal slab across the vanity. Its visible surface faces the sink.
  cube(.075, 1.04, 1.01, hardware, right - .086, 1.83, vanityZ);
  cube(.014, 1.0, 1.0, mirror, right - .139, 1.83, vanityZ).name = "BathroomMirror";
  // Toilet with tank, seat, lid and flush plate: positioned at rear/right.
  const toiletX = right - .69;
  const toiletZ = back - .92;
  round(.58, .42, .69, .19, ceramic, toiletX, .31, toiletZ);
  round(.60, .075, .58, .11, white, toiletX, .55, toiletZ - .035);
  round(.60, .10, .18, .05, ceramic, toiletX, .74, toiletZ + .29);
  round(.61, .64, .20, .06, ceramic, toiletX, .78, toiletZ + .36);
  cube(.13, .035, .075, hardware, toiletX, 1.125, toiletZ + .26);
  // Walk-in glass shower on the left rear of the ensuite.
  const showerX = left + .77;
  const showerZ = back - .92;
  cube(1.34, .10, 1.57, white, showerX, .065, showerZ);
  const showerGlass = cube(.018, 2.06, 1.48, glass, showerX + .71, 1.1, showerZ);
  showerGlass.castShadow = false;
  cube(.035, 2.06, .035, hardware, showerX + .72, 1.1, showerZ - .72);
  cube(.035, 2.06, .035, hardware, showerX + .72, 1.1, showerZ + .72);
  cube(.035, .04, 1.48, hardware, showerX + .71, 2.11, showerZ);
  cyl(.024, .024, 1.75, hardware, left + .18, 1.16, back - .50);
  const showerHead = cyl(.17, .17, .034, hardware, left + .42, 2.12, back - .50);
  showerHead.rotation.z = Math.PI / 2;
  cube(.045, .21, .12, hardware, left + .135, 1.18, back - .70);
  // Heating rail and towels near the entrance.
  const railZ = rearZ + .72;
  for (const y of [1.13, 1.49]) cube(.032, .032, .72, hardware, left + .105, y, railZ);
  for (const z of [railZ - .23, railZ + .23]) cube(.04, .58, .035, hardware, left + .105, 1.31, z);
  round(.055, .67, .48, .015, towel, left + .17, 1.01, railZ);
  // Distinct but grounded styling by room tier (not arbitrary new fixtures).
  if (suite) {
    round(.60, .38, .38, .055, cabinet, centerX - .04, .25, back - .42);
  } else if (deluxe) {
    round(.45, .20, .36, .04, cabinet, centerX - .08, .22, back - .36);
  }

  let target = 0;
  let opened = false;
  function isNear(cameraPos) {
    return Math.abs(cameraPos.x - doorX) < 1.45 && Math.abs(cameraPos.z - rearZ) < 1.85;
  }
  function toggle(cameraPos) {
    if (!isNear(cameraPos)) return false;
    // Never swing closed while someone is in the doorway or inside the bathroom.
    if (opened && cameraPos.z > rearZ - .35) return false;
    opened = !opened;
    target = opened ? -Math.PI * .55 : 0;
    return true;
  }
  function update(dt) {
    const blend = 1 - Math.exp(-5.8 * dt);
    hinge.rotation.y += (target - hinge.rotation.y) * blend;
  }
  // A dedicated doorway corridor bridges the existing camera clamp and
  // bathroom opening. Without this, the Deluxe camera stops 25 cm before
  // reaching the door, despite it being open.
  const fixtureBounds = [
    [vanityX - .56, vanityX + .56, vanityZ - .43, vanityZ + .43],
    [toiletX - .39, toiletX + .39, toiletZ - .49, toiletZ + .57],
    [showerX - .74, showerX + .76, showerZ - .82, showerZ + .82],
  ];
  function isBathroomPosition(x, z, radius) {
    return ensuitePassable({
      x, z, radius, opened, rearZ, doorX, doorWidth,
      left, right, back, fixtureBounds
    });
  }
  return { floor, door, knob, knobBack, isNear, toggle, update, isBathroomPosition, isOpen: () => opened,
    reset: () => { opened = false; target = 0; hinge.rotation.y = 0; },
    containsDoorHit: (object) => object === door || object === knob || object === knobBack,
    isInside: (point) => point.z > rearZ + .25,
    rearZ, doorX };
}
