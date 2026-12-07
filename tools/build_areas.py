"""Area anchors read by eye from the official Leonida map poster (Rockstar Games),
in reference-frame pixels (2805 x 3840 preview). Approximate: each anchor is the
spot where the place name or the feature sits on the poster. Run: python -I tools/build_areas.py
"""
import json, os
W, H = 2805, 3840
# id, kind, county, x, y, radius(px), names(en, ru, es, zh), aliases
A = [
 ('mariana','county',None,1155,2802,260,('Mariana County','округ Мариана','Condado de Mariana','马里亚纳县'),[]),
 ('vice-dale','county',None,2024,2205,200,('Vice-Dale County','округ Вайс-Дейл','Condado de Vice-Dale','维斯-戴尔县'),['vice-dale-county']),
 ('kelly','county',None,1186,1514,260,('Kelly County','округ Келли','Condado de Kelly','凯利县'),['kelly-county']),
 ('leonard','county',None,1960,1374,220,('Leonard County','округ Леонард','Condado de Leonard','伦纳德县'),['leonard-county']),
 ('lummox','county',None,1395,764,260,('Lummox County','округ Ламмокс','Condado de Lummox','拉莫克斯县'),['lummox-county']),
 # Leonida Keys and Mariana County
 ('key-lento','area','mariana',1587,3161,95,('Key Lento','Ки-Ленто','Key Lento','基伦托'),['key-lento-island']),
 ('jasons-house','area','mariana',1560,3185,22,("Jason's house (Key Lento)",'дом Джейсона (Ки-Ленто)','Casa de Jason (Key Lento)','杰森的家（基伦托）'),['jason-house','jasons-house-key-lento']),
 ('permit-keys','area','mariana',1016,3225,70,('Permit Keys','острова Пермит','Permit Keys','珀米特群岛'),['permit-key']),
 ('riquezas-keys','area','mariana',609,3237,95,('Riquezas Keys','острова Рикесас','Riquezas Keys','里克萨斯群岛'),['riquezas-key']),
 ('goose-key','area','mariana',784,3260,70,('Goose Key','','',''),[]),
 ('mile-zero-air-station','area','mariana',776,3341,40,('Mile Zero Air Station','','',''),['mile-zero','mile-zero-air-base']),
 ('southwind','area','mariana',912,3283,30,('Southwind','Саутвинд','Southwind','南风'),[]),
 ('maroon-key','area','mariana',1261,3305,30,('Maroon Key','Марун-Ки','Maroon Key','马龙岛'),[]),
 ('abismo-key','area','mariana',1237,3394,55,('Abismo Key','Абисмо-Ки','Abismo Key','阿比斯莫岛'),[]),
 ('corsair-key','area','mariana',1883,2836,60,('Corsair Key','Корсар-Ки','Corsair Key','海盗岛'),[]),
 ('shoreless-keys','area','mariana',1695,2913,40,('Shoreless Keys','Шорлесс-Кис','Shoreless Keys','无岸群岛'),['shoeless-keys']),
 ('gambit-bay','area','mariana',1574,3023,40,('Gambit Bay','залив Гамбит','Gambit Bay','甘比特湾'),[]),
 ('hamlet','area','vice-dale',1574,2660,60,('Hamlet','Хамлет','Hamlet','哈姆雷特'),[]),
 ('th-power-station','area','vice-dale',1768,2730,30,('T.H. Power Station','электростанция T.H.','Central T.H.','T.H. 发电站'),['turtle-head-power-station']),
 ('pelican-valley','area','mariana',1465,2812,60,('Pelican Valley','долина Пеликан','Pelican Valley','鹈鹕谷'),[]),
 ('cottonmouth-lake','area','mariana',1425,2943,35,('Cottonmouth Lake','озеро Коттонмаут','Lago Cottonmouth','棉口湖'),[]),
 ('wetman-bay','area','mariana',1277,2881,45,('Wetman Bay','залив Ветман','Bahía Wetman','韦特曼湾'),[]),
 ('watson-bay','area','mariana',1209,2703,55,('Watson Bay','Уотсон-Бэй','Watson Bay','沃森湾'),[]),
 ('grassrivers','area','mariana',1262,2546,70,('Grassrivers','Грассриверс','Grassrivers','草河'),['grass-rivers']),
 ('bobcat-key','area','mariana',912,2479,30,('Bobcat Key','Бобкэт-Ки','Bobcat Key','山猫岛'),[]),
 ('big-pine','area','mariana',1109,2388,40,('Big Pine','Биг-Пайн','Big Pine','大松'),[]),
 ('breakwater-quarry','area','vice-dale',1216,2236,45,('Breakwater Quarry','карьер Брейкуотер','Cantera Breakwater','防波堤采石场'),[]),
 ('bluegrass','area','vice-dale',1571,2436,40,('Bluegrass','Блюграсс','Bluegrass','蓝草'),[]),
 ('capri','area','mariana',805,2025,55,('Capri','Капри','Capri','卡普里'),[]),
 # Vice City
 ('vice-city','area','vice-dale',1877,1997,90,('Vice City','Вайс-Сити','Vice City','罪恶都市'),[]),
 ('downtown','area','vice-dale',1969,2052,35,('Downtown Vice City','даунтаун','Downtown','市中心'),['downtown-vice-city']),
 ('little-cuba','area','vice-dale',1852,2045,30,('Little Cuba','Литл-Куба','Little Cuba','小古巴'),[]),
 ('salton','area','vice-dale',1740,2075,30,('Salton','Солтон','Salton','索尔顿'),[]),
 ('rockridge','area','vice-dale',1830,1910,30,('Rockridge','Рокридж','Rockridge','岩脊'),[]),
 ('crosstown','area','vice-dale',1955,1905,30,('Crosstown','Кросстаун','Crosstown','跨城'),[]),
 ('balsero','area','vice-dale',1642,1920,35,('Balsero','Бальсеро','Balsero','巴尔塞罗'),[]),
 ('la-perle','area','vice-dale',1906,1781,30,('La Perle','Ла-Перль','La Perle','拉佩尔'),[]),
 ('bayside','area','vice-dale',2016,1813,30,('Bayside','Бэйсайд','Bayside','湾畔'),[]),
 ('stockyard','area','vice-dale',2030,1727,25,('Stockyard','Стокъярд','Stockyard','畜栏'),[]),
 ('decor-district','area','vice-dale',2039,1664,25,('Decor District','Декор-Дистрикт','Decor District','装饰区'),[]),
 ('leaf-links','area','vice-dale',2174,1603,35,('Leaf Links','Лиф-Линкс','Leaf Links','叶链'),[]),
 ('vice-beach','area','vice-dale',2390,1880,60,('Vice Beach','Вайс-Бич','Vice Beach','罪恶海滩'),[]),
 ('washington-beach','area','vice-dale',2427,1707,35,('Washington Beach','Вашингтон-Бич','Washington Beach','华盛顿海滩'),[]),
 ('ocean-beach','area','vice-dale',2418,2007,35,('Ocean Beach','Оушен-Бич','Ocean Beach','海洋海滩'),[]),
 ('starfish-island','area','vice-dale',2198,1967,30,('Starfish Island','остров Старфиш','Isla Starfish','海星岛'),[]),
 ('port-vice-city','area','vice-dale',2258,2133,40,('Port Vice City','порт Вайс-Сити','Puerto de Vice City','罪恶都市港'),['port-of-vice-city']),
 ('tequesta','area','vice-dale',1882,2280,35,('Tequesta','Текеста','Tequesta','特奎斯塔'),[]),
 ('vcia','area','vice-dale',1589,2190,60,('Vice City International Airport','аэропорт VCIA','Aeropuerto VCIA','罪恶都市国际机场'),['vice-city-international-airport']),
 # North
 ('port-gellhorn','area','kelly',855,1372,60,('Port Gellhorn','Порт-Геллхорн','Port Gellhorn','盖尔霍恩港'),['starlet-motel']),
 ('draper-island','area','kelly',688,1148,45,('Draper Island','остров Дрейпер','Isla Draper','德雷珀岛'),[]),
 ('frogswater','area','kelly',1244,1319,35,('Frogswater','Фрогсуотер','Frogswater','蛙水'),['frogwater']),
 ('emerald-springs','area','kelly',1289,1612,35,('Emerald Springs','Эмералд-Спрингс','Emerald Springs','翡翠泉'),['emerald-river']),
 ('ambrosia','area','kelly',1554,1369,55,('Ambrosia','Амброзия','Ambrosia','安布罗西亚'),[]),
 ('belville','area','leonard',1843,1520,40,('Belville','Белвилл','Belville','贝尔维尔'),['beiville']),
 ('lake-leonida','area','leonard',1695,1200,60,('Lake Leonida','озеро Леонида','Lago Leonida','莱昂尼达湖'),[]),
 ('waning-sands','area','leonard',2072,1240,40,('Waning Sands','Уэйнинг-Сэндс','Waning Sands','残沙'),[]),
 ('millport','area','lummox',1847,881,45,('Millport','Миллпорт','Millport','米尔波特'),[]),
 ('grayson','area','lummox',1064,836,40,('Grayson','Грейсон','Grayson','格雷森'),[]),
 ('bonanza','area','lummox',1343,538,40,('Bonanza','Бонанза','Bonanza','富矿'),[]),
 ('mount-kalaga','area','lummox',1396,864,80,('Mount Kalaga National Park','нацпарк Маунт-Калага','Parque nacional Mount Kalaga','卡拉加山国家公园'),['mount-kalaga-national-park']),
 # second reading pass
 ('north-kelly-county','area','kelly',1378,1069,50,('North Kelly County','север округа Келли','Norte del condado de Kelly','凯利县北部'),['north-kelly']),
 ('south-kelly-county','area','kelly',1104,1938,50,('South Kelly County','юг округа Келли','Sur del condado de Kelly','凯利县南部'),['south-kelly']),
 ('gellhorn','area','kelly',987,1716,40,('Gellhorn','Геллхорн','Gellhorn','盖尔霍恩'),[]),
 ('leonida-state-prison','area','kelly',1131,1772,25,('Leonida State Prison','тюрьма штата Леонида','Prisión estatal de Leonida','莱昂尼达州立监狱'),['state-prison']),
 ('buckskin-swamp','area','kelly',1339,1821,50,('Buckskin Swamp','болото Бакскин','Pantano Buckskin','鹿皮沼泽'),[]),
 ('wild-hog-point','area','kelly',689,1491,35,('Wild Hog Point','Уайлд-Хог-Пойнт','Wild Hog Point','野猪角'),['wild-hog-airfield']),
 ('manifest-canyon','area','kelly',1091,1131,35,('Manifest Canyon','каньон Манифест','Cañón Manifest','显现峡谷'),[]),
 ('north-leonard-county','area','leonard',1677,967,45,('North Leonard County','север округа Леонард','Norte del condado de Leonard','伦纳德县北部'),['north-leonard']),
 ('little-hardin-island','area','leonard',2179,941,30,('Little Hardin Island','остров Литл-Хардин','Isla Little Hardin','小哈丁岛'),[]),
 ('lake-tallaloko','area','lummox',1770,786,40,('Lake Tallaloko','озеро Таллалоко','Lago Tallaloko','塔拉洛科湖'),['tallaloko','tallaloko-lakeside-resort']),
 ('east-lummox-county','area','lummox',1787,679,45,('East Lummox County','восток округа Ламмокс','Este del condado de Lummox','拉莫克斯县东部'),['east-lummox']),
 ('moreau','area','lummox',1446,636,35,('Moreau','Моро','Moreau','莫罗'),[]),
 ('macalister-gold-mine','area','lummox',1321,649,25,('MacAlister Gold Mine','золотой рудник Макалистер','Mina de oro MacAlister','麦卡利斯特金矿'),[]),
 ('hyde-island','area','lummox',1611,442,40,('Hyde Island','остров Хайд','Isla Hyde','海德岛'),[]),
 ('saint-attaway-islands','area','lummox',1482,501,30,('Saint Attaway Islands','острова Сент-Аттауэй','Islas Saint Attaway','圣阿特维群岛'),[]),
 ('frampton-islands','area','lummox',1803,561,40,('Frampton Islands','острова Фрэмптон','Islas Frampton','弗兰普顿群岛'),[]),
 ('featherstone-islands','area','lummox',1067,601,45,('Featherstone Islands','острова Фезерстоун','Islas Featherstone','羽石群岛'),[]),
 ('belpoint','area','mariana',491,2106,45,('Belpoint','Белпойнт','Belpoint','贝尔角'),['belpoint-island']),
 ('bobcat-bight','area','mariana',778,2273,40,('Bobcat Bight','бухта Бобкэт','Bahía Bobcat','山猫湾'),[]),
 ('tola-bay','area','mariana',967,2416,30,('Tola Bay','залив Тола','Bahía Tola','托拉湾'),[]),
 ('leonida-straits','area','mariana',1124,3600,80,('Leonida Straits','пролив Леонида','Estrecho de Leonida','莱昂尼达海峡'),[]),
 ('west-vice-dale-county','area','vice-dale',1278,2058,50,('West Vice-Dale County','запад округа Вайс-Дейл','Oeste del condado de Vice-Dale','维斯-戴尔县西部'),['west-vice-dale']),
 ('vespucci-island','area','vice-dale',2171,1866,20,('Vespucci Island','остров Веспуччи','Isla Vespucci','韦斯普奇岛'),['vespucci-beach']),
 ('waxman-island','area','vice-dale',2162,2045,20,('Waxman Island','остров Уэксман','Isla Waxman','韦克斯曼岛'),[]),
 ('washington-island','area','vice-dale',2326,1664,20,('Washington Island','остров Вашингтон','Isla Washington','华盛顿岛'),[]),
 ('casanova-island','area','vice-dale',2232,1819,20,('Casanova Island','остров Казанова','Isla Casanova','卡萨诺瓦岛'),[]),
 # third pass: south Vice-Dale and misc
 ('southside','area','vice-dale',1749,2494,35,('Southside','','',''),[]),
 ('peacock-bay','area','vice-dale',1863,2456,30,('Peacock Bay','','',''),[]),
 ('peacock-estates','area','vice-dale',1851,2535,25,('Peacock Estates','','',''),[]),
 ('catalan-key','area','vice-dale',2044,2466,35,('Catalan Key','','',''),[]),
 ('gloriana-key','area','vice-dale',2236,2402,40,('Gloriana Key','','',''),[]),
 ('tequesta-retreat','area','vice-dale',2044,2276,20,('Tequesta Retreat','','',''),[]),
 ('dalton-island','area','vice-dale',2425,2284,35,('Dalton Island','','',''),[]),
 ('south-vice-dale','area','vice-dale',1732,2603,30,('South Vice-Dale','','',''),[]),
 ('oldby-island','area','vice-dale',2347,1759,20,('Oldby Island','','',''),[]),
 ('penmarch-isle','area','vice-dale',2246,1701,20,('Penmarch Isle','','',''),[]),
 ('catalan-island','area','vice-dale',2097,1848,20,('Catalan Island','','',''),[]),
 ('south-leonard-county','area','leonard',1707,1658,40,('South Leonard County','','',''),['south-leonard']),
 ('richard-barebone-state-park','area','leonard',1960,987,35,('Richard Barebone State Park','','',''),[]),
 ('sandbars','area','kelly',400,1552,35,('Sandbars','','',''),[]),
 ('gellhorn-raceway','area','kelly',840,1669,25,('Gellhorn Raceway','','',''),[]),
 ('thrillbilly-mud-club','area','kelly',1347,1195,20,('Thrillbilly Mud Club','','',''),[]),
 ('nehrling-river','area','mariana',1034,2125,30,('Nehrling River','','',''),[]),
 ('south-west-lummox-county','area','lummox',1076,921,45,('South West Lummox County','','',''),[]),
 ('salton-memorial-island','area','vice-dale',2212,1916,15,('Salton Memorial Island','','',''),[]),
 ('zephyr-islands','area','kelly',695,978,40,('Zephyr Islands','','',''),[]),
 ('rialto-islands','area','vice-dale',2151,1795,20,('Rialto Islands','','',''),[]),
]
# Official names from rockstargames.com/VI/{ru-RU,es-MX,zh-CN}/only-in-leonida (checked 2026-12-06).
# Everything else stays in English in every language: no official translation exists.
OFFICIAL = {
 'vice-city': {'ru': 'Вайс-Сити', 'es': 'Vice City', 'zh': '罪恶城'},
 'port-gellhorn': {'ru': 'Порт-Геллхорн', 'es': 'Port Gellhorn', 'zh': '盖尔霍恩港'},
 'grassrivers': {'ru': 'Грассриверс', 'es': 'Grassrivers', 'zh': '大草泽'},
 'ambrosia': {'ru': 'Амброзия', 'es': 'Ambrosia', 'zh': '安柏西亚'},
 'mount-kalaga': {'ru': 'парк «Гора Калага»', 'es': 'Mount Kalaga', 'zh': '卡拉加山'},
 'leonida-keys': {'ru': 'Леонида-Кис', 'es': 'Cayos de Leonida', 'zh': '雷奥奈达礁岛群'},
}
# Names as the game itself shows them on its map, per language, with where each was read
# (the player's own game, or a frame of gameplay footage): data/names-game.json. The game wins
# over the website where both exist.
_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN_GAME = {k: {lg: v['name'] for lg, v in langs.items()} for k, langs in json.load(open(os.path.join(_root, 'data', 'names-game.json'), encoding='utf-8'))['names'].items()}
# Places whose game name nobody has read yet: our own rendering in the game's style (data/names-ours.json),
# used until the game's own name is seen; marked nameFrom: ours.
_ours = os.path.join(_root, 'data', 'names-ours.json')
OURS = {k: {lg: v for lg, v in langs.items()} for k, langs in (json.load(open(_ours, encoding='utf-8'))['names'].items() if os.path.exists(_ours) else [])}
# Where the printed label sits when it is not at the anchor, and label size class.
# Long, thin islands: markers are spread along their spine instead of a circle (reference px).
LINES = {'key-lento': (1465, 3289, 1681, 3040), 'corsair-key': (1776, 2986, 1964, 2663), 'abismo-key': (1075, 3411, 1354, 3376)}
LABEL_AT = {'key-lento': (1594, 3199), 'permit-keys': (1022, 3240), 'riquezas-keys': (609, 3186), 'goose-key': (780, 3252),
            'abismo-key': (1261, 3426), 'hamlet': (1574, 2634)}
