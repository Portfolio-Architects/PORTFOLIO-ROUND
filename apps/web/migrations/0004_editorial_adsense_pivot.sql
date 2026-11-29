-- 0004_editorial_adsense_pivot.sql
-- Non-destructive D1 migration for the 1-person Value-Chain & Thesis Journal pivot (AdSense approval & differentiation).

-- 1. Add 9th sector: macro_shift ('거시·세상의 흐름') before 'other'
UPDATE sectors SET sort_order = 9 WHERE code = 'other';
INSERT OR IGNORE INTO sectors (code, default_label, custom_label, color_hex, sort_order) VALUES
  ('macro_shift', '거시·세상의 흐름', NULL, '#8C5A3C', 8);

-- 2. Extend briefings into full integrated reports without dropping existing table or FKs
ALTER TABLE briefings ADD COLUMN summary TEXT NOT NULL DEFAULT '';
ALTER TABLE briefings ADD COLUMN body_markdown TEXT NOT NULL DEFAULT '';
ALTER TABLE briefings ADD COLUMN cover_image_url TEXT NOT NULL DEFAULT '';
ALTER TABLE briefings ADD COLUMN thesis_status TEXT NOT NULL DEFAULT 'watching' CHECK (thesis_status IN ('watching', 'playing_out', 'revised', 'wrong', 'none'));
ALTER TABLE briefings ADD COLUMN confidence_pct INTEGER CHECK (confidence_pct IS NULL OR (confidence_pct >= 0 AND confidence_pct <= 100));
ALTER TABLE briefings ADD COLUMN bias_note TEXT NOT NULL DEFAULT '';
ALTER TABLE briefings ADD COLUMN base_scenario TEXT NOT NULL DEFAULT '';
ALTER TABLE briefings ADD COLUMN checkpoints_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE briefings ADD COLUMN followup_logs_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE briefings ADD COLUMN research_pack_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE briefings ADD COLUMN region_scope TEXT CHECK (region_scope IS NULL OR region_scope IN ('US', 'KR', 'US_KR', 'GLOBAL'));

CREATE INDEX IF NOT EXISTS idx_briefings_thesis_status ON briefings(thesis_status, status);

