# 갤러리 워터마크 · 이미지 보호 (Gallery Image Protection & Watermark)

## 구조

| 구분 | 저장 위치 | 접근 |
|---|---|---|
| 원본 사진 | R2 `sssrobotics-gallery-media`, 키 = asset id (기존과 동일) | 관리자 전용 (`/api/admin/gallery/original/<id>`, Cloudflare Access + `ADMIN_EMAIL`) |
| 공개 이미지 (워터마크 합성) | 같은 R2 버킷, 키 `public/<id>/<display\|thumb>.<fingerprint>.<webp\|jpg>` | 방문자 (`/api/gallery/media/<id>?v=…`, `?variant=thumb&v=…`) |
| 설정 | D1 `gallery_settings` (전체·앨범·사진) | 관리자 API에서 서버 검증 후 저장 |
| 공개 이미지 목록 | D1 `gallery_public_variants` | 공개 Worker가 읽기 전용으로 조회 |

- 공개 Worker는 사진 원본 바이트를 더 이상 보내지 않습니다. 기존 주소 `/api/gallery/media/<id>`는 그대로 유지되며(기존 게시물·홈페이지 카드 호환) 워터마크 공개 이미지를 반환합니다. 공개 원본 URL은 존재하지 않습니다.
- 공개 이미지는 관리자센터 브라우저에서 이미지·설정당 1회만 canvas로 합성해 업로드합니다. 방문자 페이지에서는 canvas나 이미지 합성이 실행되지 않습니다. 유료 서비스(Cloudflare Images 등)는 사용하지 않습니다.
- 워터마크는 사이트 헤더의 공식 로고(`/images/optimized/sss-robotics-logo.webp`)와 브랜드 제목 `S급로봇연구소`를 헤더와 같은 비율로 그립니다. 비율은 로고 90px · 간격 12px · 제목 Pretendard 780 24px · 자간 -0.025em이고, 글꼴은 해당 글자만 담은 OFL-1.1 서브셋입니다.
- 공개 이미지가 아직 없는 사진은 공개 목록에서 숨겨집니다. 원본으로 대체되는 경우는 없습니다. 관리자센터가 열려 있으면 신규 사진과 설정 변경분이 자동으로 생성됩니다.
- 직접 올린 동영상은 사진과 같은 보호 설정(우클릭·길게 누르기·드래그)을 따릅니다. 보호가 켜지면 영상 전체를 투명 보호막으로 덮고 자체 컨트롤(재생·탐색·음소거·자막·전체 화면)을 써서, 인앱 브라우저의 "동영상 저장" 메뉴와 기본 컨트롤의 다운로드·캐스트·PiP·기본 전체 화면을 막습니다. 동영상 워터마크는 없습니다. YouTube는 바뀐 것이 없습니다.
- 설정 우선순위는 개별 사진 > 앨범 > 전체 갤러리입니다. 사진은 "적용 제외"(외부 저작물·교육자료)를 선택할 수 있습니다.

## 운영 배포 순서 (소유자 수동 작업)

1. **PR 병합.** GitHub Pages에 프런트엔드가 배포됩니다. 새 프런트엔드는 기존 Worker와 새 Worker 모두에서 동작합니다.
2. **D1 백업.** `npx wrangler d1 export sssrobotics-gallery --remote --output gallery-backup-YYYYMMDD.sql`을 실행합니다. D1 Time Travel 복원 지점도 함께 확인할 수 있습니다: `npx wrangler d1 time-travel info sssrobotics-gallery`.
3. **마이그레이션.** `npx wrangler d1 execute sssrobotics-gallery --remote --file=cloudflare/gallery-migrations/0002_gallery_watermark_protection.sql`을 실행하거나 D1 Console에 파일 내용을 붙여 넣습니다. 이 마이그레이션은 테이블 2개를 추가하기만 하고, 기존 테이블과 데이터는 변경하지 않습니다.
4. **관리자 Worker 배포.** Workers & Pages → `sssrobotics-admin` → Edit code에서 `cloudflare/admin-worker.js` 전체로 교체한 뒤 Deploy합니다. 바인딩(DB, GALLERY_DB, GALLERY_MEDIA, ADMIN_EMAIL, Access)은 그대로 둡니다.
5. **공개 이미지 생성.** 관리자센터 → 갤러리 관리 → "워터마크 · 이미지 보호" 패널을 엽니다. 자동 생성이 끝나 `공개 이미지 N / N 최신`이 표시되는지 확인합니다. "원본 SHA-256 보고서"를 내려받아 보관합니다.
6. **공개 Worker 배포.** `sssrobotics-gallery-public` → Edit code에서 `cloudflare/gallery-public-worker.js`로 교체한 뒤 Deploy합니다. 이 시점부터 원본 사진은 공개되지 않습니다.
7. **검증.** 공개 갤러리와 홈페이지 사진 카드가 정상 표시되는지, 예전 주소 `/api/gallery/media/<id>`가 워터마크 이미지를 반환하는지 확인합니다. 5단계 보고서를 다시 내려받아 원본 SHA-256이 같은지도 비교합니다.

**5단계보다 6단계를 먼저 하면** 공개 이미지가 생성될 때까지 사진이 숨겨집니다. 원본이 노출되지는 않습니다.

## 롤백

- Workers → 각 Worker → Deployments에서 이전 버전으로 Rollback합니다. 이전 Worker는 새 테이블을 읽지 않으므로 그대로 둬도 됩니다.
- 프런트엔드는 이전 Worker에서도 동작하므로 되돌리지 않아도 됩니다. 필요하면 병합 커밋을 revert합니다.
- 기능을 완전히 폐기할 때만 `public/` 접두사의 R2 객체와 두 테이블을 삭제합니다. 원본(키 = asset id)은 이 기능에서 쓰기·삭제 대상이 아닙니다.

