-- 0008_company_profiles.sql
-- Add structured Korean company mini-profile JSON column to companies
-- and seed verified profiles for core MLCC / AI server value-chain stocks.

ALTER TABLE companies ADD COLUMN profile_json TEXT NOT NULL DEFAULT '{}';

UPDATE companies
SET profile_json = '{"oneLiner":"스마트폰, AI 서버, 전장용 MLCC 세계 1위 일본 전자부품사","rows":[{"label":"주요 사업부","value":"컴포넌트(MLCC·인덕터 등 수동부품), 디바이스 및 모듈(통신 모듈·배터리·센서)"},{"label":"주력 제품","value":"고용량·초소형 MLCC, RF 필터 및 통신 모듈, 전장용 수동부품"},{"label":"주요 고객사","value":"애플, 글로벌 완성차 및 전장 부품사, 글로벌 AI 서버·통신장비 제조사"},{"label":"핵심 경쟁사","value":"삼성전기, TDK, 타이요유덴, 교세라, 야게오"},{"label":"시장 지위","value":"글로벌 MLCC 점유율 1위(약 40%대 추정), 고부가 AI·전장 제품 비중 확대 중"}]}',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE tv_symbol = 'TSE:6981';

UPDATE companies
SET profile_json = '{"oneLiner":"MLCC, AI 서버용 패키지 기판, 카메라 모듈 주력 삼성 계열 전자부품사","rows":[{"label":"주요 사업부","value":"컴포넌트(MLCC), 패키지솔루션(FC-BGA 등 반도체 기판), 광학솔루션(카메라 모듈)"},{"label":"주력 제품","value":"AI 서버·전장용 고부가 MLCC, 서버·네트워크용 FC-BGA 기판, 모바일·전장 카메라 모듈"},{"label":"주요 고객사","value":"삼성전자, 애플, 글로벌 빅테크(AI 서버), 글로벌 완성차·전장 업체"},{"label":"핵심 경쟁사","value":"무라타 제작소, TDK, 타이요유덴(MLCC), 이비덴·신코덴키(FC-BGA)"},{"label":"시장 지위","value":"글로벌 MLCC 2위권, AI 서버용 고부가 MLCC와 패키지 기판 비중 확대 중"}]}',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE tv_symbol = 'KRX:009150';

UPDATE companies
SET profile_json = '{"oneLiner":"아이폰과 맥 하드웨어, 앱스토어와 클라우드 서비스 중심 글로벌 빅테크","rows":[{"label":"주요 사업부","value":"제품(아이폰·맥·아이패드·웨어러블), 서비스(앱스토어·클라우드·결제·구독)"},{"label":"주력 제품","value":"아이폰, 맥, 아이패드, 애플워치·에어팟, 자체 설계 애플 실리콘(M·A 시리즈)"},{"label":"핵심 공급망","value":"TSMC(반도체 위탁생산), 폭스콘(조립), 삼성전자·SK하이닉스·무라타·삼성전기(부품)"},{"label":"핵심 경쟁사","value":"삼성전자, 화웨이·샤오미(스마트폰), 마이크로소프트·구글(OS·AI 생태계)"},{"label":"체크 포인트","value":"메모리·MLCC 등 핵심 부품 원가 변동이 하드웨어 매출총이익률에 미치는 영향"}]}',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE tv_symbol = 'NASDAQ:AAPL';

UPDATE companies
SET profile_json = '{"oneLiner":"MLCC와 전기차, 전력용 콘덴서 주력 국내 수동부품 전문사","rows":[{"label":"주요 사업부","value":"MLCC, DCLC(전력변환용 필름 콘덴서), 전력용 콘덴서, 세라믹 디스크 콘덴서"},{"label":"주력 제품","value":"전장·산업용 MLCC, 전기차 인버터용 DCLC, 태양광·전력망용 콘덴서"},{"label":"주요 고객사","value":"현대모비스·LG전자·삼성전자 등 국내외 완성차·전장 및 가전 제조사"},{"label":"핵심 경쟁사","value":"삼성전기, 무라타 제작소, TDK, 야게오"},{"label":"시장 지위","value":"국내에서 삼성전기 다음으로 거론되는 MLCC 제조사로 전기차용 DCLC 경쟁력 보유"}]}',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE tv_symbol = 'KRX:001820';

UPDATE companies
SET profile_json = '{"oneLiner":"세라믹 칩(MLCC, 바리스터), 안테나, 전기차용 BLDC 모터 전문 부품사","rows":[{"label":"주요 사업부","value":"세라믹 칩(MLCC·칩 바리스터 등), 안테나(NFC·UWB·전장 안테나), BLDC 모터"},{"label":"주력 제품","value":"정전기 보호 소자(칩 바리스터), 산업·통신·전장용 MLCC, 자동차용 안테나·모터"},{"label":"주요 고객사","value":"국내외 스마트폰 제조사, 글로벌 통신장비 및 완성차·전장 부품사"},{"label":"핵심 경쟁사","value":"삼성전기, 삼화콘덴서, 무라타 제작소, TDK"},{"label":"체크 포인트","value":"전장·통신장비향 MLCC 매출 비중 확대와 전사 수익성 개선 여부"}]}',
    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
WHERE tv_symbol = 'KRX:052710';
