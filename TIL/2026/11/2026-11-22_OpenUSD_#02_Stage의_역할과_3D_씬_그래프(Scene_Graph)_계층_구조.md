<!-- notion-to-github-managed -->
<!-- notion-page-id: 420d9e129df78066b41fe79f70458698 -->
<!-- notion-last-edited-time: 2026-11-29T14:06:00.000Z -->

# OpenUSD #02 | Stage의 역할과 3D 씬 그래프(Scene Graph) 계층 구조

> - **날짜 :** 2026-11-22
> - **내용 :** OpenUSD의 핵심 컨테이너인 Stage의 역할과 3D 씬 그래프(Scene Graph) 계층 구조를 이해하기 쉽게 정리합니다.

---

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://prod-files-secure.s3.us-west-2.amazonaws.com/053a3902-4b0e-4c75-b020-20b08f181a9d/2b487992-2066-420e-bfd5-b141fe58470e/image.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&amp;X-Amz-Credential=ASIAZI2LB4662FTXR54V%2F20261202%2Fus-west-2%2Fs3%2Faws4_request&amp;X-Amz-Date=20261202T035155Z&amp;X-Amz-Expires=3600&amp;X-Amz-Security-Token=IQoJb3JpZ2luX2VjEHsaCXVzLXdlc3QtMiJHMEUCIEX8RsUz%2FQkbPFCOIC%2BDa6zQGtIrOALvk3dy2kL63b%2FlAiEAogE7t4eR2RNe7Tz94oWBfcmunYnbQR1nJORjSV6O6cEq%2FwMIRBAAGgw2Mzc0MjMxODM4MDUiDK%2B%2F0JUuR4ZCPrXOtircA4RT6zLWIu4o5Po4ulyniNVyO09Ywiaq46o6wfPt7fktUciCOw3CKpB69AuyAOdzpJq0r9t9vVn8zA4C%2BTdcIIkBtlBo5ttbaz4v2AGH%2F93qfMV5kAhp4C1h1zLc8wcwK9ydYAH3pHeAoR%2FN6bA2%2B8KSuIAqX%2Bp8TKtNs85n%2FkYcfpSXd0rmspPZe3dITskJwoK03ggPnSunQ3bYhXQ56DX2lZxBWF00kmegVz9Ui5V0dUT8ttZgQx4rqqC9X2FJApqtsyTqJrzdasZr4ilI5rbbTuSN68gp1pCqE4n%2FIJAu5zwErc2qTQT29IS%2FC3Ex%2Fq4915oAk4Y93Cd7wD%2BLdM3ga5YSd5%2BIHzd%2BqBuGsbVjStztGKfl0xqhukgRgUcyPfTAj4KrFEKROgYrGizdidoFuG3I%2F5MgW647MeWD7mEkWCDl9mN9t2qgpv%2FNGgRcf4vW8rEUdPEcGi5l%2BzQLyJktdfyYRyqbg4mRNpUcc3Q8%2FcKkEeca04w0CMHDYSC7UaO5LR%2Bb5LFF0QXZZqzBY1EJnWvZmP%2FZmE3NC%2FSqOw1GzUTzWPyBu1qHf%2B7aqiMNmVEZSgh%2Fw5pdfoncCcpSudpoHNMGUJTyNpvoCRH9mACiwFzQm544RvYzaih4MOiUvtgGOqUB8iv7xd1DMD95%2FIq5SYjh2V1sksl5cWODG33cXGDRIC2MsiyQXzyYcgCsPXSGXdPImllfu6PE89vX8f8FeZ4%2FgOIR1wkZV9dc24sBeSRxPzodcRVZFDbDYhzNYr14fBmaay%2BgDm4LjWBFMWamNSKb3wuP%2BvpTzc3RFqi8%2Bm%2FixOEWahl7%2BFnQtbSAnFaFkLUBY4HyxhkX0OfXP%2BacQZwiZTfRy%2B%2Fj&amp;X-Amz-Signature=128802933f11c93e253e433fede5acc598f3a95e95700168244eee81b24c07cc&amp;X-Amz-SignedHeaders=host&amp;x-amz-checksum-mode=ENABLED&amp;x-id=GetObject"><img src="https://prod-files-secure.s3.us-west-2.amazonaws.com/053a3902-4b0e-4c75-b020-20b08f181a9d/2b487992-2066-420e-bfd5-b141fe58470e/image.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Content-Sha256=UNSIGNED-PAYLOAD&amp;X-Amz-Credential=ASIAZI2LB4662FTXR54V%2F20261202%2Fus-west-2%2Fs3%2Faws4_request&amp;X-Amz-Date=20261202T035155Z&amp;X-Amz-Expires=3600&amp;X-Amz-Security-Token=IQoJb3JpZ2luX2VjEHsaCXVzLXdlc3QtMiJHMEUCIEX8RsUz%2FQkbPFCOIC%2BDa6zQGtIrOALvk3dy2kL63b%2FlAiEAogE7t4eR2RNe7Tz94oWBfcmunYnbQR1nJORjSV6O6cEq%2FwMIRBAAGgw2Mzc0MjMxODM4MDUiDK%2B%2F0JUuR4ZCPrXOtircA4RT6zLWIu4o5Po4ulyniNVyO09Ywiaq46o6wfPt7fktUciCOw3CKpB69AuyAOdzpJq0r9t9vVn8zA4C%2BTdcIIkBtlBo5ttbaz4v2AGH%2F93qfMV5kAhp4C1h1zLc8wcwK9ydYAH3pHeAoR%2FN6bA2%2B8KSuIAqX%2Bp8TKtNs85n%2FkYcfpSXd0rmspPZe3dITskJwoK03ggPnSunQ3bYhXQ56DX2lZxBWF00kmegVz9Ui5V0dUT8ttZgQx4rqqC9X2FJApqtsyTqJrzdasZr4ilI5rbbTuSN68gp1pCqE4n%2FIJAu5zwErc2qTQT29IS%2FC3Ex%2Fq4915oAk4Y93Cd7wD%2BLdM3ga5YSd5%2BIHzd%2BqBuGsbVjStztGKfl0xqhukgRgUcyPfTAj4KrFEKROgYrGizdidoFuG3I%2F5MgW647MeWD7mEkWCDl9mN9t2qgpv%2FNGgRcf4vW8rEUdPEcGi5l%2BzQLyJktdfyYRyqbg4mRNpUcc3Q8%2FcKkEeca04w0CMHDYSC7UaO5LR%2Bb5LFF0QXZZqzBY1EJnWvZmP%2FZmE3NC%2FSqOw1GzUTzWPyBu1qHf%2B7aqiMNmVEZSgh%2Fw5pdfoncCcpSudpoHNMGUJTyNpvoCRH9mACiwFzQm544RvYzaih4MOiUvtgGOqUB8iv7xd1DMD95%2FIq5SYjh2V1sksl5cWODG33cXGDRIC2MsiyQXzyYcgCsPXSGXdPImllfu6PE89vX8f8FeZ4%2FgOIR1wkZV9dc24sBeSRxPzodcRVZFDbDYhzNYr14fBmaay%2BgDm4LjWBFMWamNSKb3wuP%2BvpTzc3RFqi8%2Bm%2FixOEWahl7%2BFnQtbSAnFaFkLUBY4HyxhkX0OfXP%2BacQZwiZTfRy%2B%2Fj&amp;X-Amz-Signature=128802933f11c93e253e433fede5acc598f3a95e95700168244eee81b24c07cc&amp;X-Amz-SignedHeaders=host&amp;x-amz-checksum-mode=ENABLED&amp;x-id=GetObject" alt="OpenUSD #02 | Stage의 역할과 3D 씬 그래프(Scene Graph) 계층 구조" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<strong>• Youtube : </strong>
<a href="https://www.youtube.com/@sssrobotics"><u>https://www.youtube.com/@sssrobotics</u></a>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/02_OpenUSD-02-Stage%EC%9D%98-%EC%97%AD%ED%95%A0%EA%B3%BC-3D-%EC%94%AC-%EA%B7%B8%EB%9E%98%ED%94%84.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/02_OpenUSD-02-Stage%EC%9D%98-%EC%97%AD%ED%95%A0%EA%B3%BC-3D-%EC%94%AC-%EA%B7%B8%EB%9E%98%ED%94%84.png" alt="OpenUSD #02 | Stage의 역할과 3D 씬 그래프(Scene Graph) 계층 구조" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<div class="notion-callout" style="box-sizing:border-box;display:block;width:100%;max-width:100%;margin:1.1rem 0;padding:1rem 1.25rem;background:rgba(255,255,255,.075);border:1px solid rgba(255,255,255,.12);border-left:4px solid #76b900;border-radius:10px;color:inherit;line-height:1.55;"><div class="notion-callout-layout" style="display:flex;align-items:flex-start;gap:.65rem;width:100%;min-width:0;"><span class="notion-callout-icon" aria-hidden="true">📌</span><div class="notion-callout-content" style="box-sizing:border-box;flex:1 1 auto;min-width:0;width:100%;"><strong>안녕하세요!<br>
S급 로봇 연구소(SSS Robotics)입니다. 🤖</strong><p style="margin:.35rem 0 .75rem;line-height:1.55;">지난 EP.01에서는 OpenUSD를 사용하는 이유와 주요 장점에 대해 알아보았습니다.<br>
이번 EP.02에서는 OpenUSD의 가장 기본적인 구성 요소 중 하나인 <strong>Stage(스테이지) </strong>에 대해 살펴보겠습니다.</p>
<p style="margin:.35rem 0 .75rem;line-height:1.55;">3D 환경에서 여러 모델과 오브젝트, 조명, 카메라 등을 하나의 장면으로 구성하려면 어떻게 해야 할까요?</p>
<p style="margin:.35rem 0 .75rem;line-height:1.55;"><strong>OpenUSD에서는 이러한 장면을 구성하고 관리하는 중심 역할을 Stage가 담당</strong>합니다.</p>
<p style="margin:.35rem 0 .75rem;line-height:1.55;">이번 글에서는 Stage의 개념부터 작동 방식, 실제 활용 사례까지 차근차근 알아보겠습니다.</p>
</div></div></div>

