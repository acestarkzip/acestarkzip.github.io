# Digital Twin model sources

The homepage Digital Twin viewer loads the original URDF and STL assets from the upstream repositories at runtime.

## Model assets

- AI Sapiens K1 Rev 1 — [ROBOTIS-GIT/ai_sapiens](https://github.com/ROBOTIS-GIT/ai_sapiens/tree/main/ai_sapiens_description/urdf/k1_rev1)
  - Description: `ai_sapiens_description/urdf/k1_rev1/k1.urdf`
  - Meshes: `ai_sapiens_description/meshes/k1_rev1/`
  - Upstream repository license: Apache-2.0
- XYZ DEUX — [xyz-brainx/deux_description](https://github.com/xyz-brainx/deux_description)
  - Description: `urdf/deux/deux.urdf`
  - Meshes: `meshes/common/`
  - Upstream repository license: Apache-2.0

## Viewer runtime

- Three.js: https://threejs.org/
- URDF Loader: https://github.com/gkjohnson/urdf-loaders
- The original model files are requested only when the hero panel enters the viewport. K1 is the initial model; DEUX assets load only after the user selects DEUX.
- The rotation is a visual preview only. It is not connected to a physical robot, ROS 2 state, or live telemetry.

Please retain the upstream repository links and license notices when redistributing these models or their derived assets.