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
      sourceLabel: "ROBOTIS / AI SAPIENS",
      packageName: "ai_sapiens_description"
    },
    deux: {
      name: "XYZ DEUX",
      detail: "MOBILE MANIPULATOR · DUAL 7-DOF ARMS",
      structure: "STRUCTURE / MOBILE BASE + DUAL ARMS",
      urdf: "https://raw.githubusercontent.com/xyz-brainx/deux_description/main/urdf/deux/deux.urdf",
      source: "https://github.com/xyz-brainx/deux_description",
      sourceLabel: "XYZ-BRAINX / DEUX",
      packageName: "deux_description"
    }
  };

  const PACKAGE_ROOTS = {
    ai_sapiens_description: "https://raw.githubusercontent.com/ROBOTIS-GIT/ai_sapiens/main/ai_sapiens_description/",
    deux_description: "https://raw.githubusercontent.com/xyz-brainx/deux_description/main/"
  };

  let scene;
  let camera;
  let renderer;
  let controls;
  let modelPivot;
  let currentRobot;
  let currentModel = null;
  let runtimeReady = false;
  let runtimePromise = null;
  let inView = false;
  let frameHandle = 0;
  let lastFrameTime = 0;
  let interactionUntil = 0;
  let autoRotate = !reduceMotion.matches;
  let resizeObserver;
  let loadSequence = 0;
  let baseFloatY = 0;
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
  };

  function createStage() {
    const rect = panel.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);

    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: window.innerWidth > 760,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.4));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x050805, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, width / height, 0.01, 60);
    camera.up.set(0, 1, 0);
    camera.position.set(2.5, 1.45, 3.1);

    scene.add(new THREE.HemisphereLight(0xe8f4dc, 0x182017, 2.2));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    keyLight.position.set(3.2, 4.6, 4.1);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xd6f1c1, 1.0);
    fillLight.position.set(-3.6, 2.1, -2.6);
    scene.add(fillLight);

    const greenRim = new THREE.PointLight(0x8fe31d, 3.2, 7.5);
    greenRim.position.set(-1.4, 1.25, -1.5);
    scene.add(greenRim);

    const grid = new THREE.GridHelper(4.2, 42, 0x76b900, 0x30451f);
    grid.position.y = 0.006;
    grid.material.transparent = true;
    grid.material.opacity = 0.24;
    scene.add(grid);

    const stageRing = new THREE.Mesh(
      new THREE.RingGeometry(0.53, 0.535, 96),
      new THREE.MeshBasicMaterial({
        color: 0x8ed52b,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    stageRing.rotation.x = Math.PI / 2;
    stageRing.position.y = 0.012;
    scene.add(stageRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 0.785, 96),
      new THREE.MeshBasicMaterial({
        color: 0x6ca72a,
        transparent: true,
        opacity: 0.20,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.010;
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
      const box = panel.getBoundingClientRect();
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

  function frameRobot(robot) {
    robot.rotation.x = Math.PI / 2;
    robot.updateMatrixWorld(true);

    const initialBounds = new THREE.Box3().setFromObject(robot);
    const initialSize = initialBounds.getSize(new THREE.Vector3());
    const initialCenter = initialBounds.getCenter(new THREE.Vector3());

    const footprint = Math.max(initialSize.y, initialSize.x * 0.76, initialSize.z * 0.92, 0.25);
    const scale = 1.28 / footprint;

    robot.scale.setScalar(scale);
    robot.position.set(
      -initialCenter.x * scale,
      -initialBounds.min.y * scale,
      -initialCenter.z * scale
    );
    robot.updateMatrixWorld(true);

    modelPivot.add(robot);
    modelPivot.rotation.set(0, -0.36, 0);
    modelPivot.position.set(0, 0, 0);
    modelPivot.updateMatrixWorld(true);

    const fittedBounds = new THREE.Box3().setFromObject(modelPivot);
    const fittedSize = fittedBounds.getSize(new THREE.Vector3());
    const fittedCenter = fittedBounds.getCenter(new THREE.Vector3());
    const visibleSpan = Math.max(fittedSize.y, fittedSize.x * 0.82, fittedSize.z, 0.8);
    const distance = Math.max(2.55, visibleSpan * 2.4);

    controls.target.set(fittedCenter.x, Math.max(0.48, fittedCenter.y + fittedSize.y * 0.025), fittedCenter.z);
    camera.position.set(
      fittedCenter.x + distance * 0.50,
      fittedCenter.y + visibleSpan * 0.34,
      fittedCenter.z + distance
    );
    camera.near = 0.01;
    camera.far = Math.max(30, distance * 8);
    camera.updateProjectionMatrix();
    controls.update();

    baseFloatY = modelPivot.position.y;
  }

  async function loadModel(key) {
    const model = MODELS[key];
    if (!model || !runtimeReady || disposed) return;
    if (currentModel === key && currentRobot) return;

    const requestId = ++loadSequence;
    errorNode.hidden = true;
    currentModel = key;
    modelNameNode.textContent = model.name;
    modelDetailNode.textContent = model.detail;
    structureNode.textContent = model.structure;
    sourceLinkNode.href = model.source;
    sourceLinkNode.textContent = model.sourceLabel + " ↗";
    updateModelButtons(key);
    setStatus("FETCHING URDF / STL ASSETS");

    if (currentRobot) {
      disposeObject(currentRobot);
      currentRobot = null;
      modelPivot.rotation.set(0, 0, 0);
    }

    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => {
      if (requestId !== loadSequence) return;
      const percent = total > 0 ? Math.round((loaded / total) * 100) : 0;
      setStatus("LOADING MODEL ASSETS · " + percent + "%");
    };

    try {
      const loader = new URDFLoader(manager);
      loader.packages = PACKAGE_ROOTS;
      loader.parseCollision = false;
      loader.parseVisual = true;

      const robot = await loader.loadAsync(model.urdf);
      if (requestId !== loadSequence || disposed) {
        disposeObject(robot);
        return;
      }

      frameRobot(robot);
      currentRobot = robot;
      setStatus(reduceMotion.matches ? "MODEL READY · STATIC VIEW" : "MODEL READY · ROTATING");
    } catch (error) {
      if (requestId !== loadSequence || disposed) return;
      console.error("[SSS Robotics Digital Twin] Model load failed:", error);
      setStatus("MODEL LOAD FAILED");
      errorNode.hidden = false;
    }
  }

  function renderFrame(now) {
    frameHandle = 0;
    if (!renderer || !inView || document.hidden || disposed) return;

    const delta = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.05) : 0;
    lastFrameTime = now;

    if (modelPivot && autoRotate && now > interactionUntil && !reduceMotion.matches) {
      modelPivot.rotation.y += delta * 0.095;
    }
    if (modelPivot && !reduceMotion.matches) {
      modelPivot.position.y = baseFloatY + Math.sin(now * 0.00065) * 0.004;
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

  if (rotateButton) {
    rotateButton.addEventListener("click", () => {
      autoRotate = !autoRotate;
      updateRotateButton();
      if (currentRobot) {
        setStatus(autoRotate ? "MODEL READY · ROTATING" : "MODEL READY · ROTATION PAUSED");
      }
    });
  }

  reduceMotion.addEventListener?.("change", (event) => {
    if (event.matches) {
      autoRotate = false;
      if (currentRobot) setStatus("MODEL READY · REDUCED MOTION");
    }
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
  }, { once: true });

  updateRotateButton();
})();