# 라운드 브랜드 가이드

## 브랜드 정체성

- **브랜드 이름:** 라운드 (Round)
- **한 줄 부제:** 다르게 보는 주식과 세상
- **도넛 워터마크:** `라운드 | 다르게 보는 주식과 세상`
- **푸터 저작권 표기:** `© 2026 라운드 (Round). 원문 뉴스의 저작권은 각 언론사 및 공시 기관에 있습니다.`

라운드는 차가운 증권사 리포트와 자극적인 주식 콘텐츠 사이에서, 누구나 부담 없이 들어와 읽을 수 있는 친근한 첫인상과 남다른 인사이트를 함께 지향합니다. 둥글고 따뜻한 어감 안에 한쪽으로 치우치지 않고 360도로 둘러보는 시선, 그리고 투자 라운드의 힌트를 자연스럽게 담았습니다.

## 심볼 마크

**열린 궤도 (Open Orbit)**

- 부드러운 둥근 끝점의 열린 원이 `라운드`의 따뜻한 형태를 만들고, 열린 틈에 자리 잡은 먹색 점이 표면 뉴스 너머의 핵심을 짚는 시선을 표현합니다.
- 기준 좌표계는 `viewBox="0 0 36 36"`이며 16px 브라우저 파비콘부터 24px 헤더, 512px SNS 프로필 이미지까지 선명하게 유지됩니다.
- 최소 여백은 심볼 지름의 20% 이상을 권장합니다.

## 컬러 시스템

| 용도 | CSS 변수 | 라이트 모드 | 다크 모드 | 비고 |
| --- | --- | --- | --- | --- |
| 브랜드 그래픽 심볼 | `--brand-coral` | `#D96B4F` | `#F08A6E` | 테라코타 코랄 (남녀 중립, 차트 하락색과 분리) |
| 링크 및 강조선 텍스트 | `--accent-ink` | `#B84D33` | `#F08A6E` | 라이트 대비 5.07:1(WCAG AA), 다크 7.38:1(AAA) |
| 기본 본문 잉크 | `--ink-primary` | `#1F1E1C` | `#EDEBE6` | 심볼 포인트 점 및 제목 텍스트 (웜 차콜) |
| 보조 설명 잉크 | `--ink-secondary` | `#57534E` | `#ABA49B` | 브랜드 부제 및 메타 정보 |
| 기본 캔버스 바탕 | `--surface-canvas` | `#F9F8F6` | `#141312` | 미세 웜 오프화이트 / 웜 차콜 바탕 |
| 활성 카드 표면 | `--surface-content` | `#FFFFFF` | `#1C1B19` | 10~12px 라운드 카드 및 상·하단 바 면 |
| 보조 리세스드 표면 | `--surface-recessed` | `#F2EFEA` | `#242220` | 필터 트랙, 출처 스트립, 인용문, 표 헤더 |
| 연한 테라코타 강조면 | `--surface-accent-soft` | `#FCF3F0` | `#2A1E1A` | 대표 배지, 선택 섹터 행, 복기 필 |

차트 기본색(`--sector-cobalt`)과 수혜·피해·관찰 시맨틱 색상(`--semantic-benefit`, `--semantic-pressure`, `--semantic-watch`)은 정보 판독 혼선을 막기 위해 기존 구분을 그대로 유지합니다.

## SVG 에셋 파일

- `apps/web/public/favicon.svg` 브라우저 탭 파비콘 (OS 라이트·다크 모드 자동 대응)
- `apps/web/public/brand/round-mark.svg` 라이트 배경용 단독 심볼
- `apps/web/public/brand/round-mark-dark.svg` 다크 배경용 단독 심볼
- `apps/web/public/brand/round-avatar.svg` 512x512 정사각형 프로필 아바타 (SNS·뉴스레터용)
- `apps/web/public/brand/round-wordmark.svg` 가로형 심볼 + 워드마크 + 부제 조합
- `apps/web/public/icons/icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `apple-touch-icon.png` PWA 및 iOS 홈 화면 아이콘 세트
- `apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`, `apps/web/public/offline.html` PWA 설치 및 오프라인 안내 구성