NO_LABEL = {'jasons-house'}
BIG = {'vice-city', 'hamlet', 'port-gellhorn', 'key-lento', 'capri', 'grassrivers', 'watson-bay', 'ambrosia', 'millport', 'bonanza',
       'grayson', 'belville', 'mile-zero-air-station', 'southwind', 'draper-island', 'vcia', 'vice-beach', 'leonard', 'kelly', 'lummox', 'mariana', 'vice-dale'}
A.append(('leonida-keys', 'region', 'mariana', 1030, 3120, 0, ('Leonida Keys', '', '', ''), ['the-keys', 'keys']))
out = []
for (i, kind, county, x, y, r, names, aliases) in A:
    en = names[0]
    ours = {lg: v for lg, v in OURS.get(i, {}).items() if lg not in IN_GAME.get(i, {}) and lg not in OFFICIAL.get(i, {})}
    nm = {**ours, **OFFICIAL.get(i, {}), **IN_GAME.get(i, {})}
    names = (en, nm.get('ru', en), nm.get('es', en), nm.get('zh', en))
    lx, ly = LABEL_AT.get(i, (x, y))
    extra = {'label': i not in NO_LABEL, 'labelAt': [round(lx / W, 4), round(ly / H, 4)],
             'ls': 'xl' if kind in ('county', 'region') else ('l' if i in BIG else 's'),
             'cover': kind != 'region', 'official': i in OFFICIAL or i in IN_GAME}
    nf = {**{lang: 'ours' for lang in ours}, **{lang: 'game' for lang in IN_GAME.get(i, {})}}
    if nf: extra['nameFrom'] = nf
    if i in LINES:
        x0, y0, x1, y1 = LINES[i]; extra['line'] = [round(x0 / W, 4), round(y0 / H, 4), round(x1 / W, 4), round(y1 / H, 4)]
    out.append({'id': i, 'kind': kind, 'county': county, 'anchor': [round(x / W, 4), round(y / H, 4)], 'r': round(r / W, 4),
                'name': dict(zip(['en', 'ru', 'es', 'zh'], names)), 'aliases': aliases, **extra})
