<!-- notion-to-github-managed -->
<!-- notion-page-id: 42bd9e12-9df7-80e7-8f80-fcc39f69592f -->
<!-- notion-last-edited-time: 2026-12-03T17:00:00+09:00 -->

# DLI 2 #07 | SIL 기반 Isaac ROS 영상 분할 시스템 구축

> - **날짜 :** 2026-11-30
> - **내용 :** Isaac ROS와 PeopleSemSegNet, TensorRT를 이용해 rosbag 및 Isaac Sim 카메라 영상의 사람 영역을 픽셀 단위로 분할한다.

---

# DAY 07. SIL 기반 Isaac ROS 영상 분할 시스템 구축

<b>Software-in-the-Loop · Isaac ROS · Semantic Segmentation · TensorRT</b>

## 1. Overview

6일차에서는 NVIDIA Isaac ROS를 활용하여 로봇의 카메라 영상으로부터 사람을 인식하고, 픽셀 단위로 분할하는 영상 처리 시스템을 구축한다.

5일차에서 ROS 2를 활용해 로봇에 이동 명령(<code>/cmd_vel</code>)을 전달하는 제어 시스템을 다뤘다면, 이번 과정에서는 반대로 로봇의 센서 데이터를 수신하고 AI 모델을 통해 주변 환경을 분석하는 인지 시스템을 구현한다.

핵심 목표는 다음과 같다.

- Isaac ROS 기반 GPU 가속 영상 처리 파이프라인 이해
- PeopleSemSegNet을 활용한 Semantic Segmentation 구현
- Docker 기반 Isaac ROS 개발 환경 구축
- ROS 2 rosbag을 활용한 재현 가능한 영상 처리 테스트
- Isaac Sim 카메라와 Isaac ROS를 연결한 SIL 검증
- Python ROS 2 노드를 통한 영상 분할 결과 분석

## 2. Core Technologies

### 2.1 Image Segmentation

영상 인식 기술은 일반적으로 Classification, Object Detection, Segmentation으로 구분된다.

| 기술 | 주요 기능 | 결과 |
| --- | --- | --- |
| Classification | 이미지 내 객체의 종류 분류 | 사람 존재 여부 |
| Object Detection | 객체의 위치와 종류 검출 | Bounding Box |
| Semantic Segmentation | 픽셀 단위 의미 분류 | 객체별 픽셀 마스크 |

이번 실습에서는 NVIDIA의 사전 학습 모델인 PeopleSemSegNet을 사용한다.

이 모델은 각 픽셀을 사람(Person) 또는 배경(Background)으로 분류하는 Semantic Segmentation을 수행한다.

주요 활용 분야:

- 사람과 로봇의 충돌 방지
- 작업자 위치 기반 이동 경로 조정
- 인간과 협업하는 로봇의 주변 환경 인식
- 사람의 존재 여부에 따른 로봇 동작 제어

### 2.2 Isaac ROS

Isaac ROS는 NVIDIA GPU 가속 기술을 활용하여 ROS 2 기반 로봇 애플리케이션의 영상 처리 및 인지 성능을 향상시키는 소프트웨어 패키지 모음이다.

이번 과정에서는 <code>isaac_ros_unet</code>을 사용한다.

주요 구성 기술:

<b>NITROS (NVIDIA Isaac Transport for ROS)</b>

- GPU 메모리 기반 데이터 전달 최적화
- 불필요한 CPU 메모리 복사 감소
- Isaac ROS 노드 간 데이터 처리 효율 향상

<b>TensorRT</b>

- ONNX 모델을 GPU에 최적화된 엔진으로 변환
- GPU 아키텍처에 적합한 추론 최적화
- 모델 추론 성능 개선

모델 변환 과정은 다음과 같다.

<code>model.onnx</code> → TensorRT Engine → <code>model.plan</code>

TensorRT 엔진은 GPU 및 소프트웨어 환경에 종속될 수 있으므로 실제 실행 환경에서 생성하는 것이 중요하다.

### 2.3 ROS 2 rosbag

