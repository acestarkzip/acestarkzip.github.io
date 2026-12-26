<!-- notion-to-github-managed -->
<!-- notion-page-id: 436d9e129df7816c8419ea125137a30e -->

# Omniverse Kit 앱과 WebRTC 스트리밍: 브라우저에서 GPU 시뮬레이션 다루기

> - **날짜 :** 2026-12-02
> - **내용 :** GPU에서 실행되는 Omniverse Kit 앱을 브라우저로 스트리밍하는 구조를 설명한다. WebRTC 화면·입력, 웹과 Kit 사이 사용자 메시지, 컨테이너 패키징과 클러스터 배포의 관계를 구분하고 수업 실험의 연결 실패도 함께 기록한다.

학습일: 2026-12-02

---

## 요약

- Omniverse Kit App Streaming은 GPU가 있는 컴퓨터에서 3D 앱을 실행하고, 다른 컴퓨터의 웹 브라우저에서 화면을 확인하고 조작하게 하는 구조다.
- Kit 앱과 스트리밍 앱 정의, 웹 클라이언트, WebRTC, 메시징 확장은 서로 다른 역할을 맡는다.
- 웹에서 선택한 Prim의 색을 바꾸고 시험용 온도 값에 따라 색상을 갱신하면, 디지털 트윈의 외부 데이터 연결 원리를 이해할 수 있다.
- 앱을 컨테이너 이미지로 구성하는 것과 브라우저까지 스트리밍을 성공시키는 것은 다르다. 교육 자료에서 확인한 미해결 문제와 Kubernetes 배포 개념까지 구분한다.

**English summary:** This note introduces Omniverse Kit application streaming, the USD Viewer template, WebRTC video and input, custom browser-to-Kit messages, and container-based deployment. It follows the local streaming workflow, material-color control, synthetic telemetry, and the conceptual lifecycle of streaming sessions in Kubernetes.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

앞서 시뮬레이션 장면을 만들고 로봇 카메라·인식 프로그램을 연결했다. 이번에는 3D 앱을 사용자에게 전달하는 방법을 학습한다. 1~3절에서 원격 GPU와 스트리밍의 관계를 이해한 뒤, 4~6절에서 USD Viewer와 앱 메시지의 흐름을 살펴본다. 7~9절은 데이터 시각화, 컨테이너, 클러스터 배포다. 10절에서는 5~8일차의 전체 개발 흐름을 연결한다.

## 1. 고성능 3D 화면을 웹에서 보려면 어디서 계산해야 하는가

Isaac Sim으로 창고나 공장의 디지털 트윈(Digital Twin)을 만들었다고 생각해 보자. 로봇 개발자는 GPU 워크스테이션에서 장면을 실행할 수 있지만, 현장 관리자나 협력사는 동일한 GPU와 시뮬레이션 소프트웨어를 갖추지 못했을 수 있다. 모든 사용자에게 큰 에셋과 3D 프로그램을 설치하게 한다면 배포와 업데이트에 부담이 생긴다.

스트리밍은 앱을 GPU 서버에서 실행하고, 계산이 끝난 화면을 브라우저에 보내는 방법이다. 사용자의 키보드·마우스 입력은 반대 방향으로 서버에 전송된다. 실제 3D 계산과 USD 장면 처리는 서버에서 진행된다. 브라우저는 받은 화면을 디코딩하고 표시하며, 사용자 입력과 별도의 앱 메시지를 전달한다.

```mermaid
flowchart LR
    A["GPU 서버: Kit 앱·USD 장면"] --> B["영상 렌더링·인코딩"]
    B --> C["웹 브라우저 화면"]
    C -->|"입력·요청"| A
```

이 방식은 사용자의 기기마다 무거운 3D 앱을 설치하는 부담을 줄일 수 있다. 그러나 GPU 서버의 자원, 네트워크의 대역폭·지연, 접속 세션을 함께 관리해야 한다. 브라우저가 인터넷에 연결되어 있다는 사실만으로 로봇 시뮬레이션을 항상 끊김 없이 조작할 수 있는 것은 아니다.

