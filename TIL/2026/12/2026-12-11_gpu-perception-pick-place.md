<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df781d0851ce4ec4dcbe5c3 -->

# GPU 가속 인식과 Pick & Place: 물체 검출에서 로봇팔 동작까지

> - **날짜 :** 2026-12-11
> - **내용 :** Isaac Sim·ROS 2의 GPU 가속 인식 흐름을 살펴보고 Grasp Editor, RT-DETR CPU/GPU 비교, cuMotion을 이용한 Pick & Place 실습을 잇는다.

학습일: 2026-12-11

---

## 요약

- 카메라 영상에서 물체를 검출하고, 검출 결과를 로봇팔의 잡기 후보와 연결한다.
- Grasp Editor는 파지 자세를 만들고 확인하는 단계이며, 물체를 검출하는 모델과 역할이 다르다.
- DLI 실습의 RT-DETR 비교는 CPU와 GPU 추론을 같은 입력에서 살펴보며 처리량과 지연을 구분한다.
- cuMotion은 계획된 로봇팔 궤적을 실행하는 GPU 기반 모션 플래닝 기능으로, 픽앤플레이스 성공에는 물체 pose·충돌·그리퍼 조건도 필요하다.
- 실습 자료의 시연 결과와 실제 재현 결과를 구분하고, 오류·속도·파지 성공을 각기 기록한다.

**English summary:** This note connects GPU-accelerated object detection with robotic grasping and motion planning. It follows the DLI labs for the Grasp Editor, RT-DETR CPU-versus-GPU inference, and a lower-spec Pick and Place workflow using cuMotion, while separating perception, grasp generation, planning, and execution.

*NVIDIA DLI Getting Started with Isaac ROS Day 15 `present_15-1`~`present_15-5`, `rtdetr_cpu_vs_gpu.py`, `check_grasps.py`, `sim_pick_and_place.py`를 기준으로 재구성했다.*

## 이 글을 읽는 순서

DAY 13·14에서는 이동로봇의 LiDAR와 Nav2를 연결했다. DAY 15는 카메라로 물체를 알아보고 팔이 집어 옮기는 조작 작업을 다룬다. 1~4절은 영상·검출과 GPU 추론, 5~7절은 파지와 모션 계획, 8절 이후는 실험과 오류 진단 순서다.

## 1. Pick & Place는 여러 문제의 연결이다

로봇이 물체를 집어 옮기려면 단순히 영상에서 물체 이름을 맞히는 것만으로 충분하지 않다. 카메라 관측을 로봇 기준 pose로 변환하고, 물체에 맞는 그립을 선택하고, 충돌 없이 팔을 움직여 그리퍼를 닫은 뒤 놓을 위치까지 이동해야 한다.

```mermaid
flowchart LR
    A[RGB 영상] --> B[물체 검출]
    B --> C[물체 위치·자세 추정]
    C --> D[Grasp 후보]
    D --> E[모션 계획·실행]
    E --> F[잡기·이동·놓기]
```

각 블록은 서로 다른 검증 기준을 가진다. 검출 정확도, 3D pose 오차, 계획 성공률, 충돌 여부, 실제 그리퍼 접촉 성공률을 하나의 숫자로 뭉치지 않는다.

## 2. GPU 가속 ROS 2의 위치

GPU는 영상 전처리나 신경망 추론을 가속할 수 있다. ROS 2 노드가 영상과 검출 결과를 교환하고, Isaac Sim은 가상 카메라와 로봇 장면을 제공한다. GPU를 썼다는 사실만으로 전체 작업이 빨라진다고 단정할 수는 없다. 이미지 복사, 데이터 형식 변환, 네트워크 전송, 플래닝·그리퍼 동작이 전체 시간에 영향을 준다.

| 구간 | 대표 입력·출력 | 확인 지표 |
|---|---|---|
| 카메라 | 이미지 프레임 | 해상도·주기·timestamp |
| 추론 | 이미지→검출 | 지연·처리량·정확도 |
| pose | 검출+깊이/변환→3D pose | 좌표계·위치 오차 |
| 파지 | pose·형상→grasp 후보 | 도달 가능·충돌 여부 |
| 계획 | 시작·목표 관절 상태→궤적 | 계획 성공·시간·충돌 |
| 실행 | trajectory·그리퍼 명령 | 접촉·물체 이동 결과 |

## 3. RT-DETR와 CPU/GPU 비교

