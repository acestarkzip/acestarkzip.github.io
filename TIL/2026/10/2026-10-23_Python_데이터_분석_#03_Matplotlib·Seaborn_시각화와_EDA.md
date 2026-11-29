<!-- notion-to-github-managed -->
<!-- notion-page-id: 409d9e129df780c6a867f17060d3ef8d -->
<!-- notion-last-edited-time: 2026-11-29T12:29:00.000Z -->

# Python 데이터 분석 #03 | Matplotlib·Seaborn 시각화와 EDA

> - **날짜 :** 2026-10-23
> - **간단메모 :** Matplotlib과 Seaborn으로 데이터 분포와 상관관계를 시각화하고, 탐색적 데이터 분석(EDA)으로 인사이트를 도출합니다.
> - **원본 노션 :** [바로가기 링크](https://app.notion.com/p/Python-03-Matplotlib-Seaborn-EDA-409d9e129df780c6a867f17060d3ef8d)

---

- [📚 2주차 Python 데이터 분석 (2026.10.21 Wed ~ 2026.10.23 Fri)](#notion-heading-40ad9e129df780db8ed9ee8fb435b060)
    - [📕 C. Data Visualization (2026.10.23 Fri)](#notion-heading-40ad9e129df78030858acf6815efe246)
        - [📃 a. Matplotlib (기본 그래프 시각화)](#notion-heading-40ad9e129df7805e8ad1d82fc2278cac)
        - [📃 b. Matplotlib 통계 시각화 (Histogram, Box Plot, Heatmap)](#notion-heading-40ad9e129df780ff81bfc528cd419c6d)
        - [📃 c. Seaborn (통계 데이터 시각화)](#notion-heading-40ad9e129df7809a8daac2bcce8f2687)
        - [📃 d. Pandas Plot (DataFrame에서 바로 시각화)](#notion-heading-40ad9e129df780d08308e1ed20ad2260)
    - [📕 D. EDA (Exploratory Data Analysis, 탐색적 데이터 분석)](#notion-heading-40ad9e129df780bf8c74ff48a4965902)
        - [📃 a. EDA 실습 1 (Seoul Bike Data)](#notion-heading-40ad9e129df780dea2c5e2c277f4fc41)
        - [📃 b. EDA 실습 2 (Online Shop)](#notion-heading-40ad9e129df7802b9afae23566b69224)
        - [📃 c. EDA 실습 3 (Video Game Sales)](#notion-heading-40ad9e129df780f49153c00109a1907c)
        - [💡 핵심 요약](#notion-heading-40ad9e129df78080904fecc65185f0a5)

<a name="notion-heading-40ad9e129df780db8ed9ee8fb435b060"></a>

# 📚 2주차 Python 데이터 분석 (2026.10.21 Wed ~ 2026.10.23 Fri)

<strong>Total : 3 days</strong>

<a name="notion-heading-40ad9e129df78030858acf6815efe246"></a>

## 📕 C. Data Visualization (2026.10.23 Fri)

<a name="notion-heading-40ad9e129df7805e8ad1d82fc2278cac"></a>

### 📃 a. Matplotlib (기본 그래프 시각화)

- <strong>Matplotlib</strong> : 데이터를 그래프로 표현하는 기본 시각화 라이브러리
- <strong>주요 그래프</strong> : 선 그래프(Line), 막대 그래프(Bar), 산점도(Scatter)
- <strong>활용</strong> : 데이터 변화, 항목별 비교, 변수 간 관계 확인

```text
import matplotlib.pyplot as plt

plt.plot([1, 2, 3], [10, 20, 15])  # 선 그래프
plt.show()
```

| 함수 | 기능 |
| --- | --- |
| `plt.plot()` | 선 그래프 |
| `plt.bar()` | 막대 그래프 |
| `plt.scatter()` | 산점도 |
| `plt.xlabel()` / `plt.ylabel()` | 축 이름 설정 |
| `plt.title()` | 그래프 제목 설정 |
| `plt.show()` | 그래프 출력 |

<a name="notion-heading-40ad9e129df780ff81bfc528cd419c6d"></a>

### 📃 b. Matplotlib 통계 시각화 (Histogram, Box Plot, Heatmap)

- <strong>Histogram</strong> : 데이터가 구간별로 얼마나 분포하는지 확인
- <strong>Box Plot</strong> : 중앙값, 사분위수, 이상치 후보 확인
- <strong>Heatmap</strong> : 색상으로 수치의 크기를 표현하며, 상관관계 분석 등에 활용

```text
plt.hist(df["age"], bins=10)  # 히스토그램
plt.show()
```

```text
plt.boxplot(df["price"])  # 박스 플롯
plt.show()
```

```text
import seaborn as sns

sns.heatmap(df.corr(numeric_only=True), annot=True)
plt.show()
```

<a name="notion-heading-40ad9e129df7809a8daac2bcce8f2687"></a>

### 📃 c. Seaborn (통계 데이터 시각화)

- <strong>Seaborn</strong> : 통계 데이터 시각화를 간결하게 수행할 수 있는 라이브러리
- Matplotlib 기반으로 동작하며, 통계적 관계와 분포를 쉽게 표현
- <strong>주요 그래프</strong> : 분포 그래프, 상자 그림, 변수 간 관계 그래프

```text
import seaborn as sns

sns.histplot(data=df, x="age", kde=True)
sns.scatterplot(data=df, x="age", y="price")
```

| 함수 | 기능 |
| --- | --- |
| `sns.histplot()` | 데이터 분포 확인 |
| `sns.boxplot()` | 분포 및 이상치 후보 확인 |
| `sns.scatterplot()` | 두 변수의 관계 확인 |
| `sns.heatmap()` | 상관관계 등을 색상으로 표현 |
| `sns.pairplot()` | 여러 수치형 변수의 관계 비교 |

<a name="notion-heading-40ad9e129df780d08308e1ed20ad2260"></a>

### 📃 d. Pandas Plot (DataFrame에서 바로 시각화)

- <strong>Pandas Plot</strong> : DataFrame이나 Series에서 직접 그래프를 생성하는 기능
- 빠른 탐색과 기초적인 데이터 시각화에 적합

```text
df["sales"].plot(kind="line")
df["category"].value_counts().plot(kind="bar")
```

- `kind="line"` : 선 그래프
- `kind="bar"` : 막대 그래프
- `kind="hist"` : 히스토그램
- `kind="box"` : 박스 플롯

---

<a name="notion-heading-40ad9e129df780bf8c74ff48a4965902"></a>

## 📕 D. EDA (Exploratory Data Analysis, 탐색적 데이터 분석)

- <strong>EDA</strong> : 데이터를 본격적으로 분석하거나 모델링하기 전에 데이터의 구조, 분포, 특징 및 문제점을 탐색하는 과정
- <strong>목적</strong> : 데이터의 패턴, 변수 간 관계, 결측치, 이상치 등을 파악
- <strong>주요 과정</strong> : 데이터 확인 → 결측치·이상치 점검 → 통계 요약 → 시각화 → 인사이트 도출

<a name="notion-heading-40ad9e129df780dea2c5e2c277f4fc41"></a>

### 📃 a. EDA 실습 1 (Seoul Bike Data)

- <strong>목표</strong> : 서울 자전거 대여량과 시간·날씨 등 환경 변수의 관계 탐색
- <strong>분석 항목</strong> : 시간대별 대여량, 기온과 대여량의 관계, 계절별 이용 패턴
- <strong>활용</strong> : 시계열 그래프, 산점도, 상관관계 분석

<a name="notion-heading-40ad9e129df7802b9afae23566b69224"></a>

### 📃 b. EDA 실습 2 (Online Shop)

- <strong>목표</strong> : 온라인 쇼핑 데이터에서 구매 패턴과 매출 특성 탐색
- <strong>분석 항목</strong> : 상품별 판매량, 고객별 구매 패턴, 매출 분포, 결측치 및 이상치
- <strong>활용</strong> : 그룹별 집계(`groupby`), 막대 그래프, 히스토그램

<a name="notion-heading-40ad9e129df780f49153c00109a1907c"></a>

### 📃 c. EDA 실습 3 (Video Game Sales)

- <strong>목표</strong> : 비디오 게임 판매 데이터에서 시장 및 판매 특성 탐색
- <strong>분석 항목</strong> : 플랫폼별·장르별 판매량, 출시 연도별 변화, 지역별 판매 비교
- <strong>활용</strong> : 그룹별 집계, 시계열 그래프, 막대 그래프, 상관관계 분석

---

<a name="notion-heading-40ad9e129df78080904fecc65185f0a5"></a>

### 💡 핵심 요약

- <strong>Matplotlib</strong> : 기본 그래프를 직접 구성하는 시각화 도구
- <strong>Seaborn</strong> : 통계적 분포와 변수 간 관계를 쉽게 시각화
- <strong>Pandas Plot</strong> : DataFrame에서 빠르게 그래프 생성
- <strong>Histogram / Box Plot / Heatmap</strong> : 데이터 분포, 이상치 후보, 변수 간 관계 탐색
- <strong>EDA</strong> : 데이터를 탐색해 특징과 문제점을 파악하고 분석 방향을 설정

<strong>🎯 학습 목표:</strong> Pandas로 데이터를 정리하고 Matplotlib·Seaborn으로 시각화하여, 실제 데이터에서 패턴과 문제점을 발견할 수 있다.
