<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df78190995ee46c70bd3036 -->

# 이동·도킹·컵 인식·집기 통합: 로봇 미션을 단계별로 연결하기

> - **날짜 :** 2026-12-16
> - **내용 :** 이동 로봇과 PL-2M 팔이 이동, 정렬·도킹, 컵 인식, 접근·집기·놓기를 순차 수행하도록 미션과 시스템 간 handoff를 설계한다.

학습일: 2026-12-16

---

## 요약

- DAY 18은 Nav2 이동, 정해진 위치에서의 도킹, 카메라 인식, PL-2M 조작을 작업 미션으로 통합한다.
- 여러 기능을 동시에 켜기보다 단계별 성공 조건과 handoff 메시지를 명시해야 실패 원인을 좁힐 수 있다.
- 카메라에서 찾은 컵의 위치는 공통 frame으로 변환한 뒤 로봇팔의 접근·파지·놓기 목표로 사용한다.
- 미션 상태, timeout, 재시도와 안전 정지를 정의하고 로그에 남긴다.
- 제공 DLI 실습 흐름을 바탕으로 설계안을 정리한 문서이며, 실물 통합 시험이나 현 환경의 실행 결과를 뜻하지 않는다.

**English summary:** This note integrates mobile navigation, docking, cup perception, and arm manipulation as a staged robot mission. It focuses on explicit handoff conditions, shared coordinate frames, retries, timeouts, and observable success criteria.

*사용자 제공 NVIDIA DLI STEPS DLI3+DLI5 STEP 6 자료를 기준으로 재구성했다. 통합 흐름은 강의 구성 설명이며 실물 로봇의 성능 결과가 아니다.*

## 이 글을 읽는 순서

DAY 13·14에서 이동 명령과 Nav2를, DAY 15~17에서 인식·조작·PL-2M·USD 구성을 살폈다. DAY 18은 각 기능을 작업 순서로 연결한다. 이동이 끝난 후에야 인식과 팔 조작으로 넘어가는 미션 상태 전이를 먼저 설계하고, 좌표계·실패 경로와 시험 기록을 점검한다.

## 1. 통합 미션의 성공 기준

“컵을 집어 옮긴다”는 문장만으로는 시험이 재현되지 않는다. 시작 위치, 컵 위치, 도킹 기준, 허용 위치 오차, 파지 성공 판정, 놓을 위치와 timeout을 정의해야 한다.

| 미션 단계 | 입력 | 성공 조건 예시 | 실패/복구 예시 |
|---|---|---|---|
| 이동 | 목표 pose | 허용 반경·방향에서 정지 | Nav2 재계획 또는 안전 중지 |
| 도킹 | 정밀 정렬 목표 | 로봇 base가 도킹 frame 오차 안에 진입 | 제한 재시도·후진 재정렬 |
| 컵 인식 | RGB/깊이 영상 | 컵 class·confidence·pose 유효 | 재관측 또는 미션 중단 |
| 팔 접근 | 목표 pose·장면 | 충돌 없이 pre-grasp 도달 | 다른 grasp 후보 평가 |
| 집기 | 그리퍼 명령 | 접촉 후 컵이 지정 거리만큼 이동 | 놓고 재시도, 제한 횟수 |
| 운반·놓기 | carry·place pose | 목표 영역 안에 컵이 놓임 | 안전 정지 및 결과 기록 |

성공 조건의 숫자는 실제 로봇 크기와 센서 오차를 측정해 정해야 한다. 임의의 수치를 성능 기준처럼 복사하지 않는다.

## 2. 미션 상태 기계

작업을 상태 기계로 표현하면 동시에 여러 노드가 명령하는 일을 막고 실패 위치를 알 수 있다.

```mermaid
stateDiagram-v2
    [*] --> Navigate
    Navigate --> Dock: 목표 도달
    Dock --> Detect: 정렬 확인
    Detect --> Reach: 컵 pose 유효
    Reach --> Grasp: 접근 완료
    Grasp --> Place: 접촉 성공
    Place --> Complete: 놓기 확인
    Navigate --> Abort: timeout/안전 오류
    Dock --> Abort: 재시도 초과
    Detect --> Abort: 대상 미검출
```

각 상태는 완료·취소·오류 결과를 반환해야 다음으로 넘어간다. Nav2 goal을 보냈다는 이유로 바로 팔 작업을 시작하면 로봇이 실제로 정지하기 전에 팔이 움직일 수 있다.

## 3. 이동에서 도킹으로 handoff

Nav2는 전역 지도에서 목표로 주행한다. 도킹은 마지막 수십 cm 구간의 정렬·접근처럼 더 엄격한 위치 조건을 다룰 수 있다. 두 단계의 책임을 분리한다.

| 단계 | 기준 frame | 확인 신호 |
|---|---|---|
| Nav2 이동 | map/odom | navigation action 결과와 velocity 상태 |
| 도킹 접근 | dock marker 또는 local frame | 상대 pose 오차와 정지 조건 |
| 조작 대기 | base frame/작업 frame | 속도 0, 안정된 pose |

도킹 성공 뒤에는 이동 베이스가 정지했고 팔을 뻗어도 안전한지 확인한다. 충전 도킹인지 작업 위치 정렬인지에 따라 센서와 기구 조건은 다르다.

## 4. 컵 인식에서 작업 좌표까지

검출기는 카메라 영상에서 컵을 식별할 수 있지만, 조작기는 base 또는 world frame의 3차원 목표가 필요하다. 깊이 카메라, 스테레오 또는 다른 위치 추정 결과와 camera-to-base 변환을 사용해 pose를 계산한다.

```text
cup pose (camera frame)
    → camera-to-base transform at image timestamp
    → cup pose (robot base / work frame)
    → grasp pose + approach pose
```

