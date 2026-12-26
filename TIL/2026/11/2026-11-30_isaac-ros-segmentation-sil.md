<!-- notion-to-github-managed -->
<!-- notion-page-id: 435d9e129df781f281e9e3f7d6662238 -->

# Isaac ROS 영상 분할: 재생 데이터에서 시뮬레이션 카메라까지

> - **날짜 :** 2026-11-30
> - **내용 :** 카메라 영상에서 픽셀 단위로 물체 영역을 찾는 영상 분할을 이해하고, Isaac ROS 추론 파이프라인을 녹화 데이터와 Isaac Sim 카메라에 차례로 연결하는 SIL 흐름을 정리한다.

학습일: 2026-11-30

---

## 요약

- 영상 분할은 사진 속 사람의 위치를 사각형 하나로 표현하는 대신, 사람에 해당하는 픽셀을 하나씩 구분하는 기술이다.
- Isaac ROS는 카메라 영상을 신경망에 맞는 입력으로 변환하고, GPU에서 추론하고, 그 결과를 ROS 2 메시지로 내보내는 파이프라인을 구성한다.
- 동일한 인식 소프트웨어를 먼저 녹화 데이터(rosbag)로 시험한 다음 Isaac Sim의 가상 카메라로 연결하면, 소프트웨어 오류와 시뮬레이션 연결 문제를 나누어 찾을 수 있다.
- 분할 마스크를 수치로 읽어 로봇의 판단에 연결할 수 있다. 단, 픽셀 비율의 의미와 메시지의 시간 기준을 정확하게 이해해야 한다.

**English summary:** This note explains semantic image segmentation using PeopleSemSegNet and Isaac ROS. It covers GPU-based preprocessing and TensorRT inference, ROS 2 image transport, rosbag validation, a live Isaac Sim camera in software-in-the-loop testing, and the interpretation of raw masks and simulation timestamps.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

5일차에는 ROS 2로 속도 명령을 보냈다. 이번에는 로봇의 눈에서 들어오는 정보를 판단에 사용할 수 있는 형태로 바꾼다. 1~4절에서 AI 모델과 실행 환경의 원리를 이해하고, 5~7절에서 녹화 영상과 가상 카메라를 차례로 연결한다. 8~9절에서는 인식 결과를 숫자로 만들고 시간과 성능을 해석한다. 10절에는 다시 실습할 때 필요한 순서를 모았다.

## 1. 카메라가 사람을 찍었다고 로봇이 사람을 아는 것은 아니다

창고를 주행하는 이동로봇 앞에 작업자가 있다고 가정한다. 카메라는 사람이 입고 있는 옷, 상자, 바닥과 조명을 수많은 색 숫자로 기록한다. 그 데이터에는 어느 부분이 사람인지 적혀 있지 않다. 따라서 로봇이 사람 주변에서 속도를 조절하려면 영상의 색과 형태를 해석하는 인식(Perception) 기능이 필요하다.

로봇의 인식은 카메라에만 국한되지 않는다. 라이다의 거리점, 깊이 영상, 관절 센서도 주변 상황을 이해하는 데 쓰인다. 오늘은 RGB 카메라 한 대의 영상에 집중한다. 영상에서 사람을 찾는 방법은 크게 분류, 검출, 분할로 나눌 수 있다.

| 방법 | 입력에 대한 답 | 로봇에서 활용할 수 있는 정보 |
|---|---|---|
| 분류(Classification) | 사진 전체에 사람 있음 | 사람의 존재 가능성 |
| 검출(Detection) | 사람의 위치를 둘러싼 사각형 | 대략적인 위치, 객체별 후보 |
| 의미론적 분할(Semantic Segmentation) | 모든 픽셀에 종류 번호 지정 | 사람과 배경의 정확한 영역 |
| 인스턴스 분할(Instance Segmentation) | 같은 종류라도 각 객체를 개별 표시 | 사람 A와 B의 영역 구분 |

