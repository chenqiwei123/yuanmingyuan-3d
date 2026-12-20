/* ============================================================================
 * gameplay.js — 圆明园漫游 · 游戏化体验层（参考第三人称动作游戏的 HUD / 交互 /
 * 任务 / 收集 / 对话 / 小地图 / 体力 / 音效，但不做战斗射击）。
 *
 * 设计原则：
 *  - 纯增强层，不替换页面原有渲染、碰撞、行走状态机；
 *  - 所有 DOM 由本模块自建，样式统一 gp- 前缀，避免与既有 UI 冲突；
 *  - 状态持久化到 localStorage，刷新后打卡 / 任务 / 对话进度保留；
 *  - 音效全部用 WebAudio 实时合成，不引入外部资源；
 *  - 仅在“行走漫游”模式显示 HUD，环绕观察模式自动隐藏。
 *
 * 用法（页面侧）：
 *   const gp = createGameplay({ scene, camera, player, playerState, walk, keys,
 *     touch, colliders, spotPos, npcs, waterBodies, world, getYaw, onOpenPanel });
 *   gp.addCheckin(id, name, x, z);
 *   gp.addNpc(npc, role, sceneId);
 *   // 主循环：gp.update(dt)
 *   // 行走模式切换：gp.setWalkMode(on)
 *   // 移动输入：if (gp.inputBlocked()) 清零；奔跑判定：gp.canSprint()
 * ========================================================================== */

import * as THREE from 'three';

const SAVE_KEY = 'ymy_game_save_v1';

/* 主线寻访链：按顺序打卡，引导玩家走完前朝—寝宫—祖庙—西洋楼 */
const MAIN_QUEST = [
  { id: 'zhengdaguangming', name: '正大光明', hint: '前朝正殿，御园听政之所' },
  { id: 'jiuzhou', name: '九洲清晏', hint: '后湖大岛，帝后寝宫核心' },
  { id: 'hongciyonghu', name: '鸿慈永祜', hint: '皇家祖庙，九楹重檐' },
  { id: 'haiyantang', name: '海晏堂', hint: '西洋楼水力钟，十二兽首' },
];

/* 诗签收集：十枚园中诗签（游戏原创短句，非御制原文），散落各景殿前 */
const POEM_TOKENS = [
  { sceneId: 'zhengdaguangming', title: '正大光明', poem: '正大光明殿，煌煌帝座尊。' },
  { sceneId: 'jiuzhou', title: '九洲清晏', poem: '九洲清晏日，一碧浸瑶台。' },
  { sceneId: 'hongciyonghu', title: '鸿慈永祜', poem: '鸿慈昭永祜，祖德沛无疆。' },
  { sceneId: 'haiyantang', title: '海晏堂', poem: '海晏河清日，兽首报时辰。' },
  { sceneId: 'pengdao', title: '蓬岛瑶台', poem: '蓬岛瑶台近，仙风隔水闻。' },
  { sceneId: 'xinghuachunguan', title: '杏花春馆', poem: '杏花春雨里，村舍起炊烟。' },
  { sceneId: 'wulingchunse', title: '武陵春色', poem: '武陵花径远，春色满桃源。' },
  { sceneId: 'shangxiatiantian', title: '上下天光', poem: '上下天光接，一湖明镜开。' },
  { sceneId: 'xieqiqu', title: '谐奇趣', poem: '谐奇开异趣，水法喷珠玑。' },
  { sceneId: 'wanfang', title: '万方安和', poem: '万方安和处，卍字水中央。' },
];

/* 支线任务：复用打卡 / 交谈 / 诗签计数，完成即解锁成就 */
const SIDE_QUESTS = [
  { key: 'poem', name: '诗签拾遗', goal: 5, get: (s) => (s.poems || []).length, desc: '收录 5 枚诗签' },
  { key: 'talk', name: '广结善缘', goal: 3, get: (s) => s.talks || 0, desc: '与 3 位人物交谈' },
  { key: 'seal', name: '初入园林', goal: 10, get: (s) => s.checkins.length, desc: '打卡 10 处景点' },
];

/* ============================================================================
 * #121a 园居记忆碎片（设计 Skill v1.0 §2.1 核心循环的"理解凭证"）
 *  - 不是经验值，而是对某一景 / 某一历史瞬间的理解凭证；首次打卡该景即获得；
 *  - 文案严格取自 assets/data/scenes-data.js 已校准的 A 级考据条目（不臆造），
 *    insight 为"读懂了什么"的一句话理解点；
 *  - 首发对齐规约 §4.4"核心八景"：正大光明 / 九洲清晏 / 上下天光 / 杏花春馆 /
 *    武陵春色 / 多稼如云 / 西峰秀色 / 大水法·西洋楼（西洋楼另含海晏堂，共 9 枚）。
 *  - 后续轮次扩展：构件级碎片（门 / 兽首 / 喷泉 / 匾额）、特定时辰 / 天气限定碎片。
 * ========================================================================== */