## 비용

추가 유료 서비스는 없습니다. 기존 Worker 2개와 D1·R2만 사용합니다.

- **R2:** 사진당 공개본 2개(최대 2560px WebP, 960px 썸네일)만큼 저장 용량이 늘어납니다. 쓰기는 설정이 바뀔 때만 발생합니다.
- **Worker 요청:** 기존과 같이 사진 1장당 1회입니다. 갤러리 페이지마다 `/api/gallery/config` 요청 1회(60초 캐시)가 추가됩니다.
- **엣지 캐시:** 현재 버전 공개 이미지는 Cache API에 1시간 동안 저장됩니다. 브라우저는 버전 URL 기준 1년 immutable로 캐시합니다.

## 보안 범위와 한계

- 핵심 보호 수단은 두 가지입니다. 원본에 접근하려면 관리자 인증이 필요하고, 방문자에게는 워터마크가 합성된 공개본만 제공됩니다.
- 우클릭·길게 누르기·드래그 제한은 편의상의 장치일 뿐 보안 기능이 아닙니다. 개발자 도구, 화면 캡처, 편집 도구를 통한 워터마크 제거는 막을 수 없습니다.
- 외부 사이트에서의 이미지 삽입(Hotlink)은 `Cross-Origin-Resource-Policy: same-origin`, `Sec-Fetch-Site`, `Referer` 검사로 차단합니다. Referer가 없는 직접 접속은 허용합니다.
- 대량 요청 제한은 Worker isolate 단위로 동작하는 보조 장치입니다(IP당 600회/분). 확실한 제한이 필요하면 Cloudflare WAF Rate limiting 규칙을 추가합니다. 무료 플랜에서는 1개 규칙을 쓸 수 있고, 추가 여부는 소유자가 결정합니다.
- 앨범을 공개 해제해도 해당 공개본(워터마크 포함)이 각 데이터센터 엣지 캐시에 최대 1시간 남을 수 있습니다. 원본은 해당되지 않습니다.

## 후속 업데이트 (Worker 2개, 2026-12-19)

- **공개 Worker:** 엣지 캐시에 있는 사본도 요청마다 D1에서 "공개 앨범 포함 여부"를 다시 확인합니다. 앨범을 비공개로 바꾸거나 사진을 삭제하면 즉시 404가 됩니다(이전에는 최대 1시간). 방문자 브라우저 캐시는 `private`로 바꿔 공유 캐시(프록시)에 남지 않도록 했습니다. 이미 방문자가 저장한 이미지는 회수할 수 없습니다. 외부 저작물로 지정한 사진에는 `thirdParty` 표시를 보냅니다.
- **관리자 Worker:** 워터마크 버전을 wm2로 올렸습니다(브랜드 제목에 가는 어두운 외곽선, 로고에 은은한 그림자). 관리자 설정값(위치·불투명도·크기)은 바꾸지 않습니다. 버전이 바뀌므로 관리자센터를 열면 공개본 전체(현재 88개)가 자동으로 다시 생성됩니다. 생성이 끝날 때까지는 기존 공개본이 계속 제공되어 갤러리가 비지 않습니다. 확대 보기와 전체화면이 같은 공개본을 쓴다는 안내도 보완했습니다.

### 교체 순서
1. `sssrobotics-admin`을 새 `admin-worker.js`로 교체한 뒤 Deploy합니다.
2. 관리자센터 → 갤러리 관리 → "워터마크 · 이미지 보호"를 열고 `공개 이미지 88 / 88 최신`이 될 때까지 창을 열어 둡니다.
3. `sssrobotics-gallery-public`을 새 `gallery-public-worker.js`로 교체한 뒤 Deploy합니다.
4. 롤백이 필요하면 각 Worker의 Deployments에서 이전 버전으로 Rollback합니다. D1 마이그레이션은 없습니다.

## 영상 포스터 (2026-12-20)

영상 앨범 카드의 커버를 방문자 브라우저가 영상을 받아 직접 캡처하던 방식에서, 관리자 센터에서 한 번 만들어 두는 방식으로 바꿨습니다.

- 관리자 센터의 워터마크 패널이 열리면 사진 공개본을 만든 뒤, 포스터가 없는 영상마다 원본을 한 번 읽어 프레임을 캡처하고 사진 썸네일과 같은 워터마크를 찍어 `thumb` 공개본(`public/` 키)으로 저장합니다. DB 스키마 변경은 없습니다.
- 공개 Worker는 `thumb` 공개본이 있는 영상에 `poster`를 붙여 내보내고, 그 이미지를 사진 공개본과 똑같이(엣지 캐시, 핫링크 차단) 제공합니다. 포스터가 아직 없는 영상만 예전처럼 브라우저에서 캡처합니다.
- 공개 앨범 목록은 60초 동안 브라우저·엣지에 캐시됩니다. 비공개 전환은 미디어 요청마다 다시 확인하므로 즉시 막히고, 목록에서 사라지는 데는 최대 1분이 걸립니다.
- 영상 바이트는 브라우저에 하루 동안 캐시됩니다(`private, max-age=86400`).

배포 순서: `sssrobotics-admin` → `admin-worker.js`, `sssrobotics-gallery-public` → `gallery-public-worker.js`로 교체 후 Deploy. 그다음 관리자 센터 갤러리 화면에서 워터마크 패널을 한 번 열어 두면 기존 영상의 포스터가 자동으로 만들어집니다.
