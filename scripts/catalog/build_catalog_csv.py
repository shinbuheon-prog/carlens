"""S12: build the Phase 2 catalog seed CSVs from the checked research (docs/research/catalog_kr_2026-10.md).

Rules (00 D-35, D-66, D-80~D-88):
- Only models seen on official Korean sites / official price lists. LR and Bentley sites were not reachable or have no
  Korean model page: Land Rover comes from the user-provided official price chart (260408, VAT included);
  Bentley is left out.
- Prices go into price/valid_from only when the price list states VAT inclusion (BMW, Land Rover). Every other
  observed official price goes to price_observed* columns. D-90 (2026-10-04): an official consumer price shown without a VAT
  statement is also published as price with vat_status NOT_STATED (browse surfaces only, labelled); pre-contract prices,
  prices after tax benefits and pages without trim names stay observed-only.
- Generation codes only when an official page states them; otherwise code = "현행" (current, no official code).
- drivetrain only when the trim name states it (xDrive / 4MATIC / quattro / AWD); otherwise blank (no guessing FWD/RWD).
- verified_at: BMW rows were compared against the official PDF whose sha256 matches the bmw.co.kr link (same check as
  G60, user instruction 2026-10-03). Land Rover rows stay unverified (no official URL reachable). Nothing else is verified.
Run: python scripts/catalog/build_catalog_csv.py  (rewrites supabase/seed/{brands,segments,vehicles,generations}.csv,
appends Phase 2 rows to trims_kr.csv after the existing G60/W214 rows, writes vehicle_images.csv, discovery_edges.csv)
"""
import csv, io, json, re, pathlib, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[2]
SEED = ROOT / 'supabase' / 'seed'
W = '{""RIDE"":3,""HANDLING"":3,""NVH"":3,""POWERTRAIN"":3,""INTERIOR_QUALITY"":3,""INFOTAINMENT"":3,""VALUE"":3}'
BMW_URL = 'https://bmwfinancial.co.kr/bmw/bmw-pricelist-pdf/september_2026_pricelist.pdf'
BMW_CHECKED = '2026-10-04T03:00:00+09:00'

