<!-- notion-to-github-managed -->
<!-- notion-page-id: 42bd9e12-9df7-81ed-8566-f465764bfd80 -->
<!-- notion-last-edited-time: 2026-12-03T17:00:00+09:00 -->

# DLI 2 #06 | SIL · HIL 개념과 ROS 2 기반 로봇 구동

> - **날짜 :** 2026-11-29
> - **내용 :** SIL과 HIL의 검증 구조를 이해하고 ROS 2와 OmniGraph를 연동해 Isaac Sim의 Nova Carter를 구동한다.

---

SIL · HIL · ROS 2 · OmniGraph · Nova Carter

## 1. Overview

6일차에서는 로봇 개발 과정에서 활용되는 SIL(Software-in-the-Loop)과 HIL(Hardware-in-the-Loop)의 개념을 이해하고, ROS 2를 이용해 Isaac Sim의 가상 로봇을 구동하는 제어 파이프라인을 구성한다.

가상 환경에서 제어 소프트웨어를 검증하는 방법부터 실제 로봇 컴퓨터를 연결하는 검증 구조까지 살펴보고, ROS 2 메시지가 Isaac Sim의 로봇 구동 명령으로 전달되는 과정을 확인한다.

## 2. Core Technologies

### 2.1 SIL (Software-in-the-Loop)

SIL은 실제 로봇 하드웨어 대신 시뮬레이션 환경에서 소프트웨어와 제어 알고리즘을 실행하고 검증하는 방식이다.

- 가상 로봇과 가상 센서 사용
- 개발 PC에서 제어 소프트웨어 실행
- 알고리즘의 논리, 동작 및 통합 흐름 검증
- 실제 하드웨어 투입 전 반복 테스트

### 2.2 HIL (Hardware-in-the-Loop)

HIL은 시뮬레이션 환경에 실제 연산 하드웨어를 연결하여 소프트웨어와 하드웨어의 통합 동작을 검증하는 방식이다.

- Isaac Sim 등에서 가상 센서 데이터 생성
- Jetson과 같은 실제 로봇 컴퓨터에서 연산 수행
- 통신 지연, 연산 부하, 메모리 사용량 및 실시간 처리 성능 확인
- 실제 로봇 적용 전 하드웨어 제약 검증

| 구분 | SIL | HIL |
| --- | --- | --- |
| 로봇 환경 | 가상 로봇 | 가상 환경과 실제 연산 하드웨어 |
| 연산 장치 | 개발 PC | 실제 로봇 컴퓨터 |
| 주요 검증 | 소프트웨어 및 알고리즘 | 하드웨어 통합 및 처리 성능 |
| 개발 단계 | 선행 검증 | 후속 통합 검증 |

## 3. ROS 2 Communication Architecture

ROS 2는 로봇의 센서, 제어기 및 인공지능 모듈 사이의 데이터 교환을 지원하는 로봇 미들웨어다.

- Node: 독립적인 기능을 수행하는 실행 단위
- Topic: 노드 간 비동기 데이터 전달 경로
- Message: 토픽을 통해 전달되는 데이터 형식
- Publisher: 메시지를 발행하는 노드
- Subscriber: 메시지를 구독하는 노드

이번 실습에서는 키보드 입력을 ROS 2 메시지로 발행하고, Isaac Sim의 Nova Carter가 해당 명령을 구독하여 움직이도록 구성한다.

## 4. ROS 2 기반 이동 명령

이동 로봇의 속도 명령은 일반적으로 <code>/cmd_vel</code> 토픽을 통해 전달한다.

메시지 형식은 <code>geometry_msgs/Twist</code>이며 선속도와 각속도를 표현한다.

| 필드 | 기능 |
| --- | --- |
| linear.x | 전진 및 후진 속도 |
| linear.y | 좌우 방향 선속도 |
| angular.z | 수직축 기준 회전 속도 |

차동 구동 방식의 모바일 로봇은 주로 <code>linear.x</code>와 <code>angular.z</code>를 조합하여 전진, 후진 및 회전을 수행한다.

## 5. Hands-on Lab — Nova Carter 구동

### 5.1 시뮬레이션 환경 구성

1. ROS 2 Jazzy 환경과 Isaac Sim 실행
2. ROS 2 Bridge 활성화 확인
3. Simple Room 또는 교육용 실내 환경 로드
4. Nova Carter with Sensors 배치
5. 로봇의 물리 속성과 바퀴 관절 구성 확인

### 5.2 OmniGraph Action Graph 구성

Isaac Sim의 OmniGraph에서 ROS 2 메시지를 수신하는 Action Graph를 구성한다.

전체 제어 흐름:

<code>Keyboard Input → ROS 2 Publisher → /cmd_vel → ROS 2 Subscriber → Differential Controller → Wheel Joints</code>

주요 노드 역할:

- ROS 2 Subscribe Twist: <code>geometry_msgs/Twist</code> 메시지 수신
- Differential Controller: 선속도와 각속도를 바퀴 속도 명령으로 변환
- Articulation Controller: 로봇 관절에 구동 명령 전달

### 5.3 로봇 구동 검증

1. Action Graph 실행
2. ROS 2 토픽 발행 상태 확인
3. 키보드 입력으로 전진 및 후진 명령 전달
4. 회전 명령 전달
5. Isaac Sim 화면에서 로봇 이동 확인
6. 명령값과 실제 시뮬레이션 동작 비교

## 6. Engineering Insights

SIL과 HIL은 서로 대체하는 기술이 아니라 개발 단계에 따라 연결되는 검증 방식이다.

SIL에서 소프트웨어 동작을 먼저 검증하고, HIL에서 실제 연산 장치와 네트워크 환경을 연결하면 실제 로봇 투입 전에 오류와 성능 문제를 조기에 발견할 수 있다.

ROS 2의 표준 메시지 인터페이스를 사용하면 시뮬레이터와 실제 로봇 사이에서 제어 소프트웨어를 재사용하기 쉬워진다. 이는 Sim-to-Real 개발 파이프라인의 중요한 기반이다.

## 7. Key Takeaways

1. SIL과 HIL의 목적 및 시스템 구성 차이 이해
2. ROS 2 Node, Topic, Publisher, Subscriber 구조 이해
3. <code>geometry_msgs/Twist</code> 기반 이동 명령 이해
4. Isaac Sim ROS 2 Bridge 연동
5. OmniGraph와 Differential Controller를 이용한 Nova Carter 구동
6. 시뮬레이션 검증에서 실제 하드웨어 검증으로 이어지는 개발 단계 이해

DAY 06 핵심 기술: SIL · HIL · ROS 2 · geometry\_msgs/Twist · /cmd\_vel · OmniGraph · Differential Controller · Nova Carter

---

SSS ROBOTICS \| SIMULATE. ENGINEER. BUILD.
