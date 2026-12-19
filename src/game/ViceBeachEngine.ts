import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Socket } from 'socket.io-client';
import { playSound } from './audio';
import {
  HAIRSTYLES,
  POIS,
  SAFEHOUSE_GARAGE_POS,
  SKIN_COLORS,
  type CharacterData,
  type HeistHudState,
  type InventoryItem,
  type Keybinds,
  type LivePlayerState,
  type POI,
  type PlayerProfile,
  type Territory,
  type VehicleState,
} from './constants';
import {
  buildBeachUmbrella,
  buildBoat,
  buildBusStop,
  buildBushPlanter,
  buildCharacterMesh,
  buildCloudCluster,
  buildFireHydrant,
  buildLifeguardTower,
  buildPalmTree,
  buildParkFountain,
  buildStreetBench,
  buildTrashCan,
  buildVehicleMesh,
  buildWeaponMesh,
  createAsphaltTexture,
  createBuildingFacadeTexture,
  createContactShadowTexture,
  createGrassTexture,
  createSandTexture,
  createSidewalkTexture,
  isSoftwareGl,
  type CharacterRig,
  type VehicleRig,
} from './models';
import { computeGpsRoute, drawRadarMap, getGpsSummary } from './radar';

export interface TouchInputState {
  joyX: number;
  joyY: number;
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  aim: boolean;
  firing: boolean;
  steer: number;
  gas: boolean;
  brake: boolean;
  hb: boolean;
}

export interface EngineCallbacks {
  onNearestPoi: (poi: POI | null) => void;
  onVehicleChange: (vehicleId: string | null, speedKmh: number, hpPct: number) => void;
  onToast: (msg: string) => void;
  onWeaponAmmoChange: (weaponId: string, ammo: number, reserve: number) => void;
  onOpenModalRequest: (type: 'pause' | 'map' | 'inventory' | 'wheel' | 'chat') => void;
  onStartRobbery: (poi: POI) => void;
  onOpenCharCreator: () => void;
  onOpenShop: (poi: POI) => void;
  onOpenDealership: () => void;
  onTimeUpdate: (clock: string, phase: string) => void;
  onAimChange: (aiming: boolean) => void;
  onShotFired: () => void;
  onHitMarker: () => void;
  onHeistHud: (hud: HeistHudState | null) => void;
  onOpenLockpick: (label: string) => void;
  onGpsUpdate: (info: { distanceM: number; cardinal: string; streetHint: string } | null) => void;
  onApartmentHud: (info: { ownerUserId: number; ownerUsername: string; isOwner: boolean } | null) => void;
  onApartmentExitPrompt: () => void;
  onStoreGarageVehicle: (v: VehicleState) => void;
}

interface RemotePlayerEntity {
  id: string;
  username: string;
  gangColor: string;
  mesh: THREE.Group;
  targetPos: THREE.Vector3;
  targetRot: number;
  crouching: boolean;
  vehicleId: string | null;
}

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface NpcPed {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  sign: 1 | -1;
  laneCoord: number; // Road center coord (e.g. -240..240 step 80)
  laneOffset: number; // Offset inside asphalt road (±4.6m)
  turnCooldown: number;
  panicTimer: number;
  ragdoll: boolean;
  ragdollTimer: number;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  limbSpin: number[];
}

interface NpcCar {
  id: string;
  mesh: THREE.Group;
  axis: 'x' | 'z';
  speed: number;
  cat: 'sedan' | 'suv' | 'truck';
  subtype: string;
  color: string;
  driverColor: string;
}

interface SecurityGuard {
  mesh: THREE.Group;
  hp: number;
  alive: boolean;
  cd: number;
}

interface PickupNode {
  id: string;
  mesh: THREE.Mesh;
  x: number;
  z: number;
  active: boolean;
}

interface FlyingBullet {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  hitPoint: THREE.Vector3;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface InteriorGuard {
  mesh: THREE.Group;
  hp: number;
  alive: boolean;
  shootCd: number;
  tackleCd: number;
  ragdoll: boolean;
  ragdollTimer: number;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
}

interface InteriorCashier {
  mesh: THREE.Group;
  handsUp: boolean;
}

interface InteriorDrawer {
  id: 'drawer_1' | 'drawer_2';
  x: number;
  z: number;
  cap: number;
  grabbed: number;
  ready: number; // 0..1 money pushed onto counter
  cashMesh: THREE.Mesh;
}

interface PushDoorEntry {
  poi: POI;
  x: number;
  z: number;
  pivotL: THREE.Group;
  pivotR: THREE.Group;
  openAngle: number;
}

const INTERIOR_ORIGIN_X = 1200;
const INTERIOR_ORIGIN_Z = 1200;
const APARTMENT_ORIGIN_X = 2400;
const APARTMENT_ORIGIN_Z = 2400;

// Pre-allocated math helpers outside the render loop
const _tmpVec = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _tmpCamForward = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _tmpMuzzle = new THREE.Vector3();
const _tmpColor = new THREE.Color();

// Morning -> Midday -> Sunset -> Night sky keyframes (zenith + warm horizon + cloud tint)
const SKY_KEYS: Array<{
  hour: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  cloud: THREE.Color;
  sun: THREE.Color;
  sunInt: number;
  hemiInt: number;
}> = [
  { hour: 0, zenith: new THREE.Color('#050817'), horizon: new THREE.Color('#131b38'), cloud: new THREE.Color('#1e2942'), sun: new THREE.Color('#818cf8'), sunInt: 0.24, hemiInt: 0.36 },
  { hour: 5, zenith: new THREE.Color('#12163b'), horizon: new THREE.Color('#6b3b66'), cloud: new THREE.Color('#4c3d63'), sun: new THREE.Color('#f472b6'), sunInt: 0.42, hemiInt: 0.46 },
  { hour: 6.5, zenith: new THREE.Color('#2c5c9e'), horizon: new THREE.Color('#f59e6b'), cloud: new THREE.Color('#ffd6b3'), sun: new THREE.Color('#ffd29c'), sunInt: 0.96, hemiInt: 0.68 },
  { hour: 9, zenith: new THREE.Color('#2874c4'), horizon: new THREE.Color('#9cd3f2'), cloud: new THREE.Color('#ffffff'), sun: new THREE.Color('#fff7e0'), sunInt: 1.24, hemiInt: 0.8 },
  { hour: 13, zenith: new THREE.Color('#1e69c2'), horizon: new THREE.Color('#8bcdf2'), cloud: new THREE.Color('#ffffff'), sun: new THREE.Color('#ffffff'), sunInt: 1.38, hemiInt: 0.88 },
  { hour: 16.5, zenith: new THREE.Color('#2e6eb8'), horizon: new THREE.Color('#d2c2e0'), cloud: new THREE.Color('#ffe8d6'), sun: new THREE.Color('#ffe0b2'), sunInt: 1.15, hemiInt: 0.74 },
  { hour: 18.5, zenith: new THREE.Color('#302c63'), horizon: new THREE.Color('#f97348'), cloud: new THREE.Color('#ffad87'), sun: new THREE.Color('#ffa25c'), sunInt: 0.94, hemiInt: 0.58 },
  { hour: 20, zenith: new THREE.Color('#0c102b'), horizon: new THREE.Color('#282552'), cloud: new THREE.Color('#2a2b4d'), sun: new THREE.Color('#818cf8'), sunInt: 0.34, hemiInt: 0.42 },
  { hour: 24, zenith: new THREE.Color('#050817'), horizon: new THREE.Color('#131b38'), cloud: new THREE.Color('#1e2942'), sun: new THREE.Color('#818cf8'), sunInt: 0.24, hemiInt: 0.36 },
];

const _tmpZenith = new THREE.Color();
const _tmpHorizon = new THREE.Color();
const _tmpCloud = new THREE.Color();
const ROAD_COORDS = [-240, -160, -80, 0, 80, 160, 240];

export class ViceBeachEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private socket: Socket;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome!: THREE.Mesh;
  private skyUniforms!: { uZenith: { value: THREE.Color }; uHorizon: { value: THREE.Color } };
  private clouds: Array<{ mesh: THREE.Group; speed: number; baseY: number }> = [];
  private cloudMat!: THREE.MeshLambertMaterial;
  private sunDisc: THREE.Mesh;
  private sunHalo: THREE.Mesh;
  private moonDisc: THREE.Mesh;
  private starField: THREE.Points;
  private rainSystem: THREE.Points | null = null;
  private streetBulbMats: THREE.MeshBasicMaterial[] = [];
  private boats: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
  private pmremGenerator: THREE.PMREMGenerator;
  private contactShadowTex: THREE.CanvasTexture;

  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private netTimer = 0;
  private uiTimer = 0;

  private graphicsQuality: 'low' | 'medium' | 'high';
  private profile: PlayerProfile;
  private friendlyFireOff = false;
  private modalOpen = false;
  private equippedWeapon = 'glock';
  private firstPerson = false;
  private aiming = false;
  private mouseFiring = false;
  private reloading = false;
  private lastAttackTime = 0;
  private timeOfDay = 7.5;
  private currentWeather = 'sunny';
  private recoilKick = 0;
  private armRaiseTimer = 0;

  private myMesh: THREE.Group | null = null;
  private myShadow: THREE.Mesh | null = null;
  private myPos = new THREE.Vector3(80, 0.04, 10);
  private myVelY = 0;
  private myYaw = 0;
  private camYaw = 0;
  private camPitch = 0.22;
  private camPosCurrent = new THREE.Vector3(80, 4, 48);
  private inVehicleId: string | null = null;
  private waypoint: { x: number; z: number } | null = null;
  private territories: Territory[] = [];