# Smaller places items refer to, with a name but no anchor or map label (the items there have exact spots).
EXTRA = [('pelican-river', 'mariana', 'Pelican River'), ('north-mariana', 'mariana', 'North Mariana County'),
         ('kalaga-reservoir', 'lummox', 'Kalaga Reservoir'), ('gullet-marsh', 'mariana', 'Gullet Marsh'),
         ('saputka-river', 'unknown', 'Saputka River'), ('camp-moonflower', 'kelly', 'Camp Moonflower'),
         ('hoffman-observatory', 'kelly', 'Hoffman Observatory'), ('southpoint-airfield', 'mariana', 'Southpoint Airfield'),
         ('big-house-storage', 'vice-dale', 'Big House Storage'), ('sharktooth-island', 'leonard', 'Sharktooth Island'),
         ('sundown-private-airfield', 'leonard', 'Sundown Private Airfield'), ('heathcliff-heights', 'unknown', 'Heathcliff Heights'),
         ('club-vyb', 'unknown', 'Club Vyb'), ('rodgers-ranch', 'kelly', 'Rodgers Ranch')]
for (i, county, en) in EXTRA:
    ours = {lg: v for lg, v in OURS.get(i, {}).items() if lg not in IN_GAME.get(i, {})}
    nm = {**ours, **IN_GAME.get(i, {})}
    nf = {**{lang: 'ours' for lang in ours}, **{lang: 'game' for lang in IN_GAME.get(i, {})}}
    out.append({'id': i, 'kind': 'poi', 'county': county, 'name': {'en': en, 'ru': nm.get('ru', en), 'es': en, 'zh': en},
                'aliases': [], 'label': False, 'official': i in IN_GAME, **({'nameFrom': nf} if nf else {})})
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(root, 'data', 'areas.json'), 'w', encoding='utf-8') as f:
    json.dump({'version': 1, 'source': 'Read by eye from the official Leonida map poster (rockstargames.com/VI/media). Approximate. Names: as the game shows them on its own map, read by a player or off gameplay footage (nameFrom: game; data/names-game.json), else the official translation by Rockstar (rockstargames.com/VI/<locale>/only-in-leonida), else our own rendering in the style of the game until its own name is seen (nameFrom: ours; data/names-ours.json), else English.', 'areas': out}, f, ensure_ascii=False, indent=1)
print(len(out), 'areas')
