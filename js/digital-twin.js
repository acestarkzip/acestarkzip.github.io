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
      urdf: "https://raw.githubusercontent.com/ROBOTIS-GIT/ai_sapiens/main/ai_sapiens_description/urdf/k1_rev1/k1.urdf",
      source: "https://github.com/ROBOTIS-GIT/ai_sapiens/tree/main/ai_sapiens_description/urdf/k1_rev1",
      sourceLabel: "ROBOTIS / AI SAPIENS"
    },
    deux: {
      name: "XYZ DEUX",
      detail: "MOBILE MANIPULATOR · DUAL 7-DOF ARMS",
      structure: "STRUCTURE / MOBILE BASE + DUAL ARMS",
      urdf: "https://raw.githubusercontent.com/xyz-brainx/deux_description/main/urdf/deux/deux.urdf",
      source: "https://github.com/xyz-brainx/deux_description",
      sourceLabel: "XYZ-BRAINX / DEUX"
    }
  };

  const PACKAGE_ROOTS = {
    ai_sapiens_description: "https://raw.githubusercontent.com/ROBOTIS-GIT/ai_sapiens/main/ai_sapiens_description/",
    deux_description: "https://raw.githubusercontent.com/xyz-brainx/deux_description/main/"
  };

  const DEFAULT_ACTIVITY = { k1: "walk", deux: "pick-place" };

  let scene;
  let camera;
  let renderer;
  let controls;
  let modelPivot;
  let currentRobot;
  let currentModel = null;
  let currentActivity = DEFAULT_ACTIVITY.k1;
  let runtimeReady = false;
  let runtimePromise = null;
  let inView = false;
  let frameHandle = 0;
  let lastFrameTime = 0;
  let interactionUntil = 0;
  let autoRotate = !reduceMotion.matches;
  let resizeObserver;
  let loadSequence = 0;
  let trainingPropGroup;
  let disposed = false;

  const setStatus = (message) => {
    if (statusNode) statusNode.textContent = message;
  };

  const updateRotateButton = () => {
    if (!rotateButton) return;
    rotateButton.setAttribute("aria-pressed", String(autoRotate));
    rotateButton.setAttribute(
      "aria-label",
      autoRotate ? "Pause automatic model rotation" : "Start automatic model rotation"
    );
    if (rotateLabel) rotateLabel.textContent = autoRotate ? "AUTO ROTATE" : "ROTATION PAUSED";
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
      antialias: window.innerWidth > 760,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setClearColor(0x050805, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, width / height, 0.01, 80);
    camera.up.set(0, 1, 0);

    scene.add(new THREE.HemisphereLight(0xf2f7e9, 0x283020, 2.55));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(3.2, 4.8, 4.0);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe1f3ce, 1.45);
    fillLight.position.set(-3.6, 2.4, 2.2);
    scene.add(fillLight);

    const rearLight = new THREE.DirectionalLight(0x9ae600, 1.35);
    rearLight.position.set(-1.8, 2.4, -3.5);
    scene.add(rearLight);

    const grid = new THREE.GridHelper(4.2, 42, 0x76b900, 0x30451f);
    grid.position.y = 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.20;
    scene.add(grid);

    const stageRing = new THREE.Mesh(
      new THREE.RingGeometry(0.53, 0.538, 96),
      new THREE.MeshBasicMaterial({
        color: 0x8ed52b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    stageRing.rotation.x = Math.PI / 2;
    stageRing.position.y = 0.006;
    scene.add(stageRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 0.786, 96),
      new THREE.MeshBasicMaterial({
        color: 0x6ca72a,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.004;
    scene.add(innerRing);

    modelPivot = new THREE.Group();
    scene.add(modelPivot);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.rotateSpeed = 0.55;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.target.set(0, 0.68, 0);
    controls.update();

    controls.addEventListener("start", () => {
      interactionUntil = performance.now() + 3200;
    });
    controls.addEventListener("end", () => {
      interactionUntil = performance.now() + 2600;
    });

    const resize = () => {
      if (!renderer || !camera || disposed) return;
      const box = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, box.width);
      const nextHeight = Math.max(1, box.height);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight, false);
    };

    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(panel);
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
    if (!trainingPropGroup) return;
    disposeObject(trainingPropGroup);
    trainingPropGroup = null;
  }

  function addStepTrainingProps() {
    removeTrainingProps();
    trainingPropGroup = new THREE.Group();

    const stepMaterial = new THREE.MeshStandardMaterial({
      color: 0x263b19,
      metalness: 0.55,
      roughness: 0.42,
      transparent: true,
      opacity: 0.88
    });
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0x9ae600,
      transparent: true,
      opacity: 0.58
    });

    for (let i = 0; i < 3; i += 1) {
      const height = 0.10 * (i + 1);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(0.27, height, 0.76),
        stepMaterial.clone()
      );
      step.position.set(0.30 + i * 0.24, height / 2, 0);
      step.castShadow = false;
      step.receiveShadow = false;
      trainingPropGroup.add(step);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(step.geometry),
        edgeMaterial.clone()
      );
      edges.position.copy(step.position);
      trainingPropGroup.add(edges);
    }
    modelPivot.add(trainingPropGroup);
  }

  function addDeuxTaskProps() {
    removeTrainingProps();
    trainingPropGroup = new THREE.Group();

    const platformMaterial = new THREE.MeshStandardMaterial({
      color: 0x1b2b15,
      metalness: 0.65,
      roughness: 0.38
    });
    const itemMaterial = new THREE.MeshStandardMaterial({
      color: 0x8fca33,
      emissive: 0x315b08,
      emissiveIntensity: 0.35,
      metalness: 0.48,
      roughness: 0.3
    });
    const outlineMaterial = new THREE.LineBasicMaterial({
      color: 0xb4f653,
      transparent: true,
      opacity: 0.72
    });

    const workSurface = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.035, 0.36),
      platformMaterial
    );
    workSurface.position.set(0.47, 0.66, 0);
    trainingPropGroup.add(workSurface);

    const workpiece = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.13, 0.13),
      itemMaterial
    );
    workpiece.position.set(0.48, 0.755, 0);
    workpiece.name = "digital-twin-workpiece";
    trainingPropGroup.add(workpiece);

    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(workpiece.geometry),
      outlineMaterial
    );
    outline.position.copy(workpiece.position);
    trainingPropGroup.add(outline);

    modelPivot.add(trainingPropGroup);
  }

  function frameRobot(robot) {
    // URDF uses Z-up; rotate it into Three.js Y-up, as required by urdf-loader.
    robot.rotation.x = -Math.PI / 2;
    robot.updateMatrixWorld(true);

    const initialBounds = new THREE.Box3().setFromObject(robot);
    if (initialBounds.isEmpty()) {
      throw new Error("URDF parsed, but no STL mesh geometry was attached.");
    }

    const initialSize = initialBounds.getSize(new THREE.Vector3());
    const initialCenter = initialBounds.getCenter(new THREE.Vector3());
    const largestDimension = Math.max(initialSize.x, initialSize.y, initialSize.z);

    if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
      throw new Error("Robot mesh bounds are invalid.");
    }

    const targetHeight = 1.42;
    const scale = targetHeight / largestDimension;

    robot.scale.setScalar(scale);
    robot.position.set(
      -initialCenter.x * scale,
      -initialBounds.min.y * scale,
      -initialCenter.z * scale
    );
    robot.updateMatrixWorld(true);

    modelPivot.add(robot);
    modelPivot.rotation.set(0, -0.22, 0);
    modelPivot.position.set(0, 0, 0);
    modelPivot.updateMatrixWorld(true);

    const fittedBounds = new THREE.Box3().setFromObject(robot);
    const fittedSize = fittedBounds.getSize(new THREE.Vector3());
    const fittedCenter = fittedBounds.getCenter(new THREE.Vector3());
    const visibleSpan = Math.max(fittedSize.y, fittedSize.x * 0.90, fittedSize.z, 0.85);
    const distance = Math.max(2.35, visibleSpan * 2.35);

    controls.target.set(0, Math.max(0.5, fittedCenter.y), 0);
    camera.position.set(
      distance * 0.46,
      fittedCenter.y + visibleSpan * 0.20,
      distance
    );
    camera.near = 0.01;
    camera.far = Math.max(40, distance * 10);
    camera.updateProjectionMatrix();
    controls.update();
  }

  function setJoint(robot, name, value) {
    if (robot && robot.joints && robot.joints[name]) {
      robot.setJointValue(name, value);
    }
  }

  function updateK1Motion(timeSeconds) {
    if (!currentRobot) return;

    const mode = currentActivity;
    const speed = mode === "stairs-up" ? 1.05 : mode === "stairs-down" ? 0.72 : 1.35;
    const phase = timeSeconds * speed;
    const hipAmplitude = mode === "walk" ? 0.30 : mode === "stairs-up" ? 0.38 : 0.27;
    const kneeAmplitude = mode === "walk" ? 0.48 : mode === "stairs-up" ? 0.82 : 0.68;
    const ankleAmplitude = mode === "stairs-down" ? 0.20 : 0.15;

    ["left", "right"].forEach((side, index) => {
      const p = phase + (index === 0 ? 0 : Math.PI);
      const wave = Math.sin(p);
      const swing = Math.max(0, wave);
      const knee = 0.035 + kneeAmplitude * swing;
      const hipOffset = mode === "stairs-up" ? 0.06 : mode === "stairs-down" ? 0.03 : 0;
      const ankle = mode === "stairs-down"
        ? 0.04 * wave - 0.12 * swing
        : -ankleAmplitude * wave - (mode === "stairs-up" ? 0.13 : 0.055) * swing;

      setJoint(currentRobot, side + "_hip_pitch_joint", hipOffset + hipAmplitude * wave);
      setJoint(currentRobot, side + "_knee_joint", knee);
      setJoint(currentRobot, side + "_ankle_pitch_joint", ankle);
      setJoint(currentRobot, side + "_hip_roll_joint", (index === 0 ? 1 : -1) * 0.035 * Math.sin(phase * 0.5));
      setJoint(currentRobot, side + "_ankle_roll_joint", (index === 0 ? -1 : 1) * 0.018 * Math.sin(p));
      setJoint(currentRobot, side + "_shoulder_pitch_joint", -0.16 * wave);
      setJoint(currentRobot, side + "_shoulder_yaw_joint", 0.035 * Math.sin(p * 0.5));
      setJoint(currentRobot, side + "_elbow_joint", 0.12 + 0.08 * Math.max(0, -wave));
      setJoint(currentRobot, side + "_wrist_roll_joint", 0.035 * Math.sin(p));
    });

    setJoint(currentRobot, "left_shoulder_roll_joint", 0.10 + 0.035 * Math.sin(phase));
    setJoint(currentRobot, "right_shoulder_roll_joint", -0.10 - 0.035 * Math.sin(phase));
    setJoint(currentRobot, "waist_yaw_joint", 0.045 * Math.sin(phase * 0.5));

    if (modelPivot && !reduceMotion.matches) {
      const bounce = mode === "walk" ? 0.007 : 0.012;
      modelPivot.position.y = Math.max(0, Math.sin(phase * 2)) * bounce;
    }
  }

  function updateDeuxMotion(timeSeconds) {
    if (!currentRobot) return;

    const assembly = currentActivity === "assembly";
    const phase = timeSeconds * (assembly ? 0.68 : 0.72);
    const reach = assembly
      ? 0.42 + 0.14 * Math.sin(phase)
      : 0.5 - 0.5 * Math.cos(phase);
    const grip = assembly
      ? 0.36 + 0.18 * Math.sin(phase * 1.7 + 0.5)
      : Math.max(0, Math.min(1, (reach - 0.35) / 0.65));
    const alternate = Math.sin(phase * 0.5);
    const armNames = ["arm_l_joint", "arm_r_joint"];

    armNames.forEach((prefix, index) => {
      const mirror = index === 0 ? 1 : -1;
      const sideMotion = assembly ? alternate * mirror * 0.10 : 0;
      const extension = reach + sideMotion;

      setJoint(currentRobot, prefix + "1", mirror * (-0.30 + 0.16 * extension));
      setJoint(currentRobot, prefix + "2", mirror * (1.12 + 0.36 * extension) * -1);
      setJoint(currentRobot, prefix + "3", mirror * (0.12 + 0.34 * extension));
      setJoint(currentRobot, prefix + "4", mirror * (0.72 + 0.38 * extension));
      setJoint(currentRobot, prefix + "5", mirror * (0.04 + 0.13 * Math.sin(phase + index * 0.25)));
      setJoint(currentRobot, prefix + "6", mirror * (0.04 + 0.16 * extension));
      setJoint(currentRobot, prefix + "7", mirror * (0.02 + 0.13 * Math.sin(phase * 0.8 + index * 0.4)));
    });

    setJoint(currentRobot, "lift_joint", -0.10 - 0.15 * reach);

    const leftGrip = grip;
    const rightGrip = grip;
    setJoint(currentRobot, "left_hand_thumb_joint_1", -0.18 - 0.44 * leftGrip);
    setJoint(currentRobot, "left_hand_thumb_joint_2", 0.08 + 0.28 * leftGrip);
    setJoint(currentRobot, "left_hand_thumb_joint_3", 0.12 + 0.36 * leftGrip);
    setJoint(currentRobot, "left_hand_index_joint_1", -0.12 - 0.88 * leftGrip);
    setJoint(currentRobot, "left_hand_index_joint_2", 0.08 + 0.45 * leftGrip);
    setJoint(currentRobot, "left_hand_third_joint_1", -0.12 - 0.88 * leftGrip);
    setJoint(currentRobot, "left_hand_third_joint_2", 0.08 + 0.45 * leftGrip);

    setJoint(currentRobot, "right_hand_thumb_joint_1", 0.18 + 0.44 * rightGrip);
    setJoint(currentRobot, "right_hand_thumb_joint_2", 0.08 + 0.28 * rightGrip);
    setJoint(currentRobot, "right_hand_thumb_joint_3", 0.12 + 0.36 * rightGrip);
    setJoint(currentRobot, "right_hand_index_joint_1", 0.12 + 0.88 * rightGrip);
    setJoint(currentRobot, "right_hand_index_joint_2", 0.08 + 0.45 * rightGrip);
    setJoint(currentRobot, "right_hand_third_joint_1", 0.12 + 0.88 * rightGrip);
    setJoint(currentRobot, "right_hand_third_joint_2", 0.08 + 0.45 * rightGrip);

    setJoint(currentRobot, "left_hand_cam_0_joint", 0);
    setJoint(currentRobot, "right_hand_cam_0_joint", 0);
  }

  function updateTrainingMotion(now) {
    const timeSeconds = now * 0.001;
    if (currentModel === "k1") updateK1Motion(timeSeconds);
    if (currentModel === "deux") updateDeuxMotion(timeSeconds);
  }

  function setActivity(mode) {
    if (!currentModel || !currentRobot) return;
    currentActivity = mode;
    updateActivityButtons(mode);
    removeTrainingProps();

    if (currentModel === "k1") {
      if (mode === "stairs-up" || mode === "stairs-down") addStepTrainingProps();
      setStatus(mode === "walk"
        ? "K1 TRAINING · WALK CYCLE"
        : mode === "stairs-up"
          ? "K1 TRAINING · STAIR ASCENT"
          : "K1 TRAINING · STAIR DESCENT");
    } else {
      addDeuxTaskProps();
      setStatus(mode === "assembly"
        ? "DEUX TRAINING · PRECISION ASSEMBLY"
        : "DEUX TRAINING · PICK AND PLACE");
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
    modelPivot.rotation.set(0, 0, 0);
    modelPivot.position.set(0, 0, 0);

    const manager = new THREE.LoadingManager();
    let failedAssets = 0;
    let assetsResolve;
    const allAssetsReady = new Promise((resolve) => {
      assetsResolve = resolve;
    });

    manager.onProgress = (_url, loaded, total) => {
      if (requestId !== loadSequence) return;
      const percent = total > 0 ? Math.round((loaded / total) * 100) : 0;
      setStatus("LOADING MODEL MESHES · " + percent + "%");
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

      // loadAsync resolves after parsing the URDF, not after every STL mesh has finished.
      // Wait for LoadingManager.onLoad before measuring bounds or adding the model to view.
      const robot = await loader.loadAsync(model.urdf);
      if (requestId !== loadSequence || disposed) {
        disposeObject(robot);
        return;
      }

      setStatus("BUILDING ROBOT MODEL");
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
        throw new Error("No STL meshes were loaded. Check the model asset URLs and browser network access.");
      }

      frameRobot(robot);
      currentRobot = robot;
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

    if (currentRobot) updateTrainingMotion(now);

    if (modelPivot && autoRotate && now > interactionUntil && !reduceMotion.matches) {
      modelPivot.rotation.y += delta * 0.035;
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
        setStatus("INITIALIZING WEBGL");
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
        setStatus(autoRotate ? "MODEL READY · AUTO ROTATION" : "MODEL READY · ROTATION PAUSED");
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
    }, { rootMargin: "120px 0px", threshold: 0.05 });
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
  updateActivityButtons("walk");
})();