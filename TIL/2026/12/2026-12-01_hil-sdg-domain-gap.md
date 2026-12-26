<!-- notion-to-github-managed -->
<!-- notion-page-id: 436d9e129df78184ac16d64ec0289e98 -->

# HIL과 합성 데이터: 시뮬레이션 인식을 현실에 맞추기

> - **날짜 :** 2026-12-01
> - **내용 :** 시뮬레이터 영상에 실제 로봇 컴퓨터를 연결하는 HIL, Replicator 합성 데이터 생성, 객체 검출 모델 검증을 한 흐름으로 설명한다. 합성 데이터 점수와 현실 성능 사이의 차이를 사례로 살펴본다.

학습일: 2026-12-01

---

## 요약

- HIL은 시뮬레이터와 실제 배치 대상 계산 장치를 연결해 인식 소프트웨어가 제한된 연산 자원과 네트워크에서 작동하는지 확인한다.
- 합성 데이터 생성(SDG)은 가상 창고에서 이미지와 객체 위치 라벨을 함께 만들고, 장면의 변화를 반복해 인식 모델의 학습 자료를 확보하는 방법이다.
- 팔레트잭 검출 실험은 Replicator로 데이터를 생성하고, 사전 학습된 모델을 미세조정한 뒤 합성 이미지와 실제 창고 사진에서 검증하는 순서로 진행되었다.
- 합성 검증 점수가 높아도 실제 사진에 없는 배경이나 물체 때문에 오탐이 발생할 수 있다. 이를 비교하고 데이터를 보완하는 과정이 Sim-to-Real 인식 개발의 핵심이다.

**English summary:** This note explains hardware-in-the-loop perception testing, GPU diagnostics, and a synthetic-data workflow for pallet-jack detection. It follows Replicator scene randomization, KITTI-to-YOLO annotation conversion, fine-tuning, quantitative synthetic validation, and qualitative real-image evaluation.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

6일차에는 가상 카메라에서 사람을 찾아 분할했다. 이번에는 기존 인식 프로그램을 다른 컴퓨터로 옮기는 오전 실습과, 팔레트잭을 찾는 새로운 모델을 학습하는 오후 실습을 하나의 개발 흐름으로 이해한다. 1~3절은 HIL과 자원 측정, 4~9절은 데이터 생성과 모델 평가이며, 10절은 두 흐름의 연결과 실습 로드맵이다.

## 1. 인식 알고리즘이 잘 작동해도 실제 로봇 컴퓨터에서는 느릴 수 있다

개발자는 고성능 PC에서 여러 카메라 영상과 AI 모델을 실행할 수 있다. 그러나 로봇 안에 탑재하는 컴퓨터는 크기·배터리·냉각·비용이 제한될 수 있다. 실제 로봇에서 초당 10장의 영상이 필요한데 인식 프로그램이 2장만 처리한다면, 알고리즘이 정확해도 오래된 상황을 판단하게 된다.

그래서 소프트웨어만 시뮬레이션에 연결하는 SIL 다음에는 실제 배치 장치의 처리 능력을 시험하는 HIL이 필요하다. 로봇 몸체가 아직 없어도 시뮬레이터가 가상 센서 메시지를 공급하고, 로봇용 컴퓨터가 이를 수신해 처리 결과를 반환하게 만들 수 있다.

| 검증 단계 | 가상 환경 | 인식 실행 위치 | 주로 확인할 것 |
|---|---|---|---|
| 녹화 데이터 시험 | 고정된 영상 | 개발 PC | 모델과 메시지 연결 오류 |
| SIL | Isaac Sim | 개발 PC | 장면 변화에 대한 소프트웨어 반응 |
| HIL | Isaac Sim | 별도 목표 컴퓨터 | 지연, 처리율, GPU·메모리·네트워크 |
| 실물 검증 | 실제 현장 | 로봇 컴퓨터 | 실제 센서·제어·안전 조건을 포함한 동작 |

```mermaid
flowchart LR
    A["시뮬레이션 PC: 카메라"] -->|"ROS 2 영상"| B["로봇 컴퓨터: AI 추론"]
    B -->|"결과 토픽"| C["시뮬레이션·모니터링"]
    B --> D["자원·진단 데이터"]
    D --> C
```

이번 HIL은 인식 경로를 대상으로 한다. 실제 모터가 움직이는 제어 루프까지 구성했다는 뜻은 아니다. 다른 컴퓨터가 센서 입력을 받고 결과를 발행하는 기능과 계산 자원을 확인하는 데 집중했다.

## 2. PC 두 대를 연결했을 때 무엇을 확인하는가

