<!-- notion-to-github-managed -->
<!-- notion-page-id: 42bd9e129df780c79883f7a73918d4f3 -->
<!-- notion-last-edited-time: 2026-12-10T04:30:00.000Z -->

# DLI 2 #09 | Omniverse Kit App Streaming: 브라우저 원격 실행과 컨테이너 배포

> - **날짜 :** 2026-12-02
> - **내용 :** Omniverse Kit으로 USD Viewer 앱을 만들고 WebRTC로 브라우저에 스트리밍한 뒤, 웹↔Kit 메시징과 Docker 패키징, Kubernetes 배포 구조까지 다룹니다.

---

# DAY 09. Kit App Streaming

Omniverse Kit SDK · USD Viewer · WebRTC · React · Docker · Kubernetes

## 1. Overview

9일차에서는 NVIDIA Omniverse Kit SDK를 활용해 독립형 3D 애플리케이션을 구성하고, 웹 브라우저에서 원격으로 실행 및 제어하는 Kit App Streaming 기술을 학습한다.

Kit 애플리케이션을 서버 측에서 실행하고 GPU 렌더링 결과를 WebRTC로 전달함으로써, 클라이언트 PC에 전체 3D 개발 환경을 설치하지 않고도 브라우저에서 시뮬레이션 콘텐츠를 이용할 수 있는 구조를 이해한다.

## 2. Core Technologies

### 2.1 Omniverse Kit SDK

Omniverse Kit은 USD 기반 3D 애플리케이션을 제작하기 위한 개발 프레임워크다. Isaac Sim 역시 Kit 기반으로 구성되며, 개발자는 필요한 Extension을 조합해 목적에 맞는 독립형 애플리케이션을 제작할 수 있다.

- Kit SDK: 애플리케이션 실행 및 개발 기반
- Extension: 기능을 확장하는 모듈
- USD: 3D 장면과 객체를 표현하는 데이터 형식
- `.kit`: 애플리케이션 구성 및 실행 설정 파일

### 2.2 Kit App Streaming

Kit App Streaming은 Kit 애플리케이션을 서버에서 실행하고 렌더링된 화면을 원격 클라이언트로 전달하는 방식이다.

기본 데이터 흐름:

`Kit Application (GPU Rendering) ↔ WebRTC Streaming ↔ Web Viewer Client ↔ Web Browser`

브라우저에서 발생한 입력은 스트리밍 연결을 통해 Kit 애플리케이션으로 전달할 수 있다.

### 2.3 WebRTC

WebRTC는 브라우저와 애플리케이션 사이의 실시간 미디어 및 데이터 통신을 지원한다. Kit App Streaming에서는 렌더링 화면 전달과 사용자 입력 연동에 활용된다.

## 3. Hands-on Lab 01 — USD Viewer 애플리케이션 제작

Kit App Template을 기반으로 USD Viewer 애플리케이션을 구성한다.

1. Kit App Template 저장소 준비
1. `repo.sh template new` 실행
1. USD Viewer 템플릿 선택
1. 애플리케이션 이름과 버전 설정
1. Messaging 및 Setup Extension 구성
1. Streaming 관련 설정 추가
1. 애플리케이션 빌드 및 실행 확인

주요 명령:

```bash
cd ~/nvidia_dli/kit-app-template
./repo.sh template new
./repo.sh build
```

## 4. Hands-on Lab 02 — 브라우저 스트리밍

Kit 애플리케이션을 실행한 뒤 웹 클라이언트를 연결하여 브라우저에서 USD 장면을 확인한다.

웹 클라이언트는 교육용 `web-viewer-sample` React 프로젝트를 활용한다.

```bash
cd ~/nvidia_dli/web-viewer-sample
npm install
npm run dev
```

개발 서버 기본 접속 주소:

```text
http://localhost:5173/
```

실습에서는 Kit 스트리밍 애플리케이션 실행, WebRTC 연결, 브라우저의 장면 표시 및 기본 입력 전달 흐름을 확인한다. 포트와 실행 옵션은 사용한 Kit App Template 및 실행 설정에 따라 달라질 수 있으므로 실제 구성 파일을 기준으로 확인해야 한다.

