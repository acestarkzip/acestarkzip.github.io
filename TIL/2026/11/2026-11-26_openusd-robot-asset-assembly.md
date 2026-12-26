<!-- notion-to-github-managed -->
<!-- notion-page-id: 435d9e129df781f596e2ccc8aaa39c9b -->

# OpenUSD 로봇 에셋 구조와 로봇팔·그리퍼 조립

> - **날짜 :** 2026-11-26
> - **내용 :** URDF 로봇을 OpenUSD 에셋으로 구성하고, 시각 메시와 충돌 형상을 구분해 최적화하는 이유를 설명한다. UR10e와 그리퍼를 조립하고 Variant와 IK로 확인하는 흐름을 초보자 눈높이로 정리한다.

학습일: 2026-11-26

---

## 요약

- 로봇 에셋은 겉모양만 담는 3D 모델이 아니라, 링크·관절·물리·센서·재사용 관계를 함께 담는 시뮬레이션용 설계 자료다.
- OpenUSD는 로봇의 구성과 설정을 여러 층으로 나눠 조립하고, 필요한 설정만 덧씌우며, 장면에서 에셋을 참조해 재사용할 수 있게 한다.
- 메시를 합치면 렌더링 부담을 줄일 수 있지만, 시각 메시와 충돌 형상은 역할이 다르므로 물리 검증을 따로 해야 한다.
- URDF에서 가져온 UR10e에 그리퍼를 붙이고, Variant와 역기구학(IK)으로 움직임을 확인하는 순서를 살펴본다.

**English summary:** This note explains how a robot asset in OpenUSD combines geometry, articulation, physics, sensors, and reusable layers. It follows the workflow from importing a UR10e from URDF, optimizing meshes, attaching a gripper as a variant, assembling a scene, and checking motion with inverse kinematics.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

앞선 글에서는 URDF로 이동로봇을 불러오고 센서를 연결했다. 이번에는 하나의 로봇을 여러 기능 층으로 정리하고, 로봇팔과 그리퍼를 재사용 가능한 조합으로 만든다. 먼저 에셋의 층과 관계를 본 다음, 메시 최적화, URDF 변환, 그리퍼 조립, 장면 구성, IK 순서로 읽으면 된다. 실습 로드맵에는 공개 자료로 다시 따라갈 때의 핵심 단계만 모았다.

## 1. 로봇 에셋은 3D 모형보다 많은 정보를 담는다

화면에 로봇처럼 보이는 모형만으로는 시뮬레이션을 할 수 없다. 로봇이 어떤 부품으로 나뉘는지, 관절이 어느 축을 중심으로 움직이는지, 무게와 충돌 범위가 어떤지까지 알아야 움직임과 접촉을 계산할 수 있다. 재질과 센서 위치, 어떤 도구를 장착했는지까지 필요할 수 있다.

로봇 에셋은 이런 정보를 다시 쓸 수 있게 정리한 묶음이다. 장면마다 로봇 파일을 복사해 넣기보다 원본 에셋을 참조하고, 각 장면에서 필요한 설정을 덧붙이면 같은 로봇을 여러 시뮬레이션과 학습 과제에서 일관되게 사용할 수 있다.

```mermaid
flowchart LR
    A["URDF: 링크·관절·기본 물리"] --> B["URDF Importer"]
    B --> C["USD 로봇 에셋"]
    C --> D["시각 형상과 재질"]
    C --> E["충돌 형상과 물리"]
    C --> F["센서와 로봇 설정"]
    C --> G["장면에서 참조·조립"]
    G --> H["시뮬레이션·검증·학습"]
```

URDF와 USD는 서로 경쟁하는 파일 형식이 아니다. URDF는 로봇의 링크와 관절을 설명해 다른 로봇 도구에서 널리 주고받는 데 쓰인다. USD는 그 로봇을 복잡한 장면 안에서 조립하고, 여러 설정을 관리하며, 표현·물리·센서 정보를 확장하는 장면 기술이다. 보통 URDF의 구조를 USD로 가져온 뒤, 시뮬레이션에 필요한 요소를 추가하고 관리한다.

