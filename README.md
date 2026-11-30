# 📚 Daily Learning Record (TIL)

> **"Consistency builds expertise."** — 꾸준한 기록과 실험을 통해 엔지니어링 역량을 축적합니다.

이 저장소는 **Notion**에 기록한 일일 학습 내용, 트러블슈팅 로그, 그리고 연구 노트를 **GitHub Actions** 파이프라인을 통해 자동으로 동기화하고 버전 관리하는 기술 아카이브입니다.

---

## 🛠 Core Tech Stack & Environment

* **Languages:** `Python`, `C++`
* **Robotics & Middleware:** `ROS 2`
* **Simulation & Digital Twin:** `NVIDIA Omniverse`, `Isaac Sim`
* **DevOps & Automation:** `Git`, `GitHub Actions`, `Notion API`

---

## ⚙️ Workflow Architecture

```text
[Notion Database] ──(Webhook / Schedule)──▶ [GitHub Actions] ──(Auto Commit)──▶ [TIL Repository]
```

* **Automated Sync:** Notion에 정리된 기술 문서가 정해진 스케줄 또는 트리거에 따라 Markdown 형식으로 자동 변환되어 이 저장소에 반영됩니다.
* **Structured Logging:** 단순 개념 정리를 넘어, 환경 설정(Setup), 오류 해결 과정(Troubleshooting), 시뮬레이션 테스트 결과를 체계적으로 기록합니다.