const MEMORY_FRAGMENTS = [
  {
    id: 'mem_zhengda', sceneId: 'zhengdaguangming', title: '正大光明', era: '乾隆九年 · 1744', tag: '前朝正殿',
    text: '大宫门内四十景之首，清帝在圆明园的前朝。正殿面阔七间、进深五间，前后出廊，灰瓦卷棚歇山顶；殿内悬雍正御书"正大光明"匾，东壁《周书·无逸》、西壁《豳风图》，殿后寿山列笋石。',
    insight: '读懂"前朝"：这里是听政、宴请王公外藩的国家体面所在，"正大光明"四字是治国理想的匾额化表达。',
  },
  {
    id: 'mem_qinzheng', sceneId: 'qinzhengqinxian', title: '勤政亲贤', era: '乾隆九年 · 1744', tag: '前朝勤政殿',
    text: '西与正大光明毗连。勤政殿南向五间，前后各接抱厦三间；殿内明间设宝座，后屏风刻乾隆御书《无逸》篇，后楹悬雍正御书"为君难"。东为芳碧丛（夏日办公用膳处），后为保合太和殿九间，再北富春楼藏书画、西洋雕刻与文具；飞云轩、静鉴阁、怀清芬、秀木佳荫、生秋庭环列。',
    insight: '读懂"勤政亲贤"：殿名取勤政临民、亲贤辅治之意；屏书《无逸》、匾悬"为君难"，把帝王戒奢自省放在日常听政的殿宇里。',
  },
  {
    id: 'mem_jiuzhou', sceneId: 'jiuzhou', title: '九洲清晏', era: '乾隆九年 · 1744', tag: '帝后寝宫',
    text: '前湖与后湖之间的大岛，东西约 234 米、南北约 116 米。中轴三进大殿：圆明园殿五楹、奉三无私殿七楹、九洲清晏殿七楹；东为天地一家春（道光出生处），西为乐安和（乾隆寝宫）。岛南以金鳌、玉蝀二桥连岸。',
    insight: '读懂"九洲清晏"：以九洲大地、河清海晏命名寝宫，是把"天下升平"的政治理想安放在帝后起居的中轴上。',
  },
  {
    id: 'mem_hongci', sceneId: 'hongciyonghu', title: '鸿慈永祜', era: '乾隆七年 · 1742', tag: '皇家祖庙',
    text: '圆明园西北隅，仿景山寿皇殿、完全仿建故宫太庙，建于乾隆七年。黄色琉璃瓦重檐歇山顶，九楹；殿内中为康熙帝神像，东雍正帝、西乾隆帝。殿门前两道琉璃牌坊，各立华表一对；北为紫碧山房。',
    insight: '读懂"鸿慈永祜"：这是园内供奉列祖列宗御容的祖庙，仿太庙规制，把皇室祭祖礼制搬进园林；"永祜"即世代承福。',
  },
  {
    id: 'mem_shangxia', sceneId: 'shangxiatiantian', title: '上下天光', era: '乾隆九年 · 1744', tag: '后湖观景楼',
    text: '后湖北岸，两层楼阁伸入水面，楼下敞厅、楼上观景楼，周以回廊曲桥，倒影完整映于湖面；岸边垂柳湖石。',
    insight: '读懂"上下天光"：楼与倒影上下相接，园林借水面把天空与建筑合成一幅画，是"借景"与倒影美学的范本。',
  },
  {
    id: 'mem_xinghua', sceneId: 'xinghuachunguan', title: '杏花春馆', era: '乾隆九年 · 1744', tag: '田园村景',
    text: '后湖西北角环湖九岛之一，南北约 205 米、东西约 135 米，山体四面围合、中为谷地。矮屋疏篱、东西参错，环植文杏，春深花发烂然如霞；前辟小圃，杂莳蔬蓏，识野田村落景象。',
    insight: '读懂"杏花春馆"：皇家园林刻意经营"村野"，是帝王在禁苑里体验农桑野趣、寄托重农理念的田园意象。',
  },
  {
    id: 'mem_wuling', sceneId: 'wulingchunse', title: '武陵春色', era: '康熙五十九年始建', tag: '桃源意境',
    text: '万方安和东北，原名桃花坞。四面堆山环抱、溪流环岛，以秦人古洞为入口，穿狭窄石洞后豁然开朗；核心主殿乐善堂，少年乾隆曾在此读书三年。',
    insight: '读懂"武陵春色"：它把《桃花源记》的"山重水复—豁然开朗"做成可走的空间叙事，是文学意境的园林化。',
  },
  {
    id: 'mem_duojia', sceneId: 'duojiaruyun', title: '多稼如云', era: '乾隆九年 · 1744', tag: '劝农稻田',
    text: '圆明园北面、鱼跃鸢飞之西。正殿五楹，周围为稻田。',
    insight: '读懂"多稼如云"：殿宇环以稻田，"多稼"即茂盛的庄稼，是帝王观稼、劝农、体察农时的一处实景。',
  },
  {
    id: 'mem_xifeng', sceneId: 'xifengxiuse', title: '西峰秀色', era: '乾隆九年 · 1744', tag: '仿庐山山景',
    text: '圆明园北面，南舍卫城、北北远山村，号称"园中小庐山"，仿江西庐山改建；后垣花港观鱼仿杭州西湖，七夕在此设巧宴盛会；西北石山摩写庐山，山有三仙洞。',
    insight: '读懂"西峰秀色"：一园之内仿庐山、西湖两处名胜，是"移天缩地在君怀"的写仿造园手法。',
  },
  {
    id: 'mem_dashuifa', sceneId: 'dashuifa', title: '大水法', era: '乾隆五十一年 · 1786 铜版画', tag: '西洋楼 · 巴洛克水法',
    text: '巴洛克石龛式水法，贝壳纹山花与涡卷雕饰；菊花式大水池中设猎狗逐鹿喷泉，两侧各一座十三级喷水塔。今天人们熟悉的大水法残石，其实只是当年一座喷泉的背景墙。',
    insight: '读懂"大水法"：残柱不是喷泉本体，而是背景石龛；它代表西洋传教士带来的水法机械与巴洛克石雕，而非单纯的"废墟"。',
  },
  {
    id: 'mem_haiyantang', sceneId: 'haiyantang', title: '海晏堂', era: '乾隆二十四年 · 1759 建成', tag: '西洋楼 · 水力钟',
    text: '西洋楼最精巧的一座，蒋友仁监造水法。堂前水力钟以十二兽首按时辰喷水，午时十二兽首一齐喷水，最为壮观；"海晏河清"寓意天下太平。',
    insight: '读懂"海晏堂"：十二兽首既是计时水力装置，也是中西合璧的生肖符号；兽首的流失与回归，正是近代文物流散史的缩影。',
  },
];
const MEMORY_BY_SCENE = {};
MEMORY_FRAGMENTS.forEach((m) => { MEMORY_BY_SCENE[m.sceneId] = m; });
// 安佑宫与鸿慈永祜同构（四十景中"鸿慈永祜"即安佑宫），共享同一枚祖庙碎片，图鉴不重复计数。
MEMORY_BY_SCENE.anyougong = MEMORY_BY_SCENE.hongciyonghu;

(function injectGpStyle(){
  if (document.getElementById('gp-style')) return;
  var st = document.createElement('style');
  st.id = 'gp-style';
  st.textContent = [
    '.gp-count-poem{color:#f3d98b !important;}',
    '.gp-side{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(18,26,22,.74);border:1px solid rgba(201,163,92,.35);font-size:12px;line-height:1.55;color:#d8d2c0;backdrop-filter:blur(4px);}',
    '.gp-side-title{color:#c9a35c;font-weight:700;margin-bottom:3px;letter-spacing:1px;}',
    '.gp-side-row{display:flex;justify-content:space-between;gap:8px;}',
    '.gp-side-row.done{color:#8fd6a8;}',
    '.gp-side-bar{height:4px;border-radius:2px;background:rgba(255,255,255,.12);margin:2px 0 6px;overflow:hidden;}',
    '.gp-side-bar i{display:block;height:100%;background:linear-gradient(90deg,#c9a35c,#f3d98b);border-radius:2px;}',
    '.gp-achv{position:fixed;left:50%;top:16%;transform:translate(-50%,-18px);z-index:9999;opacity:0;pointer-events:none;transition:all .45s cubic-bezier(.2,.9,.3,1.2);}',
    '.gp-achv.show{opacity:1;transform:translate(-50%,0);}',
    '.gp-achv-card{display:flex;align-items:center;gap:14px;padding:14px 24px 14px 16px;border-radius:14px;background:linear-gradient(135deg,rgba(48,39,22,.97),rgba(26,33,28,.97));border:1px solid rgba(243,217,139,.7);box-shadow:0 12px 40px rgba(0,0,0,.55),0 0 26px rgba(243,217,139,.2);min-width:300px;}',
    '.gp-achv-seal{width:54px;height:54px;flex:0 0 54px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:26px;color:#f6e3b0;background:linear-gradient(135deg,#a8332a,#7c1f18);border:2px solid #e8c878;box-shadow:inset 0 0 10px rgba(0,0,0,.4);}',
    '.gp-achv-tag{font-size:11px;letter-spacing:3px;color:#c9a35c;}',
    '.gp-achv-name{font-size:19px;font-weight:800;color:#f6e3b0;margin:2px 0;}',
    '.gp-achv-desc{font-size:12.5px;color:#cfc8b4;}',
    '.gp-toast-poem{border-color:rgba(243,217,139,.75) !important;color:#f6e3b0 !important;}',
    /* #121a 园居记忆碎片：揭示卡 + 图鉴面板 + 计数徽章 */
    '.gp-codex-badge{display:inline-block;min-width:18px;padding:0 5px;margin-left:5px;border-radius:9px;background:#a8332a;color:#ffe9b0;font-size:10.5px;line-height:16px;text-align:center;font-weight:700;}',
    '.gp-memory{position:fixed;left:50%;top:13%;transform:translate(-50%,-18px);z-index:9998;opacity:0;pointer-events:none;transition:all .5s cubic-bezier(.2,.9,.3,1.2);width:min(440px,88vw);}',
    '.gp-memory.show{opacity:1;transform:translate(-50%,0);}',
    '.gp-memory-card{padding:16px 20px 14px;border-radius:16px;background:linear-gradient(150deg,rgba(46,38,20,.98),rgba(22,30,26,.98));border:1px solid rgba(243,217,139,.75);box-shadow:0 16px 50px rgba(0,0,0,.6),0 0 30px rgba(243,217,139,.18);}',
    '.gp-memory-tag{font-size:11px;letter-spacing:3px;color:#c9a35c;}',
    '.gp-memory-title{font-size:21px;font-weight:800;color:#f6e3b0;margin:3px 0 2px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;}',
    '.gp-memory-era{font-size:11.5px;color:#b9a878;font-weight:600;letter-spacing:1px;}',
    '.gp-memory-text{font-size:12.5px;line-height:1.7;color:#ddd6c2;margin:8px 0;}',
    '.gp-memory-insight{font-size:12.5px;line-height:1.65;color:#f0d98c;background:rgba(201,163,92,.12);border-left:3px solid #c9a35c;border-radius:0 8px 8px 0;padding:7px 10px;}',
    '.gp-memory-hint{margin-top:9px;font-size:11px;color:#9a927c;text-align:right;}',
    '.gp-codex{position:fixed;top:0;left:0;right:0;bottom:0;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;background:rgba(8,12,10,.66);backdrop-filter:blur(3px);padding:18px;pointer-events:auto;}',
    '.gp-codex.show{display:flex;}',
    '.gp-codex-panel{width:min(880px,96vw);max-height:88vh;display:flex;flex-direction:column;border-radius:18px;background:linear-gradient(160deg,#222b25,#161d19);border:1px solid rgba(201,163,92,.5);box-shadow:0 24px 80px rgba(0,0,0,.7);overflow:hidden;}',
    '.gp-codex-head{display:flex;align-items:center;gap:14px;padding:15px 20px;border-bottom:1px solid rgba(201,163,92,.28);}',
    '.gp-codex-head h3{margin:0;font-size:19px;color:#f6e3b0;letter-spacing:2px;}',
    '.gp-codex-prog{font-size:12.5px;color:#c9a35c;}',
    '.gp-codex-close{margin-left:auto;width:34px;height:34px;border-radius:9px;border:1px solid rgba(201,163,92,.4);background:rgba(255,255,255,.05);color:#e8d9a8;font-size:18px;cursor:pointer;line-height:1;}',
    '.gp-codex-close:hover{background:rgba(201,163,92,.2);}',
    '.gp-codex-grid{overflow-y:auto;padding:16px 20px 20px;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;}',
    '.gp-mem-card{border-radius:12px;padding:12px 14px;border:1px solid rgba(201,163,92,.3);background:rgba(255,255,255,.03);}',
    '.gp-mem-card.got{border-color:rgba(243,217,139,.65);background:linear-gradient(160deg,rgba(201,163,92,.14),rgba(255,255,255,.02));}',
    '.gp-mem-card.locked{opacity:.62;filter:grayscale(.6);}',
    '.gp-mem-card h4{margin:0 0 3px;font-size:15.5px;color:#f3e2b0;display:flex;align-items:center;gap:8px;}',
    '.gp-mem-era{font-size:10.5px;color:#b3a374;letter-spacing:1px;}',
    '.gp-mem-card p{margin:7px 0 0;font-size:11.8px;line-height:1.62;color:#d2ccb8;}',
    '.gp-mem-ins{margin-top:7px;font-size:11.5px;line-height:1.55;color:#e9d489;border-left:2px solid #c9a35c;padding-left:8px;}',
    '.gp-mem-lock{font-size:12px;color:#9a927c;margin-top:8px;}',
    '.gp-mem-seal{width:22px;height:22px;flex:0 0 22px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;background:linear-gradient(135deg,#a8332a,#7c1f18);color:#f6e3b0;border:1px solid #e8c878;}'
  ].join('\n');
  document.head.appendChild(st);
})();