  private remotePlayers = new Map<string, RemotePlayerEntity>();
  private vehicleStates = new Map<string, VehicleState>();
  private vehicleMeshes = new Map<string, THREE.Group>();
  private npcPeds: NpcPed[] = [];
  private npcCars: NpcCar[] = [];
  private colliders: ColliderBox[] = [];
  private pickups: PickupNode[] = [];
  private guards: SecurityGuard[] = [];
  private trafficBulbs: Array<{ red: THREE.Mesh; green: THREE.Mesh; axis: 'x' | 'z' }> = [];
  private territoryRings = new Map<string, THREE.Mesh>();
  private bullets: FlyingBullet[] = [];
  private sparks: SparkParticle[] = [];
  private bulletGeo = new THREE.CapsuleGeometry(0.055, 0.42, 4, 6);
  private bulletCoreMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  private bulletGlowMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.72 });
  private sparkGeo = new THREE.SphereGeometry(0.07, 5, 5);

  // Interior Heist state
  private inInterior = false;
  private currentHeistPoi: POI | null = null;
  private outdoorReturnPos = new THREE.Vector3(80, 0.04, 10);
  private interiorGroup: THREE.Group | null = null;
  private interiorColliders: ColliderBox[] = [];
  private interiorGuards: InteriorGuard[] = [];
  private interiorCashiers: InteriorCashier[] = [];
  private interiorDrawers: InteriorDrawer[] = [];
  private interiorSafePos: { x: number; z: number } | null = null;
  private safeDoorMesh: THREE.Mesh | null = null;
  private safeLooted = false;
  private vaultDoorPivot: THREE.Group | null = null;
  private vaultDoorColliderIdx = -1;
  private vaultC4Mesh: THREE.Mesh | null = null;
  private vaultC4Timer = 0;
  private vaultOpen = false;
  private vaultLooted = false;
  private vaultPos: { x: number; z: number } | null = null;
  private exitDoorPos: { x: number; z: number } | null = null;
  private tellersThreatened = false;
  private bagCash = 0;
  private tackled = false;
  private tacklingGuard: InteriorGuard | null = null;
  private tackleProgress = 0;
  private tackleDmgTimer = 0;
  private heistHudTimer = 0;
  private pendingEnterPoi: POI | null = null;
  private pushDoors: PushDoorEntry[] = [];
  private exitDoorPivotL: THREE.Group | null = null;
  private exitDoorPivotR: THREE.Group | null = null;
  private doorCooldown = 0;
  private shopCounterPos: { x: number; z: number } | null = null;
  private gpsBeacon: THREE.Group | null = null;
  private gpsArrow: THREE.Group | null = null;
  private inApartment = false;
  private apartmentOwnerInfo: { ownerUserId: number; ownerUsername: string; isOwner: boolean } | null = null;
  private wardrobePos: { x: number; z: number } | null = null;
  private garageStoreCooldown = 0;
  private garageBayPad: THREE.Mesh | null = null;

  private keys: Record<string, boolean> = {};
  public touch: TouchInputState = {
    joyX: 0,
    joyY: 0,
    sprint: false,
    jump: false,
    crouch: false,
    aim: false,
    firing: false,
    steer: 0,
    gas: false,
    brake: false,
    hb: false,
  };

  constructor(options: {
    container: HTMLElement;
    socket: Socket;
    profile: PlayerProfile;
    graphicsQuality: 'low' | 'medium' | 'high';
    callbacks: EngineCallbacks;
  }) {
    this.container = options.container;
    this.socket = options.socket;
    this.profile = options.profile;
    this.graphicsQuality = options.graphicsQuality;
    this.callbacks = options.callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && this.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    const dpr = isSoftwareGl || this.graphicsQuality === 'low' ? 1 : Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !isSoftwareGl && this.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#6bbce8');
    const fogDist = this.graphicsQuality === 'low' ? 280 : this.graphicsQuality === 'medium' ? 460 : 660;
    this.scene.fog = new THREE.Fog('#9cd3f2', 110, fogDist);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.2, fogDist + 480);

    // Gradient sky dome shader (zenith -> horizon haze)
    this.skyUniforms = {
      uZenith: { value: new THREE.Color('#2874c4') },
      uHorizon: { value: new THREE.Color('#9cd3f2') },
    };
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(760, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = normalize(position);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;
          void main() {
            float h = clamp(vWorldPos.y, 0.0, 1.0);
            float t = pow(h, 0.55);
            vec3 col = mix(uHorizon, uZenith, t);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    this.scene.add(this.skyDome);

    // Drifting fluffy cloud clusters
    this.cloudMat = new THREE.MeshLambertMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
      fog: false,
    });
    const cloudCount = this.graphicsQuality === 'low' ? 12 : 24;
    for (let i = 0; i < cloudCount; i++) {
      const c = buildCloudCluster(this.cloudMat);
      const baseY = 105 + Math.random() * 55;
      c.position.set((Math.random() - 0.5) * 680, baseY, (Math.random() - 0.5) * 680);
      this.scene.add(c);
      this.clouds.push({ mesh: c, speed: 1.8 + Math.random() * 2.6, baseY });
    }

    // Studio environment map for car paint, chrome & glass
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

    this.hemiLight = new THREE.HemisphereLight('#c4e0ff', '#473d35', 0.8);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffefd2', 1.25);
    this.sunLight.position.set(140, 180, 90);
    if (!isSoftwareGl && this.graphicsQuality !== 'low') {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 460;
      const d = 150;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sunLight);

    // Visible Sun + glowing corona halo, Moon & colorful twinkling Starfield
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fef3c7', fog: false })
    );
    this.sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(32, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fdba74', transparent: true, opacity: 0.28, fog: false })
    );
    this.sunDisc.add(this.sunHalo);
    this.scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(13, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#f1f5f9', fog: false })
    );
    const moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(22, 14, 14),
      new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.18, fog: false })
    );
    this.moonDisc.add(moonHalo);
    this.scene.add(this.moonDisc);

    const starCount = this.graphicsQuality === 'low' ? 650 : 1400;
    const starVerts = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#e0f2fe'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#c7d2fe'),
    ];
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.94 + 0.06);
      const r = 560;
      starVerts[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starVerts[i * 3 + 1] = Math.cos(phi) * r + 20;
      starVerts[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
      const sc = palette[i % palette.length];
      starColors[i * 3] = sc.r;
      starColors[i * 3 + 1] = sc.g;
      starColors[i * 3 + 2] = sc.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starVerts, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 3.1,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        fog: false,
      })
    );
    this.scene.add(this.starField);

    this.contactShadowTex = createContactShadowTexture();
    this.buildWorld();
    this.rebuildMyMesh();
    this.updateSkyCycle(this.timeOfDay, 'sunny');
    this.bindEvents();

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.startLoop();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null) {
    this.minimapCanvas = canvas;
  }

  public setProfile(profile: PlayerProfile) {
    const charChanged = JSON.stringify(profile.character) !== JSON.stringify(this.profile.character);
    const armorChanged = (profile.armor > 0) !== (this.profile.armor > 0);
    this.profile = profile;
    if (charChanged) {
      this.rebuildMyMesh();
      this.syncDuffelVisibility();
    } else if (armorChanged && this.myMesh) {
      const rig = this.myMesh.userData as CharacterRig;
      if (rig?.vestMesh) rig.vestMesh.visible = profile.armor > 0;
    }
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open) {
      document.exitPointerLock?.();
      this.keys = {};
      this.mouseFiring = false;
      this.setAiming(false);
    }
  }

  public setEquippedWeapon(id: string) {
    if (this.equippedWeapon === id) return;
    this.equippedWeapon = id;
    if (this.myMesh) {
      const rig = this.myMesh.userData as CharacterRig;
      rig.armR.remove(rig.wepMesh);
      const nextWep = buildWeaponMesh(id);
      rig.armR.add(nextWep);
      rig.wepMesh = nextWep;
    }
  }

  public setFriendlyFireOff(off: boolean) {
    this.friendlyFireOff = off;
  }

  public setWaypoint(wp: { x: number; z: number } | null) {
    this.waypoint = wp;
    if (!this.gpsBeacon) {
      const grp = new THREE.Group();
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.9, 120, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      pillar.position.y = 60;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.0, 2.7, 32),
        new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25;
      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1, 0),
        new THREE.MeshBasicMaterial({ color: '#facc15' })
      );
      diamond.position.y = 6.5;
      grp.add(pillar, ring, diamond);
      this.scene.add(grp);
      this.gpsBeacon = grp;
    }
    if (!this.gpsArrow) {
      const arr = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 });
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), mat);
      head.rotation.x = Math.PI / 2;
      head.scale.set(1.2, 1, 0.35);
      arr.add(head);
      this.scene.add(arr);
      this.gpsArrow = arr;
    }
    if (wp) {
      this.gpsBeacon.position.set(wp.x, 0, wp.z);
      this.gpsBeacon.visible = !this.inInterior;
      this.gpsArrow.visible = !this.inInterior;
      this.callbacks.onGpsUpdate(getGpsSummary(this.myPos.x, this.myPos.z, wp));
    } else {
      this.gpsBeacon.visible = false;
      this.gpsArrow.visible = false;
      this.callbacks.onGpsUpdate(null);
    }
  }

  public toggleCamera() {
    this.firstPerson = !this.firstPerson;
  }

  public setAiming(aim: boolean) {
    if (this.aiming !== aim) {
      this.aiming = aim;
      this.callbacks.onAimChange(aim);
    }
    if (aim && this.inInterior && !this.tellersThreatened) {
      const w = this.getWeaponItem();
      if (w && w.type === 'gun') {
        this.threatenTellers();
      }
    }
  }

  public getStateForMap() {
    return {
      selfX: this.myPos.x,
      selfZ: this.myPos.z,
      selfYaw: this.myYaw,
      territories: this.territories,
      vehicles: this.vehicleStates.values(),
      remotePlayers: Array.from(this.remotePlayers.values()).map((rp) => ({
        x: rp.targetPos.x,
        z: rp.targetPos.z,
        color: rp.gangColor,
      })),
      waypoint: this.waypoint,
    };
  }

  public applySpawn(x: number, y: number, z: number) {
    if (this.inInterior) {
      this.teardownInterior();
    }
    this.bagCash = 0;
    this.syncDuffelVisibility();
    this.myPos.set(x, y, z);
    this.camPosCurrent.set(x, y + 4, z + 8);
    this.inVehicleId = null;
    if (this.myMesh) this.myMesh.visible = true;
    this.callbacks.onVehicleChange(null, 0, 100);
    this.callbacks.onHeistHud(null);
  }

  public setTerritories(list: Territory[]) {
    this.territories = list;
    for (const t of list) {
      let ring = this.territoryRings.get(t.id);
      if (!ring) {
        ring = new THREE.Mesh(
          new THREE.RingGeometry(t.radius - 1.2, t.radius, 36),
          new THREE.MeshBasicMaterial({
            color: t.owner_color || '#94a3b8',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.45,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(t.x, 0.2, t.z);
        this.scene.add(ring);
        this.territoryRings.set(t.id, ring);
      } else {
        (ring.material as THREE.MeshBasicMaterial).color.set(t.owner_color || '#94a3b8');
      }
    }
  }

  public applyWorldEnv(tod: number, weather: string) {
    this.timeOfDay = tod;
    this.currentWeather = weather;
    this.updateSkyCycle(tod, weather);
  }

  private updateSkyCycle(hour: number, weather: string) {
    if (this.inInterior) return;
    const h = ((hour % 24) + 24) % 24;
    let a = SKY_KEYS[0];
    let b = SKY_KEYS[1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      if (h >= SKY_KEYS[i].hour && h <= SKY_KEYS[i + 1].hour) {
        a = SKY_KEYS[i];
        b = SKY_KEYS[i + 1];
        break;
      }
    }
    const t = b.hour === a.hour ? 0 : (h - a.hour) / (b.hour - a.hour);
    _tmpZenith.copy(a.zenith).lerp(b.zenith, t);
    _tmpHorizon.copy(a.horizon).lerp(b.horizon, t);
    _tmpCloud.copy(a.cloud).lerp(b.cloud, t);
    if (weather === 'rain') {
      _tmpZenith.lerp(new THREE.Color('#334155'), 0.65);
      _tmpHorizon.lerp(new THREE.Color('#64748b'), 0.65);
      _tmpCloud.lerp(new THREE.Color('#475569'), 0.7);
    }

    this.skyUniforms.uZenith.value.copy(_tmpZenith);
    this.skyUniforms.uHorizon.value.copy(_tmpHorizon);
    this.cloudMat.color.copy(_tmpCloud);
    (this.scene.background as THREE.Color).copy(_tmpHorizon);
    (this.scene.fog as THREE.Fog).color.copy(_tmpHorizon);
    this.skyDome.position.set(this.myPos.x, 0, this.myPos.z);

    const sunInt = THREE.MathUtils.lerp(a.sunInt, b.sunInt, t) * (weather === 'rain' ? 0.55 : 1);
    const hemiInt = THREE.MathUtils.lerp(a.hemiInt, b.hemiInt, t);
    this.sunLight.intensity = sunInt;
    this.sunLight.color.copy(a.sun).lerp(b.sun, t);
    this.hemiLight.intensity = hemiInt;

    // Sun and Moon arc gracefully around the player
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const sunR = 390;
    const sx = Math.cos(sunAngle) * sunR;
    const sy = Math.sin(sunAngle) * sunR;
    this.sunLight.position.set(this.myPos.x + sx * 0.45, Math.max(40, sy * 0.6), this.myPos.z + 90);
    this.sunDisc.position.set(this.myPos.x + sx, sy, this.myPos.z - 160);
    this.sunDisc.visible = sy > -24;

    const moonAngle = sunAngle + Math.PI;
    this.moonDisc.position.set(
      this.myPos.x + Math.cos(moonAngle) * sunR,
      Math.sin(moonAngle) * sunR,
      this.myPos.z - 160
    );
    this.moonDisc.visible = Math.sin(moonAngle) > -10;

    // Stars & streetlamp glow at night/dusk/dawn
    const isDark = h < 6.4 || h > 18.8;
    const starOpacity =
      weather === 'rain'
        ? 0
        : h < 5.2 || h > 20.2
          ? 0.95
          : h < 6.5
            ? Math.max(0, (6.5 - h) / 1.3) * 0.9
            : h > 18.6
              ? Math.max(0, (h - 18.6) / 1.6) * 0.9
              : 0;
    const starMat = this.starField.material as THREE.PointsMaterial;
    starMat.opacity = starOpacity * (0.88 + Math.sin(performance.now() * 0.002) * 0.12);
    this.starField.visible = starOpacity > 0.02;
    this.starField.position.set(this.myPos.x, 0, this.myPos.z);

    const lampHex = isDark ? '#fff3a1' : '#cbd5e1';
    this.streetBulbMats.forEach((m) => m.color.set(lampHex));

    if (this.rainSystem) this.rainSystem.visible = weather === 'rain';
  }

  private getTimePhase(h: number): string {
    if (h >= 5 && h < 7.5) return 'Dawn';
    if (h >= 7.5 && h < 12) return 'Morning';
    if (h >= 12 && h < 16.5) return 'Midday';
    if (h >= 16.5 && h < 19.5) return 'Sunset';
    return 'Night';
  }

  public addRemotePlayer(p: LivePlayerState) {
    if (this.remotePlayers.has(p.id)) return;
    const mesh = buildCharacterMesh(p.character);
    const rig = mesh.userData as CharacterRig;
    if (rig?.vestMesh) rig.vestMesh.visible = (p.armor ?? 0) > 0;
    mesh.position.set(p.x, p.y, p.z);
    mesh.visible = !p.vehicleId;
    this.scene.add(mesh);
    this.remotePlayers.set(p.id, {
      id: p.id,
      username: p.username,
      gangColor: p.gang?.color || '#fb7185',
      mesh,
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      targetRot: p.rotY || 0,
      crouching: !!p.crouching,
      vehicleId: p.vehicleId,
    });
  }

  public removeRemotePlayer(id: string) {
    const rp = this.remotePlayers.get(id);
    if (!rp) return;
    this.scene.remove(rp.mesh);
    this.remotePlayers.delete(id);
  }

  public moveRemotePlayer(d: { id: string; x: number; y: number; z: number; rotY: number; crouching?: boolean }) {
    const rp = this.remotePlayers.get(d.id);
    if (!rp) return;
    rp.targetPos.set(d.x, d.y, d.z);
    rp.targetRot = d.rotY;
    rp.crouching = !!d.crouching;
  }

  public updateRemotePlayer(d: {
    id: string;
    character?: CharacterData;
    gang?: { color: string } | null;
    vehicleId?: string | null;
    armor?: number;
  }) {
    const rp = this.remotePlayers.get(d.id);
    if (!rp) return;
    if (d.character) {
      const prevVest = (rp.mesh.userData as CharacterRig)?.vestMesh?.visible ?? false;
      this.scene.remove(rp.mesh);
      rp.mesh = buildCharacterMesh(d.character);
      const rig = rp.mesh.userData as CharacterRig;
      if (rig?.vestMesh) rig.vestMesh.visible = d.armor !== undefined ? d.armor > 0 : prevVest;
      rp.mesh.position.copy(rp.targetPos);
      this.scene.add(rp.mesh);
    } else if (d.armor !== undefined) {
      const rig = rp.mesh.userData as CharacterRig;
      if (rig?.vestMesh) rig.vestMesh.visible = d.armor > 0;
    }
    if (d.gang !== undefined) rp.gangColor = d.gang?.color || '#fb7185';
    if (d.vehicleId !== undefined) rp.vehicleId = d.vehicleId;
    rp.mesh.visible = !rp.vehicleId;
  }

  public removeVehicle(vehicleId: string) {
    const mesh = this.vehicleMeshes.get(vehicleId);
    if (mesh) {
      this.scene.remove(mesh);
      this.vehicleMeshes.delete(vehicleId);
    }
    this.vehicleStates.delete(vehicleId);
    if (this.inVehicleId === vehicleId) {
      this.inVehicleId = null;
      this.callbacks.onVehicleChange(null, 0, 100);
      if (this.myMesh) this.myMesh.visible = !this.firstPerson;
      if (this.myShadow) this.myShadow.visible = !this.firstPerson;
    }
  }

  public syncVehicle(v: VehicleState) {
    this.vehicleStates.set(v.id, v);
    let mesh = this.vehicleMeshes.get(v.id);
    if (!mesh) {
      mesh = buildVehicleMesh(v);
      this.scene.add(mesh);
      this.vehicleMeshes.set(v.id, mesh);
    }
    if (v.id !== this.inVehicleId) {
      mesh.position.set(v.x, v.y, v.z);
      mesh.rotation.y = v.rotY;
    }
    const dmgRatio = 1 - v.hp / (v.maxHp || 100);
    const ud = mesh.userData as VehicleRig;
    ud.bodyMat.color.copy(ud.baseColor).lerp(_tmpColor.set('#27272a'), Math.min(0.75, dmgRatio));
    ud.body.rotation.z = dmgRatio * 0.12;
    ud.hl1.visible = v.hp > v.maxHp * 0.55;
    ud.hl2.visible = v.hp > v.maxHp * 0.35;
    ud.smoke.visible = v.hp < v.maxHp * 0.4;
  }

  /**
   * Spawns a visible 3D glowing bullet projectile flying from origin along dir,
   * plus a muzzle flash burst and an impact spark burst on arrival.
   */
  public spawnTracer(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    remote = false,
    weapon = 'Glock',
    hitDistance = 68
  ) {
    if (remote) playSound(weapon.toLowerCase().includes('blade') ? 'melee' : 'shoot');
    if (weapon.toLowerCase().includes('blade')) return;

    const start = new THREE.Vector3(origin.x, origin.y, origin.z);
    const direction = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
    const target = start.clone().addScaledVector(direction, hitDistance);

    // Muzzle flash burst
    const flashMat = new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.95 });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashMat);
    flash.position.copy(start);
    this.scene.add(flash);
    window.setTimeout(() => {
      this.scene.remove(flash);
      flash.geometry.dispose();
      flashMat.dispose();
    }, 55);

    // Visible 3D bullet projectile (brass core + glowing elongated tail)
    const bulletGrp = new THREE.Group();
    const core = new THREE.Mesh(this.bulletGeo, this.bulletCoreMat);
    core.rotation.x = Math.PI / 2;
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 2.2, 6), this.bulletGlowMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.z = -1.1;
    bulletGrp.add(core, glow);
    bulletGrp.position.copy(start);
    bulletGrp.lookAt(target);
    this.scene.add(bulletGrp);

    const speed = 115; // Fast enough to feel punchy, slow enough to clearly SEE the bullet flying!
    const maxLife = Math.max(0.08, Math.min(0.85, hitDistance / speed));
    this.bullets.push({
      mesh: bulletGrp,
      vel: direction.multiplyScalar(speed),
      life: 0,
      maxLife,
      hitPoint: target,
    });
  }

  private spawnImpactSparks(point: THREE.Vector3) {
    const colors = ['#fde047', '#fb923c', '#ffffff'];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 });
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.copy(point);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 5, (Math.random() - 0.5) * 8),
        life: 0.25 + Math.random() * 0.15,
      });
    }
  }

  public rotateCameraByDelta(dx: number, dy: number) {
    this.camYaw -= dx;
    this.camPitch = Math.max(-0.42, Math.min(1.0, this.camPitch + dy));
  }

  public spawnHeistGuards(poi: POI) {
    playSound('alarm');
    for (let i = 0; i < 2; i++) {
      const gm = buildCharacterMesh({
        skinColor: '#c68642',
        height: 'medium',
        build: 'muscular',
        hairstyle: 'buzz',
        hairColor: '#111111',
        shirtColor: '#1e3a8a',
        pantsColor: '#0f172a',
        shoesColor: '#111111',
        hat: 'cap',
        outfitStyle: 'jacket',
      });
      gm.position.set(poi.x + (i === 0 ? -4 : 4), 0, poi.z - 4);
      this.scene.add(gm);
      this.guards.push({ mesh: gm, hp: 60, alive: true, cd: 0.8 });
    }
  }

  private buildWorld() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const asphaltTex = createAsphaltTexture(maxAniso);
    const sidewalkTex = createSidewalkTexture(maxAniso);
    const grassTex = createGrassTexture(maxAniso);

    // Base ground extending out to the horizon fog
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800),
      new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.96, metalness: 0.0 })
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.02;
    baseGround.receiveShadow = !isSoftwareGl;
    this.scene.add(baseGround);

    // Raised Gray Concrete Sidewalk Slabs for EVERY city block between roads
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const curbMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.92 });
    const blockCenters = [-200, -120, -40, 40, 120, 200];

    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        // Leave canal channel clear at z = 40..70
        if (bz === 40) {
          // North strip above canal
          const northWalk = new THREE.Mesh(new THREE.BoxGeometry(64, 0.16, 18), sidewalkMat);
          northWalk.position.set(bx, 0.08, 17);
          northWalk.receiveShadow = !isSoftwareGl;
          this.scene.add(northWalk);
          continue;
        }
        const block = new THREE.Mesh(new THREE.BoxGeometry(64, 0.18, 64), sidewalkMat);
        block.position.set(bx, 0.09, bz);
        block.receiveShadow = !isSoftwareGl;
        this.scene.add(block);

        // Flush concrete curb edge strictly aligned inside road border
        const curb = new THREE.Mesh(new THREE.BoxGeometry(64.0, 0.12, 64.0), curbMat);
        curb.position.set(bx, 0.05, bz);
        this.scene.add(curb);
      }
    }

    // Also add gray concrete sidewalks along the outer West/North/South edges
    const edgeWest = new THREE.Mesh(new THREE.BoxGeometry(10, 0.18, 560), sidewalkMat);
    edgeWest.position.set(-253, 0.09, 0);
    this.scene.add(edgeWest);

    // Asphalt Road Grid (16m wide dark charcoal asphalt)
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const yellowMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
    const whiteStripeMat = new THREE.MeshBasicMaterial({ color: '#e5e7eb' });

    for (let x = -240; x <= 240; x += 80) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(16, 600), roadMat);
      r.rotation.x = -Math.PI / 2;
      r.position.set(x, 0.02, 0);
      r.receiveShadow = !isSoftwareGl;
      this.scene.add(r);

      // Double yellow centerline
      const l1 = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 600), yellowMat);
      l1.rotation.x = -Math.PI / 2;
      l1.position.set(x - 0.3, 0.04, 0);
      const l2 = l1.clone();
      l2.position.x = x + 0.3;
      this.scene.add(l1, l2);
    }

    for (let z = -240; z <= 240; z += 80) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(520, 16), roadMat);
      r.rotation.x = -Math.PI / 2;
      r.position.set(0, 0.025, z);
      r.receiveShadow = !isSoftwareGl;
      this.scene.add(r);

      const l1 = new THREE.Mesh(new THREE.PlaneGeometry(520, 0.28), yellowMat);
      l1.rotation.x = -Math.PI / 2;
      l1.position.set(0, 0.045, z - 0.3);
      const l2 = l1.clone();
      l2.position.z = z + 0.3;
      this.scene.add(l1, l2);
    }

    // Zebra crosswalk stripes at every major intersection
    for (let ix = -160; ix <= 160; ix += 80) {
      for (let iz = -160; iz <= 160; iz += 80) {
        if (iz === 80) continue; // skip near canal bridge
        for (let s = -5; s <= 5; s += 2) {
          const zCrossN = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.6), whiteStripeMat);
          zCrossN.rotation.x = -Math.PI / 2;
          zCrossN.position.set(ix + s, 0.05, iz - 10);
          const zCrossS = zCrossN.clone();
          zCrossS.position.z = iz + 10;
          const xCrossE = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), whiteStripeMat);
          xCrossE.rotation.x = -Math.PI / 2;
          xCrossE.position.set(ix + 10, 0.05, iz + s);
          const xCrossW = xCrossE.clone();
          xCrossW.position.x = ix - 10;
          this.scene.add(zCrossN, zCrossS, xCrossE, xCrossW);
        }
      }
    }

    // Beach, Boardwalk & Ocean (clear east of x=240 coastal road which ends at 248)
    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 1400),
      new THREE.MeshStandardMaterial({ map: createSandTexture(maxAniso), roughness: 0.96, metalness: 0.0 })
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(334, 0.03, 0);
    beach.receiveShadow = !isSoftwareGl;
    this.scene.add(beach);

    const boardwalk = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.22, 900),
      new THREE.MeshStandardMaterial({ color: '#9a7856', roughness: 0.88 })
    );
    boardwalk.position.set(254, 0.1, 0);
    this.scene.add(boardwalk);

    // Beach umbrellas, loungers & lifeguard towers
    const umbColors = ['#ec4899', '#06b6d4', '#facc15', '#fb7185', '#10b981'];
    for (let z = -220; z <= 220; z += 44) {
      const umb = buildBeachUmbrella(umbColors[Math.abs(z) % umbColors.length]);
      umb.position.set(272 + (Math.abs(z) % 18), 0.03, z);
      this.scene.add(umb);
    }
    const tower1 = buildLifeguardTower();
    tower1.position.set(295, 0.03, -80);
    const tower2 = buildLifeguardTower();
    tower2.position.set(295, 0.03, 120);
    this.scene.add(tower1, tower2);

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 1800),
      new THREE.MeshPhysicalMaterial({ color: '#0369a1', roughness: 0.14, metalness: 0.12, clearcoat: 0.7 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(820, -0.22, 0);
    this.scene.add(ocean);

    // Bobbing boats in the ocean & canal
    [
      [415, -140, '#ec4899'],
      [430, 10, '#06b6d4'],
      [405, 165, '#facc15'],
      [-80, 55, '#ef4444'],
      [80, 55, '#10b981'],
    ].forEach(([bx, bz, col], idx) => {
      const boat = buildBoat(col as string);
      boat.position.set(bx as number, -0.15, bz as number);
      boat.rotation.y = (bx as number) > 300 ? 0.2 : Math.PI / 2;
      this.scene.add(boat);
      this.boats.push({ mesh: boat, baseY: -0.15, phase: idx * 1.3 });
    });

    // Canal water strictly BELOW road deck (zero z-fighting!) + flush bridges on ALL 7 north-south roads
    const canal = new THREE.Mesh(
      new THREE.PlaneGeometry(1100, 32),
      new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.14, metalness: 0.12, clearcoat: 0.8 })
    );
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(0, -0.25, 55);
    this.scene.add(canal);

    const seawallMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    const bridgeRailMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.45, metalness: 0.4 });
    ROAD_COORDS.forEach((bx) => {
      // Flush concrete deck supporting the asphalt road over the canal
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.34, 34), seawallMat);
      bridge.position.set(bx, -0.15, 55);
      this.scene.add(bridge);
      // Side guardrails safely OUTSIDE the 16m road lanes (at bx ± 9.2)
      const railL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 34), bridgeRailMat);
      railL.position.set(bx - 9.2, 0.5, 55);
      const railR = railL.clone();
      railR.position.x = bx + 9.2;
      this.scene.add(railL, railR);
    });

    // Central Vice Palm Park (filling open central block at x=40, z=-40 -> actually x=120, z=-40)
    const parkLawn = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 58),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 })
    );
    parkLawn.rotation.x = -Math.PI / 2;
    parkLawn.position.set(40, 0.195, -40);
    parkLawn.receiveShadow = !isSoftwareGl;
    this.scene.add(parkLawn);
    const fountain = buildParkFountain();
    fountain.position.set(40, 0.19, -40);
    this.scene.add(fountain);
    this.colliders.push({ minX: 35.8, maxX: 44.2, minZ: -44.2, maxZ: -35.8 });
    [
      [30, -40, Math.PI / 2],
      [50, -40, -Math.PI / 2],
      [40, -30, Math.PI],
      [40, -50, 0],
    ].forEach(([bx, bz, rot]) => {
      const bench = buildStreetBench();
      bench.position.set(bx, 0.19, bz);
      bench.rotation.y = rot;
      this.scene.add(bench);
    });
    [
      [20, -20],
      [60, -20],
      [20, -60],
      [60, -60],
    ].forEach(([tx, tz]) => {
      const p = buildPalmTree();
      p.position.set(tx, 0.18, tz);
      this.scene.add(p);
    });

    // Rich Buildings filling EVERY city block (zero empty gray bases!)
    const neonPalette = ['#ec4899', '#06b6d4', '#facc15', '#a855f7', '#22c55e', '#fb7185'];
    const glassWindowMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0c4a6e',
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    const darkFrameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.7 });

    const addBuilding = (x: number, z: number, w: number, h: number, d: number, color: string, neonColor: string | null) => {
      // Skip if overlapping any asphalt road or canal
      if (this.isOnRoadOrCanal(x, z, Math.max(w, d) * 0.42)) return;
      const facadeTex = createBuildingFacadeTexture(color, neonColor, maxAniso);
      const mat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.62, metalness: 0.16 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      b.position.set(x, h / 2, z);
      b.castShadow = !isSoftwareGl;
      b.receiveShadow = !isSoftwareGl;
      this.scene.add(b);
      this.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

      // Actual 3D glossy ground-floor storefront windows on the south street-facing facade
      const winCount = Math.max(2, Math.floor(w / 6));
      for (let i = 0; i < winCount; i++) {
        const wx = x - w * 0.32 + (i * (w * 0.64)) / Math.max(1, winCount - 1);
        const wPane = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.3, 0.16), glassWindowMat);
        wPane.position.set(wx, 1.8, z + d / 2 + 0.04);
        this.scene.add(wPane);
      }

      if (neonColor) {
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.72, 0.38, 2.1),
          new THREE.MeshStandardMaterial({ color: neonColor, roughness: 0.5 })
        );
        awning.position.set(x, 3.6, z + d / 2 + 1.0);
        this.scene.add(awning);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.45, 0.62, d + 0.45),
          new THREE.MeshBasicMaterial({ color: neonColor })
        );
        trim.position.set(x, h - 0.9, z);
        this.scene.add(trim);
      }

      // Stepped Art Deco crown + rooftop AC unit
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.68, 1.4, d * 0.68),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 })
      );
      crown.position.set(x, h + 0.7, z);
      this.scene.add(crown);

      const roofUnit = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.28, 2.2, d * 0.28),
        new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 })
      );
      roofUnit.position.set(x - w * 0.12, h + 1.9, z - d * 0.1);
      this.scene.add(roofUnit);
    };

    const nearAnyPoi = (x: number, z: number, minDist = 17) =>
      Math.hypot(SAFEHOUSE_GARAGE_POS.x - x, SAFEHOUSE_GARAGE_POS.z - 6 - z) < 16 ||
      POIS.some((p) => Math.hypot(p.x - x, p.z - z) < minDist || Math.hypot(p.x - x, p.z - 10 - z) < minDist);

    // POI Buildings with 3D Glossy Windows + Hinged Push-Open Double Doors!
    POIS.forEach((p) => {
      const bz = p.z - 9;
      const facadeTex = createBuildingFacadeTexture('#241f3d', p.color, maxAniso);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(16, 11, 14),
        new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.58, metalness: 0.2 })
      );
      b.position.set(p.x, 5.5, bz);
      b.castShadow = !isSoftwareGl;
      b.receiveShadow = !isSoftwareGl;
      this.scene.add(b);
      this.colliders.push({ minX: p.x - 8, maxX: p.x + 8, minZ: bz - 7, maxZ: bz + 7 });

      // Front Storefront Display Windows (left & right of the push door)
      [-4.9, 4.9].forEach((ox) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 0.22), darkFrameMat);
        frame.position.set(p.x + ox, 2.1, bz + 7.02);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.6, 0.16), glassWindowMat);
        glass.position.set(p.x + ox, 2.1, bz + 7.08);
        const warmGlow = new THREE.Mesh(
          new THREE.PlaneGeometry(3.8, 2.4),
          new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.22 })
        );
        warmGlow.position.set(p.x + ox, 2.1, bz + 7.01);
        this.scene.add(frame, glass, warmGlow);
      });

      // Upper floor 3D window panes
      [-4.5, 0, 4.5].forEach((ox) => {
        const uw = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.16), glassWindowMat);
        uw.position.set(p.x + ox, 7.2, bz + 7.05);
        this.scene.add(uw);
      });

      // Awning / Storefront Marquee over push door
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.42, 2.2),
        new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.3, roughness: 0.4 })
      );
      awning.position.set(p.x, 3.85, bz + 8.0);
      this.scene.add(awning);

      // Physical Hinged Double Push Doors! (walk up to push open & walk straight inside)
      const doorZ = bz + 7.12;
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.3, 0.28), darkFrameMat);
      doorFrame.position.set(p.x, 1.65, doorZ - 0.06);
      this.scene.add(doorFrame);

      const leafMat = new THREE.MeshPhysicalMaterial({
        color: '#dbeafe',
        emissive: p.color,
        emissiveIntensity: 0.18,
        roughness: 0.1,
        metalness: 0.3,
        transparent: true,
        opacity: 0.65,
      });
      const pushBarMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.2 });

      const pivotL = new THREE.Group();
      pivotL.position.set(p.x - 1.55, 0.02, doorZ + 0.08);
      const leafL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.95, 0.12), leafMat);
      leafL.position.set(0.75, 1.5, 0);
      const barL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.18), pushBarMat);
      barL.position.set(0.75, 1.25, 0.08);
      pivotL.add(leafL, barL);

      const pivotR = new THREE.Group();
      pivotR.position.set(p.x + 1.55, 0.02, doorZ + 0.08);
      const leafR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.95, 0.12), leafMat);
      leafR.position.set(-0.75, 1.5, 0);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.18), pushBarMat);
      barR.position.set(-0.75, 1.25, 0.08);
      pivotR.add(leafR, barR);

      this.scene.add(pivotL, pivotR);
      this.pushDoors.push({ poi: p, x: p.x, z: doorZ + 0.4, pivotL, pivotR, openAngle: 0 });

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(16.4, 0.7, 14.4),
        new THREE.MeshBasicMaterial({ color: p.color })
      );
      trim.position.set(p.x, 10.6, bz);
      this.scene.add(trim);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.3, 1.75, 28),
        new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.22, doorZ + 1.15);
      this.scene.add(ring);
    });

    // Adjacent Exterior Parking Garage Bay next to Vice Heights Safehouse (NO interior!)
    {
      const gx = SAFEHOUSE_GARAGE_POS.x;
      const gz = SAFEHOUSE_GARAGE_POS.z;
      const wallMat = new THREE.MeshStandardMaterial({ color: '#1e1b33', roughness: 0.65, metalness: 0.22 });
      const shutterMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.48, metalness: 0.65 });
      const glowMat = new THREE.MeshBasicMaterial({ color: '#a78bfa' });

      // Side walls + back wall + roof (open front bay to drive right in!)
      const gBack = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.6, 0.8), wallMat);
      gBack.position.set(gx, 2.3, gz - 9.2);
      const gDoor = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.6, 0.25), shutterMat);
      gDoor.position.set(gx, 1.85, gz - 8.65);
      const gLeft = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.6, 10.6), wallMat);
      gLeft.position.set(gx - 5.1, 2.3, gz - 4.3);
      const gRight = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.6, 10.6), wallMat);
      gRight.position.set(gx + 5.1, 2.3, gz - 4.3);
      const gRoof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.7, 11.4), wallMat);
      gRoof.position.set(gx, 4.85, gz - 4.3);
      const gTrim = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.35, 0.35), glowMat);
      gTrim.position.set(gx, 4.55, gz + 1.25);

      // Canvas sign texture reading "GARAGE"
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 256;
      signCanvas.height = 64;
      const sctx = signCanvas.getContext('2d');
      if (sctx) {
        sctx.fillStyle = '#0f172a';
        sctx.fillRect(0, 0, 256, 64);
        sctx.strokeStyle = '#a78bfa';
        sctx.lineWidth = 4;
        sctx.strokeRect(4, 4, 248, 56);
        sctx.fillStyle = '#f8fafc';
        sctx.font = 'bold 34px sans-serif';
        sctx.textAlign = 'center';
        sctx.fillText('GARAGE', 128, 44);
      }
      const signTex = new THREE.CanvasTexture(signCanvas);
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 1.4),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      signMesh.position.set(gx, 5.7, gz + 1.25);

      // Drive-in floor pad marker
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(8.2, 6.2),
        new THREE.MeshBasicMaterial({ color: '#8b5cf6', transparent: true, opacity: 0.28, side: THREE.DoubleSide })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(gx, 0.22, gz - 3.6);
      this.garageBayPad = pad;

      const bayRing = new THREE.Mesh(
        new THREE.RingGeometry(2.6, 3.0, 32),
        new THREE.MeshBasicMaterial({ color: '#c4b5fd', side: THREE.DoubleSide })
      );
      bayRing.rotation.x = -Math.PI / 2;
      bayRing.position.set(gx, 0.23, gz - 1.0);

      this.scene.add(gBack, gDoor, gLeft, gRight, gRoof, gTrim, signMesh, pad, bayRing);
      // Collide only with side & back walls — front drive-in bay stays completely open!
      this.colliders.push({ minX: gx - 5.5, maxX: gx + 5.5, minZ: gz - 9.8, maxZ: gz - 8.5 });
      this.colliders.push({ minX: gx - 5.6, maxX: gx - 4.7, minZ: gz - 9.6, maxZ: gz + 1.0 });
      this.colliders.push({ minX: gx + 4.7, maxX: gx + 5.6, minZ: gz - 9.6, maxZ: gz + 1.0 });
    }

    // Populate ALL city blocks densely with district-matched architecture (no empty concrete pads!)
    const subOffsets: Array<[number, number]> = [
      [-16, -15],
      [16, -15],
      [-16, 15],
      [16, 15],
    ];
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        if (bx === 40 && bz === -40) continue; // Central Vice Palm Park
        if (bz === 40) {
          // Coastal canal-front promenade shops & cafes along z = 17
          [-18, 18].forEach((ox, idx) => {
            const sx = bx + ox;
            const sz = 17;
            if (nearAnyPoi(sx, sz, 18)) return;
            addBuilding(sx, sz, 18, 8 + (Math.abs(bx + idx) % 6), 11, idx === 0 ? '#e5d6be' : '#334155', neonPalette[Math.abs(bx + idx) % neonPalette.length]);
          });
          continue;
        }
        subOffsets.forEach(([ox, oz], idx) => {
          const x = bx + ox;
          const z = bz + oz;
          if (nearAnyPoi(x, z, 19)) return;
          const hash = Math.abs(x * 7 + z * 13 + idx * 5);
          if (bx < 0 && bz < 0) {
            // Downtown Skyscrapers (NW)
            addBuilding(x, z, 21, 24 + (hash % 36), 20, hash % 2 === 0 ? '#27354a' : '#384861', neonPalette[hash % neonPalette.length]);
          } else if (bx >= 0 && bz < 0) {
            // Art Deco Towers & Beachfront Condos (NE + x=40 North!)
            addBuilding(x, z, 20, bx === 40 ? 22 + (hash % 20) : 11 + (hash % 14), 18, hash % 2 === 0 ? '#eadac2' : '#d5e3ed', neonPalette[hash % neonPalette.length]);
          } else if (bx < 0) {
            // Urban Apartments & Lofts (SW)
            addBuilding(x, z, 20, 13 + (hash % 14), 18, hash % 2 === 0 ? '#5b5651' : '#4a5568', hash % 3 === 0 ? neonPalette[hash % neonPalette.length] : null);
          } else {
            // Coastal Villas, Townhouses & Modern Suburbs (SE)
            addBuilding(x, z, 18, 8 + (hash % 9), 17, hash % 2 === 0 ? '#dcc2a4' : '#cbd5e1', hash % 4 === 0 ? '#06b6d4' : null);
          }
        });
      }
    }

    // Palm trees cleanly along the wooden boardwalk/beach edge (NOT on x=240 road!)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.75 });
    for (let z = -220; z <= 220; z += 40) {
      const palm = buildPalmTree();
      palm.position.set(264, 0.05, z);
      palm.rotation.y = (z * 0.27) % (Math.PI * 2);
      this.scene.add(palm);

      // Streetlights strictly outside intersections and clear of the canal
      if (z >= 32 && z <= 76) continue;
      if (Math.abs(z % 80) < 16) continue;
      [-9.6, 9.6].forEach((offset) => {
        const bulbMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1' });
        this.streetBulbMats.push(bulbMat);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.4, 6), poleMat);
        pole.position.set(offset, 3.2, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleMat);
        arm.position.set(offset + (offset > 0 ? -0.7 : 0.7), 6.3, z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bulbMat);
        bulb.position.set(offset + (offset > 0 ? -1.4 : 1.4), 6.18, z);
        this.scene.add(pole, arm, bulb);
      });
    }

    // Sidewalk furniture strictly clear of ALL roads, intersections, canal & buildings
    const placePropSafe = (x: number, z: number, build: () => THREE.Group) => {
      if (this.isOnRoadOrCanal(x, z, 1.4) || this.hitsBuilding(x, z, 1.6)) return;
      const m = build();
      m.position.set(x, 0.18, z);
      this.scene.add(m);
    };

    for (let bx = -160; bx <= 160; bx += 80) {
      for (let bz = -160; bz <= 160; bz += 80) {
        if (bz === 80) continue;
        placePropSafe(bx - 12.5, bz + 12.5, buildBushPlanter);
        placePropSafe(bx + 11.2, bz + 12.2, buildTrashCan);
        placePropSafe(bx - 11.0, bz - 11.5, buildFireHydrant);
        if ((bx + bz) % 160 === 0) {
          placePropSafe(bx + 22, bz + 11.4, buildBusStop);
        }
      }
    }

    // Cycling traffic lights on curb corners strictly outside road lanes
    for (const ix of [-80, 0, 80]) {
      for (const iz of [-80, 80]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5.2, 6), poleMat);
        post.position.set(ix + 10.2, 2.6, iz + 10.2);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 0.6), new THREE.MeshStandardMaterial({ color: '#111827' }));
        box.position.set(ix + 10.2, 4.9, iz + 10.2);
        const red = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
        red.position.set(ix + 10.2, 5.25, iz + 10.52);
        const green = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: '#22c55e' }));
        green.position.set(ix + 10.2, 4.55, iz + 10.52);
        this.scene.add(post, box, red, green);
        this.trafficBulbs.push({ red, green, axis: Math.abs(ix) === Math.abs(iz) ? 'z' : 'x' });
      }
    }

    // Pickups strictly on clear sidewalks
    const pickupDefs = [
      { id: 'zombix', x: 25, z: 20, color: '#22c55e' },
      { id: 'zombix', x: -62, z: -20, color: '#22c55e' },
      { id: 'zombix', x: 210, z: 120, color: '#22c55e' },
      { id: 'burger', x: 222, z: 26, color: '#fb7185' },
    ];
    pickupDefs.forEach((pk) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65, 0),
        new THREE.MeshStandardMaterial({ color: pk.color, emissive: pk.color, emissiveIntensity: 0.5, roughness: 0.3 })
      );
      m.position.set(pk.x, 1.05, pk.z);
      this.scene.add(m);
      this.pickups.push({ id: pk.id, mesh: m, x: pk.x, z: pk.z, active: true });
    });

    // Rain particle system
    const rainCount = this.graphicsQuality === 'low' ? 250 : 900;
    const rainGeo = new THREE.BufferGeometry();
    const verts = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount * 3; i += 3) {
      verts[i] = (Math.random() - 0.5) * 160;
      verts[i + 1] = Math.random() * 42;
      verts[i + 2] = (Math.random() - 0.5) * 160;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    this.rainSystem = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({ color: '#bae6fd', size: 0.35, transparent: true, opacity: 0.65 })
    );
    this.rainSystem.visible = false;
    this.scene.add(this.rainSystem);

    // NPC Pedestrians walking ONLY along asphalt road lanes (hittable + ragdoll!)
    const pedCount = this.graphicsQuality === 'low' ? 16 : 30;
    for (let i = 0; i < pedCount; i++) {
      const pm = buildCharacterMesh({
        skinColor: SKIN_COLORS[i % SKIN_COLORS.length],
        height: i % 3 === 0 ? 'tall' : 'medium',
        build: i % 4 === 0 ? 'muscular' : 'average',
        hairstyle: HAIRSTYLES[i % HAIRSTYLES.length][0],
        hairColor: i % 5 === 0 ? '#78350f' : '#111111',
        shirtColor: neonPalette[i % neonPalette.length],
        pantsColor: '#1e293b',
        shoesColor: '#f8fafc',
        outfitStyle: i % 2 === 0 ? 'hoodie' : 'tee',
      });
      (pm.userData as CharacterRig).wepMesh.visible = false;
      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const sign: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const laneCoord = ROAD_COORDS[i % ROAD_COORDS.length];
      const laneOffset = sign * 6.4;
      const along = ((i * 37) % 400) - 200;
      const px = axis === 'z' ? laneCoord + laneOffset : along;
      const pz = axis === 'z' ? along : laneCoord + laneOffset;
      pm.position.set(px, 0.02, pz);
      this.scene.add(pm);
      this.npcPeds.push({
        mesh: pm,
        axis,
        sign,
        laneCoord,
        laneOffset,
        turnCooldown: 1.5,
        panicTimer: 0,
        ragdoll: false,
        ragdollTimer: 0,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        limbSpin: [0, 0, 0, 0],
      });
    }

    // Traffic cars with visible NPC drivers through tinted windows (hijackable!)
    const carCount = this.graphicsQuality === 'low' ? 8 : 16;
    const driverColors = ['#06b6d4', '#ec4899', '#facc15', '#22c55e', '#f97316', '#a855f7'];
    for (let i = 0; i < carCount; i++) {
      const cat: 'sedan' | 'suv' | 'truck' = i % 3 === 0 ? 'suv' : i % 5 === 0 ? 'truck' : 'sedan';
      const subtype = cat === 'sedan' && i % 2 === 0 ? 'Sports Sedan' : cat === 'suv' ? 'City SUV' : cat === 'truck' ? 'Pickup Truck' : 'Sedan';
      const color = neonPalette[i % neonPalette.length];
      const driverColor = driverColors[i % driverColors.length];
      const cm = buildVehicleMesh({ cat, subtype, color, hasDriver: true, driverColor });
      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const lane = ROAD_COORDS[(i + 1) % ROAD_COORDS.length] + 3.2;
      const along = ((i * 53) % 420) - 210;
      cm.position.set(axis === 'z' ? lane : along, 0.03, axis === 'z' ? along : lane);
      this.scene.add(cm);
      this.npcCars.push({
        id: `npc_car_${i + 1}`,
        mesh: cm,
        axis,
        speed: 10.5 + (i % 4) * 2.2,
        cat,
        subtype,
        color,
        driverColor,
      });
    }
  }

  private rebuildMyMesh() {
    if (this.myMesh) this.scene.remove(this.myMesh);
    if (this.myShadow) this.scene.remove(this.myShadow);
    this.myMesh = buildCharacterMesh(this.profile.character, this.equippedWeapon);
    const rig = this.myMesh.userData as CharacterRig;
    if (rig?.vestMesh) rig.vestMesh.visible = (this.profile.armor ?? 0) > 0;
    this.myMesh.position.copy(this.myPos);
    this.scene.add(this.myMesh);

    this.myShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: this.contactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
    );
    this.myShadow.rotation.x = -Math.PI / 2;
    this.myShadow.position.set(this.myPos.x, 0.2, this.myPos.z);
    this.scene.add(this.myShadow);
  }

  private getWeaponItem(): InventoryItem | undefined {
    return (
      this.profile.inventory.find((i) => i.id === this.equippedWeapon) ||
      this.profile.inventory.find((i) => i.type === 'gun' || i.type === 'melee')
    );
  }

  public reloadWeapon() {
    const w = this.getWeaponItem();
    if (!w || w.type !== 'gun' || this.reloading || (w.reserve ?? 0) <= 0) return;
    this.reloading = true;
    playSound('reload');
    this.callbacks.onToast('Reloading...');
    window.setTimeout(() => {
      const magSize = w.id === 'smg' || w.id === 'rifle' ? 30 : w.id === 'shotgun' ? 6 : 15;
      const ammo = w.ammo ?? 0;
      const reserve = w.reserve ?? 0;
      const needed = Math.min(magSize - ammo, reserve);
      w.ammo = ammo + needed;
      w.reserve = reserve - needed;
      this.reloading = false;
      this.callbacks.onWeaponAmmoChange(w.id, w.ammo, w.reserve);
    }, 820);
  }

  public performAttack() {
    if (this.inVehicleId || this.profile.health <= 0 || this.reloading || this.modalOpen) return;
    if (this.inApartment) {
      this.callbacks.onToast('Passive Zone: you cannot shoot inside your Safehouse or from the balcony.');
      return;
    }
    const w = this.getWeaponItem();
    if (!w) return;
    const now = performance.now();
    const cooldown = w.id === 'smg' ? 115 : w.id === 'rifle' ? 135 : w.id === 'shotgun' ? 520 : 210;
    if (now - this.lastAttackTime < cooldown) return;
    this.lastAttackTime = now;

    // Accurate center-screen aim target from camera forward vector (zero parallax offset!)
    this.camera.getWorldDirection(_tmpCamForward).normalize();
    _tmpTarget.copy(this.camera.position).addScaledVector(_tmpCamForward, 85);

    // Compute world muzzle position from right hand offset
    if (this.firstPerson) {
      _tmpMuzzle.copy(this.camera.position).addScaledVector(_tmpCamForward, 0.55);
      _tmpRight.crossVectors(_tmpCamForward, THREE.Object3D.DEFAULT_UP).normalize();
      _tmpMuzzle.addScaledVector(_tmpRight, 0.16);
      _tmpMuzzle.y -= 0.14;
    } else {
      _tmpRight.crossVectors(_tmpCamForward, THREE.Object3D.DEFAULT_UP).normalize();
      _tmpMuzzle.copy(this.myPos).add(new THREE.Vector3(0, 1.44, 0)).addScaledVector(_tmpRight, 0.34).addScaledVector(_tmpCamForward, 0.45);
      this.myYaw = Math.atan2(-_tmpCamForward.x, -_tmpCamForward.z) + Math.PI;
    }

    _tmpDir.copy(_tmpTarget).sub(_tmpMuzzle).normalize();
    const origin = { x: _tmpMuzzle.x, y: _tmpMuzzle.y, z: _tmpMuzzle.z };
    const dir = { x: _tmpDir.x, y: _tmpDir.y, z: _tmpDir.z };

    this.armRaiseTimer = 0.4;

    if (w.type === 'melee') {
      playSound('melee');
      let hitId: string | null = null;
      this.remotePlayers.forEach((rp, id) => {
        if (rp.targetPos.distanceTo(this.myPos) < 3.6) hitId = id;
      });
      // Melee hits NPC pedestrians with ragdoll!
      let hitNpc = false;
      this.npcPeds.forEach((np) => {
        if (!np.ragdoll && np.mesh.position.distanceTo(this.myPos) < 3.2) {
          const knock = _tmpVec.copy(np.mesh.position).sub(this.myPos).normalize().multiplyScalar(9.5);
          this.triggerNpcRagdoll(np, knock, 6.2);
          hitNpc = true;
        }
      });
      if (hitId || hitNpc) this.callbacks.onHitMarker();
      this.socket.emit('combat_attack', {
        weapon: w.name,
        damage: w.damage || 28,
        origin,
        dir,
        targetPlayerId: hitId,
        friendlyFireOff: this.friendlyFireOff,
      });
      return;
    }

    if ((w.ammo ?? 0) <= 0) {
      this.reloadWeapon();
      return;
    }

    w.ammo = (w.ammo ?? 1) - 1;
    this.callbacks.onWeaponAmmoChange(w.id, w.ammo, w.reserve ?? 0);
    this.callbacks.onShotFired();
    this.recoilKick = Math.min(0.06, this.recoilKick + (w.id === 'smg' ? 0.016 : 0.028));
    playSound('shoot');

    // Raycast against remote players, security guards, NPCs & buildings
    let hitDist = 76;
    let hitPlayerId: string | null = null;
    let hitGuard: SecurityGuard | null = null;
    let hitNpc: NpcPed | null = null;

    this.remotePlayers.forEach((rp, id) => {
      _tmpVec.copy(rp.targetPos).setY(rp.targetPos.y + 1.15).sub(_tmpMuzzle);
      const proj = _tmpVec.dot(_tmpDir);
      if (proj > 0 && proj < hitDist) {
        const perpSq = _tmpVec.lengthSq() - proj * proj;
        if (perpSq < 0.85) {
          hitDist = proj;
          hitPlayerId = id;
          hitGuard = null;
          hitNpc = null;
        }
      }
    });

    this.guards.forEach((gd) => {
      if (!gd.alive) return;
      _tmpVec.copy(gd.mesh.position).setY(1.15).sub(_tmpMuzzle);
      const proj = _tmpVec.dot(_tmpDir);
      if (proj > 0 && proj < hitDist) {
        const perpSq = _tmpVec.lengthSq() - proj * proj;
        if (perpSq < 0.9) {
          hitDist = proj;
          hitGuard = gd;
          hitPlayerId = null;
          hitNpc = null;
        }
      }
    });

    let hitInteriorGuard: InteriorGuard | null = null;
    if (this.inInterior) {
      if (!this.tellersThreatened) this.threatenTellers();
      this.interiorGuards.forEach((gd) => {
        if (!gd.alive || gd.ragdoll) return;
        _tmpVec.copy(gd.mesh.position).setY(1.15).sub(_tmpMuzzle);
        const proj = _tmpVec.dot(_tmpDir);
        if (proj > 0 && proj < hitDist) {
          const perpSq = _tmpVec.lengthSq() - proj * proj;
          if (perpSq < 0.95) {
            hitDist = proj;
            hitInteriorGuard = gd;
            hitGuard = null;
            hitPlayerId = null;
            hitNpc = null;
          }
        }
      });
    }

    this.npcPeds.forEach((np) => {
      if (np.ragdoll) return;
      _tmpVec.copy(np.mesh.position).setY(np.mesh.position.y + 1.05).sub(_tmpMuzzle);
      const proj = _tmpVec.dot(_tmpDir);
      if (proj > 0 && proj < hitDist) {
        const perpSq = _tmpVec.lengthSq() - proj * proj;
        if (perpSq < 0.95) {
          hitDist = proj;
          hitNpc = np;
          hitPlayerId = null;
          hitGuard = null;
        }
      }
    });

    const stepSize = 2.0;
    for (let d = 1.5; d < hitDist; d += stepSize) {
      const rx = _tmpMuzzle.x + _tmpDir.x * d;
      const ry = _tmpMuzzle.y + _tmpDir.y * d;
      const rz = _tmpMuzzle.z + _tmpDir.z * d;
      if (ry <= 0.05 || this.hitsBuilding(rx, rz, 0.2)) {
        hitDist = d;
        hitPlayerId = null;
        hitGuard = null;
        hitNpc = null;
        break;
      }
    }

    if (hitPlayerId || hitGuard || hitNpc || hitInteriorGuard) {
      this.callbacks.onHitMarker();
    }
    if (hitNpc) {
      const targetNpc = hitNpc as NpcPed;
      const knock = _tmpVec.copy(_tmpDir).multiplyScalar(11.5);
      this.triggerNpcRagdoll(targetNpc, knock, 6.8);
    }
    if (hitGuard) {
      const targetGuard = hitGuard as SecurityGuard;
      targetGuard.hp -= w.damage || 22;
      if (targetGuard.hp <= 0) {
        targetGuard.alive = false;
        this.scene.remove(targetGuard.mesh);
        this.callbacks.onToast('Security guard neutralized.');
      }
    }
    if (hitInteriorGuard) {
      const ig = hitInteriorGuard as InteriorGuard;
      ig.hp -= w.damage || 24;
      this.spawnImpactSparks(ig.mesh.position.clone().add(new THREE.Vector3(0, 1.1, 0)));
      if (ig.hp <= 0) {
        ig.ragdoll = true;
        ig.ragdollTimer = 4.5;
        ig.vel.copy(_tmpDir).multiplyScalar(8.5);
        ig.vel.y = 4.2;
        ig.angVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9);
        if (this.tacklingGuard === ig) {
          this.tackled = false;
          this.tacklingGuard = null;
          this.tackleProgress = 0;
        }
        this.callbacks.onToast('Guard knocked out!');
      }
    }

    this.spawnTracer(origin, dir, false, w.name, hitDist);

    this.npcPeds.forEach((np) => {
      if (!np.ragdoll && np.mesh.position.distanceTo(this.myPos) < 38) np.panicTimer = 8;
    });

    this.socket.emit('combat_attack', {
      weapon: w.name,
      damage: w.damage || 22,
      origin,
      dir,
      targetPlayerId: hitPlayerId,
      friendlyFireOff: this.friendlyFireOff,
    });
  }

  private triggerNpcRagdoll(np: NpcPed, knockback: THREE.Vector3, upPop = 6.0) {
    np.ragdoll = true;
    np.ragdollTimer = 6.5;
    np.vel.set(knockback.x, upPop, knockback.z);
    np.angVel.set(
      (Math.random() > 0.5 ? 1 : -1) * (4.5 + Math.random() * 4),
      (Math.random() - 0.5) * 6,
      (Math.random() > 0.5 ? 1 : -1) * (3.5 + Math.random() * 4)
    );
    np.limbSpin = [
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 16,
      (Math.random() - 0.5) * 16,
    ];
    this.spawnImpactSparks(np.mesh.position.clone().add(new THREE.Vector3(0, 1.0, 0)));
    playSound('crash');
  }

  public tryEnterOrExitVehicle() {
    if (this.inVehicleId) {
      this.socket.emit('vehicle_exit');
      const cur = this.vehicleStates.get(this.inVehicleId);
      if (cur) {
        this.myPos.x = cur.x - Math.cos(cur.rotY) * 2.3;
        this.myPos.z = cur.z + Math.sin(cur.rotY) * 2.3;
      } else {
        this.myPos.x += 2.6;
      }
      this.inVehicleId = null;
      if (this.myMesh) this.myMesh.visible = !this.firstPerson;
      this.callbacks.onVehicleChange(null, 0, 100);
      return;
    }

    // 1. Try parked / player vehicles first
    let nearest: VehicleState | null = null;
    let minD = 5.8;
    this.vehicleStates.forEach((v) => {
      if (v.driverId) return;
      const d = Math.hypot(v.x - this.myPos.x, v.z - this.myPos.z);
      if (d < minD) {
        minD = d;
        nearest = v;
      }
    });
    if (nearest) {
      const target = nearest as VehicleState;
      this.inVehicleId = target.id;
      const vMesh = this.vehicleMeshes.get(target.id);
      if (vMesh) (vMesh.userData as VehicleRig).driverMesh.visible = false;
      this.socket.emit('vehicle_enter', { vehicleId: target.id });
      this.callbacks.onVehicleChange(target.id, 0, Math.round((target.hp / target.maxHp) * 100));
      this.callbacks.onToast(`Entered ${target.subtype}.`);
      return;
    }

    // 2. Carjack / rob a moving or stopped NPC traffic car & throw the driver out!
    let npcIdx = -1;
    let npcMinD = 6.5;
    this.npcCars.forEach((nc, idx) => {
      const d = Math.hypot(nc.mesh.position.x - this.myPos.x, nc.mesh.position.z - this.myPos.z);
      if (d < npcMinD) {
        npcMinD = d;
        npcIdx = idx;
      }
    });
    if (npcIdx >= 0) {
      const [nc] = this.npcCars.splice(npcIdx, 1);
      const rig = nc.mesh.userData as VehicleRig;
      rig.driverMesh.visible = false;

      // Spawn the thrown-out NPC driver beside the driver's door and ragdoll them across the street!
      const ejectMesh = buildCharacterMesh({
        skinColor: SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)],
        height: 'medium',
        build: 'average',
        hairstyle: 'fade',
        hairColor: '#111827',
        shirtColor: nc.driverColor,
        pantsColor: '#1e293b',
        shoesColor: '#f8fafc',
        outfitStyle: 'tee',
      });
      (ejectMesh.userData as CharacterRig).wepMesh.visible = false;
      const rotY = nc.mesh.rotation.y;
      const sideX = -Math.cos(rotY);
      const sideZ = Math.sin(rotY);
      ejectMesh.position.set(nc.mesh.position.x + sideX * 2.1, 0.35, nc.mesh.position.z + sideZ * 2.1);
      this.scene.add(ejectMesh);

      const ejectedPed: NpcPed = {
        mesh: ejectMesh,
        axis: nc.axis,
        sign: 1,
        laneCoord: nc.axis === 'z' ? nc.mesh.position.x : nc.mesh.position.z,
        laneOffset: 6.4,
        turnCooldown: 4,
        panicTimer: 10,
        ragdoll: false,
        ragdollTimer: 0,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        limbSpin: [0, 0, 0, 0],
      };
      this.npcPeds.push(ejectedPed);
      this.triggerNpcRagdoll(ejectedPed, new THREE.Vector3(sideX * 9.5, 0, sideZ * 9.5), 5.6);

      // Promote the carjacked vehicle into a full drivable VehicleState
      const newId = `hijack_${nc.id}_${Date.now()}`;
      const maxSpeed = nc.subtype === 'Sports Sedan' ? 45 : nc.cat === 'suv' ? 34 : nc.cat === 'truck' ? 29 : 35;
      const hijacked: VehicleState = {
        id: newId,
        cat: nc.cat,
        subtype: nc.subtype,
        color: nc.color,
        maxSpeed,
        accel: nc.subtype === 'Sports Sedan' ? 27 : 19,
        handling: nc.subtype === 'Sports Sedan' ? 3.0 : 2.3,
        hp: 120,
        maxHp: 120,
        x: nc.mesh.position.x,
        y: 0.03,
        z: nc.mesh.position.z,
        rotY,
        driverId: 'self',
        speed: 0,
      };
      this.vehicleStates.set(newId, hijacked);
      this.vehicleMeshes.set(newId, nc.mesh);
      this.inVehicleId = newId;
      this.socket.emit('claim_traffic_vehicle', {
        id: newId,
        cat: hijacked.cat,
        subtype: hijacked.subtype,
        color: hijacked.color,
        maxSpeed: hijacked.maxSpeed,
        accel: hijacked.accel,
        handling: hijacked.handling,
        hp: hijacked.hp,
        x: hijacked.x,
        z: hijacked.z,
        rotY: hijacked.rotY,
      });
      this.callbacks.onVehicleChange(newId, 0, 100);
      this.callbacks.onToast(`Carjacked ${nc.subtype}! Driver thrown out!`);
    }
  }

  private getNearestPoi(): POI | null {
    let best: POI | null = null;
    let minD = 12;
    for (const p of POIS) {
      const d = Math.hypot(p.x - this.myPos.x, p.z - this.myPos.z);
      if (d < minD) {
        minD = d;
        best = p;
      }
    }
    return best;
  }

  public tryInteract() {
    if (this.inInterior) {
      this.handleInteriorInteract();
      return;
    }
    for (const t of this.territories) {
      if (Math.hypot(t.x - this.myPos.x, t.z - this.myPos.z) < 25) {
        this.socket.emit('capture_territory', { territoryId: t.id });
        return;
      }
    }
    const poi = this.getNearestPoi();
    if (!poi) return;
    if (poi.type === 'mechanic') {
      if (!this.inVehicleId) {
        this.callbacks.onToast('Drive a vehicle into Pay-N-Spray to repair it.');
        return;
      }
      this.socket.emit('vehicle_repair', { vehicleId: this.inVehicleId });
    } else if (poi.type === 'clothing' || poi.type === 'barber') {
      this.callbacks.onOpenCharCreator();
    } else if (poi.type === 'hospital') {
      this.socket.emit('use_item', { itemId: 'zombix' });
      playSound('heal');
    } else if (poi.type === 'restaurant' || poi.type === 'police' || poi.type === 'weapons') {
      if (poi.type === 'weapons' && !this.inVehicleId) {
        this.enterInterior(poi);
      } else {
        this.callbacks.onOpenShop(poi);
      }
    } else if (poi.type === 'dealer') {
      this.callbacks.onOpenDealership();
    } else if (poi.type === 'safehouse') {
      if (this.inVehicleId) {
        this.callbacks.onToast('Exit your vehicle (F) or drive into the GARAGE bay next door.');
        return;
      }
      this.socket.emit('apartment_enter', {});
    } else {
      if (this.inVehicleId) {
        this.callbacks.onToast('Exit your vehicle (F) to push through the door.');
        return;
      }
      this.pendingEnterPoi = poi;
      this.socket.emit('heist_enter', { poiId: poi.id });
    }
  }

  private isOnRoadOrCanal(x: number, z: number, pad = 0): boolean {
    for (const r of ROAD_COORDS) {
      if (Math.abs(x - r) < 8.4 + pad || Math.abs(z - r) < 8.4 + pad) return true;
    }
    if (z > 37 - pad && z < 73 + pad) return true;
    return false;
  }

  private hitsBuilding(x: number, z: number, r: number): boolean {
    const list = this.inInterior ? this.interiorColliders : this.colliders;
    for (let i = 0; i < list.length; i++) {
      if (this.inInterior && this.vaultOpen && i === this.vaultDoorColliderIdx) continue;
      const c = list[i];
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
    }
    return false;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (this.tackled && e.code === 'Space') {
      e.preventDefault();
      this.tapBreakFree();
      return;
    }

    this.keys[e.code] = true;
    const kb: Keybinds = this.profile.keybinds;
    if (e.code === 'Escape') this.callbacks.onOpenModalRequest('pause');
    else if (e.code === kb.map) this.callbacks.onOpenModalRequest('map');
    else if (e.code === kb.inventory) this.callbacks.onOpenModalRequest('inventory');
    else if (e.code === kb.camera) this.toggleCamera();
    else if (e.code === kb.vehicle) {
      if (!this.inInterior) this.tryEnterOrExitVehicle();
    }
    else if (e.code === kb.interact) this.tryInteract();
    else if (e.code === kb.reload) this.reloadWeapon();
    else if (e.code === kb.wheel) {
      e.preventDefault();
      this.callbacks.onOpenModalRequest('wheel');
    } else if (e.code === 'Enter') {
      this.callbacks.onOpenModalRequest('chat');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement === this.renderer.domElement) {
      const sens = this.aiming ? 0.0018 : 0.0028;
      this.camYaw -= e.movementX * sens;
      this.camPitch = Math.max(-0.42, Math.min(1.0, this.camPitch + e.movementY * sens));
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.modalOpen) return;
    if (document.pointerLockElement !== this.renderer.domElement) return;
    if (e.button === 0) {
      this.mouseFiring = true;
      this.performAttack();
    }
    if (e.button === 2) this.setAiming(true);
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseFiring = false;
    if (e.button === 2) this.setAiming(false);
  };

  private onCanvasClick = () => {
    if (!this.modalOpen) {
      this.renderer.domElement.requestPointerLock?.();
    }
  };

  private onResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
  };

  private onContextRestored = () => {
    this.startLoop();
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('resize', this.onResize);
    dom.addEventListener('click', this.onCanvasClick);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      this.step(now, dt);
      this.renderer.render(this.scene, this.camera);

      if (isSoftwareGl) this.afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };
    if (isSoftwareGl) this.afterDraw(tick);
    else this.frameId = requestAnimationFrame(tick);
  }

  private step(now: number, dt: number) {
    const kb = this.profile.keybinds;

    // Calm, realistic morning-night cycle (~22 minutes per full 24h day)
    this.timeOfDay = (this.timeOfDay + dt * 0.018) % 24;
    this.updateSkyCycle(this.timeOfDay, this.currentWeather);

    // Drift fluffy clouds gently across the sky
    for (const cl of this.clouds) {
      cl.mesh.position.x += cl.speed * dt;
      if (cl.mesh.position.x > 360) cl.mesh.position.x = -360;
      cl.mesh.position.y = cl.baseY + Math.sin(now * 0.0004 + cl.speed) * 1.5;
    }

    // Hold-to-fire support on PC & mobile
    if (this.mouseFiring || this.touch.firing) {
      this.performAttack();
    }
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 14, dt);
    if (this.armRaiseTimer > 0) this.armRaiseTimer = Math.max(0, this.armRaiseTimer - dt);

    // 1. Player or Vehicle physics
    if (this.inVehicleId && this.vehicleStates.has(this.inVehicleId)) {
      const v = this.vehicleStates.get(this.inVehicleId)!;
      const vm = this.vehicleMeshes.get(this.inVehicleId);
      const gas = !this.modalOpen && (this.keys[kb.forward] || this.touch.gas);
      const brk = !this.modalOpen && (this.keys[kb.backward] || this.touch.brake);
      const steer = !this.modalOpen
        ? (this.keys[kb.left] ? 1 : 0) - (this.keys[kb.right] ? 1 : 0) + this.touch.steer
        : 0;
      const hb = !this.modalOpen && (this.keys[kb.jump] || this.touch.hb);

      if (gas) v.speed += v.accel * dt;
      else if (brk) v.speed -= v.accel * 0.85 * dt;
      else v.speed *= Math.pow(0.28, dt);
      if (hb) v.speed *= Math.pow(0.05, dt);
      v.speed = Math.max(-v.maxSpeed * 0.45, Math.min(v.maxSpeed, v.speed));

      if (Math.abs(v.speed) > 0.4) {
        v.rotY += steer * v.handling * dt * Math.sign(v.speed);
      }

      const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
      const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
      if (!this.hitsBuilding(nx, nz, 1.8) && nx > -300 && nx < 315 && nz > -300 && nz < 300) {
        v.x = nx;
        v.z = nz;
      } else {
        const impact = Math.abs(v.speed);
        if (impact > 8) {
          v.hp = Math.max(0, v.hp - Math.floor(impact * 0.7));
          playSound('crash');
          this.syncVehicle(v);
        }
        v.speed = -v.speed * 0.35;
      }

      this.myPos.set(v.x, 0.04, v.z);
      this.myYaw = v.rotY;
      if (this.myMesh) this.myMesh.visible = false;
      if (this.myShadow) this.myShadow.visible = false;
      if (vm) {
        vm.position.set(v.x, 0.04, v.z);
        vm.rotation.y = v.rotY;
        const vRig = vm.userData as VehicleRig;
        if (vRig.wheels) {
          vRig.wheels.forEach((wh) => {
            wh.rotation.x += v.speed * dt * 1.25;
          });
        }
      }
      // Vehicle vs NPC ragdoll collision!
      const vSpeed = Math.abs(v.speed);
      if (vSpeed > 2.5) {
        this.npcPeds.forEach((np) => {
          if (np.ragdoll) return;
          const dist = Math.hypot(np.mesh.position.x - v.x, np.mesh.position.z - v.z);
          if (dist < 2.6) {
            const push = _tmpVec
              .set(Math.sin(v.rotY) * Math.sign(v.speed), 0, Math.cos(v.rotY) * Math.sign(v.speed))
              .multiplyScalar(Math.max(10, vSpeed * 0.85));
            this.triggerNpcRagdoll(np, push, Math.min(11, 4.5 + vSpeed * 0.25));
            this.callbacks.onHitMarker();
          }
        });
      }
      this.camYaw = THREE.MathUtils.damp(this.camYaw, v.rotY + Math.PI, 2.5, dt);
      // Drive straight into the Safehouse Parking Garage bay to store the car!
      if (this.garageStoreCooldown > 0) this.garageStoreCooldown = Math.max(0, this.garageStoreCooldown - dt);
      const gd = Math.hypot(v.x - SAFEHOUSE_GARAGE_POS.x, v.z - (SAFEHOUSE_GARAGE_POS.z - 2.8));
      if (gd < 4.5 && this.garageStoreCooldown <= 0 && !this.modalOpen) {
        this.garageStoreCooldown = 3.0;
        const storedCopy = { ...v };
        this.callbacks.onStoreGarageVehicle(storedCopy);
      }
      const targetFov = 68 + Math.min(12, Math.abs(v.speed) * 0.28);
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
        this.camera.updateProjectionMatrix();
      }
    } else if (this.profile.health > 0 && this.myMesh) {
      this.myMesh.visible = !this.firstPerson;
      if (this.myShadow) this.myShadow.visible = !this.firstPerson;
      let moveX = 0;
      let moveZ = 0;
      if (!this.modalOpen) {
        if (this.keys[kb.forward]) moveZ -= 1;
        if (this.keys[kb.backward]) moveZ += 1;
        if (this.keys[kb.left]) moveX -= 1;
        if (this.keys[kb.right]) moveX += 1;
        moveX += this.touch.joyX;
        moveZ += this.touch.joyY;
      }
      const sprinting = !this.modalOpen && (this.keys[kb.sprint] || this.touch.sprint);
      const crouching = !this.modalOpen && (this.keys[kb.crouch] || this.touch.crouch);
      const speed = this.aiming ? 5.2 : crouching ? 4.4 : sprinting ? 14 : 8.5;

      const moving = !this.tackled && Math.hypot(moveX, moveZ) > 0.14;
      if (moving) {
        const ang = Math.atan2(moveX, moveZ) + this.camYaw;
        const nx = this.myPos.x + Math.sin(ang) * speed * dt;
        const nz = this.myPos.z + Math.cos(ang) * speed * dt;
        const minX = this.inApartment ? APARTMENT_ORIGIN_X - 18 : this.inInterior ? INTERIOR_ORIGIN_X - 30 : -300;
        const maxX = this.inApartment ? APARTMENT_ORIGIN_X + 18 : this.inInterior ? INTERIOR_ORIGIN_X + 30 : 340;
        const minZ = this.inApartment ? APARTMENT_ORIGIN_Z - 18 : this.inInterior ? INTERIOR_ORIGIN_Z - 30 : -300;
        const maxZ = this.inApartment ? APARTMENT_ORIGIN_Z + 18 : this.inInterior ? INTERIOR_ORIGIN_Z + 30 : 300;
        if (!this.hitsBuilding(nx, nz, 0.5) && nx > minX && nx < maxX && nz > minZ && nz < maxZ) {
          this.myPos.x = nx;
          this.myPos.z = nz;
        }
        if (!this.aiming) this.myYaw = ang;
      }
      if (this.aiming) {
        this.myYaw = this.camYaw + Math.PI;
      }

      // Disable jumping inside apartment so players can never jump off the balcony railing!
      if (!this.inApartment && !this.tackled && !this.modalOpen && (this.keys[kb.jump] || this.touch.jump) && this.myPos.y <= 0.19) {
        this.myVelY = 7.8;
      }
      this.myVelY -= 20 * dt;
      // Stand slightly elevated when on gray sidewalk blocks vs asphalt road
      const groundY = this.getGroundHeight(this.myPos.x, this.myPos.z);
      this.myPos.y = Math.max(groundY, this.myPos.y + this.myVelY * dt);
      if (this.myPos.y <= groundY) this.myVelY = 0;

      this.myMesh.position.copy(this.myPos);
      this.myMesh.rotation.y = this.myYaw;
      this.myMesh.scale.y = crouching ? 0.72 : 1;
      if (this.myShadow) this.myShadow.position.set(this.myPos.x, this.myPos.y + 0.02, this.myPos.z);

      const rig = this.myMesh.userData as CharacterRig;
      const swing = moving ? Math.sin(now * (sprinting ? 0.016 : 0.01)) * 0.62 : 0;
      rig.legL.rotation.x = swing;
      rig.legR.rotation.x = -swing;
      rig.armL.rotation.x = -swing * 0.7;
      // Raise right weapon arm smoothly when aiming or shooting!
      const targetArmX = this.aiming || this.armRaiseTimer > 0 ? -Math.PI * 0.48 + this.camPitch * 0.6 : -swing * 0.6;
      rig.armR.rotation.x = THREE.MathUtils.damp(rig.armR.rotation.x, targetArmX, 16, dt);

      const targetFov = this.aiming ? 50 : sprinting ? 74 : 68;
      if (Math.abs(this.camera.fov - targetFov) > 0.2) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    // 2. Smooth Over-the-Shoulder Camera (keeps crosshair unobstructed!)
    const pitch = this.camPitch - this.recoilKick;
    if (this.firstPerson && !this.inVehicleId) {
      this.camera.position.set(this.myPos.x, this.myPos.y + 1.72, this.myPos.z);
      this.camera.lookAt(
        this.myPos.x - Math.sin(this.camYaw) * 14,
        this.myPos.y + 1.72 - Math.sin(pitch) * 10,
        this.myPos.z - Math.cos(this.camYaw) * 14
      );
    } else {
      const dist = this.inVehicleId ? 10.2 : this.aiming ? 2.5 : 5.4;
      const targetH = this.inVehicleId ? 2.6 : 1.78;
      const shoulderOffset = this.inVehicleId ? 0 : this.aiming ? 0.72 : 0.42;
      _tmpRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

      _tmpVec.set(
        this.myPos.x + Math.sin(this.camYaw) * dist * Math.cos(pitch),
        this.myPos.y + targetH + Math.sin(pitch) * dist * 0.68,
        this.myPos.z + Math.cos(this.camYaw) * dist * Math.cos(pitch)
      ).addScaledVector(_tmpRight, shoulderOffset);

      this.camPosCurrent.lerp(_tmpVec, 1 - Math.exp(-14 * dt));
      this.camera.position.copy(this.camPosCurrent);

      // Look slightly right of character center so the crosshair aligns cleanly over the right shoulder
      _tmpTarget.set(this.myPos.x, this.myPos.y + 1.52, this.myPos.z).addScaledVector(_tmpRight, shoulderOffset);
      this.camera.lookAt(_tmpTarget);
    }

    // 3. Flying 3D bullets & spark bursts
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life += dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.life >= b.maxLife) {
        this.spawnImpactSparks(b.hitPoint);
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 18 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life * 3);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.MeshBasicMaterial).dispose();
        this.sparks.splice(i, 1);
      }
    }

    // 3.5 Interior Heist Simulation
    if (this.inInterior) {
      this.stepInterior(now, dt);
    }

    // 4. Remote players, boats, NPCs, traffic lights, guards, pickups, rain
    this.remotePlayers.forEach((rp) => {
      rp.mesh.position.lerp(rp.targetPos, 0.22);
      rp.mesh.rotation.y = rp.targetRot;
      rp.mesh.scale.y = rp.crouching ? 0.72 : 1;
    });

    this.boats.forEach((bt) => {
      bt.mesh.position.y = bt.baseY + Math.sin(now * 0.002 + bt.phase) * 0.14;
      bt.mesh.rotation.z = Math.sin(now * 0.0016 + bt.phase) * 0.035;
    });

    this.npcPeds.forEach((np) => {
      const rig = np.mesh.userData as CharacterRig;
      if (np.ragdoll) {
        np.ragdollTimer -= dt;
        // Gravity & bounce physics for ragdoll body
        np.vel.y -= 21 * dt;
        const nx = np.mesh.position.x + np.vel.x * dt;
        const nz = np.mesh.position.z + np.vel.z * dt;
        if (!this.hitsBuilding(nx, nz, 0.45)) {
          np.mesh.position.x = nx;
          np.mesh.position.z = nz;
        } else {
          np.vel.x *= -0.45;
          np.vel.z *= -0.45;
        }
        np.mesh.position.y += np.vel.y * dt;
        const gy = this.getGroundHeight(np.mesh.position.x, np.mesh.position.z) + 0.24;
        if (np.mesh.position.y <= gy) {
          np.mesh.position.y = gy;
          if (Math.abs(np.vel.y) > 2.0) np.vel.y = -np.vel.y * 0.34;
          else np.vel.y = 0;
          np.vel.x *= Math.pow(0.08, dt);
          np.vel.z *= Math.pow(0.08, dt);
          np.angVel.multiplyScalar(Math.pow(0.04, dt));
        }
        np.mesh.rotation.x += np.angVel.x * dt;
        np.mesh.rotation.y += np.angVel.y * dt;
        np.mesh.rotation.z += np.angVel.z * dt;
        // Flail limbs wildly during tumble, then relax on ground
        const flailScale = np.mesh.position.y > gy + 0.1 ? 1 : 0.08;
        rig.legL.rotation.x += np.limbSpin[0] * dt * flailScale;
        rig.legR.rotation.x += np.limbSpin[1] * dt * flailScale;
        rig.armL.rotation.x += np.limbSpin[2] * dt * flailScale;
        rig.armR.rotation.x += np.limbSpin[3] * dt * flailScale;

        if (np.ragdollTimer <= 0) {
          // Respawn cleanly upright onto a valid road lane
          np.ragdoll = false;
          np.mesh.rotation.set(0, 0, 0);
          rig.legL.rotation.set(0, 0, 0);
          rig.legR.rotation.set(0, 0, 0);
          rig.armL.rotation.set(0, 0, 0);
          rig.armR.rotation.set(0, 0, 0);
          const rx = np.axis === 'z' ? np.laneCoord + np.laneOffset : (Math.random() - 0.5) * 320;
          const rz = np.axis === 'z' ? (Math.random() - 0.5) * 320 : np.laneCoord + np.laneOffset;
          np.mesh.position.set(rx, 0.02, rz);
        }
        return;
      }

      // Road-only pedestrian walking AI (never clips buildings or wanders off road!)
      const spd = np.panicTimer > 0 ? 7.2 : 2.3;
      if (np.panicTimer > 0) np.panicTimer -= dt;
      if (np.turnCooldown > 0) np.turnCooldown -= dt;

      let nx = np.mesh.position.x;
      let nz = np.mesh.position.z;
      if (np.axis === 'z') {
        nz += np.sign * spd * dt;
        // Keep neatly aligned inside the road lane
        nx = THREE.MathUtils.damp(nx, np.laneCoord + np.laneOffset, 6, dt);
        np.mesh.rotation.y = np.sign > 0 ? 0 : Math.PI;
        if (Math.abs(nz) > 234) np.sign = nz > 0 ? -1 : 1;
        // Occasionally turn cleanly at intersections
        if (np.turnCooldown <= 0) {
          for (const rc of ROAD_COORDS) {
            if (Math.abs(nz - rc) < 1.2 && Math.random() < 0.35) {
              np.axis = 'x';
              np.laneCoord = rc;
              np.sign = Math.random() > 0.5 ? 1 : -1;
              np.laneOffset = np.sign * 6.4;
              np.turnCooldown = 6;
              break;
            }
          }
        }
      } else {
        nx += np.sign * spd * dt;
        nz = THREE.MathUtils.damp(nz, np.laneCoord + np.laneOffset, 6, dt);
        np.mesh.rotation.y = np.sign > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (Math.abs(nx) > 234) np.sign = nx > 0 ? -1 : 1;
        if (np.turnCooldown <= 0) {
          for (const rc of ROAD_COORDS) {
            if (Math.abs(nx - rc) < 1.2 && Math.random() < 0.35) {
              np.axis = 'z';
              np.laneCoord = rc;
              np.sign = Math.random() > 0.5 ? 1 : -1;
              np.laneOffset = np.sign * 6.4;
              np.turnCooldown = 6;
              break;
            }
          }
        }
      }

      if (!this.hitsBuilding(nx, nz, 0.55)) {
        np.mesh.position.set(nx, 0.02, nz);
      } else {
        np.sign = np.sign > 0 ? -1 : 1;
      }

      const sw = Math.sin(now * (np.panicTimer > 0 ? 0.014 : 0.008)) * 0.48;
      rig.legL.rotation.x = sw;
      rig.legR.rotation.x = -sw;
      rig.armL.rotation.x = -sw * 0.65;
      rig.armR.rotation.x = sw * 0.65;
    });

    const lightGreenZ = Math.floor(now / 6000) % 2 === 0;
    this.trafficBulbs.forEach((tb) => {
      const greenOn = tb.axis === 'z' ? lightGreenZ : !lightGreenZ;
      tb.green.visible = greenOn;
      tb.red.visible = !greenOn;
    });

    this.npcCars.forEach((nc) => {
      const pos = nc.mesh.position;
      const nearInt =
        (Math.abs(pos.z % 80) < 12 && nc.axis === 'z') || (Math.abs(pos.x % 80) < 12 && nc.axis === 'x');
      const redLight = (nc.axis === 'z' && !lightGreenZ) || (nc.axis === 'x' && lightGreenZ);
      const stop = (nearInt && redLight) || pos.distanceTo(this.myPos) < 6;
      if (!stop) {
        if (nc.axis === 'z') {
          pos.z += nc.speed * dt;
          if (pos.z > 240) pos.z = -240;
          nc.mesh.rotation.y = 0;
        } else {
          pos.x += nc.speed * dt;
          if (pos.x > 240) pos.x = -240;
          nc.mesh.rotation.y = Math.PI / 2;
        }
        const vRig = nc.mesh.userData as VehicleRig;
        if (vRig.wheels) {
          vRig.wheels.forEach((wh) => {
            wh.rotation.x += nc.speed * dt * 1.1;
          });
        }
      }
    });

    this.guards.forEach((gd) => {
      if (!gd.alive) return;
      const d = gd.mesh.position.distanceTo(this.myPos);
      if (d < 28) {
        gd.mesh.lookAt(this.myPos.x, 0, this.myPos.z);
        if (d > 7) gd.mesh.position.lerp(this.myPos, 0.014);
        gd.cd -= dt;
        if (gd.cd <= 0) {
          gd.cd = 1.6;
          playSound('shoot');
          const gDir = _tmpVec.copy(this.myPos).sub(gd.mesh.position).normalize();
          this.spawnTracer(
            { x: gd.mesh.position.x, y: 1.4, z: gd.mesh.position.z },
            { x: gDir.x, y: gDir.y, z: gDir.z },
            true,
            'Glock',
            d
          );
          this.socket.emit('self_damage', { amount: 8, reason: 'Security Guard' });
        }
      }
    });

    this.pickups.forEach((pk) => {
      if (!pk.active) return;
      pk.mesh.rotation.y += 2 * dt;
      pk.mesh.position.y = 1.05 + Math.sin(now * 0.004) * 0.16;
      if (Math.hypot(pk.x - this.myPos.x, pk.z - this.myPos.z) < 2.2) {
        pk.active = false;
        pk.mesh.visible = false;
        playSound('pickup');
        this.socket.emit('pickup_item', { itemId: pk.id });
      }
    });

    if (this.rainSystem && this.rainSystem.visible) {
      this.rainSystem.position.set(this.myPos.x, 0, this.myPos.z);
    }

    // Push-Door Proximity Swing & Seamless Walk-In Entry!
    if (this.doorCooldown > 0) this.doorCooldown = Math.max(0, this.doorCooldown - dt);
    if (!this.inInterior) {
      for (const pd of this.pushDoors) {
        const d = Math.hypot(pd.x - this.myPos.x, pd.z - this.myPos.z);
        const targetAngle = !this.inVehicleId && d < 3.8 ? Math.PI * 0.56 : 0;
        pd.openAngle = THREE.MathUtils.damp(pd.openAngle, targetAngle, 9, dt);
        pd.pivotL.rotation.y = -pd.openAngle;
        pd.pivotR.rotation.y = pd.openAngle;

        if (!this.inVehicleId && !this.modalOpen && this.doorCooldown <= 0 && d < 1.85) {
          this.doorCooldown = 1.8;
          playSound('pickup');
          const p = pd.poi;
          if (p.type === 'bank' || p.type === 'gas' || p.type === 'jewelry' || p.type === 'museum') {
            this.pendingEnterPoi = p;
            this.socket.emit('heist_enter', { poiId: p.id });
          } else if (p.type === 'weapons') {
            this.enterInterior(p);
          } else if (p.type === 'clothing' || p.type === 'barber') {
            this.callbacks.onOpenCharCreator();
          } else if (p.type === 'hospital') {
            this.socket.emit('use_item', { itemId: 'zombix' });
            playSound('heal');
            this.callbacks.onToast('Vice Beach Hospital patched you up!');
          } else if (p.type === 'police' || p.type === 'restaurant') {
            this.callbacks.onOpenShop(p);
          } else if (p.type === 'dealer') {
            this.callbacks.onOpenDealership();
          } else if (p.type === 'safehouse') {
            this.socket.emit('apartment_enter', {});
          }
          break;
        }
      }
    }

    // 3D In-World GPS Navigation Beacon & Floating Directional Arrow
    if (this.waypoint && !this.inInterior) {
      if (this.gpsBeacon) {
        this.gpsBeacon.visible = true;
        this.gpsBeacon.children[2].rotation.y += dt * 1.8;
        this.gpsBeacon.children[2].position.y = 6.5 + Math.sin(now * 0.004) * 0.9;
      }
      if (this.gpsArrow) {
        const route = computeGpsRoute(this.myPos.x, this.myPos.z, this.waypoint.x, this.waypoint.z);
        const nextPt = route[1] || this.waypoint;
        const dx = nextPt.x - this.myPos.x;
        const dz = nextPt.z - this.myPos.z;
        const distToGoal = Math.hypot(this.waypoint.x - this.myPos.x, this.waypoint.z - this.myPos.z);
        if (distToGoal < 10) {
          this.setWaypoint(null);
          this.callbacks.onToast('Arrived at GPS destination!');
        } else {
          this.gpsArrow.visible = true;
          const ang = Math.atan2(dx, dz);
          this.gpsArrow.position.set(
            this.myPos.x + Math.sin(ang) * 3.8,
            this.myPos.y + 0.55 + Math.sin(now * 0.006) * 0.08,
            this.myPos.z + Math.cos(ang) * 3.8
          );
          this.gpsArrow.rotation.y = ang;
        }
      }
    } else {
      if (this.gpsBeacon) this.gpsBeacon.visible = false;
      if (this.gpsArrow) this.gpsArrow.visible = false;
    }

    // 5. Throttled HUD updates + radar + clock + GPS readout
    this.uiTimer += dt;
    if (this.uiTimer >= 0.1) {
      this.uiTimer = 0;
      const hh = Math.floor(this.timeOfDay).toString().padStart(2, '0');
      const mm = Math.floor((this.timeOfDay % 1) * 60).toString().padStart(2, '0');
      this.callbacks.onTimeUpdate(`${hh}:${mm}`, this.getTimePhase(this.timeOfDay));
      this.callbacks.onNearestPoi(this.getNearestPoi());
      this.callbacks.onGpsUpdate(getGpsSummary(this.myPos.x, this.myPos.z, this.waypoint));
      if (this.inVehicleId && this.vehicleStates.has(this.inVehicleId)) {
        const v = this.vehicleStates.get(this.inVehicleId)!;
        this.callbacks.onVehicleChange(v.id, Math.round(Math.abs(v.speed) * 3.6), Math.round((v.hp / v.maxHp) * 100));
      }
      if (this.minimapCanvas) {
        drawRadarMap({
          canvas: this.minimapCanvas,
          isMini: true,
          ...this.getStateForMap(),
        });
      }
    }

    // 6. Network sync (~15Hz)
    this.netTimer += dt;
    if (this.netTimer >= 0.066) {
      this.netTimer = 0;
      if (this.inVehicleId && this.vehicleStates.has(this.inVehicleId)) {
        const v = this.vehicleStates.get(this.inVehicleId)!;
        this.socket.emit('vehicle_update', {
          id: v.id,
          x: v.x,
          y: 0,
          z: v.z,
          rotY: v.rotY,
          speed: v.speed,
          hp: v.hp,
        });
      } else if (!this.inApartment) {
        this.socket.emit('player_move', {
          x: this.myPos.x,
          y: this.myPos.y,
          z: this.myPos.z,
          rotY: this.myYaw,
          equippedWeapon: this.equippedWeapon,
        });
      }
    }
  }

  private getGroundHeight(x: number, z: number): number {
    if (this.inInterior) return 0.02;
    // Check if inside asphalt road lanes (-240..240 every 80, width 16)
    for (let r = -240; r <= 240; r += 80) {
      if (Math.abs(x - r) < 8 || Math.abs(z - r) < 8) return 0.02;
    }
    if (x >= 248.5 && x <= 259.5) return 0.21; // Wooden boardwalk
    if (x > 259.5) return 0.03; // Beach
    if (z > 38 && z < 72) return 0.02; // Canal
    return 0.18; // Raised gray concrete sidewalk
  }

  // ==================== INTERIOR HEIST SYSTEM ====================

  private getC4Count(): number {
    return this.profile.inventory.find((i) => i.id === 'c4')?.qty ?? 0;
  }

  private syncDuffelVisibility() {
    if (!this.myMesh) return;
    const rig = this.myMesh.userData as CharacterRig;
    if (rig && rig.duffelMesh) {
      rig.duffelMesh.visible = this.bagCash > 0;
    }
  }

  public onHeistEnterResult(ok: boolean, error?: string) {
    const poi = this.pendingEnterPoi;
    this.pendingEnterPoi = null;
    if (!ok || !poi) {
      if (error) this.callbacks.onToast(error);
      return;
    }
    this.enterInterior(poi);
  }

  public onHeistBagSync(bagCash: number) {
    this.bagCash = bagCash;
    this.syncDuffelVisibility();
    this.emitHeistHud();
  }

  public onC4Planted(ok: boolean, error?: string) {
    if (!ok) {
      if (error) this.callbacks.onToast(error);
      return;
    }
    this.vaultC4Timer = 3.0;
    if (this.vaultC4Mesh) this.vaultC4Mesh.visible = true;
    playSound('alarm');
    this.callbacks.onToast('C4 planted! Stand back — detonating in 3s!');
    this.emitHeistHud();
  }

  public onLockpickSuccess() {
    if (!this.inInterior || this.safeLooted || !this.currentHeistPoi) return;
    this.safeLooted = true;
    if (this.safeDoorMesh) {
      this.safeDoorMesh.rotation.y = -Math.PI * 0.65;
    }
    const amt = this.currentHeistPoi.type === 'bank' ? 10000 : this.currentHeistPoi.type === 'museum' ? 7000 : 4500;
    this.socket.emit('heist_claim_source', { source: 'safe', amount: amt });
    this.bagCash = Math.max(this.bagCash, amt);
    this.syncDuffelVisibility();
    playSound('pickup');
    this.callbacks.onToast(`Safe cracked! Grabbed $${amt.toLocaleString()} into your duffel bag!`);
    this.emitHeistHud();
  }

  public tapBreakFree() {
    if (!this.tackled) return;
    this.tackleProgress = Math.min(100, this.tackleProgress + 22);
    if (this.tackleProgress >= 100) {
      this.tackled = false;
      this.tackleProgress = 0;
      const g = this.tacklingGuard;
      this.tacklingGuard = null;
      if (g && g.alive) {
        g.ragdoll = true;
        g.ragdollTimer = 4.2;
        const push = _tmpVec.copy(g.mesh.position).sub(this.myPos);
        if (push.lengthSq() < 0.01) push.set(0, 0, -1);
        push.normalize().multiplyScalar(11);
        g.vel.set(push.x, 5.4, push.z);
        g.angVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 10);
      }
      playSound('crash');
      this.callbacks.onToast('You broke free and threw the guard off!');
    }
    this.emitHeistHud();
  }

  public triggerHeistAction() {
    if (this.tackled) {
      this.tapBreakFree();
      return;
    }
    if (this.inInterior) this.handleInteriorInteract();
  }

  private threatenTellers() {
    if (this.tellersThreatened) return;
    this.tellersThreatened = true;
    this.interiorCashiers.forEach((c) => {
      c.handsUp = true;
    });
    playSound('alarm');
    this.callbacks.onToast(
      this.currentHeistPoi?.type === 'bank'
        ? 'Tellers panicked! Cash is coming onto the counter — grab it!'
        : 'Cashier surrendered! Grab cash from the registers!'
    );
    this.emitHeistHud();
  }

  private enterInterior(poi: POI) {
    this.outdoorReturnPos.copy(this.myPos);
    this.inInterior = true;
    this.currentHeistPoi = poi;
    this.bagCash = 0;
    this.safeLooted = false;
    this.vaultOpen = false;
    this.vaultLooted = false;
    this.vaultC4Timer = 0;
    this.tellersThreatened = false;
    this.tackled = false;
    this.tacklingGuard = null;
    this.tackleProgress = 0;
    this.tackleDmgTimer = 0;
    this.interiorColliders = [];
    this.interiorGuards = [];
    this.interiorCashiers = [];
    this.interiorDrawers = [];
    this.interiorSafePos = null;
    this.safeDoorMesh = null;
    this.vaultDoorPivot = null;
    this.vaultDoorColliderIdx = -1;
    this.vaultC4Mesh = null;
    this.vaultPos = null;
    this.shopCounterPos = null;
    this.exitDoorPivotL = null;
    this.exitDoorPivotR = null;
    this.doorCooldown = 1.6;

    if (this.interiorGroup) {
      this.scene.remove(this.interiorGroup);
    }
    this.interiorGroup = new THREE.Group();
    this.scene.add(this.interiorGroup);

    // Darken exterior sky dome & shorten fog for authentic interior lighting
    this.skyDome.visible = false;
    this.sunDisc.visible = false;
    this.moonDisc.visible = false;
    this.starField.visible = false;
    this.clouds.forEach((c) => (c.mesh.visible = false));
    (this.scene.background as THREE.Color).set('#0f131f');
    (this.scene.fog as THREE.Fog).color.set('#0f131f');
    (this.scene.fog as THREE.Fog).near = 25;
    (this.scene.fog as THREE.Fog).far = 70;
    this.sunLight.intensity = 0.25;
    this.hemiLight.intensity = 0.65;

    if (poi.type === 'bank') this.buildBankInterior();
    else if (poi.type === 'weapons') this.buildWeaponStoreInterior();
    else this.buildStoreInterior(poi);

    this.myPos.set(INTERIOR_ORIGIN_X, 0.02, INTERIOR_ORIGIN_Z + (poi.type === 'bank' ? 8.2 : 5.2));
    this.myYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.2;
    this.camPosCurrent.set(this.myPos.x, 2.2, this.myPos.z + 5.2);
    this.syncDuffelVisibility();
    this.emitHeistHud();
    this.callbacks.onToast(
      poi.type === 'bank'
        ? 'Inside Bank! Aim a gun at the tellers to make them pull cash out!'
        : poi.type === 'weapons'
          ? `Welcome to ${poi.name}! Walk up to the counter to buy guns, ammo & C4.`
          : `Inside ${poi.name}! Aim or walk up to rob the registers!`
    );
  }

  private teardownInterior() {
    this.inInterior = false;
    this.currentHeistPoi = null;
    this.tackled = false;
    this.tacklingGuard = null;
    this.tackleProgress = 0;
    this.vaultC4Timer = 0;
    if (this.interiorGroup) {
      this.scene.remove(this.interiorGroup);
      this.interiorGroup = null;
    }
    this.interiorColliders = [];
    this.interiorGuards = [];
    this.interiorCashiers = [];
    this.interiorDrawers = [];
    this.skyDome.visible = true;
    this.clouds.forEach((c) => (c.mesh.visible = true));
    const fogDist = this.graphicsQuality === 'low' ? 280 : this.graphicsQuality === 'medium' ? 460 : 660;
    (this.scene.fog as THREE.Fog).near = 110;
    (this.scene.fog as THREE.Fog).far = fogDist;
    this.updateSkyCycle(this.timeOfDay, this.currentWeather);
  }

  public exitInterior(escaped = true) {
    if (!this.inInterior) return;
    if (this.inApartment) {
      this.socket.emit('apartment_leave');
      this.teardownInterior();
      this.inApartment = false;
      this.apartmentOwnerInfo = null;
      this.wardrobePos = null;
      this.callbacks.onApartmentHud(null);
      this.myPos.set(122, 0.2, -35.5);
      this.camPosCurrent.set(this.myPos.x, this.myPos.y + 4, this.myPos.z + 8);
      this.callbacks.onApartmentExitPrompt();
      return;
    }
    this.socket.emit('heist_complete', { escaped });
    this.teardownInterior();
    this.myPos.copy(this.outdoorReturnPos);
    this.myPos.z += 2.0;
    this.camPosCurrent.set(this.myPos.x, this.myPos.y + 4, this.myPos.z + 8);
    this.bagCash = 0;
    this.syncDuffelVisibility();
    this.callbacks.onHeistHud(null);
  }

  public onApartmentEntered(info: { ownerUserId: number; ownerUsername: string; isOwner: boolean }) {
    this.outdoorReturnPos.set(122, 0.2, -35.5);
    this.inInterior = true;
    this.inApartment = true;
    this.apartmentOwnerInfo = info;
    this.currentHeistPoi = null;
    this.interiorColliders = [];
    this.interiorGuards = [];
    this.interiorCashiers = [];
    this.interiorDrawers = [];
    this.wardrobePos = null;
    this.exitDoorPivotL = null;
    this.exitDoorPivotR = null;
    this.doorCooldown = 1.6;
    this.setAiming(false);

    if (this.interiorGroup) this.scene.remove(this.interiorGroup);
    this.interiorGroup = new THREE.Group();
    this.scene.add(this.interiorGroup);

    // Bright penthouse skyline mood for apartment + balcony view!
    this.skyDome.visible = true;
    this.clouds.forEach((c) => (c.mesh.visible = true));
    (this.scene.background as THREE.Color).set('#1e1b4b');
    (this.scene.fog as THREE.Fog).color.set('#312e81');
    (this.scene.fog as THREE.Fog).near = 42;
    (this.scene.fog as THREE.Fog).far = 160;
    this.sunLight.intensity = 1.05;
    this.hemiLight.intensity = 1.05;

    this.buildSafehouseApartment();

    this.myPos.set(APARTMENT_ORIGIN_X, 0.02, APARTMENT_ORIGIN_Z + 5.6);
    this.myYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.2;
    this.camPosCurrent.set(this.myPos.x, 2.5, this.myPos.z + 5.2);
    this.callbacks.onHeistHud(null);
    this.callbacks.onApartmentHud(info);
    this.callbacks.onToast(
      info.isOwner
        ? 'Welcome to your Safehouse! Passive Mode active · Balcony ahead.'
        : `Entered ${info.ownerUsername}'s Safehouse (Passive Mode).`
    );
  }

  private addAptBox(
    w: number,
    h: number,
    d: number,
    ox: number,
    oy: number,
    oz: number,
    mat: THREE.Material,
    collide = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const wx = APARTMENT_ORIGIN_X + ox;
    const wz = APARTMENT_ORIGIN_Z + oz;
    m.position.set(wx, oy, wz);
    this.interiorGroup!.add(m);
    if (collide) {
      this.interiorColliders.push({
        minX: wx - w / 2,
        maxX: wx + w / 2,
        minZ: wz - d / 2,
        maxZ: wz + d / 2,
      });
    }
    return m;
  }

  private buildSafehouseApartment() {
    const grp = this.interiorGroup!;
    const ox0 = APARTMENT_ORIGIN_X;
    const oz0 = APARTMENT_ORIGIN_Z;

    const warmLight = new THREE.PointLight('#fef3c7', 110, 32);
    warmLight.position.set(ox0, 4.4, oz0 + 1);
    const bedroomLight = new THREE.PointLight('#fde68a', 65, 18);
    bedroomLight.position.set(ox0 + 7.2, 3.2, oz0 - 2.0);
    const kitchenLight = new THREE.PointLight('#e0f2fe', 65, 18);
    kitchenLight.position.set(ox0 - 7.0, 3.6, oz0 - 2.8);
    const balconyLight = new THREE.PointLight('#c4b5fd', 55, 22);
    balconyLight.position.set(ox0, 3.2, oz0 - 11.2);
    grp.add(warmLight, bedroomLight, kitchenLight, balconyLight);

    const floorMat = new THREE.MeshStandardMaterial({ color: '#785a3d', roughness: 0.58 });
    const tileMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.8 });
    const accentWallMat = new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.72 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.65 });
    const sofaMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
    const bedMat = new THREE.MeshStandardMaterial({ color: '#6d28d9', roughness: 0.85 });
    const sheetMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.28, metalness: 0.1 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
    });

    // Main apartment floor + ceiling
    this.addAptBox(24, 0.2, 16, 0, -0.1, 0, floorMat, false);
    this.addAptBox(24, 0.25, 16, 0, 4.9, 0, ceilMat, false);
    // Exterior balcony tiled deck
    this.addAptBox(16, 0.24, 7.2, 0, -0.12, -11.6, tileMat, false);

    // Distant ocean & city skyline silhouettes seen from balcony
    const waterVista = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 140),
      new THREE.MeshBasicMaterial({ color: '#0369a1' })
    );
    waterVista.rotation.x = -Math.PI / 2;
    waterVista.position.set(ox0, -14, oz0 - 84);
    grp.add(waterVista);
    for (let i = -5; i <= 5; i++) {
      const sh = 14 + ((i * 7 + 19) % 18);
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(9, sh, 9),
        new THREE.MeshStandardMaterial({ color: '#1e1b4b', emissive: '#312e81', emissiveIntensity: 0.28 })
      );
      tower.position.set(ox0 + i * 16, sh / 2 - 14, oz0 - 52 - Math.abs(i) * 2);
      grp.add(tower);
    }

    // Apartment perimeter walls (with open sliding doorway to balcony on north wall & EXIT door on south wall)
    this.addAptBox(0.5, 5, 16, -12, 2.5, 0, wallMat);
    this.addAptBox(0.5, 5, 16, 12, 2.5, 0, wallMat);
    this.addAptBox(9.8, 5, 0.5, -7.1, 2.5, 8, wallMat);
    this.addAptBox(9.8, 5, 0.5, 7.1, 2.5, 8, wallMat);
    // North wall split around 5.6m wide open sliding-glass balcony doorway
    this.addAptBox(9.2, 5, 0.5, -7.4, 2.5, -8, accentWallMat);
    this.addAptBox(9.2, 5, 0.5, 7.4, 2.5, -8, accentWallMat);
    this.addAptBox(5.6, 1.3, 0.5, 0, 4.35, -8, accentWallMat, false);

    // Tall Balcony Glass Railings + full-height containment colliders (IMPOSSIBLE to jump off!)
    this.addAptBox(16.2, 1.85, 0.16, 0, 0.92, -15.05, glassMat, true);
    this.addAptBox(0.16, 1.85, 7.2, -8.0, 0.92, -11.55, glassMat, true);
    this.addAptBox(0.16, 1.85, 7.2, 8.0, 0.92, -11.55, glassMat, true);
    this.addAptBox(16.4, 0.12, 0.24, 0, 1.88, -15.05, steelMat, false);
    this.addAptBox(0.24, 0.12, 7.4, -8.0, 1.88, -11.55, steelMat, false);
    this.addAptBox(0.24, 0.12, 7.4, 8.0, 1.88, -11.55, steelMat, false);
    // Balcony lounge chairs & small side table
    this.addAptBox(1.2, 0.55, 1.6, -4.2, 0.28, -12.4, sofaMat);
    this.addAptBox(1.2, 0.55, 1.6, 4.2, 0.28, -12.4, sofaMat);
    this.addAptBox(1.0, 0.48, 1.0, -2.5, 0.24, -12.4, darkWood);

    // LIVING AREA (center): Rug, L-shaped Couch, Coffee Table, Flat-Screen TV
    this.addAptBox(6.8, 0.04, 4.8, 0, 0.02, -0.8, new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: 0.95 }), false);
    this.addAptBox(4.8, 0.85, 1.2, 0, 0.43, 1.4, sofaMat);
    this.addAptBox(4.8, 1.05, 0.35, 0, 0.92, 1.95, sofaMat);
    this.addAptBox(2.2, 0.42, 1.15, 0, 0.21, -0.6, darkWood);
    this.addAptBox(2.1, 0.06, 1.05, 0, 0.44, -0.6, glassMat, false);
    this.addAptBox(3.4, 0.68, 0.75, 0, 0.34, -3.5, darkWood);
    this.addAptBox(3.1, 1.65, 0.12, 0, 1.62, -3.55, new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#1e3a8a', emissiveIntensity: 0.42 }), false);

    // KITCHEN (left side): Counter, cabinets, fridge, sink
    this.addAptBox(1.4, 1.05, 6.4, -10.8, 0.53, -3.2, darkWood);
    this.addAptBox(1.5, 0.1, 6.5, -10.8, 1.08, -3.2, marbleMat, false);
    this.addAptBox(0.85, 0.95, 2.2, -11.3, 2.8, -3.2, wallMat, false);
    this.addAptBox(1.3, 2.45, 1.4, -10.75, 1.22, -6.9, steelMat);
    this.addAptBox(0.8, 0.06, 1.1, -10.8, 1.12, -2.5, steelMat, false);
    // Dining bar island
    this.addAptBox(1.15, 1.0, 3.6, -7.2, 0.5, -2.6, darkWood);
    this.addAptBox(1.25, 0.1, 3.7, -7.2, 1.04, -2.6, marbleMat, false);

    // BEDROOM (right side): King bed, pillows, headboard, nightstand, lamp
    this.addAptBox(3.6, 0.58, 3.9, 8.2, 0.29, -2.6, bedMat);
    this.addAptBox(3.55, 0.22, 3.1, 8.2, 0.62, -2.35, sheetMat, false);
    this.addAptBox(1.1, 0.18, 0.65, 7.2, 0.78, -4.05, sheetMat, false);
    this.addAptBox(1.1, 0.18, 0.65, 9.2, 0.78, -4.05, sheetMat, false);
    this.addAptBox(3.8, 1.45, 0.28, 8.2, 0.9, -4.65, darkWood);
    this.addAptBox(0.95, 0.65, 0.85, 10.7, 0.33, -4.15, darkWood);
    this.addAptBox(0.32, 0.45, 0.32, 10.7, 0.88, -4.15, new THREE.MeshBasicMaterial({ color: '#fde68a' }), false);

    // WARDROBE / CLOSET (left south corner — interact to customize & equip/unequip gear!)
    this.addAptBox(1.2, 3.2, 3.4, -10.9, 1.6, 4.2, darkWood);
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.4),
      new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7c3aed', emissiveIntensity: 0.22, metalness: 0.9, roughness: 0.08 })
    );
    mirror.rotation.y = Math.PI / 2;
    mirror.position.set(ox0 - 10.25, 1.65, oz0 + 4.2);
    grp.add(mirror);
    const wRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.15, 24),
      new THREE.MeshBasicMaterial({ color: '#a78bfa', side: THREE.DoubleSide })
    );
    wRing.rotation.x = -Math.PI / 2;
    wRing.position.set(ox0 - 8.6, 0.04, oz0 + 4.2);
    grp.add(wRing);
    this.wardrobePos = { x: ox0 - 8.6, z: oz0 + 4.2 };

    // Push-open green EXIT door on south wall
    const exitWz = oz0 + 7.8;
    const frameMat = new THREE.MeshStandardMaterial({ color: '#065f46', emissive: '#059669', emissiveIntensity: 0.5 });
    const leafMat = new THREE.MeshPhysicalMaterial({ color: '#6ee7b7', emissive: '#059669', emissiveIntensity: 0.35, transparent: true, opacity: 0.72, roughness: 0.1 });
    const barMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.9, roughness: 0.2 });
    const header = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 0.35), frameMat);
    header.position.set(ox0, 3.2, exitWz);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.16), new THREE.MeshBasicMaterial({ color: '#6ee7b7' }));
    sign.position.set(ox0, 3.65, exitWz - 0.15);
    const pL = new THREE.Group();
    pL.position.set(ox0 - 1.55, 0, exitWz);
    const lLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.95, 0.12), leafMat);
    lLeaf.position.set(0.75, 1.5, 0);
    const lBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.18), barMat);
    lBar.position.set(0.75, 1.25, -0.08);
    pL.add(lLeaf, lBar);
    const pR = new THREE.Group();
    pR.position.set(ox0 + 1.55, 0, exitWz);
    const rLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.95, 0.12), leafMat);
    rLeaf.position.set(-0.75, 1.5, 0);
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.18), barMat);
    rBar.position.set(-0.75, 1.25, -0.08);
    pR.add(rLeaf, rBar);
    grp.add(header, sign, pL, pR);
    this.exitDoorPivotL = pL;
    this.exitDoorPivotR = pR;
    this.exitDoorPos = { x: ox0, z: exitWz };
  }

  private addInteriorBox(
    w: number,
    h: number,
    d: number,
    ox: number,
    oy: number,
    oz: number,
    mat: THREE.Material,
    collide = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const wx = INTERIOR_ORIGIN_X + ox;
    const wz = INTERIOR_ORIGIN_Z + oz;
    m.position.set(wx, oy, wz);
    this.interiorGroup!.add(m);
    if (collide) {
      this.interiorColliders.push({
        minX: wx - w / 2,
        maxX: wx + w / 2,
        minZ: wz - d / 2,
        maxZ: wz + d / 2,
      });
    }
    return m;
  }

  private addExitDoor(oz: number) {
    const grp = this.interiorGroup!;
    const wx = INTERIOR_ORIGIN_X;
    const wz = INTERIOR_ORIGIN_Z + oz;

    const frameMat = new THREE.MeshStandardMaterial({ color: '#065f46', emissive: '#059669', emissiveIntensity: 0.5 });
    const leafMat = new THREE.MeshPhysicalMaterial({ color: '#6ee7b7', emissive: '#059669', emissiveIntensity: 0.35, transparent: true, opacity: 0.72, roughness: 0.1 });
    const barMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.9, roughness: 0.2 });

    const header = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 0.35), frameMat);
    header.position.set(wx, 3.2, wz);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.16), new THREE.MeshBasicMaterial({ color: '#6ee7b7' }));
    sign.position.set(wx, 3.65, wz - 0.15);

    const pL = new THREE.Group();
    pL.position.set(wx - 1.55, 0, wz);
    const lLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.95, 0.12), leafMat);
    lLeaf.position.set(0.75, 1.5, 0);
    const lBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.18), barMat);
    lBar.position.set(0.75, 1.25, -0.08);
    pL.add(lLeaf, lBar);

    const pR = new THREE.Group();
    pR.position.set(wx + 1.55, 0, wz);
    const rLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.95, 0.12), leafMat);
    rLeaf.position.set(-0.75, 1.5, 0);
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.18), barMat);
    rBar.position.set(-0.75, 1.25, -0.08);
    pR.add(rLeaf, rBar);

    grp.add(header, sign, pL, pR);
    this.exitDoorPivotL = pL;
    this.exitDoorPivotR = pR;
    this.exitDoorPos = { x: wx, z: wz };
  }

  private buildWeaponStoreInterior() {
    const grp = this.interiorGroup!;
    const l1 = new THREE.PointLight('#ffe4e6', 115, 28);
    l1.position.set(INTERIOR_ORIGIN_X, 4.6, INTERIOR_ORIGIN_Z);
    const l2 = new THREE.PointLight('#fda4af', 65, 18);
    l2.position.set(INTERIOR_ORIGIN_X, 3.2, INTERIOR_ORIGIN_Z - 5.8);
    grp.add(l1, l2);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(INTERIOR_ORIGIN_X, 0, INTERIOR_ORIGIN_Z);
    grp.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(INTERIOR_ORIGIN_X, 5, INTERIOR_ORIGIN_Z);
    grp.add(ceil);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 0.45 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.35, roughness: 0.1 });

    this.addInteriorBox(18, 5, 0.7, 0, 2.5, 7.8, wallMat);
    this.addInteriorBox(18, 5, 0.7, 0, 2.5, -7.8, wallMat);
    this.addInteriorBox(0.7, 5, 16, -8.8, 2.5, 0, wallMat);
    this.addInteriorBox(0.7, 5, 16, 8.8, 2.5, 0, wallMat);

    // Mounted 3D Gun Display Wall behind counter!
    this.addInteriorBox(12, 0.16, 0.16, 0, 3.6, -7.3, accentMat, false);
    this.addInteriorBox(12, 0.16, 0.16, 0, 1.5, -7.3, accentMat, false);
    const displayIds = ['glock', 'smg', 'shotgun', 'rifle', 'smg', 'rifle'];
    displayIds.forEach((wid, idx) => {
      const wep = buildWeaponMesh(wid);
      wep.position.set(INTERIOR_ORIGIN_X - 4.5 + idx * 1.8, 3.05, INTERIOR_ORIGIN_Z - 7.1);
      wep.rotation.y = Math.PI / 2;
      wep.scale.setScalar(1.65);
      grp.add(wep);
    });

    // Side Ammo / Armor Rack
    this.addInteriorBox(1.1, 2.4, 5.2, -7.6, 1.2, 0.5, new THREE.MeshStandardMaterial({ color: '#334155' }));
    this.addInteriorBox(1.1, 2.4, 5.2, 7.6, 1.2, 0.5, new THREE.MeshStandardMaterial({ color: '#334155' }));

    // Front Glass Weapons Counter + Friendly Armory Clerk
    this.addInteriorBox(9.2, 1.15, 1.4, 0, 0.58, -2.4, new THREE.MeshStandardMaterial({ color: '#0f172a' }));
    this.addInteriorBox(9.2, 0.45, 1.4, 0, 1.38, -2.4, glassMat, false);
    this.addCashier(0, -4.0, '#f43f5e');
    this.shopCounterPos = { x: INTERIOR_ORIGIN_X, z: INTERIOR_ORIGIN_Z - 1.2 };

    this.addExitDoor(7.2);
  }

  private addCashier(ox: number, oz: number, shirtColor: string) {
    const cm = buildCharacterMesh({
      skinColor: SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)],
      height: 'medium',
      build: 'average',
      hairstyle: 'fade',
      hairColor: '#1a120b',
      shirtColor,
      pantsColor: '#1e293b',
      shoesColor: '#111827',
      outfitStyle: 'jacket',
    });
    (cm.userData as CharacterRig).wepMesh.visible = false;
    cm.position.set(INTERIOR_ORIGIN_X + ox, 0.02, INTERIOR_ORIGIN_Z + oz);
    this.interiorGroup!.add(cm);
    this.interiorCashiers.push({ mesh: cm, handsUp: false });
  }

  private addInteriorGuard(ox: number, oz: number) {
    const gm = buildCharacterMesh({
      skinColor: '#a8643a',
      height: 'tall',
      build: 'muscular',
      hairstyle: 'buzz',
      hairColor: '#111111',
      shirtColor: '#1e3a8a',
      pantsColor: '#0f172a',
      shoesColor: '#111111',
      hat: 'cap',
      outfitStyle: 'jacket',
    });
    gm.position.set(INTERIOR_ORIGIN_X + ox, 0.02, INTERIOR_ORIGIN_Z + oz);
    this.interiorGroup!.add(gm);
    this.interiorGuards.push({
      mesh: gm,
      hp: 65,
      alive: true,
      shootCd: 1.4,
      tackleCd: 2.2,
      ragdoll: false,
      ragdollTimer: 0,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
    });
  }

  private addCashDrawer(id: 'drawer_1' | 'drawer_2', ox: number, oz: number, cap: number) {
    const reg = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.45, 0.65),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.6 })
    );
    reg.position.set(INTERIOR_ORIGIN_X + ox, 1.38, INTERIOR_ORIGIN_Z + oz);
    this.interiorGroup!.add(reg);

    const cashMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.16, 0.42),
      new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.45 })
    );
    cashMesh.position.set(INTERIOR_ORIGIN_X + ox, 1.24, INTERIOR_ORIGIN_Z + oz + 0.52);
    cashMesh.visible = false;
    this.interiorGroup!.add(cashMesh);

    this.interiorDrawers.push({
      id,
      x: INTERIOR_ORIGIN_X + ox,
      z: INTERIOR_ORIGIN_Z + oz + 0.55,
      cap,
      grabbed: 0,
      ready: 0,
      cashMesh,
    });
  }

  private buildBankInterior() {
    const grp = this.interiorGroup!;
    const floorMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.1 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.35, metalness: 0.8 });
    const counterMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#93c5fd', transparent: true, opacity: 0.28, roughness: 0.1 });

    // Overhead warm bank lighting
    const l1 = new THREE.PointLight('#fffbeb', 120, 32);
    l1.position.set(INTERIOR_ORIGIN_X, 5.2, INTERIOR_ORIGIN_Z + 2);
    const l2 = new THREE.PointLight('#fde68a', 95, 22);
    l2.position.set(INTERIOR_ORIGIN_X, 4.2, INTERIOR_ORIGIN_Z - 12); // Vault gold glow
    grp.add(l1, l2);

    // Main floor + Vault room floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 28), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(INTERIOR_ORIGIN_X, 0, INTERIOR_ORIGIN_Z - 2);
    grp.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(26, 28), new THREE.MeshStandardMaterial({ color: '#1e293b' }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(INTERIOR_ORIGIN_X, 6, INTERIOR_ORIGIN_Z - 2);
    grp.add(ceil);

    // Perimeter walls
    this.addInteriorBox(26, 6, 0.8, 0, 3, 11.4, wallMat); // South
    this.addInteriorBox(0.8, 6, 28, -12.6, 3, -2, wallMat); // West
    this.addInteriorBox(0.8, 6, 28, 12.6, 3, -2, wallMat); // East
    this.addInteriorBox(26, 6, 0.8, 0, 3, -15.6, wallMat); // Far Vault back wall

    // Back divider wall with vault opening (x = -2.2..2.2 open!)
    this.addInteriorBox(10.4, 6, 0.8, -7.4, 3, -9.2, wallMat);
    this.addInteriorBox(10.4, 6, 0.8, 7.4, 3, -9.2, wallMat);
    this.addInteriorBox(4.4, 2.0, 0.8, 0, 5.0, -9.2, wallMat, false);

    // 4 Lobby Marble Columns
    for (const cx of [-7.5, 7.5]) {
      for (const cz of [4.8, -5.2]) {
        this.addInteriorBox(1.1, 6, 1.1, cx, 3, cz, wallMat);
        this.addInteriorBox(1.35, 0.35, 1.35, cx, 0.18, cz, trimMat, false);
      }
    }

    // Teller Counter + Security Glass
    this.addInteriorBox(14, 1.15, 1.5, 0, 0.58, -1.8, counterMat);
    this.addInteriorBox(14, 0.12, 1.7, 0, 1.18, -1.8, trimMat, false);
    this.addInteriorBox(14, 1.6, 0.08, 0, 2.0, -1.6, glassMat, false);

    // 2 Tellers & 2 $5,000 Cash Drawers
    this.addCashier(-3.6, -3.4, '#0f766e');
    this.addCashier(3.6, -3.4, '#0f766e');
    this.addCashDrawer('drawer_1', -3.6, -1.8, 5000);
    this.addCashDrawer('drawer_2', 3.6, -1.8, 5000);

    // Side Safe (West wall — lockpick minigame for $10,000!)
    this.addInteriorBox(1.6, 2.1, 1.3, -10.8, 1.05, -4.8, new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.85, roughness: 0.3 }));
    const sDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 1.85, 0.14),
      new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.9, roughness: 0.25 })
    );
    sDoor.position.set(INTERIOR_ORIGIN_X - 10.8, 1.05, INTERIOR_ORIGIN_Z - 4.1);
    grp.add(sDoor);
    this.safeDoorMesh = sDoor;
    this.interiorSafePos = { x: INTERIOR_ORIGIN_X - 10.8, z: INTERIOR_ORIGIN_Z - 3.6 };

    // Massive Vault Door (requires 2 C4 charges!)
    const vaultPivot = new THREE.Group();
    vaultPivot.position.set(INTERIOR_ORIGIN_X - 2.2, 0, INTERIOR_ORIGIN_Z - 9.2);
    const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.92, roughness: 0.2 });
    const vDoor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.0, 0.5), steelMat);
    vDoor.position.set(2.2, 2.0, 0);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.08, 8, 18), trimMat);
    wheel.position.set(2.2, 2.0, 0.32);
    const c4Mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.32, 0.18),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.5 })
    );
    c4Mesh.position.set(2.2, 2.0, 0.42);
    c4Mesh.visible = false;
    vaultPivot.add(vDoor, wheel, c4Mesh);
    grp.add(vaultPivot);
    this.vaultDoorPivot = vaultPivot;
    this.vaultC4Mesh = c4Mesh;
    this.vaultDoorColliderIdx = this.interiorColliders.length;
    this.interiorColliders.push({
      minX: INTERIOR_ORIGIN_X - 2.2,
      maxX: INTERIOR_ORIGIN_X + 2.2,
      minZ: INTERIOR_ORIGIN_Z - 9.5,
      maxZ: INTERIOR_ORIGIN_Z - 8.9,
    });

    // $50,000 Vault Loot — Shimmering Gold Bars & Cash Stacks!
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.92, roughness: 0.18, emissive: '#b45309', emissiveIntensity: 0.35 });
    const cashMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.5, emissive: '#15803d', emissiveIntensity: 0.25 });
    for (let i = 0; i < 4; i++) {
      const gx = INTERIOR_ORIGIN_X - 2.0 + i * 1.3;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.85), goldMat);
      bar.position.set(gx, 0.35, INTERIOR_ORIGIN_Z - 13.0);
      grp.add(bar);
    }
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 1.4), cashMat);
    pallet.position.set(INTERIOR_ORIGIN_X, 0.45, INTERIOR_ORIGIN_Z - 11.6);
    grp.add(pallet);
    this.vaultPos = { x: INTERIOR_ORIGIN_X, z: INTERIOR_ORIGIN_Z - 11.8 };

    // 2 Armed Bank Guards (patrol, shoot visible bullets & tackle player!)
    this.addInteriorGuard(-6.2, 1.6);
    this.addInteriorGuard(6.2, 1.6);

    this.addExitDoor(10.8);
  }

  private buildStoreInterior(poi: POI) {
    const grp = this.interiorGroup!;
    const isJewelry = poi.type === 'jewelry';
    const isMuseum = poi.type === 'museum';
    const floorColor = isJewelry ? '#1e293b' : isMuseum ? '#e7e5e4' : '#cbd5e1';
    const wallColor = isJewelry ? '#0f172a' : isMuseum ? '#d6d3d1' : '#e2e8f0';
    const accentColor = isJewelry ? '#06b6d4' : isMuseum ? '#d4af37' : '#f97316';

    const l1 = new THREE.PointLight('#fffbeb', 110, 26);
    l1.position.set(INTERIOR_ORIGIN_X, 4.6, INTERIOR_ORIGIN_Z);
    grp.add(l1);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(INTERIOR_ORIGIN_X, 0, INTERIOR_ORIGIN_Z);
    grp.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), new THREE.MeshStandardMaterial({ color: '#1e293b' }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(INTERIOR_ORIGIN_X, 5, INTERIOR_ORIGIN_Z);
    grp.add(ceil);

    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35, metalness: 0.5 });

    this.addInteriorBox(18, 5, 0.7, 0, 2.5, 7.8, wallMat);
    this.addInteriorBox(18, 5, 0.7, 0, 2.5, -7.8, wallMat);
    this.addInteriorBox(0.7, 5, 16, -8.8, 2.5, 0, wallMat);
    this.addInteriorBox(0.7, 5, 16, 8.8, 2.5, 0, wallMat);

    // Checkout Counter
    this.addInteriorBox(10.5, 1.15, 1.4, 0, 0.58, -3.2, new THREE.MeshStandardMaterial({ color: isJewelry ? '#334155' : '#475569' }));
    this.addInteriorBox(10.5, 0.12, 1.55, 0, 1.18, -3.2, accentMat, false);

    // 2 Cashiers + 2 Cash Registers
    const drawerCap = isMuseum ? 2500 : isJewelry ? 2000 : 1100;
    this.addCashier(-2.6, -4.7, accentColor);
    this.addCashier(2.6, -4.7, accentColor);
    this.addCashDrawer('drawer_1', -2.6, -3.2, drawerCap);
    this.addCashDrawer('drawer_2', 2.6, -3.2, drawerCap);

    // Themed props inside store
    if (poi.type === 'gas') {
      for (const sx of [-5.8, 5.8]) {
        this.addInteriorBox(1.2, 2.2, 5.0, sx, 1.1, 1.2, new THREE.MeshStandardMaterial({ color: '#334155' }));
        this.addInteriorBox(1.3, 0.2, 5.0, sx, 2.25, 1.2, accentMat, false);
      }
    } else if (isJewelry) {
      for (const cx of [-4.2, 4.2]) {
        this.addInteriorBox(2.0, 1.2, 1.4, cx, 0.6, 1.6, new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 }));
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 0.9 })
        );
        gem.position.set(INTERIOR_ORIGIN_X + cx, 1.45, INTERIOR_ORIGIN_Z + 1.6);
        grp.add(gem);
      }
    } else if (isMuseum) {
      for (const px of [-4.5, 4.5]) {
        this.addInteriorBox(1.4, 1.3, 1.4, px, 0.65, 1.6, wallMat);
        const relic = new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.32, 0.1, 32, 8),
          new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.9, roughness: 0.2 })
        );
        relic.position.set(INTERIOR_ORIGIN_X + px, 1.75, INTERIOR_ORIGIN_Z + 1.6);
        grp.add(relic);
      }
    }

    // Bonus Safe for Jewelry & Museum
    if (isJewelry || isMuseum) {
      this.addInteriorBox(1.4, 1.9, 1.2, -7.2, 0.95, -5.8, new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.85 }));
      const sDoor = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 1.65, 0.12),
        new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.9 })
      );
      sDoor.position.set(INTERIOR_ORIGIN_X - 7.2, 0.95, INTERIOR_ORIGIN_Z - 5.15);
      grp.add(sDoor);
      this.safeDoorMesh = sDoor;
      this.interiorSafePos = { x: INTERIOR_ORIGIN_X - 7.2, z: INTERIOR_ORIGIN_Z - 4.7 };
      this.addInteriorGuard(5.2, 0.8);
    }

    this.addExitDoor(7.2);
  }

  private getNearestHeistAction(): { prompt: string; kind: HeistHudState['actionKind'] } | null {
    if (!this.inInterior || !this.currentHeistPoi) return null;
    if (this.tackled) {
      return { prompt: 'SPAM [SPACE] / TAP TO BREAK FREE!', kind: null };
    }
    if (this.exitDoorPos && Math.hypot(this.exitDoorPos.x - this.myPos.x, this.exitDoorPos.z - this.myPos.z) < 3.6) {
      return { prompt: this.bagCash > 0 ? `ESCAPE WITH $${this.bagCash.toLocaleString()}` : 'PUSH DOOR TO EXIT', kind: 'exit' };
    }
    if (this.currentHeistPoi.type === 'weapons' && this.shopCounterPos && Math.hypot(this.shopCounterPos.x - this.myPos.x, this.shopCounterPos.z - this.myPos.z) < 3.4) {
      return { prompt: 'BROWSE WEAPONS, AMMO & C4', kind: 'grab_cash' };
    }
    for (const d of this.interiorDrawers) {
      if (d.grabbed < d.cap && Math.hypot(d.x - this.myPos.x, d.z - this.myPos.z) < 3.2) {
        if (this.currentHeistPoi.type === 'bank' && !this.tellersThreatened) {
          return { prompt: 'AIM A GUN AT THE TELLERS', kind: 'threaten' };
        }
        return {
          prompt: `GRAB CASH ($${(d.cap - d.grabbed).toLocaleString()} left)`,
          kind: 'grab_cash',
        };
      }
    }
    if (this.interiorSafePos && !this.safeLooted && Math.hypot(this.interiorSafePos.x - this.myPos.x, this.interiorSafePos.z - this.myPos.z) < 3.2) {
      return { prompt: 'LOCKPICK SAFE', kind: 'lockpick' };
    }
    if (this.currentHeistPoi.type === 'bank' && !this.vaultOpen && this.vaultC4Timer <= 0) {
      const distV = Math.hypot(INTERIOR_ORIGIN_X - this.myPos.x, INTERIOR_ORIGIN_Z - 8.2 - this.myPos.z);
      if (distV < 3.8) {
        return {
          prompt: this.getC4Count() >= 2 ? 'PLANT 2 C4 ON VAULT DOOR' : `NEED 2 C4 (${this.getC4Count()}/2)`,
          kind: 'plant_c4',
        };
      }
    }
    if (this.vaultOpen && !this.vaultLooted && this.vaultPos && Math.hypot(this.vaultPos.x - this.myPos.x, this.vaultPos.z - this.myPos.z) < 4.2) {
      return { prompt: 'GRAB $50,000 VAULT GOLD & CASH', kind: 'loot_vault' };
    }
    return null;
  }

  private handleInteriorInteract() {
    if (!this.inInterior || !this.currentHeistPoi || this.tackled) return;
    if (this.exitDoorPos && Math.hypot(this.exitDoorPos.x - this.myPos.x, this.exitDoorPos.z - this.myPos.z) < 3.6) {
      this.exitInterior(true);
      return;
    }
    if (this.currentHeistPoi.type === 'weapons' && this.shopCounterPos && Math.hypot(this.shopCounterPos.x - this.myPos.x, this.shopCounterPos.z - this.myPos.z) < 3.6) {
      this.callbacks.onOpenShop(this.currentHeistPoi);
      return;
    }
    for (const d of this.interiorDrawers) {
      if (d.grabbed < d.cap && Math.hypot(d.x - this.myPos.x, d.z - this.myPos.z) < 3.2) {
        if (this.currentHeistPoi.type === 'bank' && !this.tellersThreatened) {
          this.callbacks.onToast('Aim a gun (Right-Click) at the tellers first!');
          return;
        }
        if (!this.tellersThreatened) this.threatenTellers();
        const chunk = this.currentHeistPoi.type === 'bank' ? 1000 : 500;
        const take = Math.min(chunk, d.cap - d.grabbed);
        d.grabbed += take;
        this.bagCash += take;
        this.syncDuffelVisibility();
        playSound('pickup');
        this.socket.emit('heist_claim_source', { source: d.id, amount: take });
        if (d.grabbed >= d.cap) d.cashMesh.visible = false;
        this.emitHeistHud();
        return;
      }
    }
    if (this.interiorSafePos && !this.safeLooted && Math.hypot(this.interiorSafePos.x - this.myPos.x, this.interiorSafePos.z - this.myPos.z) < 3.2) {
      this.callbacks.onOpenLockpick(`${this.currentHeistPoi.name} Safe`);
      return;
    }
    if (this.currentHeistPoi.type === 'bank' && !this.vaultOpen && this.vaultC4Timer <= 0) {
      const distV = Math.hypot(INTERIOR_ORIGIN_X - this.myPos.x, INTERIOR_ORIGIN_Z - 8.2 - this.myPos.z);
      if (distV < 3.8) {
        if (this.getC4Count() < 2) {
          this.callbacks.onToast('You need at least 2 C4 charges! Buy C4 at the shop.');
          return;
        }
        this.socket.emit('heist_plant_c4');
        return;
      }
    }
    if (this.vaultOpen && !this.vaultLooted && this.vaultPos && Math.hypot(this.vaultPos.x - this.myPos.x, this.vaultPos.z - this.myPos.z) < 4.2) {
      this.vaultLooted = true;
      this.bagCash += 50000;
      this.syncDuffelVisibility();
      playSound('pickup');
      this.socket.emit('heist_claim_source', { source: 'vault', amount: 50000 });
      this.callbacks.onToast('Grabbed $50,000 in gold & cash! Escape out the green EXIT door!');
      this.emitHeistHud();
    }
  }

  private stepInterior(now: number, dt: number) {
    // 0. Push-open green exit door automatically when walking into it!
    if (this.exitDoorPos && this.exitDoorPivotL && this.exitDoorPivotR) {
      const ed = Math.hypot(this.exitDoorPos.x - this.myPos.x, this.exitDoorPos.z - this.myPos.z);
      const target = ed < 3.4 ? Math.PI * 0.56 : 0;
      this.exitDoorPivotL.rotation.y = THREE.MathUtils.damp(this.exitDoorPivotL.rotation.y, -target, 9, dt);
      this.exitDoorPivotR.rotation.y = THREE.MathUtils.damp(this.exitDoorPivotR.rotation.y, target, 9, dt);
      if (this.doorCooldown <= 0 && !this.tackled && ed < 1.95) {
        this.doorCooldown = 1.8;
        playSound('pickup');
        this.exitInterior(true);
        return;
      }
    }

    // 0b. Safehouse Wardrobe / Closet trigger (opens Character Creator / Gear Equip & Unequip!)
    if (this.inApartment && this.wardrobePos && !this.modalOpen) {
      const wd = Math.hypot(this.wardrobePos.x - this.myPos.x, this.wardrobePos.z - this.myPos.z);
      if (wd < 1.65 && this.doorCooldown <= 0) {
        this.doorCooldown = 2.4;
        this.callbacks.onOpenCharCreator();
      }
    }
    if (this.inApartment) return;

    // 1. Animate threatened cashiers & push cash stacks out onto counter
    this.interiorCashiers.forEach((c) => {
      const rig = c.mesh.userData as CharacterRig;
      if (c.handsUp) {
        rig.armL.rotation.x = THREE.MathUtils.damp(rig.armL.rotation.x, -Math.PI * 0.88, 9, dt);
        rig.armR.rotation.x = THREE.MathUtils.damp(rig.armR.rotation.x, -Math.PI * 0.88, 9, dt);
      }
    });
    if (this.tellersThreatened) {
      this.interiorDrawers.forEach((d) => {
        if (d.grabbed < d.cap) {
          d.ready = Math.min(1, d.ready + dt * 0.7);
          d.cashMesh.visible = d.ready > 0.2;
          d.cashMesh.scale.y = 0.4 + d.ready * 0.9;
        }
      });
    }

    // 2. C4 Vault Detonation Countdown
    if (this.vaultC4Timer > 0) {
      this.vaultC4Timer = Math.max(0, this.vaultC4Timer - dt);
      if (this.vaultC4Mesh) {
        this.vaultC4Mesh.visible = Math.floor(now / 120) % 2 === 0;
      }
      if (this.vaultC4Timer <= 0) {
        if (this.vaultC4Mesh) this.vaultC4Mesh.visible = false;
        this.vaultOpen = true;
        this.spawnImpactSparks(new THREE.Vector3(INTERIOR_ORIGIN_X, 2.0, INTERIOR_ORIGIN_Z - 8.8));
        this.spawnImpactSparks(new THREE.Vector3(INTERIOR_ORIGIN_X - 1, 2.2, INTERIOR_ORIGIN_Z - 8.8));
        playSound('crash');
        this.callbacks.onToast('BOOM! Vault blown open — $50,000 in gold & cash inside!');
      }
    }
    if (this.vaultOpen && this.vaultDoorPivot) {
      this.vaultDoorPivot.rotation.y = THREE.MathUtils.damp(this.vaultDoorPivot.rotation.y, -Math.PI * 0.68, 4.5, dt);
    }

    // 3. Tackled struggle damage over time
    if (this.tackled) {
      this.tackleDmgTimer += dt;
      if (this.tackleDmgTimer >= 1.1) {
        this.tackleDmgTimer = 0;
        this.socket.emit('heist_guard_hit', { damage: 7 });
      }
    }

    // 4. Armed Guards AI (shoot visible bullets + tackle player!)
    this.interiorGuards.forEach((gd) => {
      if (!gd.alive) return;
      if (gd.ragdoll) {
        gd.ragdollTimer -= dt;
        gd.vel.y -= 21 * dt;
        gd.mesh.position.addScaledVector(gd.vel, dt);
        if (gd.mesh.position.y < 0.25) {
          gd.mesh.position.y = 0.25;
          gd.vel.multiplyScalar(0.5);
          gd.angVel.multiplyScalar(0.7);
        }
        gd.mesh.rotation.x += gd.angVel.x * dt;
        gd.mesh.rotation.y += gd.angVel.y * dt;
        gd.mesh.rotation.z += gd.angVel.z * dt;
        if (gd.ragdollTimer <= 0) {
          gd.alive = false;
          this.interiorGroup?.remove(gd.mesh);
        }
        return;
      }

      const d = gd.mesh.position.distanceTo(this.myPos);
      gd.mesh.lookAt(this.myPos.x, 0.02, this.myPos.z);

      // Chase & tackle if not currently tackled
      if (!this.tackled) {
        if (d > 2.2) {
          const step = _tmpVec.copy(this.myPos).sub(gd.mesh.position).setY(0).normalize().multiplyScalar(3.6 * dt);
          const nx = gd.mesh.position.x + step.x;
          const nz = gd.mesh.position.z + step.z;
          if (!this.hitsBuilding(nx, nz, 0.45)) {
            gd.mesh.position.x = nx;
            gd.mesh.position.z = nz;
          }
        }
        gd.tackleCd -= dt;
        if (d < 2.6 && gd.tackleCd <= 0 && this.tellersThreatened) {
          this.tackled = true;
          this.tacklingGuard = gd;
          this.tackleProgress = 0;
          gd.tackleCd = 6.5;
          playSound('crash');
          this.callbacks.onToast('Guard tackled you! Spam SPACE or tap BREAK FREE!');
          this.emitHeistHud();
        }
      }

      gd.shootCd -= dt;
      if (this.tellersThreatened && !this.tackled && gd.shootCd <= 0 && d > 3.2) {
        gd.shootCd = 1.9 + Math.random() * 0.6;
        playSound('shoot');
        const gDir = _tmpVec.copy(this.myPos).sub(gd.mesh.position).normalize();
        this.spawnTracer(
          { x: gd.mesh.position.x, y: 1.4, z: gd.mesh.position.z },
          { x: gDir.x, y: gDir.y, z: gDir.z },
          true,
          'Glock',
          d
        );
        this.socket.emit('heist_guard_hit', { damage: 9 });
      }
    });

    this.heistHudTimer += dt;
    if (this.heistHudTimer >= 0.12) {
      this.heistHudTimer = 0;
      this.emitHeistHud();
    }
  }

  private emitHeistHud() {
    if (!this.inInterior || !this.currentHeistPoi) {
      this.callbacks.onHeistHud(null);
      return;
    }
    const act = this.getNearestHeistAction();
    const pType = this.currentHeistPoi.type;
    if (pType === 'weapons') {
      this.callbacks.onHeistHud(null);
      return;
    }
    const heistType: HeistHudState['poiType'] =
      pType === 'bank' || pType === 'gas' || pType === 'jewelry' || pType === 'museum' ? pType : 'gas';
    this.callbacks.onHeistHud({
      active: true,
      poiId: this.currentHeistPoi.id,
      poiName: this.currentHeistPoi.name,
      poiType: heistType,
      bagCash: this.bagCash,
      hasBag: this.bagCash > 0,
      actionPrompt: act?.prompt || null,
      actionKind: act?.kind ?? null,
      c4Count: this.getC4Count(),
      c4Timer: this.vaultC4Timer > 0 ? this.vaultC4Timer : null,
      vaultOpen: this.vaultOpen,
      safeLooted: this.safeLooted,
      tackled: this.tackled,
      tackleProgress: this.tackleProgress,
      tellerStatus: this.tellersThreatened ? 'panicked' : 'calm',
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('resize', this.onResize);
    dom.removeEventListener('click', this.onCanvasClick);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.bulletGeo.dispose();
    this.bulletCoreMat.dispose();
    this.bulletGlowMat.dispose();
    this.sparkGeo.dispose();
    this.contactShadowTex.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
