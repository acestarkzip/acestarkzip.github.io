import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import URDFLoader from "https://cdn.jsdelivr.net/npm/urdf-loader@0.13.1/src/URDFLoader.js";

(() => {
  "use strict";

  const panel = document.getElementById("digital-twin-panel");
  const canvas = document.getElementById("digital-twin-canvas");
  if (!panel || !canvas) return;

  const statusNode = document.getElementById("dt-status");
  const modelNameNode = document.getElementById("dt-model-name");
  const modelDetailNode = document.getElementById("dt-model-detail");
  const structureNode = document.getElementById("dt-structure");
  const sourceLinkNode = document.getElementById("dt-source-link");
  const errorNode = document.getElementById("dt-load-error");
  const rotateButton = document.getElementById("dt-rotate-toggle");
  const rotateLabel = document.getElementById("dt-rotate-label");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const MODELS = {
    k1: {
      name: "AI SAPIENS K1",
      detail: "HUMANOID · K1 REV 1",
      structure: "STRUCTURE / 23 DOF",
      targetHeight: 1.82,
      urdf: "https://raw.githubusercontent.com/ROBOTIS-GIT/ai_sapiens/main/ai_sapiens_description/urdf/k1_rev1/k1.urdf",
      source: "https://github.com/ROBOTIS-GIT/ai_sapiens/tree/main/ai_sapiens_description/urdf/k1_rev1",
      sourceLabel: "ROBOTIS / AI SAPIENS"
    },
    deux: {
      name: "XYZ DEUX",
      detail: "MOBILE MANIPULATOR · DUAL 7-DOF ARMS",
      structure: "STRUCTURE / MOBILE BASE + DUAL ARMS",
      targetHeight: 1.78,
      urdf: "https://raw.githubusercontent.com/xyz-brainx/deux_description/main/urdf/deux/deux.urdf",
      source: "https://github.com/xyz-brainx/deux_description",
      sourceLabel: "XYZ-BRAINX / DEUX"
    }
  };

  const PACKAGE_ROOTS = {
    ai_sapiens_description: "https://raw.githubusercontent.com/ROBOTIS-GIT/ai_sapiens/main/ai_sapiens_description/",
    deux_description: "https://raw.githubusercontent.com/xyz-brainx/deux_description/main/"
  };

  const DEFAULT_ACTIVITY = { k1: "stairs-up", deux: "pick-place" };

  const K1_TRACKS = {
    walk: {
      speed: 0.43,
      hip: [[0,-0.19],[0.14,-0.11],[0.30,0.25],[0.43,0.34],[0.58,0.06],[0.78,-0.27],[1,-0.19]],
      knee: [[0,0.10],[0.14,0.06],[0.30,0.72],[0.43,0.60],[0.58,0.12],[0.78,0.06],[1,0.10]],
      ankle: [[0,0.09],[0.14,0.04],[0.30,-0.25],[0.43,-0.27],[0.58,0.07],[0.78,0.14],[1,0.09]],
      lean: 0.018,
      bob: 0.010
    },
    "stairs-up": {
      speed: 0.30,
      hip: [[0,-0.13],[0.15,0.02],[0.30,0.48],[0.43,0.57],[0.58,0.26],[0.76,-0.10],[1,-0.13]],
      knee: [[0,0.12],[0.15,0.12],[0.30,1.12],[0.43,1.00],[0.58,0.48],[0.76,0.12],[1,0.12]],
      ankle: [[0,0.04],[0.15,-0.05],[0.30,-0.32],[0.43,-0.26],[0.58,-0.08],[0.76,0.13],[1,0.04]],
      lean: 0.075,
      bob: 0.025
    },
    "stairs-down": {
      speed: 0.25,
      hip: [[0,0.13],[0.18,0.39],[0.34,0.31],[0.51,-0.10],[0.69,-0.31],[0.84,-0.10],[1,0.13]],
      knee: [[0,0.10],[0.18,0.91],[0.34,0.76],[0.51,0.34],[0.69,0.10],[0.84,0.08],[1,0.10]],
      ankle: [[0,-0.07],[0.18,-0.27],[0.34,0.07],[0.51,0.22],[0.69,0.17],[0.84,0.08],[1,-0.07]],
      lean: -0.055,
      bob: 0.018
    }
  };

  // Coordinated task cycle for DEUX. Values are joint radians and stay inside the URDF limits.
  const DEUX_POSES = [
    {t:0.00, arm:[-0.18,-1.02,0.08,1.16,0.00,0.05,0.00], lift:-0.10, grip:0.04},
    {t:0.15, arm:[-0.30,-1.20,0.19,1.40,0.05,0.15,0.03], lift:-0.15, grip:0.04},
    {t:0.31, arm:[-0.43,-1.43,0.31,1.63,0.11,0.24,0.07], lift:-0.25, grip:0.12},
    {t:0.43, arm:[-0.45,-1.48,0.33,1.66,0.13,0.26,0.08], lift:-0.26, grip:1.00},
    {t:0.59, arm:[-0.24,-1.17,0.19,1.34,0.07,0.17,0.04], lift:-0.09, grip:1.00},
    {t:0.75, arm:[0.16,-0.98,-0.12,1.10,-0.05,0.13,-0.03], lift:-0.09, grip:1.00},
    {t:0.86, arm:[0.29,-1.08,-0.18,1.22,-0.08,0.16,-0.04], lift:-0.14, grip:0.02},
    {t:1.00, arm:[-0.18,-1.02,0.08,1.16,0.00,0.05,0.00], lift:-0.10, grip:0.04}
  ];

  let scene;
  let camera;
  let renderer;
  let controls;
  let modelPivot;
  let robotMotionRoot;
  let currentRobot;
  let currentModel = null;
  let currentActivity = DEFAULT_ACTIVITY.k1;
  let runtimeReady = false;
  let runtimePromise = null;
  let inView = false;
  let frameHandle = 0;
  let lastFrameTime = 0;
  let interactionUntil = 0;
  let autoRotate = false;
  let resizeObserver;
  let loadSequence = 0;
  let trainingPropGroup;
  let movingWorkpiece;
  let workpieceOutline;
  let workpiecePath = null;
  let animationEpoch = 0;
  let disposed = false;

  const setStatus = (message) => {
    if (statusNode) statusNode.textContent = message;
  };

  const smooth = (value) => {
    const t = THREE.MathUtils.clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };

  const wrap01 = (value) => ((value % 1) + 1) % 1;

  function sampleTrack(track, phase) {
    const t = wrap01(phase);
    for (let i = 0; i < track.length - 1; i += 1) {
      const a = track[i];
      const b = track[i + 1];
      if (t >= a[0] && t <= b[0]) {
        const local = smooth((t - a[0]) / Math.max(0.0001, b[0] - a[0]));
        return THREE.MathUtils.lerp(a[1], b[1], local);
      }
    }
    return track[track.length - 1][1];
  }

  function samplePoseSequence(sequence, phase) {
    const t = wrap01(phase);
    for (let i = 0; i < sequence.length - 1; i += 1) {
      const a = sequence[i];
      const b = sequence[i + 1];
      if (t >= a.t && t <= b.t) {
        const u = smooth((t - a.t) / Math.max(0.0001, b.t - a.t));
        return {
          arm: a.arm.map((value, index) => THREE.MathUtils.lerp(value, b.arm[index], u)),
          lift: THREE.MathUtils.lerp(a.lift, b.lift, u),
          grip: THREE.MathUtils.lerp(a.grip, b.grip, u)
        };
      }
    }
    const last = sequence[sequence.length - 1];
    return { arm:[...last.arm], lift:last.lift, grip:last.grip };
  }

  const updateRotateButton = () => {
    if (!rotateButton) return;
    rotateButton.setAttribute("aria-pressed", String(autoRotate));
    rotateButton.setAttribute(
      "aria-label",
      autoRotate ? "Pause automatic model rotation" : "Start automatic model rotation"
    );
    if (rotateLabel) rotateLabel.textContent = autoRotate ? "AUTO ROTATE" : "FIXED VIEW";
  };

  const updateModelButtons = (key) => {
    panel.querySelectorAll("[data-dt-model]").forEach((button) => {
      const active = button.dataset.dtModel === key;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    panel.querySelectorAll("[data-dt-activity-group]").forEach((group) => {
      group.hidden = group.dataset.dtActivityGroup !== key;
    });
  };

  const updateActivityButtons = (key) => {
    panel.querySelectorAll("[data-dt-activity]").forEach((button) => {
      const active = button.dataset.dtActivity === key;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };

  function createStage() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x050805, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, width / height, 0.01, 80);
    camera.up.set(0, 1, 0);

    scene.add(new THREE.HemisphereLight(0xeaf4df, 0x172016, 1.75));

    const keyLight = new THREE.DirectionalLight(0xfff8eb, 2.6);
    keyLight.position.set(2.8, 4.6, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1536, 1536);
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -3;
    keyLight.shadow.camera.right = 3;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -3;
    keyLight.shadow.bias = -0.00012;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdcefd0, 1.05);
    fillLight.position.set(-3.2, 2.0, 2.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x8fcf36, 1.55);
    rimLight.position.set(-1.8, 2.5, -3.2);
    scene.add(rimLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshStandardMaterial({ color: 0x071008, roughness: 0.92, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.025;
    floor.receiveShadow = true;
    scene.add(floor);

    const stagePad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 0.024, 96),
      new THREE.MeshStandardMaterial({ color: 0x0b130a, roughness: 0.78, metalness: 0.22 })
    );
    stagePad.position.y = -0.005;
    stagePad.receiveShadow = true;
    stagePad.castShadow = true;
    scene.add(stagePad);

    const grid = new THREE.GridHelper(5.2, 52, 0x6c9f2b, 0x26381b);
    grid.position.y = 0.009;
    grid.material.transparent = true;
    grid.material.opacity = 0.15;
    scene.add(grid);

    const stageRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.686, 128),
      new THREE.MeshBasicMaterial({
        color: 0x9ae600,
        transparent: true,
        opacity: 0.60,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    stageRing.rotation.x = -Math.PI / 2;
    stageRing.position.y = 0.009;
    scene.add(stageRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.77, 0.775, 128),
      new THREE.MeshBasicMaterial({
        color: 0x719c32,
        transparent: true,
        opacity: 0.21,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.01;
    scene.add(innerRing);

    modelPivot = new THREE.Group();
    scene.add(modelPivot);
    robotMotionRoot = new THREE.Group();
    modelPivot.add(robotMotionRoot);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.rotateSpeed = 0.58;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI * 0.60;
    controls.target.set(0, 0.9, 0);
    controls.update();

    controls.addEventListener("start", () => {
      interactionUntil = performance.now() + 3600;
    });
    controls.addEventListener("end", () => {
      interactionUntil = performance.now() + 2400;
    });

    const resize = () => {
      if (!renderer || !camera || disposed) return;
      const box = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, box.width);
      const nextHeight = Math.max(1, box.height);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight, false);
      if (currentRobot) frameCameraToRobot(currentRobot);
    };

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(panel);
      resizeObserver.observe(canvas);
    } else {
      window.addEventListener("resize", resize, { passive: true });
    }

    runtimeReady = true;
    updateRotateButton();
  }

  function disposeObject(root) {
    if (!root) return;
    root.traverse((node) => {
      if (node.geometry && typeof node.geometry.dispose === "function") node.geometry.dispose();
      if (node.material) {
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach((material) => {
          if (material && typeof material.dispose === "function") material.dispose();
        });
      }
    });
    if (root.parent) root.parent.remove(root);
  }

  function removeTrainingProps() {
    if (trainingPropGroup) disposeObject(trainingPropGroup);
    trainingPropGroup = null;
    movingWorkpiece = null;
    workpieceOutline = null;
    workpiecePath = null;
  }

  function toDisplayMaterial(original) {
    const source = Array.isArray(original) ? original[0] : original;
    const color = source && source.color ? source.color.clone() : new THREE.Color(0xd4ddd0);
    const opacity = source && Number.isFinite(source.opacity) ? source.opacity : 1;
    return new THREE.MeshStandardMaterial({
      color,
      metalness: 0.31,
      roughness: 0.34,
      transparent: opacity < 1,
      opacity,
      side: source && source.side !== undefined ? source.side : THREE.FrontSide
    });
  }

  function applyDisplayMaterials(root) {
    root.traverse((node) => {
      if (!node.isMesh) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      const upgraded = materials.map((material) => toDisplayMaterial(material));
      node.material = Array.isArray(node.material) ? upgraded : upgraded[0];
      node.castShadow = true;
      node.receiveShadow = true;
    });
  }

  function frameCameraToRobot(robot) {
    if (!robot || !camera || !controls) return;

    robot.updateMatrixWorld(true);
    modelPivot.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(robot);
    if (bounds.isEmpty()) return;

    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const canvasRect = canvas.getBoundingClientRect();
    const aspect = Math.max(0.6, canvasRect.width / Math.max(1, canvasRect.height));
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const fitHeight = size.y / (2 * Math.tan(vFov / 2) * 0.82);
    const fitWidth = size.x / (2 * Math.tan(hFov / 2) * 0.78);
    const fitDepth = size.z / (2 * Math.tan(hFov / 2) * 0.78);
    const distance = Math.max(fitHeight, fitWidth, fitDepth, 2.1) * 1.05;

    controls.target.set(center.x, center.y + size.y * 0.015, center.z);
    camera.position.set(
      center.x + distance * 0.31,
      center.y + size.y * 0.12,
      center.z + distance
    );
    camera.near = 0.015;
    camera.far = Math.max(40, distance * 9);
    camera.updateProjectionMatrix();
    controls.update();
  }

  function frameRobot(robot, model) {
    // URDF uses Z-up; rotate it into Three.js Y-up.
    robot.rotation.x = -Math.PI / 2;
    robot.updateMatrixWorld(true);

    const initialBounds = new THREE.Box3().setFromObject(robot);
    if (initialBounds.isEmpty()) throw new Error("URDF parsed, but no STL mesh geometry was attached.");

    const initialSize = initialBounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(initialSize.y) || initialSize.y <= 0) {
      throw new Error("Robot model has invalid vertical dimensions.");
    }

    const scale = model.targetHeight / initialSize.y;
    const center = initialBounds.getCenter(new THREE.Vector3());

    robot.scale.setScalar(scale);
    robot.position.set(
      -center.x * scale,
      -initialBounds.min.y * scale,
      -center.z * scale
    );
    robot.updateMatrixWorld(true);

    robotMotionRoot.add(robot);
    modelPivot.rotation.set(0, -0.25, 0);
    modelPivot.position.set(0, 0, 0);
    robotMotionRoot.rotation.set(0, 0, 0);
    robotMotionRoot.position.set(0, 0, 0);

    frameCameraToRobot(robot);
  }

  function setJoint(robot, name, value) {
    if (robot && robot.joints && robot.joints[name] && Number.isFinite(value)) {
      robot.setJointValue(name, value);
    }
  }

  function addWalkTrainingProps() {
    removeTrainingProps();
    trainingPropGroup = new THREE.Group();
    const markerMaterial = new THREE.MeshBasicMaterial({
      color: 0x9ae600,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide
    });
    for (let i = 0; i < 4; i += 1) {
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.055, 0.061, 40),
        markerMaterial.clone()
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(0.42 + i * 0.22, 0.014, i % 2 === 0 ? -0.15 : 0.15);
      trainingPropGroup.add(marker);
    }
    modelPivot.add(trainingPropGroup);
  }

  function addStepTrainingProps() {
    removeTrainingProps();
    trainingPropGroup = new THREE.Group();

    const stepMaterial = new THREE.MeshStandardMaterial({
      color: 0x18291a,
      metalness: 0.42,
      roughness: 0.40
    });
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x9ae600,
      transparent: true,
      opacity: 0.65
    });

    for (let i = 0; i < 3; i += 1) {
      const height = 0.12 * (i + 1);
      const stepGeometry = new THREE.BoxGeometry(0.31, height, 0.72);
      const step = new THREE.Mesh(stepGeometry, stepMaterial.clone());
      step.position.set(0.45 + i * 0.24, height / 2, 0);
      step.castShadow = true;
      step.receiveShadow = true;
      trainingPropGroup.add(step);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(stepGeometry),
        edgeMaterial.clone()
      );
      edges.position.copy(step.position);
      trainingPropGroup.add(edges);

      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(0.30, 0.006, 0.70),
        new THREE.MeshStandardMaterial({ color: 0x263d16, emissive: 0x183000, emissiveIntensity: 0.17, roughness: 0.55 })
      );
      tread.position.set(step.position.x, height + 0.004, step.position.z);
      trainingPropGroup.add(tread);
    }

    modelPivot.add(trainingPropGroup);
  }

  function localHandPosition(linkName) {
    const link = currentRobot && currentRobot.links ? currentRobot.links[linkName] : null;
    if (!link) return null;
    currentRobot.updateMatrixWorld(true);
    modelPivot.updateMatrixWorld(true);
    const world = link.getWorldPosition(new THREE.Vector3());
    return modelPivot.worldToLocal(world);
  }

  function addDeuxTaskProps() {
    removeTrainingProps();
    trainingPropGroup = new THREE.Group();

    const leftHand = localHandPosition("left_arm_hand");
    const rightHand = localHandPosition("right_arm_hand");
    const handMid = leftHand && rightHand
      ? leftHand.clone().add(rightHand).multiplyScalar(0.5)
      : new THREE.Vector3(0, 0.85, 0);

    let side = leftHand && rightHand
      ? rightHand.clone().sub(leftHand).normalize()
      : new THREE.Vector3(0, 0, 1);
    if (side.lengthSq() < 0.01) side.set(0, 0, 1);

    const forward = new THREE.Vector3(1, 0, 0);
    const tableCenter = handMid.clone().add(forward.multiplyScalar(0.20));
    tableCenter.y = Math.max(0.34, handMid.y - 0.24);

    const tableMaterial = new THREE.MeshStandardMaterial({
      color: 0x152018,
      metalness: 0.58,
      roughness: 0.34
    });
    const railMaterial = new THREE.MeshStandardMaterial({
      color: 0x33452d,
      metalness: 0.68,
      roughness: 0.28
    });
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.62), tableMaterial);
    table.position.copy(tableCenter);
    table.castShadow = true;
    table.receiveShadow = true;
    trainingPropGroup.add(table);

    const tableEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(table.geometry),
      new THREE.LineBasicMaterial({ color: 0x719b40, transparent: true, opacity: 0.46 })
    );
    tableEdge.position.copy(table.position);
    trainingPropGroup.add(tableEdge);

    const legGeometry = new THREE.BoxGeometry(0.035, Math.max(0.08, tableCenter.y), 0.035);
    const legPositions = [
      [-0.30,-0.25],[0.30,-0.25],[-0.30,0.25],[0.30,0.25]
    ];
    legPositions.forEach(([x,z]) => {
      const leg = new THREE.Mesh(legGeometry, railMaterial);
      leg.position.set(tableCenter.x + x, tableCenter.y / 2 - 0.02, tableCenter.z + z);
      leg.castShadow = true;
      trainingPropGroup.add(leg);
    });

    const source = tableCenter.clone().add(side.clone().multiplyScalar(-0.22));
    const destination = tableCenter.clone().add(side.clone().multiplyScalar(0.22));
    source.y += 0.105;
    destination.y += 0.105;

    const trayMaterial = new THREE.MeshStandardMaterial({
      color: 0x293a22,
      metalness: 0.32,
      roughness: 0.5
    });
    [source, destination].forEach((position) => {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.035, 0.20), trayMaterial.clone());
      tray.position.set(position.x, tableCenter.y + 0.035, position.z);
      tray.castShadow = true;
      tray.receiveShadow = true;
      trainingPropGroup.add(tray);
      const rim = new THREE.LineSegments(
        new THREE.EdgesGeometry(tray.geometry),
        new THREE.LineBasicMaterial({ color: 0x9ae600, transparent: true, opacity: 0.52 })
      );
      rim.position.copy(tray.position);
      trainingPropGroup.add(rim);
    });

    const itemMaterial = new THREE.MeshStandardMaterial({
      color: 0x91d832,
      emissive: 0x284d08,
      emissiveIntensity: 0.38,
      metalness: 0.52,
      roughness: 0.26
    });
    movingWorkpiece = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.115, 0.115), itemMaterial);
    movingWorkpiece.position.copy(source);
    movingWorkpiece.castShadow = true;
    movingWorkpiece.receiveShadow = true;
    trainingPropGroup.add(movingWorkpiece);

    workpieceOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(movingWorkpiece.geometry),
      new THREE.LineBasicMaterial({ color: 0xc4ff72, transparent: true, opacity: 0.82 })
    );
    workpieceOutline.position.copy(source);
    trainingPropGroup.add(workpieceOutline);

    workpiecePath = { source, destination, tableCenter };
    modelPivot.add(trainingPropGroup);
  }

  function updateK1Motion(elapsed) {
    if (!currentRobot || !robotMotionRoot) return;

    const track = K1_TRACKS[currentActivity] || K1_TRACKS.walk;
    const phase = wrap01(elapsed * track.speed);
    const phaseRadians = phase * Math.PI * 2;

    ["left", "right"].forEach((side, index) => {
      const legPhase = wrap01(phase + (index === 0 ? 0 : 0.5));
      const hip = sampleTrack(track.hip, legPhase);
      const knee = sampleTrack(track.knee, legPhase);
      const ankle = sampleTrack(track.ankle, legPhase);
      const sideSign = index === 0 ? 1 : -1;
      const swingAmount = THREE.MathUtils.clamp((knee - 0.08) / 0.92, 0, 1);

      setJoint(currentRobot, side + "_hip_pitch_joint", hip);
      setJoint(currentRobot, side + "_hip_roll_joint", sideSign * (0.028 + 0.026 * Math.sin(phaseRadians)));
      setJoint(currentRobot, side + "_hip_yaw_joint", sideSign * 0.035 * Math.sin(phaseRadians - 0.4));
      setJoint(currentRobot, side + "_knee_joint", knee);
      setJoint(currentRobot, side + "_ankle_pitch_joint", ankle);
      setJoint(currentRobot, side + "_ankle_roll_joint", -sideSign * 0.025 * Math.sin(phaseRadians + 0.3));

      // Arms counter-swing against the legs, with a small elbow bend for balance.
      setJoint(currentRobot, side + "_shoulder_pitch_joint", -hip * 0.58);
      setJoint(currentRobot, side + "_shoulder_yaw_joint", sideSign * 0.045 * Math.sin(phaseRadians));
      setJoint(currentRobot, side + "_elbow_joint", 0.17 + 0.17 * swingAmount);
      setJoint(currentRobot, side + "_wrist_roll_joint", -sideSign * 0.035 * Math.sin(phaseRadians));
    });

    setJoint(currentRobot, "left_shoulder_roll_joint", 0.12 + 0.025 * Math.sin(phaseRadians));
    setJoint(currentRobot, "right_shoulder_roll_joint", -0.12 - 0.025 * Math.sin(phaseRadians));
    setJoint(currentRobot, "waist_yaw_joint", -0.075 * Math.sin(phaseRadians));

    const supportTransfer = Math.sin(phaseRadians * 2);
    robotMotionRoot.position.y = Math.max(0, supportTransfer) * track.bob;
    robotMotionRoot.position.x = 0.012 * Math.sin(phaseRadians);
    robotMotionRoot.rotation.z = -track.lean + 0.018 * Math.sin(phaseRadians);
    robotMotionRoot.rotation.x = 0.025 * Math.sin(phaseRadians * 2);
  }

  function applyDeuxArmPose(side, pose, grip) {
    const sign = side === "left" ? 1 : -1;
    const prefix = side === "left" ? "arm_l_joint" : "arm_r_joint";

    for (let i = 0; i < 7; i += 1) {
      setJoint(currentRobot, prefix + (i + 1), sign * pose[i]);
    }

    const hand = side === "left" ? "left_hand_" : "right_hand_";
    setJoint(currentRobot, hand + "thumb_joint_1", sign * (0.12 + 0.54 * grip));
    setJoint(currentRobot, hand + "thumb_joint_2", 0.06 + 0.34 * grip);
    setJoint(currentRobot, hand + "thumb_joint_3", 0.08 + 0.32 * grip);
    setJoint(currentRobot, hand + "index_joint_1", sign * (0.10 + 0.92 * grip));
    setJoint(currentRobot, hand + "index_joint_2", 0.06 + 0.40 * grip);
    setJoint(currentRobot, hand + "third_joint_1", sign * (0.10 + 0.92 * grip));
    setJoint(currentRobot, hand + "third_joint_2", 0.06 + 0.40 * grip);
  }

  function updateDeuxMotion(elapsed) {
    if (!currentRobot) return;

    const phase = wrap01(elapsed / 10.5);
    const pose = samplePoseSequence(DEUX_POSES, phase);

    applyDeuxArmPose("left", pose.arm, pose.grip);
    applyDeuxArmPose("right", pose.arm, pose.grip);
    setJoint(currentRobot, "lift_joint", pose.lift);

    // Keep the base planted while the upper body shifts its working posture.
    robotMotionRoot.position.y = 0.004 * Math.sin(phase * Math.PI * 2);
    robotMotionRoot.position.x = 0.006 * Math.sin(phase * Math.PI * 2);
    robotMotionRoot.rotation.z = 0.012 * Math.sin(phase * Math.PI * 2);

    if (movingWorkpiece && workpiecePath) {
      const source = workpiecePath.source;
      const destination = workpiecePath.destination;
      let position;

      if (phase < 0.43) {
        position = source.clone();
      } else if (phase < 0.58) {
        const liftT = smooth((phase - 0.43) / 0.15);
        position = source.clone().lerp(destination.clone().add(new THREE.Vector3(0, 0.22, 0)), liftT);
      } else if (phase < 0.82) {
        const transferT = smooth((phase - 0.58) / 0.24);
        position = source.clone().lerp(destination, transferT);
        position.y += Math.sin(transferT * Math.PI) * 0.22;
      } else {
        const lowerT = smooth((phase - 0.82) / 0.08);
        position = destination.clone().add(new THREE.Vector3(0, 0.22 * (1 - lowerT), 0));
      }

      movingWorkpiece.position.copy(position);
      movingWorkpiece.rotation.set(phase * 1.2, phase * 2.4, phase * 0.55);
      if (workpieceOutline) {
        workpieceOutline.position.copy(movingWorkpiece.position);
        workpieceOutline.rotation.copy(movingWorkpiece.rotation);
      }
    }
  }

  function updateTrainingMotion(elapsed) {
    if (currentModel === "k1") updateK1Motion(elapsed);
    if (currentModel === "deux") updateDeuxMotion(elapsed);
  }

  function setActivity(mode) {
    if (!currentModel || !currentRobot) return;
    currentActivity = mode;
    animationEpoch = performance.now();
    updateActivityButtons(mode);
    removeTrainingProps();

    if (currentModel === "k1") {
      if (mode === "walk") addWalkTrainingProps();
      else addStepTrainingProps();
      setStatus(mode === "walk"
        ? "K1 TRAINING · GAIT CYCLE"
        : mode === "stairs-up"
          ? "K1 TRAINING · STAIR ASCENT SEQUENCE"
          : "K1 TRAINING · CONTROLLED DESCENT");
    } else {
      addDeuxTaskProps();
      setStatus(mode === "assembly"
        ? "DEUX TRAINING · PRECISION ASSEMBLY"
        : "DEUX TRAINING · BILATERAL PICK & PLACE");
    }
  }

  function countLoadedMeshes(root) {
    let count = 0;
    root.traverse((node) => {
      if (node.isMesh && node.geometry && node.geometry.attributes && node.geometry.attributes.position) {
        if (node.geometry.attributes.position.count > 0) count += 1;
      }
    });
    return count;
  }

  async function loadModel(key) {
    const model = MODELS[key];
    if (!model || !runtimeReady || disposed) return;
    if (currentModel === key && currentRobot) return;

    const requestId = ++loadSequence;
    errorNode.hidden = true;
    currentModel = key;
    currentActivity = DEFAULT_ACTIVITY[key];
    modelNameNode.textContent = model.name;
    modelDetailNode.textContent = model.detail;
    structureNode.textContent = model.structure;
    sourceLinkNode.href = model.source;
    sourceLinkNode.textContent = model.sourceLabel + " ↗";
    updateModelButtons(key);
    updateActivityButtons(currentActivity);
    setStatus("FETCHING URDF / STL ASSETS");

    if (currentRobot) {
      disposeObject(currentRobot);
      currentRobot = null;
    }
    removeTrainingProps();
    while (robotMotionRoot && robotMotionRoot.children.length) {
      robotMotionRoot.remove(robotMotionRoot.children[0]);
    }
    modelPivot.rotation.set(0, 0, 0);
    modelPivot.position.set(0, 0, 0);
    robotMotionRoot.rotation.set(0, 0, 0);
    robotMotionRoot.position.set(0, 0, 0);

    const manager = new THREE.LoadingManager();
    let failedAssets = 0;
    let assetsResolve;
    const allAssetsReady = new Promise((resolve) => { assetsResolve = resolve; });

    manager.onProgress = (_url, loaded, total) => {
      if (requestId !== loadSequence) return;
      const percent = total > 0 ? Math.round((loaded / total) * 100) : 0;
      setStatus("LOADING ROBOT GEOMETRY · " + percent + "%");
    };
    manager.onError = (url) => {
      failedAssets += 1;
      console.warn("[SSS Robotics Digital Twin] Asset request failed:", url);
    };
    manager.onLoad = () => assetsResolve();

    try {
      const loader = new URDFLoader(manager);
      loader.packages = PACKAGE_ROOTS;
      loader.parseCollision = false;
      loader.parseVisual = true;

      // URDFLoader.loadAsync resolves after URDF parsing; STL requests complete afterwards.
      const robot = await loader.loadAsync(model.urdf);
      if (requestId !== loadSequence || disposed) {
        disposeObject(robot);
        return;
      }

      setStatus("ASSEMBLING DIGITAL TWIN");
      let timeoutId;
      const assetResult = await Promise.race([
        allAssetsReady.then(() => "complete"),
        new Promise((resolve) => {
          timeoutId = window.setTimeout(() => resolve("timeout"), 90000);
        })
      ]);
      if (timeoutId) window.clearTimeout(timeoutId);

      if (requestId !== loadSequence || disposed) {
        disposeObject(robot);
        return;
      }

      const meshCount = countLoadedMeshes(robot);
      if (meshCount === 0) {
        throw new Error("No STL visual meshes were loaded. Check model URLs or network access.");
      }

      applyDisplayMaterials(robot);
      frameRobot(robot, model);
      currentRobot = robot;
      animationEpoch = performance.now();
      setActivity(currentActivity);

      if (assetResult === "timeout") {
        setStatus("MODEL PARTIALLY LOADED · CHECK NETWORK");
      } else if (failedAssets > 0) {
        setStatus("MODEL READY · " + meshCount + " MESHES · " + failedAssets + " MISSING");
      } else {
        setStatus("MODEL READY · " + meshCount + " MESHES");
      }
    } catch (error) {
      if (requestId !== loadSequence || disposed) return;
      console.error("[SSS Robotics Digital Twin] Model load failed:", error);
      setStatus("MODEL LOAD FAILED · CHECK NETWORK");
      errorNode.hidden = false;
      const detail = errorNode.querySelector("span");
      if (detail) detail.textContent = error && error.message
        ? error.message
        : "Check the model source and network access.";
    }
  }

  function renderFrame(now) {
    frameHandle = 0;
    if (!renderer || !inView || document.hidden || disposed) return;

    const delta = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.05) : 0;
    lastFrameTime = now;

    if (currentRobot) {
      updateTrainingMotion((now - animationEpoch) * 0.001);
    }

    if (modelPivot && autoRotate && now > interactionUntil && !reduceMotion.matches) {
      modelPivot.rotation.y += delta * 0.022;
    }
    if (controls) controls.update();
    renderer.render(scene, camera);
    frameHandle = window.requestAnimationFrame(renderFrame);
  }

  function startRendering() {
    if (!inView || document.hidden || frameHandle || !runtimeReady) return;
    lastFrameTime = 0;
    frameHandle = window.requestAnimationFrame(renderFrame);
  }

  function stopRendering() {
    if (frameHandle) {
      window.cancelAnimationFrame(frameHandle);
      frameHandle = 0;
    }
  }

  async function startRuntime() {
    if (runtimePromise) return runtimePromise;
    runtimePromise = (async () => {
      try {
        setStatus("INITIALIZING 3D STAGE");
        createStage();
        await loadModel("k1");
        startRendering();
      } catch (error) {
        console.error("[SSS Robotics Digital Twin] Viewer initialization failed:", error);
        setStatus("WEBGL UNAVAILABLE");
        errorNode.hidden = false;
      }
    })();
    return runtimePromise;
  }

  panel.querySelectorAll("[data-dt-model]").forEach((button) => {
    button.addEventListener("click", async () => {
      const key = button.dataset.dtModel;
      if (!runtimeReady) await startRuntime();
      await loadModel(key);
    });
  });

  panel.querySelectorAll("[data-dt-activity]").forEach((button) => {
    button.addEventListener("click", () => setActivity(button.dataset.dtActivity));
  });

  if (rotateButton) {
    rotateButton.addEventListener("click", () => {
      autoRotate = !autoRotate;
      updateRotateButton();
      if (currentRobot) {
        setStatus(autoRotate ? "MODEL READY · SLOW VIEW ROTATION" : "MODEL READY · FIXED CAMERA");
      }
    });
  }

  reduceMotion.addEventListener?.("change", (event) => {
    if (event.matches) autoRotate = false;
    updateRotateButton();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopRendering();
    else startRendering();
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          inView = false;
          stopRendering();
          return;
        }
        inView = true;
        if (!runtimeReady) startRuntime();
        else startRendering();
      });
    }, { rootMargin: "140px 0px", threshold: 0.05 });
    observer.observe(panel);
  } else {
    inView = true;
    startRuntime();
  }

  window.addEventListener("pagehide", () => {
    disposed = true;
    stopRendering();
    if (resizeObserver) resizeObserver.disconnect();
    if (controls) controls.dispose();
    if (renderer) renderer.dispose();
    removeTrainingProps();
  }, { once: true });

  updateRotateButton();
  updateModelButtons("k1");
  updateActivityButtons(DEFAULT_ACTIVITY.k1);
})();