rosbag은 ROS 2에서 발행되는 토픽 데이터를 기록하고 재생하는 기능이다.

이번 과정에서는 사전에 녹화된 카메라 데이터를 사용하여 영상 분할 시스템을 먼저 검증한다.

rosbag을 사용하는 이유:

- 동일한 입력 데이터 반복 재생
- 영상 처리 결과 비교
- 시뮬레이션 환경과 독립적인 소프트웨어 검증
- 문제 발생 시 동일 조건에서 재현 및 분석

## 3. Development Environment

### 3.1 Docker 기반 개발 환경

Isaac ROS 4.0 개발 환경은 Docker 컨테이너를 기반으로 구성한다.

주요 구성:

- Ubuntu 24.04
- ROS 2 Jazzy
- Isaac ROS 4.0
- CUDA 13
- TensorRT 10
- NVIDIA Container Toolkit
- Docker

Isaac ROS와 Isaac Sim의 개발 환경을 분리함으로써 서로 다른 소프트웨어 의존성으로 인한 충돌을 줄일 수 있다.

### 3.2 Docker GPU 연동

NVIDIA Container Toolkit을 통해 Docker 컨테이너에서 호스트 GPU를 사용할 수 있도록 구성한다.

GPU 인식 확인:

```txt
docker run --rm --gpus all ubuntu nvidia-smi
```

GPU 정보가 정상적으로 출력되면 컨테이너의 GPU 접근 환경을 확인할 수 있다.

### 3.3 Isaac ROS CLI

Isaac ROS 개발 컨테이너 실행:

```txt
isaac-ros activate
```

컨테이너 내부 작업 디렉터리:

```txt
/workspaces/isaac_ros-dev
```

호스트의 다음 디렉터리와 연결된다.

```txt
~/nvidia_dli/isaac_ros-dev
```

따라서 해당 디렉터리에 저장한 모델과 실습 파일은 컨테이너를 종료하더라도 유지된다.

참고: 이번 교육 환경은 Isaac ROS 4.0의 CLI 기반 실행 방식을 사용한다. 컨테이너가 종료되면 내부에 설치한 패키지는 사라질 수 있으므로 재접속 시 패키지 설치 상태를 확인해야 한다.

## 4. Hands-on Lab 01 — Isaac ROS Environment Setup

### 4.1 개발 패키지 설치

컨테이너 내부에서 다음 패키지를 설치한다.

```txt
sudo apt-get update

sudo apt-get install -y \
ros-jazzy-isaac-ros-unet \
ros-jazzy-isaac-ros-peoplesemseg-models-install \
ros-jazzy-isaac-ros-examples \
ros-jazzy-rqt-image-view
```

### 4.2 PeopleSemSegNet 모델 설치

모델 설치 스크립트를 실행한다.

```txt
ros2 run isaac_ros_peoplesemseg_models_install \
install_peoplesemsegnet_vanilla.sh --eula
```

```txt
ros2 run isaac_ros_peoplesemseg_models_install \
install_peoplesemsegnet_shuffleseg.sh --eula
```

모델 사용 약관에 동의하면 필요한 모델 파일을 설치하고 TensorRT 엔진을 준비한다.

## 5. Hands-on Lab 02 — rosbag 기반 영상 분할

첫 번째 실습에서는 Isaac ROS의 영상 분할 파이프라인이 정상적으로 작동하는지 확인한다.

### 5.1 ROS 2 영상 처리 파이프라인

전체 처리 과정:

<code>Camera Image</code> → <code>Image Encoder</code> → <code>TensorRT Inference</code> → <code>Image Decoder</code> → <code>Segmentation Mask</code>

실행 명령:

```txt
ros2 launch isaac_ros_examples \
isaac_ros_examples.launch.py \
launch_fragments:=unet \
interface_specs_file:=${ISAAC_ROS_WS}/isaac_ros_assets/isaac_ros_unet/quickstart_interface_specs.json
```

### 5.2 rosbag 재생

별도의 터미널에서 rosbag 데이터를 재생한다.

