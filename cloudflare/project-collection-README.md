# 프로젝트 모아보기 운영

프로젝트 페이지는 관리자가 고른 아카이브 게시글과 갤러리 앨범을 카드 형식으로 방문자에게 보여줍니다. 갤러리 항목은 앨범 단위로 저장하며, 앨범 링크를 열면 사진과 영상 전체를 볼 수 있습니다.

## 권한과 데이터 흐름

- 아카이브 게시글과 갤러리 앨범의 **프로젝트에 담기** 버튼은 `sssrobotics-admin` Worker가 Cloudflare Access identity와 `ADMIN_EMAIL`을 확인한 요청에서만 표시됩니다.
- 추가와 해제 요청도 같은 Worker에서 인증합니다. 브라우저 UI를 조작하거나 API를 직접 호출해도 관리자 인증을 통과하지 않으면 목록을 변경할 수 없습니다.
- 관리자가 담은 목록은 `sssrobotics-gallery` D1의 `project_items` 테이블에 저장됩니다.
- 방문자는 `sssrobotics-gallery-public` Worker의 읽기 전용 `/api/gallery/projects` 응답을 통해 공개된 목록만 확인합니다.
- 홈페이지의 최신 항목 미리보기는 제거했습니다. 모아보기는 프로젝트 페이지에서 확인합니다.

## 배포 순서

1. 기존 `sssrobotics-gallery` D1을 백업합니다.
2. `cloudflare/gallery-migrations/0003_project_collection.sql`을 기존 `0001_gallery.sql`, `0002_gallery_watermark_protection.sql` 적용 뒤 한 번 실행합니다.
3. `cloudflare/admin-worker.js`를 기존 `sssrobotics-admin` Worker에 배포합니다. `GALLERY_DB`, `ADMIN_EMAIL`, Cloudflare Access 설정은 기존 값을 유지합니다.
4. `cloudflare/gallery-public-worker.js`를 `sssrobotics-gallery-public` Worker에 배포합니다. 기존 `GALLERY_DB`와 `GALLERY_MEDIA` 바인딩을 유지합니다.
5. Worker 라우트 `/api/admin/*`에 기존 Cloudflare Access 및 `ADMIN_EMAIL` 검증이 적용되는지 확인합니다. 공개 갤러리 API `/api/gallery/*`는 읽기 전용으로 유지합니다.
6. GitHub Pages 배포 뒤 관리자 계정으로 로그인해 아카이브 글과 앨범에서 버튼이 보이는지, 비로그인 창에서는 버튼이 보이지 않는지 확인합니다. 담은 항목은 공개 프로젝트 페이지에 나타나고, 관리자가 해제하면 목록에서도 빠져야 합니다.

Worker와 D1 마이그레이션은 GitHub Pages 배포와 별도로 Cloudflare에서 배포해야 합니다. 마이그레이션이 아직 적용되지 않았다면 API는 실패 상태를 반환하며, 브라우저는 관리자 버튼을 표시하지 않습니다.

## 되돌리기

이 기능을 잠시 되돌릴 때는 `sssrobotics-admin`과 `sssrobotics-gallery-public` Worker를 이전 버전으로 되돌립니다. 새 테이블은 그대로 두어도 기존 갤러리 데이터에 영향을 주지 않습니다. 기능을 완전히 폐기할 때만 `project_items` 테이블을 삭제합니다.
