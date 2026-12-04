<!-- notion-to-github-managed -->
<!-- notion-page-id: 40bd9e129df78016aad9f83c8c5d11d6 -->
<!-- notion-last-edited-time: 2026-12-02T13:54:00.000Z -->

# 정형 데이터 분류·예측 실습 | Titanic 및 Bank Marketing 사례

> - **날짜 :** 2026-11-02
> - **내용 :** 금융·정형 데이터셋을 활용한 분류·예측 모델링 검증 결과와 PyTorch 딥러닝 기반 워크플로우를 다룹니다.

---

- [1. 실험 개요 및 데이터셋](#notion-heading-40cd9e129df7807d9ec9d0aa33054717)
- [2. Titanic 생존 여부 분류 실험](#notion-heading-40cd9e129df780ad862dc0f754a36496)
    - [2.1 Logistic Regression 기반 분류 결과](#notion-heading-40cd9e129df7807fb2a5ce43be37e3c2)
- [3. Bank Marketing 데이터 기반 분류 실험](#notion-heading-40cd9e129df780e19912e337cfa067ee)
    - [3.1 데이터 전처리 및 모델 학습](#notion-heading-40cd9e129df78083b6bfc672b95a7897)
    - [3.2 Random Forest 기반 분류 결과](#notion-heading-40cd9e129df7801ebd66c2ca09ba27a5)
- [4. PyTorch 실행 환경 구성](#notion-heading-40cd9e129df780ed9a41c23050ca9a02)

<a name="notion-heading-40cd9e129df7807d9ec9d0aa33054717"></a>

# 1. 실험 개요 및 데이터셋

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/01_%EC%8B%A4%ED%97%98-%EA%B0%9C%EC%9A%94-%EB%B0%8F-%EB%8D%B0%EC%9D%B4%ED%84%B0%EC%85%8B.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/01_%EC%8B%A4%ED%97%98-%EA%B0%9C%EC%9A%94-%EB%B0%8F-%EB%8D%B0%EC%9D%B4%ED%84%B0%EC%85%8B.png" alt="1. 실험 개요 및 데이터셋" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<a name="notion-heading-40cd9e129df780ad862dc0f754a36496"></a>

# 2. Titanic 생존 여부 분류 실험

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/02_Titanic-%EC%83%9D%EC%A1%B4-%EC%97%AC%EB%B6%80-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/02_Titanic-%EC%83%9D%EC%A1%B4-%EC%97%AC%EB%B6%80-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png" alt="2. Titanic 생존 여부 분류 실험" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/03_Titanic-%EC%83%9D%EC%A1%B4-%EC%97%AC%EB%B6%80-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/03_Titanic-%EC%83%9D%EC%A1%B4-%EC%97%AC%EB%B6%80-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png" alt="2. Titanic 생존 여부 분류 실험" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/04_Titanic-%EC%83%9D%EC%A1%B4-%EC%97%AC%EB%B6%80-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/04_Titanic-%EC%83%9D%EC%A1%B4-%EC%97%AC%EB%B6%80-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png" alt="2. Titanic 생존 여부 분류 실험" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<a name="notion-heading-40cd9e129df7807fb2a5ce43be37e3c2"></a>

## 2.1 Logistic Regression 기반 분류 결과

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/05_1-Logistic-Regression-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EA%B2%B0%EA%B3%BC.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/05_1-Logistic-Regression-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EA%B2%B0%EA%B3%BC.png" alt="2.1 Logistic Regression 기반 분류 결과" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/06_1-Logistic-Regression-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EA%B2%B0%EA%B3%BC.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/06_1-Logistic-Regression-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EA%B2%B0%EA%B3%BC.png" alt="2.1 Logistic Regression 기반 분류 결과" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

<a name="notion-heading-40cd9e129df780e19912e337cfa067ee"></a>

# 3. Bank Marketing 데이터 기반 분류 실험

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/07_Bank-Marketing-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/07_Bank-Marketing-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EC%8B%A4%ED%97%98.png" alt="3. Bank Marketing 데이터 기반 분류 실험" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<a name="notion-heading-40cd9e129df78083b6bfc672b95a7897"></a>

## 3.1 데이터 전처리 및 모델 학습

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/08_1-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%84%EC%B2%98%EB%A6%AC-%EB%B0%8F-%EB%AA%A8%EB%8D%B8-%ED%95%99%EC%8A%B5.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/08_1-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%84%EC%B2%98%EB%A6%AC-%EB%B0%8F-%EB%AA%A8%EB%8D%B8-%ED%95%99%EC%8A%B5.png" alt="3.1 데이터 전처리 및 모델 학습" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/09_1-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%84%EC%B2%98%EB%A6%AC-%EB%B0%8F-%EB%AA%A8%EB%8D%B8-%ED%95%99%EC%8A%B5.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/09_1-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%84%EC%B2%98%EB%A6%AC-%EB%B0%8F-%EB%AA%A8%EB%8D%B8-%ED%95%99%EC%8A%B5.png" alt="3.1 데이터 전처리 및 모델 학습" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/10_1-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%84%EC%B2%98%EB%A6%AC-%EB%B0%8F-%EB%AA%A8%EB%8D%B8-%ED%95%99%EC%8A%B5.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/10_1-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EC%A0%84%EC%B2%98%EB%A6%AC-%EB%B0%8F-%EB%AA%A8%EB%8D%B8-%ED%95%99%EC%8A%B5.png" alt="3.1 데이터 전처리 및 모델 학습" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

<a name="notion-heading-40cd9e129df7801ebd66c2ca09ba27a5"></a>

## 3.2 Random Forest 기반 분류 결과

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/11_2-Random-Forest-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EA%B2%B0%EA%B3%BC.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/11_2-Random-Forest-%EA%B8%B0%EB%B0%98-%EB%B6%84%EB%A5%98-%EA%B2%B0%EA%B3%BC.png" alt="3.2 Random Forest 기반 분류 결과" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>

---

<a name="notion-heading-40cd9e129df780ed9a41c23050ca9a02"></a>

# 4. PyTorch 실행 환경 구성

PyTorch 설치 진행

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/12_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/12_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png" alt="4. PyTorch 실행 환경 구성" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

다음 단계: GPU 연결 확인

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/13_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/13_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png" alt="4. PyTorch 실행 환경 구성" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/14_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/14_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png" alt="4. PyTorch 실행 환경 구성" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/15_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/15_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png" alt="4. PyTorch 실행 환경 구성" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<p class="notion-image" style="box-sizing:border-box;width:100%;max-width:100%;margin:.75rem 0;"><a href="https://raw.githubusercontent.com/acestarkzip/acestarkzip.github.io/main/TIL/2026/11/2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/16_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png"><img src="./2026-11-02_%EC%A0%95%ED%98%95_%EB%8D%B0%EC%9D%B4%ED%84%B0_%EB%B6%84%EB%A5%98%C2%B7%EC%98%88%EC%B8%A1_%EC%8B%A4%EC%8A%B5_Titanic_%EB%B0%8F_Bank_Marketing_%EC%82%AC%EB%A1%80_assets/16_PyTorch-%EC%8B%A4%ED%96%89-%ED%99%98%EA%B2%BD-%EA%B5%AC%EC%84%B1.png" alt="4. PyTorch 실행 환경 구성" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;"></a></p>

<div class="notion-spacer" aria-hidden="true" style="height:1.5rem;min-height:1.5rem;"></div>