| 방식 | 연산이 일어나는 위치 | 사용자가 받는 것 |
|---|---|---|
| 로컬 실행 | 각 사용자의 컴퓨터 | 앱과 3D 장면을 직접 실행 |
| 브라우저 3D 렌더링 | 사용자 브라우저·GPU | 브라우저가 3D 데이터로 화면을 계산 |
| 원격 앱 스트리밍 | 원격 GPU 서버 | 압축된 영상과 앱 상호작용 |

## 2. Kit은 목적에 맞는 3D 애플리케이션을 구성하는 기반이다

Omniverse Kit SDK는 USD 장면과 여러 확장 기능을 조합해 앱을 구성하는 개발 기반이다. 이미 만든 USD 에셋을 특정 목적의 뷰어에서 보여 주거나, 장면을 편집하거나, 외부 데이터를 시각화하는 기능을 마련할 수 있다. Isaac Sim도 Kit 기반 앱의 한 예다. 모든 로봇용 시뮬레이터 기능이 필요한 것은 아니므로, 단순한 USD 뷰어를 만들 때는 가벼운 앱 템플릿에서 시작할 수 있다.

앱의 `.kit` 파일은 실행할 확장과 설정을 정의하는 구성 파일이다. 확장(Extension)은 특정 앱 기능을 담당하는 모듈이다. 뷰포트, UI 레이아웃, USD 장면 로딩, 메시지 처리를 나누면 필요한 기능을 수정하거나 다른 앱에 재사용하기 쉽다.

수업에서는 `kit-app-template`의 USD Viewer 유형을 이용했다. 데스크톱에서 실행할 기본 앱과 브라우저 스트리밍 기능이 활성화된 앱 구성을 생성하고, 장면 초기 설정과 메시지 처리 기능을 맡는 확장 두 종류를 살폈다.

| 구성 요소 | 하는 일 |
|---|---|
| 기본 `.kit` 앱 | 확장과 화면 설정으로 USD Viewer 기능 구성 |
| 스트리밍용 `.kit` 앱 | 기본 앱에 원격 영상 스트리밍 설정 추가 |
| Setup 확장 | 초기 앱 레이아웃과 장면 설정 |
| Messaging 확장 | 외부 클라이언트와 장면·선택·조작 이벤트 교환 |
| Web Viewer | 브라우저 화면과 사용자 인터페이스를 제공 |

USD Viewer와 Isaac Sim은 모두 USD 장면을 다룰 수 있지만, USD Viewer가 로봇 물리·센서·학습 기능을 모두 담고 있다는 뜻은 아니다. 앱의 목적에 맞춰 사용하려는 확장과 실행 환경을 구성한다.

## 3. WebRTC는 화면을 보내고 사용자 입력을 되돌려 받는다

일반 영상 파일은 한 방향으로 재생해도 충분하다. 원격 3D 앱은 사용자가 카메라를 회전시키거나 물체를 누르면 그 결과가 빠르게 화면에 돌아와야 한다. WebRTC는 음성·영상·데이터를 실시간 통신에 활용하는 기술로, Kit 앱 스트리밍에서 원격 화면을 브라우저로 전달하는 데 사용된다.