DLI 실습은 RT-DETR 물체 검출을 CPU와 GPU에서 실행해 차이를 살핀다. 비교에서는 같은 모델, 같은 이미지, 같은 입력 크기와 warm-up 조건을 사용해야 한다. 처리량 FPS와 한 프레임이 결과로 나오는 지연 시간은 다른 지표다.

```bash
python rtdetr_cpu_vs_gpu.py --help
```

실습 파일의 인자명은 압축 파일의 README와 스크립트에서 먼저 확인한다. 위 명령은 도움말을 확인하는 예시이며 스크립트의 구체적 옵션이나 실행 완료를 보장하지 않는다.

| 비교 항목 | 질문 |
|---|---|
| Device | 실제로 CPU 또는 GPU provider가 선택됐는가? |
| Warm-up | 초기화·커널 준비 시간을 측정에서 분리했는가? |
| Latency | 한 장의 영상에서 결과까지 걸린 시간은? |
| Throughput | 지속 입력에서 초당 몇 프레임을 처리하는가? |
| Detection quality | 같은 confidence 조건에서 검출 결과가 일치하는가? |
| End-to-end | ROS 메시지 변환·전송 시간을 포함했는가? |

NVIDIA GPU에서 실행할 때에도 드라이버·CUDA·라이브러리·모델 provider 호환이 필요하다. CPU/GPU 비교 자료의 숫자는 해당 실습 장비와 조건에서 나온 값이므로 모든 노트북과 배포 환경에 일반화하지 않는다.

## 4. Grasp Editor로 파지 후보를 정의한다

Grasp Editor 실습에서는 장면의 물체에 대해 그리퍼가 접근할 자세를 생성·조정한다. 손잡이와 손가락 방향, 접근 방향과 충돌을 고려해 파지 후보를 확인한다. 좋은 파지는 물체 중심에 그리퍼가 정렬되고, 충돌 없이 닫힐 수 있으며, 들어 올릴 때 미끄러지지 않아야 한다.

검출 모델은 이미지에서 “무엇이 어디에 보이는가”를 출력하고, Grasp Editor는 그 물체를 “어떤 방향으로 잡을까”를 정한다. 검출 bounding box는 2D 이미지 위치일 수 있으므로, 로봇이 사용할 3D 파지 자세로 바로 간주하면 안 된다.

## 5. 좌표계를 일치시킨다

카메라 기준 물체 위치를 로봇 base 또는 world 좌표계로 변환해야 팔이 올바른 곳에 도달한다. 카메라가 손목에 장착됐는지 작업대에 고정됐는지에 따라 변환 경로가 달라진다.

```text
world → robot_base → arm_mount → camera_frame → object_pose
```

각 pose의 단위(미터·라디안), 프레임 이름, timestamp를 확인한다. 좌표 변환이 하나 빠지거나 두 번 적용되면 목표 점이 크게 벗어날 수 있다. 영상 detection 결과만으로 깊이 축이 정확해지는 것은 아니다.

## 6. cuMotion과 모션 계획

cuMotion은 로봇의 관절·충돌 장면을 바탕으로 시작 상태에서 목표 pose까지의 동작을 계획하는 NVIDIA 모션 플래닝 기술이다. DLI의 저사양 Pick & Place 실습은 계획 단계가 GPU 환경에 따라 달라지는 점도 고려한다. 팔이 목표 pose에 도달 가능한지, 경로에서 self-collision이나 주변 물체 충돌이 있는지 확인한다.

| 계획 입력 | 의미 |
|---|---|
| 로봇 관절 상태 | 현재 팔 자세 |
| 목표 end-effector pose | 파지 또는 놓기 위치 |
| 장애물 장면 | 선반·테이블·물체 충돌 표현 |
| 관절 제한 | 각도·속도 등 실행 가능한 범위 |
| planner 설정 | 목표 허용오차·timeout·재시도 정책 |

플래너 성공은 물체가 잡혔다는 뜻이 아니다. 목표 자세의 유효성, 그리퍼 접촉과 폐쇄, 물체가 따라 움직이는지까지 별도로 확인한다.

## 7. 픽앤플레이스 단계별 실행

