<!-- notion-to-github-managed -->
<!-- notion-page-id: 42bd9e12-9df7-809b-b2ea-f8d592656841 -->
<!-- notion-last-edited-time: 2026-12-03T17:00:00+09:00 -->

# DLI 2 #08 | HIL 기반 로봇 인식 시스템 검증 및 합성 데이터 생성

> - **날짜 :** 2026-12-01
> - **내용 :** 두 대의 PC로 HIL 분산 구조를 구성하고 Isaac Sim Replicator로 합성 데이터를 생성해 YOLO 객체 탐지 모델을 검증한다.

---

# DAY 08. HIL 실습 + 합성 데이터 생성 (SDG)

Hardware-in-the-Loop · ROS 2 Networking · NVIDIA Replicator · YOLO · Sim-to-Real

## 1. Overview

8일차에서는 Isaac Sim에서 생성한 가상 센서 데이터를 별도의 컴퓨팅 장치로 전달해 처리하는 HIL(Hardware-in-the-Loop) 구조를 구성한다. 이어서 Isaac Sim의 Replicator를 활용해 팔레트잭(Pallet Jack) 객체 탐지용 합성 데이터를 생성하고, KITTI 형식 라벨을 YOLO 학습 형식으로 변환하는 과정을 학습한다.

이번 실습은 두 부분으로 구성된다.

- Part 1 — HIL: 시뮬레이션 PC와 외부 연산 PC를 네트워크로 연결하고 Isaac ROS 인식 파이프라인 및 GPU 자원 상태를 검증한다.
- Part 2 — SDG: 창고 환경에서 팔레트잭 이미지와 자동 라벨을 생성하고 YOLO 학습 데이터셋으로 변환한다.

## 2. Part 1 — Hardware-in-the-Loop

### 2.1 SIL과 HIL 비교

SIL은 개발 PC에서 로봇 소프트웨어를 실행하고 시뮬레이터가 생성한 센서 데이터를 이용해 검증하는 방식이다. HIL은 센서 데이터를 생성하는 시뮬레이터와 실제 로봇 컴퓨터 역할을 수행하는 연산 장치를 분리하여 시스템 통합과 성능을 검증한다.

| 구분 | SIL | HIL |
| --- | --- | --- |
| 시뮬레이션 | Isaac Sim | Isaac Sim |
| 센서 데이터 | 가상 센서 | 가상 센서 |
| 인식 연산 | 개발 PC | 별도 연산 장치 |
| 통신 | 단일 시스템 내 통신 가능 | 장치 간 네트워크 통신 |
| 주요 검증 | 소프트웨어 기능 | 통신, 자원 및 통합 성능 |

HIL에서는 GPU 메모리 부족, 영상 처리 속도 저하, 네트워크 전송 지연, CPU/GPU 병목 및 센서 데이터 처리 주기 불일치 등을 확인할 수 있다.

### 2.2 실습 시스템 구성

이번 실습에서는 Jetson Orin Nano 대신 두 대의 Ubuntu PC를 활용해 HIL의 핵심 구조를 재현했다.

| 항목 | PC A | PC B |
| --- | --- | --- |
| 역할 | 시뮬레이터 | 로봇 컴퓨터 역할 |
| 운영체제 | Ubuntu 24.04 | Ubuntu 24.04 |
| 주요 소프트웨어 | Isaac Sim 5.1 | Isaac ROS 4.0 |
| ROS 2 | Jazzy | Jazzy |
| 기능 | 가상 센서 데이터 생성 | 영상 인식 및 추론 |
| 네트워크 | 유선 LAN | 유선 LAN |

두 번째 PC는 실제 Jetson 장치가 아니므로 임베디드 GPU의 성능을 완전히 재현하지는 않는다. 다만 연산 분리, 네트워크 통신, 컨테이너 기반 실행 및 자원 모니터링 구조를 검증하는 데 목적이 있다.

### 2.3 네트워크 구성

두 PC를 동일한 공유기 또는 네트워크 스위치에 연결하고 고정 IP를 설정한다.

교육 실습에서 사용한 예시 주소:

| 장치 | IP |
| --- | --- |
| PC A | 192.168.50.10 |
| PC B | 192.168.50.20 |
| Subnet Mask | 255.255.255.0 |

연결 확인:

```bash
# PC A에서 PC B 확인
ping -c 4 192.168.50.20

# PC B에서 PC A 확인
ping -c 4 192.168.50.10
```