![브라우저의 조작이 서버로 가고, 서버가 새로 그린 화면이 영상으로 돌아온다.](https://www.sssrobotics.com/images/articles/kit-app-streaming-container/diagram-webrtc.svg)

*브라우저의 조작이 서버로 가고, 서버가 새로 그린 화면이 영상으로 돌아온다.*

스트림을 받기 위해서는 먼저 클라이언트와 서버가 연결할 세션의 조건을 알아야 한다. 이 과정의 신호 교환(Signaling)과 실제 영상 전송(Media Streaming)을 구분할 필요가 있다. 신호 연결이 되거나 서버 포트가 열려 있어도, 실제 영상 통신이 안정적으로 성립했다고 확정할 수는 없다. 이 구분은 뒤의 컨테이너 시험에서 다시 등장한다.

```mermaid
flowchart TD
    A["브라우저 웹 클라이언트"] -->|"세션 연결 요청"| B["Kit 스트리밍 서버"]
    B -->|"영상 전달"| A
    A -->|"마우스·키보드 입력"| B
    A -->|"앱 이벤트"| C["Kit 메시징 확장"]
    C --> B
    C -->|"결과·상태 이벤트"| A
```

WebRTC가 연결되면 화면과 입력이 오갈 수 있지만, 웹 버튼을 클릭해서 특정 USD Prim 속성을 바꾸는 동작은 앱에서 정한 별도의 메시지 처리 기능이 필요하다. 브라우저가 영상 프레임 자체만 보고 장면의 Prim 이름과 계층을 알아내는 것도 아니다. 앱이 의미 있는 장면 정보를 웹 클라이언트에 메시지로 제공해야 한다.

## 4. 먼저 USD Viewer를 로컬에서 만들고 실행한다

스트리밍을 시작하기 전에 앱 자체가 잘 작동하는지 확인해야 한다. 앱이 실행되지 않거나 USD가 올바르게 로딩되지 않는다면 웹 연결을 추가했을 때 원인이 복잡해진다. 그래서 수업은 템플릿 선택 → 빌드 → 기본 앱 실행 → 스트리밍 앱 실행 순으로 실습했다.

수업 당시 조합은 Kit App Template 107.3과 Web Viewer Sample 1.5.2였다. 저장소 버전은 서로 호환되는 조합으로 맞춰야 한다. 공식 문서의 최신 Kit SDK와 웹 클라이언트가 수업 버전과 다를 수 있으며, 예제 실행 파일과 옵션도 바뀔 수 있다. 과거 자료의 명령을 그대로 최신 환경에 섞지 않는다.

| 앱 준비 단계 | 목적 | 확인하는 부분 |
|---|---|---|
| Template | USD Viewer 타입과 확장 구성 만들기 | 기본 앱과 스트리밍 앱 정의가 생성되는가? |
| Build | 앱 실행에 필요한 SDK·확장·파일 구성 | 앱 실행 파일이 만들어지는가? |
| Desktop Launch | 브라우저 없이 앱 자체 확인 | 샘플 USD 장면과 뷰포트가 보이는가? |
| Streaming Launch | 창 없이 GPU에서 앱을 실행 | 스트리밍 앱이 연결을 받을 준비가 됐는가? |

수업에서는 샘플 USD 파일을 열어 구, 상자, 원뿔이 표시되는 장면을 사용했다. 기본 Viewer에 아무 USD도 지정하지 않고 실행하면 빈 공간이 나타날 수 있다. 빈 뷰포트와 앱 오류를 구분하려면 샘플 장면을 직접 열어 본다.

첫 빌드와 첫 실행은 필요한 확장 파일을 받고 GPU 셰이더를 준비하느라 오래 걸릴 수 있다. 이후 실행이 빨라지는 것은 애플리케이션 자체가 바뀌었다기보다 기존 캐시를 사용하기 때문일 수 있다. 실행 시간은 장비와 설치 상태에 따라 달라진다.

## 5. 웹 클라이언트가 장면을 열고 선택 상태를 동기화한다

Kit 앱은 영상 연결을 받을 준비를 하고, 웹 클라이언트는 사용자에게 브라우저 UI를 제공한다. 교육 실습은 웹 개발 서버를 별도 터미널에서 실행하고 같은 PC의 스트리밍 앱에 연결했다. 다른 네트워크의 GPU 서버를 대상으로 할 때는 접속 주소와 세션 설정이 달라진다.

![웹 뷰어에서 상자를 고르자 오른쪽 목록의 Cube가 함께 선택된 화면.](https://www.sssrobotics.com/images/articles/kit-app-streaming-container/image-01-s1.webp)

*웹 뷰어에서 상자를 고르자 오른쪽 목록의 Cube가 함께 선택된 화면.*

브라우저의 3D 뷰포트에서 물체를 클릭하면 오른쪽 Stage 목록에서 선택이 갱신되는 기능을 예로 들어 보자. 이 동작은 영상 스트림이 픽셀만 보냈다고 자동으로 되는 것이 아니다. Kit 앱에서 선택이 변경되었다는 이벤트와 Prim 경로를 웹에 보내기 때문에, 웹 UI가 해당 항목을 선택한 상태로 표시할 수 있다. 반대로 웹 목록에서 Prim을 선택하면 그 경로를 메시지로 보내 앱의 선택 상태를 갱신한다.

```mermaid
flowchart LR
    A["웹: USD 열기 요청"] --> B["Kit: Stage 열기"]
    B --> C["브라우저: Prim 목록 표시"]
    C -->|"Prim 선택 요청"| D["Kit: 뷰포트 선택"]
    D -->|"선택 변경 이벤트"| C
```

수업 예제에서는 공개 샘플의 `openStageRequest`, `getChildrenRequest`, `selectPrimsRequest`, `stageSelectionChanged` 같은 메시지 흐름을 관찰했다. 이름 자체를 외울 필요는 없다. 요청과 응답, 상태 변경을 구별하고 필요한 데이터를 약속하는 것이 핵심이다.

로컬 시험에서 다음을 직접 확인할 수 있었다. 브라우저에서 샘플 장면을 열고 화면을 회전·확대·이동했으며, 웹 Stage 목록과 3D 화면의 객체 선택이 서로 반영됐다. 이 기록은 해당 수업 환경에서 웹과 GPU 앱의 기본 연결이 이루어졌음을 보여 준다.

## 6. 커스텀 메시지로 선택한 물체의 재질을 바꾼다

웹페이지에 색상 선택 버튼을 추가하고 선택된 USD Prim을 지정한다. 버튼을 눌렀을 때 앱이 해야 할 일은 단순하다. 어떤 객체를 바꾸어야 하는지, 어떤 색을 적용할지 받아서 장면 속 재질의 속성을 수정한다. 웹 코드가 직접 GPU 서버의 USD 데이터에 접근하는 것이 아니라, Kit 확장이 요청을 해석하고 권한 있는 동작을 수행한다.

아래는 메시지 계약의 구조를 설명하는 예시다. 수업 원본 코드를 복사하지 않고 새로 구성한 개념 예시이며 실제 이벤트 이름과 속성은 구현에 맞추어 정한다.

```json
{
  "event_type": "setPrimColor",
  "payload": {
    "prim_path": "/World/ExampleObject",
    "color": [0.2, 0.8, 0.4]
  }
}
```

Event type은 어떤 동작인지 나타내고, payload는 동작에 필요한 데이터를 담는다. Kit의 메시지 버스에 해당 이벤트를 처리하는 핸들러(Handler)를 등록하면 지정된 이벤트가 도착할 때 실행될 수 있다. 핸들러는 Prim 경로와 RGB 값이 유효한지 확인하고, 성공·실패 결과를 별도의 응답 이벤트로 되돌려 준다.

```mermaid
flowchart TD
    A["웹 색상 버튼"] --> B["이벤트 이름·대상·RGB 전송"]
    B --> C["Kit 핸들러: 입력 확인"]
    C --> D["Prim에 연결된 Material 확인"]
    D --> E["적절한 색 속성 갱신"]
    E --> F["결과 메시지·렌더링 확인"]
```

### 왜 성공 응답이 왔는데 물체 색이 바뀌지 않았는가

USD에서 Prim과 재질(Material)은 다른 개념이다. Prim은 장면의 구성 요소다. 재질은 물체 표면이 빛에 따라 어떻게 보이는지 지정한다. 표면에는 단색뿐 아니라 이미지 텍스처, 금속성, 거칠기, 색조 같은 속성이 영향을 준다.

![기본 색만 바꾸면 단색 재질만 변하고, 재질에 맞는 속성까지 다루면 모두 변한다.](https://www.sssrobotics.com/images/articles/kit-app-streaming-container/diagram-material.svg)

*기본 색만 바꾸면 단색 재질만 변하고, 재질에 맞는 속성까지 다루면 모두 변한다.*

강의 기록에서는 구, 상자, 원뿔에 같은 색 변경 요청을 보냈을 때 앱 응답은 성공이었지만 구만 빨갛게 보였다. 단색 재질은 기본 색을 바꾸면 반영되었지만, 텍스처가 적용된 콘크리트 상자는 기본 색의 효과가 가려졌고 금속 재질은 같은 색 입력을 갖지 않았다. 이후 해당 재질에서 적용 가능한 색조(tint) 등의 속성을 함께 다루어 화면 변화가 나타났다.

이 실험이 보여 주는 것은 재질 유형을 확인하지 않고 하나의 색 입력 이름만 고정해 쓰면 일부 대상에서 기대한 화면 효과가 나오지 않을 수 있다는 사실이다. 메시지가 정상 수신된 것, 속성 수정 작업이 성공한 것, 실제 화면 변화가 생긴 것을 각각 확인해야 한다. 동일 재질을 여러 Prim이 공유하는 경우에는 재질 편집이 다른 물체에도 영향을 줄 수 있으므로 대상 범위를 살펴야 한다.

## 7. 센서 데이터를 디지털 트윈에 연결한다는 것은 무엇인가

디지털 트윈의 장면에서 모터나 장비의 상태를 색으로 표시한다고 가정한다. 차가운 장비는 파란색, 높은 온도의 장비는 붉은색으로 나타내면 현장 상태를 시각적으로 빠르게 이해할 수 있다. 그러나 색은 실제 센서의 값을 보기 좋게 표현하는 방법이지, 그 자체가 센서의 측정값은 아니다.

수업에서는 실제 외부 온도 장치를 연결하는 대신, 브라우저가 일정 시간마다 임의의 온도 값을 만들어 공의 색을 갱신했다. 값은 약 20~40°C를 중심으로 변하는 시험용 데이터였다. 이 실습은 외부 데이터가 장면의 상태 표현에 연결되는 통신 구조를 학습하기 위한 것이며 실제 물리적 온도를 계측한 실험은 아니다.

```mermaid
flowchart LR
    A["시험용 데이터 또는 실제 센서"] --> B["웹: 값·단위·시각 해석"]
    B --> C["색상 매핑·메시지 변환"]
    C --> D["Kit: 대상 재질 갱신"]
```

실제 센서로 확장할 때에는 ROS 2, MQTT, HTTP API, WebSocket 등 시스템에 맞는 전달 방법을 선택한다. 장치 ID와 시각, 단위, 값의 유효성 및 연결 상태를 함께 관리한다. 센서가 끊겼거나 값이 오래되었을 때 화면에 마지막 정상 값만 남아 있으면 사용자는 현재 상태로 오해할 수 있다. 따라서 실제 디지털 트윈에서는 측정 출처와 갱신 상태를 표시하는 것도 중요한 설계 요소다.

## 8. 컨테이너는 다른 컴퓨터에서 앱을 실행하기 위한 포장이다

로컬 개발에서 앱이 동작하면 다른 GPU 서버로 옮기기 위해 실행할 SDK와 앱 설정, 확장 등 필요한 구성물을 묶어야 한다. 컨테이너 이미지는 같은 앱을 여러 서버에서 쉽게 배포하도록 실행 환경의 상당 부분을 함께 담을 수 있다. Docker 이미지와 컨테이너는 구별한다. 이미지는 실행 환경의 묶음이고, 컨테이너는 이미지로부터 실행된 프로세스 환경이다.

GPU 드라이버, 네트워크와 포트, 저장 공간, GPU 할당은 호스트 환경과 연관되므로 이미지 하나가 모든 실행 조건을 완전히 포함하는 것은 아니다. 특히 영상 스트리밍은 인코딩, 신호 연결과 실제 미디어 데이터 전송이 모두 동작해야 한다.

| 확인 단계 | 의미 |
|---|---|
| 이미지 생성 | 앱과 실행 환경을 패키징할 수 있음 |
| 컨테이너 실행 | 호스트에서 앱 프로세스를 시작할 수 있음 |
| 앱 준비 상태 | Kit이 렌더링·연결을 받아들일 준비를 표시 |
| 포트 열림 | 지정된 서비스가 연결 요청을 받을 수 있음 |
| 브라우저 실제 화면과 조작 | 전체 세션의 영상·입력·메시지가 실제로 동작 |

### 강의에서 확인된 것과 남은 문제

수업 자료에는 컨테이너 이미지 약 5.67GB를 생성하고 실행한 뒤 Kit의 준비 메시지와 호스트 신호 포트 열림을 확인한 기록이 있다. 하지만 브라우저가 컨테이너 앱에 접속한 뒤 약 16초 만에 스트림이 종료되는 문제가 있었다. 동일한 문제가 컨테이너 재실행과 브라우저 프로필 변경을 포함한 세 차례 시험에서 반복됐고 원인은 확정되지 않았다.

로컬 일반 실행에서 브라우저 스트리밍은 확인되었다. 컨테이너 시험에서는 이미지 빌드와 앱 시작, 포트 확인까지 이루어졌지만 영상 연결 성공까지 검증하지 못했다. 이 둘을 하나의 성공 사례로 보고하면 안 된다. 실습을 이어 갈 때는 신호 연결, 영상 연결, 호스트 포트, GPU 인코더 및 앱·브라우저 로그를 각각 살핀다. 수업에서 확인하지 않은 방화벽 또는 특정 라이브러리를 실패 원인으로 단정하지 않는다.

## 9. Kubernetes와 Kit App Streaming은 세션을 관리한다

사용자가 한 명뿐이라면 개발 PC의 스트리밍 앱에 직접 연결하는 방법으로 구조를 익힐 수 있다. 여러 사용자가 서로 다른 시간에 앱을 요청한다면, 각 요청에 GPU 리소스를 할당하고 앱을 시작·종료하는 관리 기능이 필요하다. Kubernetes는 여러 컴퓨터의 컨테이너를 배치하고 상태를 관리하는 플랫폼이다.

Omniverse Kit App Streaming 서비스는 등록된 앱·버전·프로필을 바탕으로 스트리밍 세션을 관리하는 구조를 제공한다. 앱은 레지스트리에 등록된 컨테이너 이미지로 실행할 수 있으며, 사용자가 요청하면 세션을 배치하고 준비 상태와 연결 정보를 제공한다.

```mermaid
flowchart TD
    A["사용자: 앱·버전·프로필 선택"] --> B["스트리밍 세션 요청"]
    B --> C["Kubernetes: GPU 앱 실행"]
    C --> D["연결 정보 전달"]
    D --> E["브라우저 스트리밍 접속"]
    E --> F["세션 종료·리소스 정리"]
```

수업에서는 이 클러스터 배포 구조를 문서와 예제 설정으로 살펴보았으며 실제 Kubernetes 클러스터 설치·등록·세션 운영은 완료하지 않았다. 실제 클러스터 서비스 구축에는 GPU 노드와 드라이버, 레지스트리, 인증, 네트워크·리소스 프로필 등의 운영 조건이 필요하다. 이 글은 개념과 단계 관계를 다루며 클러스터에서 실제 동작했다고 주장하지 않는다.

## 10. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["호환 Kit와 Web Viewer 준비"] --> B["USD Viewer 앱 생성·빌드"]
    B --> C["데스크톱 샘플 장면 확인"]
    C --> D["로컬 스트리밍 앱·웹 연결"]
    D --> E["장면 선택·메시지 기능 확인"]
    E --> F["색·시험용 데이터 제어 추가"]
    F --> G["컨테이너 이미지 생성·실행"]
    G --> H["브라우저 접속 검증·클러스터 구조 검토"]
```

### 필요 환경

- NVIDIA GPU가 있는 Linux 시스템 및 호환되는 Kit SDK, Kit App Template, Web Viewer Sample. 수업 기준은 Template 107.3과 Web Viewer Sample 1.5.2다.
- Git/Git LFS, Node.js와 npm, 호환 브라우저. 컨테이너 단계에는 Docker와 NVIDIA Container Toolkit이 필요하다.
- 공개 샘플 USD 장면을 이용한다. 실제 서비스 배포 단계에서는 공식 문서의 인증·네트워크 요구사항을 확인한다.

| 순서 | 목적 · 핵심 명령 또는 작업 | ✅ 성공 기준 |
|---|---|---|
| 1 | 공식 Kit App Template 준비, 수업 버전에 맞춰 `./repo.sh template new`로 USD Viewer 생성 | 기본 앱과 스트리밍 앱 구성 확인 |
| 2 | `./repo.sh build`로 빌드 후 로컬 앱 실행 | 공개 예제 USD 화면 표시 |
| 3 | 스트리밍용 앱을 창 없이 실행, Web Viewer에서 `npm install`, `npm run dev` | 브라우저에서 화면·입력 확인 |
| 4 | 공개 웹 클라이언트의 장면·선택 메시지 확인 | 브라우저 목록과 화면 선택 동기화 |
| 5 | 허용된 색 변경 이벤트와 응답 핸들러 추가 | 실제 재질·색 변화가 보이고 결과 응답 확인 |
| 6 | 시험용 수치 데이터를 색으로 연결 | 값 변화와 색 변화가 대응하며 모의 데이터로 표시 |
| 7 | 호환 버전의 컨테이너 패키징 및 GPU 실행 | 이미지·앱 실행 단계 확인, 브라우저 미디어 연결 별도 성공 |
| 8 | 필요에 따라 공식 Kit App Streaming 세션 구조 확인 | 앱 버전 등록부터 세션 종료까지 흐름 설명 가능 |

**실습 점검 항목 / 확인할 점 / 결과 예시**

| 실습 점검 항목 | 확인할 점 | 결과 예시 |
|---|---|---|
| 사용 중인 Kit·Web Viewer 버전에 맞는 USD Viewer 시작 절차를 확인한다. | 서로 호환되는 버전과 샘플 파일 | 기본 장면과 브라우저 스트리밍 |
| 웹에서 선택한 Prim을 지정해 재질 색을 바꾸는 이벤트 확장을 작성한다. | Prim 경로·재질 입력·응답 검증 | 색 버튼으로 화면 변화 확인 |
| 가상의 센서 값을 주기적으로 전달하고 상태를 표시한다. | 실제 계측과 더미 데이터 구분 | 값에 따른 구 색 변화 |
| 컨테이너 실행 뒤 스트리밍 실패 시 진단 순서를 정리한다. | 앱 로그·신호 단계·미디어 연결·GPU 인코딩 | 실패 지점과 재현 조건 기록 |

⚠️ 앱 준비 메시지와 포트 열림은 전체 스트림 성공을 증명하지 않는다. 오류 발생 시 OS·GPU·Kit·클라이언트 버전, 앱 실행 방식, 브라우저·앱 에러 메시지 전문을 기록하고 원인을 확인한다.

## 11. 5~8일차의 학습 내용을 연결한다

5일차는 로봇 제어 소프트웨어와 시뮬레이터 사이의 ROS 2 흐름을 연결했다. 6일차는 가상 카메라와 외부 인식 노드를 묶었고 7일차는 별도 장치 및 모델 학습과 평가로 확장했다. 8일차는 GPU에서 실행되는 3D 앱을 웹 사용자에게 원격으로 제공하고, 웹과 장면의 데이터를 주고받는 방법을 살폈다.

휴머노이드 연구에서도 이 기능을 각각 독립적인 구성요소로 이해할 수 있다. 로봇의 센서·정책을 시뮬레이터에서 반복 시험하고, 실제 컴퓨터의 자원 한계를 확인하고, 원격 UI에서 시뮬레이션 상태를 관찰하는 구조를 갖추는 데 도움이 된다. 단, 원격 화면의 연결 상태만으로 로봇의 안전을 판단하거나 실제 제어를 보장할 수는 없다.

## 12. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 웹 스트리밍과 브라우저 직접 렌더링 | 서버가 만든 화면을 전송하는 방식과 브라우저가 3D를 직접 렌더링하는 방식이다. |
| Kit과 USD | 앱 실행·확장 기반과 장면 데이터를 표현하는 기술이다. |
| WebRTC 영상과 앱 메시지 | 화면 전달과 의미 있는 기능 요청을 구분한다. |
| Prim과 Material | 장면의 요소와 그 표면의 시각 표현을 결정하는 재질이다. |
| 성공 응답과 실제 화면 결과 | 이벤트 처리 완료와 원하는 렌더링 효과가 다를 수 있다. |
| 이미지와 컨테이너 | 실행 파일 묶음과 실제 실행 환경이다. |
| 포트 확인과 스트리밍 완료 | 연결 대기 상태와 영상·입력 실제 동작은 다르다. |
| 모의 온도와 센서 측정 | 예제 데이터 생성과 실제 하드웨어의 계측 결과다. |

## 13. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Digital Twin | 물리 대상과 관련된 가상 장면 및 상태 정보를 연결한 시스템 개념이다. |
| Omniverse Kit | USD 기반 앱과 확장을 구성하는 개발 기반이다. |
| `.kit` | 앱의 확장·설정 등을 정의하는 구성 파일이다. |
| Extension | 앱의 기능을 추가하는 모듈이다. |
| WebRTC | 실시간 영상·음성·데이터 연결을 지원하는 통신 기술이다. |
| Signaling | 스트리밍 연결을 성립시키기 위한 제어 정보 교환이다. |
| Prim | USD 장면의 기본 구성 요소다. |
| Material | 표면의 색, 질감, 빛 반응 등을 표현하는 재질이다. |
| Event / Payload | 요청의 종류와 요청에 필요한 데이터다. |
| Container Image | 앱과 실행 구성 요소를 묶은 배포 단위다. |
| Kubernetes | 여러 서버의 컨테이너 배치와 상태를 관리하는 플랫폼이다. |
| Streaming Session | 앱 실행과 사용자 스트리밍 접속을 관리하는 연결 단위다. |

### 스스로 점검하기

<details>
<summary>GPU가 없는 사용자도 Kit 앱의 3D 화면을 볼 수 있는 원리는?</summary>

원격 GPU 서버에서 실제 3D 장면을 렌더링하고 압축 영상으로 브라우저에 보내기 때문이다. 브라우저는 영상 표시와 사용자 입력을 처리한다.

</details>

<details>
<summary>Stage 목록의 Prim 선택과 3D 화면의 선택이 어떻게 동기화되는가?</summary>

웹 클라이언트와 Kit 앱이 선택 요청 및 변경 이벤트로 Prim 정보를 교환하기 때문이다.

</details>

<details>
<summary>색 변경 요청이 성공했는데 콘크리트 상자의 색이 달라지지 않은 이유는?</summary>

텍스처가 기본색을 덮거나 해당 재질이 다른 입력을 사용했기 때문이다. 재질의 실제 속성을 확인해야 한다.

</details>

<details>
<summary>컨테이너가 실행됐고 포트가 열려 있다면 스트리밍이 성공했다고 볼 수 있는가?</summary>

아니다. 브라우저에서 영상과 입력이 실제로 연결되고 유지되어야 전체 스트리밍 성공을 확인할 수 있다.

</details>

<details>
<summary>수업의 온도 수치는 실제 센서 측정값인가?</summary>

아니다. 웹에서 주기적으로 생성한 시험용 데이터로 외부 데이터와 재질 표현을 연결하는 구조를 익힌 예제다.

</details>

<details>
<summary>Kubernetes 배포 단계에서 관리해야 하는 핵심은 무엇인가?</summary>

이미지와 앱 버전, GPU 리소스, 세션 시작·종료 및 연결 정보를 관리하는 일이다. 수업에서는 그 구조를 문서로 살폈다.

</details>

## 14. 다음 글

다음 글부터는 Physical AI와 로봇 학습으로 넘어간다. 시뮬레이션에서 직접 로봇의 행동 정책을 학습할 수 있는 Isaac Lab의 구성과 현실 전이 문제를 살핀다.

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
7. [HIL과 합성 데이터: 시뮬레이션 인식을 현실에 맞추기](https://www.sssrobotics.com/archive/hil-sdg-domain-gap/)
8. Omniverse Kit 앱과 WebRTC 스트리밍: 브라우저에서 GPU 시뮬레이션 다루기 (이 글)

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

- [NVIDIA — Kit App Template: Application Streaming](https://docs.omniverse.nvidia.com/kit/docs/kit-app-template/latest/docs/streaming.html)
- [NVIDIA — Kit App Template 공개 저장소](https://github.com/NVIDIA-Omniverse/kit-app-template)
- [NVIDIA — Web Viewer Sample 공개 저장소](https://github.com/NVIDIA-Omniverse/web-viewer-sample)
- [NVIDIA — Kit App Streaming 공식 문서](https://docs.omniverse.nvidia.com/ovas/latest/overview.html)