---

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/03_OpenUSD-02-Stage%EC%9D%98-%EC%97%AD%ED%95%A0%EA%B3%BC-3D-%EC%94%AC-%EA%B7%B8%EB%9E%98%ED%94%84.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/03_OpenUSD-02-Stage%EC%9D%98-%EC%97%AD%ED%95%A0%EA%B3%BC-3D-%EC%94%AC-%EA%B7%B8%EB%9E%98%ED%94%84.png" alt="OpenUSD #02 | Stage의 역할과 3D 씬 그래프(Scene Graph) 계층 구조" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<a name="notion-heading-420d9e129df7809c916cdc52e8ae5f7a"></a>

# 📚 목차 (Contents)

- [📚 목차 (Contents)](#notion-heading-420d9e129df7809c916cdc52e8ae5f7a)
- [📖 오늘의 진행 내용 (Today's Topics)](#notion-heading-420d9e129df78093bf94fbf4da94ec65)
    - [📕 1. OpenUSD의 Stage란 무엇일까요?](#notion-heading-420d9e129df780c7884cfc759001566c)
        - [📄 1-1. Stage와 USD 파일의 관계](#notion-heading-420d9e129df780f99d49c52c39ad0927)
    - [📕 2. Stage는 어떻게 작동할까요?](#notion-heading-420d9e129df780f5aaa3fa700e91a43f)
        - [📄 2-1. Scene Graph와 Prim의 구성](#notion-heading-420d9e129df780579b50df0a95783222)
        - [📄 2-2. Composition을 통한 데이터 통합](#notion-heading-420d9e129df780578424c2a5301636bb)
    - [📕 3. Stage의 주요 기능](#notion-heading-420d9e129df780e8a5d4e839948cf332)
        - [📄 3-1. Stage 생성 및 불러오기 (Create & Open)](#notion-heading-420d9e129df780449038f36a03fd63ab)
        - [📄 3-2. Prim 접근 및 수정 (Access & Modify)](#notion-heading-420d9e129df7807daa19eb0cbf2ad581)
        - [📄 3-3. Scene Graph 탐색 (Scene Graph Traversal)](#notion-heading-420d9e129df780c99793d2817598e156)
        - [📄 3-4. 데이터 저장 및 관리 (Save & Manage)](#notion-heading-420d9e129df78085a4dbef6b8bf90296)
    - [📕 4. Stage의 실제 활용 사례](#notion-heading-420d9e129df780a99a48c3097df146b8)
        - [📄 4-1. 로보틱스 및 Physical AI](#notion-heading-420d9e129df78046b1f1dbbaae678e50)
        - [📄 4-2. 디지털 트윈 (Digital Twin)](#notion-heading-420d9e129df7800bbfc0dcafbe61074b)
        - [📄 4-3. 대규모 3D 프로젝트](#notion-heading-420d9e129df78091803ae2a665b6c89d)
- [📜 회고 및 다음 과제 (Retropective&Next Steps)](#notion-heading-420d9e129df780dcbb1aedd94fefaf98)
- [👥 참고 문헌 (References)](#notion-heading-420d9e129df78082a596f5dc75a30d32)
- [📨 문의하기 (Contact us)](#notion-heading-420d9e129df7804a8cd3c59782c46f3b)

---

<a name="notion-heading-420d9e129df78093bf94fbf4da94ec65"></a>

# 📖 오늘의 진행 내용 (Today's Topics)

<a name="notion-heading-420d9e129df780c7884cfc759001566c"></a>

## 📕 1. OpenUSD의 Stage란 무엇일까요?

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/04_1-OpenUSD%EC%9D%98-Stage%EB%9E%80-%EB%AC%B4%EC%97%87%EC%9D%BC%EA%B9%8C%EC%9A%94.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/04_1-OpenUSD%EC%9D%98-Stage%EB%9E%80-%EB%AC%B4%EC%97%87%EC%9D%BC%EA%B9%8C%EC%9A%94.png" alt="📕 1. OpenUSD의 Stage란 무엇일까요?" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

Stage(스테이지)는 OpenUSD에서 3D 장면(Scene)을 구성하고 관리하는 핵심 개념입니다.

쉽게 설명하면, <strong>여러 3D 객체와 데이터를 하나의 장면으로 모아 보여주는 통합된 공간</strong>이라고 이해할 수 있습니다.

예를 들어 로봇이 공장 내부에서 작업하는 시뮬레이션 환경을 만든다고 가정해 보겠습니다.

이 환경에는 다음과 같은 요소들이 필요합니다.

- 로봇 모델
- 공장 건물 및 주변 환경
- 작업 테이블과 물체
- 조명 및 카메라
- 시뮬레이션 관련 데이터

<strong>Stage는 이러한 요소들을 하나의 장면 구조 안에서 통합하여 관리할 수 있도록 지원</strong>합니다.

여기서 중요한 점은 <strong>Stage 자체가 단순한 USD 파일을 의미하는 것은 아니라는 것</strong>입니다.

Stage는 하나의 Root Layer를 기반으로 여러 USD Layer와 참조된 데이터를 결합하여 최종적으로 구성된 장면(Scene Graph)을 표현합니다.

<a name="notion-heading-420d9e129df780f99d49c52c39ad0927"></a>

### 📄 1-1. Stage와 USD 파일의 관계

OpenUSD를 처음 접할 때 혼동하기 쉬운 부분이 바로 Stage와 USD 파일의 차이입니다.

<strong>USD 파일은 3D 장면을 구성하는 데이터를 저장하는 역할</strong>을 합니다.

반면 <strong>Stage는 해당 데이터를 불러오고 여러 요소를 조합하여 실제 작업할 수 있는 통합된 장면으로 표현</strong>합니다.

예를 들어 다음과 같은 구조를 생각할 수 있습니다.

- <strong>Robot.usd : 로봇 모델 데이터</strong>
- <strong>Environment.usd : 공장 환경 데이터</strong>
- <strong>Lighting.usd : 조명 데이터</strong>
- <strong>Camera.usd : 카메라 데이터</strong>

이러한 여러 USD 데이터를 하나의 Stage에서 조합하면 완성된 공장 시뮬레이션 환경을 구성할 수 있습니다.

<strong>즉, 여러 개의 USD 자산을 하나의 통합된 3D 장면으로 관리할 수 있다는 것이 핵심</strong>입니다.

<a name="notion-heading-420d9e129df780f5aaa3fa700e91a43f"></a>

## 📕 2. Stage는 어떻게 작동할까요?

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/05_2-Stage%EB%8A%94-%EC%96%B4%EB%96%BB%EA%B2%8C-%EC%9E%91%EB%8F%99%ED%95%A0%EA%B9%8C%EC%9A%94.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/05_2-Stage%EB%8A%94-%EC%96%B4%EB%96%BB%EA%B2%8C-%EC%9E%91%EB%8F%99%ED%95%A0%EA%B9%8C%EC%9A%94.png" alt="📕 2. Stage는 어떻게 작동할까요?" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

Stage는 단순히 3D 객체를 모아놓는 공간이 아닙니다.

<strong>여러 USD 데이터를 읽어 들이고, 각 데이터의 관계와 우선순위를 계산하여 하나의 최종 장면을 구성</strong>합니다.

이러한 과정을 Composition(컴포지션)이라고 합니다.

<a name="notion-heading-420d9e129df780579b50df0a95783222"></a>

### 📄 2-1. Scene Graph와 Prim의 구성

Stage 내부에는 Scene Graph(씬 그래프)라는 계층적 구조가 존재합니다.

<strong>Scene Graph는 3D 장면에 포함된 다양한 객체와 요소들을 계층적으로 구성하는 데이터 구조</strong>입니다.

이 구조를 구성하는 기본 단위가 바로 Prim(프림)입니다.

<strong>Prim은 로봇, 건물, 카메라, 조명 등 장면을 구성하는 개별 요소를 나타냅니다.</strong>

예를 들어 다음과 같은 구조를 만들 수 있습니다.

- Stage
    - World
        - Robot
            - Body
            - Arm
            - Camera
        - Environment
            - Floor
            - Wall
            - Table
        - Lights
        - Cameras

이처럼 Stage는 여러 Prim을 계층적으로 관리하면서 전체 장면의 구조를 표현합니다.

※ Prim의 정확한 개념과 역할은 EP.05에서 더 자세히 다루겠습니다.

<a name="notion-heading-420d9e129df780578424c2a5301636bb"></a>

### 📄 2-2. Composition을 통한 데이터 통합

<strong>OpenUSD의 중요한 특징 중 하나는 여러 데이터를 조합하여 하나의 장면을 구성할 수 있다는 점</strong>입니다.

예를 들어 로봇 모델과 공장 환경을 각각 별도의 USD 자산으로 제작했다고 가정해 보겠습니다.

기존 방식에서는 데이터를 하나의 장면으로 통합하기 위해 별도의 병합이나 변환 작업이 필요할 수 있습니다.

하지만 OpenUSD에서는 Layer, Reference 등의 기능을 활용하여 각 자산을 독립적으로 유지하면서 하나의 Stage에 통합할 수 있습니다.

이러한 방식은 <strong>다음과 같은 장점을 제공</strong>합니다.

- 기존 3D 자산의 재사용
- 여러 데이터의 유연한 조합
- 개별 자산 수정 및 관리
- 비파괴적인 협업 환경
- 대규모 3D 장면의 효율적인 구성

<strong>즉, 하나의 거대한 3D 파일을 만드는 대신 여러 개의 독립적인 자산을 조합하여 복잡한 환경을 구성</strong>할 수 있습니다.

<a name="notion-heading-420d9e129df780e8a5d4e839948cf332"></a>

## 📕 3. Stage의 주요 기능

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/06_3-Stage%EC%9D%98-%EC%A3%BC%EC%9A%94-%EA%B8%B0%EB%8A%A5.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/06_3-Stage%EC%9D%98-%EC%A3%BC%EC%9A%94-%EA%B8%B0%EB%8A%A5.png" alt="📕 3. Stage의 주요 기능" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

Stage는 OpenUSD에서 다양한 작업을 수행할 수 있도록 여러 기능을 제공합니다.

<a name="notion-heading-420d9e129df780449038f36a03fd63ab"></a>

### 📄 3-1. Stage 생성 및 불러오기 (Create & Open)

새로운 3D 장면을 만들거나 기존 USD 파일을 불러올 수 있습니다.

- 새로운 Stage 생성
- 기존 USD 파일 열기
- 여러 USD 데이터 통합

<strong>Python에서는 다음과 같은 API를 사용할 수 있습니다.</strong>

```python
from pxr import Usd

# 새로운 Stage 생성
stage = Usd.Stage.CreateNew("robot_scene.usda")

# 기존 USD 파일 열기
stage = Usd.Stage.Open("robot_scene.usda")
```

이를 통해 Python 환경에서도 USD 장면을 생성하고 관리할 수 있습니다.

<a name="notion-heading-420d9e129df7807daa19eb0cbf2ad581"></a>

### 📄 3-2. Prim 접근 및 수정 (Access & Modify)

Stage를 통해 장면 내부에 존재하는 Prim에 접근하고 데이터를 수정할 수 있습니다.

예를 들어 로봇의 위치나 회전, 크기 등의 정보를 변경하거나 새로운 객체를 추가할 수 있습니다.

이러한 기능은 3D 환경을 프로그래밍 방식으로 제어할 때 매우 유용합니다.

<a name="notion-heading-420d9e129df780c99793d2817598e156"></a>

### 📄 3-3. Scene Graph 탐색 (Scene Graph Traversal)

Stage 내부에 구성된 계층 구조를 탐색할 수 있습니다.

이를 통해 특정 로봇이나 객체를 찾거나, 장면에 포함된 다양한 요소를 순차적으로 확인할 수 있습니다.

이 기능은 대규모 시뮬레이션 환경에서 특정 객체를 검색하거나 데이터를 처리할 때 활용됩니다.

<a name="notion-heading-420d9e129df78085a4dbef6b8bf90296"></a>

### 📄 3-4. 데이터 저장 및 관리 (Save & Manage)

Stage에서 변경한 데이터를 USD Layer에 저장할 수 있습니다.

또한 여러 Layer를 활용하면 원본 데이터를 유지하면서 필요한 부분만 수정하는 작업도 가능합니다.

이러한 방식은 여러 개발자가 하나의 3D 프로젝트를 함께 진행하는 환경에서 유용합니다.

<a name="notion-heading-420d9e129df780a99a48c3097df146b8"></a>

## 📕 4. Stage의 실제 활용 사례

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/07_4-Stage%EC%9D%98-%EC%8B%A4%EC%A0%9C-%ED%99%9C%EC%9A%A9-%EC%82%AC%EB%A1%80.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/07_4-Stage%EC%9D%98-%EC%8B%A4%EC%A0%9C-%ED%99%9C%EC%9A%A9-%EC%82%AC%EB%A1%80.png" alt="📕 4. Stage의 실제 활용 사례" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

Stage는 다양한 산업 분야에서 복잡한 3D 환경을 구성하고 관리하는 데 활용됩니다.

<a name="notion-heading-420d9e129df78046b1f1dbbaae678e50"></a>

### 📄 4-1. 로보틱스 및 Physical AI

<strong>로봇 시뮬레이션 환경을 구성하는 경우 Stage를 활용하여 로봇과 주변 환경을 하나의 장면으로 통합할 수 있습니다.</strong>

예를 들어 Isaac Sim에서 다음과 같은 요소를 구성할 수 있습니다.

- 로봇 모델 및 관절 구조
- 가상 공장 및 작업 공간
- 카메라와 각종 센서
- 조명 및 주변 환경
- 시뮬레이션에 필요한 물리적 요소

이를 통해 실제 로봇을 투입하기 전에 가상 환경에서 다양한 작업 상황을 구성하고 검증할 수 있습니다.

<a name="notion-heading-420d9e129df7800bbfc0dcafbe61074b"></a>

### 📄 4-2. 디지털 트윈 (Digital Twin)

제조 및 산업 환경에서도 Stage를 활용할 수 있습니다.

공장 내부의 설비, 로봇, 생산라인 등을 개별 USD 자산으로 관리하고 이를 하나의 Stage에 통합하면 복잡한 산업 환경을 3D로 표현할 수 있습니다.

이러한 환경은 디지털 트윈 구축과 가상 검증을 위한 기반으로 활용될 수 있습니다.

<a name="notion-heading-420d9e129df78091803ae2a665b6c89d"></a>

### 📄 4-3. 대규모 3D 프로젝트

건축, 엔지니어링, 영화 및 애니메이션 분야에서도 여러 3D 자산을 통합하여 하나의 장면을 구성하는 작업이 필요합니다.

Stage는 이러한 복잡한 데이터를 계층적으로 관리하고 여러 작업자가 효율적으로 협업할 수 있도록 지원합니다.

---

<a name="notion-heading-420d9e129df780dcbb1aedd94fefaf98"></a>

# 📜 회고 및 다음 과제 (Retropective&Next Steps)

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/08_%ED%9A%8C%EA%B3%A0-%EB%B0%8F-%EB%8B%A4%EC%9D%8C-%EA%B3%BC%EC%A0%9C-RetropectiveNext-St.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/08_%ED%9A%8C%EA%B3%A0-%EB%B0%8F-%EB%8B%A4%EC%9D%8C-%EA%B3%BC%EC%A0%9C-RetropectiveNext-St.png" alt="📜 회고 및 다음 과제 (Retropective&amp;Next Steps)" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

오늘은 OpenUSD의 핵심 개념인 Stage에 대해 알아보았습니다.

<div class="notion-callout" style="box-sizing:border-box;display:block;width:100%;max-width:100%;margin:1.1rem 0;padding:1rem 1.25rem;background:rgba(255,255,255,.075);border:1px solid rgba(255,255,255,.12);border-left:4px solid #76b900;border-radius:10px;color:inherit;line-height:1.55;"><div class="notion-callout-layout" style="display:flex;align-items:flex-start;gap:.65rem;width:100%;min-width:0;"><span class="notion-callout-icon" aria-hidden="true">📌</span><div class="notion-callout-content" style="box-sizing:border-box;flex:1 1 auto;min-width:0;width:100%;">핵심 내용을 다시 정리해 보겠습니다.<ol style="list-style-position:outside;margin:.5rem 0 .75rem;padding-left:1.5rem;"><li style="margin:.30rem 0;line-height:1.5;"><span class="notion-inline-highlight" style="background-color:#76B900;color:#111827;border-radius:3px;padding:0 .15em;-webkit-box-decoration-break:clone;box-decoration-break:clone"><strong>Stage란?</strong></span> 여러 USD 데이터가 조합되어 구성된 통합된 3D 장면을 표현합니다.</li><li style="margin:.30rem 0;line-height:1.5;"><span class="notion-inline-highlight" style="background-color:#76B900;color:#111827;border-radius:3px;padding:0 .15em;-webkit-box-decoration-break:clone;box-decoration-break:clone"><strong>Scene Graph란?</strong></span> Stage 내부의 객체와 요소들을 계층적으로 구성하는 구조입니다.</li><li style="margin:.30rem 0;line-height:1.5;"><span class="notion-inline-highlight" style="background-color:#76B900;color:#111827;border-radius:3px;padding:0 .15em;-webkit-box-decoration-break:clone;box-decoration-break:clone"><strong>Composition이란?</strong></span> 여러 Layer와 USD 데이터를 조합하여 하나의 장면을 구성하는 과정입니다.</li><li style="margin:.30rem 0;line-height:1.5;"><span class="notion-inline-highlight" style="background-color:#76B900;color:#111827;border-radius:3px;padding:0 .15em;-webkit-box-decoration-break:clone;box-decoration-break:clone"><strong>Stage의 역할은?</strong></span> 3D 장면을 생성하고 불러오며, 내부 데이터를 탐색하고 수정 및 저장할 수 있도록 지원합니다.</li></ol>
</div></div></div>

특히 로보틱스와 Physical AI 분야에서는 <span class="notion-inline-highlight" style="background-color:#76B900;color:#111827;border-radius:3px;padding:0 .15em;-webkit-box-decoration-break:clone;box-decoration-break:clone"><strong>Stage를 통해 로봇과 가상 환경을 하나의 시뮬레이션 공간으로 구성할 수 있다는 점이 중요</strong></span>합니다.

OpenUSD를 제대로 이해하기 위해서는 Stage와 Scene Graph의 관계를 먼저 이해하는 것이 좋습니다.

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

<strong>🎬 다음 에피소드 예고</strong>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/09_%ED%9A%8C%EA%B3%A0-%EB%B0%8F-%EB%8B%A4%EC%9D%8C-%EA%B3%BC%EC%A0%9C-RetropectiveNext-St.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/09_%ED%9A%8C%EA%B3%A0-%EB%B0%8F-%EB%8B%A4%EC%9D%8C-%EA%B3%BC%EC%A0%9C-RetropectiveNext-St.png" alt="📜 회고 및 다음 과제 (Retropective&amp;Next Steps)" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<strong>EP.03 OpenUSD의 Hydra란 무엇일까요? (What Is Hydra?)</strong>

다음 시간에는 OpenUSD의 렌더링 아키텍처와 관련된 Hydra에 대해 알아보겠습니다.

3D 장면을 구성하는 Stage와 실제 화면에 장면을 표현하는 렌더링 시스템은 어떤 관계가 있을까요?

다음 에피소드에서 함께 살펴보겠습니다!

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

---

<a name="notion-heading-420d9e129df78082a596f5dc75a30d32"></a>

# 👥 참고 문헌 (References)

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/10_%EC%B0%B8%EA%B3%A0-%EB%AC%B8%ED%97%8C-References.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/10_%EC%B0%B8%EA%B3%A0-%EB%AC%B8%ED%97%8C-References.png" alt="👥 참고 문헌 (References)" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

- NVIDIA Learn OpenUSD – Stage
    [https://docs.nvidia.com/learn-openusd/latest/stage-setting/stage.html](https://docs.nvidia.com/learn-openusd/latest/stage-setting/stage.html)

- NVIDIA Omniverse Documentation – Stage
    [https://docs.omniverse.nvidia.com/usd/latest/learn-openusd/terms/stage.html](https://docs.omniverse.nvidia.com/usd/latest/learn-openusd/terms/stage.html)

- OpenUSD Official Documentation – UsdStage
    [https://openusd.org/release/api/class_usd_stage.html](https://openusd.org/release/api/class_usd_stage.html)


<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

---

<a name="notion-heading-420d9e129df7804a8cd3c59782c46f3b"></a>

# 📨 문의하기 (Contact us)

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/11_%EB%AC%B8%EC%9D%98%ED%95%98%EA%B8%B0-Contact-us.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/11_%EB%AC%B8%EC%9D%98%ED%95%98%EA%B8%B0-Contact-us.png" alt="📨 문의하기 (Contact us)" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/12_%EB%AC%B8%EC%9D%98%ED%95%98%EA%B8%B0-Contact-us.png"><img src="./2026-11-22_OpenUSD_%2302_Stage%EC%9D%98_%EC%97%AD%ED%95%A0%EA%B3%BC_3D_%EC%94%AC_%EA%B7%B8%EB%9E%98%ED%94%84%28Scene_Graph%29_%EA%B3%84%EC%B8%B5_%EA%B5%AC%EC%A1%B0_assets/12_%EB%AC%B8%EC%9D%98%ED%95%98%EA%B8%B0-Contact-us.png" alt="📨 문의하기 (Contact us)" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<blockquote class="notion-quote" style="box-sizing:border-box;width:100%;max-width:100%;margin:1rem 0 1.25rem;padding:.35rem 0 .35rem 1rem;border-left:3px solid rgba(220,220,220,.72);color:inherit;"><ul style="list-style-position:outside;margin:.5rem 0 .75rem;padding-left:1.5rem;"><li style="margin:.30rem 0;line-height:1.5;"><strong>Youtube : </strong><br>
<a href="https://www.youtube.com/@sssrobotics">https://www.youtube.com/@sssrobotics</a></li><li style="margin:.30rem 0;line-height:1.5;"><strong>Blog : </strong><br>
<a href="https://www.sssrobotics.com/">https://www.sssrobotics.com</a></li></ul>
</blockquote>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

#OpenUSD #오픈USD #USD Stage #OpenUSD Stage #스테이지 #NVIDIA #엔비디아 #NVIDIA Omniverse #엔비디아 옴니버스 #3D 시뮬레이션 #Scene Graph #씬그래프 #Prim #프림 #USD Layer #Composition #Isaac Sim #로봇 시뮬레이션 #Physical AI #S급로봇연구소

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>