## 2. USD는 로봇을 기능별 층으로 나눠 관리한다

로봇을 한 파일에 전부 넣으면 처음에는 단순해 보인다. 그러나 시각 모양만 바꾸고 싶거나, 물리 설정을 수정하거나, 센서를 추가할 때 전체 에셋을 직접 고쳐야 한다. 기능을 층으로 나누면 각 층의 역할을 구분하고 필요한 수정만 다룰 수 있다.

| 에셋 층의 예 | 담는 정보 | 나누는 까닭 |
|---|---|---|
| Base | 기본 형상과 링크의 뼈대 | 로봇의 기본 정체성을 유지한다. |
| Physics | 질량, 관절 구동, 충돌 형상 | 물리 설정을 시각 모양과 별도로 조정한다. |
| Robot | 로봇으로 인식되는 구조와 관절 구성 | 로봇 시스템에서 사용할 핵심 정보를 모은다. |
| Sensor | 카메라·라이다 등 센서와 장착 위치 | 센서 구성에 따라 에셋을 확장한다. |
| Interface 또는 최상위 층 | 여러 층을 조합해 보이는 기본 구성 | 사용하는 쪽에서 로봇 하나처럼 다룬다. |

USD 장면에서는 각 요소를 프림(Prim)으로 표현하고, 다른 파일의 구성을 참조하거나 필요한 부분만 덮어쓸 수 있다. 레이어(Layer)는 변경을 파일별로 나눠 기록하고 조합하는 방식이다. 레퍼런스(Reference)는 다른 에셋을 장면에 연결해 재사용하는 관계이고, 오버라이드(Override)는 연결한 에셋의 원본을 바꾸지 않고 현재 장면에서 필요한 속성만 다르게 지정하는 방식이다.

같은 URDF에서 나온 로봇이라도 에셋을 어떻게 나눴는지, 어떤 버전의 Importer를 사용했는지에 따라 파일 이름과 층의 구성은 다를 수 있다. 표에 적힌 Base·Physics·Robot·Sensor는 역할을 이해하기 위한 대표적인 분류다. 모든 로봇 에셋이 정확히 같은 파일 구조를 갖는다는 뜻은 아니다.

## 3. 메시 최적화는 계산량과 물리 정확도를 함께 살펴야 한다

CAD나 URDF에서 가져온 로봇은 작은 메시 여러 개로 구성될 수 있다. 한 강체에 화면용 조각이 너무 많으면 씬을 그리거나 데이터를 처리하는 일이 늘어난다. 같은 모양을 여러 곳에서 반복해 쓸 때는 인스턴싱(instancing)을 활용하고, 한 강체의 불필요한 조각은 합쳐 에셋을 가볍게 할 수 있다.

