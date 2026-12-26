<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df781d88c02cd465aa25d94 -->

# OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기

> - **날짜 :** 2026-12-15
> - **내용 :** 로봇이 일할 작업 부스를 OpenUSD 방식으로 조립하며, 원본 파일을 고치지 않고 장면을 합치는 참조(reference)·지연 로딩(payload)·선택지(variant)·레이어(layer)의 차이를 설명한다. Kit 익스텐션으로 장면 정보를 읽고 바꾸는 작은 도구를 만드는 흐름을 초보자 눈높이로 정리한다.

학습일: 2026-12-15

---

## 요약

- OpenUSD는 장면을 한 파일에 몽땅 복사해 넣지 않는다. 로봇·작업대·컨베이어 같은 원본 파일을 "가리켜서" 합치고, 내가 바꾼 내용은 별도 층에 쌓는다. 그래서 원본을 망가뜨리지 않고 여러 사람이 함께 작업할 수 있다.
- 참조(reference)는 다른 파일의 물체를 장면에 불러오고, 지연 로딩(payload)은 크고 무거운 부분을 필요할 때만 불러오게 해 준다.
- 선택지(variant)는 "작업대 A형 / B형"처럼 한 물체에 여러 버전을 넣어 두고 골라 쓰게 하고, 레이어(layer)는 수정 내용을 원본과 분리해 저장한다.
- Kit 익스텐션은 Omniverse·Isaac Sim 앱에 내 기능을 추가하는 플러그인이다. 장면을 읽고 바꾸는 창을 만들 때는 켜고 끌 때의 정리와 "어느 레이어에 저장되는지"까지 책임져야 한다.

**English summary:** This note assembles a robot work booth with OpenUSD composition. It explains how references, payloads, variant sets, and layers combine assets without editing the originals, why edit targets and layer strength decide which value wins, and how a small Omniverse Kit extension reads and edits the stage while cleaning up its UI and callbacks on shutdown.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

16일차에는 로봇팔 하나의 관절과 학습을 봤다. 17일차에는 그 로봇이 들어가 일할 공간, 즉 작업 부스를 만든다. 4일차에 로봇 에셋을 OpenUSD로 조립하며 본 개념(Reference, Variant)을 장면 전체로 넓히고, 반복 작업을 도와줄 Kit 도구도 직접 만든다.

1절에서 장면의 기본 단위를 보고, 2~4절에서 참조·지연 로딩·레이어·선택지를 하나씩 살핀다. 5절에서 실제로 부스를 조립하는 구조를 보고, 6~7절은 Kit 익스텐션의 구조와 장면을 읽는 창이다. 8절에서 흔한 문제를 정리하고, 9절의 실습 로드맵으로 마무리한다.

## 1. 장면의 기본 단위: Stage와 Prim

### 장면은 나무 구조다

OpenUSD 장면은 폴더처럼 계층을 이룬다. 장면 전체를 담는 작업 공간을 Stage, 그 안의 각 요소(로봇, 바닥, 조명, 카메라)를 Prim이라고 한다. Prim은 `/World/Booth/Robot`처럼 경로로 부른다.

| 개념 | 쉽게 말하면 | 예 |
|---|---|---|
| Stage | 지금 열어 둔 장면 전체 | 작업 부스 장면 |
| Prim | 장면 안의 물체 하나 또는 묶음 | `/World/Booth/Table` |
| 속성(attribute) | Prim이 가진 값 | 위치, 색, 질량 |
| 관계(relationship) | 다른 Prim을 가리키는 연결 | 이 물체에 쓸 재질 |
| 레이어(layer) | 장면 내용을 적어 둔 파일 한 장 | `booth_edit.usda` |
| 합성 규칙(composition arc) | 다른 파일 내용을 장면에 합치는 방법 | 참조, 지연 로딩, 선택지 |

### 복사하지 않고 합친다

