import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

interface ChristmasTreeCanvasProps {
  setStatus: (status: string) => void;
  uiVisible: boolean;
}

// --- Configuration & Constants ---
const CONFIG = {
  goldCount: 600,     // Nebula Cyan Orbs
  silverCount: 600,   // Silver/White
  gemCount: 400,      // Deep Cosmic/Purple Gems
  emeraldCount: 400,  // Astral Purple Cones
  dustCount: 1200,    // Nebula Cyan Dust
  treeHeight: 75,
  maxRadius: 30
};

// --- Color Palette ---
const PALETTE = {
  COSMIC_BLUE: 0x0b1c2d,  // Background / Deep Shadows
  NEBULA_CYAN: 0x3FD7C4,  // Highlights / Glow
  ASTRAL_PURPLE: 0x6A4C93 // Accents / Secondary Glow
};

const STATE = { TREE: 'tree', SCATTER: 'scatter', ZOOM: 'zoom' };

const ChristmasTreeCanvas: React.FC<ChristmasTreeCanvasProps> = ({ setStatus, uiVisible }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const skeletonCanvasRef = useRef<HTMLCanvasElement>(null);

  // Refs for Three.js objects to access them in animation loop without state re-renders
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const mainGroupRef = useRef<THREE.Group>(new THREE.Group());
  const backgroundGroupRef = useRef<THREE.Group>(new THREE.Group());
  
  // Logic Data
  const logicDataRef = useRef<{
    gold: any[]; silver: any[]; gem: any[]; emerald: any[]; dust: any[]; star?: THREE.Mesh;
  }>({ gold: [], silver: [], gem: [], emerald: [], dust: [] });

  const stateRef = useRef(STATE.TREE);
  const meshesRef = useRef<{
    gold?: THREE.InstancedMesh;
    silver?: THREE.InstancedMesh;
    gem?: THREE.InstancedMesh;
    emerald?: THREE.InstancedMesh;
    dust?: THREE.Points;
  }>({});

  const photoMeshesRef = useRef<THREE.Mesh[]>([]);
  const zoomTargetIndexRef = useRef(-1);
  const timeRef = useRef(0);
  
  // Hand Tracking Logic
  const handPosRef = useRef({ x: 0, y: 0 });
  const lastHandPosRef = useRef({ x: 0, y: 0 });
  const isHandPresentRef = useRef(false);
  const rotationVelocityRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let animationFrameId: number;
    
    // --- 1. Init Three.js ---
    const initThree = () => {
      if (!containerRef.current) return;

      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;

      // Scene
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(PALETTE.COSMIC_BLUE); // Cosmic Blue Background
      // Reduced fog density to reveal distant stars
      scene.fog = new THREE.FogExp2(PALETTE.COSMIC_BLUE, 0.002);
      sceneRef.current = scene;

      // Camera
      const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000); // Increased far plane for stars
      camera.position.set(0, 0, 110);
      cameraRef.current = camera;

      // Renderer
      const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0; 
      containerRef.current.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      // Environment & Lights (Dreamy Cosmic Tones)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

      const ambientLight = new THREE.AmbientLight(PALETTE.COSMIC_BLUE, 0.4); 
      scene.add(ambientLight);

      // Main Light (Nebula Cyan tint)
      const spotLight = new THREE.SpotLight(PALETTE.NEBULA_CYAN, 60); 
      spotLight.position.set(30, 60, 50);
      spotLight.angle = Math.PI / 4;
      spotLight.penumbra = 1;
      scene.add(spotLight);

      // Fill Light (Astral Purple)
      const purpleLight = new THREE.PointLight(PALETTE.ASTRAL_PURPLE, 50, 100); 
      purpleLight.position.set(-30, -20, 30);
      scene.add(purpleLight);

      // Post-Processing (Bloom)
      const renderScene = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 1.5, 0.4, 0.85);
      
      // Adjusted Bloom to be softer and less overexposed
      bloomPass.threshold = 0.85; 
      bloomPass.strength = 0.25;  // Reduced strength
      bloomPass.radius = 0.5;

      const composer = new EffectComposer(renderer);
      composer.addPass(renderScene);
      composer.addPass(bloomPass);
      composerRef.current = composer;

      // Objects
      createUniverseBackground(scene);
      createMaterialsAndMeshes(scene);
      createDust();
      
      scene.add(mainGroupRef.current);

      window.addEventListener('resize', onWindowResize);
    };

    // --- 2. Create Universe Background ---
    const createUniverseBackground = (scene: THREE.Scene) => {
        const bgGroup = new THREE.Group();
        backgroundGroupRef.current = bgGroup;
        scene.add(bgGroup);
 
        // A. Distant Stars (Small, sharp)
        const starGeo = new THREE.BufferGeometry();
        const starPos = [];
        for(let i=0; i<3000; i++) {
          const r = 500 + Math.random() * 500;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi));
        }
        starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
        const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, transparent: true, opacity: 0.6, sizeAttenuation: false }); 
        const stars = new THREE.Points(starGeo, starMat);
        bgGroup.add(stars);
 
        // B. Cosmic Nebula Particles (Large, soft, colored)
        const nebulaGeo = new THREE.BufferGeometry();
        const nebulaPos = [];
        const nebulaColors = [];
        for(let i=0; i<300; i++) {
            const r = 300 + Math.random() * 400;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            nebulaPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi));
            
            // Mix of Cyan and Purple
            const color = new THREE.Color(Math.random() > 0.4 ? PALETTE.ASTRAL_PURPLE : PALETTE.NEBULA_CYAN);
            // Randomly darken some
            color.multiplyScalar(0.5 + Math.random() * 0.5);
            nebulaColors.push(color.r, color.g, color.b);
        }
        nebulaGeo.setAttribute('position', new THREE.Float32BufferAttribute(nebulaPos, 3));
        nebulaGeo.setAttribute('color', new THREE.Float32BufferAttribute(nebulaColors, 3));
        
        const nebulaMat = new THREE.PointsMaterial({ 
            vertexColors: true, 
            size: 60, 
            transparent: true, 
            opacity: 0.15, 
            depthWrite: false, 
            blending: THREE.AdditiveBlending 
        });
        const nebula = new THREE.Points(nebulaGeo, nebulaMat);
        bgGroup.add(nebula);

        // C. Brighter Near Stars (Twinkling candidates)
        const brightStarGeo = new THREE.BufferGeometry();
        const brightStarPos = [];
        for(let i=0; i<200; i++) {
            const r = 400 + Math.random() * 200;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            brightStarPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi));
        }
        brightStarGeo.setAttribute('position', new THREE.Float32BufferAttribute(brightStarPos, 3));
        const brightStarMat = new THREE.PointsMaterial({ 
            color: PALETTE.NEBULA_CYAN, 
            size: 3.0, 
            transparent: true, 
            opacity: 0.8, 
            blending: THREE.AdditiveBlending 
        });
        const brightStars = new THREE.Points(brightStarGeo, brightStarMat);
        bgGroup.add(brightStars);
    };

    // --- 3. Create Objects (With Dreamy Cosmic Palette) ---
    const createMaterialsAndMeshes = (scene: THREE.Scene) => {
      // ORBS: Nebula Cyan
      const nebulaMat = new THREE.MeshPhysicalMaterial({
        color: PALETTE.NEBULA_CYAN, 
        metalness: 0.8, 
        roughness: 0.2, 
        clearcoat: 1.0, 
        emissive: 0x0f4a44, 
        emissiveIntensity: 1.2 // Reduced for less glare
      });

      // BOXES: Silver/Chrome
      const silverMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, 
        metalness: 1.0, 
        roughness: 0.1, 
        clearcoat: 1.0,
      });

      // DIAMONDS: Deep Cosmic Blue
      const deepCosmicMat = new THREE.MeshPhysicalMaterial({
        color: PALETTE.COSMIC_BLUE, 
        metalness: 0.5, 
        roughness: 0.0, 
        transmission: 0.2, 
        thickness: 1.5, 
        emissive: 0x050e16, 
        emissiveIntensity: 0.8 // Reduced
      });

      // CONES: Astral Purple
      const astralMat = new THREE.MeshPhysicalMaterial({
        color: PALETTE.ASTRAL_PURPLE, 
        metalness: 0.3, 
        roughness: 0.2, 
        transmission: 0.4, 
        thickness: 1.0, 
        emissive: 0x2a1e3b, 
        emissiveIntensity: 1.2 // Reduced
      });

      // Geometries
      const sphereGeo = new THREE.SphereGeometry(0.7, 16, 16);
      const boxGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
      const diamondGeo = new THREE.OctahedronGeometry(0.8, 0);
      const coneGeo = new THREE.ConeGeometry(0.5, 1.2, 8); 

      // Create Instanced Meshes
      meshesRef.current.gold = createInstancedMesh(sphereGeo, nebulaMat, CONFIG.goldCount, logicDataRef.current.gold);
      meshesRef.current.silver = createInstancedMesh(boxGeo, silverMat, CONFIG.silverCount, logicDataRef.current.silver);
      meshesRef.current.gem = createInstancedMesh(diamondGeo, deepCosmicMat, CONFIG.gemCount, logicDataRef.current.gem);
      meshesRef.current.emerald = createInstancedMesh(coneGeo, astralMat, CONFIG.emeraldCount, logicDataRef.current.emerald);

      // Tree Top Star
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(3.0, 0), 
        new THREE.MeshPhysicalMaterial({ 
          color: 0xffffff, 
          metalness: 0.8, 
          roughness: 0, 
          emissive: PALETTE.NEBULA_CYAN, 
          emissiveIntensity: 1.8 // Reduced
        })
      );
      star.userData = { treePos: new THREE.Vector3(0, CONFIG.treeHeight/2 + 2, 0), scatterPos: new THREE.Vector3(0, 60, 0) };
      star.position.copy(star.userData.treePos);
      mainGroupRef.current.add(star);
      logicDataRef.current.star = star;
    };

    const createInstancedMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, dataArray: any[]) => {
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mainGroupRef.current.add(mesh);
      generateLogicData(count, dataArray);
      return mesh;
    };

    const generateLogicData = (count: number, array: any[]) => {
      for (let i = 0; i < count; i++) {
        const h = Math.random() * CONFIG.treeHeight - CONFIG.treeHeight/2;
        const normH = (h + CONFIG.treeHeight/2) / CONFIG.treeHeight;
        const rMax = CONFIG.maxRadius * (1 - normH);
        
        const r = Math.sqrt(Math.random()) * rMax; 
        const theta = Math.random() * Math.PI * 2;
        
        const treePos = new THREE.Vector3(r * Math.cos(theta), h, r * Math.sin(theta));
        const scatterPos = randomSpherePoint(40 + Math.random()*40);

        array.push({
          treePos: treePos,
          scatterPos: scatterPos,
          currentPos: treePos.clone(),
          scale: 0.6 + Math.random() * 0.8,
          rotSpeed: new THREE.Euler(Math.random()*0.03, Math.random()*0.03, Math.random()*0.03),
          rotation: new THREE.Euler(Math.random()*Math.PI, Math.random()*Math.PI, 0)
        });
      }
    };

    const randomSpherePoint = (r: number) => {
      const u = Math.random(), v = Math.random();
      const theta = 2 * Math.PI * u, phi = Math.acos(2 * v - 1);
      return new THREE.Vector3(r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi));
    };

    const createDust = () => {
      const geo = new THREE.BufferGeometry();
      const pos = [];
      for(let i=0; i<CONFIG.dustCount; i++) {
        const h = Math.random() * CONFIG.treeHeight - CONFIG.treeHeight/2;
        const r = Math.random() * CONFIG.maxRadius * (1 - (h + CONFIG.treeHeight/2)/CONFIG.treeHeight) + 2; 
        const theta = Math.random() * Math.PI * 2;
        pos.push(r*Math.cos(theta), h, r*Math.sin(theta));
        logicDataRef.current.dust.push({
          treePos: new THREE.Vector3(r*Math.cos(theta), h, r*Math.sin(theta)),
          scatterPos: randomSpherePoint(60),
          currentPos: new THREE.Vector3(r*Math.cos(theta), h, r*Math.sin(theta))
        });
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      
      // Nebula Cyan Dust
      const dustSystem = new THREE.Points(
        geo, 
        new THREE.PointsMaterial({ 
          color: PALETTE.NEBULA_CYAN, 
          size: 0.6, 
          transparent: true, 
          opacity: 0.6, 
          blending: THREE.AdditiveBlending, 
          depthWrite: false 
        })
      );
      mainGroupRef.current.add(dustSystem);
      meshesRef.current.dust = dustSystem;
    };

    // --- 4. Animation Loop ---
    const dummy = new THREE.Object3D();

    const updateInstancedMesh = (mesh: THREE.InstancedMesh, dataArray: any[]) => {
      if (!mesh) return;
      for (let i = 0; i < dataArray.length; i++) {
        const item = dataArray[i];
        let target = stateRef.current === STATE.TREE ? item.treePos : item.scatterPos;
        if(stateRef.current === STATE.ZOOM) target = item.scatterPos;
        
        if (stateRef.current === STATE.SCATTER) item.currentPos.y += Math.sin(timeRef.current + i)*0.005;

        item.currentPos.lerp(target, 0.08);
        item.rotation.x += item.rotSpeed.x;
        item.rotation.y += item.rotSpeed.y;

        let s = item.scale;
        if(stateRef.current === STATE.ZOOM) s = item.scale * 0.6; 

        dummy.position.copy(item.currentPos);
        dummy.rotation.copy(item.rotation);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    const updateDust = () => {
      if (!meshesRef.current.dust) return;
      const positions = meshesRef.current.dust.geometry.attributes.position.array as Float32Array;
      for(let i=0; i<logicDataRef.current.dust.length; i++) {
        const item = logicDataRef.current.dust[i];
        let target = stateRef.current === STATE.TREE ? item.treePos : item.scatterPos;
        if(stateRef.current !== STATE.TREE) item.currentPos.lerp(target, 0.05);
        else {
          item.currentPos.y += 0.05;
          if(item.currentPos.y > CONFIG.treeHeight/2) item.currentPos.y = -CONFIG.treeHeight/2;
          const normH = (item.currentPos.y + CONFIG.treeHeight/2) / CONFIG.treeHeight;
          const rMax = CONFIG.maxRadius * (1-normH) + 2;
          const rCurr = Math.sqrt(item.currentPos.x**2 + item.currentPos.z**2);
          if(rCurr > rMax) {
            item.currentPos.x *= 0.98;
            item.currentPos.z *= 0.98;
          }
        }
        positions[i*3] = item.currentPos.x;
        positions[i*3+1] = item.currentPos.y;
        positions[i*3+2] = item.currentPos.z;
      }
      meshesRef.current.dust.geometry.attributes.position.needsUpdate = true;
    };

    const updatePhotos = () => {
      photoMeshesRef.current.forEach((mesh, idx) => {
          let targetPos, targetScale = 2.0; 
          
          if (stateRef.current === STATE.SCATTER) {
              targetScale = 4.0; 
              if (cameraRef.current) mesh.lookAt(cameraRef.current.position); 
          }

          if (stateRef.current === STATE.ZOOM && idx === zoomTargetIndexRef.current) {
              const targetWorldPos = new THREE.Vector3(0, 0, 80); 
              targetPos = mainGroupRef.current.worldToLocal(targetWorldPos);
              targetScale = 4.0;
              if (cameraRef.current) mesh.lookAt(cameraRef.current.position); 
          } else {
              targetPos = stateRef.current === STATE.TREE ? mesh.userData.treePos : mesh.userData.scatterPos;
              if(stateRef.current !== STATE.TREE) mesh.position.y += Math.sin(timeRef.current+idx)*0.01;
              
              if (stateRef.current === STATE.TREE) {
                  mesh.rotation.copy(mesh.userData.baseRot);
                  mesh.rotation.y += 0.01;
              }
          }
          
          mesh.position.lerp(targetPos, 0.1);
          mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
      });
    };

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      timeRef.current += 0.01;

      // Update Universe Rotation
      if (backgroundGroupRef.current) {
         backgroundGroupRef.current.rotation.y += 0.0003; 
         backgroundGroupRef.current.rotation.x += 0.0001;
      }

      updateInstancedMesh(meshesRef.current.gold!, logicDataRef.current.gold);
      updateInstancedMesh(meshesRef.current.silver!, logicDataRef.current.silver);
      updateInstancedMesh(meshesRef.current.gem!, logicDataRef.current.gem);
      updateInstancedMesh(meshesRef.current.emerald!, logicDataRef.current.emerald);

      updateDust();
      updatePhotos();

      // Star logic
      if (logicDataRef.current.star) {
        let target = stateRef.current === STATE.TREE ? logicDataRef.current.star.userData.treePos : logicDataRef.current.star.userData.scatterPos;
        logicDataRef.current.star.position.lerp(target, 0.05);
        logicDataRef.current.star.rotation.y += 0.01;
      }

      // Physics / Inertia
      if (stateRef.current === STATE.ZOOM) {
        rotationVelocityRef.current.x = 0;
        rotationVelocityRef.current.y = 0;
      } 
      else if (stateRef.current === STATE.SCATTER) {
        if (isHandPresentRef.current) {
          const deltaX = handPosRef.current.x - lastHandPosRef.current.x;
          const deltaY = handPosRef.current.y - lastHandPosRef.current.y;
          
          if (deltaX > 0.002) rotationVelocityRef.current.y += deltaX * 0.15;
          if (Math.abs(deltaY) > 0.002) rotationVelocityRef.current.x += deltaY * 0.05;
          
          lastHandPosRef.current.x = handPosRef.current.x;
          lastHandPosRef.current.y = handPosRef.current.y;
        }
        
        rotationVelocityRef.current.y = Math.min(rotationVelocityRef.current.y, 0.05);
        rotationVelocityRef.current.x = Math.max(Math.min(rotationVelocityRef.current.x, 0.02), -0.02);

        mainGroupRef.current.rotation.y += rotationVelocityRef.current.y;
        mainGroupRef.current.rotation.x += rotationVelocityRef.current.x;
        
        rotationVelocityRef.current.y *= 0.96; 
        rotationVelocityRef.current.x *= 0.92; 
        mainGroupRef.current.rotation.x *= 0.98; 

      } else if (stateRef.current === STATE.TREE) {
        mainGroupRef.current.rotation.y += 0.003;
        mainGroupRef.current.rotation.x *= 0.95;
      }

      if (composerRef.current) composerRef.current.render();
    };

    const onWindowResize = () => {
      if (!containerRef.current || !cameraRef.current || !rendererRef.current || !composerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      composerRef.current.setSize(w, h);
    };

    // --- 5. Initialize MediaPipe ---
    const setupMediaPipe = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm");
        const handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
            delegate: "GPU"
          },
          runningMode: "VIDEO", numHands: 1
        });
        
        const video = videoRef.current;
        if (!video) return;

        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = stream;
        video.addEventListener("loadeddata", () => {
          setStatus("System Ready. Show Hand.");
          predictWebcam(handLandmarker, video);
        });
      } catch (err) {
        console.error("MediaPipe Init Error:", err);
        setStatus("Camera Error (Check Permissions)");
      }
    };

    let lastVideoTime = -1;
    const predictWebcam = (handLandmarker: HandLandmarker, video: HTMLVideoElement) => {
        if (!video || !skeletonCanvasRef.current) return;
        
        if (video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            const result = handLandmarker.detectForVideo(video, performance.now());
            
            const canvas = skeletonCanvasRef.current;
            const ctx = canvas.getContext('2d');
            if(ctx) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                if (result.landmarks && result.landmarks.length > 0) {
                    const landmarks = result.landmarks[0];
                    isHandPresentRef.current = true;
                    drawSkeleton(ctx, landmarks, canvas.width, canvas.height);
                    handleGesture(landmarks);
                } else {
                    isHandPresentRef.current = false;
                }
            }
        }
        requestAnimationFrame(() => predictWebcam(handLandmarker, video));
    };

    const drawSkeleton = (ctx: CanvasRenderingContext2D, landmarks: any[], w: number, h: number) => {
        // Skeleton colors matched to Nebula Cyan and Astral Purple
        ctx.lineWidth = 3; 
        ctx.strokeStyle = '#3FD7C4'; // Nebula Cyan Lines
        ctx.fillStyle = '#6A4C93';   // Astral Purple Joints
        const connections = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
        ctx.beginPath();
        for (let i = 0; i < connections.length; i++) {
            const start = landmarks[connections[i][0]], end = landmarks[connections[i][1]];
            ctx.moveTo(start.x * w, start.y * h); ctx.lineTo(end.x * w, end.y * h);
        }
        ctx.stroke();
        for(let i=0; i<landmarks.length; i++) {
            ctx.beginPath(); ctx.arc(landmarks[i].x * w, landmarks[i].y * h, 4, 0, 2 * Math.PI); ctx.fill();
        }
    };

    const handleGesture = (landmarks: any[]) => {
        const palmX = 1 - (landmarks[0].x + landmarks[9].x) / 2;
        const palmY = (landmarks[0].y + landmarks[9].y) / 2;
        handPosRef.current.x = handPosRef.current.x * 0.8 + palmX * 0.2;
        handPosRef.current.y = handPosRef.current.y * 0.8 + palmY * 0.2;

        let folded = 0;
        [8,12,16,20].forEach(i => { 
            const d = Math.sqrt(Math.pow(landmarks[i].x-landmarks[0].x,2) + Math.pow(landmarks[i].y-landmarks[0].y,2));
            if(d < 0.35) folded++; 
        });
        const dPinch = Math.sqrt(Math.pow(landmarks[4].x-landmarks[8].x,2) + Math.pow(landmarks[4].y-landmarks[8].y,2));
        
        const isPinch = dPinch < 0.1;
        const isFist = folded >= 4;
        const isOpen = !isFist && !isPinch;

        if (isPinch && stateRef.current === STATE.SCATTER) {
            if (photoMeshesRef.current.length > 0) {
                stateRef.current = STATE.ZOOM;
                setStatus("Status: <span class='text-yellow-300'>Holding Photo</span>");
                
                if (zoomTargetIndexRef.current === -1 && photoMeshesRef.current.length > 0) {
                    let minDist = Infinity;
                    let bestIdx = 0;
                    const camPos = cameraRef.current!.position;
                    const worldPos = new THREE.Vector3();

                    photoMeshesRef.current.forEach((mesh, idx) => {
                        mesh.getWorldPosition(worldPos);
                        const d = worldPos.distanceTo(camPos);
                        if (d < minDist) {
                            minDist = d;
                            bestIdx = idx;
                        }
                    });
                    zoomTargetIndexRef.current = bestIdx;
                }
            } else {
                setStatus("Status: <span class='text-gray-400'>No Photos Uploaded</span>");
            }
        } else if (isFist) {
            stateRef.current = STATE.TREE;
            zoomTargetIndexRef.current = -1;
            rotationVelocityRef.current.x = 0;
            rotationVelocityRef.current.y = 0;
            setStatus("Status: <span class='text-[#3FD7C4]'>Gathering Tree</span>");
        } else if (isOpen) {
            if(stateRef.current === STATE.ZOOM && !isPinch) {
                stateRef.current = STATE.SCATTER;
                zoomTargetIndexRef.current = -1;
            } else if (stateRef.current === STATE.TREE) {
                stateRef.current = STATE.SCATTER;
                lastHandPosRef.current.x = handPosRef.current.x;
                lastHandPosRef.current.y = handPosRef.current.y;
            }
            setStatus("Status: <span class='text-[#6A4C93]'>Star Scatter</span>");
        }
    };

    // --- Bootstrap ---
    initThree();
    setupMediaPipe();
    animate();

    // Event listener for photo uploads
    const handlePhotoUpload = (e: CustomEvent<FileList>) => {
       const files = e.detail;
       if (!files.length) return;
       for(let i=0; i<files.length; i++) {
           const reader = new FileReader();
           reader.onload = function(evt) {
               if(evt.target?.result) {
                 const img = new Image();
                 img.src = evt.target.result as string;
                 img.onload = () => addPhotoMesh(img);
               }
           }
           reader.readAsDataURL(files[i]);
       }
       setStatus(`Added ${files.length} photos`);
    };
    
    // Custom logic to add photo mesh to existing scene ref
    const addPhotoMesh = (img: HTMLImageElement) => {
        if(!mainGroupRef.current) return;
        const tex = new THREE.Texture(img);
        tex.needsUpdate = true;
        tex.colorSpace = THREE.SRGBColorSpace;
        let w = 4, h = 4;
        if(img.width > img.height) h = 4 * (img.height/img.width);
        else w = 4 * (img.width/img.height);

        const geo = new THREE.PlaneGeometry(w, h);
        // Use pure white color so textures are not darkened.
        const mat = new THREE.MeshBasicMaterial({ 
            map: tex, 
            side: THREE.DoubleSide, 
            color: 0xffffff 
        });
        const mesh = new THREE.Mesh(geo, mat);
        
        // Photo Frame - contrasting color (darker cosmic blue)
        const frame = new THREE.Mesh(
            new THREE.BoxGeometry(w+0.2, h+0.2, 0.1), 
            new THREE.MeshPhysicalMaterial({
                color: PALETTE.COSMIC_BLUE, 
                roughness: 0.5, 
                metalness: 0.5,
                emissive: 0x000000
            })
        );
        frame.position.z = -0.06;
        mesh.add(frame);

        const h_pos = (Math.random() - 0.5) * CONFIG.treeHeight;
        const normH = (h_pos + CONFIG.treeHeight/2) / CONFIG.treeHeight;
        const maxR = CONFIG.maxRadius * (1 - normH);
        
        const r = maxR * (0.3 + 0.6 * Math.sqrt(Math.random()));
        const theta = Math.random() * Math.PI * 2;
        
        const treePos = new THREE.Vector3(r * Math.cos(theta), h_pos, r * Math.sin(theta));
        const scatterPos = randomSpherePoint(50);

        mesh.userData = { treePos, scatterPos, baseRot: new THREE.Euler(0, Math.random()*Math.PI, 0) };
        mesh.position.copy(treePos);
        photoMeshesRef.current.push(mesh);
        mainGroupRef.current.add(mesh);
    };

    window.addEventListener('photo-upload', handlePhotoUpload as EventListener);

    return () => {
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('photo-upload', handlePhotoUpload as EventListener);
      cancelAnimationFrame(animationFrameId);
      if(containerRef.current && rendererRef.current) {
        containerRef.current.removeChild(rendererRef.current.domElement);
      }
      rendererRef.current?.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full shadow-[0_0_50px_rgba(63,215,196,0.1)]">
      <div ref={containerRef} className="w-full h-full block" />
      
      {/* Video Preview (Hidden or Small) */}
      <div className={`absolute top-5 right-5 w-40 h-28 z-20 border-2 border-[#3FD7C4]/30 rounded-lg overflow-hidden scale-x-[-1] shadow-lg bg-[#0b1c2d]/50 transition-opacity duration-500 ${uiVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <video ref={videoRef} className="w-full h-full object-cover opacity-60 absolute top-0 left-0" autoPlay playsInline muted />
        <canvas ref={skeletonCanvasRef} className="absolute top-0 left-0 w-full h-full z-10" />
      </div>

      {/* Loading Overlay */}
      <div id="loading" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[#3FD7C4] text-xl tracking-[0.2em] z-50 pointer-events-none animate-pulse">
        CRYSTALLIZING...
      </div>
    </div>
  );
};

export default ChristmasTreeCanvas;