```txt
ros2 bag play \
${ISAAC_ROS_WS}/isaac_ros_assets/isaac_ros_unet/quickstart.bag
```

### 5.3 영상 분할 결과 확인

다음 명령으로 결과를 확인한다.

```txt
ros2 run rqt_image_view rqt_image_view
```

주요 토픽:

| ROS 2 Topic | 설명 |
| --- | --- |
| <code>/image_rect</code> | 입력 영상 |
| <code>/unet/raw_segmentation_mask</code> | 원본 분할 결과 |
| <code>/unet/colored_segmentation_mask</code> | 컬러 분할 결과 |
| <code>/segmentation_image_overlay</code> | 원본 영상과 분할 결과 오버레이 |

분할 결과에서 빨간색 영역은 사람으로 분류된 픽셀을 나타낸다.

이 과정을 통해 모델의 추론 결과와 영상 처리 파이프라인을 확인할 수 있다.

## 6. Hands-on Lab 03 — Isaac Sim Camera 기반 SIL

### 6.1 SIL 개념

SIL(Software-in-the-Loop)은 실제 로봇 하드웨어 대신 시뮬레이션 환경에서 소프트웨어를 검증하는 방식이다.

이번 실습에서는 Isaac Sim의 Nova Carter 로봇에 연결된 카메라를 Isaac ROS의 영상 분할 시스템에 연결한다.

핵심은 rosbag에서 사용한 영상 분할 노드를 변경하지 않고 입력 데이터만 실제 시뮬레이션 카메라로 교체하는 것이다.

### 6.2 Isaac Sim 실행

호스트 터미널에서 ROS 2 환경을 불러온다.

```txt
source /opt/ros/jazzy/setup.bash
```

Isaac Sim 실행:

```txt
~/nvidia_dli/isaacsim/isaac-sim.sh
```

### 6.3 Robotics Examples 환경 구성

Isaac Sim 내부에서 다음 메뉴로 이동한다.

<code>Window → Examples → Robotics Examples</code>

이후 다음 항목을 선택한다.

<code>ROS2 → ISAAC ROS → Sample Scene → Load Sample Scene</code>

창고 환경에 Nova Carter, 지게차 및 두 명의 작업자가 배치된다.

### 6.4 ROS 2 카메라 토픽 확인

시뮬레이션을 Play 상태로 변경한 후 다음 명령을 실행한다.

```txt
ros2 topic list
```

이번 실습의 주요 입력 토픽은 다음과 같다.

```txt
/front_stereo_camera/left/image_rect_color
```

이 토픽은 Nova Carter의 전면 스테레오 카메라에서 전달되는 영상 데이터다.

### 6.5 Isaac ROS 영상 분할 실행

```txt
ros2 launch isaac_ros_unet \
isaac_ros_unet_tensor_rt_isaac_sim.launch.py \
engine_file_path:=${ISAAC_ROS_WS}/isaac_ros_assets/models/peoplesemsegnet/deployable_quantized_vanilla_unet_onnx_v2.0/1/model.plan \
input_binding_names:=['input_1:0']
```

이제 Isaac Sim 카메라에서 전달되는 영상이 Isaac ROS의 TensorRT 기반 영상 분할 파이프라인으로 전달된다.

### 6.6 동적 환경 테스트

작업자 객체를 선택하고 이동 도구(W)를 사용하여 위치를 변경한다.

작업자를 약 1.2m 이동시키면서 영상 분할 결과가 어떻게 변화하는지 확인한다.

검증 항목:

- 작업자 위치 변경에 따른 분할 마스크 변화
- 서로 겹쳐 있던 작업자의 분리 여부
- 지게차와 상자 등 비인간 객체의 오분류 여부
- 시뮬레이션 Play 및 Stop에 따른 영상 처리 상태

이 과정은 고정된 녹화 영상이 아닌 동적으로 변화하는 시뮬레이션 환경에서 영상 인식 시스템을 검증한다는 점에서 의미가 있다.

## 7. Hands-on Lab 04 — Python 기반 Segmentation 분석