1. 시뮬레이션 장면·로봇·카메라 frame을 확인한다.
2. 인식 결과에서 목표 물체와 pose를 확인한다.
3. 제공 grasp 후보를 시각화하고 접근 경로를 점검한다.
4. cuMotion으로 접근·파지·후퇴·이동·놓기 궤적을 계획한다.
5. 각 궤적 segment의 충돌과 관절 제한을 확인한다.
6. 그리퍼를 닫고 물체가 실제로 이동하는지 관찰한다.
7. 실패 구간, planner 결과와 물체 최종 위치를 기록한다.

반복 실행에서 object initial pose를 고정한 경우와 변동시킨 경우를 나눠 평가한다. 단일 장면에서 한 번 집은 결과를 다양한 물체에 대한 일반화로 말할 수 없다.

## 8. 저사양 환경과 처리 성능

GPU 메모리 부족이나 낮은 처리량이 나타나면 영상 크기, 렌더링 설정, model batch, 동시 실행 프로세스를 확인한다. 낮은 해상도는 계산을 줄이지만 작은 물체나 멀리 있는 물체의 검출을 어렵게 만들 수 있다. 시스템이 허용하는 설정과 정확도 사이에서 근거를 기록한다.

실험 기록 예시:

| 기록 필드 | 예시 내용 |
|---|---|
| 하드웨어·드라이버 | GPU 모델, 드라이버, 메모리 |
| 소프트웨어 버전 | Isaac Sim, ROS 2, inference provider |
| 입력 | 모델 파일, 해상도, 이미지 샘플 |
| 성능 | warm-up 제외 latency 분포·FPS |
| 작업 결과 | 인식·계획·접촉·운반·놓기 성공 여부 |

## 9. 오류 진단

| 증상 | 먼저 살펴볼 것 |
|---|---|
| GPU가 선택되지 않음 | 런타임 provider, CUDA/드라이버, device 설정 |
| 검출은 되지만 팔이 빗나감 | depth·frame 변환·timestamp·단위 |
| grasp가 물체를 관통함 | collider·파지 자세·그리퍼 폭 |
| 계획에 실패 | 목표 reachable, joint limit, 장면 충돌 표현 |
| 계획은 성공했지만 집지 못함 | 접촉 모델·접근 방향·폐쇄 타이밍 |
| CPU보다 GPU가 느림 | 작은 입력, 초기 warm-up, 데이터 복사 비용 |

각 계층을 분리해 진단하면 인식 정확도를 올리는 일이 좌표변환 문제를 덮는 것을 막을 수 있다.

## 10. 핵심 용어

| 용어 | 뜻 |
|---|---|
| RT-DETR | 실시간 객체 검출 모델 계열 |
| Inference | 학습된 모델로 입력의 예측을 계산 |
| Grasp | 물체를 붙잡기 위한 손·그리퍼 자세 |
| cuMotion | GPU 가속 로봇 모션 계획 기능 |
| End-effector | 팔 끝의 도구·그리퍼 기준점 |
| Pose | 위치와 방향을 함께 표현 |
| Latency | 요청 후 결과가 나올 때까지 걸린 시간 |
| Throughput | 단위 시간에 처리한 입력 수 |

## 11. 스스로 점검하기

1. GPU 사용이 전체 Pick & Place를 빠르게 한다고 보장할 수 없는 이유는?
2. 2D bounding box와 로봇이 사용할 3D 물체 pose는 어떻게 다른가?
3. 모션 플랜의 성공과 물체 파지 성공을 왜 별도로 기록해야 하는가?
4. CPU/GPU 속도 비교에서 warm-up을 구분해야 하는 이유는?
5. 카메라 좌표가 base frame으로 변환되지 않으면 어떤 현상이 나타날 수 있는가?

## 12. 다음 글

4주차 DAY 16에서는 PL-2M 로봇을 Isaac Lab에 가져와 관절 제어, 구동기·중력 보상과 Reach 강화학습을 살핀다.

[← 14일차: Nav2 다중 로봇 주행과 자동 검증](https://www.sssrobotics.com/archive/nav2-multi-robot-automated-validation/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [16일차: PL-2M 관절 제어와 Reach 강화학습](https://www.sssrobotics.com/archive/pl2m-joint-control-reach-rl/)

## References

- NVIDIA DLI, *Getting Started with Isaac ROS*, Day 15 `present_15-1`~`present_15-5` (사용자 제공 ZIP)
- `rtdetr_cpu_vs_gpu.py`, `check_grasps.py`, `sim_pick_and_place.py` (DLI 제공 코드)
- NVIDIA Isaac ROS, cuMotion 및 RT-DETR 공식 문서 (실습 버전 확인 권장)