## 5. Hands-on Lab 03 — Web ↔ Kit Custom Messaging

단순한 화면 스트리밍을 넘어 웹 클라이언트에서 전달한 메시지로 Kit 내부 USD 객체를 제어하는 확장 기능을 구현한다.

예시 이벤트:

```json
{
  "event_type": "setPrimColor",
  "payload": {
    "prim_path": "/World/Sphere",
    "color": [0.9, 0.1, 0.1]
  }
}
```

구성 요소:

- Web Client: 사용자 입력 및 메시지 생성
- Messaging Extension: Kit 내부 메시지 수신
- Message Bus: Kit 내부 이벤트 전달
- Color Control: USD Prim의 색상 속성 변경
- Response Event: 처리 결과 전달

실습 파일에는 `extension.py`, `color_control.py`, `test_color.py` 및 `Window_color_panel.diff`가 포함된다.

외부 센서 데이터 시뮬레이터를 이용해 온도 값에 따라 3D 구체의 색상이 변경되는 구조도 확인한다. 이 패턴은 실제 센서나 로봇 상태 데이터를 디지털 트윈 화면에 반영하는 방식으로 확장할 수 있다.

## 6. Hands-on Lab 04 — Docker 패키징

개발한 Kit 애플리케이션을 다른 환경에서도 실행할 수 있도록 컨테이너 이미지로 패키징한다.

1. Kit 애플리케이션 빌드
1. Streaming 설정 확인
1. Docker 컨테이너 패키징
1. 컨테이너 이미지 생성
1. GPU 접근 및 네트워크 설정 확인
1. 컨테이너 내부 Kit 실행
1. 스트리밍 포트와 클라이언트 연결 확인

교육 실습에서는 컨테이너 이미지 생성과 실행까지 확인했다. 다만 컨테이너 환경에서 브라우저 스트리밍 연결이 끊기는 문제가 남아 있어, 컨테이너 기반 WebRTC 연결은 별도 검증 항목으로 기록한다.

## 7. Kubernetes Deployment Architecture

Kubernetes는 컨테이너 애플리케이션의 배포, 확장 및 운영을 관리하는 오케스트레이션 플랫폼이다.

- Container Image: 애플리케이션 실행 환경
- Pod: 컨테이너 실행 단위
- Deployment: 애플리케이션 배포 및 복제 관리
- Service: 네트워크 접근 경로 제공
- Node: 컨테이너가 실행되는 서버
- Cluster: 여러 Node를 통합 관리하는 환경

Kit App Streaming을 여러 사용자에게 제공하는 서비스로 확장할 경우, Kubernetes를 통해 컨테이너 배포와 자원 운영을 관리할 수 있다. 이번 과정에서는 실제 클러스터 배포보다는 컨테이너 패키징과 Kubernetes 기반 배포 아키텍처를 학습했다.

## 8. Engineering Insights

Kit App Streaming은 로컬 3D 애플리케이션을 원격 GPU 기반 서비스로 확장하는 방법이다.

서버에서 렌더링을 수행하므로 클라이언트의 GPU 요구 사항을 낮출 수 있으며, 웹 브라우저를 통해 원격 시뮬레이션과 디지털 트윈 환경에 접근할 수 있다.

활용 분야:

- 로봇 원격 모니터링
- 디지털 트윈 시각화
- 원격 시뮬레이션 및 설계 검토
- 센서 데이터 기반 3D 상태 표시
- 다중 사용자 협업 환경

## 9. Key Takeaways

1. Omniverse Kit SDK와 Extension 구조 이해
1. USD Viewer 기반 독립형 애플리케이션 구성
1. WebRTC 기반 Kit App Streaming 구조 이해
1. React 웹 클라이언트와 Kit 애플리케이션 연결
1. Web ↔ Kit Custom Messaging 구현
1. 외부 센서 데이터와 USD 장면 연동
1. Docker 컨테이너 패키징
1. Kubernetes 기반 확장 배포 아키텍처 이해

DAY 09 핵심 기술: Omniverse Kit · USD · Extension · WebRTC · React · Custom Messaging · Docker · Kubernetes

---

SSS ROBOTICS | SIMULATE. ENGINEER. BUILD.