마지막 실습에서는 영상 분할 결과를 Python ROS 2 노드로 전달하여 정량적으로 분석한다.

사용 토픽:

```txt
/unet/raw_segmentation_mask
```

분할 마스크에서 사람에 해당하는 클래스는 1이다.

### 7.1 마스크 데이터 처리

```txt
mask = np.frombuffer(
    msg.data,
    dtype=np.uint8
).reshape(msg.height, msg.width)
```

사람으로 분류된 픽셀 비율 계산:

```txt
person = np.count_nonzero(mask == 1) / mask.size
```

이 값을 활용하면 카메라 화면에서 사람이 차지하는 비율을 계산할 수 있다.

### 7.2 영상 처리 지연 시간 측정

```txt
now = self.get_clock().now().nanoseconds

stamp = (
    msg.header.stamp.sec * 10**9
    + msg.header.stamp.nanosec
)

delay_ms = (now - stamp) / 1e6
```

이를 통해 영상 메시지의 타임스탬프와 노드의 현재 시각을 비교하여 처리 지연을 분석할 수 있다.

### 7.3 Simulation Time

Isaac Sim은 실제 PC의 시간과 별개로 시뮬레이션 시간을 사용한다.

따라서 Isaac Sim과 연동하는 ROS 2 노드는 다음 설정을 적용해야 한다.

```txt
python3 mask_counter.py \
--ros-args -p use_sim_time:=true
```

<code>use_sim_time:=true</code>를 설정하면 노드는 <code>/clock</code> 토픽을 기준으로 시간을 계산한다.

시뮬레이션 환경에서 시간 동기화가 제대로 이루어지지 않으면 영상 지연 측정 결과가 잘못될 수 있다.

## 8. Engineering Insights

### 8.1 GPU 가속 영상 처리

NITROS와 TensorRT를 통해 ROS 2 기반 영상 처리 시스템에서 GPU 활용도를 높일 수 있다.

특히 고해상도 카메라 데이터를 다루는 로봇 시스템에서는 불필요한 메모리 복사를 줄이는 것이 중요하다.

### 8.2 재현 가능한 검증 환경

rosbag 기반 검증과 Isaac Sim 기반 SIL 검증을 순차적으로 수행하면 소프트웨어 자체의 문제와 시뮬레이션 환경의 문제를 구분하기 쉽다.

- rosbag: 동일 입력 기반 기능 검증
- Isaac Sim: 동적 환경 기반 통합 검증
- 실제 로봇: 하드웨어 및 실환경 검증

### 8.3 인지 결과와 로봇 제어의 연결

영상 분할 결과는 단순한 시각화에 그치지 않는다.

사람이 차지하는 픽셀 비율, 위치, 분포 등을 활용하면 로봇의 속도 제한이나 이동 경로 조정과 같은 상위 제어 로직에 연결할 수 있다.

예를 들어 사람의 점유 비율이 특정 임계값을 넘으면 로봇에 감속 명령을 전달하는 구조로 확장할 수 있다.

## 9. Key Takeaways

이번 과정에서는 Isaac ROS를 활용하여 영상 기반 인지 시스템을 구축하고, rosbag과 Isaac Sim을 이용해 단계적으로 검증했다.

핵심 학습 성과:

1. Isaac ROS 및 NITROS 기반 GPU 가속 구조 이해
2. TensorRT를 이용한 딥러닝 추론 엔진 구성
3. PeopleSemSegNet 기반 Semantic Segmentation 구현
4. rosbag 기반 재현 가능한 영상 처리 테스트
5. Isaac Sim Nova Carter 카메라와 ROS 2 연동
6. SIL 기반 동적 환경 검증
7. Python을 활용한 영상 분할 결과 및 처리 지연 분석

<b>DAY 07 핵심 기술:</b> Isaac ROS · ROS 2 · NITROS · TensorRT · PeopleSemSegNet · Semantic Segmentation · Docker · rosbag · SIL · Simulation Time

---

<b>SSS ROBOTICS \| SIMULATE. ENGINEER. BUILD.</b>