BRANDS = [
    ('bmw', 'BMW', 'BMW', 'DE'), ('mercedes-benz', 'Mercedes-Benz', '메르세데스-벤츠', 'DE'), ('audi', 'Audi', '아우디', 'DE'),
    ('lexus', 'Lexus', '렉서스', 'JP'), ('genesis', 'Genesis', '제네시스', 'KR'), ('porsche', 'Porsche', '포르쉐', 'DE'),
    ('tesla', 'Tesla', '테슬라', 'US'), ('volvo', 'Volvo', '볼보', 'SE'), ('jeep', 'Jeep', '지프', 'US'),
    ('land-rover', 'Land Rover', '랜드로버', 'GB'),
    ('polestar', 'Polestar', '폴스타', 'SE'), ('mini', 'MINI', 'MINI', 'GB'),  # 00 D-122
]
# editorial segments (carlens classification, not a manufacturer fact)
SEGMENTS = [
    ('PREMIUM_MIDSIZE_SEDAN', '준대형 프리미엄 세단', 'SEDAN'), ('PREMIUM_COMPACT_SEDAN', '중형 프리미엄 세단', 'SEDAN'),
    ('PREMIUM_FULLSIZE_SEDAN', '대형 프리미엄 세단', 'SEDAN'), ('PREMIUM_COMPACT_SUV', '소형 프리미엄 SUV', 'SUV'),
    ('PREMIUM_MIDSIZE_SUV', '중형 프리미엄 SUV', 'SUV'), ('PREMIUM_FULLSIZE_SUV', '대형 프리미엄 SUV', 'SUV'),
    ('OFFROAD_SUV', '오프로드 SUV', 'SUV'), ('SPORTS_CAR', '스포츠카', 'COUPE'), ('GRAN_COUPE', '그란 쿠페', 'COUPE'),
    ('LUXURY_ROADSTER', '럭셔리 로드스터', 'CONVERTIBLE'), ('PICKUP', '픽업', 'PICKUP'),
    # D-122 (MINI): no existing segment fits a premium subcompact hatch / convertible
    ('PREMIUM_SUBCOMPACT_HATCH', '소형 프리미엄 해치백', 'HATCH'), ('PREMIUM_SUBCOMPACT_CONVERTIBLE', '소형 프리미엄 컨버터블', 'CONVERTIBLE'),
]
# (brand, slug, model_name, model_ko, segment, tier, gen_code, gen_slug, start_year)
V = []
def veh(*a): V.append(a)
# existing V1 rows keep their slugs
veh('bmw', '5-series', '5 Series', '5시리즈', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_A', 'G60', 'g60', 2023)
veh('mercedes-benz', 'e-class', 'E-Class', 'E클래스', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_A', 'W214', 'w214', 2023)
veh('audi', 'a6', 'A6', 'A6', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_B', 'C9', 'c9', 2025)
# Genesis (00 D-116, 2026-10-06 owner: domestic premium brand added for comparison; codes not stated on genesis.com -> 현행)
for s_, n_, seg_ in [('gv60', 'GV60', 'PREMIUM_COMPACT_SUV'), ('g70', 'G70', 'PREMIUM_COMPACT_SEDAN'), ('g80', 'G80', 'PREMIUM_MIDSIZE_SEDAN'),
                     ('gv70', 'GV70', 'PREMIUM_MIDSIZE_SUV'), ('gv80', 'GV80', 'PREMIUM_FULLSIZE_SUV'), ('g90', 'G90', 'PREMIUM_FULLSIZE_SEDAN')]:
    veh('genesis', s_, n_, n_, seg_, 'TIER_B', '현행', f'genesis-{s_}-current', None)
# BMW (codes from bmw.co.kr model page titles)
for s, n, k, seg, tier, code in [
    ('3-series', '3 Series', '3시리즈', 'PREMIUM_COMPACT_SEDAN', 'TIER_A', 'G20'), ('7-series', '7 Series', '7시리즈', 'PREMIUM_FULLSIZE_SEDAN', 'TIER_B', 'G70'),
    ('x1', 'X1', 'X1', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'U11'), ('x2', 'X2', 'X2', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'U10'),
    ('x3', 'X3', 'X3', 'PREMIUM_MIDSIZE_SUV', 'TIER_B', 'G45'), ('x4', 'X4', 'X4', 'PREMIUM_MIDSIZE_SUV', 'TIER_B', 'G02'),
    ('x5', 'X5', 'X5', 'PREMIUM_FULLSIZE_SUV', 'TIER_A', 'G05'), ('x6', 'X6', 'X6', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'G06'),
    ('x7', 'X7', 'X7', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'G07'), ('i4', 'i4', 'i4', 'GRAN_COUPE', 'TIER_B', 'G26'),
    ('i5', 'i5', 'i5', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_B', 'G60'), ('i7', 'i7', 'i7', 'PREMIUM_FULLSIZE_SEDAN', 'TIER_B', 'G70'),
    ('ix', 'iX', 'iX', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'i20'), ('ix1', 'iX1', 'iX1', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'U11'),
    ('ix2', 'iX2', 'iX2', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'U10'), ('ix3', 'iX3', 'iX3', 'PREMIUM_MIDSIZE_SUV', 'TIER_B', 'NA5')]:
    veh('bmw', s, n, k, seg, tier, code, f'bmw-{s}-{code.lower()}', None)
# Mercedes-Benz (codes from the KR model page data; "-fl" facelift suffix dropped, noted in docs/research)
for s, n, k, seg, tier, code in [
    ('s-class', 'S-Class', 'S클래스', 'PREMIUM_FULLSIZE_SEDAN', 'TIER_A', 'W223'), ('gla', 'GLA', 'GLA', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'H247'),
    ('glb', 'GLB', 'GLB', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'X247'), ('glc', 'GLC', 'GLC', 'PREMIUM_MIDSIZE_SUV', 'TIER_B', 'X254'),
    ('glc-coupe', 'GLC Coupé', 'GLC 쿠페', 'PREMIUM_MIDSIZE_SUV', 'TIER_B', 'C254'), ('gle', 'GLE', 'GLE', 'PREMIUM_FULLSIZE_SUV', 'TIER_A', 'V167'),
    ('gle-coupe', 'GLE Coupé', 'GLE 쿠페', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'C167'), ('gls', 'GLS', 'GLS', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'X167'),
    ('g-class', 'G-Class', 'G클래스', 'OFFROAD_SUV', 'TIER_B', 'W465'), ('g-class-electric', 'G-Class Electric', '전기 G클래스', 'OFFROAD_SUV', 'TIER_B', 'N465'),
    ('eqa', 'EQA', 'EQA', 'PREMIUM_COMPACT_SUV', 'TIER_B', 'H243'), ('eqb', 'EQB', 'EQB', 'PREMIUM_COMPACT_SUV', 'TIER_B', '현행'),
    ('eqe', 'EQE', 'EQE', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_B', 'V295'), ('eqe-suv', 'EQE SUV', 'EQE SUV', 'PREMIUM_MIDSIZE_SUV', 'TIER_B', 'X294'),
    ('eqs-suv', 'EQS SUV', 'EQS SUV', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'X296'),
    ('maybach-s-class', 'Mercedes-Maybach S-Class', '마이바흐 S클래스', 'PREMIUM_FULLSIZE_SEDAN', 'TIER_B', 'Z223'),
    ('maybach-gls', 'Mercedes-Maybach GLS', '마이바흐 GLS', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'X167'),
    ('maybach-eqs-suv', 'Mercedes-Maybach EQS SUV', '마이바흐 EQS SUV', 'PREMIUM_FULLSIZE_SUV', 'TIER_B', 'Z296'),
    ('maybach-sl', 'Mercedes-Maybach SL', '마이바흐 SL', 'LUXURY_ROADSTER', 'TIER_B', 'Z232')]:
    veh('mercedes-benz', s, n, k, seg, tier, code, f'mb-{s}-{code.lower()}' if code != '현행' else f'mb-{s}-current', None)
for b, s, n, k, seg, tier in [
    ('audi', 'a5', 'A5', 'A5', 'PREMIUM_COMPACT_SEDAN', 'TIER_B'), ('audi', 'q5', 'Q5', 'Q5', 'PREMIUM_MIDSIZE_SUV', 'TIER_B'),
    ('audi', 'q7', 'Q7', 'Q7', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'), ('audi', 'q8', 'Q8', 'Q8', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'),
    ('audi', 'q4-e-tron', 'Q4 e-tron', 'Q4 e-tron', 'PREMIUM_COMPACT_SUV', 'TIER_B'), ('audi', 'q6-e-tron', 'Q6 e-tron', 'Q6 e-tron', 'PREMIUM_MIDSIZE_SUV', 'TIER_B'),
    ('audi', 'e-tron-gt', 'e-tron GT', 'e-tron GT', 'GRAN_COUPE', 'TIER_B'),
    ('porsche', 'cayenne', 'Cayenne', '카이엔', 'PREMIUM_FULLSIZE_SUV', 'TIER_A'), ('porsche', 'cayenne-electric', 'Cayenne Electric', '카이엔 일렉트릭', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'),
    ('porsche', '911', '911', '911', 'SPORTS_CAR', 'TIER_B'), ('porsche', 'taycan', 'Taycan', '타이칸', 'GRAN_COUPE', 'TIER_B'),
    ('porsche', 'panamera', 'Panamera', '파나메라', 'GRAN_COUPE', 'TIER_B'), ('porsche', 'macan-electric', 'Macan Electric', '마칸 일렉트릭', 'PREMIUM_MIDSIZE_SUV', 'TIER_B'),
    ('tesla', 'model-y', 'Model Y', '모델 Y', 'PREMIUM_MIDSIZE_SUV', 'TIER_A'), ('tesla', 'model-3', 'Model 3', '모델 3', 'PREMIUM_COMPACT_SEDAN', 'TIER_B'),
    ('tesla', 'cybertruck', 'Cybertruck', '사이버트럭', 'PICKUP', 'TIER_B'),
    ('lexus', 'es', 'ES', 'ES', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_A'), ('lexus', 'nx', 'NX', 'NX', 'PREMIUM_MIDSIZE_SUV', 'TIER_B'),
    ('lexus', 'rx', 'RX', 'RX', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'),
    ('volvo', 'xc40', 'XC40', 'XC40', 'PREMIUM_COMPACT_SUV', 'TIER_B'), ('volvo', 'xc60', 'XC60', 'XC60', 'PREMIUM_MIDSIZE_SUV', 'TIER_A'),
    ('volvo', 'xc90', 'XC90', 'XC90', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'), ('volvo', 'ex30', 'EX30', 'EX30', 'PREMIUM_COMPACT_SUV', 'TIER_B'),
    ('volvo', 'ex90', 'EX90', 'EX90', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'), ('volvo', 'es90', 'ES90', 'ES90', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_B'),
    ('volvo', 's90', 'S90', 'S90', 'PREMIUM_MIDSIZE_SEDAN', 'TIER_B'), ('jeep', 'wrangler', 'Wrangler', '랭글러', 'OFFROAD_SUV', 'TIER_B'),
    ('land-rover', 'defender', 'Defender', '디펜더', 'OFFROAD_SUV', 'TIER_A'), ('land-rover', 'range-rover', 'Range Rover', '레인지로버', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'),
    ('land-rover', 'range-rover-sport', 'Range Rover Sport', '레인지로버 스포츠', 'PREMIUM_FULLSIZE_SUV', 'TIER_A'),
    ('land-rover', 'discovery', 'Discovery', '디스커버리', 'PREMIUM_FULLSIZE_SUV', 'TIER_B'),
    ('land-rover', 'range-rover-evoque', 'Range Rover Evoque', '레인지로버 이보크', 'PREMIUM_COMPACT_SUV', 'TIER_B')]:
    veh(b, s, n, k, seg, tier, '현행', f'{b if b != "mercedes-benz" else "mb"}-{s}-current', None)
# Polestar · MINI (00 D-122, 2026-10-07 owner): TIER_B only, no generation code on the official KR pages -> 현행.
# Polestar 5 is "2027년 국내 출시 예정" on polestar.com/kr -> left out until it is on sale.
for b, s, n, k, seg in [
    ('polestar', 'polestar-2', 'Polestar 2', '폴스타 2', 'PREMIUM_COMPACT_SEDAN'), ('polestar', 'polestar-3', 'Polestar 3', '폴스타 3', 'PREMIUM_FULLSIZE_SUV'),
    ('polestar', 'polestar-4', 'Polestar 4', '폴스타 4', 'PREMIUM_MIDSIZE_SUV'),
    ('mini', 'cooper-3-door', 'MINI Cooper', 'MINI 쿠퍼', 'PREMIUM_SUBCOMPACT_HATCH'), ('mini', 'cooper-5-door', 'MINI Cooper 5-Door', 'MINI 쿠퍼 5도어', 'PREMIUM_SUBCOMPACT_HATCH'),
    ('mini', 'cooper-convertible', 'MINI Cooper Convertible', 'MINI 쿠퍼 컨버터블', 'PREMIUM_SUBCOMPACT_CONVERTIBLE'),
    ('mini', 'cooper-electric', 'All-Electric MINI Cooper', 'MINI 일렉트릭 쿠퍼', 'PREMIUM_SUBCOMPACT_HATCH'),
    ('mini', 'aceman-electric', 'All-Electric MINI Aceman', 'MINI 일렉트릭 에이스맨', 'PREMIUM_COMPACT_SUV'),
    ('mini', 'countryman', 'MINI Countryman', 'MINI 컨트리맨', 'PREMIUM_COMPACT_SUV'),
    ('mini', 'countryman-electric', 'All-Electric MINI Countryman', 'MINI 일렉트릭 컨트리맨', 'PREMIUM_COMPACT_SUV')]:
    veh(b, s, n, k, seg, 'TIER_B', '현행', f'{s}-current' if b == 'polestar' else f'mini-{s}-current', None)

def fuel_of(name, section=None):
    if section:
        return {'가솔린': 'gasoline', '디젤': 'diesel', '플러그인 하이브리드': 'phev', '순수 전기': 'ev'}[section]
    n = name
    if re.search(r'e-tron|Electric|EQ|EX\d|ES90|Model|Cyber|500e|350e|Q[46]|Polestar', n): return 'ev'
    if re.search(r'E-Hybrid|T8|450h\+|P\d{3}e\b| e |e 4MATIC|350 e', n): return 'phev'
    if re.search(r'\d{3}h\b', n): return 'hev'
    if re.search(r'\bd\b|TDI|\bD\d{3}|\d{3} ?d\b', n): return 'diesel'
    return 'gasoline'
def drive_of(name):
    return 'AWD' if re.search(r'xDrive|4MATIC|quattro|AWD|4M\b', name) else ''

T = []  # (gen_slug, trim, fuel, drive, price, valid_from, url, verified, observed, observed_src, observed_note)
def bmw(gen, section, rows):
    for name, price in rows:
        T.append((gen, name, fuel_of(name, section), drive_of(name), price, '2026-09-01', BMW_URL, BMW_CHECKED, '', '', '', 'INCLUDED_STATED'))
# BMW 2026년 9월 가격표 (VAT 포함 명시)
bmw('bmw-3-series-g20', '가솔린', [('320i', 60800000), ('320i M 스포츠', 64000000), ('M340i 프로', 86300000)])
bmw('bmw-3-series-g20', '디젤', [('320d', 63500000), ('320d M 스포츠', 66500000), ('320d xDrive', 66300000), ('320d xDrive M 스포츠', 69300000)])
bmw('bmw-7-series-g70', '가솔린', [('740i xDrive M 스포츠', 177400000), ('740i xDrive M 스포츠 프로', 181000000)])
bmw('bmw-7-series-g70', '디젤', [('740d xDrive M 스포츠', 152100000)])
bmw('bmw-7-series-g70', '플러그인 하이브리드', [('750e xDrive 디자인 퓨어 엑설런스', 202500000), ('750e xDrive M 스포츠', 205500000)])
bmw('bmw-x1-u11', '가솔린', [('X1 xDrive20i xLine', 64400000), ('X1 xDrive20i M 스포츠', 69300000), ('X1 M35i xDrive 프로', 76100000)])
bmw('bmw-x1-u11', '디젤', [('X1 sDrive18d xLine', 60400000), ('X1 sDrive18d M 스포츠', 65200000)])
bmw('bmw-x2-u10', '가솔린', [('X2 xDrive20i M 스포츠', 70700000), ('X2 M35i xDrive 프로', 78500000)])
bmw('bmw-x3-g45', '가솔린', [('X3 20 xDrive', 70400000), ('X3 20 xDrive M 스포츠', 76700000), ('X3 30 xDrive M 스포츠 프로', 86300000), ('X3 M50 xDrive 프로', 101500000)])
bmw('bmw-x3-g45', '디젤', [('X3 20d xDrive', 74200000), ('X3 20d xDrive M 스포츠', 80500000)])
bmw('bmw-x4-g02', '가솔린', [('X4 xDrive20i xLine', 74300000), ('X4 xDrive20i M 스포츠 프로', 80400000)])
bmw('bmw-x4-g02', '디젤', [('X4 xDrive20d M 스포츠', 83400000)])
bmw('bmw-x5-g05', '가솔린', [('X5 xDrive40i xLine (7인승)', 125200000), ('X5 xDrive40i M 스포츠', 131900000), ('X5 xDrive40i M 스포츠 (7인승)', 134900000), ('X5 M60i xDrive 프로', 160400000)])
bmw('bmw-x5-g05', '디젤', [('X5 xDrive30d xLine (7인승)', 119200000), ('X5 xDrive30d M 스포츠', 124300000), ('X5 xDrive30d M 스포츠 (7인승)', 126800000), ('X5 xDrive40d M 스포츠 프로', 134400000)])
bmw('bmw-x5-g05', '플러그인 하이브리드', [('X5 xDrive50e xLine', 132500000), ('X5 xDrive50e M 스포츠 프로', 139200000)])
bmw('bmw-x6-g06', '가솔린', [('X6 xDrive40i M 스포츠', 135300000), ('X6 M60i xDrive 프로', 166200000)])
bmw('bmw-x6-g06', '디젤', [('X6 xDrive30d M 스포츠', 129300000), ('X6 xDrive40d M 스포츠 프로', 141400000)])
bmw('bmw-x7-g07', '가솔린', [('X7 xDrive40i 디자인 퓨어 엑설런스 (7인승)', 154700000), ('X7 xDrive40i 디자인 퓨어 엑설런스 (6인승)', 156700000), ('X7 xDrive40i M 스포츠 (7인승)', 157800000), ('X7 xDrive40i M 스포츠 (6인승)', 159800000), ('X7 M60i xDrive M 스포츠 프로', 188000000)])
bmw('bmw-x7-g07', '디젤', [('X7 xDrive40d 디자인 퓨어 엑설런스 (7인승)', 155700000), ('X7 xDrive40d 디자인 퓨어 엑설런스 (6인승)', 157700000), ('X7 xDrive40d M 스포츠 (7인승)', 158800000), ('X7 xDrive40d M 스포츠 (6인승)', 160800000)])
bmw('bmw-i4-g26', '순수 전기', [('i4 eDrive40 그란 쿠페 M 스포츠', 79100000), ('i4 eDrive40 그란 쿠페 M 스포츠 프로', 85400000), ('i4 M60 xDrive 그란 쿠페', 84900000), ('i4 M60 xDrive 그란 쿠페 프로', 91900000)])
bmw('bmw-i5-g60', '순수 전기', [('i5 eDrive40', 84900000), ('i5 eDrive40 M 스포츠', 97000000), ('i5 xDrive40 M 스포츠', 106000000), ('i5 xDrive40 M 스포츠 프로', 108100000), ('i5 M60 xDrive 프로', 140900000)])
bmw('bmw-i7-g70', '순수 전기', [('i7 eDrive50 M 스포츠', 182500000), ('i7 xDrive60 디자인 퓨어 엑설런스', 213500000), ('i7 xDrive60 M 스포츠', 216500000)])
bmw('bmw-ix-i20', '순수 전기', [('iX xDrive45 M 스포츠', 126800000), ('iX xDrive60 M 스포츠 프로', 156700000), ('iX M70 xDrive', 180900000)])
bmw('bmw-ix1-u11', '순수 전기', [('iX1 eDrive 20 xLine', 64800000), ('iX1 eDrive 20 M 스포츠', 66900000), ('iX1 xDrive30 M 스포츠', 70500000)])
bmw('bmw-ix2-u10', '순수 전기', [('iX2 eDrive 20 M 스포츠 프로', 67700000)])
bmw('bmw-ix3-na5', '순수 전기', [('iX3 50 xDrive SE', 79900000), ('iX3 50 xDrive M 스포츠', 87600000), ('iX3 50 xDrive M 스포츠 W', 87800000), ('iX3 50 xDrive M 스포츠 프로', 92800000)])

# Land Rover official price chart 260408 ("단위: 원, 부가세 포함", dashcam·hi-pass·ONE CARE 포함). 2026-10-05: the same PDF is
# published on the official sites (URL from the owner; Claude Code opened the brand pages, downloaded the PDFs and compared
# all 31 trims line by line — all equal). Defender/Discovery link to landroverkorea.co.kr, Range Rover family to rangerover.com.
LR_URL = {'rr': 'https://www.rangerover.com/content/dam/lrdx/pdfs/kr/260408_RR_PRICE%20CHART_DX.pdf',
          'def': 'https://www.landroverkorea.co.kr/content/dam/lrdx/pdfs/kr/260408_DEF_PRICE%20CHART_DX.pdf',
          'dis': 'https://www.landroverkorea.co.kr/content/dam/lrdx/pdfs/kr/260408_DIS_PRICE%20CHART_DX.pdf'}
LR_CHECKED = '2026-10-05T23:10:00+09:00'
def lr(gen, rows):
    url = LR_URL['def'] if 'defender' in gen else LR_URL['dis'] if 'discovery' in gen else LR_URL['rr']
    for name, price in rows:
        T.append((gen, name, fuel_of(name), drive_of(name), price, '2026-04-01', url, LR_CHECKED, '', '', '공식 가격표 260408 (블랙박스·하이패스·ONE CARE 포함)', 'INCLUDED_STATED'))
lr('land-rover-range-rover-current', [('P550e Autobiography SWB', 248270000), ('P530 Autobiography SWB', 251670000), ('P530 Autobiography LWB', 263770000), ('P530 Autobiography LWB (7 seat)', 258770000), ('P615 LWB SV', 346070000), ('P615 LWB SV Black', 362670000)])
lr('land-rover-range-rover-sport-current', [('P360 Dynamic SE', 136570000), ('P360 Dynamic HSE', 145270000), ('P400 Autobiography', 161970000), ('P550e Dynamic HSE', 181670000), ('P635 SV', 225670000), ('P635 SV Black', 235270000), ('P635 SV Carbon', 246870000)])
lr('land-rover-range-rover-evoque-current', [('P250 S', 75900000), ('P250 Dynamic SE', 82370000)])
lr('land-rover-defender-current', [('90 D250 X-Dynamic SE', 111370000), ('90 P400 X', 145070000), ('110 D250 X-Dynamic SE', 116570000), ('110 D300 X-Dynamic HSE', 130770000), ('110 P300 X-Dynamic SE', 120170000), ('110 P400 X', 154870000), ('110 P400 Trophy (Yellow)', 147570000), ('110 P400 Trophy (Green)', 147570000), ('110 P635 OCTA', 230170000), ('110 P635 OCTA Black', 245470000), ('130 P400 X-Dynamic HSE', 159270000), ('130 P400 Outbound', 147470000)])
lr('land-rover-discovery-current', [('P300 S', 98400000), ('D350 Dynamic HSE', 129270000), ('P360 Dynamic HSE', 132170000), ('P360 Tempest', 138370000)])

# Genesis official price lists 2026-10 (genesis.com download center, "판매가격 공급가액(부가세)" = VAT included, 개별소비세 5% 기준).
# One row per model: the printed "기본 모델" price. Engine / drive / seat changes are priced as options there, so they stay
# out (D-35: options excluded). GV60: the price before tax benefits (D-90: prices after tax benefits are not used).
# The PDFs open through a POST endpoint, so the source link is the download-center page that lists them.
GEN_URL = 'https://www.genesis.com/kr/ko/support/download-center/genesis-models.html'
GEN_CHECKED = '2026-10-06T11:30:00+09:00'
def genesis(gen, name, fuel, price, pdf):
    T.append((gen, name, fuel, '', price, '2026-10-01', GEN_URL, GEN_CHECKED, '', '', f'공식 가격표 {pdf} 기본 모델(옵션 제외)', 'INCLUDED_STATED'))
genesis('genesis-gv60-current', 'GV60 기본 모델 · 스탠다드 2WD', 'ev', 68280000, 'genesis-gv60-pricelist-kor-202610.pdf')
genesis('genesis-g70-current', 'G70 기본 모델 · 가솔린 2.5 터보 2WD', 'gasoline', 45000000, 'genesis-g70-pricelist-kor-202610.pdf')
genesis('genesis-g80-current', 'G80 기본 모델 · 가솔린 2.5 터보 2WD', 'gasoline', 60630000, 'genesis-g80-pricelist-kor-202610.pdf')
genesis('genesis-gv70-current', 'GV70 기본 모델 · 가솔린 2.5 터보 2WD', 'gasoline', 54730000, 'genesis-gv70-pricelist-kor-202610.pdf')
genesis('genesis-gv80-current', 'GV80 기본 모델 · 가솔린 2.5 터보 2WD 5인승', 'gasoline', 69850000, 'genesis-gv80-pricelist-kor-202610.pdf')
genesis('genesis-g90-current', 'G90 기본 모델 · 가솔린 3.5 터보 2WD', 'gasoline', 97480000, 'genesis-g90-pricelist-kor-202610.pdf')

# MINI official price list on mini.co.kr (00 D-122): "2026년식 MINI 모델 가격표 (2026.07.01 기준)", "권장 소비자 가격
# (부가세 포함)" = VAT stated -> INCLUDED_STATED, valid_from = 2026-07-01 (D-35). All 24 prices equal the per-model option
# lists linked from the same page (minikr.co.kr …-Price-Option-List.pdf); trim names follow those lists. Trims priced
# "추후 공개" there are not on the price list either. Drivetrain = the option list's 구동 방식 row (전륜구동 FWD, 사륜구동 AWD).
MINI_URL = 'https://www.mini.co.kr/content/dam/MINI/marketKR/mini_co_kr/pricelist/MINI-All-Models-Price-List_260812.pdf.asset.1786514064991.pdf'
MINI_CHECKED = '2026-10-07T23:15:00+09:00'
def mini(gen, pdf, fuel, rows, year=''):
    for name, drive, price in rows:
        T.append((gen, name, fuel, drive, price, '2026-07-01', MINI_URL, MINI_CHECKED, '', '', f'공식 가격표 2026년식(2026.07.01 기준, 부가세 포함). 차종별 옵션 리스트 {pdf}{year}와 같음', 'INCLUDED_STATED'))
mini('mini-cooper-3-door-current', 'MINI-COOPER', 'gasoline', [('The MINI Cooper C Essential', 'FWD', 36300000), ('The MINI Cooper C Classic', 'FWD', 42500000),
     ('The MINI Cooper S Favoured', 'FWD', 48300000), ('The MINI John Cooper Works', 'FWD', 55900000)])
mini('mini-cooper-5-door-current', 'MINI-COOPER-5-DOOR', 'gasoline', [('The MINI Cooper 5-Door C Essential', 'FWD', 37600000), ('The MINI Cooper 5-Door C Classic', 'FWD', 43900000),
     ('The MINI Cooper 5-Door S Favoured', 'FWD', 49800000)])
mini('mini-cooper-convertible-current', 'MINI-COOPER-CONVERTIBLE', 'gasoline', [('The MINI Cooper Convertible C Classic', 'FWD', 48900000),
     ('The MINI Cooper Convertible S Favoured', 'FWD', 53900000), ('The MINI JCW Convertible', 'FWD', 59900000)])
mini('mini-countryman-current', 'MINI-COUNTRYMAN', 'gasoline', [('The MINI Countryman S ALL4 Essential Edition', 'AWD', 46200000), ('The MINI Countryman S ALL4 Classic', 'AWD', 51300000),
     ('The MINI Countryman S ALL4 Favoured', 'AWD', 57500000), ('The MINI JCW Countryman ALL4', 'AWD', 67200000)])
mini('mini-cooper-electric-current', 'ALL-ELECTRIC-MINI-COOPER', 'ev', [('The All-Electric MINI Cooper SE Classic Limited', 'FWD', 49900000),
     ('The All-Electric MINI Cooper SE Classic', 'FWD', 52500000), ('The All-Electric MINI Cooper SE Favoured', 'FWD', 56100000), ('The All-Electric MINI JCW', 'FWD', 60500000)], ' (26년식)')
mini('mini-aceman-electric-current', 'ALL-ELECTRIC-MINI-ACEMAN', 'ev', [('The All-Electric MINI Aceman E Classic', 'FWD', 49800000),
     ('The All-Electric MINI Aceman SE Favoured', 'FWD', 58000000), ('The All-Electric MINI JCW Aceman', 'FWD', 62500000)], ' (26년식)')
mini('mini-countryman-electric-current', 'ALL-ELECTRIC-MINI-COUNTRYMAN', 'ev', [('The All-Electric MINI Countryman E Classic', 'FWD', 58900000),
     ('The All-Electric MINI Countryman SE ALL4 Favoured', 'AWD', 63500000), ('The All-Electric MINI Countryman SE ALL4 JCW', 'AWD', 66100000)], ' (26년식)')

# official KR prices without a VAT statement (D-35 -> D-90): published as NOT_STATED when the page is a consumer price list
# with trim names; otherwise observed only. valid_from = month of the page/list (D-35), verified_at = when Claude Code read it.
D90_EXCLUDE = ('사전계약', '세제 혜택', '트림명 미표시')
def obs(gen, rows, src, at, note):
    url = src if src.startswith('https://') else ''
    ok = 'VAT 표기 없음' in note and not any(x in note for x in D90_EXCLUDE)
    for name, price in rows:
        if ok:
            T.append((gen, name, fuel_of(name), drive_of(name), price, at[:7] + '-01', url, f'{at}T12:00+09:00', price, src, f'{at} {note}'.strip(), 'NOT_STATED'))
        else:
            T.append((gen, name, fuel_of(name), drive_of(name), '', '', url, '', price, src, f'{at} {note}'.strip(), ''))
MB = 'https://www.mercedes-benz.co.kr/content/dam/south-korea/passenger-cars/home/price-list/Mercedes-Benz-Korea-Price-List_261002.pdf'
mb26 = lambda gen, rows: obs(gen, rows, MB, '2026-10-02', '26년식, VAT 표기 없음')
mb26('mb-s-class-w223', [('S 350 d 4MATIC', 155000000), ('S 450 4MATIC', 162000000), ('S 450 4MATIC Long', 195000000), ('S 500 4MATIC Long', 217000000), ('S 580 4MATIC Long', 260000000)])
mb26('mb-gla-h247', [('GLA 250 4MATIC AMG Line', 70000000)])
mb26('mb-glb-x247', [('GLB 250 4MATIC', 72000000)])
mb26('mb-glc-x254', [('GLC 220 d 4MATIC', 82200000), ('GLC 300 4MATIC AVANTGARDE', 82500000), ('GLC 300 4MATIC AMG Line', 92500000)])
mb26('mb-glc-coupe-c254', [('GLC 300 4MATIC Coupé AVANTGARDE', 86600000), ('GLC 300 4MATIC Coupé AMG Line', 96900000)])
mb26('mb-gle-v167', [('GLE 300 d 4MATIC', 119200000), ('GLE 350 4MATIC', 118000000), ('GLE 450 4MATIC', 129000000), ('GLE 450 4MATIC AMG Line', 139000000)])
mb26('mb-gle-coupe-c167', [('GLE 450 d 4MATIC Coupé AMG Line', 134000000), ('GLE 450 4MATIC Coupé AMG Line', 142500000)])
mb26('mb-gls-x167', [('GLS 450 4MATIC AMG Line Premium', 158500000), ('GLS 580 4MATIC AMG Line', 193400000)])
mb26('mb-g-class-w465', [('G 450 d', 194900000), ('G 450 d MANUFAKTUR', 219100000)])
mb26('mb-g-class-electric-n465', [('G 580 with EQ Technology', 216100000)])
mb26('mb-eqa-h243', [('EQA 250 Progressive', 70000000), ('EQA 250 AMG Line', 75800000)])
mb26('mb-eqb-current', [('EQB 300 4MATIC Progressive', 78800000), ('EQB 300 4MATIC AMG Line', 84300000)])
mb26('mb-eqe-v295', [('EQE 350+', 110000000)])
mb26('mb-eqe-suv-x294', [('EQE 350+ SUV', 106000000), ('EQE 500 4MATIC SUV', 141000000)])
mb26('mb-eqs-suv-x296', [('EQS 450 4MATIC SUV', 166000000), ('EQS 580 4MATIC SUV', 192000000)])
mb26('mb-maybach-s-class-z223', [('Mercedes-Maybach S 580', 317000000), ('Mercedes-Maybach S 680', 403000000)])
mb26('mb-maybach-gls-x167', [('Mercedes-Maybach GLS 600', 295000000), ('Mercedes-Maybach GLS 600 MANUFKATUR', 337000000)])
mb26('mb-maybach-eqs-suv-z296', [('Mercedes-Maybach EQS 680 SUV', 235000000)])
mb26('mb-maybach-sl-z232', [('Mercedes-Maybach SL 680', 344000000)])
A = 'https://www.audi.co.kr/ko/models/'
obs('audi-a5-current', [('A5 40 TFSI Advanced', 59900000), ('A5 40 TFSI S-line', 65900000)], A + 'a5/a5-saloon-2025/', '2026-10-04', '권장 소비자가격(시작가), VAT 표기 없음')
obs('c9', [('A6 Comfort', 66300000), ('A6 Advanced', 68800000), ('A6 S-line', 73300000), ('A6 45 TFSI quattro S-line', 86900000)], A + 'a6/a6-sedan-2026/', '2026-10-04', '권장 소비자가격(시작가), VAT 표기 없음')
obs('audi-q5-current', [('Q5 Advanced', 69900000), ('Q5 S-line', 77900000)], A + 'q5/q5-suv-2025/', '2026-10-04', '시작가, VAT 표기 없음')
obs('audi-q7-current', [('Q7 TDI Entry', 118000000), ('Q7 TFSI Entry', 121000000), ('Q7 Premium', 123400000)], A + 'q7/q7-suv-2025/', '2026-10-04', '시작가, VAT 표기 없음')
obs('audi-q8-current', [('Q8 TDI Entry', 122500000), ('Q8 TFSI Entry', 125500000), ('Q8 Premium', 129500000)], A + 'q8/q8-suv-2025/', '2026-10-04', '시작가, VAT 표기 없음')
obs('audi-q4-e-tron-current', [('Q4 45 e-tron', 66300000), ('Q4 45 e-tron Premium', 71800000), ('Q4 Sportback 45 e-tron', 69800000)], A + 'q4-e-tron/q4etron_2022/', '2026-10-04', '시작가, VAT 표기 없음')
obs('audi-q6-e-tron-current', [('Q6 e-tron S line', 95800000)], A + 'q6-e-tron/q6-suv-e-tron-2025/', '2026-10-04', 'VAT 표기 없음')
obs('audi-e-tron-gt-current', [('S e-tron GT', 177650000), ('RS e-tron GT performance', 224900000)], A + 'e-tron-gt/s-e-tron-gt-master-2025/', '2026-10-04', '시작가, VAT 표기 없음')
P = 'https://www.porsche.com/korea/ko/models/'
obs('porsche-cayenne-current', [('Cayenne', 149900000), ('Cayenne E-Hybrid', 154600000), ('Cayenne S E-Hybrid', 163600000), ('Cayenne GTS', 207600000), ('Cayenne Turbo E-Hybrid', 230400000)], P + 'cayenne/', '2026-10-04', 'MSRP MY2027, VAT 표기 없음')
obs('porsche-cayenne-electric-current', [('Cayenne Electric', 143700000), ('Cayenne S Electric', 165200000), ('Cayenne Turbo Electric', 191000000)], P + 'cayenne/', '2026-10-04', 'MSRP MY2027, VAT 표기 없음')
obs('porsche-911-current', [('911 Carrera GTS', 247300000), ('911 Carrera 4 GTS', 256900000), ('911 Carrera GTS Cabriolet', 263600000), ('911 Carrera 4 GTS Cabriolet', 273200000), ('911 Targa 4 GTS', 273400000), ('911 GT3', 283000000), ('911 Turbo S', 350000000), ('911 Turbo S Cabriolet', 368000000)], P + '911/', '2026-10-04', 'MSRP MY2027, VAT 표기 없음')
obs('porsche-taycan-current', [('Taycan', 134600000), ('Taycan 4', 140500000), ('Taycan 4S', 158000000), ('Taycan GTS', 182200000), ('Taycan Turbo', 218400000), ('Taycan Turbo S', 257100000), ('Taycan Turbo GT', 297800000)], P + 'taycan/', '2026-10-04', 'MSRP MY2027, VAT 표기 없음')
obs('porsche-panamera-current', [('Panamera 4', 184700000), ('Panamera 4 E-Hybrid', 195400000), ('Panamera GTS', 254200000), ('Panamera Turbo E-Hybrid', 317800000), ('Panamera Turbo S E-Hybrid', 350600000)], P + 'panamera/', '2026-10-04', 'MSRP MY2027, VAT 표기 없음')
obs('porsche-macan-electric-current', [('Macan 4 Electric', 112400000), ('Macan 4S Electric', 121900000), ('Macan GTS Electric', 138000000), ('Macan Turbo Electric', 146400000)], P + 'macan/', '2026-10-04', 'MSRP MY2027, VAT 표기 없음')
obs('tesla-model-y-current', [('Model Y 프리미엄 RWD', 49990000), ('Model Y 프리미엄 Long Range AWD', 66990000), ('Model Y L 프리미엄 AWD', 72990000)], 'https://www.tesla.com/ko_kr/modely/design', '2026-10-03', '차량 가격, VAT 표기 없음')
obs('tesla-model-3-current', [('Model 3 RWD', 46990000), ('Model 3 Premium Long Range RWD', 59990000), ('Model 3 Performance AWD', 69990000)], 'https://www.tesla.com/ko_kr/model3/design', '2026-10-03', '차량 가격, VAT 표기 없음')
obs('tesla-cybertruck-current', [('Cybertruck Premium AWD', 145000000), ('Cybertruck Cyberbeast', 160000000)], 'https://www.tesla.com/ko_kr/cybertruck/design', '2026-10-03', '차량 가격, VAT 표기 없음 (Cyberbeast는 페이지 텍스트로만 확인)')
L = 'https://www.lexus.co.kr/'
obs('lexus-es-current', [('ES 350e Premium', 71600000), ('ES 350e Luxury', 80200000), ('ES 350e VIP', 83900000), ('ES 500e Premium', 77000000), ('ES 500e Luxury', 84900000), ('ES 350h Premium', 72900000), ('ES 350h Luxury', 77800000), ('ES 350h AWD Premium', 75900000), ('ES 350h AWD Luxury', 80800000)], L + 'contents/all-new-es/pre-launching/', '2026-10-03', '사전계약가, VAT 표기 없음')
obs('lexus-nx-current', [('NX 350h PREMIUM', 67830000), ('NX 350h LUXURY', 77130000), ('NX 450h+', 75730000), ('NX 450h+ F SPORT', 83430000)], L + 'models/NX', '2026-10-03', '권장소비자가격, VAT 표기 없음')
obs('lexus-rx-current', [('RX 350h PREMIUM', 87900000), ('RX 350h LUXURY', 98700000), ('RX 450h+', 111130000), ('RX 500h', 121100000)], L + 'models/RX', '2026-10-03', '권장소비자가격, VAT 표기 없음')
VO = 'https://www.volvocars.com/kr/cars/'
obs('volvo-xc40-current', [('XC40 B4 Plus', 52300000), ('XC40 B4 Ultra', 54900000)], VO + 'xc40/', '2026-10-03', '소비자 판매가격, VAT 표기 없음')
obs('volvo-xc60-current', [('XC60 B5 AWD Plus', 65700000), ('XC60 B5 AWD Ultra', 73300000), ('XC60 T8 Ultra', 91200000)], VO + 'xc60/', '2026-10-03', '소비자 판매가격, VAT 표기 없음')
obs('volvo-xc90-current', [('XC90 B6 Plus', 88200000), ('XC90 B6 Ultra', 99900000), ('XC90 T8 Ultra', 116200000)], VO + 'xc90/', '2026-10-03', '소비자 판매가격, VAT 표기 없음')
obs('volvo-ex30-current', [('EX30', 39910000)], VO + 'ex30-electric/', '2026-10-03', '세제 혜택 적용 후 가격(보조금 미포함), 트림명 미표시')
obs('volvo-ex90-current', [('EX90', 106200000)], VO + 'ex90-electric/', '2026-10-03', '트림명 미표시, 상담 신청')
obs('volvo-es90-current', [('ES90', 72940000)], VO + 'es90-electric/', '2026-10-03', '트림명 미표시, 상담 신청')
obs('volvo-s90-current', [('S90 B5 Plus', 65300000), ('S90 B5 Ultra', 71300000), ('S90 T8 Ultra', 91400000)], VO + 's90/', '2026-10-03', '소비자 판매가격, VAT 표기 없음')
# Polestar (00 D-122): polestar.com/kr specification pages list a price per powertrain ("판매 시작가" / "가격" / "가격 시작")
# with no VAT statement -> D-90 NOT_STATED. Drivetrain left blank (trim names do not state it; obs() rule).
PS = 'https://www.polestar.com/kr/'
obs('polestar-2-current', [('Polestar 2 Standard range Single motor', 43900000), ('Polestar 2 Long range Single motor', 54900000), ('Polestar 2 Long range Dual motor', 60900000)], PS + 'polestar-2/specifications/', '2026-10-07', '판매 시작가, VAT 표기 없음')
obs('polestar-3-current', [('Polestar 3 Rear motor', 77900000), ('Polestar 3 Dual motor', 85900000), ('Polestar 3 Performance', 99900000)], PS + 'polestar-3/specifications/', '2026-10-07', '가격(구성기와 같음), VAT 표기 없음')
obs('polestar-4-current', [('Polestar 4 coupé Rear motor', 66900000), ('Polestar 4 coupé Dual motor', 69900000)], PS + 'polestar-4-models/polestar-4-coupe/specifications/', '2026-10-07', '가격 시작(구성기와 같음), VAT 표기 없음')
obs('jeep-wrangler-current', [('Wrangler SPORT S 4-DOOR HARD TOP', 75700000), ('Wrangler SAHARA 4-DOOR HARD TOP', 84400000), ('Wrangler SAHARA 4-DOOR POWER TOP', 87400000), ('Wrangler RUBICON 2-DOOR HARD TOP', 83900000), ('Wrangler RUBICON 4-DOOR HARD TOP', 86900000), ('Wrangler RUBICON 4-DOOR POWER TOP', 89900000)], 'https://www.jeep.co.kr/2026/wrangler.html', '2026-10-03', '시작가, VAT 표기 없음')

def write(name, header, rows, comments=()):
    b = io.StringIO()
    w = csv.writer(b, lineterminator='\n')
    w.writerow(header)
    for c in comments: b.write(f'# {c}\n')
    for r in rows: w.writerow(r)
    (SEED / name).write_text(b.getvalue(), encoding='utf-8')

# D-92 test-drive links are curated in brands.csv by hand: keep them (and their comment) when regenerating
_old = [l for l in (SEED / 'brands.csv').read_text(encoding='utf-8').splitlines() if l]
_td = {r['slug']: (r.get('test_drive_url', ''), r.get('test_drive_checked_at', '')) for r in csv.DictReader([l for l in _old if not l.startswith('#')])}
write('brands.csv', ['slug', 'name', 'name_ko', 'country_code', 'test_drive_url', 'test_drive_checked_at'],
      [(*b_, *_td.get(b_[0], ('', ''))) for b_ in BRANDS], [l[2:] for l in _old if l.startswith('# ')])
(SEED / 'segments.csv').write_text('code,name_ko,body_type,default_weights\n' + ''.join(f'{c},{k},{b},"{W}"\n' for c, k, b in SEGMENTS), encoding='utf-8')
write('vehicles.csv', ['brand_slug', 'slug', 'model_name', 'model_name_ko', 'segment_code', 'tier'], [(b, s, n, k, seg, t) for b, s, n, k, seg, t, *_ in V])
write('generations.csv', ['vehicle_slug', 'code', 'slug', 'start_year', 'end_year', 'global_launch_date', 'kr_launch_date'],
      [(s, code, gs, y or '', '', '', '') for b, s, n, k, seg, t, code, gs, y in V if gs])

# trims_kr: keep the checked V1 block (G60/W214) exactly, then the Phase 2 block
old = (SEED / 'trims_kr.csv').read_text(encoding='utf-8').split('\n')
head = old[0].split(',')
extra = ['price_observed', 'price_observed_source', 'price_observed_note', 'vat_status']
keep = [l for l in old[1:] if l and not l.startswith('# PHASE2') and not re.match(r'^(bmw-|mb-|audi-|porsche-|tesla-|lexus-|volvo-|jeep-|land-rover-|genesis-|polestar-|mini-|c9,)', l)]
keep = [l for l in keep if not l.startswith('#') or 'PHASE2' not in l]
b = io.StringIO(); w = csv.writer(b, lineterminator='\n')
w.writerow(head[:10] + extra)
for l in keep:
    if l.startswith('#'): b.write(l + '\n')
    else:
        r = (next(csv.reader([l])) + [''] * 14)[:14]  # idempotent: re-runs keep exactly 14 columns
        r[13] = r[13] or ('INCLUDED_STATED' if r[5] else '')  # V1 block: G60 list states VAT (D-35); W214 is NOT_STATED (D-90)
        w.writerow(r)
b.write('# PHASE2 (S12, 2026-10-04) — docs/research/catalog_kr_2026-10.md. vat_status INCLUDED_STATED = VAT 포함이 명시된 가격표(BMW·랜드로버·제네시스·MINI). NOT_STATED = VAT 표기 없는 공식 소비자 가격(D-90: 구경 화면에만 라벨과 함께, 리뷰 분석 화면에는 안 씀). 사전계약가·세제혜택 후 가격·트림명 없는 페이지는 price_observed*만.\n')
b.write('# PHASE2 BMW verified_at: bmw.co.kr 가격표 링크와 sha256이 같은 PDF로 Claude Code가 대조(사용자 지시 2026-10-03과 같은 방식). 랜드로버는 공식 URL 미확인이라 미확인. drivetrain은 이름에 xDrive·4MATIC 등이 있을 때만.\n')
for g, n, f, d, p, vf, url, ver, ob, obs_src, note, vat in T:
    w.writerow([g, 'KR', n, json.dumps({'fuel': f}, ensure_ascii=False), d, p, 'KRW', vf, url, ver, ob, obs_src, note, vat])
(SEED / 'trims_kr.csv').write_text(b.getvalue(), encoding='utf-8')

# photos: E-track Commons candidates (unchecked; a person checks them in /admin/catalog)
etrack = json.loads((ROOT / 'experiments/event-1007/data/images.json').read_text(encoding='utf-8'))
etrack = etrack if isinstance(etrack, list) else etrack['images']
car2gen = {'bmw-5-g60': 'g60', 'benz-e-w214': 'w214', 'bmw-x5': 'bmw-x5-g05', 'bmw-7': 'bmw-7-series-g70', 'bmw-x7': 'bmw-x7-g07',
           'defender': 'land-rover-defender-current', 'range-rover-sport': 'land-rover-range-rover-sport-current',
           'taycan': 'porsche-taycan-current', 'xc90': 'volvo-xc90-current', 'rx-500h': 'lexus-rx-current'}
LIC = {'CC BY-SA 4.0': 'CC BY-SA 4.0', 'CC BY 4.0': 'CC BY 4.0', 'CC0': 'CC0'}
# dropped after review (photos_commons_2026-10.md): Taycan Hanoi set is pre-facelift (2022) and carries a camera watermark
DROP_ETRACK = ('Porsche_Taycan_Hanoi',)
rows = []
for k, im in enumerate(etrack):
    g = car2gen.get(im['car_slug'])
    if not g or im['license'] not in LIC: continue
    fname = im['source_page_url'].split('File:', 1)[1]
    if any(x in fname for x in DROP_ETRACK): continue
    alt = '실내' if 'interior' in fname.lower() or 'Interior' in fname else ''
    rows.append((g, f'https://commons.wikimedia.org/wiki/Special:FilePath/{fname}?width=1600', '', im['source_page_url'], LIC[im['license']],
                 im.get('license_url', ''), im.get('author', ''), 'Commons 제공 1600px 축소본', alt, (k % 3 + 1) * 10, im.get('retrieved_at', '2026-10-02')))
# Phase 2 photo research (docs/research/photos_commons_*.csv, checked by scripts/catalog/verify_commons.py): same unchecked rule
LIC2 = {'CC0', 'PD', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'CC BY-SA 3.0 de'}
seen_gen = {}  # sort_order keeps counting across files: round 1 (exteriors) first, later rounds (interiors, angles) after
for g_, *_r in rows: seen_gen[g_] = seen_gen.get(g_, 0) + 1
for d in sorted((ROOT / 'docs' / 'research').glob('photos_commons_*.csv')):
    retrieved = re.search(r'(\d{4}-\d{2})', d.name).group(1) + '-04'
    for r in csv.DictReader(open(d, encoding='utf-8')):
        if r['generation_slug'].startswith('#') or r['license'] not in LIC2: continue
        n = seen_gen[r['generation_slug']] = seen_gen.get(r['generation_slug'], 0) + 1
        q = urllib.parse.quote(r['file'], safe='()_-.')  # en-dash, commas etc. in file names
        rows.append((r['generation_slug'], f"https://commons.wikimedia.org/wiki/Special:FilePath/{q}?width=1600", '', f"https://commons.wikimedia.org/wiki/File:{q}",
                     r['license'], r['license_url'], r['author'], 'Commons 제공 1600px 축소본', r['alt_ko'], n * 10, retrieved))
write('vehicle_images.csv', ['generation_slug', 'image_url', 'storage_path', 'source_page_url', 'license', 'license_url', 'author', 'changes', 'alt_ko', 'sort_order', 'retrieved_at'], rows,
      ['E-track(D-67) Commons 후보. human_checked는 시드가 켜지 않는다. /admin/catalog에서 편집자가 출처 페이지를 열어 확인한다(D-83).'])

# next car: same segment, nearest by start price (verified or observed), max 3 per car + two editorial pairs
start = {}
for g, n, f, d, p, *_rest in T:
    price = p or _rest[3]
    if price: start[g] = min(start.get(g, 10**12), int(price))
seg_of = {gs: seg for b, s, n, k, seg, t, code, gs, y in V if gs}
edges = []
for g, seg in seg_of.items():
    if g not in start: continue
    peers = sorted([o for o, so in seg_of.items() if so == seg and o != g and o in start], key=lambda o: abs(start[o] - start[g]))[:3]
    edges += [(g, o, 'SAME_SEGMENT', 10 + i * 10) for i, o in enumerate(peers)]
for a, b_ in [('g60', 'w214'), ('w214', 'g60')]:
    if not any(e[0] == a and e[1] == b_ for e in edges): edges.append((a, b_, 'SAME_SEGMENT', 5))
# 2026-10-07 owner (D-122 review): the MINI Cooper Convertible is alone in its segment, so it is paired with the
# 3-door Cooper (same F66/F67 base) by hand; on the hatch side it takes the empty third place
for a, b_, rank in [('mini-cooper-convertible-current', 'mini-cooper-3-door-current', 10), ('mini-cooper-3-door-current', 'mini-cooper-convertible-current', 30)]:
    if not any(e[0] == a and e[1] == b_ for e in edges): edges.append((a, b_, 'SAME_SEGMENT', rank))
write('discovery_edges.csv', ['from_generation_slug', 'to_generation_slug', 'edge_type', 'rank'], edges,
      ['S12 초안: 같은 편집 차급(segments.csv) 안에서 시작 가격이 가까운 순 최대 3대. 운영자가 PR에서 검토한다(D-84, LLM 미사용).'])
print(f'brands {len(BRANDS)} segments {len(SEGMENTS)} vehicles {len(V)} trims(new) {len(T)} priced {sum(1 for t in T if t[4])} photos {len(rows)} edges {len(edges)}')
