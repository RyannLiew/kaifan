/* ==========================================================================
   开饭 KAI FAN · app.js
   A zero-dependency food decision studio. All data stays in this browser.
   ========================================================================== */
(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  const catalog = Array.isArray(window.KAIFAN_CATALOG) ? window.KAIFAN_CATALOG : [];
  const AREA_LABEL = { chinese: "中式", asia: "亚洲", europe: "欧洲", mea: "中东与非洲", americas: "美洲", light: "轻食甜点" };
  const STORE_KEY = "kaifan:v2";
  const PAGE_SIZE = 12;
  const APP_URL = `${location.origin}${location.pathname.replace(/index\.html$/, "")}`;

  if (!catalog.length) {
    const main = $("#main");
    if (main) main.innerHTML = "<p style=\"padding:80px 24px;text-align:center\">菜单暂时走丢了，刷新页面再试一次。</p>";
    return;
  }

  /* ---------- Random helpers ---------- */
  function randomInt(n) {
    if (n <= 0) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const values = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / n) * n;
      do { window.crypto.getRandomValues(values); } while (values[0] >= limit);
      return values[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  const pick = (items) => items[randomInt(items.length)];
  function shuffled(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  const sample = (items, count, excludeIds = []) => {
    const excluded = new Set(excludeIds);
    return shuffled(items.filter((item) => !excluded.has(item.id))).slice(0, count);
  };
  const prefersReducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function dayKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  function dateParts(date = new Date()) {
    return { month: String(date.getMonth() + 1).padStart(2, "0"), day: String(date.getDate()).padStart(2, "0") };
  }

  /* ---------- Flavour heuristics (for playful filtering, not dietary advice) ---------- */
  const WARM_RE = /汤|粥|面|粉|米线|河粉|粿条|锅|煲|炖|煮|饺|馄饨|包子|烧麦|泡馍|焖|烩|蒸|汆|涮|热干|麻辣烫|羊肉粉/;
  const COLD_RE = /冷面|凉面|凉皮|凉粉|凉米线|凉拌|冰|生腌|刺身|寿司|沙拉|冻|冷汤|白切|白灼/;
  const FRESH_RE = /沙拉|酸奶|豆腐|清蒸|白切|白灼|时蔬|蔬菜|素|粥|水果|冷面|寿司|刺身|春卷|三明治|贝果|凉拌|凉米线|凉粉|凉皮|生腌|捞汁|汤/;
  const VEGETABLE_RE = /素|蔬菜|时蔬|时令|沙拉|豆腐|菌|菇|笋|藕|木耳|菜|瓜|茄|土豆|豆角|豆芽|藜麦|牛油果|地三鲜|包浆|洋芋|薯|玉米/;
  const HARDY_RE = /肉|鸡|鸭|鹅|牛|羊|猪|鱼|虾|蟹|海鲜|排骨|火腿|培根|香肠|腊|肚|腰|肝|肺|血|骨|蹄|兔|鹿|鸽|海参|鲍|螺|蚝|蚵|蛎|鱿|章鱼|牛蛙|田螺|大肠|狮子头|肉骨茶|盆菜|火锅|烤全|烤乳|烤羊|烤牛|烧烤/;
  const SEAFOOD_RE = /鱼|虾|蟹|贝|螺|蚝|蚵|蛎|鱿|章鱼|海参|鲍|蛤|蚌|海蜇|海鲜|海胆|鲈|鳜|鲭|鲅|鳝|鳗|鳕|鲱|沙丁鱼|金枪鱼|龙虾|龙利|鱼子/;
  const SPICY_RE = /辣|麻婆|口水|钵钵|剁椒|酸汤|毛血旺|水煮|烤鱼|麻辣|香锅|辣子田螺|泡椒|牛蛙|口味虾|冬阴|咖喱|打抛|泡菜|部队锅|辣炒|哈里萨|沙克舒卡|纳什维尔|辣椒蟹|湘西|红油|担担面|钟水饺|甜水面|藤椒|椒麻|鸭血|血旺/;
  const SWEET_RE = /提拉米苏|冰淇淋|蛋糕|布丁|双皮奶|焦糖|舒芙蕾|蛋挞|巴斯克|和果子|年糕|汤圆|芋圆|冰粉|糖油粑粑|甜醅|凤梨酥|奶黄包|马拉糕|驴打滚|艾窝窝|豌豆黄|定胜糕|雪衣豆沙|拔丝|糖水|冰沙|刨冰|奶茶|咖啡|拉西|酸奶|椰枣|巴克拉瓦|库纳法|炸香蕉|苹果派|可丽饼|铜锣烧|鲷鱼烧|伦教糕|熟梨糕|桂花糕|粘豆包|鲜花饼|炒鲜奶|仙人粄|反沙芋头|芋泥|清补凉|糯米糍|麻薯|麻糬|班戟|慕斯|奶昔|甜汤|甜点|甜品/;
  const STAPLE_RE = /饭|炒饭|烩饭|煲仔饭|抓饭|焖饭|盖饭|盖浇|丼|寿司|饭团|粽|年糕|米糕|粿|糍粑|粥|面|粉|米线|河粉|粿条|馄饨|水饺|饺子|包子|烧麦|锅贴|烧饼|煎饼|馍|披萨|意面|乌冬|荞麦|凉皮|粉丝|春卷|卷饼|塔可|三明治|贝果|吐司|法棍|馕|面包|华夫|锅巴|面窝|煎包|油条/;
  const NON_STAPLE_RE = /粉蒸肉|米粉肉|粉条/;
  const SOUP_RE = /汤|羹|粥|豆花|豆腐脑|糊|汆/;
  const ROLE_VEG_RE = /沙拉|蔬菜|时蔬|时令|豆腐|菌|菇|笋|藕|木耳|西兰花|包菜|白菜|菠菜|土豆|豆角|豆芽|茄子|苦瓜|丝瓜|冬瓜|番茄|地三鲜|包浆|凉拌|素|芦笋|青菜|菜心|芥蓝|生菜|莴笋|腐竹|豆皮|千张/;
  const ROLE_OVERRIDES = {
    "干炒牛河": "staple", "片儿川": "staple", "饵丝": "staple", "印度飞饼": "staple", "光饼": "staple",
    "三鲜豆皮": "staple", "豆汁焦圈": "staple", "佛卡夏": "staple", "鱼饭": "main", "清炖蟹粉狮子头": "main",
    "馕坑烤肉": "main", "土笋冻": "main", "辣炒年糕": "main", "酸奶黄瓜酱": "main", "江津米花糖": "sweet",
    "冻米糖": "sweet", "艾米果": "sweet", "欢喜坨": "sweet", "鸡屎藤粑仔": "sweet", "乳扇": "sweet",
    "米酒": "sweet", "香蕉糯米": "sweet", "湘西外婆菜": "main", "普罗旺斯炖菜": "veg", "素食卷饼": "staple",
  };
  const SPICY_REGIONS = new Set(["川菜", "川渝江湖菜", "湘菜", "贵州菜"]);
  const PREMIUM_RE = /佛跳墙|海参|鲍|鱼生|和牛|神户|鹅肝|松露|龙虾|鱼子|烤鸭|羊排|烤全羊|烤乳猪|海鲜饭|海鲜汤|海鲜锅|牛排|鹿肉|鳜鱼|大黄鱼|酸橘汁腌鱼|金枪鱼|生腌|烤乳|火腿/;
  const SIMPLE_RE = /面|米粉|米线|河粉|粿条|馄饨|饺子|包子|烧麦|煎饼|锅贴|凉皮|肉夹馍|泡馍|汉堡|贝果|三明治|披萨|粥|豆花|饭团|油条|凉粉|酸辣粉|拉面|热干面|炸酱面|拌面|汤面|小吃|炒饭|盖饭|盖浇|丼|肉夹馍|烤冷面|煎包|面窝|土豆|红薯/;
  const SHARE_RE = /火锅|烤鱼|烤肉|烧烤|烤全|烤乳猪|盆菜|一品锅|大盘鸡|手抓|拼盘|烤鸭|香锅|烤羊|烤猪|烤牛|酸菜鱼|水煮鱼|剁椒鱼头|鸡公煲|花胶鸡|椰子鸡/;
  const ANIMAL_TEXT_RE = /肉|鸡|鸭|鹅|牛|羊|猪|鱼|虾|蟹|贝|海参|鲍|螺|蚝|蚵|蛎|鱿|章鱼|牛蛙|火腿|培根|香肠|腊|肠|肚|腰|肝|肺|血|骨|排骨|蹄|兔|鹿|鸽|三文鱼|鲈|鳜|鲭|鲅|鳝|鳗|鳕|鲱|沙丁鱼|金枪鱼|龙虾|海鲜/;

  const isSpicy = (dish) => SPICY_REGIONS.has(dish.region) || SPICY_RE.test(dish.name);
  const isSeafood = (dish) => SEAFOOD_RE.test(dish.name.replace(/鱼香肉丝/g, "鱼香"));
  const isWarm = (dish) => WARM_RE.test(dish.name) && !COLD_RE.test(dish.name);
  const isVegFriendly = (dish) => {
    if (dish.region !== "素食与斋菜" && dish.kind !== "light") return false;
    const n = dish.name.replace(/牛油果/g, "").replace(/素鸭|素烧鹅/g, "素").replace(/鸡豆/g, "豆").replace(/鸡屎藤/g, "藤");
    return !ANIMAL_TEXT_RE.test(n);
  };
  const isRiceStyle = (dish) => /饭|炒饭|烩饭|煲仔饭|抓饭|焖饭|盖饭|盖浇|丼|寿司|饭团|粽|年糕|米糕|粿|糍粑|糍|粥|糯米|糯米鸡|锅巴|粉蒸肉|米粉肉/.test(dish.name);
  const isNoodleStyle = (dish) => /面|粉|米线|河粉|粿条|馄饨|水饺|饺子|包子|烧麦|锅贴|烧饼|煎饼|馍|披萨|意面|乌冬|荞麦|凉皮|粉丝|春卷|卷饼|塔可|三明治|贝果|吐司|法棍|馕|面包|华夫|油条/.test(dish.name);

  function tasteTags(dish) {
    const tags = [];
    if (isSpicy(dish)) tags.push("香辣");
    if (isSeafood(dish)) tags.push("鲜味");
    if (dish.kind === "light") tags.push("轻盈");
    else if (isWarm(dish)) tags.push("热乎");
    if (SWEET_RE.test(dish.name)) tags.push("甜口");
    if (HARDY_RE.test(dish.name)) tags.push("扎实");
    if (!tags.length) tags.push("地方风味");
    return Array.from(new Set(tags)).slice(0, 3);
  }

  function roleOf(dish) {
    if (ROLE_OVERRIDES[dish.name]) return ROLE_OVERRIDES[dish.name];
    if (SWEET_RE.test(dish.name)) return "sweet";
    if (NON_STAPLE_RE.test(dish.name)) return "main";
    if (SOUP_RE.test(dish.name)) return "soup";
    if (STAPLE_RE.test(dish.name)) return "staple";
    if (HARDY_RE.test(dish.name)) return "main";
    if (ROLE_VEG_RE.test(dish.name)) return "veg";
    return "main";
  }
  function tierOf(dish) {
    if (PREMIUM_RE.test(dish.name)) return 3;
    if (SIMPLE_RE.test(dish.name)) return 1;
    return 2;
  }

  const MENU = [];
  for (const region of catalog) {
    for (const name of region.dishes) {
      MENU.push({ id: MENU.length, name, region: region.region, icon: region.icon, kind: region.kind, area: region.area || "light" });
    }
  }
  /* Mix areas and regions so the first page feels like a world menu, not one province. */
  const AREA_SEQUENCE = ["chinese", "asia", "europe", "mea", "americas", "light"];
  const regionsByArea = new Map(AREA_SEQUENCE.map((area) => [area, []]));
  for (const region of catalog) {
    if (!regionsByArea.has(region.area)) regionsByArea.set(region.area, []);
    regionsByArea.get(region.area).push(region);
  }
  const interleavedRegions = [];
  const longestArea = Math.max(...Array.from(regionsByArea.values()).map((list) => list.length));
  for (let i = 0; i < longestArea; i += 1) {
    for (const area of regionsByArea.keys()) {
      const region = regionsByArea.get(area)[i];
      if (region) interleavedRegions.push(region);
    }
  }
  const discoveryRank = new Map();
  let discoveryCounter = 0;
  for (let round = 0; round < 12; round += 1) {
    for (const region of interleavedRegions) {
      const dishName = region.dishes[round];
      if (!dishName) continue;
      const dish = MENU.find((item) => item.region === region.region && item.name === dishName);
      if (dish) discoveryRank.set(dish.id, discoveryCounter++);
    }
  }
  const DISCOVERY = MENU.slice().sort((a, b) => discoveryRank.get(a.id) - discoveryRank.get(b.id));
  for (const dish of MENU) {
    dish.tags = tasteTags(dish);
    dish.search = [dish.name, dish.region, AREA_LABEL[dish.area] || "", dish.tags.join(" ")].join(" ").toLowerCase();
  }
  const validId = (id) => Number.isInteger(id) && id >= 0 && id < MENU.length;

  /* ---------- Local-only state ---------- */
  const saved = { wishlist: [], accepted: null };
  function loadSaved() {
    try {
      const raw = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
      if (raw && Array.isArray(raw.wishlist)) {
        saved.wishlist = Array.from(new Set(raw.wishlist.map(Number).filter(validId)));
      }
      if (raw && raw.accepted && validId(Number(raw.accepted.id))) {
        saved.accepted = { id: Number(raw.accepted.id), date: String(raw.accepted.date || "") };
      }
    } catch (_) { /* storage can be disabled; in-memory state still works */ }
  }
  function persist() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(saved)); } catch (_) { /* no-op */ }
  }
  function acceptedDish() {
    if (!saved.accepted || saved.accepted.date !== dayKey()) return null;
    return MENU.find((dish) => dish.id === saved.accepted.id) || null;
  }

  /* ---------- DOM helpers ---------- */
  const docEl = document.documentElement;
  const header = $(".site-header");
  const decider = $("#decider");
  const deciderBody = $("#deciderBody");
  const deciderTitle = $("#deciderTitle");
  const deciderSub = $("#deciderSub");
  const deciderKicker = $("#deciderKicker");
  const dishDialog = $("#dishDialog");
  const wishlistDialog = $("#wishlistDialog");
  const wishlistBody = $("#wishlistBody");
  const toastEl = $("#toast");
  const announcer = document.createElement("div");
  announcer.className = "sr-only";
  announcer.setAttribute("aria-live", "polite");
  document.body.appendChild(announcer);

  let toastTimer = null;
  let detailDish = null;
  let heroDish = null;

  function toast(message) {
    const topDialog = Array.from(document.querySelectorAll("dialog[open]")).pop();
    const host = topDialog || document.body;
    if (toastEl.parentElement !== host) host.appendChild(toastEl);
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("is-visible"), 2900);
  }
  function announce(message) {
    announcer.textContent = "";
    window.setTimeout(() => { announcer.textContent = message; }, 30);
  }
  function syncModalState() {
    const anyOpen = Boolean(document.querySelector("dialog[open]"));
    docEl.classList.toggle("modal-open", anyOpen);
    if (!anyOpen && toastEl.parentElement !== document.body) document.body.appendChild(toastEl);
  }
  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
    docEl.classList.add("modal-open");
  }
  function closeDialog(dialog) { if (dialog.open) dialog.close(); }
  function closeMobileNav() {
    const nav = $("#mobileNav");
    const toggle = $("#menuToggle");
    if (!nav || !toggle) return;
    nav.hidden = true;
    toggle.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "打开导航菜单");
  }

  /* ---------- Hero / daily dish ---------- */
  const heroPreview = { todayCard: $("#todayCard"), todayIcon: $("#todayIcon"), todayRegion: $("#todayRegion"), todayName: $("#todayName"), todayLabel: $("#todayLabel"), todayDate: $("#todayDate"), acceptToday: $("#acceptToday") };

  function paintHero() {
    if (!heroDish) return;
    const accepted = acceptedDish();
    const isAccepted = Boolean(accepted && accepted.id === heroDish.id);
    heroPreview.todayCard.classList.toggle("is-accepted", isAccepted);
    heroPreview.todayIcon.textContent = heroDish.icon;
    heroPreview.todayRegion.textContent = heroDish.region;
    heroPreview.todayName.textContent = heroDish.name;
    heroPreview.todayLabel.textContent = isAccepted ? "今日已定" : "今日推荐";
    heroPreview.todayDate.textContent = `${dateParts().month} · ${dateParts().day}`;
    heroPreview.acceptToday.disabled = isAccepted;
    heroPreview.acceptToday.innerHTML = isAccepted ? "已定 ✓" : `就吃它 ${icon("arrow")}`;
    heroPreview.todayCard.setAttribute("aria-label", `${isAccepted ? "今日已定" : "今日推荐"}：${heroDish.name}，${heroDish.region}`);
  }
  function chooseInitialHeroDish() {
    const accepted = acceptedDish();
    if (accepted) return accepted;
    const key = dayKey();
    let hash = 2166136261;
    for (let i = 0; i < key.length; i += 1) { hash ^= key.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return MENU[Math.abs(hash) % MENU.length];
  }
  function shuffleHero() {
    if (!heroDish) return;
    heroDish = pick(MENU.filter((dish) => dish.id !== heroDish.id));
    if (saved.accepted) { saved.accepted = null; persist(); refreshAcceptButtons(); }
    paintHero();
    announce(`换成了${heroDish.name}，来自${heroDish.region}。`);
  }
  function refreshAcceptButtons(root = document) {
    $$("[data-accept-dish]", root).forEach((button) => {
      const dish = MENU[Number(button.dataset.acceptDish)];
      if (!dish) return;
      const done = Boolean(acceptedDish() && saved.accepted.id === dish.id);
      button.disabled = done;
      button.innerHTML = done ? "已定 ✓" : `就吃它 ${icon("arrow")}`;
    });
  }
  function acceptDish(dishOrId) {
    const dish = typeof dishOrId === "number" ? MENU[dishOrId] : dishOrId;
    if (!dish || !validId(dish.id)) return;
    saved.accepted = { id: dish.id, date: dayKey() };
    heroDish = dish;
    persist();
    paintHero();
    refreshAcceptButtons();
    toast(`好，今天就吃「${dish.name}」！`);
    announce(`已决定今天吃${dish.name}。`);
  }

  /* ---------- Wishlist + dish detail ---------- */
  function updateWishUI() {
    const count = saved.wishlist.length;
    const wishButton = $("#openWishlist");
    const countEl = $("#wishCount");
    if (countEl) countEl.textContent = String(count);
    if (wishButton) {
      wishButton.classList.toggle("has-items", count > 0);
      wishButton.setAttribute("aria-label", `想吃 ${count}，打开我的想吃清单`);
    }
    $$("[data-save]").forEach((button) => {
      const id = Number(button.dataset.save);
      const on = saved.wishlist.includes(id);
      button.setAttribute("aria-pressed", String(on));
      if (button.id === "dishSaveToggle") {
        const label = button.querySelector("span");
        if (label) label.textContent = on ? "已加入想吃" : "加入想吃";
        button.setAttribute("aria-label", on ? "从想吃清单移除这道菜" : "把这道菜加入想吃清单");
      } else {
        const dish = MENU[id];
        if (dish) button.setAttribute("aria-label", on ? `从想吃清单移除${dish.name}` : `把${dish.name}加入想吃清单`);
      }
    });
    if (wishlistDialog.open) renderWishlist();
  }
  function toggleWish(id) {
    if (!validId(id)) return;
    const index = saved.wishlist.indexOf(id);
    const adding = index < 0;
    if (adding) saved.wishlist.push(id); else saved.wishlist.splice(index, 1);
    persist();
    updateWishUI();
    const dish = MENU[id];
    toast(adding ? `已收藏「${dish.name}」，随时回来看看。` : `已从想吃清单移除「${dish.name}」。`);
  }
  function renderWishlist() {
    const items = saved.wishlist.map((id) => MENU[id]).filter(Boolean).reverse();
    if (!items.length) {
      wishlistBody.innerHTML = `<div class="wish-empty"><span class="empty-mark" aria-hidden="true">空</span><h3>还没有想吃的？</h3><p>在菜单里看到心动的菜，点一下小爱心，它就会住到这里。只存在这台设备上。</p><button class="btn btn-primary btn-small" type="button" data-wish-browse>去菜单逛逛 ${icon("arrow")}</button></div>`;
      return;
    }
    wishlistBody.innerHTML = `<ul class="wish-list">${items.map((dish) => `<li class="wish-item"><button class="wish-open" type="button" data-wish-open="${dish.id}"><span class="wish-icon" aria-hidden="true">${dish.icon}</span><span class="wish-text"><strong>${dish.name}</strong><small>${dish.region}</small></span></button><button class="wish-remove" type="button" data-wish-remove="${dish.id}" aria-label="从想吃清单移除${dish.name}">移除</button></li>`).join("")}</ul><p class="wishlist-foot">点菜名看详情，点「移除」就把它放下。清单只保存在这台设备上。</p>`;
  }
  function openWishlist() {
    renderWishlist();
    openDialog(wishlistDialog);
  }
  function dishBlurb(dish) {
    const tags = dish.tags.length ? dish.tags : ["地方风味"];
    const hints = {
      "香辣": "想让味蕾热闹一下的时候，就把它端上桌。",
      "鲜味": "今天想尝口鲜，选它不容易出错。",
      "热乎": "想让胃先暖起来，这一道很合适。",
      "甜口": "留给饭后或下午茶，给今天添一点甜。",
      "轻盈": "想吃得轻松一点，也有滋有味。",
      "扎实": "今天辛苦了，值得吃顿扎实的。",
      "地方风味": "想换个地方吃饭，从这一口开始。",
    };
    const lead = tags.length > 1 ? `带着「${tags.slice(0, 2).join("」和「")}」的气质` : `带着「${tags[0]}」的气质`;
    return `来自${dish.region}的${dish.name}，${lead}。${hints[tags[0]] || hints["地方风味"]}`;
  }
  function openDish(id) {
    if (!validId(id)) return;
    detailDish = MENU[id];
    if (wishlistDialog.open) wishlistDialog.close();
    const tags = detailDish.tags.length ? detailDish.tags : ["地方风味"];
    $("#dishDetailIcon").textContent = detailDish.icon;
    $("#dishDetailRegion").textContent = `${detailDish.region} · ${AREA_LABEL[detailDish.area] || ""}`;
    $("#dishDialogTitle").textContent = detailDish.name;
    $("#dishDetailText").textContent = dishBlurb(detailDish);
    $("#dishDetailTags").innerHTML = tags.map((tag) => `<span class="tag"># ${tag}</span>`).join("");
    const accept = $("#dishAccept");
    const save = $("#dishSaveToggle");
    accept.dataset.acceptDish = String(detailDish.id);
    save.dataset.save = String(detailDish.id);
    updateWishUI();
    refreshAcceptButtons(dishDialog);
    openDialog(dishDialog);
  }

  /* ---------- Menu explorer ---------- */
  const menuState = { area: "all", query: "", shown: PAGE_SIZE, filtered: [] };
  const menuSearch = $("#menuSearch");
  const menuGrid = $("#menuGrid");
  const menuEmpty = $("#menuEmpty");
  const menuSummary = $("#menuSummary");
  const menuMore = $("#menuMore");
  const menuMoreWrap = document.querySelector(".menu-more");

  function filterMenu() {
    const terms = menuState.query.toLowerCase().split(/\s+/).filter(Boolean);
    return DISCOVERY.filter((dish) => {
      if (menuState.area !== "all" && dish.area !== menuState.area) return false;
      return terms.every((term) => dish.search.includes(term));
    });
  }
  function dishCardHTML(dish) {
    const on = saved.wishlist.includes(dish.id);
    return `<article class="dish-card">
      <button class="dish-main" type="button" data-dish="${dish.id}">
        <span class="dish-top"><span class="dish-id">#${String(dish.id + 1).padStart(3, "0")}</span><span class="dish-area">${AREA_LABEL[dish.area] || ""}</span></span>
        <span class="dish-icon" aria-hidden="true">${dish.icon}</span>
        <span class="dish-name">${dish.name}</span>
        <span class="dish-region">${dish.region}</span>
        <span class="dish-open" aria-hidden="true">${icon("ne")}</span>
      </button>
      <button class="dish-save" type="button" data-save="${dish.id}" aria-pressed="${on}" aria-label="${on ? `从想吃清单移除${dish.name}` : `把${dish.name}加入想吃清单`}">${icon("heart")}</button>
    </article>`;
  }
  function syncFilterChips() {
    $$("#filterChips .filter-chip").forEach((chip) => {
      const on = chip.dataset.area === menuState.area;
      chip.classList.toggle("is-active", on);
      chip.setAttribute("aria-pressed", String(on));
    });
  }
  function renderMenu(reset = true) {
    if (reset) menuState.shown = PAGE_SIZE;
    menuState.filtered = filterMenu();
    const total = menuState.filtered.length;
    menuState.shown = Math.min(menuState.shown, total);
    const visible = menuState.filtered.slice(0, menuState.shown);
    menuGrid.innerHTML = visible.map(dishCardHTML).join("");
    menuEmpty.hidden = total !== 0;
    menuGrid.hidden = total === 0;

    let summary;
    if (menuState.query) {
      summary = `“${menuState.query}” · 找到 ${total} 道`;
      if (menuState.area !== "all") summary += ` · ${AREA_LABEL[menuState.area]}`;
    } else if (menuState.area !== "all") {
      summary = `${AREA_LABEL[menuState.area]} · ${total} 道`;
    } else {
      summary = `共 ${total} 道 · ${catalog.length} 个风味`;
    }
    if (total > 0) summary += ` · 已显示 ${visible.length} 道`;
    menuSummary.textContent = summary;

    const remaining = total - visible.length;
    if (remaining > 0) {
      menuMore.hidden = false;
      $("#menuMoreCount").textContent = `${Math.min(PAGE_SIZE, remaining)} 道`;
      if (menuMoreWrap) menuMoreWrap.querySelector("p").innerHTML = `剩下 <span id="menuLeft">${remaining}</span> 道，慢慢来。`;
    } else {
      menuMore.hidden = true;
      if (menuMoreWrap) menuMoreWrap.querySelector("p").textContent = total ? `已翻到底，共 ${total} 道。` : "没有可翻的菜了。";
    }
  }
  function bindMenu() {
    let composing = false;
    menuSearch.addEventListener("compositionstart", () => { composing = true; });
    menuSearch.addEventListener("compositionend", () => { composing = false; menuState.query = menuSearch.value.trim(); renderMenu(); });
    menuSearch.addEventListener("input", () => { if (composing) return; menuState.query = menuSearch.value.trim(); renderMenu(); });
    menuSearch.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menuSearch.value) { event.preventDefault(); menuSearch.value = ""; menuState.query = ""; renderMenu(); }
    });
    $("#filterChips").addEventListener("click", (event) => {
      const chip = event.target.closest(".filter-chip");
      if (!chip) return;
      menuState.area = chip.dataset.area;
      syncFilterChips();
      renderMenu();
    });
    $$("[data-suggest]").forEach((button) => button.addEventListener("click", () => {
      menuSearch.value = button.dataset.suggest;
      menuState.query = button.dataset.suggest;
      menuState.area = "all";
      syncFilterChips();
      renderMenu();
      menuSearch.focus();
    }));
    $("#menuMore").addEventListener("click", () => { menuState.shown += PAGE_SIZE; renderMenu(false); });
    $("#emptyReset").addEventListener("click", () => {
      menuSearch.value = ""; menuState.query = ""; menuState.area = "all"; syncFilterChips(); renderMenu(); menuSearch.focus();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      const active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || active.isContentEditable)) return;
      event.preventDefault();
      menuSearch.focus();
      menuSearch.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    });
  }

  /* ---------- Header, dialogs, shared global click handling ---------- */
  function bindChrome() {
    const toggle = $("#menuToggle");
    const mobileNav = $("#mobileNav");
    toggle.addEventListener("click", () => {
      const opening = mobileNav.hidden;
      mobileNav.hidden = !opening;
      toggle.classList.toggle("is-open", opening);
      toggle.setAttribute("aria-expanded", String(opening));
      toggle.setAttribute("aria-label", opening ? "关闭导航菜单" : "打开导航菜单");
    });
    document.addEventListener("click", (event) => {
      if (!mobileNav.hidden && !event.target.closest("#mobileNav") && !event.target.closest("#menuToggle")) closeMobileNav();
      if (event.target.closest(".mobile-nav a")) closeMobileNav();
    });
    window.addEventListener("resize", () => { if (window.innerWidth > 1080 && !mobileNav.hidden) closeMobileNav(); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !mobileNav.hidden) closeMobileNav(); });
    window.addEventListener("scroll", () => header.classList.toggle("is-scrolled", window.scrollY > 8), { passive: true });
    header.classList.toggle("is-scrolled", window.scrollY > 8);

    $("#openWishlist").addEventListener("click", openWishlist);
    $("#wishlistClose").addEventListener("click", () => closeDialog(wishlistDialog));
    $("#deciderClose").addEventListener("click", () => closeDialog(decider));
    $$("[data-close-dish]").forEach((button) => button.addEventListener("click", () => closeDialog(dishDialog)));
    $("#shuffleToday").addEventListener("click", shuffleHero);
    $("#acceptToday").addEventListener("click", () => { if (heroDish) acceptDish(heroDish); });
    $("#heroCombo").addEventListener("click", () => showTool("combo"));

    [decider, dishDialog, wishlistDialog].forEach((dialog) => {
      dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener("close", syncModalState);
    });

    document.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.matches("[data-open-quick]")) { closeMobileNav(); showTool("quick"); return; }
      if (button.matches("#headerQuick")) { showTool("quick"); return; }
      if (button.matches("button[data-tool]")) { showTool(button.dataset.tool); return; }
      if (button.matches("[data-accept-dish]")) {
        if (!button.disabled) acceptDish(Number(button.dataset.acceptDish));
        return;
      }
      if (button.matches("[data-save]")) { toggleWish(Number(button.dataset.save)); return; }
      if (button.matches("[data-dish]")) { openDish(Number(button.dataset.dish)); return; }
      if (button.matches("[data-wish-open]")) { openDish(Number(button.dataset.wishOpen)); return; }
      if (button.matches("[data-wish-remove]")) {
        const id = Number(button.dataset.wishRemove); toggleWish(id);
        window.setTimeout(() => { const focusTarget = $("#wishlistClose"); if (wishlistDialog.open && (!document.activeElement || !wishlistDialog.contains(document.activeElement))) { if (focusTarget) focusTarget.focus(); } }, 0);
        return;
      }
      if (button.matches("[data-wish-browse]")) {
        closeDialog(wishlistDialog);
        $("#menu").scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
        return;
      }
    });
  }

  /* ======================================================================
     Tool runtime
     ====================================================================== */
  const toolTimers = { timeouts: new Set(), intervals: new Set() };
  function later(fn, ms) {
    const id = window.setTimeout(() => { toolTimers.timeouts.delete(id); fn(); }, ms);
    toolTimers.timeouts.add(id);
    return id;
  }
  function every(fn, ms) {
    const id = window.setInterval(fn, ms);
    toolTimers.intervals.add(id);
    return id;
  }
  function stopInterval(id) { window.clearInterval(id); toolTimers.intervals.delete(id); }
  function clearToolTimers() {
    toolTimers.timeouts.forEach((id) => window.clearTimeout(id));
    toolTimers.timeouts.clear();
    toolTimers.intervals.forEach((id) => window.clearInterval(id));
    toolTimers.intervals.clear();
  }
  function scrollResultIntoView(element) {
    if (!element) return;
    window.setTimeout(() => {
      try { element.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" }); } catch (_) { /* older browsers */ }
    }, 30);
  }
  function acceptButtonMarkup(dish, className = "btn btn-primary btn-small") {
    const done = Boolean(acceptedDish() && saved.accepted.id === dish.id);
    return `<button class="${className}" type="button" data-accept-dish="${dish.id}" ${done ? "disabled" : ""}>${done ? "已定 ✓" : "就吃它 " + icon("arrow")}</button>`;
  }
  function resultCard(dish, options = {}) {
    const done = Boolean(acceptedDish() && saved.accepted.id === dish.id);
    const againLabel = options.againLabel || "再来一次";
    return `<div class="result-box${options.tone ? " tone-" + options.tone : ""}" role="status">
      <div class="result-main">
        <span class="result-icon" aria-hidden="true">${dish.icon}</span>
        <div class="result-copy">
          <span class="result-kicker">${options.kicker || "开饭替你选好了"}</span>
          <strong class="result-name">${dish.name}</strong>
          <span class="result-origin">${dish.region}${options.note ? " · " + options.note : ""}</span>
        </div>
      </div>
      ${options.extra || ""}
      <div class="result-actions">
        <button class="btn btn-primary btn-small" type="button" data-accept-dish="${dish.id}" ${done ? "disabled" : ""}>${done ? "已定 ✓" : "就吃它 " + icon("arrow")}</button>
        ${options.showAgain === false ? "" : `<button class="btn btn-outline btn-small" type="button" data-again>${againLabel}</button>`}
      </div>
    </div>`;
  }
  function bindAgain(root, handler) {
    const button = root.querySelector("[data-again]");
    if (button) button.addEventListener("click", handler);
  }

  /* ---------- 01 · Quick decider ---------- */
  const QUICK_MOODS = [["any", "都行，听你的"], ["warm", "热乎的"], ["spicy", "香辣过瘾"], ["fresh", "清爽一点"], ["world", "来点异国"]];
  const QUICK_STYLES = [["any", "不限"], ["rice", "米饭"], ["noodle", "面食"], ["meat", "大口吃肉"], ["veg", "多吃点菜"]];
  const quickState = { mood: "any", style: "any", rolling: false };

  function quickMoodFilter(key) {
    if (key === "warm") return (dish) => isWarm(dish);
    if (key === "spicy") return (dish) => isSpicy(dish);
    if (key === "fresh") return (dish) => dish.kind === "light" || FRESH_RE.test(dish.name);
    if (key === "world") return (dish) => dish.kind === "world";
    return () => true;
  }
  function quickStyleFilter(key) {
    if (key === "rice") return (dish) => isRiceStyle(dish);
    if (key === "noodle") return (dish) => isNoodleStyle(dish);
    if (key === "meat") return (dish) => HARDY_RE.test(dish.name);
    if (key === "veg") return (dish) => dish.region === "素食与斋菜" || (VEGETABLE_RE.test(dish.name) && !HARDY_RE.test(dish.name));
    return () => true;
  }
  function quickPool() {
    let pool = MENU.filter(quickMoodFilter(quickState.mood));
    let relaxed = false;
    if (quickState.style !== "any") {
      const narrowed = pool.filter(quickStyleFilter(quickState.style));
      if (narrowed.length) pool = narrowed; else relaxed = true;
    }
    if (!pool.length) { pool = MENU; relaxed = true; }
    return { pool, relaxed };
  }
  function syncQuickChips() {
    $$("[data-quick-mood]", deciderBody).forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.quickMood === quickState.mood)));
    $$("[data-quick-style]", deciderBody).forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.quickStyle === quickState.style)));
  }
  function renderQuick() {
    quickState.rolling = false;
    const moodChips = QUICK_MOODS.map(([key, label]) => `<button class="chip" type="button" data-quick-mood="${key}" aria-pressed="${key === quickState.mood}">${label}</button>`).join("");
    const styleChips = QUICK_STYLES.map(([key, label]) => `<button class="chip" type="button" data-quick-style="${key}" aria-pressed="${key === quickState.style}">${label}</button>`).join("");
    deciderBody.innerHTML = `<div class="quick-tool">
      <div class="quick-block">
        <p class="quick-label"><b>1</b> 此刻更想吃……</p>
        <div class="chip-row" role="group" aria-label="此刻想吃的口味">${moodChips}</div>
      </div>
      <div class="quick-block">
        <p class="quick-label"><b>2</b> 有没有特别想吃的主食？</p>
        <div class="chip-row" role="group" aria-label="主食偏好">${styleChips}</div>
      </div>
      <button class="btn btn-primary btn-large btn-block" id="quickGo" type="button" data-autofocus>交给开饭 ${icon("arrow")}</button>
      <p class="quick-hint">没想法也没关系，「都行」就是最好的答案。</p>
      <div class="quick-output" id="quickOutput" aria-live="polite"></div>
    </div>`;
    const handleChip = (event) => {
      const button = event.target.closest("[data-quick-mood], [data-quick-style]");
      if (!button || quickState.rolling) return;
      if (button.dataset.quickMood) quickState.mood = button.dataset.quickMood;
      if (button.dataset.quickStyle) quickState.style = button.dataset.quickStyle;
      syncQuickChips();
      const output = $("#quickOutput");
      if (output) output.innerHTML = "";
    };
    deciderBody.querySelector(".quick-tool").addEventListener("click", handleChip);
    $("#quickGo").addEventListener("click", decideQuick);
  }
  function decideQuick() {
    if (quickState.rolling) return;
    const go = $("#quickGo");
    const output = $("#quickOutput");
    if (!go || !output) return;
    quickState.rolling = true;
    go.disabled = true;
    $$(".chip", deciderBody).forEach((chip) => { chip.disabled = true; });
    const { pool, relaxed } = quickPool();
    const rollNames = shuffled(pool);
    let rollIndex = 0;
    output.innerHTML = `<div class="quick-slot is-rolling" role="status"><small>开饭正在翻菜单</small><strong id="quickRollingName">…</strong></div>`;
    const rollingName = $("#quickRollingName");
    if (rollingName) rollingName.textContent = rollNames[0].name;
    const intervalId = every(() => {
      const target = $("#quickRollingName");
      if (!target) { stopInterval(intervalId); return; }
      rollIndex += 1;
      target.textContent = rollNames[rollIndex % rollNames.length].name;
    }, 70);
    later(() => {
      stopInterval(intervalId);
      quickState.rolling = false;
      if (!output.isConnected) return;
      go.disabled = false;
      $$(".chip", deciderBody).forEach((chip) => { chip.disabled = false; });
      const chosen = pick(pool);
      output.innerHTML = resultCard(chosen, { kicker: relaxed ? "这个组合有点刁钻，开饭悄悄放宽了一点" : "开饭替你选好了", tone: "yellow", againLabel: "再选一次" });
      bindAgain(output, decideQuick);
      scrollResultIntoView(output.querySelector(".result-box"));
    }, prefersReducedMotion() ? 180 : 720);
  }

  /* ---------- 02 · Lucky wheel ---------- */
  const WHEEL_COLORS = ["#E8B748", "#FFFBF2", "#607553", "#F0CDC0", "#366C87", "#FFFBF2"];
  const WHEEL_TEXT = ["#1F1D18", "#1F1D18", "#FFFBF2", "#1F1D18", "#FFFBF2", "#1F1D18"];
  const wheelState = { items: [], rotation: 0, spinning: false };
  function wheelSvg(items) {
    const cx = 180; const cy = 180; const r = 162;
    let markup = "";
    items.forEach((dish, index) => {
      const a0 = (-120 + index * 60) * Math.PI / 180;
      const a1 = (-60 + index * 60) * Math.PI / 180;
      const x0 = (cx + r * Math.cos(a0)).toFixed(2);
      const y0 = (cy + r * Math.sin(a0)).toFixed(2);
      const x1 = (cx + r * Math.cos(a1)).toFixed(2);
      const y1 = (cy + r * Math.sin(a1)).toFixed(2);
      const label = dish.name.length > 5 ? dish.name.slice(0, 5) + "…" : dish.name;
      markup += `<path d="M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}Z" fill="${WHEEL_COLORS[index]}" stroke="#1F1D18" stroke-width="3"/>`;
      markup += `<g transform="rotate(${index * 60} ${cx} ${cy})"><text x="${cx}" y="71" text-anchor="middle" font-size="14" font-weight="800" fill="${WHEEL_TEXT[index]}" font-family="Georgia, serif">${label}</text></g>`;
    });
    markup += `<circle cx="180" cy="180" r="162" fill="none" stroke="#1F1D18" stroke-width="4"/>`;
    return `<svg class="wheel-disc" id="wheelDisc" viewBox="0 0 360 360" role="img" aria-label="转盘候选：${items.map((dish) => dish.name).join("、")}">${markup}</svg>`;
  }
  function initWheel() {
    wheelState.items = sample(MENU, 6);
    wheelState.rotation = 0;
    wheelState.spinning = false;
    renderWheel();
  }
  function renderWheel() {
    const items = wheelState.items;
    const legend = items.map((dish, index) => `<li><b>${index + 1}</b><span class="wheel-swatch" style="background:${WHEEL_COLORS[index]}"></span><span>${dish.name}</span></li>`).join("");
    deciderBody.innerHTML = `<div class="wheel-tool">
      <div class="wheel-stage">
        <span class="wheel-pointer" aria-hidden="true"></span>
        ${wheelSvg(items)}
        <span class="wheel-hub" aria-hidden="true">转</span>
      </div>
      <div class="wheel-side">
        <ol class="wheel-legend">${legend}</ol>
        <div class="stage-actions">
          <button class="btn btn-outline" type="button" id="wheelShuffle">换一批</button>
          <button class="btn btn-primary" type="button" id="wheelSpin" data-autofocus>转一下 ${icon("arrow")}</button>
        </div>
      </div>
      <div class="wheel-result" id="wheelResult"></div>
    </div>`;
    $("#wheelShuffle").addEventListener("click", () => {
      if (wheelState.spinning) return;
      initWheel();
      window.requestAnimationFrame(() => { const next = $("#wheelSpin"); if (next) next.focus({ preventScroll: true }); });
    });
    $("#wheelSpin").addEventListener("click", spinWheel);
  }
  function spinWheel() {
    if (wheelState.spinning) return;
    wheelState.spinning = true;
    const items = wheelState.items;
    const index = randomInt(items.length);
    const spinButton = $("#wheelSpin");
    const shuffleButton = $("#wheelShuffle");
    const result = $("#wheelResult");
    const disc = $("#wheelDisc");
    if (!spinButton || !shuffleButton || !result || !disc) return;
    spinButton.disabled = true;
    shuffleButton.disabled = true;
    result.innerHTML = "";
    const targetMod = (360 - index * 60 + 360) % 360;
    const currentMod = ((wheelState.rotation % 360) + 360) % 360;
    const delta = ((targetMod - currentMod + 360) % 360) + 360 * 5;
    wheelState.rotation += delta;
    const duration = prefersReducedMotion() ? 120 : 3600;
    disc.style.transitionDuration = `${duration}ms`;
    void disc.getBoundingClientRect();
    disc.style.transform = `rotate(${wheelState.rotation}deg)`;
    later(() => {
      wheelState.spinning = false;
      if (!spinButton.isConnected) return;
      spinButton.disabled = false;
      shuffleButton.disabled = false;
      const chosen = items[index];
      result.innerHTML = resultCard(chosen, { kicker: `指针停在 ${index + 1} 号 · 六选一`, tone: "yellow", againLabel: "再转一次" });
      bindAgain(result, () => { result.innerHTML = ""; spinWheel(); });
      scrollResultIntoView(result.querySelector(".result-box"));
    }, duration + 80);
  }

  /* ---------- 03 · Coin flip ---------- */
  const COIN_PAIRS = [
    { front: { label: "来点中餐", match: (dish) => dish.kind === "chinese" }, back: { label: "换换异国", match: (dish) => dish.kind === "world" } },
    { front: { label: "想吃米饭", match: (dish) => isRiceStyle(dish) }, back: { label: "想吃面食", match: (dish) => isNoodleStyle(dish) } },
    { front: { label: "清淡一点", match: (dish) => dish.kind === "light" || FRESH_RE.test(dish.name) }, back: { label: "香辣过瘾", match: (dish) => isSpicy(dish) } },
    { front: { label: "多吃点菜", match: (dish) => dish.region === "素食与斋菜" || (VEGETABLE_RE.test(dish.name) && !HARDY_RE.test(dish.name)) }, back: { label: "大口吃肉", match: (dish) => HARDY_RE.test(dish.name) } },
    { front: { label: "热乎的", match: (dish) => isWarm(dish) }, back: { label: "爽口的", match: (dish) => COLD_RE.test(dish.name) || dish.kind === "light" } },
  ];
  const coinState = { pairIndex: 0, rotation: 0, busy: false };
  function renderCoin() {
    coinState.busy = false;
    coinState.rotation = 0;
    const pair = COIN_PAIRS[coinState.pairIndex];
    const frontCount = MENU.filter(pair.front.match).length;
    const backCount = MENU.filter(pair.back.match).length;
    deciderBody.innerHTML = `<div class="coin-tool">
      <div class="coin-legend">
        <div class="coin-option" data-coin-side="front"><div class="coin-option-head"><b>正面</b><span>HEADS</span></div><strong>${pair.front.label}</strong><small>${frontCount} 道可选</small></div>
        <div class="coin-option" data-coin-side="back"><div class="coin-option-head"><b>反面</b><span>TAILS</span></div><strong>${pair.back.label}</strong><small>${backCount} 道可选</small></div>
      </div>
      <div class="coin-stage"><div class="coin-float" id="coinFloat"><div class="coin" id="coin" aria-hidden="true"><div class="coin-face front"><span>开</span></div><div class="coin-face back"><span>饭</span></div></div></div></div>
      <button class="btn btn-primary btn-block" id="coinFlip" type="button" data-autofocus>抛硬币 ${icon("refresh")}</button>
      <div class="duel-foot"><button class="link-action" id="coinPair" type="button">换一组题面 ↻</button></div>
      <div class="coin-result" id="coinResult"></div>
    </div>`;
    $("#coinFlip").addEventListener("click", flipCoin);
    $("#coinPair").addEventListener("click", () => {
      if (coinState.busy) return;
      coinState.pairIndex = (coinState.pairIndex + 1) % COIN_PAIRS.length;
      renderCoin();
      window.requestAnimationFrame(() => { const flip = $("#coinFlip"); if (flip) flip.focus({ preventScroll: true }); });
    });
  }
  function flipCoin() {
    if (coinState.busy) return;
    const pair = COIN_PAIRS[coinState.pairIndex];
    const flipButton = $("#coinFlip");
    const pairButton = $("#coinPair");
    const coinFloat = $("#coinFloat");
    const coin = $("#coin");
    const result = $("#coinResult");
    if (!flipButton || !pairButton || !coinFloat || !coin || !result) return;
    coinState.busy = true;
    flipButton.disabled = true;
    pairButton.disabled = true;
    result.innerHTML = "";
    $$("[data-coin-side]", deciderBody).forEach((element) => element.classList.remove("is-winner"));
    const side = randomInt(2) === 0 ? "front" : "back";
    const face = pair[side];
    coinFloat.classList.remove("is-tossing");
    void coinFloat.offsetWidth;
    coinFloat.classList.add("is-tossing");
    const wantedMod = side === "front" ? 0 : 180;
    const currentMod = ((coinState.rotation % 360) + 360) % 360;
    const delta = ((wantedMod - currentMod + 360) % 360) + 1080;
    coinState.rotation += delta;
    coin.style.transform = `rotateY(${coinState.rotation}deg)`;
    const duration = prefersReducedMotion() ? 120 : 1450;
    later(() => {
      coinState.busy = false;
      if (!flipButton.isConnected) return;
      flipButton.disabled = false;
      pairButton.disabled = false;
      const winner = $(`[data-coin-side="${side}"]`, deciderBody);
      if (winner) winner.classList.add("is-winner");
      const pool = MENU.filter(face.match);
      const chosen = pick(pool.length ? pool : MENU);
      result.innerHTML = resultCard(chosen, { kicker: `${side === "front" ? "正面" : "反面"} · ${face.label}`, tone: "yellow", againLabel: "同一组，再抛一次" });
      bindAgain(result, flipCoin);
      scrollResultIntoView(result.querySelector(".result-box"));
    }, duration + 40);
  }

  /* ---------- 04 · Dice ---------- */
  const DICE_PATTERNS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const diceState = { items: [], busy: false };
  function dicePips(value) {
    const pattern = DICE_PATTERNS[value] || DICE_PATTERNS[1];
    let markup = "";
    for (let i = 0; i < 9; i += 1) markup += `<span class="pip${pattern.includes(i) ? " is-on" : ""}"></span>`;
    return markup;
  }
  function renderDice() {
    const items = diceState.items;
    diceState.busy = false;
    deciderBody.innerHTML = `<div class="dice-tool">
      <div class="dice-stage"><div class="die-float" id="dieFloat"><div class="die-face" id="dieFace" role="img" aria-label="骰子：5 点">${dicePips(5)}</div></div></div>
      <ol class="dice-legend">${items.map((dish, index) => `<li><b>${index + 1}</b><span>${dish.name}</span></li>`).join("")}</ol>
      <div class="dice-controls">
        <button class="btn btn-outline" id="diceShuffle" type="button">换一批</button>
        <button class="btn btn-primary" id="diceRoll" type="button" data-autofocus>摇一摇 ${icon("refresh")}</button>
      </div>
      <div class="dice-result" id="diceResult"></div>
    </div>`;
    $("#diceRoll").addEventListener("click", rollDice);
    $("#diceShuffle").addEventListener("click", () => {
      if (diceState.busy) return;
      diceState.items = sample(MENU, 6);
      renderDice();
      window.requestAnimationFrame(() => { const roll = $("#diceRoll"); if (roll) roll.focus({ preventScroll: true }); });
    });
  }
  function setDiceFace(value) {
    const face = $("#dieFace");
    if (!face) return;
    const pattern = DICE_PATTERNS[value] || DICE_PATTERNS[1];
    $$(".pip", face).forEach((pip, index) => pip.classList.toggle("is-on", pattern.includes(index)));
    face.setAttribute("aria-label", `骰子：${value} 点`);
  }
  function rollDice() {
    if (diceState.busy) return;
    const rollButton = $("#diceRoll");
    const shuffleButton = $("#diceShuffle");
    const dieFloat = $("#dieFloat");
    const result = $("#diceResult");
    if (!rollButton || !shuffleButton || !dieFloat || !result) return;
    diceState.busy = true;
    rollButton.disabled = true;
    shuffleButton.disabled = true;
    result.innerHTML = "";
    dieFloat.classList.remove("is-rolling");
    void dieFloat.offsetWidth;
    dieFloat.classList.add("is-rolling");
    const index = randomInt(6);
    const value = index + 1;
    const flicker = every(() => setDiceFace(1 + randomInt(6)), 65);
    later(() => {
      stopInterval(flicker);
      setDiceFace(value);
      diceState.busy = false;
      if (!rollButton.isConnected) return;
      rollButton.disabled = false;
      shuffleButton.disabled = false;
      const chosen = diceState.items[index];
      result.innerHTML = resultCard(chosen, { kicker: `骰子摇到 ${value} 点`, tone: "blue", againLabel: "再摇一次" });
      bindAgain(result, rollDice);
      scrollResultIntoView(result.querySelector(".result-box"));
    }, prefersReducedMotion() ? 100 : 760);
  }

  /* ---------- 05 · Draw a card ---------- */
  const CARD_THEMES = [
    { key: "chinese", label: "中式下饭", match: (dish) => dish.kind === "chinese" },
    { key: "warm", label: "暖胃热乎", match: (dish) => isWarm(dish) },
    { key: "world", label: "异国探索", match: (dish) => dish.kind === "world" },
    { key: "light", label: "清爽轻食", match: (dish) => dish.kind === "light" },
  ];
  const cardState = { theme: "chinese", busy: false, revealed: false, dishId: null };
  const getCardTheme = () => CARD_THEMES.find((theme) => theme.key === cardState.theme) || CARD_THEMES[0];
  function renderCards(fresh = true) {
    if (fresh) { cardState.busy = false; cardState.revealed = false; cardState.dishId = null; }
    const themeChips = CARD_THEMES.map((theme) => `<button class="chip" type="button" data-card-theme="${theme.key}" aria-pressed="${theme.key === cardState.theme}">${theme.label}</button>`).join("");
    deciderBody.innerHTML = `<div class="cards-tool">
      <div class="chip-row card-theme-row" role="group" aria-label="选择卡组">${themeChips}</div>
      <div class="card-stage">
        <div class="draw-card" id="drawCard" aria-hidden="true">
          <div class="draw-card-inner">
            <div class="draw-face draw-front">
              <div class="draw-front-top"><span>KAI FAN</span><span>NO. 05</span></div>
              <div class="draw-front-star">✦</div>
              <div class="draw-front-bottom">今日食运签</div>
            </div>
            <div class="draw-face draw-back">
              <small id="cardBackTheme">${getCardTheme().label}</small>
              <div class="draw-back-icon" id="cardBackIcon">🍽️</div>
              <strong id="cardBackName">?</strong>
              <span id="cardBackRegion">翻开看看</span>
            </div>
          </div>
        </div>
      </div>
      <div class="cards-controls"><button class="btn btn-primary" id="cardDrawBtn" type="button" data-autofocus>抽一张 ${icon("arrow")}</button></div>
      <div class="card-result" id="cardResult"></div>
    </div>`;
    $$("[data-card-theme]", deciderBody).forEach((button) => button.addEventListener("click", () => {
      if (cardState.busy) return;
      cardState.theme = button.dataset.cardTheme;
      renderCards(true);
      window.requestAnimationFrame(() => { const active = $("[data-card-theme][aria-pressed=\"true\"]", deciderBody); if (active) active.focus({ preventScroll: true }); });
    }));
    $("#cardDrawBtn").addEventListener("click", drawCard);
  }
  function drawCard() {
    if (cardState.busy) return;
    const drawElement = $("#drawCard");
    if (!drawElement) return;
    if (cardState.revealed) {
      cardState.revealed = false;
      cardState.busy = true;
      drawElement.classList.remove("is-revealed");
      const blank = $("#cardResult"); if (blank) blank.innerHTML = "";
      $$("[data-card-theme]", deciderBody).forEach((chip) => { chip.disabled = true; });
      later(() => {
        cardState.busy = false;
        $$("[data-card-theme]", deciderBody).forEach((chip) => { chip.disabled = false; });
        revealNewCard();
      }, prefersReducedMotion() ? 140 : 420);
      return;
    }
    revealNewCard();
  }
  function revealNewCard() {
    if (cardState.busy) return;
    const theme = getCardTheme();
    const pool = MENU.filter(theme.match);
    if (!pool.length) return;
    const choices = pool.length > 1 ? pool.filter((dish) => dish.id !== cardState.dishId) : pool;
    const chosen = pick(choices.length ? choices : pool);
    cardState.dishId = chosen.id;
    cardState.revealed = true;
    cardState.busy = true;
    const themeLabel = $("#cardBackTheme"); if (themeLabel) themeLabel.textContent = theme.label;
    const iconEl = $("#cardBackIcon"); if (iconEl) iconEl.textContent = chosen.icon;
    const nameEl = $("#cardBackName"); if (nameEl) nameEl.textContent = chosen.name;
    const regionEl = $("#cardBackRegion"); if (regionEl) regionEl.textContent = chosen.region;
    $$("[data-card-theme]", deciderBody).forEach((chip) => { chip.disabled = true; });
    const drawButton = $("#cardDrawBtn"); if (drawButton) drawButton.disabled = true;
    const drawElement = $("#drawCard");
    if (!drawElement) return;
    void drawElement.offsetWidth;
    drawElement.classList.add("is-revealed");
    const result = $("#cardResult"); if (result) result.innerHTML = "";
    later(() => {
      cardState.busy = false;
      if (!drawElement.isConnected) return;
      $$("[data-card-theme]", deciderBody).forEach((chip) => { chip.disabled = false; });
      if (drawButton) drawButton.disabled = false;
      const output = $("#cardResult");
      if (!output) return;
      output.innerHTML = resultCard(chosen, { kicker: `抽到一张 · ${theme.label}`, tone: "purple", againLabel: "再抽一张" });
      bindAgain(output, drawCard);
      scrollResultIntoView(output.querySelector(".result-box"));
    }, prefersReducedMotion() ? 120 : 820);
  }

  /* ---------- 06 · Food playoff ---------- */
  const duelState = { items: [], picks: [], step: 0 };
  function initDuel(focusFirst = true) {
    duelState.items = sample(MENU, 4);
    duelState.picks = [];
    duelState.step = 0;
    renderDuel(focusFirst);
  }
  function duelPair() {
    if (duelState.step === 0) return [duelState.items[0], duelState.items[1]];
    if (duelState.step === 1) return [duelState.items[2], duelState.items[3]];
    return [duelState.picks[0], duelState.picks[1]];
  }
  function renderDuel(focusFirst = false) {
    const step = duelState.step;
    const progress = [0, 1, 2].map((i) => `<span class="${i < Math.min(step, 3) ? "is-done" : i === step ? "is-now" : ""}"></span>`).join("");
    if (step >= 3) {
      const champion = duelState.picks[2];
      deciderBody.innerHTML = `<div class="duel-tool">
        <div class="duel-progress" aria-hidden="true">${progress}</div>
        <p class="duel-kicker">冠军诞生 · CHAMPION</p>
        ${resultCard(champion, { kicker: "舌尖淘汰赛 · 冠军", tone: "green", againLabel: "换四道菜重来" })}
      </div>`;
      const again = deciderBody.querySelector("[data-again]");
      if (again) again.addEventListener("click", () => initDuel(true));
      if (focusFirst && again) window.requestAnimationFrame(() => again.focus({ preventScroll: true }));
      return;
    }
    const pair = duelPair();
    const kicker = step === 0 ? "半决赛 · 第一场" : step === 1 ? "半决赛 · 第二场" : "决赛 · 冠军之争";
    const question = step === 0 ? "先淘汰一道：今天更想吃哪个？" : step === 1 ? "第二场半决赛，选谁进决赛？" : "最后一步，冠军你说了算。";
    const optionHTML = (dish, index) => `<button class="duel-option" type="button" data-pick-id="${dish.id}" ${focusFirst && index === 0 ? "data-autofocus" : ""}><span class="duel-icon" aria-hidden="true">${dish.icon}</span><span class="duel-option-copy"><small>${dish.region}</small><strong>${dish.name}</strong></span><em>选它 →</em></button>`;
    deciderBody.innerHTML = `<div class="duel-tool">
      <div class="duel-progress" aria-hidden="true">${progress}</div>
      <p class="duel-kicker">${kicker}</p>
      <h3 class="duel-question">${question}</h3>
      <div class="duel-options">${optionHTML(pair[0], 0)}<span class="duel-vs" aria-hidden="true">VS</span>${optionHTML(pair[1], 1)}</div>
      <div class="duel-foot"><button class="link-action" id="duelRestart" type="button">换四道菜重来 ↻</button></div>
    </div>`;
    $$(".duel-option", deciderBody).forEach((button) => button.addEventListener("click", () => chooseDuel(MENU[Number(button.dataset.pickId)])));
    $("#duelRestart").addEventListener("click", () => initDuel(true));
    if (focusFirst) window.requestAnimationFrame(() => { const first = deciderBody.querySelector(".duel-option"); if (first) first.focus({ preventScroll: true }); });
  }
  function chooseDuel(dish) {
    if (!dish || duelState.step >= 3) return;
    duelState.picks.push(dish);
    duelState.step += 1;
    renderDuel(true);
  }

  /* ---------- 07 · Daily food fortune ---------- */
  const FORTUNES = [
    { rank: "上上签", title: "好好犒劳自己", advice: "今天辛苦了，值得吃一顿扎实的。", match: (dish) => HARDY_RE.test(dish.name) && !SWEET_RE.test(dish.name) },
    { rank: "上签", title: "热乎最抚人心", advice: "让一碗热汤热面，把疲惫慢慢化开。", match: (dish) => isWarm(dish) },
    { rank: "上上签", title: "去没去过的地方", advice: "餐桌也是一张地图，今天往远处多走一步。", match: (dish) => dish.kind === "world" },
    { rank: "中吉", title: "清清爽爽，刚刚好", advice: "不必顿顿浓墨重彩，轻松一点也很好。", match: (dish) => dish.kind === "light" },
    { rank: "上签", title: "无辣不欢", advice: "今天就让舌尖热闹一下。", match: (dish) => isSpicy(dish) },
    { rank: "大吉", title: "碳水使人快乐", advice: "米饭和面，永远是可靠的答案。", match: (dish) => isRiceStyle(dish) || isNoodleStyle(dish) },
    { rank: "上签", title: "吃点鲜的", advice: "海风、河鲜，今天离水近一点。", match: (dish) => isSeafood(dish) && !SWEET_RE.test(dish.name) },
    { rank: "大吉", title: "甜一点，没关系", advice: "给今天留一个甜美的句号。", match: (dish) => SWEET_RE.test(dish.name) },
    { rank: "中吉", title: "去见见朋友", advice: "适合围桌分享的一餐，热热闹闹才香。", match: (dish) => SHARE_RE.test(dish.name) },
    { rank: "上签", title: "吃点绿油油的", advice: "新鲜蔬菜，是身体喜欢的那种满足。", match: (dish) => dish.kind === "light" || (VEGETABLE_RE.test(dish.name) && !HARDY_RE.test(dish.name)) },
  ];
  const FORTUNE_TUBE = `<svg class="fortune-tube" id="fortuneTube" viewBox="0 0 180 210" aria-hidden="true"><g stroke="#1F1D18" stroke-width="4" stroke-linejoin="round"><rect x="44" y="6" width="22" height="112" rx="7" transform="rotate(-13 55 62)" fill="#E8B748"/><rect x="79" y="0" width="22" height="118" rx="7" transform="rotate(2 90 59)" fill="#D9472C"/><rect x="113" y="6" width="22" height="112" rx="7" transform="rotate(14 124 62)" fill="#F7EEDB"/><path d="M48 105h84l-13 91q-3 8-11 8H72q-8 0-11-8Z" fill="#D9472C"/><rect x="43" y="100" width="94" height="14" rx="6" fill="#B53520"/></g><g fill="#FFF8E8"><rect x="67" y="131" width="36" height="3" rx="1.5"/><rect x="76" y="144" width="20" height="3" rx="1.5"/></g><text x="90" y="176" text-anchor="middle" font-size="24" font-weight="900" fill="#FFF8E8" font-family="Georgia, serif">签</text></svg>`;
  const fortuneState = { busy: false };
  function renderFortune() {
    fortuneState.busy = false;
    deciderBody.innerHTML = `<div class="fortune-tool">
      <div id="fortuneStage"><div class="fortune-stage">${FORTUNE_TUBE}</div><p class="fortune-hint">摇一摇，签就会掉出来。</p></div>
      <div class="fortune-actions" id="fortuneActions"><button class="btn btn-primary btn-large" id="fortuneDraw" type="button" data-autofocus>摇一签 ✦</button></div>
      <div id="fortuneResult"></div>
    </div>`;
    $("#fortuneDraw").addEventListener("click", drawFortune);
  }
  function drawFortune() {
    if (fortuneState.busy) return;
    const button = $("#fortuneDraw");
    const tube = $("#fortuneTube");
    if (!button || !tube) return;
    fortuneState.busy = true;
    button.disabled = true;
    button.textContent = "签筒摇动中…";
    tube.classList.remove("is-shaking");
    void tube.getBoundingClientRect();
    tube.classList.add("is-shaking");
    later(() => {
      fortuneState.busy = false;
      if (!deciderBody.contains(tube)) return;
      const fortune = FORTUNES[randomInt(FORTUNES.length)];
      const pool = MENU.filter(fortune.match);
      const chosen = pick(pool.length ? pool : MENU);
      const stage = $("#fortuneStage"); if (stage) stage.hidden = true;
      const actions = $("#fortuneActions"); if (actions) actions.hidden = true;
      const output = $("#fortuneResult");
      if (!output) return;
      output.innerHTML = `<div class="fortune-result" role="status">
        <div class="fortune-head"><span class="fortune-rank">${fortune.rank}</span><span class="fortune-seal">开饭食签</span></div>
        <div class="fortune-content">
          <h3 class="fortune-title">${fortune.title}</h3>
          <p class="fortune-advice">${fortune.advice}</p>
          <div class="fortune-dish"><span class="fortune-dish-icon" aria-hidden="true">${chosen.icon}</span><div><strong>${chosen.name}</strong><small>${chosen.region} · ${chosen.tags.join(" / ")}</small></div></div>
        </div>
        <div class="result-actions">${acceptButtonMarkup(chosen)}<button class="btn btn-outline btn-small" type="button" data-again>再摇一签</button></div>
      </div>`;
      bindAgain(output, () => { renderFortune(); drawFortune(); });
      scrollResultIntoView(output.querySelector(".fortune-result"));
    }, prefersReducedMotion() ? 120 : 880);
  }

  /* ---------- 08 · Combo for one ---------- */
  const COMBO_MOODS = [["all", "随心"], ["cozy", "治愈"], ["spicy", "来点刺激"], ["explore", "探索"], ["light", "轻负担"]];
  const COMBO_MEALS = [["lunch", "午餐"], ["dinner", "晚餐"], ["late", "夜宵"]];
  const comboState = { mood: "all", meal: "dinner", busy: false, lastMainId: null };
  const COMBO_SIDE_NAMES = ["凉拌木耳", "青木瓜沙拉", "希腊沙拉", "鲜果酸奶杯", "芝士拼盘", "虾饺皇", "越南春卷", "盐酥鸡", "五香卷", "海蛎煎", "钵钵鸡", "口水鸡", "凉米线", "冰粉", "反沙芋头", "葡式蛋挞"];
  const COMBO_SIDES = COMBO_SIDE_NAMES.map((name) => MENU.find((dish) => dish.name === name)).filter(Boolean);
  const COMBO_DRINKS = [
    { name: "陈皮普洱", icon: "🍵", desc: "温润解腻，慢慢喝", warm: true },
    { name: "桂花乌龙", icon: "🍵", desc: "清香回甘，无糖也香", warm: true },
    { name: "酸梅汤", icon: "🥤", desc: "酸甜开胃，冰镇更爽", warm: false },
    { name: "青柠气泡水", icon: "🍋", desc: "气泡轻盈，清爽收尾", warm: false },
    { name: "椰青水", icon: "🥥", desc: "清甜解渴，毫无负担", warm: false },
    { name: "热豆浆", icon: "🥛", desc: "温和顺口，暖胃搭子", warm: true },
    { name: "大麦茶", icon: "🌾", desc: "麦香舒坦，解腻能手", warm: true },
    { name: "冰美式", icon: "☕", desc: "清苦提神，午后续杯", warm: false, daytime: true },
    { name: "手冲咖啡", icon: "☕", desc: "果酸明亮，适合慢饮", warm: false, daytime: true },
  ];
  function comboMoodFilter(key) {
    if (key === "cozy") return (dish) => isWarm(dish) || dish.kind === "light";
    if (key === "spicy") return (dish) => isSpicy(dish);
    if (key === "explore") return (dish) => dish.kind === "world";
    if (key === "light") return (dish) => dish.kind === "light" || (FRESH_RE.test(dish.name) && !HARDY_RE.test(dish.name));
    return () => true;
  }
  function comboPool() {
    let pool = MENU.filter(comboMoodFilter(comboState.mood));
    if (comboState.meal === "late") {
      const lateFriendly = pool.filter((dish) => isWarm(dish) || dish.kind === "light" || /饺|馄饨|面|粉|粥|豆腐|烧麦/.test(dish.name));
      if (lateFriendly.length >= 3) pool = lateFriendly;
    }
    return pool.length ? pool : MENU;
  }
  function comboNote() {
    const lines = {
      "all|lunch": "有主有配还有一杯，午饭不用再将就。",
      "all|dinner": "辛苦一天，晚饭值得吃得完整一点。",
      "all|late": "夜深了，分量收着点，胃也轻松点。",
      "cozy|lunch": "热乎的、软软的，这一顿专门用来充电。",
      "cozy|dinner": "让热汤热饭把一天的疲惫慢慢化开。",
      "cozy|late": "夜宵吃点温热落胃的，好睡一点。",
      "spicy|lunch": "午饭来点刺激的，下午才不像白开水。",
      "spicy|dinner": "今晚就让舌尖热闹一把，记得配口清爽的。",
      "spicy|late": "想吃辣又怕负担？这样搭，过瘾但不撑。",
      "explore|lunch": "中午也能去远方：从这一套开始探索。",
      "explore|dinner": "晚饭换个坐标，把世界装进一只盘子。",
      "explore|late": "异国小食配一杯，给夜晚一点新鲜感。",
      "light|lunch": "轻松、有饱足感，下午不被碳水困住。",
      "light|dinner": "晚上吃得轻一点，身体会说谢谢。",
      "light|late": "轻轻地垫一下肚子，不给睡前添负担。",
    };
    return lines[`${comboState.mood}|${comboState.meal}`] || lines["all|dinner"];
  }
  function renderCombo() {
    comboState.busy = false;
    const moodChips = COMBO_MOODS.map(([key, label]) => `<button class="chip" type="button" data-combo-mood="${key}" aria-pressed="${key === comboState.mood}">${label}</button>`).join("");
    const mealChips = COMBO_MEALS.map(([key, label]) => `<button class="chip" type="button" data-combo-meal="${key}" aria-pressed="${key === comboState.meal}">${label}</button>`).join("");
    deciderBody.innerHTML = `<div class="combo-tool">
      <div class="quick-block"><p class="quick-label"><b>1</b> 此刻的心情</p><div class="chip-row" role="group" aria-label="此刻的心情">${moodChips}</div></div>
      <div class="quick-block"><p class="quick-label"><b>2</b> 是哪一顿</p><div class="chip-row" role="group" aria-label="餐次">${mealChips}</div></div>
      <button class="btn btn-primary btn-large btn-block" id="comboGo" type="button" data-autofocus>配一餐 ${icon("arrow")}</button>
      <div id="comboResult"></div>
    </div>`;
    const sync = () => {
      $$("[data-combo-mood]", deciderBody).forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.comboMood === comboState.mood)));
      $$("[data-combo-meal]", deciderBody).forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.comboMeal === comboState.meal)));
    };
    deciderBody.querySelector(".combo-tool").addEventListener("click", (event) => {
      const button = event.target.closest("[data-combo-mood], [data-combo-meal]");
      if (!button) return;
      if (button.dataset.comboMood) comboState.mood = button.dataset.comboMood;
      if (button.dataset.comboMeal) comboState.meal = button.dataset.comboMeal;
      sync();
      const output = $("#comboResult"); if (output) output.innerHTML = "";
    });
    $("#comboGo").addEventListener("click", generateCombo);
  }
  function generateCombo() {
    if (comboState.busy) return;
    comboState.busy = true;
    const pool = comboPool();
    const mainChoices = pool.length > 1 ? pool.filter((dish) => dish.id !== comboState.lastMainId) : pool;
    const main = pick(mainChoices.length ? mainChoices : pool);
    comboState.lastMainId = main.id;
    let sidePool = COMBO_SIDES.filter((dish) => dish.id !== main.id);
    if (!sidePool.length) sidePool = MENU.filter((dish) => dish.id !== main.id);
    const side = pick(sidePool);
    let drinkPool = COMBO_DRINKS.filter((drink) => !(comboState.meal === "late" && drink.daytime) && !(comboState.meal === "late" && !drink.warm));
    if (!drinkPool.length) drinkPool = COMBO_DRINKS;
    const drink = pick(drinkPool);
    const moodLabel = (COMBO_MOODS.find(([key]) => key === comboState.mood) || COMBO_MOODS[0])[1];
    const mealLabel = (COMBO_MEALS.find(([key]) => key === comboState.meal) || COMBO_MEALS[1])[1];
    const output = $("#comboResult");
    if (!output) return;
    output.innerHTML = `<div class="combo-result" role="status">
      <div class="combo-head"><strong>${moodLabel} · ${mealLabel}搭子</strong><span>一餐三件套</span></div>
      <div class="combo-rows">
        <div class="combo-row"><span class="combo-role">主角</span><span class="combo-row-icon" aria-hidden="true">${main.icon}</span><div class="combo-row-copy"><strong>${main.name}</strong><small>${main.region} · ${main.tags.join(" / ")}</small></div></div>
        <div class="combo-row"><span class="combo-role">配角</span><span class="combo-row-icon" aria-hidden="true">${side.icon}</span><div class="combo-row-copy"><strong>${side.name}</strong><small>${side.region} · 给这一餐加点层次</small></div></div>
        <div class="combo-row"><span class="combo-role">饮品</span><span class="combo-row-icon" aria-hidden="true">${drink.icon}</span><div class="combo-row-copy"><strong>${drink.name}</strong><small>${drink.desc}</small></div></div>
      </div>
      <p class="combo-note">${comboNote()}</p>
      <div class="result-actions">${acceptButtonMarkup(main)}<button class="btn btn-outline btn-small" type="button" data-again>换一套</button></div>
    </div>`;
    bindAgain(output, generateCombo);
    comboState.busy = false;
    scrollResultIntoView(output.querySelector(".combo-result"));
  }

  /* ---------- 09 · Group table planner ---------- */
  const PLANNER_OPTIONS = {
    people: [["2", "2 人"], ["4", "4 人"], ["6", "6 人"], ["8", "8 人"], ["10", "9 人+"]],
    occasion: [["friends", "朋友小聚"], ["family", "家庭聚餐"], ["date", "约会庆祝"], ["business", "商务宴请"]],
    budget: [["low", "¥100 内"], ["mid", "¥100–200"], ["high", "¥200+"]],
    taste: [["chinese", "中餐稳妥派"], ["spicy", "热辣过瘾"], ["light", "清爽轻食"], ["world", "异国风味"]],
  };
  const DIET_OPTIONS = [["noSpicy", "不吃辣"], ["noSeafood", "不吃海鲜"], ["veg", "素食"], ["noOffal", "不吃内脏"]];
  const PLAN_LABEL = { friends: "朋友小聚", family: "家庭聚餐", date: "约会庆祝", business: "商务宴请", low: "¥100 内", mid: "¥100–200", high: "¥200+", chinese: "中餐稳妥派", spicy: "热辣过瘾", light: "清爽轻食", world: "异国风味", noSpicy: "不吃辣", noSeafood: "不吃海鲜", veg: "素食", noOffal: "不吃内脏" };
  const PLAN_COUNT = { "2": 3, "4": 5, "6": 6, "8": 8, "10": 9 };
  const SLOT_PLANS = {
    "2": ["main", "veg", "staple"],
    "4": ["main", "main", "veg", "soup", "staple"],
    "6": ["main", "main", "veg", "soup", "staple", "sweet"],
    "8": ["main", "main", "main", "veg", "soup", "staple", "staple", "sweet"],
    "10": ["main", "main", "main", "main", "veg", "soup", "staple", "staple", "sweet"],
  };
  const ROLE_ORDER = { soup: 0, main: 1, veg: 2, staple: 3, sweet: 4 };
  const ROLE_LABEL = { main: "主菜", veg: "配菜", soup: "汤羹", staple: "主食", sweet: "小食甜品" };
  const PLAN_REASONS = {
    friends: "按分享型桌餐配的：有硬菜、有配菜，也有能兜底的主食，照顾一桌人的不同口味。",
    family: "荤素、汤水和主食都照顾到了，长辈和小朋友都能找到能吃的。",
    date: "控制菜量，留了一道甜口或清爽的收尾，不撑也不将就。",
    business: "冷热荤素拉开层次，优先选有辨识度、方便分餐的菜，吃起来从容。",
  };
  const ORGAN_RE = /肠|肚|腰|肝|肺|血|心|胗|杂/;
  const plannerConfig = { people: "4", occasion: "friends", budget: "mid", taste: "chinese", diets: new Set() };
  let plannerLastText = "";

  function passesDiet(dish, diets) {
    if (diets.has("noSpicy") && isSpicy(dish)) return false;
    if (diets.has("noSeafood") && isSeafood(dish)) return false;
    if (diets.has("noOffal") && ORGAN_RE.test(dish.name)) return false;
    if (diets.has("veg") && !isVegFriendly(dish)) return false;
    return true;
  }
  function plannerTasteFilter(taste) {
    if (taste === "spicy") return (dish) => isSpicy(dish);
    if (taste === "world") return (dish) => dish.kind === "world";
    if (taste === "light") return (dish) => dish.kind === "light" || (FRESH_RE.test(dish.name) && !HARDY_RE.test(dish.name));
    return (dish) => dish.kind === "chinese";
  }
  function plannerChipRow(group, options) {
    return `<div class="chip-row">${options.map(([value, label]) => {
      const pressed = group === "diets" ? plannerConfig.diets.has(value) : plannerConfig[group] === value;
      return `<button class="chip" type="button" data-planner-group="${group}" data-planner-value="${value}" aria-pressed="${pressed}">${label}</button>`;
    }).join("")}</div>`;
  }
  function syncPlannerControls() {
    $$("[data-planner-group]", deciderBody).forEach((button) => {
      const group = button.dataset.plannerGroup;
      const value = button.dataset.plannerValue;
      const pressed = group === "diets" ? plannerConfig.diets.has(value) : plannerConfig[group] === value;
      button.setAttribute("aria-pressed", String(pressed));
    });
  }
  function renderPlanner() {
    plannerLastText = "";
    deciderBody.innerHTML = `<div class="planner-tool">
      <div class="planner-grid">
        <fieldset class="planner-field"><legend>几个人吃</legend>${plannerChipRow("people", PLANNER_OPTIONS.people)}</fieldset>
        <fieldset class="planner-field"><legend>什么场合</legend>${plannerChipRow("occasion", PLANNER_OPTIONS.occasion)}</fieldset>
        <fieldset class="planner-field"><legend>人均预算 <small>参考</small></legend>${plannerChipRow("budget", PLANNER_OPTIONS.budget)}</fieldset>
        <fieldset class="planner-field"><legend>想吃哪一派</legend>${plannerChipRow("taste", PLANNER_OPTIONS.taste)}</fieldset>
      </div>
      <fieldset class="planner-field planner-diet-field"><legend>忌口与偏好 <small>可多选，不选就是都能吃</small></legend>${plannerChipRow("diets", DIET_OPTIONS)}</fieldset>
      <button class="btn btn-primary btn-large btn-block planner-submit" id="plannerGo" type="button" data-autofocus>帮我配一桌 ${icon("arrow")}</button>
      <div id="plannerOutput"></div>
    </div>`;
    $$("[data-planner-group]", deciderBody).forEach((button) => button.addEventListener("click", () => {
      const group = button.dataset.plannerGroup;
      const value = button.dataset.plannerValue;
      if (group === "diets") {
        if (plannerConfig.diets.has(value)) plannerConfig.diets.delete(value);
        else {
          plannerConfig.diets.add(value);
          if (value === "noSpicy" && plannerConfig.taste === "spicy") {
            plannerConfig.taste = "chinese";
            toast("想吃得不辣，就先把口味换回「中餐稳妥派」啦。");
          }
        }
      } else if (group === "taste") {
        plannerConfig.taste = value;
        if (value === "spicy" && plannerConfig.diets.has("noSpicy")) {
          plannerConfig.diets.delete("noSpicy");
          toast("想吃辣，就先把「不吃辣」取消啦。");
        }
      } else {
        plannerConfig[group] = value;
      }
      syncPlannerControls();
      const output = $("#plannerOutput"); if (output) output.innerHTML = "";
      plannerLastText = "";
    }));
    $("#plannerGo").addEventListener("click", generatePlanner);
  }
  function plannerError(message) {
    const output = $("#plannerOutput");
    if (output) output.innerHTML = `<div class="plan-error" role="alert">${message}</div>`;
    plannerLastText = "";
  }
  function generatePlanner() {
    const cfg = { people: plannerConfig.people, occasion: plannerConfig.occasion, budget: plannerConfig.budget, taste: plannerConfig.taste, diets: new Set(plannerConfig.diets) };
    const count = PLAN_COUNT[cfg.people] || 5;
    const diets = Array.from(cfg.diets);
    const vegetableOnly = cfg.diets.has("veg");
    let base;
    if (vegetableOnly) {
      base = MENU.filter(isVegFriendly);
      if (cfg.taste === "light") {
        const lightVeg = base.filter((dish) => dish.kind === "light");
        if (lightVeg.length >= count) base = lightVeg;
      }
    } else {
      base = MENU.filter(plannerTasteFilter(cfg.taste));
    }
    let pool = base.filter((dish) => passesDiet(dish, cfg.diets));
    let relaxedTaste = false;
    if (pool.length < count) {
      const dietOnly = MENU.filter((dish) => passesDiet(dish, cfg.diets));
      if (dietOnly.length > pool.length) { pool = dietOnly; relaxedTaste = true; }
    }
    if (!pool.length) {
      plannerError("这个组合暂时凑不到一桌菜。试试换一个口味方向，或者少选一样忌口吧。");
      return;
    }
    let relaxedBudget = false;
    const budgetPool = cfg.budget === "low" ? pool.filter((dish) => tierOf(dish) <= 1) : cfg.budget === "high" ? pool.filter((dish) => tierOf(dish) >= 2) : pool.slice();
    if (budgetPool.length >= count) {
      pool = budgetPool;
    } else if (budgetPool.length < pool.length) {
      if (budgetPool.length >= Math.min(count, 3)) pool = budgetPool; else relaxedBudget = true;
      if (pool.length < count) relaxedBudget = true;
    }
    if (cfg.occasion === "business") {
      const upscale = pool.filter((dish) => tierOf(dish) >= 2);
      if (upscale.length >= count) pool = upscale;
    }
    let slots = (SLOT_PLANS[cfg.people] || SLOT_PLANS["4"]).slice();
    if (cfg.occasion === "date" && !slots.includes("sweet")) slots[slots.length - 1] = "sweet";
    const unused = pool.slice();
    const picks = [];
    for (const wantedRole of slots) {
      if (!unused.length) break;
      let candidates = unused.filter((dish) => roleOf(dish) === wantedRole);
      if (!candidates.length) candidates = unused;
      const usedRegions = new Set(picks.map((pickItem) => pickItem.dish.region));
      const freshRegions = candidates.filter((dish) => !usedRegions.has(dish.region));
      const chosen = pick(freshRegions.length ? freshRegions : candidates);
      unused.splice(unused.indexOf(chosen), 1);
      picks.push({ dish: chosen, role: roleOf(chosen) });
    }
    if (!picks.length) { plannerError("这个组合暂时凑不到一桌菜，换个条件再试试吧。"); return; }
    picks.sort((a, b) => (ROLE_ORDER[a.role] - ROLE_ORDER[b.role]));
    const peopleLabel = cfg.people === "10" ? "9 人+" : `${cfg.people} 人`;
    const title = `${PLAN_LABEL[cfg.occasion]} · ${peopleLabel}桌`;
    const tasteDisplay = vegetableOnly ? "素食优先" : PLAN_LABEL[cfg.taste];
    const meta = `人均 ${PLAN_LABEL[cfg.budget]} · ${tasteDisplay} · 共 ${picks.length} 道`;
    const noteParts = [PLAN_REASONS[cfg.occasion]];
    if (diets.length) noteParts.push(`已按「${diets.map((key) => PLAN_LABEL[key]).join("、")}」筛选。`);
    if (vegetableOnly) noteParts.push("整桌都是素食友好的菜，点餐时记得再和餐厅确认一下做法。");
    if (relaxedTaste || relaxedBudget) {
      const reasons = [];
      if (relaxedTaste) reasons.push("口味方向");
      if (relaxedBudget) reasons.push("预算范围");
      noteParts.push(`为了凑齐这一桌，${reasons.join("和")}稍微放宽了一点。`);
    }
    const note = noteParts.join(" ");
    const rows = picks.map((pickItem, index) => `<li><span class="plan-index">${String(index + 1).padStart(2, "0")}</span><div class="plan-copy"><span class="plan-role">${ROLE_LABEL[pickItem.role]}</span><strong>${pickItem.dish.name}</strong><small>${pickItem.dish.icon} ${pickItem.dish.region}</small></div></li>`).join("");
    const output = $("#plannerOutput");
    if (!output) return;
    output.innerHTML = `<div class="plan-result" role="status">
      <div class="plan-top"><div><h3 class="plan-title">${title}</h3><p class="plan-meta">${meta}</p></div><span class="plan-badge">${picks.length} 道 · 一桌</span></div>
      <ol class="plan-list">${rows}</ol>
      <p class="plan-note">${note}</p>
      <div class="plan-actions"><button class="btn btn-primary btn-small" id="plannerCopy" type="button">${icon("check")}复制这份菜单</button><button class="btn btn-outline btn-small" id="plannerAgain" type="button">${icon("refresh")}换一桌</button></div>
      <p class="plan-disclaimer">预算是按菜式做的粗略分档，不是餐厅报价。实际价格以餐厅菜单为准；有过敏或严格忌口，请再向餐厅确认。</p>
    </div>`;
    const lines = picks.map((pickItem, index) => `${index + 1}. ${ROLE_LABEL[pickItem.role]}｜${pickItem.dish.name}（${pickItem.dish.region}）`);
    plannerLastText = `【开饭 · 一桌方案】${title}\n${meta}\n\n${lines.join("\n")}\n\n${note}\n预算是选菜风格参考，实际价格以餐厅为准。\n开饭 KAI FAN · ${APP_URL}`;
    $("#plannerAgain").addEventListener("click", generatePlanner);
    $("#plannerCopy").addEventListener("click", copyPlannerText);
    scrollResultIntoView(output.querySelector(".plan-result"));
  }
  async function copyPlannerText() {
    if (!plannerLastText) return;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(plannerLastText); copied = true; }
    } catch (_) { copied = false; }
    if (!copied) {
      try {
        const area = document.createElement("textarea");
        area.value = plannerLastText;
        area.setAttribute("readonly", "");
        area.style.position = "fixed"; area.style.left = "-9999px"; area.style.top = "0";
        (document.querySelector("dialog[open]") || document.body).appendChild(area);
        area.select();
        copied = document.execCommand("copy");
        area.remove();
      } catch (_) { copied = false; }
    }
    toast(copied ? "菜单已复制，去发给饭搭子吧。" : "没能自动复制，请手动选择菜单文字。");
  }

  /* ---------- Tool registry ---------- */
  const TOOL_META = {
    quick: { kicker: "开饭 · 快速决定", title: "今天吃什么？", sub: "先选选此刻的胃口，剩下的交给开饭。", render: () => { quickState.rolling = false; renderQuick(); } },
    wheel: { kicker: "开饭 · 幸运转盘", title: "让指针替你选", sub: "六个候选，五圈半的悬念。转盘停下的那一格，就是今天的答案。", render: initWheel },
    coin: { kicker: "开饭 · 抛硬币", title: "正面还是反面？", sub: "让一枚硬币决定大方向，再从那个方向里挑一道具体的。", render: () => { coinState.busy = false; coinState.rotation = 0; renderCoin(); } },
    dice: { kicker: "开饭 · 摇骰子", title: "一点定胜负", sub: "六个选项，六种点数。骰子落地，今天就跟它走。", render: () => { diceState.busy = false; diceState.items = sample(MENU, 6); renderDice(); } },
    card: { kicker: "开饭 · 翻张牌", title: "抽一张今天的运气", sub: "选一个牌组，让命运把答案翻过来给你看。", render: () => renderCards(true) },
    tournament: { kicker: "开饭 · 舌尖淘汰赛", title: "四强对决，吃到冠军", sub: "不用一次想清楚所有事。每次只回答一个：这两个里，更想吃哪个？", render: () => initDuel(false) },
    fortune: { kicker: "开饭 · 今日食签", title: "摇一支今日食签", sub: "不讲道理，只讲今天的好胃口。心里默念问题，然后摇一摇。", render: () => { fortuneState.busy = false; renderFortune(); } },
    combo: { kicker: "开饭 · 一餐搭子", title: "一餐配齐，不用动脑", sub: "主角、配角和饮品，一次安排妥当。", render: () => { comboState.busy = false; renderCombo(); } },
    planner: { kicker: "开饭 · 聚餐参谋", title: "这一桌，交给我来配", sub: "告诉我几个人、什么场合、想吃什么，开饭给你一桌有荤有素、有主有次的菜单。", render: renderPlanner },
  };
  function showTool(name) {
    const meta = TOOL_META[name];
    if (!meta) return;
    clearToolTimers();
    decider.dataset.tool = name;
    deciderKicker.textContent = meta.kicker;
    deciderTitle.textContent = meta.title;
    deciderSub.textContent = meta.sub;
    openDialog(decider);
    meta.render();
    const panel = decider.querySelector(".dialog-panel");
    if (panel) panel.scrollTop = 0;
    window.requestAnimationFrame(() => {
      const target = deciderBody.querySelector("[data-autofocus]") || deciderBody.querySelector("button:not([disabled])");
      if (target && !deciderBody.contains(document.activeElement)) target.focus({ preventScroll: true });
    });
  }

  /* ---------- Boot ---------- */
  function init() {
    loadSaved();
    heroDish = chooseInitialHeroDish();
    paintHero();
    $$("[data-menu-count]").forEach((element) => { element.textContent = String(MENU.length); });
    $$("[data-region-count]").forEach((element) => { element.textContent = String(catalog.length); });
    bindChrome();
    bindMenu();
    syncFilterChips();
    renderMenu();
    updateWishUI();
    decider.addEventListener("close", clearToolTimers);
  }
  init();
})();