다른 3D 형식은 보통 모든 물체를 한 파일에 복사해 넣는다. 그러면 로봇 모델이 업데이트될 때마다 그 로봇을 쓰는 모든 장면을 다시 고쳐야 한다. OpenUSD는 원본 파일을 가리키는 "링크"를 장면에 두고, 장면을 열 때 내용을 합쳐 보여 준다. 원본이 바뀌면 그 원본을 가리키는 모든 장면에 자동으로 반영된다. 이것이 OpenUSD가 협업과 큰 장면에 강한 이유다.

## 2. 참조(Reference)와 지연 로딩(Payload)

### 참조: 다른 파일의 물체를 불러온다

참조(reference)는 다른 USD 파일의 Prim을 지금 장면에 합쳐 넣는 규칙이다. 작업대 파일, 로봇 파일을 따로 관리하고, 부스 장면에서는 "작업대는 여기, 로봇은 저기"처럼 배치만 적는다.

### 지연 로딩: 무거운 것은 필요할 때만

지연 로딩(payload)도 다른 파일 내용을 합치지만, 장면을 열 때 그 부분을 불러올지 말지 고를 수 있다. 공장 전체 장면을 열 때 지금 작업하지 않는 구역의 무거운 설비까지 다 불러오면 느려진다. 그런 부분을 payload로 두면 필요할 때만 불러온다.

| 특징 | 참조(reference) | 지연 로딩(payload) |
|---|---|---|
| 다른 파일 내용을 합치나 | 합친다. | 합친다. |
| 불러오기 선택 | 항상 함께 불러온다. | 불러오기·내리기를 고를 수 있다. |
| 어울리는 곳 | 늘 필요한 작은 부품 | 크고 가끔 필요한 부분 |
| 문제 생기면 볼 곳 | 파일 경로, 대상 Prim | 불러온 상태인지, 파일 경로 |

payload가 항상 더 좋은 것은 아니다. 늘 쓰는 작은 부품을 payload로 두면 매번 불러오는 수고만 늘어난다. 크기와 쓰는 빈도로 고른다.

## 3. 레이어: 원본은 그대로, 수정은 따로

### 투명 필름을 겹치는 것처럼

레이어(layer)는 투명 필름 여러 장을 겹쳐 그림을 보는 것과 비슷하다. 맨 아래에 원본 에셋이 있고, 그 위에 "로봇 위치를 옮긴다", "조명을 밝게 한다" 같은 수정 내용을 적은 필름을 올린다. 위 필름을 빼면 원본 그대로 돌아온다. 원본 파일을 직접 고치지 않으므로 이를 비파괴 편집(non-destructive editing)이라고 한다.