camera frame과 transform timestamp가 맞지 않으면 이동 중 찍힌 영상의 컵 위치를 현재 팔 좌표처럼 사용할 수 있다. 낮은 confidence, 비정상 depth, 작업영역 바깥 pose를 검사하고, 검출 실패를 임의의 기본 pose로 바꾸지 않는다.

## 5. 파지와 놓기 계획

파지 후보는 컵의 형상·방향·그리퍼 폭에 맞아야 한다. 컵 손잡이를 잡을지, 몸통을 양쪽에서 잡을지 결정하고 접근 경로와 주변 장애물 여유를 확인한다. 접근(pre-grasp)과 최종 grasp를 분리하면 물체에 충돌하며 다가가는 것을 줄일 수 있다.

1. 현재 팔 관절 상태와 작업 공간을 읽는다.
2. 컵 기준 파지 pose와 접근 pose를 만든다.
3. 계획 장면에서 충돌·관절 제한을 확인한다.
4. 팔을 접근 pose로 이동시킨다.
5. 그리퍼를 닫고 접촉·컵 이동 여부를 확인한다.
6. 안전한 carry pose로 들어 올린다.
7. 목표 place pose에서 그리퍼를 열고 컵 안착을 확인한다.

경로 계획 성공과 실제 접촉 성공은 서로 다른 신호다. 시뮬레이션 물리 접촉 모델도 실제 그리퍼 마찰과 컵 질량을 보증하지 않는다.

## 6. 이동 로봇과 팔 사이의 충돌·자세

팔을 뻗을 때 base가 움직이면 카메라 pose와 grasp target이 바뀐다. 조작 중 base를 고정하고 바퀴 속도 명령을 막는 상태를 정의한다. 로봇 전체 collision model에 base·팔·운반 물체를 함께 포함할지 확인한다.

| 위험 | 대응 설계 |
|---|---|
| 이동 명령 잔류 | 도킹 완료 후 base controller 정지 확인 |
| 팔과 선반 충돌 | 작업 scene collision geometry 점검 |
| 이동 중 카메라 pose 변화 | image timestamp 기준 transform |
| 컵이 흔들리거나 떨어짐 | carry 자세·가속 제한·접촉 확인 |
| 작업 중 다른 goal 수신 | mission state 중 명령 차단 또는 취소 처리 |

## 7. 통합 미션 로그

모든 노드 로그를 시간으로 연결할 수 있도록 simulation time 또는 시스템 time 사용 정책을 정한다. 미션 ID, 상태 전이, ROS action 결과, 컵 detection, pose, planner 상태, 그리퍼 상태와 최종 결과를 기록한다.

| 필드 | 목적 |
|---|---|
| mission_id·scenario_id | 실행 구분과 재현 |
| state·timestamp | 어느 단계에서 멈췄는지 확인 |
| nav result·final pose | 이동 결과 평가 |
| detected object·confidence·pose | 인식과 변환 결과 추적 |
| plan result·trajectory status | 계획·실행 분리 |
| gripper/contact·object pose | 실제 집기·놓기 판정 |
| error/retry/stop reason | 실패·복구 분석 |

## 8. 실패 처리와 안전 우선

각 단계의 timeout과 재시도 횟수는 전체 미션 시간이 무한정 늘지 않도록 제한한다. 이동 중 장애물·통신 손실, 파지 중 물체가 사라짐, 팔 동작 중 비상 정지 등에서 어떤 명령을 취소하고 어떤 상태로 복귀할지 정한다.

실습용 시뮬레이션에서는 안전 정지 동작을 흉내 내더라도 실제 하드웨어의 emergency stop과 같지 않다. 실물 통합 전에는 하드웨어 인터록, 속도·힘 제한, 작업 공간 접근 정책을 별도 설계·검증해야 한다.

## 9. 통합 검증 매트릭스

| 범위 | 시험 예시 | 관측값 |
|---|---|---|
| 이동 | goal 도달·취소·장애물 | action status, odom, timeout |
| 도킹 | 시작 pose 변화·반복 정렬 | 상대 pose 오차, 정지 확인 |
| 인식 | 조명·거리·가림 변화 | confidence, pose 오차 |
| reach | 여러 컵 pose | 최종 end-effector 오차, collision |
| grasp/place | 컵 초기 위치·방향 변화 | 파지 유지, 놓기 위치 |
| 통합 | 전체 상태 전이 | 전체 성공률, 단계별 실패 분포 |

전체 성공률만으로는 실패가 인식인지, Nav2인지, grasp인지 알기 어렵다. 각 subtask의 실패율도 함께 기록한다.

## 10. 스스로 점검하기

1. Nav2가 목표를 보고했다는 것과 base가 안전하게 정지했다는 것은 왜 다른가?
2. 2D 카메라 검출을 로봇팔 목표로 쓰려면 어떤 변환이 더 필요한가?
3. grasp planner가 성공했는데 컵이 움직이지 않는다면 무엇을 확인할까?
4. 어느 단계에서 재시도할지 상태 기계에 명시하면 좋은 이유는?
5. 통합 미션의 전체 성공률과 단계별 성공률을 같이 기록해야 하는 이유는?

## 11. 다음 글

DAY 19에서는 MobilityGen으로 창고 순찰 시나리오를 만들고, 주행 모션과 센서 기록을 선별해 학습용 데이터셋으로 구성한다.

[← 17일차: OpenUSD 작업 부스와 Kit 익스텐션](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [19일차: MobilityGen 창고 순찰 데이터](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)

## References

- NVIDIA DLI STEP 6 통합 미션 자료, 사용자 제공 STEPS DLI3+DLI5 ZIP
- NVIDIA Isaac Sim, Isaac ROS, Nav2 및 cuMotion 공식 문서 (설치 버전별 확인)