공식 HIL 과정에서는 Jetson과 시뮬레이션용 PC를 연결하는 물리적인 구조를 설명한다. 수업 환경에는 Jetson이 준비되어 있지 않아 PC A를 시뮬레이터, PC B를 로봇 컴퓨터 역할로 구성했다. PC B에는 6일차의 영상 분할 모델과 Isaac ROS 컨테이너가 준비되어 있어야 한다.

![두 PC의 ROS_DOMAIN_ID가 같아야 카메라 토픽이 상대 PC에서 보인다.](https://www.sssrobotics.com/images/articles/hil-sdg-domain-gap/diagram-domain.svg)

*두 PC의 ROS_DOMAIN_ID가 같아야 카메라 토픽이 상대 PC에서 보인다.*

유선 네트워크는 큰 카메라 메시지를 안정적으로 전송하는 시험에 유리하다. 두 컴퓨터가 같은 네트워크에서 서로 통신할 수 있는지 먼저 확인한다. 그다음 ROS 2 노드의 `ROS_DOMAIN_ID`가 같은 값인지 확인한다. ROS 2의 분산 통신은 참여자 검색과 메시지 전송이 필요하므로, 네트워크 연결만 성공했다고 토픽이 반드시 보이는 것은 아니다. 방화벽, 미들웨어 설정, QoS도 영향을 준다.

```mermaid
flowchart TD
    A["두 PC 네트워크 연결"] --> B["ROS 2 도메인 확인"]
    B --> C["PC A: Isaac Sim Play"]
    C --> D["PC B: 카메라 토픽 수신 확인"]
    D --> E["PC B: UNet 실행"]
    E --> F["마스크·진단 토픽 수신"]
```

실습에서 사용한 핵심 검증은 PC A의 카메라 토픽이 PC B 컨테이너에서 보이는지 확인한 이후에 인식 프로그램을 실행하는 것이었다. 영상 분할 노드를 실행하기 전에 입력 데이터가 들어오고 있는지 살피면 네트워크 문제와 모델 오류를 분리할 수 있다.

| 확인 명령 | 의미 |
|---|---|
| `ping` | 상대 컴퓨터와의 기본 네트워크 연결 확인 |
| `ros2 topic list` | 같은 ROS 2 통신 환경의 토픽 검색 |
| `ros2 topic info` | 송수신 노드와 메시지 형식 확인 |
| `ros2 topic hz` | 주어진 토픽의 수신 메시지 빈도 관찰 |

## 3. GPU·CPU 사용률과 처리 빈도를 함께 읽는다

단순히 화면에 분할 마스크가 보인다는 사실만으로 목표 컴퓨터가 연속적으로 작업을 처리할 수 있는지 알 수 없다. GPU 사용률이 거의 최대이고 카메라 프레임이 빠르게 입력되는 상황에서는 다른 모델이나 센서를 추가할 여유가 없을 수 있다. CPU 사용률, 메모리, 온도, 전송 지연까지 함께 기록해야 시스템 병목을 판단할 수 있다.

수업에서는 NVIDIA GPU 정보를 읽는 진단 노드를 통해 ROS 2 표준 `diagnostic_msgs/DiagnosticArray` 형식으로 `/diagnostics`에 상태를 보냈다. rqt Runtime Monitor에서 진단 항목과 WARN 상태를 확인했다. `/diagnostics`는 개별 진단 메시지이고, `/diagnostics_agg`는 일반적으로 진단 집계기를 거친 별도 출력이다. 확인 도구가 어느 토픽을 구독하는지 맞아야 한다.

같은 PC에서 Isaac Sim과 UNet을 함께 실행한 강의 시연에서는 GPU 사용률이 약 98%에 이른 기록이 있다. 컨테이너 CPU 할당량을 제한하며 출력 빈도를 비교한 시연 기록은 다음과 같다.

| CPU 할당 | UNet 출력 빈도(수업 시연) | 해석 |
|---|---:|---|
| 제한 없음 | 10.5~13.3Hz | 시연 장비의 기준 범위 |
| 2코어 | 10.8Hz | 비교적 유지 |
| 1코어 | 10.6Hz | 비교적 유지 |
| 0.5코어 | 9.2~11.8Hz | 일부 감소 및 흔들림 |
| 0.25코어 | 약 2Hz | 처리 빈도 크게 감소 |

이 결과는 해당 GPU·장면·컨테이너의 강의 시연값이다. CPU가 제한된 상태에서 출력 빈도를 재는 도구도 영향을 받을 수 있다. 이 실험은 GPU 중심 영상 처리가 CPU 제한에 어떻게 반응하는지 보여 주는 사례이며, Jetson의 GPU 속도와 메모리 대역폭, 전력, 열 제한을 재현하지는 않는다. 실제 목표 장치에서 HIL을 수행했을 때 새로운 병목이 나타날 수 있다.

## 4. 데이터가 부족하면 새로운 인식 모델을 만들기 어렵다

사람 분할 모델은 이미 학습된 모델을 사용했다. 그러나 창고에서 팔레트잭(Pallet Jack)을 찾고 싶다면 기존 범용 객체 검출 모델이 필요한 대상을 충분히 정확히 찾지 못할 수 있다. 팔레트잭은 화물을 실은 팔레트를 들어 올려 이동시키는 물류 장비다. 형태, 손잡이와 포크의 위치, 가림과 배경이 다양한 창고 이미지에서 식별할 필요가 있다.

객체를 찾는 신경망을 학습하는 데 필요한 기본 자료는 이미지와 정답 라벨이다. 이미지에 팔레트잭이 있다면 어떤 객체인지, 화면 어디에 있는지를 알려 주는 사각형 좌표(바운딩 박스)가 필요하다. 실제 창고를 여러 곳에서 촬영하고 사람이 하나씩 사각형을 그리는 방법은 비용이 많이 들고, 위험하거나 드물게 나타나는 상황을 충분히 모으기 어렵다.

합성 데이터 생성(Synthetic Data Generation, SDG)은 가상 장면에서 이미지와 정답 정보를 함께 생성하는 방법이다. 시뮬레이터는 객체의 위치와 크기, 종류를 알고 있으므로 렌더링한 영상과 같은 순간의 정답 데이터를 자동으로 저장할 수 있다.

```mermaid
flowchart LR
    A["OpenUSD 창고 장면·객체"] --> B["가상 카메라 렌더링"]
    A --> C["객체 의미와 위치 정보"]
    B --> D["이미지와 정답 라벨"]
    C --> D
    D --> E["인식 모델 학습"]
```

SimReady 에셋은 시뮬레이션에 필요한 장면 표현과 물리·의미 정보 등을 갖춘 에셋을 구성하는 접근이다. USD는 장면과 객체의 관계를 표현하고, Replicator는 다양한 조건의 이미지를 생성하고 라벨을 기록하는 도구다. 자동 라벨도 이미지에 맞는지 확인해야 한다. 잘못된 클래스 정의나 좌표 변환이 자동으로 고쳐지는 것은 아니다.

## 5. 도메인 무작위화는 객체의 본질적인 특징을 학습하도록 돕는다

팔레트잭이 전부 노란색이고 밝은 창고 한 곳에서만 찍힌 사진으로 모델을 학습한다면, 모델은 팔레트잭의 구조보다 노란색이나 바닥의 무늬를 중요한 특징으로 삼을 수 있다. 실제 창고에서 빨간 팔레트잭이나 어두운 조명, 포장재가 등장하면 잘못 예측할 수 있다. 학습 데이터의 특정 조건에 지나치게 익숙해지는 현상을 과적합(Overfitting)이라고 한다.

![색, 위치, 조명, 배경을 바꿔도 팔레트잭의 모양은 남는다.](https://www.sssrobotics.com/images/articles/hil-sdg-domain-gap/diagram-random.svg)

*색, 위치, 조명, 배경을 바꿔도 팔레트잭의 모양은 남는다.*

도메인 무작위화(Domain Randomization)는 학습용 장면을 생성할 때 달라질 수 있는 조건을 반복해서 바꾼다. 특정 색이나 배경만으로 객체를 구별하기 어려워지므로, 모델이 여러 상황에 공통으로 남는 특징을 학습할 기회를 늘릴 수 있다.

| 변경할 요소 | 예 | 확인해야 할 점 |
|---|---|---|
| 객체 자세 | 위치·회전·카메라와의 거리 | 화면 밖으로 나가거나 겹친 객체의 라벨 |
| 객체 외관 | 색상·재질·질감 | 실제 장비에 나타날 만한 변화인지 |
| 조명 | 조명 방향·밝기·색·점등 여부 | 지나친 노출이나 어두움으로 객체가 사라지지 않는지 |
| 배경 | 벽·바닥·선반·상자 | 실제 배치와 비슷한 다양한 상황인지 |
| 방해물 | 콘, 통, 카트, 포장재 | 비대상 객체와 대상 객체를 구분하는 데 충분한지 |

조명 값을 무작정 크게 바꾸면 화면이 하얗게 날아가 데이터 품질이 낮아질 수 있다. 실제 수업에서도 조명 세기 범위를 조절해 과도하게 밝은 이미지를 줄인 기록이 있다. 무작위화는 단순히 난수를 사용하는 기술이 아니라 생성 결과를 보면서 학습에 유용한 변화 범위를 설계하는 과정이다.

인식 분야의 무작위화는 주로 보이는 조건을 바꾼다. 이후 로봇 정책 학습에서는 마찰, 질량, 모터 반응 같은 물리적 파라미터를 바꾼다. 두 방법은 특정 시뮬레이션 조건에만 의존하지 않도록 한다는 공통 목적을 가진다.

## 6. Replicator로 팔레트잭 이미지와 라벨을 만든다

교육 실습은 공개 창고 장면에 세 종류의 팔레트잭 에셋을 배치하고, 대상의 의미를 `palletjack` 클래스로 지정했다. 여러 카메라 위치와 조명, 객체 방향으로 장면이 반복 생성되도록 구성했다. 방해물이 있는 장면에는 표지판, 원뿔, 통, 상자 등 비대상 객체도 배치했다.

![같은 창고에서 조명과 물건 배치만 바꿔 만든 합성 장면들. 밝은 조명, 초록빛 조명, 어두운 조명 순이다.](https://www.sssrobotics.com/images/articles/hil-sdg-domain-gap/image-01-a.webp)

*같은 창고에서 조명과 물건 배치만 바꿔 만든 합성 장면들. 밝은 조명, 초록빛 조명, 어두운 조명 순이다.*

다음 네 구성요소를 구분하면 Replicator 코드의 모든 줄을 외울 필요가 없다.

| 구성요소 | 담당하는 역할 |
|---|---|
| Scene과 Asset | 창고와 팔레트잭 및 방해물 배치 |
| Camera·Render Product | 어느 시점에서 어떤 해상도로 영상을 만들지 결정 |
| Randomizer | 프레임마다 위치·자세·색·조명 등 변경 |
| Annotator·Writer | 이미지와 라벨 등 필요한 데이터를 계산·저장 |

```mermaid
flowchart TD
    A["USD 장면·의미 라벨 준비"] --> B["카메라·출력 형식 지정"]
    B --> C["프레임 조건 변경"]
    C --> D["렌더링·라벨 계산"]
    D --> E["데이터셋에 저장"]
    E --> C
```

강의 시연에서는 방해물이 있는 창고 이미지 500장과 없는 이미지 100장을 생성했다. 해당 600장에는 팔레트잭 박스 1,774개가 기록되었고, 팔레트잭이 화면에 없는 사진도 38장 있었다. 이 숫자는 해당 데이터 생성 설정의 결과다. 빈 장면의 이미지는 물체가 없을 때에도 모델이 팔레트잭을 무리하게 찾지 않도록 하는 학습 사례로 활용될 수 있다.

공식 DLI 자료의 예제 생성량과 수업 실습량은 다르다. 수업에서는 짧은 학습 시간 안에 흐름을 경험하기 위해 작은 데이터셋을 썼다. 필요하면 공식 공개 SDG 예제에서 자신의 Isaac Sim 버전에 맞는 코드를 구성한다.

## 7. 라벨 형식과 데이터 분리를 먼저 확인한다

수업에서 사용한 KITTI 라벨은 객체 이름과 바운딩 박스의 픽셀 좌표 등 여러 정보를 기록했다. YOLO 객체 검출 학습에서는 클래스 번호와 사각형의 중심점·너비·높이를 이미지 크기에 대해 정규화한 수치로 표시하는 형식을 사용할 수 있다.

예를 들어 1000×500 이미지에서 사각형의 왼쪽 위가 (200,100), 오른쪽 아래가 (600,300)이면, 중심은 (400,200), 너비 400, 높이 200이다. 이미지 크기로 나누면 중심 (0.4,0.4), 너비와 높이 (0.4,0.4)가 된다. 이 단순 수치 예시는 좌표 형식을 이해하기 위한 것으로 강의 실험값이 아니다.

| 형식 | 예시에서 필요한 항목 |
|---|---|
| KITTI | 클래스 이름, 왼쪽 위와 오른쪽 아래 픽셀 좌표 |
| YOLO | 클래스 번호, 정규화된 중심 x/y, 너비, 높이 |

라벨 변환 시에는 목표 클래스만 남기고 좌표가 이미지 밖으로 벗어나지 않는지 확인한다. 생성 결과에 다른 창고 요소의 의미 라벨이 있다면, 팔레트잭만 검출할 모델에는 필요한 클래스만 남겨야 한다. 변환이 끝난 이미지에 사각형을 다시 그려 정확히 대상 위에 표시되는지 확인한다.

그 다음 학습용(Train)과 검증용(Validation)을 구분한다. 훈련 중 모델이 직접 본 데이터에서만 평가하면 새로운 이미지에 대한 능력을 판단하기 어렵다. 수업 자료는 합성 이미지의 일부를 검증용으로 분리했으며, 두 데이터 구성의 모델을 비교했다. 연속 생성 이미지가 지나치게 유사하거나 같은 샘플이 양쪽에 들어가면 평가가 낙관적으로 나올 수 있으므로 검증 순서를 설계해야 한다.

## 8. 미세조정은 이미 배운 특징을 새로운 과제에 맞춘다

수업에서는 범용 이미지 데이터로 미리 학습된 작은 객체 검출 모델 YOLO11n을 사용했다. 모델 전체를 처음부터 학습하기보다 기존 모델이 배운 모서리, 형태, 질감과 물체 특징을 활용하고 팔레트잭 검출 과제에 맞게 가중치를 다시 조정하는 미세조정(Fine-tuning)을 진행했다.

공식 DLI의 DetectNet_v2와 TAO Toolkit 흐름과 달리, 수업에서는 Ultralytics의 YOLO 기반 도구를 이용했다. 모델과 학습 프레임워크가 달라 점수와 실행 시간을 직접 비교할 수는 없다. 합성 데이터 생성 → 라벨 준비 → 학습 → 합성 검증 → 새로운 실제 이미지 시험이라는 개발 절차가 핵심이다.

수업의 시연 구성은 100장(방해물 없음)과 600장(방해물 포함)을 사용하여 각각 40 epoch 학습했다. Epoch는 학습용 데이터 전체를 한 차례 사용하는 단위다. 학습 손실 감소는 모델이 학습 목표에 맞게 개선되는 신호지만, 검증 성능이 좋아지는지 별도 평가해야 한다.

## 9. 검증 점수와 실제 사진을 함께 봐야 한다

정밀도(Precision)는 모델이 대상으로 예측한 결과 중 맞은 비율, 재현율(Recall)은 실제 대상 중 모델이 놓치지 않고 찾은 비율이다. 사각형의 위치가 맞는지 판단할 때는 예측과 정답 영역의 교집합 넓이를 합집합 넓이로 나눈 IoU를 사용한다. AP는 정밀도와 재현율의 관계를 종합한 지표이며, mAP는 클래스 및 정해진 IoU 조건을 기준으로 평균을 구한 지표다. mAP50은 IoU 0.5 기준, mAP50–95는 여러 IoU 기준을 종합하므로 더 정밀한 위치 예측을 살펴볼 수 있다.

예를 들어 정답 팔레트잭 10개 중 8개를 맞게 검출하고, 팔레트잭이 아닌 물체 2개도 잘못 검출하면 Precision은 8/10=80%, Recall은 8/10=80%다. 반대로 확신이 낮은 결과를 무조건 버리면 오탐은 줄어도 놓치는 객체는 늘 수 있다. 실제 운영에서는 대상과 위험도에 맞춰 검출 기준을 설계한다.

### 강의에서 기록된 합성 검증 결과

| 학습 구성 | Precision | Recall | mAP50 | mAP50–95 |
|---|---:|---:|---:|---:|
| 방해물 없는 100장 | 0.75 | 0.54 | 0.66 | 0.48 |
| 전체 600장 | 0.92 | 0.86 | 0.93 | 0.83 |

위 결과는 강의 자료에 기록된 모델·합성 검증 세트의 시연값이다. 600장 구성은 이미지 수와 방해물 유무가 동시에 달라진 실험이다. 그러므로 성능 차이를 방해물 하나의 효과 또는 데이터 수 하나의 효과라고 단정할 수 없다. 그 영향을 따로 보려면 같은 데이터 수에서 방해물만 바꾸는 추가 실험이 필요하다. 또 검증 이미지가 각 학습 세트와 겹치지 않는지 확인해야 공정한 비교가 된다.

### 실제 창고 사진에서 나타난 문제

다음으로 공개 LOCO 창고 사진 42장을 이용해 학습한 두 모델의 실제 영상 반응을 확인했다. 원자료에는 100장 모델이 19장 사진에서 33개 박스를, 600장 모델이 42장 사진에서 111개 박스를 검출한 시연 기록이 있다. 그러나 이것은 맞게 찾은 객체 수가 아니라 모델이 생성한 예측 수다. 실제 사진의 정답 상자가 제공되지 않은 해당 실습에서는 mAP를 계산하지 않고 시각적으로 검증했다.

600장 모델에서도 랩으로 감싼 적재물과 선반을 팔레트잭으로 예측하는 오탐이 나타났다. 실제 이미지에는 있었지만 합성 환경에는 충분히 없었던 내용의 차이다. 외관 차이는 렌더링 품질과 소재·조명 변화로, 내용 차이는 다양한 방해물과 실제 환경을 반영한 장면 구성을 통해 줄일 수 있다.

```mermaid
flowchart LR
    A["합성 데이터 생성"] --> B["모델 학습"]
    B --> C["미사용 합성·실제 사진 평가"]
    C --> D["오탐·미탐 원인 분석"]
    D --> A
```

후속 실험에서는 실제 사진의 오류 유형을 정리하고, 부족했던 포장재·배경·장면 조건을 합성 데이터에 추가한다. 새로운 실제 평가 자료를 별도로 남겨 성능 개선 여부를 확인한다. 모델을 로봇 컴퓨터에 배치할 때는 정확도에 더해 1~3절의 HIL 처리율·지연·자원 확인으로 다시 돌아간다.

## 10. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["SIL 인식 입력·결과 확인"] --> B["별도 장치에 인식·진단 연결"]
    B --> C["처리율·GPU 자원 측정"]
    C --> D["창고·팔레트잭·방해물 구성"]
    D --> E["Replicator 이미지·라벨 생성"]
    E --> F["라벨 변환·데이터셋 분리"]
    F --> G["사전 학습 모델 미세조정"]
    G --> H["합성 검증·실제 사진 오류 분석"]
```

### 필요 환경

- HIL: 6일차와 호환되는 ROS 2·Isaac ROS·Isaac Sim 환경, 두 대의 컴퓨터 또는 실제 목표 장치, 안정적인 네트워크.
- SDG: Isaac Sim에서 Replicator를 실행할 NVIDIA GPU 환경과 공개 창고·팔레트잭 에셋.
- 학습: 수업과 같은 YOLO 흐름을 재현한다면 호환되는 Python·PyTorch·Ultralytics 환경을 별도로 구성한다. Isaac Sim 내부 Python과 섞지 않도록 한다.

| 순서 | 목적 · 핵심 작업 | ✅ 성공 기준 |
|---|---|---|
| 1 | 두 컴퓨터 네트워크와 ROS 2 도메인 확인 | 별도 PC에서 가상 카메라 토픽 확인 |
| 2 | UNet 추론과 `/diagnostics` 연결 | 입력을 받으며 결과와 진단 메시지 출력 |
| 3 | `ros2 topic hz`와 GPU 모니터링으로 성능 기록 | 측정 장치·입력률·출력률·자원 조건을 정리 |
| 4 | 공식 Replicator 예제로 가상 장면 구성 | 팔레트잭과 방해물의 클래스 구분 |
| 5 | 랜덤화 범위를 조정하고 데이터 생성 | 이미지와 박스 라벨이 일치 |
| 6 | KITTI→YOLO 형식 변환, Train/Val 분리 | 라벨 좌표가 올바르고 데이터 역할이 구분됨 |
| 7 | YOLO 공개 학습 도구를 사용한 미세조정 | 학습 로그와 체크포인트 저장 |
| 8 | 미사용 합성 데이터 및 실제 사진 검증 | 검증 점수와 구체적 오탐 사례 기록 |
| 9 | 오류를 반영한 데이터 개선 설계 | 무엇을 바꾸고 어떤 평가 자료로 확인할지 결정 |

**실습 점검 항목 / 확인할 점 / 결과 예시**

| 실습 점검 항목 | 확인할 점 | 결과 예시 |
|---|---|---|
| 두 PC에서 ROS 2 카메라와 인식 토픽을 연결하는 절차를 정리한다. | 통신, 도메인, 토픽 타입 | PC B에서 마스크 출력 |
| 공개 Replicator 예제로 팔레트잭 데이터 생성 스크립트를 구성한다. | 의미 라벨, 카메라, 방해물, 조명 | 다양한 이미지와 정답 박스 |
| KITTI 좌표를 YOLO 형식으로 변환하고 표시하는 도구를 구성한다. | 좌표와 클래스, 학습·검증 분리 | 경계에 맞는 박스 표시 |
| 공개 YOLO로 미세조정하고 실제 이미지 평가 흐름을 정리한다. | 학습 설정과 테스트 분리 | 검증 지표 및 오탐·미탐 사례 |

⚠️ 실제 이미지에 정답 라벨이 없는 경우 예측 상자 개수만으로 정확도를 보고하지 않는다. 오류 발생 시 실습 단계, 버전, 데이터 폴더 구조와 오류 전문을 기록하고 원인을 확인한다.

## 11. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| HIL 구조와 목표 하드웨어 검증 | PC 두 대는 연결 흐름을 확인한다. 실제 Jetson 자원 특성은 별도 검증이 필요하다. |
| SDG와 도메인 무작위화 | SDG는 데이터 생성 전체 과정이고 무작위화는 다양한 조건을 만드는 방법이다. |
| 학습과 미세조정 | 미세조정은 기존 모델에서 출발해 특정 과제로 가중치를 맞춘다. |
| Precision과 Recall | 틀린 검출을 줄이는 것과 실제 대상을 놓치지 않는 것은 서로 다른 질문이다. |
| 합성 mAP와 실물 정확도 | 해당 검증 데이터의 점수는 현실 성능을 보장하지 않는다. |
| 방해물과 대상 객체 | 비슷하지만 목표 클래스가 아닌 객체를 보여 주는 것이 중요하다. |

## 12. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| HIL | 실제 목표 계산 장치와 시뮬레이션 환경을 함께 시험하는 방식이다. |
| Diagnostics | 로봇 소프트웨어 및 장치 상태를 확인하는 진단 메시지다. |
| SDG | 가상 환경에서 AI 모델용 이미지와 정답 정보를 생성하는 기술이다. |
| Replicator | Isaac Sim에서 랜덤화와 센서 출력·정답 기록을 자동화하는 도구다. |
| Semantic Label | 장면 요소가 어떤 종류의 객체인지 표시하는 의미 정보다. |
| Distractor | 목표 객체와 혼동할 수 있는 비대상 객체다. |
| Bounding Box | 영상에서 객체 영역을 표현하는 사각형이다. |
| Fine-tuning | 학습된 모델을 새 과제의 데이터로 추가 학습하는 방식이다. |
| Train / Val | 모델 업데이트에 사용하는 데이터와 평가를 위한 분리된 데이터다. |
| IoU | 예측·정답 영역의 교집합/합집합 비율이다. |
| Precision / Recall | 검출 결과 중 맞은 비율 / 실제 대상 중 찾아낸 비율이다. |
| mAP | 객체 검출 성능을 종합하는 평균 정밀도 지표다. |
| Domain Gap | 학습 환경과 실제 사용 환경의 차이다. |

### 스스로 점검하기

<details>
<summary>PC 두 대를 이용한 HIL이 실제 Jetson의 성능 검증과 같지 않은 이유는?</summary>

연산을 분리하고 네트워크를 연결한 구조는 경험할 수 있지만 GPU 성능, 전력, 열, 메모리 특성이 다르기 때문이다.

</details>

<details>
<summary>합성 데이터를 생성할 때 창고에 팔레트잭 이외의 물체를 넣는 이유는?</summary>

실제 환경의 비대상 물체를 보고 그 물체가 팔레트잭이 아님을 학습할 수 있게 하기 위해서다.

</details>

<details>
<summary>정답 라벨 없이 실제 사진에서 111개 박스가 나왔다면 정확도라고 할 수 있는가?</summary>

아니다. 예측 박스 개수이며 정답 상자와 비교할 수 없으므로 정확도나 mAP로 해석할 수 없다.

</details>

<details>
<summary>600장 모델의 검증 점수가 높아진 이유를 방해물 추가 하나로 확정할 수 있는가?</summary>

아니다. 데이터 수와 장면 조건이 동시에 바뀌었다. 원인을 분리하려면 같은 조건의 추가 대조 실험이 필요하다.

</details>

<details>
<summary>합성 이미지에서 mAP가 높지만 실제 사진에서 선반을 팔레트잭으로 오탐한다면 무엇을 살피는가?</summary>

실제 창고의 가림, 포장재, 선반 형상 및 복잡한 배경이 합성 학습 데이터에 충분히 포함되었는지 확인한다.

</details>

<details>
<summary>학습이 완료된 모델을 실제 로봇에 넣기 전에 추가로 무엇을 확인하는가?</summary>

실제 환경에 대한 인식 평가와 목표 하드웨어의 처리율·지연·자원 사용을 HIL 및 안전한 실물 시험으로 별도 확인한다.

</details>

## 13. 다음 글

다음 글에서는 GPU 애플리케이션을 별도의 서버에서 실행하고 브라우저로 장면을 확인·조작하는 Omniverse Kit App Streaming의 구조를 다룬다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편)</summary>

1. [자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어](https://www.sssrobotics.com/archive/autonomous-robotics-foundations/)
2. [Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2](https://www.sssrobotics.com/archive/isaac-sim-first-mobile-robot/)
3. [URDF 로봇 모델을 Isaac Sim에 불러오고 센서 연결하기](https://www.sssrobotics.com/archive/urdf-robot-import-sensors/)
4. [OpenUSD 로봇 에셋 구조와 로봇팔·그리퍼 조립](https://www.sssrobotics.com/archive/openusd-robot-asset-assembly/)
5. [ROS 2 로봇 제어와 SIL·HIL: 시뮬레이션에서 실제 컴퓨터까지](https://www.sssrobotics.com/archive/ros2-sil-hil-robot-control/)

</details>

<details>
<summary>파트 2. 영상 인식과 스트리밍 (6~8편) · 지금 읽는 글</summary>

6. [Isaac ROS 영상 분할: 재생 데이터에서 시뮬레이션 카메라까지](https://www.sssrobotics.com/archive/isaac-ros-segmentation-sil/)
7. HIL과 합성 데이터: 시뮬레이션 인식을 현실에 맞추기 (이 글)
8. [Omniverse Kit 앱과 WebRTC 스트리밍: 브라우저에서 GPU 시뮬레이션 다루기](https://www.sssrobotics.com/archive/kit-app-streaming-container/)

</details>

<details>
<summary>파트 3. 강화학습과 Sim-to-Real (9~12편)</summary>

9. [Physical AI와 Isaac Lab: 로봇이 배우는 가상 환경 만들기](https://www.sssrobotics.com/archive/physical-ai-isaac-lab-environments/)
10. [로봇 강화학습 과제와 보행 정책: 관찰·행동·보상에서 재생까지](https://www.sssrobotics.com/archive/robot-learning-gait-policies/)
11. [회전 역진자 강화학습: 관찰·행동·에너지 보상과 정책 검증](https://www.sssrobotics.com/archive/rotary-pendulum-reward-policy/)
12. [Reality Gap: 시스템 식별과 도메인 랜덤화, Sim-to-Real 검증](https://www.sssrobotics.com/archive/reality-gap-system-identification-sim-to-real/)

</details>

<details>
<summary>파트 4. 자율주행과 로봇팔 (13~16편)</summary>

13. [Isaac Sim·ROS 2·LiDAR·차동 구동: 두 로봇을 한 장면에서 연결하기](https://www.sssrobotics.com/archive/isaac-sim-ros2-lidar-differential-drive/)
14. [Nav2 다중 로봇 주행과 자동 검증: 지도에서 목표 도달까지](https://www.sssrobotics.com/archive/nav2-multi-robot-automated-validation/)
15. [GPU 가속 인식과 Pick & Place: 물체 검출에서 로봇팔 동작까지](https://www.sssrobotics.com/archive/gpu-perception-pick-place/)
16. [PL-2M 관절 제어와 Reach 강화학습: 에셋부터 목표 도달까지](https://www.sssrobotics.com/archive/pl2m-joint-control-reach-rl/)

</details>

<details>
<summary>파트 5. 디지털 트윈과 작업 통합 (17~22편)</summary>

17. [OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/)
18. [이동·도킹·컵 인식·집기 통합: 로봇 미션을 단계별로 연결하기](https://www.sssrobotics.com/archive/mobile-dock-cup-pick-integration/)
19. [MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)
20. [Kit 앱으로 창고 디지털 트윈 만들기: USD·물리·미션 통합](https://www.sssrobotics.com/archive/kit-warehouse-digital-twin/)
21. [USD Explorer로 창고를 직접 재고 떨어뜨려 보기: 측정·단면·물리 실험](https://www.sssrobotics.com/archive/warehouse-measure-section-physics-experiments/)
22. [Kit 익스텐션으로 창고 배치 도구 만들기: 쌓고, 떨어뜨리고, 길 검사하기](https://www.sssrobotics.com/archive/kit-extension-warehouse-layout-tools/)

</details>

<details>
<summary>파트 6. 합성 데이터와 로봇 AI 평가 (23~25편)</summary>

23. [합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수](https://www.sssrobotics.com/archive/synthetic-dataset-quality-check-seed-leakage/)
24. [Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)
25. [로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)

</details>

## References

- [NVIDIA DLI — Deploying Isaac ROS on Jetson](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/leveraging-ros-2-and-hil-in-isaac-sim/04-deploying-isaac-ros-on-jetson.html)
- [NVIDIA DLI — Synthetic Data Generation for Perception Model Training](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/synthetic-data-generation-for-perception-model-training-in-isaac-sim/index.html)
- [NVIDIA DLI — What Is Synthetic Data Generation?](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/synthetic-data-generation-for-perception-model-training-in-isaac-sim/02-what-is-synthetic-data-generation.html)
- [NVIDIA DLI — Generating a Synthetic Dataset Using a Replicator](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/synthetic-data-generation-for-perception-model-training-in-isaac-sim/04-generating-a-synthetic-dataset-using-a-replicator.html)
- [NVIDIA DLI — Fine-Tuning and Validating an AI Perception Model](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/synthetic-data-generation-for-perception-model-training-in-isaac-sim/05-fine-tuning-and-validating-an-ai-perception-model.html)
- [NVIDIA — Synthetic Data Generation Training Workflow 공개 저장소](https://github.com/NVIDIA-AI-IOT/synthetic_data_generation_training_workflow)