![위 레이어를 올리면 로봇의 위치가 바뀌고, 빼면 아래 값으로 돌아온다.](https://www.sssrobotics.com/images/articles/openusd-workbooth-kit-extension/diagram-layers.svg)

*위 레이어를 올리면 로봇의 위치가 바뀌고, 빼면 아래 값으로 돌아온다.*

### 같은 값이 여러 곳에 있으면 누가 이기나

같은 속성(예: 로봇의 x 위치)에 여러 레이어가 서로 다른 값을 적어 두면, 더 강한 쪽 값이 최종 장면에 보인다. 레이어 목록에서 위에 있는 레이어가 아래 레이어보다 강하다. 합성 규칙끼리도 우선순위가 있어, 보통 내 장면에 직접 적은 값(local)이 선택지·참조·지연 로딩으로 들어온 값보다 강하다. 이 순서는 영어 앞 글자를 따서 흔히 LIVRPS(Local, Inherits, VariantSets, References, Payloads, Specializes)로 외운다.

### 수정이 안 보일 때

"분명히 바꿨는데 안 바뀐다"는 대부분 아래 넷 중 하나다.

| 확인할 것 | 뜻 |
|---|---|
| 편집 대상(edit target) | 지금 수정이 어느 레이어에 기록되고 있는가 |
| 레이어가 장면에 들어 있나 | 레이어를 만들기만 하고 장면에 추가하지 않았는가 |
| 꺼진(mute) 레이어인가 | 임시로 꺼 둔 레이어는 반영되지 않는다. |
| 더 강한 값이 있나 | 위쪽 레이어가 같은 속성을 덮고 있는가 |

### 안전한 편집 순서

| 단계 | 목적 |
|---|---|
| 원본 에셋은 건드리지 않는다. | 다른 장면이 함께 쓰는 원본을 보호한다. |
| 프로젝트 레이어를 새로 만든다. | 이번 작업의 수정만 따로 담는다. |
| 편집 대상을 그 레이어로 정한다. | 수정이 원하는 곳에 기록되게 한다. |
| 저장하고 다시 연다. | 저장된 결과가 의도대로 합쳐지는지 확인한다. |

## 4. 선택지(Variant): 한 물체에 여러 버전을 넣어 둔다

### 파일을 복사하지 않고 버전을 고른다

선택지 묶음(variant set)은 한 Prim 안에 여러 대안을 넣어 두고, 그중 하나를 골라 쓰게 하는 규칙이다. 예를 들어 작업대에 "높은 형 / 낮은 형", 부스에 "배치안 A / B" 같은 선택지를 둘 수 있다. 4일차에는 로봇팔에 그리퍼 종류를 선택지로 넣었다.

![벽과 로봇은 그대로 두고 작업대와 의자의 배치만 선택지로 바꾼다.](https://www.sssrobotics.com/images/articles/openusd-workbooth-kit-extension/diagram-variant.svg)

*벽과 로봇은 그대로 두고 작업대와 의자의 배치만 선택지로 바꾼다.*

```mermaid
flowchart LR
    A["작업대 Prim"] --> B["선택지 묶음: 크기"]
    B --> C["높은 형"]
    B --> D["낮은 형"]
    A --> E["선택지 묶음: 장비"]
    E --> F["컨베이어 있음"]
    E --> G["컨베이어 없음"]
```

파일을 버전별로 복사해 두면 공통 부분을 고칠 때마다 모든 복사본을 고쳐야 한다. 선택지로 두면 공통 부분은 한 번만 고치고, 다른 부분만 버전별로 관리한다.

### 선택지를 바꾼 뒤 확인할 것

선택지를 바꾸면 그 아래 물체 구성이 통째로 바뀐다. 바뀐 버전에서도 물리 속성, 충돌 형상, 로봇과의 연결이 제대로 되어 있는지 확인한다. 보이는 모양만 바뀌고 충돌 형상은 예전 그대로인 실수가 흔하다.

## 5. 작업 부스를 조립한다

### 부스 장면의 구조

수업 실습은 바닥·부스·설비·로봇 에셋을 하나의 장면으로 조합한다. 따라 할 때는 아래처럼 역할별로 나눠 두면 관리하기 쉽다(경로는 설명용 예시다).

![벽, 작업대, 사람 모형, 이동형 로봇을 조립한 부스 장면.](https://www.sssrobotics.com/images/articles/openusd-workbooth-kit-extension/image-01-booth.webp)

*벽, 작업대, 사람 모형, 이동형 로봇을 조립한 부스 장면.*

```text
/World
  /Environment          바닥·조명
  /Booth                프로젝트 레이어에서 배치
    /Table              참조
    /Robot              참조 (로봇 에셋 파일)
    /Conveyor           지연 로딩 또는 참조
    /Lights
```

```mermaid
flowchart TB
    A["부스 장면 파일"] --> B["작업대 파일 참조"]
    A --> C["로봇 파일 참조"]
    A --> D["컨베이어 파일 지연 로딩"]
    A --> E["프로젝트 수정 레이어"]
```

### 에셋마다 확인할 것

여러 파일을 합칠 때 가장 흔한 문제는 서로 "기준"이 다른 것이다.

| 확인할 것 | 어긋나면 |
|---|---|
| 단위(미터인지 센티미터인지) | 로봇이 100배 크거나 작게 보인다. |
| 위쪽 축(Y-up / Z-up) | 물체가 옆으로 누워 있다. |
| 원점 위치 | 물체가 바닥 아래나 공중에 놓인다. |
| 최상위 Prim | 참조했는데 아무것도 안 보인다. |

## 6. Kit 익스텐션: 앱에 내 기능을 더한다

### 익스텐션이란

Omniverse Kit은 Isaac Sim 같은 앱의 바탕이 되는 플랫폼이고(8일차), 익스텐션(extension)은 그 앱에 기능을 추가하는 플러그인 묶음이다. Isaac Sim의 많은 메뉴도 사실 익스텐션이다. 반복 작업(예: 부스의 모든 로봇 위치 목록 보기, 선택지 한 번에 바꾸기)을 버튼 하나로 하고 싶을 때 직접 만든다.

### 구성 요소

| 구성 | 맡는 일 |
|---|---|
| `extension.toml` | 익스텐션 이름, 필요한 다른 익스텐션, 시작할 Python 모듈 |
| Python 모듈 | 켜질 때(startup)와 꺼질 때(shutdown) 할 일 |
| UI 코드 | 창, 버튼, 목록, 값 표시 |
| USD API | 장면을 탐색하고 값을 읽거나 바꾼다. |

### 켤 때 만든 것은 끌 때 치운다

익스텐션이 켜질 때 창을 만들고 이벤트(예: "선택한 물체가 바뀌면 알려 줘")를 구독했다면, 꺼질 때 창을 닫고 구독을 해제해야 한다. 안 그러면 익스텐션을 껐다 켤 때마다 창이 하나씩 늘어나거나, 이미 사라진 창에 알림이 가서 오류가 난다.

```python
# 구조만 보여 주는 예시
import omni.ext
import omni.ui as ui

class BoothToolExtension(omni.ext.IExt):
    def on_startup(self, ext_id):
        self._window = ui.Window("Booth Tool", width=300, height=200)
        # 버튼·목록 만들기, 이벤트 구독

    def on_shutdown(self):
        # 이벤트 구독 해제
        if self._window:
            self._window.destroy()
            self._window = None
```

## 7. 장면을 읽고 바꾸는 창 만들기

### 항상 "지금 열린 장면"을 가져온다

사용자가 다른 장면을 열 수 있으므로, 익스텐션은 버튼을 누를 때마다 현재 장면을 새로 가져와야 한다. 익스텐션이 켜질 때 한 번 저장해 둔 장면을 계속 쓰면, 이미 닫힌 장면을 들여다보는 오류가 난다.

```python
import omni.usd

stage = omni.usd.get_context().get_stage()   # 지금 열린 장면
for prim in stage.Traverse():                  # 모든 Prim 둘러보기
    if prim.GetName().startswith("Robot"):
        print(prim.GetPath())
```

### 바꿀 때는 어느 레이어에 적히는지 보여 준다

장면을 바꾸는 버튼은 수정이 어느 레이어에 기록되는지 분명해야 한다. 편집 대상이 원본 에셋 레이어로 잡혀 있으면, 버튼 하나로 공유 원본을 고쳐 버릴 수 있다. 창에 현재 편집 대상 레이어 이름을 표시하고, 프로젝트 레이어에만 쓰도록 한다. 선택한 Prim 경로와 마지막 작업 결과도 화면에 보여 주면 처음 쓰는 사람도 무엇이 바뀌었는지 알 수 있다.

## 8. 흔한 문제

| 증상 | 먼저 볼 곳 |
|---|---|
| 참조한 물체가 안 보인다 | 파일 경로, 최상위 Prim, 꺼진 레이어 |
| 수정이 저장되지 않는다 | 편집 대상, 레이어 저장 여부, 파일 쓰기 권한 |
| 선택지를 바꿔도 그대로다 | 선택지 묶음 경로, 더 강한 값이 덮는지 |
| 익스텐션이 목록에 없다 | 익스텐션 폴더 경로, `extension.toml` 이름 |
| 켜면 오류가 난다 | 필요한 익스텐션 선언, 콘솔 로그 |
| 창이 여러 개 생긴다 | 끌 때 창 정리를 했는지 |
| 엉뚱한 장면을 읽는다 | 현재 장면을 매번 새로 가져오는지 |

## 9. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["에셋 파일 준비"] --> B["단위·위쪽 축·원점 확인"]
    B --> C["부스 장면에 참조·지연 로딩"]
    C --> D["프로젝트 레이어에서 배치 수정"]
    D --> E["선택지 묶음 만들고 전환"]
    E --> F["익스텐션 템플릿 생성"]
    F --> G["장면 목록 창 만들기"]
    G --> H["껐다 켜기·저장 후 다시 열기 확인"]
```

### 필요 환경

- OS·GPU: Ubuntu 또는 Windows와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1을 기준으로 했다.
- 에셋: Isaac Sim에 포함된 공개 에셋(작업대·로봇팔·컨베이어 등). 수업 전용 장면 대신 공개 에셋으로 같은 구조를 만든다.
- 익스텐션 템플릿: Isaac Sim 또는 Kit의 Extension Manager에서 새 익스텐션을 만드는 기능을 쓴다. 메뉴 이름은 버전에 따라 다를 수 있다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 에셋 기준 확인 | 각 파일의 단위·위쪽 축·원점 확인 | 합쳤을 때 크기와 방향이 맞다. |
| 2 | 부스 조립 | 작업대·로봇은 참조, 무거운 설비는 지연 로딩 | 부스 장면에 모두 보이고 원본 파일은 그대로다. |
| 3 | 비파괴 편집 | 프로젝트 레이어를 편집 대상으로 정하고 배치 수정 | 레이어를 끄면 원래 배치로 돌아간다. |
| 4 | 선택지 | 작업대에 선택지 묶음 2개 버전 만들기 | 전환할 때마다 모양과 충돌 형상이 함께 바뀐다. |
| 5 | 익스텐션 | 템플릿으로 생성, 장면 Prim 목록 창 구현 | 버튼을 누르면 현재 장면의 로봇 목록이 보인다. |
| 6 | 정리 확인 | 익스텐션 끄고 켜기 반복, 저장 후 다시 열기 | 창이 하나만 생기고, 다시 열어도 선택지가 유지된다. |

⚠️ 편집 대상이 원본 레이어로 잡힌 채 수정하면 원본 파일이 바뀐다. 3단계에서 편집 대상을 꼭 먼저 확인한다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 부스 장면의 모든 참조·지연 로딩 경로를 출력하는 Python 스크립트 | 지금 열린 장면을 쓰는지 | Prim 경로와 원본 파일 경로 표 |
| 선택한 Prim의 선택지 묶음과 현재 선택을 보여 주고 바꾸는 익스텐션 창 | 프로젝트 레이어에만 쓰는지, 끌 때 정리하는지 | 드롭다운으로 선택지를 바꾸면 장면이 바뀐다. |
| 장면의 단위·위쪽 축을 검사해 맞지 않는 에셋을 알려 주는 점검 스크립트 | 참조된 파일까지 검사하는지 | 기준이 다른 에셋 목록 |

막히면 AI에게 "지금 단계 + OS·Isaac Sim 버전 + 실행한 코드 + 콘솔 에러 메시지 전문"을 함께 주고 물어본다.

## 10. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 참조 vs 지연 로딩 | 둘 다 다른 파일을 합치지만, 지연 로딩은 불러올지 말지 고를 수 있다. |
| 레이어 vs 선택지 | 레이어는 수정 내용을 따로 쌓는 층, 선택지는 한 물체의 여러 버전 중 하나를 고르는 것이다. |
| 복사 vs 참조 | 복사는 원본이 바뀌어도 반영되지 않고, 참조는 원본 변경이 자동으로 반영된다. |
| 편집 대상 vs 저장 | 편집 대상은 수정이 기록될 레이어이고, 저장은 그 레이어를 파일로 쓰는 일이다. |
| 레이어 순서 vs 합성 규칙 우선순위 | 위 레이어가 아래보다 강하고, 규칙끼리는 LIVRPS 순서로 강약이 정해진다. |
| 익스텐션 켜기 vs 끄기 | 켤 때 만든 창과 구독은 끌 때 반드시 정리한다. |
| 보이는 모양 vs 충돌 형상 | 선택지로 모양만 바뀌고 충돌 형상이 그대로면 물리 결과가 틀린다. |

## 11. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Stage | 지금 열린 USD 장면 전체를 담는 작업 공간이다. |
| Prim | 장면 안의 물체나 묶음 하나로, 경로로 부른다. |
| 레이어(layer) | 장면 내용을 적은 USD 파일 한 장으로, 여러 장을 겹쳐 장면을 만든다. |
| 합성 규칙(composition arc) | 다른 파일이나 버전의 내용을 장면에 합치는 방법이다. |
| 참조(reference) | 다른 파일의 Prim을 장면에 합치는 규칙이다. |
| 지연 로딩(payload) | 다른 파일 내용을 합치되, 불러오기를 선택할 수 있는 규칙이다. |
| 선택지 묶음(variant set) | 한 Prim에 여러 버전을 넣고 하나를 골라 쓰는 규칙이다. |
| 비파괴 편집 | 원본을 고치지 않고 수정을 별도 레이어에 쌓는 방식이다. |
| 편집 대상(edit target) | 지금 수정 내용이 기록되는 레이어다. |
| LIVRPS | 합성 규칙의 강약 순서(Local, Inherits, VariantSets, References, Payloads, Specializes)다. |
| Kit 익스텐션 | Omniverse Kit 기반 앱에 기능을 추가하는 플러그인 묶음이다. |
| `extension.toml` | 익스텐션의 이름·의존성·시작 모듈을 적는 설정 파일이다. |

### 스스로 점검하기

<details>
<summary>OpenUSD가 물체를 복사하지 않고 참조로 합치면 무엇이 좋은가?</summary>

원본이 바뀌면 그 원본을 참조하는 모든 장면에 자동으로 반영된다. 원본은 한 곳에서만 관리하고 여러 사람이 각자 장면을 만들 수 있다.

</details>

<details>
<summary>참조와 지연 로딩은 언제 각각 쓰는가?</summary>

늘 필요한 작은 부품은 참조로, 크고 가끔만 필요한 부분은 불러오기를 고를 수 있는 지연 로딩으로 둔다.

</details>

<details>
<summary>원본 파일을 보호하면서 부스 안 로봇 위치만 옮기려면 어떻게 하나?</summary>

프로젝트 레이어를 만들어 편집 대상으로 정한 뒤 그 레이어에서 위치를 바꾼다. 원본 에셋 레이어는 건드리지 않는다.

</details>

<details>
<summary>분명히 값을 바꿨는데 장면에 반영되지 않을 때 무엇을 확인하나?</summary>

수정이 어느 레이어에 기록됐는지(편집 대상), 그 레이어가 장면에 들어 있는지, 꺼져 있지 않은지, 더 강한 레이어나 규칙이 같은 값을 덮고 있는지 확인한다.

</details>

<details>
<summary>선택지를 바꾼 뒤 모양 말고도 확인해야 할 것은?</summary>

물리 속성, 충돌 형상, 로봇과의 연결이 바뀐 버전에서도 맞는지 확인한다. 모양만 바뀌고 충돌 형상은 예전 그대로일 수 있다.

</details>

<details>
<summary>익스텐션을 끌 때 무엇을 정리해야 하는가?</summary>

켤 때 만든 창을 닫고, 구독한 이벤트를 해제한다. 정리하지 않으면 껐다 켤 때 창이 늘어나거나 사라진 창에 알림이 가서 오류가 난다.

</details>

## 12. 다음 글

18일차에는 지금까지 따로 배운 기능을 하나의 미션으로 묶는다. 이동로봇이 Nav2로 이동하고, 정해진 위치에 정렬·도킹한 뒤, 카메라로 컵을 찾아 로봇팔로 집어 놓는 과정을 순서대로 연결하고, 단계 사이의 넘겨주기와 실패 처리를 설계한다.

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
<summary>파트 5. 디지털 트윈과 작업 통합 (17~22편) · 지금 읽는 글</summary>

17. OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기 (이 글)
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

- [Learn OpenUSD (NVIDIA)](https://docs.nvidia.com/learn-openusd/latest/index.html)
- [OpenUSD 공식 용어집](https://openusd.org/release/glossary.html)
- [Omniverse Kit 매뉴얼 — Extensions](https://docs.omniverse.nvidia.com/kit/docs/kit-manual/latest/guide/extensions_basic.html)
- [NVIDIA Isaac Sim 5.1 공식 문서](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/index.html)