/* 各角色生活台词（清代圆明园日常气息，按 role 分组；可被景点定制覆盖） */
const NPC_LINES = {
  attendant: [
    '客官里边请！新到的雨前龙井，您先尝尝？',
    '这殿里的陈设，都是按样式雷图档摆的，您慢慢看。',
    '今儿个皇上在勤政殿听政，各处都得仔细当差。',
    '您往东边走，九洲清晏的荷花这会儿正开着呢。',
    '小心脚下台阶，台基高，慢些走。',
  ],
  lady: [
    '小姐在湖边赏荷呢，奴婢这就去给您通报。',
    '这宫灯是苏州织造进贡的，夜里点起来最好看。',
    '园子里的路绕，您跟着这石径走，错不了。',
    '方才御膳房送了新蒸的莲子糕，您要不要尝一块？',
    '那座是九洲清晏，帝后寝宫所在，等闲人不得近前。',
  ],
  official: [
    '今日圣上驾临圆明园，文武百官俱在勤政殿候旨。',
    '这一处的形制，是照《四十景图咏》复原的，讲究得很。',
    '园禁森严，诸位游览时莫要喧哗、莫要攀折花木。',
    '本官奉旨巡查各处，你等且安心游览。',
    '前朝后寝，礼制有序，这正大光明殿便是全园的体面。',
  ],
  guest: [
    '这圆明园的景致，真是一步一换天，名不虚传。',
    '我从江南来，头一回见这样大的皇家园林。',
    '听说西洋楼的水法能按时辰喷水，待会定要去瞧瞧。',
    '这湖里的锦鲤又肥了，您看那一群，多自在。',
    '走了这半日，倒比逛京城还累，前面可有歇脚的茶肆？',
  ],
  vendor: [
    '糖葫芦——又甜又脆的糖葫芦嘞！',
    '刚出锅的栗子糕，热乎的，来一块？',
    '绢花、荷包、团扇，样样都有，客官挑挑？',
    '上好的龙井、碧螺春，沏一壶解解乏！',
  ],
  guard: [
    '此处乃御园禁地，闲杂人等不得喧哗、不得擅入。',
    '站住！出示腰牌……哦，游览的客人啊，那便请便。',
    '巡夜的梆子响了，诸位早些回寓所歇息。',
    '看好随身物件，园子里人多，莫要走散了。',
  ],
  child: [
    '快看快看，湖里的鱼又浮上来啦！',
    '爹，那座大房子的屋顶，怎么是金黄色的呀？',
    '我要去那边看喷泉！娘，快点儿！',
    '这石狮子好威风，我能摸一摸吗？',
  ],
};

/* 景点定制台词（少量重点景，增强代入感） */
const SCENE_LINES = {
  zhengdaguangming: ['这里便是正大光明殿，雍正爷御书的匾额就悬在明间。', '前朝听政、宴请外藩，都在这一座大殿里。'],
  jiuzhou: ['九洲清晏，寓意九洲大地、河清海晏，是全园最尊贵的寝宫区。', '前后三进大殿，帝后都在这里起居。'],
  hongciyonghu: ['鸿慈永祜是皇家祖庙，九楹重檐，供奉列祖列宗御容。', '您看这黄琉璃瓦，只有祖庙与正殿才用得起。'],
  haiyantang: ['海晏堂前的水力钟，十二兽首按时辰喷水，午时一齐喷水，最为壮观。', '这是西洋楼里最精巧的一座，蒋友仁监造的水法。'],
  xieqiqu: ['谐奇趣是西洋楼第一座欧式宫殿，楼前有喷水池与喷泉。', '当年郎世宁、蒋友仁几位传教士，就在这一带设计水法。'],
};

function loadSave(key = SAVE_KEY) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return Object.assign({
      checkins: [], talks: 0, questStep: 0, muted: false, introSeen: false, achievements: [], poems: [], memories: [],
    }, JSON.parse(raw));
  } catch (_) { /* 隐私模式等场景下静默降级 */ }
  return { checkins: [], talks: 0, questStep: 0, muted: false, introSeen: false, achievements: [], poems: [], memories: [] };
}
function persist(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
}

/* #121a 园居记忆跨页共享：garden/tour 各自独立存档（任务/诗签/打卡），
   但“园居记忆碎片”是统一核心货币，用独立 key 在两页间合并，避免图鉴进度被拆成两份。 */
