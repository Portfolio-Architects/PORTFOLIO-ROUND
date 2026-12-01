-- 0005_brand_rebrand_round.sql
-- Non-destructive D1 migration refreshing default brand copy from 이차레이더 to 라운드 (Round).

UPDATE site_texts
SET default_value = '라운드',
    custom_value = CASE WHEN custom_value = '이차레이더' THEN NULL ELSE custom_value END
WHERE key = 'brand.name';

UPDATE site_texts
SET default_value = '다르게 보는 주식과 세상',
    custom_value = CASE
      WHEN custom_value IN ('뉴스 이면의 2차 연쇄 효과 · 한·미 주식 브리핑', '밸류체인·2차 영향 리서치 & 개인 투자 관점 저널')
      THEN NULL
      ELSE custom_value
    END
WHERE key = 'brand.subtitle';

UPDATE site_texts
SET default_value = '라운드 | 다르게 보는 주식과 세상',
    custom_value = CASE
      WHEN custom_value IN ('이차레이더 · 2nd-Order Stock Radar', '이차레이더 · Value-Chain & Thesis Journal')
      THEN NULL
      ELSE custom_value
    END
WHERE key = 'home.donut_watermark';

UPDATE site_texts
SET default_value = '© 2026 라운드 (Round). 원문 뉴스의 저작권은 각 언론사 및 공시 기관에 있습니다.',
    custom_value = CASE
      WHEN custom_value = '© 2026 이차레이더 (Second-Order Stock Radar). 원문 뉴스의 저작권은 각 언론사 및 공시 기관에 있습니다.'
      THEN NULL
      ELSE custom_value
    END
WHERE key = 'footer.copyright';