![그리퍼의 충돌 형상을 초록 선으로 표시한 화면. 보이는 모양보다 단순한 덩어리로 감싸져 있다.](https://www.sssrobotics.com/images/articles/openusd-robot-asset-assembly/image-01-gripper.webp)

*그리퍼의 충돌 형상을 초록 선으로 표시한 화면. 보이는 모양보다 단순한 덩어리로 감싸져 있다.*

메시 병합 도구(Mesh Merge Tool)는 선택한 하위 메시들을 하나로 묶는다. 그러나 메시를 합쳤다고 모든 성능 문제가 사라지는 것도 아니고, 충돌체까지 자동으로 적절해지는 것도 아니다. 합친 결과는 새로운 형상이므로 재질·텍스처, 위치·방향, 충돌 범위를 확인해야 한다.

| 구분 | 시각 메시(visual mesh) | 충돌 형상(collision geometry) |
|---|---|---|
| 목적 | 화면에 로봇을 그린다. | 접촉·충돌과 물리 계산에 사용한다. |
| 특징 | 자세한 곡면과 재질을 표현할 수 있다. | 단순한 모양으로 계산을 줄이는 경우가 많다. |
| 병합·단순화 때 확인 | 외형, 재질, 위치, 텍스처가 유지되는가? | 부딪혀야 할 부분을 감싸고 지나치게 복잡하지 않은가? |

따라서 최적화 순서는 “무조건 합치기”가 아니다. 먼저 어떤 형상을 줄일지 고르고, 시각용과 물리용을 구분해 수정한 뒤, 뷰포트에서 외형을 확인하고 충돌 표시와 간단한 관절 시뮬레이션으로 물리 형상을 검증한다. 자료에 나온 개수 변화는 특정 Robotiq 2F-140 에셋과 특정 작업 결과이므로 다른 모델의 성능 향상을 보장하는 수치로 옮겨 쓰지 않는다.

## 4. URDF 로봇을 USD로 가져와도 다시 확인할 것이 있다

URDF Importer는 로봇의 링크와 관절 관계, 메시 경로 등을 읽어 USD 장면 구조로 변환한다. ROS 2 패키지가 `robot_description`을 발행하고 있다면 파일을 직접 지정하는 대신 그 설명을 읽어올 수도 있다. 이 방법은 실제 로봇 소프트웨어가 제공하는 설명을 시뮬레이터로 연결하는 데 유용하다.

변환은 출발점이다. 링크와 관절의 이름 및 연결, 관절의 움직임 범위와 구동 방식, 질량·관성, 충돌 형상, 베이스 고정 여부가 의도와 맞는지 살펴야 한다. 로봇팔은 장면의 바닥에 고정된 베이스가 일반적이고, 이동로봇은 베이스가 움직일 수 있어야 한다. 모델과 Importer 설정이 맞지 않으면 팔 전체가 떠밀리거나, 기대한 관절이 움직이지 않을 수 있다.

ROS 2에서 설명을 읽어올 때는 ROS 패키지에 적힌 메시 경로와 Isaac Sim 내부의 ROS 2 Python 환경이 서로 맞는지도 중요하다. 시스템 ROS 2와 시뮬레이터 내장 Python이 다른 버전을 쓰면 GUI 브리지가 일부 동작해도 Importer 메뉴가 요구하는 ROS 2 서비스를 호출하지 못할 수 있다. 이 세부 사항은 설치 버전에 좌우되므로, 입문자는 우선 공개된 URDF 파일을 직접 가져오는 방법으로 구조를 익힌 후 ROS 2 노드 연결로 확장하는 편이 좋다.

## 5. 그리퍼를 붙이고 Variant로 구성을 고른다

로봇팔은 제품을 다루기 위한 손이나 도구가 필요하다. 로봇팔과 그리퍼 파일을 한 모델로 복사해 합쳐 버리면, 그리퍼를 바꾸거나 제거하고 싶은 경우 원본 에셋을 다시 만들어야 한다. 대신 로봇팔과 그리퍼를 별도 에셋으로 유지하고, 조립 관계를 상위 에셋에 기록하면 조합을 재사용하기 쉽다.

![로봇팔 끝에 그리퍼를 조립한 장면. 두 에셋은 따로 보관하고 연결 관계만 기록한다.](https://www.sssrobotics.com/images/articles/openusd-robot-asset-assembly/image-02-assembly.webp)

*로봇팔 끝에 그리퍼를 조립한 장면. 두 에셋은 따로 보관하고 연결 관계만 기록한다.*

로봇 어셈블러(Robot Assembler)는 로봇팔의 끝 관절과 그리퍼의 기준 링크를 짝지어 조립하는 도구다. 연결 위치와 방향을 정한 후 시뮬레이션해 그리퍼가 손목에 고정되어 움직이는지 확인한다. 안정된 조합은 USD Variant로 저장할 수 있다. Variant는 같은 에셋 안에서 선택 가능한 구성을 보관하는 기능이다. 예를 들어 “그리퍼 없음”과 “2F-140 그리퍼 장착”을 한 로봇의 선택지로 둘 수 있다.

```mermaid
flowchart LR
    A["UR10e 에셋"] --> C["Robot Assembler: 기준 링크 연결"]
    B["그리퍼 에셋"] --> C
    C --> D["조립 상태 시뮬레이션"]
    D --> E["Variant: 그리퍼 없음"]
    D --> F["Variant: 2F-140 장착"]
```

조립된 것처럼 보여도 연결이 올바르다고 단정할 수 없다. 로봇팔의 손목을 움직여 그리퍼가 떨어지거나 미끄러지는지, 그리퍼 자체 관절도 구동되는지 확인한다. 장착된 그리퍼 파일에 로봇 에셋 스키마가 없으면 어셈블러의 선택 목록에 나타나지 않을 수 있다. 이런 상황에서는 에셋 준비 상태와 호환성을 먼저 점검한다.

![같은 로봇팔 에셋에서 그리퍼 유무를 선택지로 바꾼다.](https://www.sssrobotics.com/images/articles/openusd-robot-asset-assembly/diagram-variant.svg)

*같은 로봇팔 에셋에서 그리퍼 유무를 선택지로 바꾼다.*

## 6. 장면에서는 Reference와 Payload를 목적에 맞게 쓴다

학습 장면은 로봇만 놓인 빈 공간이 아니다. 로봇, 받침대, 작업물, 바닥, 벽을 배치하고 각각의 관계를 관리해야 한다. 장면 안에 외부 에셋을 연결하면 같은 로봇 파일을 여러 장면에서 재사용할 수 있다.

Reference는 다른 USD 에셋을 장면에 연결해 그 구성을 불러오는 일반적인 방법이다. Payload도 외부 에셋을 연결하지만, 필요할 때만 내용을 불러오도록 큰 자산을 지연 로딩하는 데 사용할 수 있다. 둘 다 원본 파일을 장면에 복사해 새로 만드는 것과 다르며, 각각 목적과 로딩 방식이 다르다.

장면을 조립한 뒤에는 물리 검사 도구로 관절, 드라이브, 강체, 충돌체가 예상대로 구성됐는지 확인한다. 로봇이 작업대를 통과하거나 바닥으로 빠지면 위치·축·충돌체·질량을 차례로 확인한다. 복잡한 장면은 로봇 파일뿐 아니라 주변 환경 에셋의 물리 설정도 영향을 준다.

## 7. IK는 손끝 목표를 관절 움직임으로 바꾼다

역기구학(Inverse Kinematics, IK)은 로봇팔의 손끝이 도달할 위치를 주면, 각 관절이 어느 각도로 움직여야 하는지를 계산한다. 관절 각도를 하나씩 손으로 조절하는 대신 작업 공간의 목표를 기준으로 움직일 수 있어 물체에 다가가거나 손끝 자세를 잡는 데 편리하다.

![손끝 목표가 움직이면 어깨와 팔꿈치 각도가 함께 바뀐다.](https://www.sssrobotics.com/images/articles/openusd-robot-asset-assembly/diagram-ik.svg)

*손끝 목표가 움직이면 어깨와 팔꿈치 각도가 함께 바뀐다.*

IK가 답하는 질문은 “이 손끝 목표에 맞는 관절 자세가 있는가?”다. 기본 IK가 환경의 장애물까지 알아서 피한다는 뜻은 아니다. 계산된 팔이 작업대나 상자에 부딪히면 물리 충돌 때문에 움직임이 막힐 수 있다. 장애물 회피 경로가 필요하면 별도의 경로 계획과 충돌 검사를 함께 사용해야 한다.

```mermaid
flowchart LR
    A["목표 위치·방향"] --> B["IK 계산"]
    B --> C["관절 목표값"]
    C --> D["물리 시뮬레이션"]
    D --> E["도달·충돌·관절 한계 확인"]
    E -->|조정| A
```

목표가 로봇의 작업 범위 밖에 있으면 해가 없거나, 여러 가능한 자세 중 예상과 다른 자세가 선택될 수 있다. 따라서 처음에는 장애물이 없는 가까운 위치에서 목표를 옮겨 보고, 이후 작업물 주변의 충돌과 그리퍼 자세를 함께 확인한다.

![창고 장면에서 로봇팔이 상자에 접근한 모습. 주변 선반과 상자는 IK만으로 피할 수 없다.](https://www.sssrobotics.com/images/articles/openusd-robot-asset-assembly/image-03-warehouse.webp)

*창고 장면에서 로봇팔이 상자에 접근한 모습. 주변 선반과 상자는 IK만으로 피할 수 없다.*

## 8. 에셋 구성은 시뮬레이션에서 실물 로봇으로 이어지는 기반이다

OpenUSD의 층과 참조는 단지 파일을 깔끔하게 정리하는 데 그치지 않는다. 같은 로봇의 형상, 물리, 센서와 도구 구성을 분리해 관리하면 시뮬레이션, 시각화, 학습과 실제 시스템의 자산을 연결하는 과정에서 변경의 범위를 분명히 할 수 있다.

다만 시뮬레이션 자산이 정리되어 있다고 실제 로봇과 물리가 자동으로 일치하지는 않는다. 실제와 다른 질량·마찰·관절 한계·센서 위치는 Reality Gap을 만든다. 실제 데이터와 비교해 모델을 조정하고, 제어와 안전을 검증하는 과정이 필요하다. 이후 Sim-to-Real 학습에서 이 에셋 구조와 물리 확인이 바탕이 된다.

## 9. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["공개 URDF로 로봇팔 불러오기"] --> B["링크·관절·베이스 구조 확인"]
    B --> C["USD 형상·물리 층 점검"]
    C --> D["필요한 메시만 병합·검증"]
    D --> E["공개 그리퍼 에셋을 기준 링크에 조립"]
    E --> F["그리퍼 조합을 Variant로 선택"]
    F --> G["Reference·Payload로 작업 장면 구성"]
    G --> H["IK 목표를 옮기며 도달·충돌 확인"]
```

### 필요 환경

- OS와 GPU: 설치할 Isaac Sim 버전의 공식 시스템 요구사항을 만족하는 Linux PC와 NVIDIA GPU를 준비한다.
- Isaac Sim: URDF Importer, Physics Inspector, Robotics 도구를 사용할 수 있는 버전을 설치한다. 메뉴 이름은 버전별로 달라질 수 있다.
- 로봇 설명: 수업 전용 폴더 대신 [Universal Robots ROS 2 Description 공개 저장소](https://github.com/UniversalRobots/Universal_Robots_ROS2_Description)의 UR10e 설명 또는 다른 라이선스가 명확한 공개 URDF를 사용한다.
- 그리퍼: 공식 Isaac Sim 예제나 제조사가 공개한 로봇 에셋을 사용한다. 두 에셋이 Robot Assembler가 요구하는 스키마와 연결 정보를 갖는지 확인한다.
- ROS 2는 URDF 파일을 직접 가져오는 기본 학습에는 필수가 아니다. ROS 2 노드가 제공하는 robot description을 가져올 때는 Isaac Sim과 ROS 2의 공식 호환 조합을 맞춘다.

| 순서 | 목적 · 핵심 작업 | ✅ 성공 기준 |
|---|---|---|
| 1 | URDF를 불러와 링크, 관절, 베이스 고정 여부를 살핀다. | 모델이 올바른 자세로 표시되고 주요 관절이 계층에 보인다. |
| 2 | 외형과 충돌 형상을 구분하고 필요한 형상을 선택적으로 단순화한다. | 외형이 유지되고 충돌 표시가 로봇을 합리적으로 감싼다. |
| 3 | 공개 그리퍼를 로봇팔 끝 링크에 조립하고 Variant를 만든다. | 손목을 움직여도 그리퍼가 고정되고, 장착/미장착 구성을 전환할 수 있다. |
| 4 | 작업대와 물체를 Reference 또는 Payload로 구성한다. | 장면에서 로봇과 환경을 따로 관리할 수 있다. |
| 5 | IK 목표를 가까운 위치부터 움직이고 물리 충돌을 확인한다. | 손끝이 목표를 향해 움직이며 충돌과 도달 한계를 확인할 수 있다. |

**실습 점검 항목 / 확인할 점 / 결과 예시**

| 실습 점검 항목 | 확인할 점 | 결과 예시 |
|---|---|---|
| 공개 URDF와 Isaac Sim 버전에 맞는 가져오기 절차를 단계별로 정리한다. | 단위, 링크 이름, 관절축, 베이스 고정, 충돌체가 맞는지 확인한다. | 관절이 의도한 방향으로 움직이고 로봇이 장면에 안정적으로 놓인다. |
| URDF 모델과 그리퍼를 결합할 USD 구성 계획을 작성한다. | 원본 파일을 직접 덮어쓰지 않고 참조·Variant 구성을 사용하는지 본다. | 그리퍼를 선택적으로 켜고 끌 수 있는 로봇 에셋이다. |
| IK 목표와 충돌 확인을 위한 최소 검증 순서를 정리한다. | IK가 장애물 회피까지 보장한다고 가정하지 않는지 확인한다. | 빈 공간에서 목표에 도달하고, 장애물에 막히는 경우 원인을 구분한다. |

오류 발생 시 현재 단계, OS·Isaac Sim·ROS 2 버전, 에러 메시지 전문과 Stage의 관련 프림 경로를 기록한다. 공개 모델의 이름과 원하는 동작을 기준으로 원인을 점검한다.

## 10. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| URDF와 USD | URDF는 로봇의 링크·관절 설명에 초점을 둔다. USD는 장면 조립과 여러 구성의 재사용·확장까지 다룬다. |
| 시각 메시와 충돌 형상 | 시각 메시가 보인다고 충돌체가 있는 것은 아니다. 둘은 목적과 복잡도가 다르다. |
| Reference와 Payload | 둘 다 외부 에셋을 연결한다. Payload는 큰 에셋을 필요할 때 불러오는 용도에 특히 유용하다. |
| Reference와 복사 | Reference는 원본 자산과의 연결을 유지한다. 복사해 붙이면 원본 업데이트와 분리된다. |
| Variant와 별도 모델 파일 | Variant는 한 에셋에서 선택 가능한 구성을 관리한다. 각 구성을 독립 파일로 만드는 방식과 다르다. |
| IK와 경로 계획 | IK는 손끝 목표에 대한 관절 자세를 계산한다. 장애물을 피하는 이동 경로까지 자동으로 계획한다고 보장하지 않는다. |

## 11. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| OpenUSD | 3D 장면과 에셋을 계층·참조·레이어로 조립하고 확장하는 장면 기술이다. |
| Prim | USD 장면 안의 기본 구성 요소다. |
| Layer | 변경과 구성을 여러 파일에 나눠 저장하고 조합하는 단위다. |
| Reference | 외부 USD 에셋을 현재 장면에 연결해 재사용하는 관계다. |
| Payload | 필요할 때 로드할 수 있도록 외부 에셋을 연결하는 방식이다. |
| Override | 원본 에셋을 직접 바꾸지 않고 장면에서 특정 속성을 덮어쓰는 것이다. |
| Variant | 한 에셋 안에 저장한 선택 가능한 구성이다. |
| Mesh Merge | 여러 하위 메시를 합쳐 에셋의 표현 부담을 줄이는 최적화다. |
| Collision Geometry | 물리 충돌 계산을 위한 형상이다. |
| Robot Assembler | 로봇팔과 그리퍼 같은 로봇 구성요소의 연결을 돕는 도구다. |
| IK | 손끝 목표로부터 가능한 관절 위치를 계산하는 방법이다. |
| Reality Gap | 시뮬레이션과 실제 로봇 사이의 물리·센서·환경 차이다. |

### 스스로 점검하기

<details>
<summary>시각 메시를 하나로 합치면 충돌체도 자동으로 알맞아지는가?</summary>

아니다. 시각 메시와 충돌 형상은 별도 역할을 하므로, 병합 뒤 충돌 형상을 별도로 확인하고 물리 시뮬레이션을 시험해야 한다.

</details>

<details>
<summary>USD Reference를 사용하면 에셋 원본을 장면에 복사하는가?</summary>

아니다. 다른 USD 구성을 장면에 연결한다. 원본을 유지한 채 장면에 필요한 오버라이드를 적용할 수 있다.

</details>

<details>
<summary>Variant는 어떤 문제를 해결하는가?</summary>

그리퍼 장착/미장착과 같이 같은 로봇 에셋의 여러 선택 구성을 하나의 에셋 안에서 관리한다.

</details>

<details>
<summary>IK가 계산하면 로봇팔은 장애물을 자동으로 피하는가?</summary>

기본 IK는 목표에 도달할 관절 자세를 계산한다. 주변 장애물을 고려한 충돌 회피 경로는 별도의 계획·검증이 필요하다.

</details>

<details>
<summary>URDF를 USD로 변환하면 검증이 끝나는가?</summary>

아니다. 링크·관절·베이스 고정·물리 속성·충돌 형상이 의도대로 변환됐는지 시뮬레이션에서 확인해야 한다.

</details>

## 12. 다음 글

다음 글에서는 ROS 2 노드가 보내는 속도 명령을 Isaac Sim 로봇에 연결하고, 소프트웨어를 시뮬레이션으로 시험하는 SIL과 실제 로봇 컴퓨터를 포함하는 HIL을 비교한다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편) · 지금 읽는 글</summary>

1. [자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어](https://www.sssrobotics.com/archive/autonomous-robotics-foundations/)
2. [Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2](https://www.sssrobotics.com/archive/isaac-sim-first-mobile-robot/)
3. [URDF 로봇 모델을 Isaac Sim에 불러오고 센서 연결하기](https://www.sssrobotics.com/archive/urdf-robot-import-sensors/)
4. OpenUSD 로봇 에셋 구조와 로봇팔·그리퍼 조립 (이 글)
5. [ROS 2 로봇 제어와 SIL·HIL: 시뮬레이션에서 실제 컴퓨터까지](https://www.sssrobotics.com/archive/ros2-sil-hil-robot-control/)

</details>

<details>
<summary>파트 2. 영상 인식과 스트리밍 (6~8편)</summary>

6. [Isaac ROS 영상 분할: 재생 데이터에서 시뮬레이션 카메라까지](https://www.sssrobotics.com/archive/isaac-ros-segmentation-sil/)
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

- [NVIDIA DLI — Best Practices for Robotics and OpenUSD](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/index.html)
- [NVIDIA DLI — Anatomy of a Robot Asset Structure](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/01-anatomy-of-robot-asset-structure.html)
- [NVIDIA DLI — Asset Optimizations](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/03-asset-optimizations.html)
- [NVIDIA DLI — Import UR10e Robot Using the URDF Importer](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/04-import-ur10e-robot-urdf-importer.html)
- [NVIDIA DLI — Create a Variant of the UR10e Robot With the 2F-140 Gripper](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/05-create-variant-ur10e-robot-2f140-gripper.html)
- [NVIDIA DLI — Assembling a Robot Training Scene](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/06-assembling-robot-training-scene.html)
- [NVIDIA DLI — Control the Robot Using an IK Solver](https://docs.nvidia.com/learning/physical-ai/going-further-with-robotics/latest/best-practices-for-robotics-and-openusd/07-control-robot-ik-solver.html)
- [Universal Robots ROS 2 Description 공개 저장소](https://github.com/UniversalRobots/Universal_Robots_ROS2_Description)