SSH 서버를 구성하면 PC A에서 PC B로 원격 접속해 Isaac ROS 컨테이너를 관리할 수 있다. ROS 2 통신을 위해 양쪽 PC의 <code>ROS_DOMAIN_ID</code>와 DDS 환경을 일치시키고, 방화벽 및 네트워크 인터페이스 설정도 확인한다.

### 2.4 HIL 영상 인식 검증

1. PC A에서 Isaac Sim Sample Scene과 Nova Carter 실행
2. ROS 2 Bridge를 통해 카메라 토픽 발행
3. PC B에서 Isaac ROS 개발 컨테이너 실행
4. PC B에서 카메라 토픽 구독 및 UNet 영상 분할 노드 실행
5. 분할 결과와 입력 영상 비교
6. 영상 처리 중 CPU/GPU 자원 및 네트워크 상태 확인

이 구조에서는 카메라 데이터 생성과 AI 추론이 서로 다른 장치에서 수행된다. 따라서 단일 PC SIL 환경에서는 드러나지 않던 네트워크 지연과 장치별 자원 병목을 확인할 수 있다.

### 2.5 GPU 및 CPU 진단

실습 파일 <code>gpu_diag_node.py</code>는 GPU와 CPU 상태를 ROS 2 진단 메시지로 발행한다.

- GPU 사용률
- GPU 메모리 사용량 및 전체 용량
- GPU 온도
- GPU 전력 사용량
- CPU 사용률
- 컨테이너에서 사용 가능한 CPU 코어 수

GPU 정보는 NVML(<code>pynvml</code>)을 우선 사용하고, 초기화가 불가능하면 <code>nvidia-smi</code>를 이용하는 구조다. 진단 메시지는 <code>/diagnostics</code> 토픽의 <code>diagnostic_msgs/DiagnosticArray</code> 형식으로 1초마다 발행된다.

GPU 사용률이 90% 이상이거나 온도가 85°C 이상이면 WARN 상태로 표시하도록 구성했다. 이를 통해 단순한 노드 실행 여부뿐 아니라 추론 중 시스템 자원 상태를 함께 관찰한다.

## 3. Part 2 — Synthetic Data Generation

### 3.1 SDG 개념

SDG(Synthetic Data Generation)는 가상 환경에서 AI 학습 및 검증에 사용할 이미지와 라벨 데이터를 자동 생성하는 기술이다.

실제 데이터를 직접 수집하는 방식과 비교해 촬영 장소, 장비, 인력 및 환경 조건에 대한 의존도를 줄일 수 있다. Isaac Sim에서는 객체의 위치, 방향, 재질, 조명 및 카메라 시점을 제어하여 다양한 장면을 반복 생성할 수 있다.

주요 활용 목적:

- 객체 탐지 및 영상 분할 학습 데이터 확보
- 실제 촬영이 어려운 상황의 데이터 생성
- 라벨링 작업 자동화
- 조명과 배경 변화에 대한 모델 강건성 개선
- Sim-to-Real 검증을 위한 데이터셋 구성

### 3.2 NVIDIA Omniverse Replicator

Replicator는 Isaac Sim 장면에서 RGB 이미지와 객체 라벨 등 합성 데이터를 생성하는 도구다.

이번 실습에서는 창고 환경과 SimReady 팔레트잭 모델을 활용했다.

주요 구성:

- Isaac Sim Simple Warehouse 환경
- 팔레트잭 모델 3종
- 교통 콘, 표지판, 상자, 드럼통 등 방해 객체
- 가상 카메라
- 조명 및 객체 배치 랜덤화
- KITTI 형식 Object Detection 라벨 기록

### 3.3 Domain Randomization

Domain Randomization은 가상 장면의 조건을 의도적으로 변화시켜 모델이 특정한 배경이나 조명에 과도하게 의존하지 않도록 하는 기법이다.

이번 실습에서 무작위화한 요소:

- 카메라 위치와 시선 방향
- 팔레트잭의 위치 및 회전
- 팔레트잭 몸체 색상
- 주변 방해 객체의 배치와 크기
- 천장 조명의 색상, 세기 및 점등 상태

이러한 변화를 통해 동일한 객체라도 다양한 시각적 조건에서 촬영된 것과 유사한 데이터셋을 생성한다.

## 4. Hands-on Lab — 팔레트잭 합성 데이터 생성

실습 파일: <code>sdg_palletjack.py</code>

이 스크립트는 Isaac Sim 5.1에서 창고 장면을 로드하고 Replicator를 이용해 지정한 프레임 수만큼 이미지를 생성한다.

실행 예시:

```bash
~/nvidia_dli/isaacsim/python.sh sdg_palletjack.py \
  --num_frames 300 \
  --out ~/nvidia_dli/work/day07/sdg/warehouse
```

선택 옵션:

- <code>--distractors warehouse|none</code>: 방해 객체 배치 여부
- <code>--headless</code>: GUI 없이 실행
- <code>--width</code>, <code>--height</code>: 이미지 해상도
- <code>--seed</code>: 랜덤 시드

생성 결과:

- <code>Camera/rgb/*.png</code>: RGB 이미지
- <code>Camera/object_detection/*.txt</code>: KITTI 형식 객체 라벨

KITTI Writer는 이미지와 객체 탐지 라벨을 함께 기록한다. 라벨에는 객체 클래스와 2D Bounding Box 좌표가 포함된다.

## 5. KITTI → YOLO 데이터셋 변환

실습 파일 <code>kitti_to_yolo.py</code>는 Replicator의 KITTI Writer 결과를 Ultralytics YOLO 학습 형식으로 변환한다.

변환 과정:

1. RGB 이미지와 KITTI 라벨 파일 탐색
2. 팔레트잭(<code>palletjack</code>) 클래스만 선택
3. Bounding Box의 최소 픽셀 크기 조건 적용
4. KITTI의 좌표를 YOLO의 정규화된 중심점·너비·높이로 변환
5. 학습용(train)과 검증용(val) 데이터 분리
6. <code>data.yaml</code> 생성

실행 예시:

```bash
~/nvidia_dli/venv_yolo/bin/python kitti_to_yolo.py \
  ~/nvidia_dli/work/day07/sdg/warehouse \
  --out ~/nvidia_dli/work/day07/yolo_data
```

생성되는 디렉터리 구조:

```txt
yolo_data/
├── images/
│   ├── train/
│   └── val/
├── labels/
│   ├── train/
│   └── val/
└── data.yaml
```

YOLO 라벨은 클래스 ID, 바운딩 박스 중심 좌표, 너비 및 높이를 이미지 크기로 나눈 0\~1 범위의 값으로 표현한다. 이번 실습은 단일 클래스 <code>palletjack</code>을 대상으로 변환한다.

## 6. YOLO 학습 및 Sim-to-Real 검증

변환된 데이터셋은 YOLO 객체 탐지 모델의 학습 입력으로 사용할 수 있다. 합성 데이터로 학습한 뒤 실제 창고 이미지에 추론을 수행하여 가상 환경과 실제 환경 사이의 시각적 차이에 대한 일반화 성능을 검증한다.

검증 시 확인할 항목:

- 실제 이미지에서 팔레트잭 탐지 여부
- 조명과 배경 변화에 따른 탐지 성능
- 객체 크기 및 촬영 시점 변화에 대한 민감도
- 오탐지 및 미탐지 사례
- 합성 데이터와 실제 데이터 간 Domain Gap

합성 데이터만으로 실제 환경의 모든 조건을 대표할 수는 없다. 실제 이미지 기반 검증과 필요 시 실제 데이터 추가 학습을 함께 수행해야 한다.

## 7. Engineering Insights

HIL은 가상 센서 데이터와 실제 연산 장치를 연결해 시스템 수준의 문제를 확인하는 검증 방법이다. SDG는 같은 시뮬레이션 환경을 활용해 AI 학습 데이터를 생산하는 방법이다.

두 기술을 결합하면 가상 환경은 단순한 로봇 동작 테스트 공간을 넘어, 분산 시스템 검증과 AI 데이터 파이프라인을 함께 제공하는 개발 인프라로 확장된다.

## 8. Key Takeaways

1. SIL과 HIL의 차이 및 분산 연산 구조 이해
2. 두 대의 Ubuntu PC를 이용한 ROS 2 네트워크 구성
3. Isaac Sim과 Isaac ROS 간 카메라 데이터 연동
4. <code>/diagnostics</code> 기반 GPU·CPU 자원 모니터링
5. Isaac Sim Replicator 기반 팔레트잭 합성 데이터 생성
6. Domain Randomization과 KITTI Writer 이해
7. KITTI 라벨을 YOLO 형식으로 변환
8. 합성 데이터 학습 결과를 실제 이미지로 검증하는 Sim-to-Real 접근 이해

DAY 08 핵심 기술: HIL · ROS 2 · Isaac Sim · Isaac ROS · NVML · Replicator · Domain Randomization · KITTI · YOLO · Sim-to-Real

---

SSS ROBOTICS \| SIMULATE. ENGINEER. BUILD.