예를 들어 10×10 픽셀의 작은 영상에서 12픽셀이 사람으로 분할되었다면 사람의 면적 비율은 12%다. 이 값은 사람이 영상에서 얼마나 크게 보이는지 알려 준다. 사람 수나 거리, 실제 면적을 바로 알려 주지는 않는다. 위치와 깊이 센서 정보가 더해져야 로봇과 사람 사이 거리를 판단할 수 있다.

## 2. PeopleSemSegNet은 사람과 배경을 구분하는 모델이다

이번 수업의 모델은 NVIDIA가 미리 학습한 PeopleSemSegNet이다. 사람과 배경을 분리하도록 훈련된 의미론적 분할 모델이며, U-Net 계열의 구조를 이용한다. 신경망을 직접 학습시키는 수업은 아니다. 이미 학습된 모델을 로봇의 카메라 파이프라인에 넣어 실행하는 추론(Inference) 단계에 초점이 있다.

![영상의 픽셀마다 사람인지 배경인지 이름표를 붙인다.](https://www.sssrobotics.com/images/articles/isaac-ros-segmentation-sil/diagram-mask.svg)

*영상의 픽셀마다 사람인지 배경인지 이름표를 붙인다.*

U-Net 형태의 모델은 입력 영상에서 주변 관계와 특징을 추출한 다음, 위치별 결과를 다시 영상과 같은 격자 형태로 복원하는 인코더·디코더 구조를 사용한다. 사람의 경계처럼 작은 위치 정보와 몸 전체처럼 넓은 범위의 특징이 모두 필요한 까닭이다. 모델의 내부 신경망 구조를 알아야만 실습할 수 있는 것은 아니지만, 입력으로 이미지, 출력으로 픽셀별 분류 결과가 나오는 이유는 이해해야 한다.

```mermaid
flowchart LR
    A["RGB 영상"] --> B["신경망 특징 추출"]
    B --> C["픽셀별 클래스 추정"]
    C --> D["사람·배경 마스크"]
```

사람을 1, 배경을 0으로 표현하는 모델의 출력을 생각해 보자. 사람의 팔과 다리 사이에 보이는 바닥은 배경이고, 사람의 옷은 일반적으로 사람의 일부로 판단한다. 화면에서 두 사람이 서로 겹치면 한 영역처럼 연결된 마스크가 나올 수 있다. 의미론적 분할은 같은 사람 클래스에 속하는 픽셀을 구분할 뿐, 각 사람을 별도의 ID로 추적하는 일을 반드시 수행하지는 않는다.

동일한 모델이라도 밝기, 카메라 각도, 피사체 크기, 가림에 따라 결과가 달라질 수 있다. 모델이 내놓은 결과는 추정값이다. 인식 결과 하나를 이용해 실제 로봇의 안전 여부를 확정하지 않는다.

## 3. Isaac ROS 영상 처리 파이프라인은 역할을 나누어 연결한다

ROS 2에서 하나의 프로그램이 영상의 모든 일을 처리할 수도 있지만, 여러 처리 기능을 노드로 나누면 입력 센서나 모델이 바뀌어도 나머지 기능을 재사용하기 쉽다. Isaac ROS는 NVIDIA 하드웨어를 활용하는 ROS 2 패키지를 제공하며, 이번에는 UNet 기반 영상 분할 예제를 사용한다.

```mermaid
flowchart TD
    A["카메라 또는 rosbag"] --> B["인코더: 크기·색·텐서 변환"]
    B --> C["TensorRT 신경망 추론"]
    C --> D["디코더: 픽셀 클래스 복원"]
    D --> E["Raw mask: 숫자"]
    D --> F["Colored mask: 시각화"]
    E --> G["후속 판단 노드"]
```

카메라 영상은 일반적으로 높이·너비·색 채널로 구성된다. AI 모델은 학습할 때 약속한 해상도, 색 채널 순서와 값의 범위, 텐서 배열 순서로 입력을 받아야 한다. 이 형식을 맞추는 과정이 전처리(Preprocessing)다. 전처리가 빠지거나 잘못되면 모델이 실행되지 않거나, 실행되더라도 엉뚱한 결과가 나올 수 있다.

추론 단계에서 신경망은 입력 텐서로부터 각 픽셀의 클래스 후보를 계산한다. 후처리는 그 결과를 클래스 번호의 격자로 바꾸거나 사람이 눈으로 확인할 색상을 지정한다. 여기서 파이프라인의 인코더·디코더는 모델 내부의 인코더·디코더와 이름이 비슷하지만, ROS 2 노드의 전처리·후처리 역할을 가리키는 문맥이라는 점을 구분한다.

| 파이프라인 단계 | 확인할 데이터 | 문제가 생겼을 때의 관찰 |
|---|---|---|
| 입력 | 이미지 크기, 인코딩, 타임스탬프 | 토픽에 영상이 없음 |
| 전처리 | 모델에 맞춘 텐서 형태 | 모양·색 채널 불일치 |
| 추론 | 모델 엔진과 GPU 실행 상태 | 엔진 로딩·바인딩 오류 |
| 후처리 | 클래스별 픽셀 배열 | 마스크가 비거나 잘못 표시 |
| 후속 노드 | 클래스 번호, 데이터 시각 | 수치·시간 해석 오류 |

## 4. GPU 가속은 연산과 데이터 이동을 함께 고려한다

1920×1200 해상도의 RGB8 영상은 픽셀당 3바이트로 단순 계산하면 약 6.9MB다. 초당 20프레임을 그대로 전달하면 이미지 데이터만 초당 약 138MB에 이른다. 메시지 부가 정보나 내부 변환은 여기에 추가될 수 있다. 영상 처리 단계마다 CPU와 GPU 메모리 사이를 오가면 모델 자체가 빨라도 전체 시스템이 느려질 수 있다.

수업에서 사용한 Isaac ROS 4.0의 NITROS는 지원되는 노드와 데이터 형식 사이의 GPU 친화적 전달을 가능하게 한다. 인코더에서 추론, 디코더로 연결될 때 불필요한 복사를 줄이는 데 목적이 있다. 일반 ROS 2 도구는 호환되는 영상 메시지를 구독해 결과를 확인한다. 최신 릴리스에서는 NITROS 관련 API와 전송 방식이 바뀔 수 있으므로 이 설명은 수업 당시 구조를 기준으로 읽는다.

TensorRT는 학습된 모델을 NVIDIA GPU에서 효율적으로 추론하도록 최적화한다. 교실에서는 ONNX 모델에서 GPU 환경에 맞는 TensorRT 엔진을 만들었다. ONNX는 신경망 구조와 가중치를 교환하는 모델 형식이고, 엔진은 실행 하드웨어에서 사용할 최적화된 형태다. 엔진을 다른 GPU나 다른 TensorRT 버전으로 옮길 때 그대로 실행할 수 있는지는 호환 조건을 확인해야 한다.

| 구분 | 맡는 역할 |
|---|---|
| ONNX | 학습된 신경망을 전달하는 데 사용하는 모델 형식 |
| TensorRT | GPU에서 효율적으로 추론하도록 엔진 생성·실행 |
| NITROS | 지원되는 ROS 2 처리 노드 사이 데이터 이동 최적화 |
| Isaac ROS | GPU 가속 인식 기능을 ROS 2 프로그램에 연결하는 패키지 |

## 5. 개발 컨테이너는 서로 다른 소프트웨어 환경을 분리한다

Isaac ROS, ROS 2, CUDA, TensorRT, Python 패키지는 지원 버전이 서로 맞아야 한다. 한 컴퓨터에 다양한 AI 학습 도구를 무작정 설치하면 한 프로젝트의 라이브러리 업데이트가 다른 프로젝트 실행을 깨뜨릴 수 있다. 컨테이너는 필요한 실행 환경을 이미지로 관리해 프로젝트별 의존성을 분리한다.

수업 당시에는 Ubuntu 24.04, ROS 2 Jazzy, Isaac ROS 4.0, Isaac Sim 5.1 환경을 이용했다. NVIDIA Container Toolkit은 컨테이너에서 호스트의 GPU를 사용할 수 있게 해 준다. 여기서 컨테이너는 별도의 물리 컴퓨터가 아니다. 호스트 GPU와 네트워크를 사용하며, 호스트와 연결한 작업 폴더에 모델과 녹화 데이터를 저장할 수 있다.

```mermaid
flowchart TD
    A["호스트 PC: GPU 드라이버·Docker"] --> B["Isaac ROS 개발 컨테이너"]
    B --> C["ROS 2·UNet·TensorRT"]
    A --> D["공유 작업 폴더"]
    D --> C
    A --> E["Isaac Sim"]
    E -->|"ROS 2 영상 토픽"| C
```

수업 환경에서는 개발 컨테이너를 시작하는 `isaac-ros activate`를 사용했다. 이미 실행 중인 컨테이너에 새 터미널을 붙여 다른 ROS 2 명령을 실행할 수 있었다. 임시 컨테이너를 종료하면 컨테이너 안에만 설치한 패키지가 사라질 수 있지만 공동 작업 폴더에 저장한 모델·데이터는 남는다. 이 차이를 알고 있어야 다시 실습할 때 같은 환경이 유지되는지 확인할 수 있다.

공식 과정의 이전 ROS 2 Humble 기반 예제와 수업의 Jazzy 기반 실행 절차는 설치 방식이 다르다. 설치 명령을 섞어 쓰기보다 현재 릴리스 문서에서 자신의 조합과 호환되는 경로를 선택한다.

## 6. rosbag으로 동일한 영상 입력을 반복 시험한다

녹화 데이터(rosbag)는 ROS 2에서 오가던 메시지를 저장해 나중에 다시 발행하는 기능이다. 실제 카메라를 준비하지 않아도 일정한 센서 입력을 줄 수 있으므로 인식 소프트웨어 자체를 먼저 시험하기 적합하다.

교육 실습에서는 세 가지 기능을 별도 터미널에서 진행했다. 첫 번째는 UNet 분할 파이프라인, 두 번째는 녹화 데이터 재생, 세 번째는 결과 뷰어다. 추론 노드가 먼저 시작되어도 입력 영상이 오기 전에는 출력 마스크가 새로 생성되지 않는다. 이것은 오류가 아니라 데이터를 기다리는 정상 상태일 수 있다.

| 기능 | 수업에서 확인한 토픽 | 의미 |
|---|---|---|
| 원본 영상 | `/image_rect` | 녹화된 카메라 영상 |
| 색 마스크 | `/unet/colored_segmentation_mask` | 사람을 색으로 표시한 영상 |
| 원시 마스크 | `/unet/raw_segmentation_mask` | 클래스 번호가 들어 있는 결과 |
| 겹쳐 보기 | `/segmentation_image_overlay` | 원본 위에 마스크를 중첩한 시각화 |

녹화 영상에는 길을 걷는 사람들이 등장한다. 멀리 있는 작은 사람과 여러 사람이 가까이 있는 경우의 마스크를 살피면, 모델이 사람과 배경을 어떻게 구분하는지 이해할 수 있다. 사람의 쇼핑백이 색칠되지 않는 예시는 모델의 클래스 정의와 인식 대상이 무엇인지 생각하게 한다. 영상이 보인다는 것만으로 모든 사람이 정확하게 분할됐다고 판단할 수는 없다.

ROS 2에서 자주 사용하는 확인 명령은 다음과 같다.

```bash
ros2 topic list
ros2 topic info /unet/raw_segmentation_mask
ros2 topic hz /unet/colored_segmentation_mask
```

토픽 이름은 자료에서 사용한 예제 기준이다. 공개 예제 버전이나 실행 설정에 따라 달라질 수 있으며, 실제 목록에서 이름을 확인한 후 사용한다.

## 7. 가상 카메라로 입력을 바꾸면 SIL 시험이 된다

rosbag은 입력 내용이 이미 정해져 있다. 사람이 더 가까이 오거나 화면에서 두 사람이 겹칠 때를 관찰하려면 다른 녹화를 구해야 한다. Isaac Sim에서는 동일한 창고 장면에서 사람의 위치나 로봇의 움직임을 바꾸며 카메라 입력을 만들 수 있다.

![왼쪽은 가상 창고의 카메라 영상, 오른쪽은 분할 모델이 사람만 빨갛게 표시한 결과다. 두 화면은 같은 순간이 아니다.](https://www.sssrobotics.com/images/articles/isaac-ros-segmentation-sil/image-01-cam.webp)

*왼쪽은 가상 창고의 카메라 영상, 오른쪽은 분할 모델이 사람만 빨갛게 표시한 결과다. 두 화면은 같은 순간이 아니다.*

수업의 공개 예제 장면은 창고와 작업자 두 명, 지게차, Nova Carter 로봇으로 구성되었다. 시뮬레이션을 재생하면 로봇의 카메라와 센서 토픽이 발행되고, 분할 노드는 `/front_stereo_camera/left/image_rect_color`에서 앞쪽 카메라 영상을 받는다. 녹화용 예제와는 입력 토픽과 전처리 설정이 다를 수 있지만 기본 분할 모델과 추론 엔진은 같은 목적에 사용한다.

```mermaid
flowchart LR
    A["녹화 영상"] --> C["같은 인식 모델"]
    B["Isaac Sim 가상 카메라"] --> C
    C --> D["사람 분할 결과"]
    D --> E["결과 비교·검증"]
```

강의 실험에서는 처음에 두 작업자가 겹쳐 하나의 사람 영역처럼 보였다. 작업자 하나를 옆으로 이동시키자 영상의 사람 위치와 함께 마스크 영역도 분리됐다. 시뮬레이션을 정지하면 새 카메라 프레임이 들어오지 않아 마스크도 갱신되지 않았다. 이 관찰은 시뮬레이터 장면에서 추론 결과까지 연결이 성립했음을 보여 준다.

녹화 예제에서 있던 overlay 출력이 시뮬레이션 예제에서는 나타나지 않은 기록도 있다. 이 경우 원본 영상과 마스크가 정상적으로 나오면 각각 확인한다. 입력 토픽·출력 토픽·시각화 경로를 분리해서 살피면 원인을 좁힐 수 있다.

## 8. 마스크를 로봇의 판단에 사용할 숫자로 바꾼다

화면을 눈으로 보는 것은 개발자에게 유용하지만, 로봇이 스스로 판단하려면 프로그램이 읽을 수 있는 숫자가 필요하다. 원시 마스크에는 픽셀마다 0(배경) 또는 1(사람) 같은 클래스 값이 들어 있다. 사람 클래스의 픽셀 수를 전체 픽셀 수로 나누면 영상에서 사람이 차지하는 비율을 계산할 수 있다.

예를 들어 전체 10,000픽셀 중 500픽셀이 사람이라면 사람 면적 비율은 5%다. 이 계산은 모델이 사람이라고 판단한 면적을 표시할 뿐이다. 가까운 사람 한 명과 멀리 있는 사람 여러 명을 구분하는 값은 아니다. 사람이 화면 중앙에 있는지, 깊이가 얼마인지, 연속 프레임에서 어떻게 이동하는지 함께 살펴야 거리와 위험성을 판단할 수 있다.

| 사용하는 결과 | 할 수 있는 일 |
|---|---|
| 컬러 마스크 | 개발자가 분할 결과를 시각적으로 점검 |
| 원시 마스크 | 클래스별 픽셀 수, 비율, 영역 위치 계산 |
| 깊이 및 거리 센서 | 카메라에서 물체까지 거리 추정에 활용 |
| 시간에 따른 관측 | 영역의 변화와 지속 여부 판단 |

교육 자료에서는 사람 비율을 기준으로 `SLOW` 또는 `GO` 같은 시험용 상태 메시지를 만들어 보는 확장 과제를 제안했다. 이 같은 규칙은 분할 결과와 ROS 2 후속 노드를 이어 보는 학습 예제다. 실제 사람과 함께 움직이는 로봇의 안전 제어로 바로 쓰려면 별도의 거리 확인, 센서 오류 대응과 안전 정지 체계가 필요하다.

## 9. 처리 속도와 지연은 다른 지표이며 시계가 맞아야 한다

초당 출력 메시지 수(Hz)는 얼마나 자주 결과가 나오는지 나타낸다. 지연(Latency)은 카메라가 프레임을 만든 시점부터 결과가 사용 가능한 시점까지 얼마나 시간이 걸렸는지 나타낸다. 초당 결과가 많이 나와도 오래된 프레임이 쌓여 있다면 로봇은 현재 상황보다 늦은 정보를 사용하게 된다.

![결과가 같은 간격으로 나와도 줄이 쌓이면 오래된 장면의 결과를 받게 된다.](https://www.sssrobotics.com/images/articles/isaac-ros-segmentation-sil/diagram-latency.svg)

*결과가 같은 간격으로 나와도 줄이 쌓이면 오래된 장면의 결과를 받게 된다.*

ROS 2 이미지의 헤더 시간표시에는 센서 메시지가 만들어진 시각을 담을 수 있다. 결과 이미지가 원래 입력 시간표시를 유지한다면, 같은 시간 기준으로 현재 시각과 뺄셈해 지연의 근사값을 얻는다. Isaac Sim에는 물리 시뮬레이션의 진행 시간을 나타내는 시계가 있다. 일시 정지하거나 계산이 느려지면 실제 시간과 진행 시간이 달라진다.

| 상황 | 카메라 메시지 시각 | 노드에서 이용할 시각 |
|---|---|---|
| 실제 카메라 | 장치와 동기화된 실제 시간 | 같은 기준의 실제 시간 |
| Isaac Sim | 시뮬레이션 시간 | `/clock`을 따르는 ROS 2 시간 |
| rosbag | 녹화 당시 메시지 시각 | 올바르게 재생된 시간 기준 |

`use_sim_time=true`인 ROS 2 노드는 `/clock`을 따라갈 수 있다. rosbag의 옛 시간 표시와 현재 PC의 시간을 빼면 녹화 후 지난 시간이 섞여 비정상적으로 큰 지연값이 나온다. 재생 시계를 사용하는 방법은 `ros2 bag play --clock` 등으로 제공되지만, 기록 시각과 원본 헤더의 관계까지 확인해야 한다. 물리적인 메시지 전송 지연을 엄밀히 측정하려면 시뮬레이션 시간 차이와 실제 시간 성능 측정을 별도로 해야 한다.

수업의 시연 환경에서는 마스크 출력을 약 17~20Hz, 시뮬레이션 시간 기준 지연을 약 67ms로 관찰했다. 이는 강사 환경의 특정 장면·GPU·설정에서 기록된 값이다. 같은 녹화 데이터에서 일반 모델과 경량 ShuffleSeg 모델의 마스크 비율이 각각 22.3%, 21.0%로 관찰되었지만, 이 비율만으로 어느 모델의 정확도가 높은지 판단할 수는 없다. 정답 마스크와 별도 평가가 있어야 한다. 경량 모델을 가상 카메라에 연결하는 확장 조합은 원자료에서 확인 완료되지 않았다.

## 10. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["호환 GPU·ROS 2·Isaac ROS 환경"] --> B["공개 모델·rosbag 준비"]
    B --> C["TensorRT 엔진 생성"]
    C --> D["녹화 영상으로 추론 확인"]
    D --> E["원본·마스크·실제 토픽 비교"]
    E --> F["Isaac Sim 카메라로 입력 전환"]
    F --> G["작업자 이동·정지 시험"]
    G --> H["원시 마스크 비율·시간 기록"]
```

### 필요 환경

- 수업 기준: Ubuntu 24.04, ROS 2 Jazzy, Isaac Sim 5.1, Isaac ROS 4.0, NVIDIA GPU, Docker와 NVIDIA Container Toolkit.
- 재실습 시에는 공식 설치 문서에서 같은 릴리스끼리 호환되는지 확인한다. ONNX 모델과 TensorRT 엔진을 임의의 다른 버전으로 섞지 않는다.
- 공개 Isaac ROS 영상 분할 예제와 해당 예제의 모델·rosbag, Isaac Sim의 ROS 2 카메라 샘플 장면을 사용한다.

| 단계 | 목적 · 핵심 작업 | ✅ 성공 기준 |
|---|---|---|
| 1 | GPU 컨테이너 실행 환경 준비. `docker run --rm --gpus all ubuntu nvidia-smi`와 해당 릴리스 설치 문서 확인 | 컨테이너 안에서 GPU 정보 확인 |
| 2 | 공식 영상 분할 패키지·모델·녹화 데이터 준비, GPU용 엔진 생성 | 엔진 로딩 완료, 추론 노드 시작 |
| 3 | 추론 노드를 실행한 후 `ros2 bag play`로 녹화 영상 재생 | 입력 토픽과 마스크 토픽에 영상 발행 |
| 4 | `ros2 topic list`, `rqt_image_view`로 원본과 분할 결과 확인 | 사람 영역의 마스크와 카메라 영상 비교 가능 |
| 5 | 녹화 재생을 종료하고 Isaac Sim 공개 카메라 예제를 실행, 추론 입력 변경 | 가상 장면 변화에 따라 마스크 갱신 |
| 6 | 원시 마스크를 구독해 클래스 비율과 타임스탬프 확인 | 숫자로 결과를 설명하고 두 시계 기준을 구분 |
| 7 | 경량 모델과 입력 조건을 바꾸어 비교 | 측정 조건과 실패 사례를 함께 기록 |

⚠️ 같은 녹화 영상 발행자와 가상 카메라가 동시에 입력을 공급하면 결과를 해석하기 어렵다. 한 시험에서는 입력 소스를 하나로 정하고, 토픽 형식·해상도·모델 설정을 확인한다.

**실습 점검 항목 / 확인할 점 / 결과 예시**

| 실습 점검 항목 | 확인할 점 | 결과 예시 |
|---|---|---|
| 사용 중인 릴리스에 맞는 공식 UNet 예제의 모델 준비·실행 명령을 확인한다. | 모델 입력 이름, 엔진 호환성 | 녹화 영상에서 사람 마스크 출력 |
| ROS 2 카메라 토픽을 분할 노드에 연결한다. | 실제 토픽명, QoS, ROS_DOMAIN_ID | 작업자 이동에 따라 마스크 변화 |
| raw mask를 구독해 사람 비율을 발행하는 새 노드를 작성한다. | 메시지 인코딩, 클래스 번호, stride | 사람 영역 비율을 수치로 표시 |
| `/clock`과 헤더 stamp를 기준으로 지연을 구분해 측정한다. | 시간 기준과 단위 | 시뮬레이션 시간 지연과 wall time 처리량을 나누어 기록 |

오류 발생 시 현재 단계, OS·GPU·ROS 2·Isaac ROS·Isaac Sim 버전, 입력·출력 토픽 이름과 에러 메시지 전문을 기록하고 원인을 확인한다.

## 11. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 의미론적 분할과 인스턴스 분할 | 클래스 영역과 개별 객체 ID는 다르다. |
| 모델 내부 인코더와 ROS 전처리 노드 | 신경망 구조와 입력 변환 기능은 서로 다른 계층이다. |
| ONNX와 TensorRT 엔진 | 모델 교환 형식과 최적화된 실행 형태다. |
| 색 마스크와 raw mask | 보기 위한 색상과 계산할 클래스 번호를 구분한다. |
| Hz와 지연 | 결과 빈도와 결과가 나오기까지의 시간이다. |
| rosbag과 SIL | 고정 입력 재생과 변경 가능한 가상 환경 연결이다. |
| 사람 면적 비율과 거리 | 화면의 픽셀 비중을 물리적 거리로 직접 해석할 수 없다. |

## 12. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Perception | 센서 데이터에서 의미 있는 환경 정보를 추정하는 기능이다. |
| Semantic Segmentation | 영상의 모든 픽셀을 클래스로 분류하는 방법이다. |
| PeopleSemSegNet | 사람과 배경을 분할하는 NVIDIA 사전 학습 모델이다. |
| U-Net | 영상의 공간 정보를 추출하고 복원하는 분할 신경망 구조 계열이다. |
| Tensor | 모델이 입력과 출력을 표현하는 수치 배열이다. |
| ONNX | 학습 모델을 교환할 수 있는 형식이다. |
| TensorRT | NVIDIA GPU용 추론 최적화·실행 기술이다. |
| NITROS | 해당 Isaac ROS 버전에서 GPU 친화적 데이터 전달에 사용한 기술이다. |
| rosbag | ROS 2 메시지를 기록하고 재생하는 기능이다. |
| Mask | 픽셀 위치별 클래스 결과를 나타내는 배열이다. |
| SIL | 가상 센서·로봇을 이용한 소프트웨어 시험 방식이다. |
| `/clock` | 시뮬레이션 또는 재생 시간 정보를 전달하는 ROS 2 토픽이다. |
| Latency | 입력 시점부터 출력 사용까지 걸리는 시간이다. |

### 스스로 점검하기

<details>
<summary>두 사람이 겹쳐 마스크가 하나로 연결되었을 때 사람 수를 바로 알 수 없는 까닭은 무엇인가?</summary>

의미론적 분할은 각 사람의 ID가 아니라 픽셀의 클래스만 예측한다. 같은 사람 클래스가 연결되어 나타날 수 있다.

</details>

<details>
<summary>rosbag을 먼저 실행하는 이유는 무엇인가?</summary>

동일 입력을 반복해 분할 모델과 ROS 2 파이프라인을 확인하고 시뮬레이션 연결에서 생긴 문제와 분리할 수 있기 때문이다.

</details>

<details>
<summary>ONNX 파일과 TensorRT 엔진을 구분해야 하는 이유는 무엇인가?</summary>

엔진은 GPU 및 TensorRT 설정에 맞춰 최적화된 실행 형태이므로 다른 실행 환경에서 호환되지 않을 수 있다.

</details>

<details>
<summary>녹화된 카메라 메시지를 현재 실제 PC 시각과 빼면 왜 이상한 지연값이 나오는가?</summary>

녹화된 과거 시각과 현재 시각이 섞이기 때문이다. 저장 시간표시와 재생 시간의 기준을 맞춰야 한다.

</details>

<details>
<summary>가상 카메라를 정지했는데 마스크도 더 이상 갱신되지 않는다면 무엇을 확인한 것인가?</summary>

새로운 카메라 프레임이 없이 결과가 만들어지지 않는 데이터 의존성을 확인한 것이다. 이는 카메라에서 인식 노드로 이어지는 흐름을 검증하는 한 방법이다.

</details>

<details>
<summary>사람 마스크 비율이 두 배가 되면 거리가 절반이 되었다고 볼 수 있는가?</summary>

볼 수 없다. 자세, 사람 수, 가림, 렌즈, 위치의 영향도 있기 때문이다. 실제 거리 판단에는 깊이 센서 또는 보정 정보가 필요하다.

</details>

## 13. 다음 글

다음 글에서는 동일한 인식 파이프라인을 별도의 컴퓨터에 옮겨 HIL의 통신과 자원 사용을 확인하고, 시뮬레이터에서 새로운 인식 모델의 학습 데이터를 만드는 방법을 살핀다.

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

6. Isaac ROS 영상 분할: 재생 데이터에서 시뮬레이션 카메라까지 (이 글)
7. [HIL과 합성 데이터: 시뮬레이션 인식을 현실에 맞추기](https://www.sssrobotics.com/archive/hil-sdg-domain-gap/)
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

- [NVIDIA DLI — Foundations of Image Segmentation, ROS 2, and Isaac ROS](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/05-foundations-of-image-segmentation-ros-2-and-isaac-ros.html)
- [NVIDIA DLI — Image Segmentation Without Simulation](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/06-image-segmentation-without-simulation.html)
- [NVIDIA DLI — Image Segmentation With Simulation](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/07-image-segmentation-with-sil.html)
- [NVIDIA Isaac ROS — 공식 문서 및 버전별 설치 안내](https://nvidia-isaac-ros.github.io/)
- [Isaac Sim — ROS 2 Tutorials](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/index.html)
