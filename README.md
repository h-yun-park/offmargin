# OFFMARGIN

문학 · 희곡 · 공연예술에 관한 비평 아카이브 — *A Journal of Literature, Drama & Performance.*

정적 사이트(HTML/CSS/JS, 빌드 불필요). GitHub Pages에 그대로 배포할 수 있습니다.

## Interactions
- **Invitation** — 스크롤하면 봉투가 열리고 게이트폴드 초대장이 펼쳐진 뒤 표지로 이어집니다.
- **Cover** — 커서를 따라다니는 스포트라이트.
- **Booklets** — 글 한 편 = 한 권. 인덱스 썸네일을 누르면 해당 책자가 열립니다. 페이지는 종이처럼 휘며 넘어가고(드래그/클릭/← →), 부드러운 종이 소리(옵션), 전체화면을 지원합니다. 모바일은 한 쪽 보기.
- **Archive** — 카테고리 필터, 호버 시 인용문 프리뷰. `#book/<id>` 링크로 특정 책자를 바로 열 수 있습니다.
- **Quotes** — 가로 스크롤 인용문 갤러리.

## 글 추가하기
`assets/js/content.js`의 `window.ARCHIVE` 배열에 항목을 추가하면 인덱스, 책자, 아카이브, 인용문에 자동 반영됩니다.

## 로컬 실행
```bash
python3 -m http.server 8000
```