-- 3. Lightweight company tag join table decoupled from /map issue_company_edges (preserves manual_override)
CREATE TABLE IF NOT EXISTS briefing_companies (
  briefing_id TEXT NOT NULL REFERENCES briefings(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  impact_direction TEXT NOT NULL DEFAULT 'watch' CHECK (impact_direction IN ('benefit', 'pressure', 'watch')),
  PRIMARY KEY (briefing_id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_briefing_companies_company ON briefing_companies(company_id);

-- 4. Insert new site_texts keys (feature toggles default FALSE, about/SEO, ads.txt, review script)
INSERT OR IGNORE INTO site_texts (key, tab_group, label, default_value, custom_value, value_type) VALUES
  ('features.enable_map', 'features', '기업 연결 지도 (/map) 공개 노출', 'false', NULL, 'boolean'),
  ('features.enable_company_pages', 'features', '종목별 RSI 차트 페이지 (/companies/...) 공개 노출', 'false', NULL, 'boolean'),
  ('features.enable_columns_tab', 'features', '별도 칼럼 탭 (/columns) 공개 노출', 'false', NULL, 'boolean'),
  ('about.title', 'about_seo', '사이트 안내 페이지 제목 (/about)', '사이트 안내 · 편집 원칙', NULL, 'text'),
  ('about.body_markdown', 'about_seo', '사이트 안내 본문 (마크다운)', '## 이 사이트를 만든 이유

투자 이슈나 테마가 떠오를 때마다 기사 열 편, 공시, 커뮤니티 글을 뒤지며 **"그래서 진짜 수혜는 누구고, 원가 피해와 핵심 리스크는 무엇인가"**를 정리하는 일은 생각보다 많은 시간을 잡아먹습니다.

이 공간은 미국·한국 주식 밸류체인과 거시 흐름을 **비교표와 인라인 그래프**로 3분 안에 읽을 수 있게 정리하고, 동시에 **세상이 왜 이 방향으로 움직이는지에 대한 1인 운영자의 개인적 관점과 편향, 그리고 사후 복기**를 기록하는 리서치 저널입니다.

## 편집 및 검증 원칙

1. **AI는 리서치 조수, 글은 100% 직접 작성:** 자동 수집 파이프라인은 공개 뉴스와 공식 공시(SEC EDGAR, OpenDART)의 팩트·숫자·비교표 초안만 참고 자료로 정리하며, 본문은 빈 캔버스에서 운영자가 직접 검증하고 작성합니다.
2. **근거 출처와 반대 시나리오 병기:** 기사·공시 기반 글에는 원문 출처를 명시하고, 내 기본 시나리오가 틀릴 수 있는 **반대 시나리오**와 **지켜볼 체크포인트**를 함께 기록합니다.
3. **살아있는 가설 추적과 사후 복기:** 발행 후 끝나는 일회성 글이 아니라, 시간이 지나며 가설이 맞았는지 빗나갔는지 상태(`관찰 중 · 적중·진행 중 · 수정됨 · 빗나감`)와 날짜별 복기 메모를 투명하게 남깁니다.
4. **투자자문 아님:** 모든 글은 개인의 학습·해석·복기 기록이며 특정 종목의 매수·매도 추천이나 목표주가를 제시하지 않습니다.', NULL, 'textarea'),
  ('about.contact_email', 'about_seo', '운영 문의 이메일', '', NULL, 'text'),
  ('seo.naver_site_verification', 'about_seo', '네이버 서치어드바이저 인증 코드', '', NULL, 'text'),
  ('seo.google_site_verification', 'about_seo', '구글 서치콘솔 인증 코드', '', NULL, 'text'),
  ('ads.ads_txt', 'ads', '/ads.txt 내용', '', NULL, 'textarea'),
  ('ads.review_script_enabled', 'ads', '애드센스 심사 단계 <head> 스크립트 출력', 'false', NULL, 'boolean');

-- 5. Refresh default_value copy for journal identity (never overwrites user custom_value)
UPDATE site_texts
SET default_value = '밸류체인·2차 영향 리서치 & 개인 투자 관점 저널'
WHERE key = 'brand.subtitle';

UPDATE site_texts
SET default_value = '오늘의 관점'
WHERE key = 'nav.tab_home';

UPDATE site_texts
SET default_value = '표면 뉴스 너머, 밸류체인 수혜와 세상의 방향'
WHERE key = 'home.hero_title';

UPDATE site_texts
SET default_value = '이슈의 진짜 수혜·원가 피해·핵심 리스크를 비교표와 그래프로 정리하고, 세상의 방향성에 대한 개인 관점과 사후 복기를 기록합니다.'
WHERE key = 'home.hero_description';

UPDATE site_texts
SET default_value = '발행 섹터 분포'
WHERE key = 'home.donut_title';

UPDATE site_texts
SET default_value = '조각을 눌러 직접 발행한 리포트를 섹터별로 모아보세요'
WHERE key = 'home.donut_subtitle';

UPDATE site_texts
SET default_value = '이차레이더 · Value-Chain & Thesis Journal'
WHERE key = 'home.donut_watermark';

UPDATE site_texts
SET default_value = '선택한 조건에 맞는 리포트가 아직 없습니다. 기간이나 섹터·가설 상태 필터를 넓혀보세요.'
WHERE key = 'home.empty_state';

UPDATE site_texts
SET default_value = '본 사이트의 모든 글·비교표·그래프는 공개 뉴스와 공식 공시를 바탕으로 한 개인 투자 관점 및 밸류체인 해석 기록이며, 특정 종목의 매수·매도 추천이나 목표주가 제시, 투자자문이 아닙니다. 모든 투자 판단과 책임은 투자자 본인에게 있습니다.'
WHERE key = 'legal.disclaimer';