const MEMORY_SHARED_KEY = 'ymy_memories_v1';
function readSharedMemories() {
  try {
    const a = JSON.parse(localStorage.getItem(MEMORY_SHARED_KEY) || '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
  } catch (_) { return []; }
}
function writeSharedMemories(ids) {
  try { localStorage.setItem(MEMORY_SHARED_KEY, JSON.stringify(Array.from(new Set(ids || [])))); } catch (_) {}
}
// 把共享记忆库并入本页存档，并把本页已有记忆回写共享（兼容旧档迁移）
function syncMemoriesFromShared(save) {
  const merged = Array.from(new Set([...readSharedMemories(), ...(Array.isArray(save.memories) ? save.memories : [])]));
  save.memories = merged;
  writeSharedMemories(merged);
  return merged;
}

export function createGameplay(opts = {}) {
  const {
    scene, camera, player, playerState, walk, keys, touch,
    colliders = [], spotPos = {}, npcs = [], waterBodies = [],
    world = { minX: -120, maxX: 120, minZ: -100, maxZ: 100 },
    getYaw = () => 0, onOpenPanel = () => {},
    saveKey = SAVE_KEY,
    mainQuest = MAIN_QUEST, poemTokens = POEM_TOKENS, sideQuests = SIDE_QUESTS,
    totalScenes = (window.SCENES && window.SCENES.scenes.length) || 94,
  } = opts;

  const save = loadSave(saveKey);
  function persist(s) { try { localStorage.setItem(saveKey, JSON.stringify(s)); } catch (_) {} }
  syncMemoriesFromShared(save); // #121a 跨页合并园居记忆（并迁移旧档）
  persist(save);
  const interactables = [];
  const floaters = [];
  let current = null;
  let dialog = null; // {name, role, lines, idx, chars, timer, npc}
  let introOpen = false;
  let hudVisible = false;
  let stamina = 100;
  let stepAcc = 0;
  let lastPX = playerState.pos.x, lastPZ = playerState.pos.z;
  let mmTimer = 0;
  let questPulse = 0;

  /* ---------------- DOM 构建 ---------------- */
  const root = document.createElement('div');
  root.id = 'gp-hud';
  root.className = 'gp-hud';
  root.style.display = 'none';
  root.innerHTML = `
    <div class="gp-top">
      <div class="gp-quest" id="gp-quest">
        <div class="gp-quest-title"><span class="gp-quest-dot"></span><span id="gp-quest-name">寻访圆明园</span></div>
        <div class="gp-quest-sub" id="gp-quest-sub">—</div>
        <div class="gp-quest-dist" id="gp-quest-dist"></div>
        <div class="gp-side" id="gp-side"></div>
      </div>
      <div class="gp-compass" id="gp-compass">
        <div class="gp-compass-strip" id="gp-compass-strip"></div>
        <div class="gp-compass-needle">▲</div>
        <div class="gp-compass-dir" id="gp-compass-dir">南</div>
      </div>
      <div class="gp-right">
        <div class="gp-minimap-wrap">
          <canvas id="gp-minimap" width="176" height="176"></canvas>
          <div class="gp-mm-north">N</div>
        </div>
        <div class="gp-counts">
          <span class="gp-count" id="gp-count-seal">印章 0/94</span>
          <span class="gp-count" id="gp-count-talk">交谈 0</span>
          <span class="gp-count gp-count-poem" id="gp-count-poem">诗签 0/10</span>
        </div>
        <div class="gp-mini-btns">
          <button class="gp-mini-btn" id="gp-codex" type="button">记忆图鉴<span class="gp-codex-badge" id="gp-codex-count">0/9</span></button>
          <button class="gp-mini-btn" id="gp-sound" type="button">音效 开</button>
          <button class="gp-mini-btn" id="gp-help" type="button">操作</button>
        </div>
      </div>
    </div>

    <div class="gp-stamina" id="gp-stamina">
      <div class="gp-stamina-label">体力</div>
      <div class="gp-stamina-track"><div class="gp-stamina-fill" id="gp-stamina-fill"></div></div>
    </div>

    <div class="gp-prompt" id="gp-prompt" style="display:none">
      <span class="gp-key">E</span><span id="gp-prompt-text">交互</span>
    </div>

    <div class="gp-dialog" id="gp-dialog" style="display:none">
      <div class="gp-dialog-head">
        <span class="gp-dialog-name" id="gp-dialog-name"></span>
        <span class="gp-dialog-role" id="gp-dialog-role"></span>
        <span class="gp-dialog-hint">E / 空格 继续</span>
      </div>
      <div class="gp-dialog-text" id="gp-dialog-text"></div>
    </div>

    <div class="gp-toasts" id="gp-toasts"></div>

    <div class="gp-achv" id="gp-achv">
      <div class="gp-achv-card">
        <div class="gp-achv-seal">印</div>
        <div class="gp-achv-body">
          <div class="gp-achv-tag">成就解锁</div>
          <div class="gp-achv-name" id="gp-achv-name"></div>
          <div class="gp-achv-desc" id="gp-achv-desc"></div>
        </div>
      </div>
    </div>

    <button class="gp-touch-interact" id="gp-touch-interact" type="button">互动</button>

    <div class="gp-memory" id="gp-memory">
      <div class="gp-memory-card">
        <div class="gp-memory-tag">园居记忆 · 理解凭证</div>
        <div class="gp-memory-title"><span id="gp-mem-title"></span><span class="gp-memory-era" id="gp-mem-era"></span></div>
        <div class="gp-memory-text" id="gp-mem-text"></div>
        <div class="gp-memory-insight" id="gp-mem-insight"></div>
        <div class="gp-memory-hint">已收入「记忆图鉴」 · 点击任意处收起</div>
      </div>
    </div>

    <div class="gp-codex" id="gp-codex-panel">
      <div class="gp-codex-panel">
        <div class="gp-codex-head">
          <h3>园居记忆图鉴</h3>
          <span class="gp-codex-prog" id="gp-codex-prog"></span>
          <button class="gp-codex-close" id="gp-codex-close" type="button" aria-label="关闭">×</button>
        </div>
        <div class="gp-codex-grid" id="gp-codex-grid"></div>
      </div>
    </div>

    <div class="gp-intro" id="gp-intro" style="display:none">
      <div class="gp-intro-card">
        <h2>圆明园 · 生活漫游</h2>
        <p class="gp-intro-lead">借鉴第三人称动作游戏的操作与反馈，带你走进 18 世纪的圆明园。这里没有刀枪，只有市井烟火、殿宇园林与往来的人们。</p>
        <ul>
          <li><b>移动</b>：WASD / 左摇杆，Shift 奔跑（消耗体力），C 蹲下，Z 趴下，空格跳跃</li>
          <li><b>交互</b>：靠近景点、人物或摊位，按 <b>E</b>（手机点“互动”）打卡、交谈、逛摊</li>
          <li><b>目标</b>：跟随左上任务寻访正大光明 → 九洲清晏 → 鸿慈永祜 → 海晏堂，集齐 94 景印章；首次到访核心八景可获得「园居记忆」，在右上「记忆图鉴」读懂每一处的考据与寓意</li>
          <li><b>视角</b>：拖拽画面转视角，滚轮 / 双指缩放</li>
        </ul>
        <button class="gp-intro-btn" id="gp-intro-start" type="button">开始游览</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const $ = (id) => root.querySelector('#' + id);
  const elQuestName = $('gp-quest-name'), elQuestSub = $('gp-quest-sub'), elQuestDist = $('gp-quest-dist');
  const elCompassStrip = $('gp-compass-strip'), elCompassDir = $('gp-compass-dir');
  const mm = $('gp-minimap'), mmCtx = mm.getContext('2d');
  const elSeal = $('gp-count-seal'), elTalk = $('gp-count-talk');
  const elStamina = $('gp-stamina'), elStaminaFill = $('gp-stamina-fill');
  const elPrompt = $('gp-prompt'), elPromptText = $('gp-prompt-text');
  const elDialog = $('gp-dialog'), elDlgName = $('gp-dialog-name'), elDlgRole = $('gp-dialog-role'), elDlgText = $('gp-dialog-text');
  const elToasts = $('gp-toasts');
  const elPoem = $('gp-count-poem'), elSide = $('gp-side');
  const elAchv = $('gp-achv'), elAchvName = $('gp-achv-name'), elAchvDesc = $('gp-achv-desc');
  const elIntro = $('gp-intro');
  const elTouchInteract = $('gp-touch-interact');
  const elSound = $('gp-sound'), elHelp = $('gp-help');
  const elCodexBtn = $('gp-codex'), elCodexCount = $('gp-codex-count');
  const elCodexPanel = $('gp-codex-panel'), elCodexGrid = $('gp-codex-grid'), elCodexProg = $('gp-codex-prog');
  const elCodexClose = $('gp-codex-close');
  const elMemory = $('gp-memory'), elMemTitle = $('gp-mem-title'), elMemEra = $('gp-mem-era');
  const elMemText = $('gp-mem-text'), elMemInsight = $('gp-mem-insight');

  /* 触屏才显示互动键 */
  const isTouch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (!isTouch) elTouchInteract.style.display = 'none';

  /* ---------------- 音效（WebAudio 合成） ---------------- */
  let actx = null;
  function ensureAudio() {
    if (save.muted) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (_) {}
  }
  function tone(freq, dur = 0.12, type = 'sine', vol = 0.05, delay = 0) {
    if (save.muted || !actx) return;
    try {
      const t0 = actx.currentTime + delay;
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(actx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (_) { /* 无音频设备 / 上下文异常时静默，绝不阻断交互 */ }
  }
  const sfx = {
    step(run) { tone(run ? 150 : 120, 0.06, 'triangle', 0.025); },
    chime() { tone(659.25, 0.12, 'sine', 0.06); tone(987.77, 0.22, 'sine', 0.05, 0.09); },
    talk() { tone(720 + Math.random() * 120, 0.03, 'square', 0.012); },
    quest() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.18, 'sine', 0.055, i * 0.1)); },
    click() { tone(440, 0.05, 'triangle', 0.03); },
    open() { tone(392, 0.1, 'sine', 0.04); tone(523.25, 0.14, 'sine', 0.04, 0.07); },
    land(impact = 1) { const v = Math.min(0.075, 0.028 + Math.max(0, impact) * 0.012); tone(96, 0.1, 'sine', v); tone(58, 0.16, 'triangle', v * 0.8, 0.015); },
  };
  function playSfx(name, arg) { try { if (sfx[name]) sfx[name](arg); } catch (_) {} }

  /* ---------------- Toast / 飘字 ---------------- */
  function toast(msg, kind = '') {
    const d = document.createElement('div');
    d.className = 'gp-toast' + (kind ? ' gp-toast-' + kind : '');
    d.textContent = msg;
    elToasts.appendChild(d);
    requestAnimationFrame(() => d.classList.add('show'));
    setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 350); }, 2600);
  }
  function floatText(worldPos, text, color = '#e6cf9a') {
    const v = new THREE.Vector3(worldPos.x, (worldPos.y || 0) + 2.2, worldPos.z);
    v.project(camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const d = document.createElement('div');
    d.className = 'gp-float';
    d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.color = color;
    d.textContent = text;
    root.appendChild(d);
    setTimeout(() => d.remove(), 1300);
  }

  /* ---------------- 交互注册 ---------------- */
  function addInteractable(it) {
    it.x = it.x || 0; it.z = it.z || 0;
    it.radius = it.radius || 4;
    interactables.push(it);
    return it;
  }
  function addCheckin(id, name, x, z) {
    return addInteractable({
      kind: 'checkin', id, name, x, z, radius: 8.5,
      label: () => (save.checkins.includes(id) ? `查看考据 · ${name}` : `打卡 · ${name}`),
      onInteract: () => doCheckin(id, name, x, z),
    });
  }
  function addNpc(npc, role, sceneId) {
    const it = addInteractable({
      kind: 'talk', npc, role, sceneId,
      x: npc.g.position.x, z: npc.g.position.z, radius: 3.4,
      label: () => `与${roleName(role)}交谈`,
      onInteract: () => openDialog(npc, role, sceneId),
    });
    npc._gpIt = it;
    return it;
  }
  function addProp(x, z, label, onInteract, radius = 3.2) {
    return addInteractable({ kind: 'prop', x, z, radius, label: () => label, onInteract });
  }
  function roleName(role) {
    return { official: '官员', attendant: '伙计', lady: '宫女', guest: '游人', vendor: '商贩', guard: '侍卫', child: '孩童' }[role] || '人物';
  }

  function doCheckin(id, name, x, z) {
    ensureAudio();
    if (save.checkins.includes(id)) {
      sfx.click();
      onOpenPanel(id);
      return;
    }
    save.checkins.push(id);
    persist(save);
    refreshCounts(); // 状态与计数优先落 UI，避免后续特效异常阻断反馈
    try { sfx.chime(); } catch (_) {}
    try { floatText({ x, z }, '印章 +1', '#f3d98b'); } catch (_) {}
    toast(`已打卡 · ${name}（${save.checkins.length}/${totalScenes}）`, 'seal');
    // #121a 首次到访核心景：授予对应"园居记忆"理解凭证（非核心景无碎片，静默跳过）
    try { grantMemoryForScene(id); } catch (_) {}
    // 主线推进
    const q = mainQuest[save.questStep];
    if (q && q.id === id) {
      save.questStep++;
      persist(save);
      refreshCounts();
      setTimeout(() => {
        if (save.questStep >= mainQuest.length) {
          try { sfx.quest(); } catch (_) {}
          toast(`主线寻访完成！可继续集齐 ${totalScenes} 景印章`, 'quest');
          unlockAchievement('main_done');
        } else {
          try { sfx.quest(); } catch (_) {}
          toast(`主线推进：下一站 · ${mainQuest[save.questStep].name}`, 'quest');
        }
      }, 450);
    }
    // 收集成就
    [10, 30, 87, 93, 94].forEach((n) => {
      if (save.checkins.length === n) unlockAchievement('seal_' + n);
    });
  }
  /* ---------------- 成就弹窗 + 诗签收集 + 支线 ---------------- */
  const ACHV_INFO = {
    main_done: { name: '寻访圆明园', desc: '走完本园寻访主线，集齐景点印章' },
    seal_10: { name: '初入园林', desc: '打卡 10 处景点' },
    seal_30: { name: '游园半百', desc: '打卡 30 处景点' },
    seal_87: { name: '游园大成', desc: '打卡 87 处景点' },
    seal_93: { name: '游园近全', desc: '集齐 93 景印章（全园共 94 景）' },
    seal_94: { name: '全园尽览', desc: '集齐全部 94 景印章' },
    talk_3: { name: '广结善缘', desc: '与 3 位园中人物交谈' },
    poem_5: { name: '诗笺半卷', desc: '收录 5 枚圆明园诗签' },
    poem_10: { name: '诗满圆明园', desc: '集齐 10 枚园中诗签' },
  };
  let achvTimer = null;
  function showAchievementModal(name, desc) {
    if (!elAchv) { toast(name, 'achv'); return; }
    elAchvName.textContent = name;
    elAchvDesc.textContent = desc || '';
    elAchv.classList.add('show');
    try { sfx.quest(); } catch (_) {}
    if (achvTimer) clearTimeout(achvTimer);
    achvTimer = setTimeout(() => elAchv.classList.remove('show'), 3200);
  }
  function unlockAchievement(key) {
    if (save.achievements.includes(key)) return;
    save.achievements.push(key);
    persist(save);
    const info = ACHV_INFO[key] || { name: '成就解锁', desc: '' };
    showAchievementModal(info.name, info.desc);
  }

  const poemMeshes = [];
  // 诗签落点避让：只避开建筑实体 box 与陈设 circle（水面 ellipse 不拦，临水台基可放）
  function insidePoemCollider(x, z, pad) {
    for (const c of colliders) {
      if (c.kind === 'circle') {
        if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
      } else if (c.kind === 'box' || !c.kind) {
        if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true;
      }
    }
    return false;
  }
  // 精模展示位（哪吒观景位 + 四株混元植物）世界坐标：诗签竖幅高 3.2m，落点须避让精模，避免卷轴压冠/压身。
  // 与 garden.js slots 保持同步；若精模坐标调整，此处一并更新。
  const HERO_MODELS = [
    { x: -65.8, z: 39.4 },  // 哪吒观景位（正殿锚点 Z+10）
    { x: -50.7, z: 7.7 },   // 垂柳
    { x: -10.8, z: -90.0 }, // 碧桃
    { x: -39.2, z: -89.6 }, // 油松
    { x: -47.8, z: 43.4 },  // 古槐
  ];
  function nearHeroModel(x, z, r) {
    return HERO_MODELS.some((m) => Math.hypot(m.x - x, m.z - z) <= r);
  }
  // 从殿心沿正南（殿前）由近及远找第一个不被建筑/陈设占据的空地，再试东南/西南/殿后
  function findPoemSpot(p) {
    const cand = [];
    [6, 8, 10, 12, 14, 16, 18].forEach((dz) => cand.push([0, dz]));
    [8, 10, 12, 14].forEach((dz) => { cand.push([5, dz]); cand.push([-5, dz]); });
    [-6, -8, -10].forEach((dz) => cand.push([0, dz]));
    for (const [dx, dz] of cand) {
      const x = p.X + dx, z = p.Z + dz;
      if (x < world.minX + 2 || x > world.maxX - 2 || z < world.minZ + 2 || z > world.maxZ - 2) continue;
      if (nearHeroModel(x, z, 4.2)) continue; // 避让精模展示位
      if (!insidePoemCollider(x, z, 0.9)) return { x, z };
    }
    return { x: p.X, z: p.Z + 8 };
  }
  function createPoemTokens() {
    if (!scene || !spotPos) return;
    poemTokens.forEach((tok, i) => {
      const p = spotPos[tok.sceneId];
      if (!p) return;
      const spot = findPoemSpot(p);
      const g = new THREE.Group();
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(0.66, 0.92, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xf7efd8, roughness: 0.55, emissive: 0x9a7428, emissiveIntensity: 0.45 })
      );
      g.add(paper);
      const rodMat = new THREE.MeshStandardMaterial({ color: 0xe0b95e, roughness: 0.3, metalness: 0.55 });
      const rodGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.84, 10);
      const rodTop = new THREE.Mesh(rodGeo, rodMat); rodTop.rotation.z = Math.PI / 2; rodTop.position.y = 0.5; g.add(rodTop);
      const rodBot = new THREE.Mesh(rodGeo, rodMat); rodBot.rotation.z = Math.PI / 2; rodBot.position.y = -0.5; g.add(rodBot);
      // 顶部旋转金菱形（收集物信标）
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xf3c95a, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.3 })
      );
      gem.position.y = 1.05; g.add(gem);
      // #96 收集信标光柱：由 8m 粗柱弱化为 3.2m 细柱、低透明度，并在 update 中按玩家距离淡入淡出，
      // 避免全园十几根金柱在总览/夜景中形成“光柱森林”破坏写实感（和平精英式克制道具光效）
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.26, 3.2, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xf3d98b, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      beam.position.y = 1.6; g.add(beam);
      g.position.set(spot.x, 2.0, spot.z);
      g.userData.baseY = 2.0; g.userData.phase = i * 0.7; g.userData.beam = beam; g.userData.gem = gem;
      scene.add(g);
      const collected = (save.poems || []).includes(tok.sceneId);
      if (collected) g.visible = false;
      poemMeshes.push({ tok, g, beam, gem, x: spot.x, z: spot.z, collected });
      addInteractable({
        kind: 'poem', id: tok.sceneId, x: spot.x, z: spot.z, radius: 3.6,
        label: () => `拾取诗签 · ${tok.title}`,
        onInteract: () => collectPoem(tok.sceneId),
      });
    });
  }
  // 异步模型（如 tour 的 glb）碰撞体注册后，用最新 collider 重算诗签落点，并同步交互点
  function refreshPoemSpots() {
    for (const pm of poemMeshes) {
      if (pm.collected) continue;
      const p = spotPos[pm.tok.sceneId];
      if (!p) continue;
      const np = findPoemSpot(p);
      if (Math.abs(np.x - pm.x) < 0.01 && Math.abs(np.z - pm.z) < 0.01) continue;
      pm.x = np.x; pm.z = np.z;
      pm.g.position.x = np.x; pm.g.position.z = np.z;
      for (const it of interactables) {
        if (it.kind === 'poem' && it.id === pm.tok.sceneId) { it.x = np.x; it.z = np.z; break; }
      }
    }
  }
  function collectPoem(sceneId) {
    ensureAudio();
    save.poems = save.poems || [];
    if (save.poems.includes(sceneId)) { sfx.click(); return; }
    const tok = poemTokens.find((t) => t.sceneId === sceneId);
    save.poems.push(sceneId);
    persist(save);
    const pm = poemMeshes.find((m) => m.tok.sceneId === sceneId);
    if (pm) { pm.collected = true; pm.g.visible = false; }
    refreshCounts();
    try { sfx.chime(); } catch (_) {}
    try { floatText({ x: pm ? pm.g.position.x : 0, z: pm ? pm.g.position.z : 0 }, '诗签 +1', '#f3d98b'); } catch (_) {}
    toast(`收录诗签 · ${tok ? tok.title : ''}（${save.poems.length}/${poemTokens.length}）`, 'poem');
    if (save.poems.length === 5) unlockAchievement('poem_5');
    if (save.poems.length === poemTokens.length) unlockAchievement('poem_10');
  }
  function renderSideQuests() {
    if (!elSide) return;
    const rows = sideQuests.map((q) => {
      const cur = Math.min(q.get(save), q.goal);
      const done = cur >= q.goal;
      const pct = Math.round((cur / q.goal) * 100);
      return `<div class="gp-side-row ${done ? 'done' : ''}"><span>${done ? '✓ ' : ''}${q.name} · ${q.desc}</span><span>${cur}/${q.goal}</span></div>
        <div class="gp-side-bar"><i style="width:${pct}%"></i></div>`;
    }).join('');
    elSide.innerHTML = `<div class="gp-side-title">支线 · 园中雅事</div>${rows}`;
  }

  /* ---------------- #121a 园居记忆碎片 + 记忆图鉴（规约 §2.1 核心循环） ---------------- */
  let memTimer = null;
  let memDismissHandler = null;
  function memoryCount() { return (save.memories || []).length; }
  // 首次打卡某景时授予对应记忆碎片；非核心景（无碎片定义）静默返回 null
  function grantMemoryForScene(sceneId) {
    const m = MEMORY_BY_SCENE[sceneId];
    if (!m) return null;
    save.memories = save.memories || [];
    if (save.memories.includes(m.id)) return m;
    save.memories.push(m.id);
    writeSharedMemories(save.memories); // #121a 同步到跨页共享记忆库
    persist(save);
    refreshCounts();
    showMemoryCard(m);
    try { sfx.quest(); } catch (_) {}
    return m;
  }
  function showMemoryCard(m) {
    if (!elMemory) return;
    elMemTitle.textContent = m.title;
    elMemEra.textContent = `${m.era} · ${m.tag}`;
    elMemText.textContent = m.text;
    elMemInsight.textContent = m.insight;
    elMemory.classList.add('show');
    if (memTimer) clearTimeout(memTimer);
    memTimer = setTimeout(hideMemoryCard, 5600);
    // 提示“点击任意处收起”：卡片本身 pointer-events:none 不挡 3D 操作，
    // 用一次性 window 指针监听在下一次点击/触摸时收起；延迟绑定以避开触发授予的同一次手势。
    if (memDismissHandler) window.removeEventListener('pointerdown', memDismissHandler, true);
    memDismissHandler = () => hideMemoryCard();
    const __h = memDismissHandler;
    setTimeout(() => { if (memDismissHandler === __h) window.addEventListener('pointerdown', __h, true); }, 0);
  }
  function hideMemoryCard() {
    if (elMemory) elMemory.classList.remove('show');
    if (memTimer) { clearTimeout(memTimer); memTimer = null; }
    if (memDismissHandler) { window.removeEventListener('pointerdown', memDismissHandler, true); memDismissHandler = null; }
  }
  function renderCodex() {
    if (!elCodexGrid) return;
    if (elCodexProg) elCodexProg.textContent = `已集齐 ${memoryCount()}/${MEMORY_FRAGMENTS.length} 枚 · 首次到访核心八景解锁`;
    elCodexGrid.innerHTML = MEMORY_FRAGMENTS.map((m) => {
      const has = (save.memories || []).includes(m.id);
      if (!has) {
        return `<div class="gp-mem-card locked">
          <h4><span class="gp-mem-seal">？</span>${m.title}</h4>
          <div class="gp-mem-era">${m.era} · ${m.tag}</div>
          <div class="gp-mem-lock">尚未寻得 · 到访「${m.title}」并打卡后，解锁这枚园居记忆</div>
        </div>`;
      }
      return `<div class="gp-mem-card got">
        <h4><span class="gp-mem-seal">印</span>${m.title}</h4>
        <div class="gp-mem-era">${m.era} · ${m.tag}</div>
        <p>${m.text}</p>
        <div class="gp-mem-ins">${m.insight}</div>
      </div>`;
    }).join('');
  }
  function openCodex() {
    renderCodex();
    if (elCodexPanel) elCodexPanel.classList.add('show');
    try { sfx.open(); } catch (_) {}
  }
  function closeCodex() { if (elCodexPanel) elCodexPanel.classList.remove('show'); }

  /* ---------------- 对话 ---------------- */
  function pickLines(role, sceneId) {
    const custom = SCENE_LINES[sceneId];
    if (custom && Math.random() < 0.6) return custom.slice();
    const pool = NPC_LINES[role] || NPC_LINES.guest;
    // 随机取 1-2 句，避免每次都一样
    const n = Math.random() < 0.5 ? 1 : 2;
    const out = [];
    const copy = pool.slice();
    for (let i = 0; i < n && copy.length; i++) out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
    return out;
  }
  function openDialog(npc, role, sceneId) {
    ensureAudio();
    const lines = pickLines(role, sceneId);
    dialog = { name: roleName(role), role, lines, idx: 0, chars: 0, timer: 0, npc };
    elDialog.style.display = 'block';
    elDlgName.textContent = dialog.name;
    elDlgRole.textContent = roleTag(role);
    renderDialogLine();
    sfx.open();
    // 首次对话计入支线
    save.talks++;
    persist(save);
    refreshCounts();
    if (save.talks === 3) unlockAchievement('talk_3');
  }
  function roleTag(role) {
    return { official: '朝廷官员', attendant: '园中伙计', lady: '宫中女眷', guest: '游园客人', vendor: '市井商贩', guard: '御园侍卫', child: '孩童' }[role] || '';
  }
  function renderDialogLine() {
    if (!dialog) return;
    const line = dialog.lines[dialog.idx] || '';
    elDlgText.textContent = line.slice(0, Math.floor(dialog.chars));
  }
  function advanceDialog() {
    if (!dialog) return;
    const line = dialog.lines[dialog.idx] || '';
    if (dialog.chars < line.length) { dialog.chars = line.length; renderDialogLine(); return; }
    dialog.idx++;
    if (dialog.idx >= dialog.lines.length) { closeDialog(); return; }
    dialog.chars = 0;
    renderDialogLine();
    sfx.talk();
  }
  function closeDialog() {
    dialog = null;
    elDialog.style.display = 'none';
  }

  /* ---------------- 任务 / 计数 / 罗盘 ---------------- */
  function refreshCounts() {
    elSeal.textContent = `印章 ${save.checkins.length}/${totalScenes}`;
    elTalk.textContent = `交谈 ${save.talks}`;
    if (elPoem) {
      elPoem.textContent = `诗签 ${(save.poems || []).length}/${poemTokens.length}`;
      elPoem.style.display = poemTokens.length ? '' : 'none';
    }
    if (elCodexCount) elCodexCount.textContent = `${memoryCount()}/${MEMORY_FRAGMENTS.length}`;
    renderSideQuests();
    const q = mainQuest[save.questStep];
    if (q) {
      elQuestName.textContent = q.name;
      elQuestSub.textContent = q.hint;
    } else {
      elQuestName.textContent = '全园尽览';
      elQuestSub.textContent = `主线已完成，继续集齐 ${totalScenes} 景印章`;
    }
  }
  function questTarget() {
    const q = mainQuest[save.questStep];
    if (!q) return null;
    const p = spotPos[q.id];
    return p ? { id: q.id, name: q.name, x: p.X, z: p.Z } : null;
  }
  function updateQuestDist() {
    const t = questTarget();
    if (!t) { elQuestDist.textContent = ''; return; }
    const d = Math.hypot(playerState.pos.x - t.x, playerState.pos.z - t.z);
    elQuestDist.textContent = `距 ${t.name} ${d.toFixed(0)} 米`;
  }
  const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  function updateCompass() {
    const yaw = getYaw();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const bearing = (Math.atan2(fx, -fz) * 180 / Math.PI + 360) % 360; // 从北顺时针
    const idx = Math.round(bearing / 45) % 8;
    elCompassDir.textContent = DIRS[idx];
    // 刻度条：以当前方位为中心，渲染 ±3 个 45° 刻度
    const center = Math.round(bearing / 45) * 45;
    let html = '';
    for (let k = -3; k <= 3; k++) {
      const deg = (center + k * 45 + 360) % 360;
      const label = DIRS[Math.round(deg / 45) % 8];
      const off = (deg - bearing + 540) % 360 - 180;
      html += `<span class="gp-compass-tick" style="left:${50 + off / 180 * 50}%">${label}</span>`;
    }
    elCompassStrip.innerHTML = html;
  }

  /* ---------------- 小地图 ---------------- */
  function drawMinimap() {
    const W = mm.width, H = mm.height, cx = W / 2, cy = H / 2, R = W / 2 - 3;
    mmCtx.clearRect(0, 0, W, H);
    mmCtx.save();
    mmCtx.beginPath(); mmCtx.arc(cx, cy, R, 0, Math.PI * 2); mmCtx.clip();
    // 底
    mmCtx.fillStyle = 'rgba(28,38,32,0.92)';
    mmCtx.fillRect(0, 0, W, H);
    const spanX = world.maxX - world.minX, spanZ = world.maxZ - world.minZ;
    const scale = Math.min((W - 14) / spanX, (H - 14) / spanZ);
    const midX = (world.minX + world.maxX) / 2, midZ = (world.minZ + world.maxZ) / 2;
    const mx = (x) => cx + (x - midX) * scale;
    const my = (z) => cy + (z - midZ) * scale;
    // 水面
    mmCtx.fillStyle = 'rgba(74,124,138,0.85)';
    waterBodies.forEach((w) => {
      mmCtx.beginPath();
      mmCtx.ellipse(mx(w.x), my(w.z), w.r * (w.sx || 1) * scale, w.r * (w.sz || 1) * scale, 0, 0, Math.PI * 2);
      mmCtx.fill();
    });
    // 景点
    const t = questTarget();
    Object.entries(spotPos).forEach(([id, p]) => {
      const done = save.checkins.includes(id);
      const isTarget = t && t.id === id;
      mmCtx.beginPath();
      mmCtx.arc(mx(p.X), my(p.Z), isTarget ? 4.2 : 2.6, 0, Math.PI * 2);
      if (isTarget) {
        const pulse = 3 + Math.sin(questPulse * 4) * 1.4;
        mmCtx.fillStyle = 'rgba(243,217,139,0.35)';
        mmCtx.beginPath(); mmCtx.arc(mx(p.X), my(p.Z), pulse + 3, 0, Math.PI * 2); mmCtx.fill();
        mmCtx.fillStyle = '#f3d98b';
      } else {
        mmCtx.fillStyle = done ? '#c9a35c' : 'rgba(214,205,180,0.55)';
      }
      mmCtx.fill();
    });
    // 未收集诗签（金色小菱形，用实际落点）
    poemMeshes.forEach((pm) => {
      if (pm.collected) return;
      const px = mx(pm.x), py = my(pm.z);
      mmCtx.save();
      mmCtx.translate(px, py);
      mmCtx.rotate(Math.PI / 4);
      mmCtx.fillStyle = 'rgba(243,217,139,0.95)';
      mmCtx.fillRect(-2.4, -2.4, 4.8, 4.8);
      mmCtx.restore();
    });
    // NPC（小点，限量绘制）
    mmCtx.fillStyle = 'rgba(120,200,150,0.8)';
    npcs.forEach((n, i) => {
      if (i > 90) return;
      mmCtx.beginPath();
      mmCtx.arc(mx(n.g.position.x), my(n.g.position.z), 1.4, 0, Math.PI * 2);
      mmCtx.fill();
    });
    // 玩家三角（朝向）
    const px = mx(playerState.pos.x), py = my(playerState.pos.z);
    const yaw = getYaw();
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const ang = Math.atan2(fx, -fz); // 三角默认朝上
    mmCtx.save();
    mmCtx.translate(px, py); mmCtx.rotate(ang);
    mmCtx.fillStyle = '#ffffff';
    mmCtx.strokeStyle = '#161a17'; mmCtx.lineWidth = 1;
    mmCtx.beginPath();
    mmCtx.moveTo(0, -6); mmCtx.lineTo(4.4, 5); mmCtx.lineTo(0, 2.6); mmCtx.lineTo(-4.4, 5);
    mmCtx.closePath(); mmCtx.fill(); mmCtx.stroke();
    mmCtx.restore();
    mmCtx.restore();
    // 外圈
    mmCtx.beginPath(); mmCtx.arc(cx, cy, R, 0, Math.PI * 2);
    mmCtx.strokeStyle = 'rgba(201,163,92,0.7)'; mmCtx.lineWidth = 2; mmCtx.stroke();
  }

  /* ---------------- 交互主逻辑 ---------------- */
  function findCurrent() {
    if (!hudVisible || dialog || introOpen) return null;
    let best = null, bd = Infinity;
    for (const it of interactables) {
      if (it.kind === 'talk' && it.npc) { it.x = it.npc.g.position.x; it.z = it.npc.g.position.z; }
      if (it.kind === 'poem' && (save.poems || []).includes(it.id)) continue; // 已收录诗签不再提示/交互
      const d = Math.hypot(playerState.pos.x - it.x, playerState.pos.z - it.z);
      if (d < it.radius && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  function interact() {
    if (!hudVisible) return;
    ensureAudio();
    if (elCodexPanel && elCodexPanel.classList.contains('show')) return; // 图鉴阅读时不触发场景交互
    if (dialog) { advanceDialog(); return; }
    if (introOpen) return;
    if (current && current.onInteract) current.onInteract();
  }

  /* ---------------- 输入 ---------------- */
  function startIntro() {
    introOpen = false; elIntro.style.display = 'none';
    save.introSeen = true; persist(save);
    ensureAudio();
    try { sfx.open(); } catch (_) {}
  }
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (introOpen && (k === 'e' || k === ' ' || k === 'enter')) { e.preventDefault(); startIntro(); return; }
    if (k === 'e' && hudVisible) { e.preventDefault(); interact(); }
    if (k === ' ' && dialog) { e.preventDefault(); advanceDialog(); }
    if (k === 'escape' && dialog) closeDialog();
  });
  elTouchInteract.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); interact(); });
  elDialog.addEventListener('click', () => advanceDialog());
  elSound.addEventListener('click', () => {
    save.muted = !save.muted; persist(save);
    elSound.textContent = save.muted ? '音效 关' : '音效 开';
    if (!save.muted) { ensureAudio(); sfx.click(); }
  });
  // #121a 记忆图鉴开关（按钮 / 关闭键 / 点遮罩 / Esc / 点揭示卡收起）
  elCodexBtn.addEventListener('click', () => { sfx.click(); openCodex(); });
  elCodexClose.addEventListener('click', closeCodex);
  elCodexPanel.addEventListener('click', (e) => { if (e.target === elCodexPanel) closeCodex(); });
  elMemory.addEventListener('click', hideMemoryCard);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && elCodexPanel.classList.contains('show')) closeCodex();
  });
  elHelp.addEventListener('click', () => {
    sfx.click();
    introOpen = true; elIntro.style.display = 'flex';
  });
  $('gp-intro-start').addEventListener('click', startIntro);
  elIntro.addEventListener('click', (e) => { if (e.target === elIntro) { introOpen = false; elIntro.style.display = 'none'; save.introSeen = true; persist(save); } });

  /* ---------------- 对外接口 ---------------- */
  function setWalkMode(on) {
    hudVisible = on;
    root.style.display = on ? 'block' : 'none';
    if (on) {
      refreshCounts();
      if (!save.introSeen) { introOpen = true; elIntro.style.display = 'flex'; }
      else { introOpen = false; elIntro.style.display = 'none'; }
      elSound.textContent = save.muted ? '音效 关' : '音效 开';
      drawMinimap();
    } else {
      closeDialog();
      introOpen = false;
      elIntro.style.display = 'none';
      elPrompt.style.display = 'none';
    }
  }
  function inputBlocked() { return !!(dialog || introOpen || (elCodexPanel && elCodexPanel.classList.contains('show'))); }
  function canSprint() { return stamina > 2 && !dialog && !introOpen; }

  let lastFrameNow = performance.now();
  function update(dt) {
    // 表现层计时用真实时间（上限 0.25s），避免低帧率下打字机/反馈被截断的帧 dt 拖慢
    const nowMs = performance.now();
    const realDt = Math.min(Math.max((nowMs - lastFrameNow) / 1000, 0), 0.25);
    lastFrameNow = nowMs;
    // 诗签悬浮旋转 + 光柱呼吸（任何模式都更新）
    const tNow = performance.now() / 1000;
    for (const pm of poemMeshes) {
      if (pm.collected) continue;
      pm.g.rotation.y += dt * 1.1;
      pm.g.position.y = pm.g.userData.baseY + Math.sin(tNow * 1.6 + pm.g.userData.phase) * 0.16;
      if (pm.g.userData.gem) { pm.g.userData.gem.rotation.y += dt * 2.4; pm.g.userData.gem.rotation.x += dt * 1.1; }
      if (pm.g.userData.beam) {
        // #96 距离淡入淡出：12m 内全亮，54m 外隐藏；总览/夜景不再有光柱森林
        const __dd = Math.hypot(pm.x - playerState.pos.x, pm.z - playerState.pos.z);
        const __near = THREE.MathUtils.clamp(1 - (__dd - 12) / 42, 0, 1);
        const __pulse = 0.5 + 0.5 * Math.sin(tNow * 2.2 + pm.g.userData.phase);
        pm.g.userData.beam.material.opacity = (0.03 + 0.05 * __pulse) * __near;
        pm.g.userData.beam.visible = __near > 0.02;
      }
    }
    if (!hudVisible) return;
    questPulse += dt;

    // 体力：依据玩家实际位移与奔跑键
    const dx = playerState.pos.x - lastPX, dz = playerState.pos.z - lastPZ;
    const dist = Math.hypot(dx, dz);
    const speed = dist / Math.max(dt, 1e-4);
    lastPX = playerState.pos.x; lastPZ = playerState.pos.z;
    const moving = speed > 0.6;
    const sprinting = moving && keys['shift'] && !playerState.prone && !playerState.crawl && stamina > 1;
    if (sprinting) stamina = Math.max(0, stamina - 22 * dt);
    else stamina = Math.min(100, stamina + 15 * dt);
    elStaminaFill.style.width = stamina + '%';
    elStaminaFill.style.background = stamina < 25 ? '#d9534f' : (sprinting ? '#e8b83a' : 'linear-gradient(90deg,#3f6b5d,#7fb09a)');
    elStamina.style.opacity = (sprinting || stamina < 99) ? '1' : '0.55';

    // 脚步（按累计步距触发）
    if (moving && !dialog && !introOpen) {
      stepAcc += dist;
      const stride = sprinting ? 1.25 : 1.7;
      if (stepAcc >= stride) { stepAcc = 0; sfx.step(sprinting); }
    }

    // 对话打字机（按真实时间推进，低帧率下速度不变）
    if (dialog) {
      dialog.timer += realDt;
      const line = dialog.lines[dialog.idx] || '';
      if (dialog.chars < line.length) {
        dialog.chars += realDt * 26; // 每秒约 26 字
        renderDialogLine();
        if (Math.floor(dialog.chars) % 3 === 0) sfx.talk();
      }
    }

    // 交互提示
    current = findCurrent();
    if (current) {
      elPrompt.style.display = 'flex';
      elPromptText.textContent = typeof current.label === 'function' ? current.label() : current.label;
    } else {
      elPrompt.style.display = 'none';
    }
    // 对话 / 引导期间隐藏触屏互动键，避免误触
    if (isTouch) elTouchInteract.style.visibility = (dialog || introOpen) ? 'hidden' : 'visible';

    // 罗盘 / 任务距离 / 小地图统一节流 ~12fps，降低每帧 DOM 与 canvas 开销
    mmTimer += dt;
    if (mmTimer > 0.08) {
      mmTimer = 0;
      updateCompass();
      updateQuestDist();
      drawMinimap();
    }
  }

  createPoemTokens();
  refreshCounts();
  elSound.textContent = save.muted ? '音效 关' : '音效 开';

  return {
    root,
    addCheckin, addNpc, addProp, addInteractable,
    setWalkMode, update, interact,
    inputBlocked, canSprint,
    playSfx,
    toast, floatText,
    get stamina() { return stamina; },
    get save() { return save; },
    get current() { return current; },
    get dialogOpen() { return !!dialog; },
    get talkingNpc() { return dialog ? dialog.npc : null; },
    drawMinimap,
    collectPoem, refreshPoemSpots,
    poemCount: () => (save.poems || []).length,
    poemSpots: () => poemMeshes.map((pm) => ({ id: pm.tok.sceneId, x: pm.x, z: pm.z, collected: pm.collected })),
    // #121a 园居记忆碎片 / 图鉴（checkin 供外部任务系统与验收探针复用）
    checkin: doCheckin,
    grantMemoryForScene,
    openCodex, closeCodex, renderCodex,
    memoryCount,
    memories: () => (save.memories || []).slice(),
    memoryFragments: () => MEMORY_FRAGMENTS.map((m) => ({ id: m.id, sceneId: m.sceneId, title: m.title, era: m.era, tag: m.tag })),
    codexOpen: () => !!(elCodexPanel && elCodexPanel.classList.contains('show')),
  };
}
