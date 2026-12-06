"""Builds data/markers/missables-ch1.json from the verified Chapter 1 checklist.
Run:  python -I tools/build_ch1.py
Texts are our own words; sources are the guides each fact was checked against.
"""
import json, os, sys

SRC = {
    'SR': ('Screen Rant', 'https://screenrant.com/gta-6-chapter-1-missable-collectibles-quests-interactions/'),
    'BB': ('Beebom', 'https://beebom.com/gta-6-chapter-1-missable-items-activities/'),
    'KG1': ('KeenGamer', 'https://www.keengamer.com/articles/guides/gta-6-chapter-1-guide-all-missables-and-things-to-do-before-tourist-trap/'),
    'KGM': ('KeenGamer: carry-over', 'https://www.keengamer.com/articles/guides/gta-6-chapter-2-lost-money-what-carries-over-and-how-to-get-it-back/'),
    'OLM': ('Output Lag', 'https://outputlag.com/guides/gta-6-missables/'),
    'PP': ('PowerPyx', 'https://www.powerpyx.com/gta-6-grand-theft-auto-vi-trophy-guide-roadmap/'),
    'FBM': ('FinalBoss', 'https://finalboss.io/grand-theft-auto-vi-what-to-do-before-chapter-2-missables-guide'),
    'FBW': ('FinalBoss walkthrough', 'https://finalboss.io/gta-6-chapter-1-walkthrough'),
    'LH': ('Leonida Hub', 'https://leonidahub.org/en/news/don-t-miss-ring-the-bell-in-gta-6-cal-the-rusty-anchor-and-when-you-lose-it-in-chapter-1'),
}

