# MARGINALIA

문학 · 희곡 · 공연예술에 관한 비평 아카이브 — *A Journal of Literature, Drama & Performance.*

정적 사이트(HTML/CSS/JS, 빌드 불필요). GitHub Pages에 그대로 배포할 수 있습니다.

## Interactions
- **Invitation** — 스크롤하면 봉투의 실링이 떨어지고, 플랩이 열리고, 게이트폴드 초대장이 펼쳐진 뒤 표지로 이어집니다. 봉투 클릭 시 자동 재생.
- **Cover** — 커서를 따라다니는 스포트라이트가 무대 위 문장을 비춥니다.
- **The Issue** — 원고를 자동으로 조판한 실제 매거진. 모서리를 드래그해 넘기기, 클릭, ← → 키, 스크러버, 목차 점프(리플), 종이 넘김 사운드, 전체화면. 모바일은 한 쪽 보기.
- **Contents** — 카테고리 필터, 호버 시 인용문 프리뷰.
- **Longform reader** — 스크롤 리딩 뷰 (`#read/<id>` 링크 공유 가능).
- **Quotes** — 가로 스크롤 인용문 갤러리.

## 글 추가하기
`assets/js/content.js`의 `window.ARCHIVE` 배열에 항목을 추가하면 목차, 매거진, 리더, 인용문에 자동 반영됩니다.

## 로컬 실행
```bash
python3 -m http.server 8000
```