# id, kind, area, deadline mission, when, status, sources, en(title, where, how, note), ru(title, where, how, note)
ROWS = [
 ('family-savings','money','unknown','Tourist Trap','before','confirmed',['KGM','OLM','KG1'],
  ('Put up to $5,000 into Family Savings','BuckMe app','BuckMe > Checking Account > Buck Yourself. Only Family Savings carries into chapter 2 (up to $5,000, cannot be withdrawn).','Cash and the whole Checking balance are lost, not just the amount above $5,000.'),
  ('Перевести до $5,000 на Family Savings','приложение BuckMe','BuckMe → Checking Account → Buck Yourself. Во 2-ю главу переходит только Family Savings (до $5,000, снять нельзя).','Сгорают наличные и весь Checking, а не только сумма сверх $5,000.')),
 ('save-slots','other','unknown','Tourist Trap','before','disputed',['KG1','BB','OLM'],
  ('Two manual saves in separate slots','Pause menu','There is no story mission replay. Save before Recalibration and again before accepting the call that starts Tourist Trap.','Guides differ on which of the two is the right moment, so make both.'),
  ('Два ручных сохранения в разных слотах','меню паузы','Перезапуска сюжетных миссий нет. Сохраниться перед Recalibration и ещё раз перед звонком, с которого начинается Tourist Trap.','Гайды расходятся, какой момент правильный, поэтому сделайте оба.')),
 ('floor-stash','money','jasons-house','Tourist Trap','before','confirmed',['SR','KG1','OLM'],
  ('Floorboard cash stash','Jason\'s bedroom, under a floorboard','Take the cash and move it to Family Savings or spend it on weapons.','No source states the $1,000 amount some summaries give.'),
  ('Наличные в тайнике под половицей','спальня Джейсона, под половицей','Забрать и положить на Family Savings или потратить на оружие.','Сумму $1,000 ни один источник не называет.')),
 ('lost-drugs','money','unknown','Swamped','before','confirmed',['BB','KG1','SR'],
  ('Find the Lost Drugs (4 packages)','Around Mariana County','Phone call after Down to Earth. Sell the four packages to a fence, up to $3,400.','Donnie stops fencing after Swamped; the job itself closes by Clear Skies or Tourist Trap.'),
  ('Find the Lost Drugs: четыре пакета','по Mariana County','Звонок после Down to Earth. Продать четыре пакета скупщику, до $3,400.','Донни перестаёт скупать после Swamped; задание закрывается к Clear Skies или Tourist Trap.')),
 ('donnie-lost-drugs','money','corsair-key','Tourist Trap','before','single',['SR'],
  ('Donnie\'s Lost Drugs','Donnie\'s sunken boat off Corsair Key','After Don Gone, search the sunken boat. About $1,200.',''),
  ('Donnie\'s Lost Drugs','затонувшая лодка Донни у Corsair Key','После Don Gone осмотреть затонувшую лодку. Около $1,200.','')),
 ('parrot-stash','money','key-lento','Tourist Trap','before','confirmed',['OLM','SR'],
  ('Stash behind Three Sheets Liquor','Behind the liquor store, by the parrot cages','About $1,300. Shirley\'s rum errand leads there.','Screen Rant is unsure the stash is missable.'),
  ('Тайник за Three Sheets Liquor','за магазином, у клеток с попугаями','Около $1,300. Туда ведёт поручение с ромом для Ширли.','Screen Rant не уверен, что тайник пропадает.')),
 ('brian-bag','money','key-lento','Tourist Trap','before','single',['OLM'],
  ('Money from Brian\'s bag','Mailbox','Arrives in the mailbox after Brian\'s next mission (usually Hey Arnold!).',''),
  ('Деньги из сумки Брайана','почтовый ящик','Приходят в ящик после следующей миссии Брайана (обычно Hey Arnold!).','')),
 ('trailer-cash','money','unknown','Gone Fishing','during','confirmed',['SR','FBM'],
  ('Cash in the Kingfishers\' camp trailer','White and red trailer at the camp','During Gone Fishing, search the trailer before leaving.',''),
  ('Наличные в трейлере лагеря Kingfishers','бело-красный трейлер в лагере','В миссии Gone Fishing обыскать трейлер до ухода.','')),
 ('ultimate-items','vehicle','jasons-house','Tourist Trap','before','confirmed',['OLM','KG1','KGM','FBM'],
  ('Ultimate Edition: Enduro, kayak, Retro Build','Under Jason\'s house, by the water; Coastal Auto Care','The Dinka Enduro and the Crest kayak vanish when the chapter ends. The free Retro Build goes on the Ganado at Coastal Auto Care (Pro Builds).','Jason\'s car and its mods do not carry over either.'),
  ('Ultimate Edition: мотоцикл, каяк, Retro Build','под домом Джейсона, у воды; Coastal Auto Care','Dinka Enduro и каяк Crest исчезают с концом главы. Retro Build для Ganado бесплатно ставится в Coastal Auto Care (Pro Builds).','Машина Джейсона и её тюнинг тоже не переходят.')),
 ('necklace','clothing','key-lento','Coming Home','before','confirmed',['SR','BB','KG1','FBM'],
  ('Necklace for Lucia ($475)','The Siren\'s Chest, south-west Key Lento, by the hair salon','Buy after Feng Shui (timed errand).','FinalBoss: it is used later as collateral in chapter 2.'),
  ('Ожерелье для Лусии ($475)','The Siren\'s Chest, юго-запад Key Lento, у парикмахерской','Купить после Feng Shui (поручение с таймером).','FinalBoss: во 2-й главе ожерелье пригодится как залог.')),
 ('lucia-glasses','clothing','unknown','Day Release','during','confirmed',['SR','BB'],
  ('Lucia\'s sunglasses','The yacht\'s middle deck','During Day Release, talk to the couple by the stairs.',''),
  ('Солнечные очки Лусии','средняя палуба яхты','В Day Release поговорить с парой у лестницы.','')),
 ('donnie-aviators','clothing','unknown','Don Gone','during','confirmed',['SR','BB'],
  ('Donnie\'s aviators','Bathroom shelf in Donnie\'s trailer','Pick them up during Don Gone.',''),
  ('Авиаторы Донни','полка в ванной трейлера Донни','Взять в миссии Don Gone.','')),
 ('rusty-anchor','clothing','key-lento','Swamped','before','confirmed',['LH','SR','BB','FBM'],
  ('Rusty Anchor T-shirt and cap','The Rusty Anchor bar','After Day Release, Cal texts you (Ring the Bell!). Drink with him, choose Give Ride Home and drive him home; the items are then sold at the bar.','Refusing twice or ditching Cal fails it. Lost when you meet Brian at the marina (start of Swamped).'),
  ('Футболка и кепка Rusty Anchor','бар The Rusty Anchor','После Day Release Кэл присылает сообщение (Ring the Bell!). Выпить, выбрать Give Ride Home и довезти его; потом вещи продаются в баре.','Два отказа или брошенный по дороге Кэл — провал. Пропадает при встрече с Брайаном на пристани (начало Swamped).')),
 ('andy-jacket','clothing','unknown','Home Sweet Home','during','confirmed',['SR','BB'],
  ('Andy\'s jacket','Final chapter 1 sequence','In Home Sweet Home, call Andy for a ride and reach the car unseen.','This is after the point of no return, inside the mission.'),
  ('Куртка Энди','финальная цепочка главы','В Home Sweet Home позвонить Энди и дойти до машины незамеченным.','Это уже после точки невозврата, внутри миссии.')),
 ('mag-ashes','collectible','jasons-house','Tourist Trap','before','single',['SR','FBM'],
  ('Magazine: Ashes of Glory','Jason\'s house, bedside table','Read it.',''),('Журнал «Ashes of Glory»','дом Джейсона, столик у кровати','Прочитать.','')),
 ('mag-lethal','collectible','jasons-house','Tourist Trap','before','confirmed',['SR','KG1'],
  ('Lethal By Design: A Liberty City Memoir','Jason\'s house, living-room table','Read it.',''),('«Lethal By Design: A Liberty City Memoir»','дом Джейсона, стол в гостиной','Прочитать.','')),
 ('mag-orca','collectible','jasons-house','Tourist Trap','before','single',['SR'],
  ('Magazine: Orca: A Whole Different Animal','Jason\'s house, table by the east living-room window','Read it.',''),('Журнал «Orca: A Whole Different Animal»','дом Джейсона, столик у восточного окна гостиной','Прочитать.','')),
 ('mag-hook','collectible','jasons-house','Tourist Trap','before','confirmed',['SR','KG1'],
  ('Magazine: Off the Hook','Tool shed under Jason\'s house, workbench','Read it.','Outside, not in the house.'),('Журнал «Off the Hook»','сарай под домом Джейсона, верстак','Прочитать.','Снаружи, не в доме.')),
 ('mag-body','collectible','jasons-house','Tourist Trap','before','confirmed',['SR','KG1'],
  ('Magazine: Body Copy','Jason\'s back deck, table by the gym gear','Read it.','Outside, not in the house.'),('Журнал «Body Copy»','задняя веранда, стол у тренажёров','Прочитать.','Снаружи, не в доме.')),
 ('tomas-photo','collectible','jasons-house','Home Sweet Home','during','single',['SR'],
  ('Photo of Tomás Caminos','Shelf by the front door of Jason\'s house','Inspect the shelf.',''),('Фото Томаса Каминоса','полка у входной двери дома Джейсона','Осмотреть полку.','')),
 ('macizo-cigars','collectible','unknown','Pipework','during','disputed',['BB','FBW'],
  ('Macizo cigars (3)','Mandy\'s yard','During Pipework, Mandy throws the cigar box into her yard; pick it up.','Summaries saying "out of the window" do not match the guides. One guide says such cigars are also sold in stores.'),
  ('Сигары Macizo (3 шт.)','двор Мэнди','В Pipework Мэнди выбрасывает коробку во двор, подобрать её.','Версия «из окна» гайдам не соответствует. По одному гайду сигары продаются и в магазинах.')),
 ('meditation','side','jasons-house','Tourist Trap','before','disputed',['PP','BB','KG1','SR','OLM'],
  ('Balcony meditation with Lucia','Jason\'s house','Accept Lucia\'s invitation the morning after Down to Earth.','PowerPyx: not needed for Positive Mental Attitude; Beebom and KeenGamer: the trophy may depend on it.'),
  ('Медитация с Лусией на балконе','дом Джейсона','Принять приглашение Лусии наутро после Down to Earth.','PowerPyx: для трофея Positive Mental Attitude не нужна; Beebom и KeenGamer: может понадобиться.')),
 ('shirley-rum','side','key-lento','Tourist Trap','before','confirmed',['SR','BB','KG1','FBM'],
  ('Get Shirley\'s Rum','Three Sheets Liquor','After Pipework, buy Salty Squid Rum and bring it to Shirley.',''),
  ('Get Shirley\'s Rum','магазин Three Sheets Liquor','После Pipework купить Salty Squid Rum и отнести Ширли.','')),
 ('shirley-scooter','side','key-lento','Tourist Trap','before','confirmed',['SR','KG1','FBM'],
  ('Steal the Scooter','Neighbour Peggy\'s scooter','Shirley\'s second favour. KeenGamer: both favours reward Shirley\'s Penumbra sports car.','The car does not come back if wrecked or abandoned.'),
  ('Steal the Scooter','скутер соседки Пегги','Второе поручение Ширли. KeenGamer: награда за оба — спорткар Ширли Penumbra.','Если машину разбить или бросить, она не вернётся.')),
 ('clock-out','side','unknown','Tourist Trap','before','confirmed',['SR','FBM'],
  ('Clock Out','Lucia\'s workplace','After Day Release Lucia calls to be picked up from work: get there before 4 PM that day.','Declining the call can lose it.'),
  ('Clock Out','работа Лусии','После Day Release Лусия звонит, чтобы её забрали: успеть до 16:00 того же дня.','Если отклонить звонок, задание можно потерять.')),
 ('homecoming-errands','side','key-lento','Coming Home','before','confirmed',['SR','KG1','FBM'],
  ('Errands for Lucia\'s homecoming','Around Key Lento','Timed: groceries, flowers, Jason\'s haircut (Get the Chop), Lucia\'s clothes from Andy (after Feng Shui).','Raise the relationship.'),
  ('Поручения к возвращению Лусии','по Key Lento','С таймером: продукты, цветы, стрижка Джейсона (Get the Chop), одежда Лусии от Энди (после Feng Shui).','Повышают отношения.')),
 ('house-repairs','side','jasons-house','Coming Home','before','confirmed',['SR','KG1','FBM'],
  ('House repairs','Jason\'s house','Outside steps, leaky roof, deck railing, bedroom wall and paint.','The relationship bonus only counts before Coming Home.'),
  ('Ремонт дома','дом Джейсона','Наружные ступени, крыша, перила, стена и покраска в спальне.','Бонус к отношениям — только до Coming Home.')),
 ('hey-arnold','choice','unknown','Hey Arnold!','during','confirmed',['SR','OLM'],
  ('Hey Arnold!: Arnold\'s fate','Mission choice','The choice is permanent. Screen Rant: letting him go gives the Restrained Criminal profile and reportedly $10,000 later.','Save before the mission.'),
  ('Hey Arnold!: судьба Арнольда','выбор в миссии','Выбор необратим. Screen Rant: если отпустить — профиль Restrained Criminal и, по сообщениям, $10,000 позже.','Сохранитесь перед миссией.')),
 ('dobbs-shark','side','unknown','Island Dreams','during','single',['SR'],
  ('Island Dreams: save Dobbs from the shark','Mission','Gives different dialogue.',''),('Island Dreams: спасти Доббса от акулы','миссия','Даёт другой диалог.','')),
 ('day-release-moments','side','unknown','Day Release','during','single',['SR'],
  ('Day Release: moments with Lucia','Mission','Ride the jet ski together, hit all three champagne bottles, dance at the club, jump into the pool holding hands.','Relationship and unique lines.'),
  ('Day Release: моменты с Лусией','миссия','Гидроцикл вместе, все три бутылки шампанского, танец в клубе, прыжок в бассейн за руку.','Отношения и уникальные реплики.')),
 ('race-yago','side','unknown','Tourist Trap','before','disputed',['FBM'],
  ('Race Against Yago','Not stated','FinalBoss lists it as time-limited in chapter 1.','Other guides list it under chapter 3.'),
  ('Race Against Yago','место не указано','FinalBoss относит её к ограниченным по времени заданиям 1-й главы.','Другие гайды относят её к 3-й главе.')),
 ('random-encounters','side','key-lento','Tourist Trap','before','single',['BB'],
  ('Key Lento random encounters','Around Key Lento','Beebom suggests driving around Key Lento before Tourist Trap.','No guide has a full list.'),
  ('Случайные встречи в Key Lento','по Key Lento','Beebom советует объехать Key Lento до Tourist Trap.','Полного списка ни у кого нет.')),
 ('dolores-photos','side','jasons-house','Tourist Trap','before','single',['SR'],
  ('Jason\'s house: Dolores and the military photos','Jason\'s house','Optional interactions.',''),('Дом Джейсона: Долорес и военные фото','дом Джейсона','Необязательные взаимодействия.','')),
]

def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    items = []
    for (sid, kind, area, mission, when, status, srcs, en, ru) in ROWS:
        def tx(v):
            return {'title': v[0], 'where': v[1], 'how': v[2], 'note': v[3]}
        items.append({
            'id': 'mis-ch1-' + sid, 'layer': 'missables', 'county': 'mariana' if area != 'unknown' else 'unknown',
            'area': area, 'pos': None, 'posQuality': 'area', 'game': None,
            'chapter': {'from': 1, 'to': 1}, 'missable': True, 'status': status, 'char': None, 'kind': kind,
            'deadline': {'mission': mission, 'when': when},
            'text': {'en': tx(en), 'ru': tx(ru)},
            'src': [{'name': SRC[k][0], 'url': SRC[k][1]} for k in srcs],
        })
    out = os.path.join(root, 'data', 'markers', 'missables-ch1.json')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'layer': 'missables', 'version': 1, 'items': items}, f, ensure_ascii=False, indent=1)
    print('wrote', len(items), 'items to', out)

if __name__ == '__main__':
    main()
