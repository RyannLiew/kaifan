/* ==========================================================================
   开饭 KAI FAN · app.js
   A zero-dependency food decision studio. All data stays in this browser.
   ========================================================================== */
(function () {
  "use strict";

  const BUILD = "20261220d";
  window.__KAIFAN_BUILD__ = BUILD;
  window.__KAIFAN_STARTED__ = true;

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
  const SWEET_RE = /提拉米苏|冰淇淋|蛋糕|布丁|双皮奶|焦糖|舒芙蕾|蛋挞|巴斯克|和果子|年糕|汤圆|芋圆|冰粉|糖油粑粑|甜醅|凤梨酥|奶黄包|马拉糕|驴打滚|艾窝窝|豌豆黄|定胜糕|雪衣豆沙|拔丝|糖水|冰沙|刨冰|奶茶|咖啡|拉西|酸奶|椰枣|巴克拉瓦|库纳法|炸香蕉|苹果派|可丽饼|铜锣烧|鲷鱼烧|伦教糕|熟梨糕|桂花糕|粘豆包|鲜花饼|炒鲜奶|仙人粄|反沙芋头|芋泥|清补凉|糯米糍|麻薯|麻糬|班戟|慕斯|奶昔|甜汤|甜点|甜品|姜撞奶|炸鲜奶|糍粑|糖葫芦|拿铁|泡芙|米布丁|丹麦酥|公主蛋糕|芒果糯米饭/;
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
  // 原 552 道的 id 0–551 保持不变；新增 more 从 552 起追加，旧收藏不会串菜。
  const menuRecords = [];
  for (const region of catalog) {
    for (const name of region.dishes) menuRecords.push([region, name]);
  }
  for (const region of catalog) {
    for (const name of region.more || []) menuRecords.push([region, name]);
  }
  for (const [region, name] of menuRecords) {
    MENU.push({ id: MENU.length, name, region: region.region, icon: region.icon, kind: region.kind, area: region.area || "light" });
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
  const longestRegion = Math.max(12, ...catalog.map((region) => region.dishes.length + (region.more || []).length));
  for (let round = 0; round < longestRegion; round += 1) {
    for (const region of interleavedRegions) {
      const allNames = region.dishes.concat(region.more || []);
      const dishName = allNames[round];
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
  let toolDishes = MENU;
  let CITY = null;
  const CITY_STATE = { areas: [], venues: [], groups: [], daily: [], worlds: [], sources: [], events: [], weather: null, stats: {}, regionGroups: {}, areaBySlug: new Map(), groupByKey: new Map(), api: false, ready: false };
  const authState = { user: null, favorites: [], history: [], preferences: null, available: false, loaded: false };
  const cityState = { area: "", meal: "dinner", party: "any", people: "1", mood: "all", budget: "9", diets: new Set(), loading: false, lastPick: null, alternateIndex: 0 };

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
  const accountDialog = $("#accountDialog");
  const reportDialog = $("#reportDialog");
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
    const heroArea = firstAreaForGroup(groupKeyForDish(heroDish));
    heroPreview.todayRegion.textContent = `${heroDish.region}${heroArea ? " · " + heroArea.name : ""}`;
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
    const pool = toolDishes.length ? toolDishes : MENU;
    return pool[Math.abs(hash) % pool.length];
  }
  function shuffleHero() {
    if (!heroDish) return;
    const pool = (toolDishes.length ? toolDishes : MENU).filter((dish) => dish.id !== heroDish.id);
    heroDish = pick(pool.length ? pool : MENU);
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
  function acceptDish(dishOrId, context = null) {
    const dish = typeof dishOrId === "number" ? MENU[dishOrId] : dishOrId;
    if (!dish || !validId(dish.id)) return;
    saved.accepted = { id: dish.id, date: dayKey() };
    heroDish = dish;
    persist();
    paintHero();
    refreshAcceptButtons();
    recordHistory(dish, context);
    if (cityState.pick) renderCityPick();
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
    syncFavoriteToServer("dish", String(id), adding);
    const dish = MENU[id];
    toast(adding ? `已收藏「${dish.name}」，随时回来看看。` : `已从想吃清单移除「${dish.name}」。`);
  }
  function renderWishlist() {
    const items = saved.wishlist.map((id) => MENU[id]).filter(Boolean).reverse();
    if (!items.length) {
      wishlistBody.innerHTML = `<div class="wish-empty"><span class="empty-mark" aria-hidden="true">空</span><h3>还没有想吃的？</h3><p>在菜单里看到心动的菜，点一下小爱心，它就会住到这里。${authState.user ? "已登录：清单会同步到云端。" : "未登录：只存在这台设备上，登录后可同步。"}</p><button class="btn btn-primary btn-small" type="button" data-wish-browse>去菜单逛逛 ${icon("arrow")}</button></div>`;
      return;
    }
    wishlistBody.innerHTML = `<ul class="wish-list">${items.map((dish) => `<li class="wish-item"><button class="wish-open" type="button" data-wish-open="${dish.id}"><span class="wish-icon" aria-hidden="true">${dish.icon}</span><span class="wish-text"><strong>${dish.name}</strong><small>${dish.region}</small></span></button><button class="wish-remove" type="button" data-wish-remove="${dish.id}" aria-label="从想吃清单移除${dish.name}">移除</button></li>`).join("")}</ul><p class="wishlist-foot">点菜名看详情，点「移除」就把它放下。${authState.user ? "已登录：清单会同步到云端。" : "清单保存在这台设备上；登录后可以同步。"}</p>`;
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
    renderDishLocal(detailDish);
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
    const progressBar = $("#scrollProgressBar");
    const updateProgress = () => {
      if (!progressBar) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progressBar.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
    };
    window.addEventListener("scroll", () => { header.classList.toggle("is-scrolled", window.scrollY > 8); updateProgress(); }, { passive: true });
    window.addEventListener("resize", updateProgress);
    header.classList.toggle("is-scrolled", window.scrollY > 8);
    updateProgress();

    $("#openWishlist").addEventListener("click", openWishlist);
    $("#wishlistClose").addEventListener("click", () => closeDialog(wishlistDialog));
    $("#deciderClose").addEventListener("click", () => closeDialog(decider));
    $$("[data-close-dish]").forEach((button) => button.addEventListener("click", () => closeDialog(dishDialog)));
    $("#shuffleToday").addEventListener("click", shuffleHero);
    $("#acceptToday").addEventListener("click", () => { if (heroDish) acceptDish(heroDish); });
    [decider, dishDialog, wishlistDialog, accountDialog, reportDialog].forEach((dialog) => {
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
          ${localHintForDish(dish)}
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
    let pool = toolDishes.filter(quickMoodFilter(quickState.mood));
    let relaxed = false;
    if (quickState.style !== "any") {
      const narrowed = pool.filter(quickStyleFilter(quickState.style));
      if (narrowed.length) pool = narrowed; else relaxed = true;
    }
    if (!pool.length) { pool = toolDishes; relaxed = true; }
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
    wheelState.items = sample(toolDishes, 6);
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
    const frontCount = toolDishes.filter(pair.front.match).length;
    const backCount = toolDishes.filter(pair.back.match).length;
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
      const pool = toolDishes.filter(face.match);
      const chosen = pick(pool.length ? pool : toolDishes);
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
      diceState.items = sample(toolDishes, 6);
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
    const pool = toolDishes.filter(theme.match);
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
    duelState.items = sample(toolDishes, 4);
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
      const pool = toolDishes.filter(fortune.match);
      const chosen = pick(pool.length ? pool : toolDishes);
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
  const COMBO_SIDES = COMBO_SIDE_NAMES.map((name) => toolDishes.find((dish) => dish.name === name)).filter(Boolean);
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
    let pool = toolDishes.filter(comboMoodFilter(comboState.mood));
    if (comboState.meal === "late") {
      const lateFriendly = pool.filter((dish) => isWarm(dish) || dish.kind === "light" || /饺|馄饨|面|粉|粥|豆腐|烧麦/.test(dish.name));
      if (lateFriendly.length >= 3) pool = lateFriendly;
    }
    return pool.length ? pool : toolDishes;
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
    if (!sidePool.length) sidePool = toolDishes.filter((dish) => dish.id !== main.id);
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
      base = toolDishes.filter(isVegFriendly);
      if (cfg.taste === "light") {
        const lightVeg = base.filter((dish) => dish.kind === "light");
        if (lightVeg.length >= count) base = lightVeg;
      }
    } else {
      base = toolDishes.filter(plannerTasteFilter(cfg.taste));
    }
    let pool = base.filter((dish) => passesDiet(dish, cfg.diets));
    let relaxedTaste = false;
    if (pool.length < count) {
      const dietOnly = toolDishes.filter((dish) => passesDiet(dish, cfg.diets));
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
    dice: { kicker: "开饭 · 摇骰子", title: "一点定胜负", sub: "六个选项，六种点数。骰子落地，今天就跟它走。", render: () => { diceState.busy = false; diceState.items = sample(toolDishes, 6); renderDice(); } },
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

  /* ======================================================================
     Guangzhou city runtime
     ====================================================================== */
  const MEAL_TEXT = { breakfast: "早餐 / 早茶", lunch: "午餐", tea: "下午茶", dinner: "晚餐", late: "夜宵", any: "这一顿" };
  const PARTY_TEXT = { any: "不挑场合", solo: "一个人", couple: "两个人", friends: "朋友聚餐", family: "家人", date: "约会", business: "商务" };
  const MOOD_TEXT = { all: "都能吃", local: "老广日常", cantonese: "老广日常", spicy: "辣一点", warm: "暖胃热乎", world: "异国风味", light: "轻食咖啡" };
  const DIET_TEXT = { noSpicy: "不吃辣", noSeafood: "不吃海鲜", veg: "素食" };
  const BUDGET_TEXT = { 1: "¥30 内", 2: "¥60 内", 3: "¥100 内", 4: "¥200 内", 5: "¥200 以上", 9: "不限" };
  const BUDGET_CAPS = { 1: 30, 2: 60, 3: 100, 4: 200 };
  const WORLD_GROUP_KEYS = new Set(["japanese", "korean", "thai_viet", "southeast_asian", "south_asian", "middle_east", "african", "european", "american"]);
  const LOCAL_GROUP_KEYS = new Set(["cantonese", "chaoshan", "hakka", "hunan", "sichuan", "yunnan", "northern"]);
  const GOOD_FOR_TEXT = { solo: "一个人", couple: "两个人", friends: "朋友", family: "家人", date: "约会", business: "商务", night: "夜宵" };
  const DEFAULT_CITY_PLACEHOLDER = `<div class="city-placeholder"><span class="city-placeholder-mark" aria-hidden="true">?</span><h3>选好上面几项，<br>今天这一顿就有方向了。</h3><p>开饭会先看你的片区，再看时段和胃口，最后给出一道在广州能吃到、也有明确去处的菜。</p></div>`;

  function escHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"\']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
  }
  function numberOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  function cityDateLabel(now) {
    const raw = String(now || "").slice(0, 10).split("-").map(Number);
    if (raw.length !== 3 || raw.some(Number.isNaN)) return "";
    const wd = "日一二三四五六"[new Date(Date.UTC(raw[0], raw[1] - 1, raw[2])).getUTCDay()];
    return `${raw[1]}月${raw[2]}日 · 周${wd}`;
  }
  function guessMealByHour(hour = new Date().getHours()) {
    if (hour >= 5 && hour < 11) return "breakfast";
    if (hour >= 11 && hour < 14) return "lunch";
    if (hour >= 14 && hour < 17) return "tea";
    if (hour >= 17 && hour < 21) return "dinner";
    return "late";
  }
  function groupLabelFor(key) { const group = CITY_STATE.groupByKey.get(key); return group ? group.label : key; }
  function groupEmojiFor(key) { const group = CITY_STATE.groupByKey.get(key); return group ? group.emoji : "🍽️"; }
  function groupKeyForDish(dish) { return dish.group_key || CITY_STATE.regionGroups[dish.region] || ""; }
  function areasForGroup(group) { return CITY_STATE.areas.filter((area) => Array.isArray(area.groups) && area.groups.includes(group)); }
  function bestAreaForGroup(group) {
    const candidates = areasForGroup(group);
    if (!candidates.length) return null;
    const scored = candidates.map((area) => ({ area, count: CITY_STATE.venues.filter((venue) => venue.group_key === group && venue.area_slug === area.slug).length }));
    scored.sort((a, b) => b.count - a.count || (a.area.price_level - b.area.price_level));
    return scored[0].area;
  }
  function firstAreaForGroup(group) { return bestAreaForGroup(group); }
  function localHintForDish(dish) {
    const group = groupKeyForDish(dish);
    if (!group) return "";
    const area = bestAreaForGroup(group);
    if (!area) return "";
    const venue = CITY_STATE.venues.find((item) => item.group_key === group && item.area_slug === area.slug);
    return `<span class="result-local">${icon("pin")}广州去哪吃：${escHtml(area.name)}${venue ? " · " + escHtml(venue.name) : ""}</span>`;
  }
  function renderDishLocal(dish) {
    const box = $("#dishDetailLocal");
    if (!box) return;
    const group = groupKeyForDish(dish);
    const areas = areasForGroup(group).slice().sort((a, b) => {
      const ac = CITY_STATE.venues.filter((v) => v.group_key === group && v.area_slug === a.slug).length;
      const bc = CITY_STATE.venues.filter((v) => v.group_key === group && v.area_slug === b.slug).length;
      return bc - ac;
    }).slice(0, 3);
    if (!areas.length) { box.innerHTML = ""; box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<span class="dish-local-title">${icon("pin")} 在广州，去这些片区找「${escHtml(groupLabelFor(group))}」</span><div class="dish-local-list">${areas.map((area) => `<button class="dish-local-btn" type="button" data-jump-area="${escHtml(area.slug)}">${escHtml(area.name)}</button>`).join("")}</div>`;
  }
  function currentCityEvents() {
    const parts = String(CITY_STATE.now || "").slice(0, 10).split("-").map(Number);
    const today = parts.length === 3 && !parts.some(Number.isNaN) ? `${parts[0]}-${String(parts[1]).padStart(2, "0")}-${String(parts[2]).padStart(2, "0")}` : "";
    return (CITY_STATE.events || []).filter((event) => !today || (event.start_date <= today && event.end_date >= today));
  }
  function renderSourceList() {
    const list = $("#sourceList");
    if (!list) return;
    list.innerHTML = (CITY_STATE.sources || []).map((source) => {
      if (typeof source === "string") return `<li><a href="${escHtml(source)}" target="_blank" rel="noopener noreferrer">${escHtml(source)}</a></li>`;
      return `<li><a href="${escHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escHtml(source.title || source.url)}</a></li>`;
    }).join("");
  }
  function updateCityCounts() {
    const stats = CITY_STATE.stats || {};
    const areaCount = stats.areas || CITY_STATE.areas.length;
    const venueCount = stats.venues || CITY_STATE.venues.length;
    const districtCount = stats.districts || new Set(CITY_STATE.areas.map((area) => area.district).filter(Boolean)).size;
    $$("[data-area-count]").forEach((el) => { el.textContent = String(areaCount); });
    $$("[data-venue-count]").forEach((el) => { el.textContent = String(venueCount); });
    $$("[data-district-count]").forEach((el) => { el.textContent = String(districtCount); });
    const foot = $("#footUpdated");
    if (foot) {
      const stamp = String(CITY_STATE.generatedAt || "").slice(0, 10).replace(/-/g, ".");
      foot.textContent = stamp ? `数据更新于 ${stamp}` : "数据持续核对中";
    }
  }
  function renderCityContext() {
    const w = CITY_STATE.weather;
    const weatherEl = $("#almanacWeather");
    const contextEl = $("#cityContextText");
    const goodEl = $("#almanacGood");
    const activeEvents = currentCityEvents();
    const temp = w ? numberOrNull(w.temperature) : null;
    const feel = w ? numberOrNull(w.apparent) : null;
    const rain = w ? numberOrNull(w.rain_probability) : null;
    if (weatherEl) weatherEl.textContent = w && temp !== null ? `${Math.round(temp)}°C ${w.label || ""}` : "广州 · 好好吃饭";
    let line = "";
    if (w && temp !== null) {
      line = `广州 · ${escHtml(cityDateLabel(CITY_STATE.now))} · ${escHtml(w.icon || "🌡️")} ${escHtml(w.label || "天气多变")} ${Math.round(temp)}°C`;
      if (feel !== null) line += `（体感 ${Math.round(feel)}°C）`;
      if (w.low != null && w.high != null) line += ` · 今日 ${Math.round(Number(w.low))}–${Math.round(Number(w.high))}°C`;
      if (rain !== null) line += ` · 降雨概率 ${Math.round(rain)}%`;
    } else {
      line = `广州 · ${escHtml(cityDateLabel(CITY_STATE.now))} · 今天也要好好吃饭`;
    }
    if (activeEvents.length) {
      const event = activeEvents[0];
      const canJump = CITY_STATE.areaBySlug.has("wanbo");
      line += ` <a class="city-event-link" href="#areas"${canJump ? ` data-jump-area="wanbo"` : ""}>这周：${escHtml(event.title)}（${escHtml(event.time_note || "进行中")} · ${escHtml(event.venue || "广州")}）→</a>`;
    }
    if (contextEl) contextEl.innerHTML = line;
    if (goodEl) {
      if (temp !== null && temp <= 18) goodEl.textContent = "饮啖热汤，慢慢叹";
      else if (rain !== null && rain >= 40) goodEl.textContent = "带把伞，吃碗热粉";
      else if (temp !== null && temp >= 28) goodEl.textContent = "食得清爽，饮多杯水";
      else goodEl.textContent = "好好吃饭，慢慢叹";
    }
    renderSourceList();
  }
  function applyCityBootstrap(data) {
    CITY_STATE.groups = Array.isArray(data.groups) ? data.groups : [];
    CITY_STATE.groupByKey = new Map(CITY_STATE.groups.map((group) => [group.key, group]));
    CITY_STATE.areas = (Array.isArray(data.areas) ? data.areas : []).map((area) => ({ ...area, groups: Array.isArray(area.groups) ? area.groups : (Array.isArray(area.cuisine_groups) ? area.cuisine_groups : []), good_for: Array.isArray(area.good_for) ? area.good_for : [] }));
    CITY_STATE.areaBySlug = new Map(CITY_STATE.areas.map((area) => [area.slug, area]));
    CITY_STATE.venues = Array.isArray(data.venues) ? data.venues : [];
    CITY_STATE.daily = Array.isArray(data.daily_dishes) ? data.daily_dishes : [];
    CITY_STATE.worlds = Array.isArray(data.worlds) ? data.worlds : [];
    CITY_STATE.sources = Array.isArray(data.sources) ? data.sources : [];
    CITY_STATE.events = Array.isArray(data.events) ? data.events : [];
    CITY_STATE.weather = data.weather || null;
    CITY_STATE.stats = data.stats || {};
    CITY_STATE.regionGroups = data.region_groups || {};
    CITY_STATE.generatedAt = data.generated_at || "";
    CITY_STATE.now = data.now || new Date().toISOString();
    CITY_STATE.suggestedMeal = data.suggested_meal || guessMealByHour(Number(data.hour ?? new Date().getHours()));
    CITY_STATE.api = Boolean(data.api);
    const dailyById = new Map(CITY_STATE.daily.map((dish) => [dish.id, dish]));
    for (const dish of MENU) {
      const meta = dailyById.get(dish.id);
      dish.group_key = (meta && meta.group_key) || CITY_STATE.regionGroups[dish.region] || "";
      dish.daily = Boolean(meta);
      dish.dailyFlags = meta ? (meta.flags || []) : [];
      dish.priceTier = meta ? meta.price_tier : null;
    }
    toolDishes = CITY_STATE.daily.map((meta) => MENU[meta.id]).filter(Boolean);
    if (!toolDishes.length) toolDishes = MENU;
    CITY_STATE.ready = true;
    updateCityCounts();
    renderCityContext();
  }
  async function loadCityData() {
    let data = null;
    const staticHost = /(^|\.)github\.io$/i.test(location.hostname);
    if (!staticHost) {
      try {
        const res = await fetch("api/bootstrap", { headers: { Accept: "application/json" }, credentials: "same-origin" });
        const type = res.headers.get("content-type") || "";
        if (res.ok && type.includes("application/json")) {
          const payload = await res.json();
          if (payload && payload.ok && Array.isArray(payload.areas)) { data = payload; data.api = true; }
        }
      } catch (_) { /* static mirrors fall back to the bundled snapshot */ }
    }
    if (!data) {
      try {
        const res = await fetch(`data/guangzhou.json?v=${BUILD}`, { headers: { Accept: "application/json" } });
        if (res.ok) { const payload = await res.json(); if (payload && Array.isArray(payload.areas)) data = payload; }
      } catch (_) { data = null; }
    }
    if (!data) { CITY_STATE.ready = true; return false; }
    applyCityBootstrap(data);
    return true;
  }

  function populateCityAreaSelect() {
    const select = $("#cityArea");
    if (!select) return;
    const byDistrict = new Map();
    for (const area of CITY_STATE.areas) {
      const district = area.district || "广州";
      if (!byDistrict.has(district)) byDistrict.set(district, []);
      byDistrict.get(district).push(area);
    }
    let html = `<option value="">全广州 · 不限片区</option>`;
    for (const [district, areas] of byDistrict) {
      html += `<optgroup label="${escHtml(district)}">${areas.map((area) => `<option value="${escHtml(area.slug)}">${escHtml(area.name)}</option>`).join("")}</optgroup>`;
    }
    select.innerHTML = html;
    select.value = cityState.area;
  }
  function syncCityControls() {
    $$("[data-city-field]", $("#cityForm")).forEach((chip) => {
      const field = chip.dataset.cityField; const value = chip.dataset.cityValue;
      const on = field === "budget" ? String(cityState.budget) === value : cityState[field] === value;
      chip.setAttribute("aria-pressed", String(on));
      chip.classList.toggle("is-active", on);
    });
    $$("[data-city-diet]", $("#cityForm")).forEach((chip) => {
      const on = cityState.diets.has(chip.dataset.cityDiet);
      chip.setAttribute("aria-pressed", String(on));
      chip.classList.toggle("is-active", on);
    });
  }
  function renderCityForm() {
    if (!cityState.mealReady) { cityState.meal = CITY_STATE.suggestedMeal || guessMealByHour(); cityState.mealReady = true; }
    populateCityAreaSelect();
    syncCityControls();
  }
  function resetCityResult() {
    const out = $("#cityResult");
    if (!out) return;
    cityState.pick = null; cityState.exclude = [];
    out.classList.remove("is-loading", "is-ready");
    out.innerHTML = DEFAULT_CITY_PLACEHOLDER;
  }



  function localMoodMatches(dish, mood) {
    const group = dish.group_key; const flags = dish.flags || [];
    if (mood === "local" || mood === "cantonese") return ["cantonese", "chaoshan", "hakka"].includes(group);
    if (mood === "spicy") return flags.includes("spicy");
    if (mood === "warm") return flags.includes("warm");
    if (mood === "world") return WORLD_GROUP_KEYS.has(group);
    if (mood === "light") return group === "light" || flags.includes("light");
    return true;
  }
  function localDietMatches(dish, diets) {
    const flags = dish.flags || [];
    if (diets.includes("noSpicy") && flags.includes("spicy")) return false;
    if (diets.includes("noSeafood") && flags.includes("seafood")) return false;
    if (diets.includes("veg") && !flags.includes("veg")) return false;
    return true;
  }
  function budgetCapFor(value) { return BUDGET_CAPS[Number(value)] || null; }
  function venuePriceMid(venue) {
    const min = numberOrNull(venue && venue.price_min); const max = numberOrNull(venue && venue.price_max);
    if (min === null && max === null) return null;
    if (min === null) return max;
    if (max === null) return min;
    return (min + max) / 2;
  }
  function groupHasVenueLocal(group, areaSlug, cap) {
    return CITY_STATE.venues.some((venue) => {
      if (venue.group_key !== group) return false;
      if (areaSlug && venue.area_slug !== areaSlug) return false;
      if (cap !== null) { const mid = venuePriceMid(venue); return mid !== null && mid <= cap; }
      return true;
    });
  }
  function localSceneAllowed(req) {
    let party = req.party || "any";
    const people = Math.max(1, Number(req.people) || 1);
    if (party === "solo" && people > 1) party = "any";
    if (party === "couple") return ["date", "couple"];
    if (party === "date") return ["date"];
    if (["friends", "family", "business"].includes(party)) return [party];
    return [];
  }
  function localGroupHasFit(group, areaSlug, allowed, cap = null) {
    return CITY_STATE.venues.some((venue) => venue.group_key === group && (!areaSlug || venue.area_slug === areaSlug) && (venue.good_for || []).some((value) => allowed.includes(value)) && (cap === null || (venuePriceMid(venue) !== null && venuePriceMid(venue) <= cap)));
  }
  function peoplePartyText(req) {
    const n = Math.max(1, Number(req.people) || 1);
    const party = req.party || "any";
    if (party === "solo") return "一个人";
    if (party === "couple" && n === 2) return "两个人";
    if (party === "any") return n === 1 ? "一个人" : n + " 人";
    return n + " 人，" + (PARTY_TEXT[party] || party);
  }
  function venueForLocal(dish, req, area, cap = null) {
    let list = CITY_STATE.venues.filter((venue) => venue.group_key === dish.group_key);
    if (!list.length) return null;
    if (area) {
      const inArea = list.filter((venue) => venue.area_slug === area.slug);
      if (!inArea.length) return null;
      list = inArea;
    } else {
      const tagged = list.filter((venue) => (CITY_STATE.areaBySlug.get(venue.area_slug)?.groups || []).includes(venue.group_key));
      if (tagged.length) list = tagged;
    }
    if (cap !== null) {
      const fits = list.filter((venue) => { const mid = venuePriceMid(venue); return mid !== null && mid <= cap; });
      if (!fits.length) return null;
      list = fits;
    }
    if (req.meal !== "any") { const mealMatch = list.filter((venue) => (venue.meals || []).includes(req.meal)); if (mealMatch.length) list = mealMatch; }
    let party = req.party || "any";
    const people = Math.max(1, Number(req.people) || 1);
    if (party === "solo" && people > 1) party = "any";
    let allowed = null;
    if (party === "couple") allowed = ["couple", "date"];
    else if (party === "date") allowed = ["date"];
    else if (["friends", "family", "business"].includes(party)) allowed = [party];
    if (allowed) {
      const partyMatch = list.filter((venue) => (venue.good_for || []).some((value) => allowed.includes(value)));
      if (partyMatch.length) list = partyMatch;
    }
    if (people >= 5 && ["any", "friends", "family", "business"].includes(party)) {
      const groupFriendly = list.filter((venue) => (venue.good_for || []).some((value) => ["friends", "family", "business"].includes(value)));
      if (groupFriendly.length) list = groupFriendly;
    } else if (people === 1 && ["any", "solo"].includes(party)) {
      const soloFriendly = list.filter((venue) => (venue.good_for || []).includes("solo"));
      if (soloFriendly.length) list = soloFriendly;
    }
    const high = list.filter((venue) => venue.confidence === "high");
    if (high.length) list = high;
    return pick(list);
  }
  function weightedPickLocal(list, weightFn) {
    const weights = list.map((item) => Math.max(1, Math.round(weightFn(item) * 10)));
    const total = weights.reduce((sum, value) => sum + value, 0);
    let target = randomInt(total);
    for (let i = 0; i < list.length; i += 1) {
      target -= weights[i];
      if (target < 0) return list[i];
    }
    return list[list.length - 1];
  }
  function cityWhyLocal(req, dish, venue, area, flags = null) {
    const parts = [];
    const mealOk = !flags || flags.useMeal; const moodOk = !flags || flags.useMood; const budgetOk = !flags || flags.useBudget;
    if (req.area && area) parts.push("在" + area.name + "附近");
    if (req.meal !== "any") parts.push(mealOk ? (MEAL_TEXT[req.meal] || "这一顿") : "时段先不设限");
    parts.push(peoplePartyText(req));
    if (req.mood !== "all") parts.push(moodOk ? ("想吃" + (MOOD_TEXT[req.mood] || req.mood)) : "口味方向先不设限");
    if (Number(req.budget) !== 9) parts.push(budgetOk ? ("人均控制在 " + (BUDGET_TEXT[req.budget] || "")) : "预算先不设限");
    if (req.diets.length) parts.push("避开" + req.diets.map((key) => DIET_TEXT[key] || key).join("、"));
    const lead = parts.length ? parts.join("，") : "今天不知道吃什么";
    if (venue) return lead + "。先从「" + dish.name + "」开始；同菜系门店可先去" + (area && area.name ? area.name + "的" : "") + venue.name + "，具体菜品与营业以门店为准。";
    if (area) return lead + "。先从「" + dish.name + "」开始，到" + area.name + "一带找一家" + groupLabelFor(dish.group_key) + "（具体门店以地图为准）。";
    return lead + "。先从「" + dish.name + "」开始，这是一道在广州日常吃得到的" + groupLabelFor(dish.group_key) + "。";
  }
  function localCityPick(payload) {
    const req = { area: payload.area || "", meal: payload.meal || "any", party: payload.party || "any", people: Math.max(1, Math.min(20, Number(payload.people) || 1)), mood: payload.mood || "all", budget: Number(payload.budget) || 9, diets: Array.isArray(payload.diets) ? payload.diets : [], excludes: Array.isArray(payload.exclude) ? payload.exclude : [] };
    const requestedArea = CITY_STATE.areaBySlug.get(req.area) || null;
    const sceneAllowed = localSceneAllowed(req);
    const sceneRequired = sceneAllowed.length > 0 && CITY_STATE.venues.some((venue) => (venue.good_for || []).some((value) => sceneAllowed.includes(value)));
    const groupPeopleAllowed = req.people >= 5 && ["any", "friends", "family", "business"].includes(req.party) ? ["friends", "family", "business"] : [];
    const groupPeopleRequired = groupPeopleAllowed.length > 0 && CITY_STATE.venues.some((venue) => (venue.good_for || []).some((value) => groupPeopleAllowed.includes(value)));
    const stageFlags = [[1,1,1,1],[1,0,1,1],[1,1,0,1],[1,0,0,1],[1,1,1,0],[1,0,1,0],[1,1,0,0],[1,0,0,0],[0,1,1,1],[0,0,1,1],[0,1,0,1],[0,0,0,1],[0,1,1,0],[0,0,1,0],[0,1,0,0],[0,0,0,0]];
    let flags = null; let candidates = [];
    for (const [useArea, useBudget, useMeal, useMood] of stageFlags) {
      const areaSlug = useArea && requestedArea ? requestedArea.slug : null;
      const cap = useBudget ? budgetCapFor(req.budget) : null;
      const list = CITY_STATE.daily.filter((dish) => {
        if (!localDietMatches(dish, req.diets)) return false;
        if (areaSlug && !requestedArea.groups.includes(dish.group_key)) return false;
        if (useBudget && req.budget !== 9 && Number(dish.price_tier || 2) > req.budget) return false;
        if (areaSlug || cap !== null) { if (!groupHasVenueLocal(dish.group_key, areaSlug, cap)) return false; }
        if (sceneRequired && !localGroupHasFit(dish.group_key, areaSlug, sceneAllowed, cap)) return false;
        if (groupPeopleRequired && !localGroupHasFit(dish.group_key, areaSlug, groupPeopleAllowed, cap)) return false;
        if (useMeal && req.meal !== "any" && !(dish.meals || []).includes(req.meal)) return false;
        if (useMood && !localMoodMatches(dish, req.mood)) return false;
        return true;
      });
      if (list.length) { flags = { useArea, useBudget, useMeal, useMood }; candidates = list; break; }
    }
    if (!flags) return { ok: false, message: "这个组合暂时没有合适的广州日常菜，换个条件再试试。" };
    const { useArea, useBudget, useMeal, useMood } = flags;
    const relaxed = [];
    if (requestedArea && !useArea) relaxed.push("片区");
    if (req.budget !== 9 && !useBudget) relaxed.push("预算");
    if (req.meal !== "any" && !useMeal) relaxed.push("时段");
    if (req.mood !== "all" && !useMood) relaxed.push("口味方向");
    const cap = useBudget ? budgetCapFor(req.budget) : null;
    const outArea = useArea ? requestedArea : null;
    if (outArea || cap !== null) {
      const supported = candidates.filter((dish) => venueForLocal(dish, req, outArea, cap));
      if (supported.length) candidates = supported;
    }
    if (["lunch", "dinner", "late"].includes(req.meal)) { const nonSweet = candidates.filter((dish) => roleOf(dish) !== "sweet"); if (nonSweet.length) candidates = nonSweet; }
    const fresh = candidates.filter((dish) => !req.excludes.includes(dish.id));
    const pool = fresh.length ? fresh : candidates.slice();
    const weight = (dish) => {
      let value = Math.max(1, Number(dish.daily_score || 1));
      if (outArea && outArea.groups.includes(dish.group_key)) value *= 1.35;
      if (venueForLocal(dish, req, outArea, cap)) value *= 1.5;
      if (req.budget !== 9 && !useBudget) value *= Math.max(0.35, 1 - (Number(dish.price_tier || 2) - 1) * 0.18);
      if (["lunch", "dinner", "late"].includes(req.meal) && roleOf(dish) === "sweet") value *= 0.35;
      return value;
    };
    const chosen = []; const working = pool.slice();
    while (chosen.length < 3 && working.length) {
      const next = weightedPickLocal(working, weight);
      chosen.push(next);
      working.splice(working.indexOf(next), 1);
    }
    if (chosen.length < 3) {
      for (const dish of candidates) { if (chosen.length >= 3) break; if (!chosen.some((item) => item.id === dish.id)) chosen.push(dish); }
    }
    const items = chosen.map((dish) => {
      const venue = venueForLocal(dish, req, outArea, cap);
      let area = venue ? CITY_STATE.areaBySlug.get(venue.area_slug) : (useArea ? requestedArea : null);
      if (!area) area = CITY_STATE.areas.find((entry) => entry.groups.includes(dish.group_key)) || null;
      return { dish, venue: venue || null, area: area || null };
    });
    const main = items[0];
    if (sceneAllowed.length && main.venue && !(main.venue.good_for || []).some((value) => sceneAllowed.includes(value)) && !relaxed.includes("场景")) relaxed.push("场景");
    if (groupPeopleRequired && main.venue && !(main.venue.good_for || []).some((value) => groupPeopleAllowed.includes(value)) && !relaxed.includes("人数")) relaxed.push("人数");
    main.why = cityWhyLocal(req, main.dish, main.venue, main.area, flags);
    for (let i = 1; i < items.length; i += 1) items[i].why = "这是同一组条件里的另一个顺路选择。";
    return { ok: true, source: "local", request: req, dish: main.dish, venue: main.venue, area: main.area, why: main.why, relaxed, alternatives: items.slice(1) };
  }
  function cityPickSummaryText(req) {
    const parts = [];
    if (req.area) { const area = CITY_STATE.areaBySlug.get(req.area); if (area) parts.push(area.name); }
    if (req.meal && req.meal !== "any") parts.push(MEAL_TEXT[req.meal] || req.meal);
    parts.push(peoplePartyText(req));
    if (req.mood && req.mood !== "all") parts.push(MOOD_TEXT[req.mood] || req.mood);
    if (Number(req.budget) !== 9) parts.push("人均 " + (BUDGET_TEXT[req.budget] || ""));
    if (Array.isArray(req.diets) && req.diets.length) parts.push(req.diets.map((key) => DIET_TEXT[key] || key).join("、"));
    return parts.join(" · ") || "全广州 · 都能吃";
  }
  function cityBillText(venue, people) {
    if (!venue) return "";
    const n = Math.max(1, Number(people) || 1);
    const min = numberOrNull(venue.price_min); const max = numberOrNull(venue.price_max);
    if (min !== null && max !== null) return "按 " + n + " 人参考 ¥" + Math.round(min * n) + "–" + Math.round(max * n);
    if (min !== null) return "按 " + n + " 人参考 ¥" + Math.round(min * n) + " 起";
    if (max !== null) return "按 " + n + " 人参考 ¥" + Math.round(max * n) + " 内";
    return "按 " + n + " 人 · 人均以门店为准";
  }
  function cityFitText(venue) {
    const list = Array.isArray(venue && venue.good_for) ? venue.good_for : [];
    if (!list.length) return "";
    return "适合：" + list.slice(0, 4).map((key) => GOOD_FOR_TEXT[key] || key).join(" / ");
  }
  function cityVenuePriceText(venue) {
    if (!venue) return "";
    const min = numberOrNull(venue.price_min); const max = numberOrNull(venue.price_max);
    if (min !== null && max !== null) return `人均约 ¥${Math.round(min)}–${Math.round(max)}`;
    if (min !== null) return `人均约 ¥${Math.round(min)} 起`;
    if (max !== null) return `人均约 ¥${Math.round(max)} 内`;
    return "人均以门店为准";
  }
  function amapSearchUrl(keyword) { return `https://uri.amap.com/search?keyword=${encodeURIComponent(String(keyword) + " 广州")}&city=${encodeURIComponent("广州")}`; }
  async function runCityPick(excludeIds = []) {
    if (cityState.loading) return;
    if (!CITY_STATE.ready) { toast("广州数据还在路上，稍等一下再试。"); return; }
    cityState.loading = true;
    const go = $("#cityGo"); const out = $("#cityResult"); const form = $("#cityForm");
    if (go) go.disabled = true;
    if (form) form.setAttribute("aria-busy", "true");
    if (out) { out.classList.remove("is-ready"); out.classList.add("is-loading"); out.innerHTML = `<div class="city-loading" role="status"><span class="city-spinner" aria-hidden="true"></span><span>正在按广州现实翻菜单…</span></div>`; }
    const payload = { area: cityState.area, meal: cityState.meal, party: cityState.party, people: Number(cityState.people) || 1, mood: cityState.mood, budget: Number(cityState.budget), diets: Array.from(cityState.diets), exclude: excludeIds };
    let result = null; let failure = "";
    if (CITY_STATE.api) {
      try {
        const res = await fetch("api/decisions/pick", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", body: JSON.stringify(payload) });
        const data = await res.json();
        if (res.ok && data.ok) result = data; else failure = (data && data.message) || "这次没选出来，换个条件试试。";
      } catch (_) { failure = ""; }
    }
    if (!result && !failure) result = localCityPick(payload);
    cityState.loading = false;
    if (go) go.disabled = false;
    if (form) form.setAttribute("aria-busy", "false");
    if (!out) return;
    if (!result || !result.ok) {
      out.classList.remove("is-loading");
      out.innerHTML = `<div class="city-placeholder"><span class="city-placeholder-mark" aria-hidden="true">!</span><h3>${escHtml(failure || (result && result.message) || "这个组合暂时没选出来。")}</h3><p>换一个片区、时段或预算再试一次。开饭不会放弃你的胃。</p></div>`;
      return;
    }
    const items = [{ dish: result.dish, venue: result.venue || null, area: result.area || null, why: result.why || "" }];
    for (const alt of result.alternatives || []) items.push({ dish: alt.dish, venue: alt.venue || null, area: alt.area || null, why: alt.why || "这是同一组条件里的另一个顺路选择。" });
    cityState.pick = { items, index: 0, relaxed: result.relaxed || [], request: result.request || payload, source: result.source || (CITY_STATE.api ? "api" : "local") };
    cityState.exclude = excludeIds.slice();
    renderCityPick();
  }
  function renderCityPick() {
    const pk = cityState.pick; const out = $("#cityResult");
    if (!pk || !out) return;
    const item = pk.items[pk.index] || pk.items[0];
    if (!item) return;
    const dish = item.dish; const venue = item.venue; const area = item.area;
    const accepted = Boolean(acceptedDish() && saved.accepted.id === dish.id);
    const group = groupKeyForDish(dish);
    const groupLabel = dish.group_label || groupLabelFor(group);
    let placeHtml;
    if (venue) {
      const price = cityVenuePriceText(venue);
      const pickPeople = Math.max(1, Number(pk.request && pk.request.people) || Number(cityState.people) || 1);
      const bill = cityBillText(venue, pickPeople); const fit = cityFitText(venue);
      placeHtml = `<div class="pick-place"><div class="pick-place-label">去哪吃 · 同菜系参考</div><div class="pick-place-title"><strong>${escHtml(venue.name)}</strong><span>${escHtml(venue.cuisine_label || groupLabel)}${venue.area_name ? " · " + escHtml(venue.area_name) : ""}</span></div>${venue.address ? `<span class="pick-address">${escHtml(venue.address)}</span>` : ""}<div class="pick-place-meta"><span>${escHtml(price)}</span><span class="pick-bill">${escHtml(bill)}</span>${fit ? `<span class="pick-fit">${escHtml(fit)}</span>` : ""}${venue.metro ? `<span>${escHtml(venue.metro)}</span>` : ""}${venue.must_try && venue.must_try.length ? `<span>可以试：${escHtml(venue.must_try.slice(0, 2).join("、"))}</span>` : ""}</div><a class="pick-map" href="${escHtml(amapSearchUrl(venue.name))}" target="_blank" rel="noopener noreferrer">高德地图查路线 ↗</a></div>`;
    } else {
      placeHtml = `<div class="pick-place"><div class="pick-place-label">去哪吃 · 同菜系参考</div><div class="pick-place-title"><strong>${escHtml(area ? area.name : "广州")}一带</strong><span>${escHtml(groupLabel)}</span></div><span class="pick-address">${area && area.metro ? "地铁：" + escHtml(area.metro) : "这一带的公开门店样本还不够细，出发前请用地图确认。"}</span><a class="pick-map" href="${escHtml(amapSearchUrl(area ? area.name : "广州 " + groupLabel))}" target="_blank" rel="noopener noreferrer">高德地图搜这一带 ↗</a></div>`;
    }
    const altButtons = pk.items.map((entry, index) => index === pk.index ? "" : `<button class="pick-alt" type="button" data-city-alt="${index}">${escHtml(entry.dish.name)}</button>`).join("");
    const relaxed = pk.relaxed.length ? `<p class="pick-relaxed">条件有点刁钻，开饭悄悄放宽了：${escHtml(pk.relaxed.join("、"))}。</p>` : "";
    out.classList.remove("is-loading");
    out.classList.add("is-ready");
    out.innerHTML = `<div class="pick">
      <div class="pick-head"><span class="pick-badge">开饭替你选了</span><span class="pick-request">${escHtml(cityPickSummaryText(pk.request))}</span></div>
      <p class="pick-why">${escHtml(item.why || "")}</p>
      <div class="pick-dish"><span class="pick-icon" aria-hidden="true">${escHtml(dish.icon || "🍽️")}</span><div class="pick-copy"><span class="pick-kicker">${escHtml(dish.region && dish.region !== (dish.group_label || groupLabel) ? dish.region + " · " + (dish.group_label || groupLabel) : (dish.region || groupLabel))}</span><h3 class="pick-name">${escHtml(dish.name)}</h3><p class="pick-desc">${escHtml(groupEmojiFor(group))} ${escHtml(groupLabel)}${dish.flags && dish.flags.includes("veg") ? " · 素食友好" : ""}${dish.flags && dish.flags.includes("spicy") ? " · 带辣" : ""}${dish.flags && dish.flags.includes("seafood") ? " · 含海鲜" : ""}</p></div></div>
      ${placeHtml}
      <p class="pick-note">门店按同菜系与同片区参考，不代表该店一定供应这道菜；出发前请用高德地图或电话确认。</p>
      ${relaxed}
      <div class="pick-actions"><button class="btn btn-primary btn-small" type="button" data-city-accept ${accepted ? "disabled" : ""}>${accepted ? "已定 ✓" : "就吃这个 " + icon("arrow")}</button><button class="btn btn-outline btn-small" type="button" data-city-again>换一个</button>${area ? `<button class="btn btn-quiet btn-small" type="button" data-jump-area="${escHtml(area.slug)}">看看这个片区</button>` : ""}</div>
      ${altButtons ? `<div class="pick-alts"><span>备选</span>${altButtons}</div>` : ""}
    </div>`;
  }
  function renderCityPlaceholderIfNeeded() {
    const out = $("#cityResult");
    if (out && !cityState.pick) { out.classList.remove("is-loading", "is-ready"); out.innerHTML = DEFAULT_CITY_PLACEHOLDER; }
  }


  const areaView = { filter: "all", showAll: false };
  function areaMatchesFilter(area, filter) {
    const groups = area.groups || [];
    if (filter === "local") return groups.some((group) => LOCAL_GROUP_KEYS.has(group));
    if (filter === "world") return groups.some((group) => WORLD_GROUP_KEYS.has(group));
    if (filter === "night") return (area.good_for || []).includes("night");
    if (filter === "date") return (area.good_for || []).includes("date");
    if (filter === "budget") return Number(area.price_level) <= 2;
    return true;
  }
  function areaVenuePriceText(venue) {
    const min = numberOrNull(venue.price_min); const max = numberOrNull(venue.price_max);
    if (min !== null && max !== null) return `人均 ¥${Math.round(min)}–${Math.round(max)}`;
    if (min !== null) return `人均 ¥${Math.round(min)} 起`;
    return "人均以门店为准";
  }
  function areaCardHTML(area) {
    const index = CITY_STATE.areas.indexOf(area) + 1;
    const venues = CITY_STATE.venues.filter((venue) => venue.area_slug === area.slug);
    const groupTags = (area.groups || []).slice(0, 5).map((group) => `<span class="area-tag">${escHtml(groupLabelFor(group))}</span>`).join("");
    let venueBlock = `<p class="area-empty-venues">这一带还没有收录具体门店样本；先用片区指南去逛，出发前用地图确认。</p>`;
    if (venues.length) {
      venueBlock = `<details class="area-more"><summary><span>这里可落脚的 ${venues.length} 家店</span><span class="area-more-hint">展开</span></summary><ul class="area-venues">${venues.map((venue) => {
        const links = [`<a href="${escHtml(amapSearchUrl(venue.name))}" target="_blank" rel="noopener noreferrer">高德地图 ↗</a>`];
        if (venue.source_url) links.push(`<a href="${escHtml(venue.source_url)}" target="_blank" rel="noopener noreferrer">资料来源 ↗</a>`);
        links.push(`<button type="button" data-open-report="venue" data-report-ref="${escHtml(venue.slug)}" data-report-label="${escHtml(venue.name)}">信息有误</button>`);
        return `<li class="area-venue"><div class="area-venue-head"><span class="area-venue-name">${escHtml(venue.name)}</span><span class="area-venue-price">${escHtml(areaVenuePriceText(venue))}</span></div><span class="area-venue-meta">${escHtml(venue.cuisine_label || groupLabelFor(venue.group_key))}${venue.metro ? " · " + escHtml(venue.metro) : ""}</span>${venue.address ? `<span class="area-venue-address">${escHtml(venue.address)}</span>` : ""}<div class="area-venue-links">${links.join("")}</div></li>`;
      }).join("")}</ul></details>`;
    }
    return `<article class="area-card" id="area-${escHtml(area.slug)}" data-area-card="${escHtml(area.slug)}">
      <div class="area-top"><span class="area-index">${String(index).padStart(2, "0")}</span><span class="area-district">${escHtml(area.district || "广州")}</span></div>
      <h3 class="area-name">${escHtml(area.name)}</h3>
      ${area.metro ? `<p class="area-metro">${icon("pin")}<span>${escHtml(area.metro)}</span></p>` : ""}
      <p class="area-intro">${escHtml(area.intro || "")}</p>
      <div class="area-tags">${groupTags}</div>
      ${venueBlock}
      <div class="area-foot"><a class="area-map-link" href="${escHtml(amapSearchUrl(area.name))}" target="_blank" rel="noopener noreferrer">高德看这一带 ↗</a><button class="area-report-link" type="button" data-open-report="area" data-report-ref="${escHtml(area.slug)}" data-report-label="${escHtml(area.name)}">信息有误</button></div>
    </article>`;
  }
  function renderAreaGuide() {
    const grid = $("#areaGrid");
    if (!grid) return;
    const filtered = CITY_STATE.areas.filter((area) => areaMatchesFilter(area, areaView.filter));
    const limit = areaView.showAll ? filtered.length : 9;
    const visible = filtered.slice(0, limit);
    grid.innerHTML = visible.map(areaCardHTML).join("") || `<p class="area-empty-venues">这个分类暂时没有片区，换一个筛选看看。</p>`;
    const summary = $("#areaSummary");
    if (summary) summary.textContent = `共 ${filtered.length} 个片区 · 当前显示 ${visible.length} 个 · 点开「可落脚的店」看具体门店`;
    $$("#areaFilters [data-area-filter]").forEach((button) => {
      const on = button.dataset.areaFilter === areaView.filter;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", String(on));
    });
    const more = $("#areaMore");
    if (more) {
      more.hidden = filtered.length <= 9;
      more.innerHTML = areaView.showAll ? "收起片区 <span aria-hidden=\"true\">↑</span>" : `展开全部 ${filtered.length} 个片区 <span aria-hidden="true">↓</span>`;
    }
    renderSourceList();
  }
  function focusArea(slug) {
    if (!CITY_STATE.areaBySlug.has(slug)) return;
    if (CITY_STATE.ready) {
      areaView.filter = "all"; areaView.showAll = true; renderAreaGuide();
      window.requestAnimationFrame(() => {
        const card = document.getElementById(`area-${slug}`);
        if (!card) return;
        const details = card.querySelector("details");
        if (details) details.open = true;
        card.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
        card.classList.add("is-highlight");
        window.setTimeout(() => card.classList.remove("is-highlight"), 3200);
      });
    }
  }
  function renderWorldGuide() {
    const grid = $("#worldGrid");
    if (!grid) return;
    const worlds = CITY_STATE.worlds.length ? CITY_STATE.worlds : [];
    grid.innerHTML = worlds.map((world) => {
      const groupSet = new Set(world.groups || []);
      const areaList = CITY_STATE.areas.filter((area) => (area.groups || []).some((group) => groupSet.has(group)));
      const areaScore = (area) => CITY_STATE.venues.filter((venue) => groupSet.has(venue.group_key) && venue.area_slug === area.slug).length * 3 + (area.groups || []).filter((group) => groupSet.has(group)).length;
      const topAreas = areaList.slice().sort((a, b) => areaScore(b) - areaScore(a)).slice(0, 4);
      const samples = CITY_STATE.venues.filter((venue) => groupSet.has(venue.group_key)).slice(0, 4).map((venue) => venue.name);
      return `<article class="world-card"><span class="world-emoji" aria-hidden="true">${escHtml(world.emoji || "🍽️")}</span><h3>${escHtml(world.title)}</h3><p>${escHtml(world.intro || "")}</p><div class="world-areas">${topAreas.map((area) => `<button class="world-area-btn" type="button" data-jump-area="${escHtml(area.slug)}">${escHtml(area.name)}</button>`).join("")}</div>${samples.length ? `<p class="world-samples"><strong>可以先试</strong>${escHtml(samples.join(" · "))}</p>` : ""}</article>`;
    }).join("");
  }


  /* ---------- Accounts: optional cloud sync + personal center ---------- */
  function renderAccountButton() {
    const button = $("#accountBtn"); const label = $("#accountLabel");
    if (!button || !label) return;
    const user = authState.user;
    button.classList.toggle("is-logged-in", Boolean(user));
    label.textContent = user ? "我的开饭" : "登录 / 注册";
    button.setAttribute("aria-label", user ? `已登录 ${user.username}，打开我的开饭` : "登录 / 注册：同步想吃、饭历和口味档案");
  }
  function mergeServerFavorites(favorites) {
    let changed = false;
    for (const fav of favorites || []) {
      if (fav.kind !== "dish") continue;
      const id = Number(fav.ref);
      if (validId(id) && !saved.wishlist.includes(id)) { saved.wishlist.push(id); changed = true; }
    }
    if (changed) { persist(); updateWishUI(); }
  }
  function applyAuthPayload(payload) {
    authState.user = payload.user || null;
    authState.favorites = Array.isArray(payload.favorites) ? payload.favorites : [];
    authState.history = Array.isArray(payload.history) ? payload.history : [];
    authState.preferences = payload.preferences || null;
    authState.available = Boolean(CITY_STATE.api);
    authState.loaded = true;
    if (authState.user) {
      mergeServerFavorites(authState.favorites);
      if (authState.preferences) applyPreferencesToCity(authState.preferences);
    }
    renderAccountButton();
  }
  async function loadAuthState() {
    authState.available = Boolean(CITY_STATE.api);
    if (!CITY_STATE.api) { authState.loaded = true; renderAccountButton(); return; }
    try {
      const res = await fetch("api/me", { headers: { Accept: "application/json" }, credentials: "same-origin" });
      const data = await res.json();
      if (res.ok && data.ok) applyAuthPayload(data);
    } catch (_) { authState.loaded = true; renderAccountButton(); }
  }
  function historyWhen(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }
  function historySourceLabel(source) {
    return ({ city: "广州罗盘", accept: "今日推荐", site: "开饭推荐", tool: "食运工具" })[source] || "开饭推荐";
  }
  function prefAllowedParty(party) { return ["any", "date", "friends", "family", "business"].includes(party) ? party : "any"; }
  function prefFormState() {
    const p = authState.preferences;
    if (p) return { area: p.area || "", meal: p.meal || "dinner", party: prefAllowedParty(p.party), people: Math.max(1, Math.min(8, Number(p.people) || 1)), mood: p.mood || "all", budget: Number(p.budget) || 9, diets: Array.isArray(p.diets) ? p.diets : [] };
    return { area: cityState.area || "", meal: ["breakfast", "lunch", "tea", "dinner", "late"].includes(cityState.meal) ? cityState.meal : "dinner", party: prefAllowedParty(cityState.party), people: Math.max(1, Math.min(8, Number(cityState.people) || 1)), mood: cityState.mood || "all", budget: Number(cityState.budget) || 9, diets: Array.from(cityState.diets) };
  }
  function prefSummaryText(prefs = authState.preferences) {
    if (!prefs) return "还没有保存口味档案。保存后，下次登录会自动带入广州罗盘。";
    const area = prefs.area ? CITY_STATE.areaBySlug.get(prefs.area) : null;
    const parts = [area ? area.name : "全广州", MEAL_TEXT[prefs.meal] || "晚餐", peoplePartyText({ party: prefAllowedParty(prefs.party), people: prefs.people || 1 }), "人均 " + (BUDGET_TEXT[prefs.budget] || "不限")];
    if (Array.isArray(prefs.diets) && prefs.diets.length) parts.push(prefs.diets.map((key) => DIET_TEXT[key] || key).join("、"));
    return parts.join(" · ");
  }
  function prefAreaOptionsHTML(selected) {
    const byDistrict = new Map();
    for (const area of CITY_STATE.areas) { const district = area.district || "广州"; if (!byDistrict.has(district)) byDistrict.set(district, []); byDistrict.get(district).push(area); }
    let html = "<option value=\"\">全广州 · 不限片区</option>";
    for (const [district, areas] of byDistrict) {
      html += `<optgroup label="${escHtml(district)}">${areas.map((area) => `<option value="${escHtml(area.slug)}"${area.slug === selected ? " selected" : ""}>${escHtml(area.name)}</option>`).join("")}</optgroup>`;
    }
    return html;
  }
  function prefOptionsHTML(map, selected) {
    return Object.entries(map).map(([value, label]) => `<option value="${escHtml(value)}"${String(value) === String(selected) ? " selected" : ""}>${escHtml(label)}</option>`).join("");
  }
  function prefFormHTML(p) {
    const meals = { breakfast: MEAL_TEXT.breakfast, lunch: MEAL_TEXT.lunch, tea: MEAL_TEXT.tea, dinner: MEAL_TEXT.dinner, late: MEAL_TEXT.late };
    const parties = { any: PARTY_TEXT.any, date: PARTY_TEXT.date, friends: PARTY_TEXT.friends, family: PARTY_TEXT.family, business: PARTY_TEXT.business };
    const moods = { all: MOOD_TEXT.all, local: MOOD_TEXT.local, spicy: MOOD_TEXT.spicy, warm: MOOD_TEXT.warm, world: MOOD_TEXT.world, light: MOOD_TEXT.light };
    const budgets = { 1: BUDGET_TEXT[1], 2: BUDGET_TEXT[2], 3: BUDGET_TEXT[3], 4: BUDGET_TEXT[4], 9: BUDGET_TEXT[9] };
    const peoples = {}; for (let i = 1; i <= 8; i += 1) peoples[i] = i === 8 ? "8 人以上" : i + " 人";
    return `<form class="pref-form" id="prefForm" novalidate>
      <p class="pref-intro">这份档案保存在账号里。登录状态下会自动带入上面的广州罗盘；换一台设备登录也能用回来。</p>
      <div class="pref-grid">
        <label class="pref-field"><span>默认片区</span><select class="form-input" id="prefArea">${prefAreaOptionsHTML(p.area)}</select></label>
        <label class="pref-field"><span>默认人数</span><select class="form-input" id="prefPeople">${prefOptionsHTML(peoples, p.people)}</select></label>
        <label class="pref-field"><span>默认时段</span><select class="form-input" id="prefMeal">${prefOptionsHTML(meals, p.meal)}</select></label>
        <label class="pref-field"><span>默认场景</span><select class="form-input" id="prefParty">${prefOptionsHTML(parties, p.party)}</select></label>
        <label class="pref-field"><span>默认口味</span><select class="form-input" id="prefMood">${prefOptionsHTML(moods, p.mood)}</select></label>
        <label class="pref-field"><span>默认预算上限</span><select class="form-input" id="prefBudget">${prefOptionsHTML(budgets, p.budget)}</select></label>
      </div>
      <fieldset class="pref-diets"><legend>默认忌口 <small>可多选，不选就是都能吃</small></legend><div class="chip-row">${Object.entries(DIET_TEXT).map(([key, label]) => `<label class="check-chip"><input type="checkbox" name="prefDiet" value="${key}"${p.diets.includes(key) ? " checked" : ""}><span>${label}</span></label>`).join("")}</div></fieldset>
      <div class="pref-actions"><button class="btn btn-primary btn-small" id="prefSave" type="submit">保存口味档案</button><button class="btn btn-outline btn-small" id="prefApply" type="button">用这份档案去选一顿</button><span class="form-status" id="prefStatus" role="status"></span></div>
    </form>`;
  }
  function historyRatingHTML(item) {
    if (item.id === undefined || item.id === null) return "";
    const rating = item.rating === null || item.rating === undefined ? null : Number(item.rating);
    const labels = [[1, "好吃"], [0, "一般"], [-1, "踩雷"]];
    return `<div class="history-rate" role="group" aria-label="给这顿饭打分">${labels.map(([value, label]) => `<button class="history-rate-btn" type="button" data-rate="${value}" aria-pressed="${rating === value}" aria-label="这顿${label}">${label}</button>`).join("")}</div>`;
  }
  function accountProfileHTML() {
    const user = authState.user;
    if (!user) return "";
    const history = (authState.history || []).slice(0, 8);
    const historyHtml = history.length ? `<ul class="history-list">${history.map((item) => {
      const dish = validId(Number(item.dish_id)) ? MENU[Number(item.dish_id)] : null;
      const venue = item.venue_slug ? CITY_STATE.venues.find((entry) => entry.slug === item.venue_slug) : null;
      const area = item.area_slug ? CITY_STATE.areaBySlug.get(item.area_slug) : null;
      return `<li class="history-item" data-history-id="${item.id === undefined || item.id === null ? "" : escHtml(item.id)}"><span class="history-dot" aria-hidden="true">${escHtml(dish ? dish.icon : "🍽️")}</span><div class="history-copy"><strong>${escHtml(item.dish_name || (dish && dish.name) || "一顿好饭")}</strong><small>${escHtml(venue ? venue.name : area ? area.name : "广州")} · ${escHtml(historySourceLabel(item.source || "site"))}</small></div><span class="history-time">${escHtml(historyWhen(item.created_at))}</span>${historyRatingHTML(item)}</li>`;
    }).join("")}</ul>` : `<p class="account-empty">还没有吃饭记录。去广州罗盘选一顿，点「就吃这个」就会记下来；之后可以在这里给它打分。</p>`;
    const pref = prefFormState();
    return `<div class="account-profile">
      <div class="account-banner"><span class="account-banner-kicker">已登录 · 登录专属</span><strong>这里是登录后多出来的「我的开饭」</strong><p>广州罗盘、觅食地图、国际饭地图、736 道图鉴和 8 种工具，<b>不登录也能直接用</b>。<br>登录后新增：想吃清单云端同步、饭历与评分、口味档案（片区 / 人数 / 预算 / 忌口），换设备也还在。</p></div>
      <p class="account-hello">你好，<strong>${escHtml(user.username)}</strong>。这些数据已经跟着账号走，不只是这台设备。</p>
      <div class="account-stats"><div class="account-stat"><strong>${saved.wishlist.length}</strong><span>道想吃 · 云端同步</span></div><div class="account-stat"><strong>${(authState.history || []).length}</strong><span>条饭历记录</span></div><div class="account-stat"><strong>${authState.preferences ? "已存" : "未设"}</strong><span>我的口味档案</span></div></div>
      <section class="account-section"><div class="account-section-head"><div><h3>我的口味档案</h3><p class="pref-summary">${escHtml(prefSummaryText(authState.preferences))}</p></div></div>${prefFormHTML(pref)}</section>
      <section class="account-section"><div class="account-section-head"><div><h3>最近饭历</h3><p>吃完点一下「好吃 / 一般 / 踩雷」；以后再按我的档案选，会参考你的口味。</p></div></div>${historyHtml}</section>
      <div class="account-actions"><button class="btn btn-primary btn-small" id="accountOpenWishlist" type="button">打开想吃清单</button><button class="btn btn-outline btn-small" id="accountLogout" type="button">退出登录</button></div>
    </div>`;
  }
  function collectPrefForm(form) {
    const val = (selector) => { const el = form ? form.querySelector(selector) : null; return el ? el.value : ""; };
    return { area: val("#prefArea"), meal: val("#prefMeal") || "dinner", party: prefAllowedParty(val("#prefParty")), people: Math.max(1, Math.min(20, Number(val("#prefPeople")) || 1)), mood: val("#prefMood") || "all", budget: Number(val("#prefBudget")) || 9, diets: form ? Array.from(form.querySelectorAll("input[name=prefDiet]:checked")).map((input) => input.value) : [] };
  }
  function applyPreferencesToCity(prefs) {
    if (!prefs) return;
    cityState.area = prefs.area && CITY_STATE.areaBySlug.has(prefs.area) ? prefs.area : "";
    if (["breakfast", "lunch", "tea", "dinner", "late"].includes(prefs.meal)) cityState.meal = prefs.meal;
    cityState.party = prefAllowedParty(prefs.party);
    cityState.people = String(Math.max(1, Math.min(8, Number(prefs.people) || 1)));
    if (["all", "local", "spicy", "warm", "world", "light"].includes(prefs.mood)) cityState.mood = prefs.mood;
    cityState.budget = String([1, 2, 3, 4, 9].includes(Number(prefs.budget)) ? Number(prefs.budget) : 9);
    cityState.diets = new Set((prefs.diets || []).filter((key) => DIET_TEXT[key]));
    const areaSelect = $("#cityArea"); if (areaSelect) areaSelect.value = cityState.area;
    syncCityControls();
    resetCityResult();
  }
  function bindAccountProfile() {
    const form = $("#prefForm");
    if (form) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = $("#prefStatus"); const submit = $("#prefSave");
        if (!authState.user || !CITY_STATE.api) return;
        if (submit) submit.disabled = true;
        if (status) { status.classList.remove("is-error"); status.textContent = "正在保存…"; }
        try {
          const res = await fetch("api/preferences", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", body: JSON.stringify(collectPrefForm(form)) });
          const data = await res.json();
          if (!res.ok || !data.ok) { if (status) { status.classList.add("is-error"); status.textContent = (data && data.error && data.error.message) || "保存失败，请稍后再试。"; } if (submit) submit.disabled = false; return; }
          authState.preferences = data.preferences;
          applyPreferencesToCity(data.preferences);
          toast("口味档案已保存，广州罗盘已自动带入。");
          const panel = accountDialog.querySelector(".dialog-panel"); const top = panel ? panel.scrollTop : 0;
          renderAccountDialog("profile");
          const nextPanel = accountDialog.querySelector(".dialog-panel"); if (nextPanel) nextPanel.scrollTop = top;
        } catch (_) { if (status) { status.classList.add("is-error"); status.textContent = "网络开小差了，请稍后再试。"; } if (submit) submit.disabled = false; }
      });
    }
    const applyButton = $("#prefApply");
    if (applyButton) applyButton.addEventListener("click", () => {
      const formNow = $("#prefForm"); if (!formNow) return;
      applyPreferencesToCity(collectPrefForm(formNow));
      closeDialog(accountDialog);
      const city = $("#city"); if (city) city.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      window.setTimeout(() => runCityPick([]), 350);
    });
  }
  function renderAccountDialog(mode = "login", message = "") {
    const title = $("#accountTitle"); const body = $("#accountBody");
    if (!title || !body) return;
    if (mode === "unavailable" || !CITY_STATE.api) {
      title.textContent = "登录开饭";
      body.innerHTML = `<div class="account-unavailable"><strong>云端账号只在阿里云版可用。</strong><br>你现在访问的是 GitHub Pages 静态镜像：广州罗盘、片区地图、国际饭地图、736 道图鉴、8 种工具和本机想吃清单仍然能用，但「想吃」只保存在本机浏览器，也不会有账号和饭历。想登录同步，请打开 <a href="https://8.138.98.67/" target="_blank" rel="noopener noreferrer">阿里云版开饭 ↗</a>。</div>`;
      return;
    }
    if (mode === "profile") {
      if (!authState.user) { renderAccountDialog("login"); return; }
      title.textContent = "我的开饭";
      body.innerHTML = accountProfileHTML();
      bindAccountProfile();
      return;
    }
    const register = mode === "register";
    title.textContent = register ? "注册开饭" : "登录开饭";
    body.innerHTML = `<div class="auth-benefits"><div><strong>不用登录，这些都能用：</strong><span>广州罗盘 · 觅食地图 · 国际饭地图 · 736 道图鉴 · 8 种工具 · 本机想吃清单</span></div><div><strong>登录后，多一个「我的开饭」：</strong><span>想吃清单云端同步 · 饭历与评分 · 口味档案（片区 / 人数 / 预算 / 忌口）· 换设备还在</span></div></div>
      <div class="auth-tabs" role="group" aria-label="登录或注册"><button class="auth-tab${register ? "" : " is-active"}" type="button" data-auth-tab="login" aria-pressed="${!register}">登录</button><button class="auth-tab${register ? " is-active" : ""}" type="button" data-auth-tab="register" aria-pressed="${register}">注册</button></div>
      <form class="auth-form" id="accountAuthForm" novalidate>
        <label class="form-label" for="authUsername">用户名</label>
        <input class="form-input" id="authUsername" name="username" autocomplete="username" maxlength="24" required placeholder="例如：广州饭搭子">
        <label class="form-label" for="authPassword">密码</label>
        <input class="form-input" id="authPassword" name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" maxlength="72" required placeholder="${register ? "至少 8 位" : "输入你的密码"}">
        <p class="form-hint">${register ? "用户名 2–24 个字符，不能有空格；密码至少 8 位。不需要手机号或邮箱。" : "使用注册时的用户名和密码登录。忘记密码暂时需要重新注册一个账号。"}</p>
        <button class="btn btn-primary" id="authSubmit" type="submit">${register ? "注册并登录" : "登录"}</button>
        <p class="form-status${message ? " is-error" : ""}" id="authStatus" role="status">${escHtml(message)}</p>
      </form>
      <p class="auth-switch">${register ? "已经有账号？" : "还没有账号？"}<button type="button" data-auth-tab="${register ? "login" : "register"}">${register ? "去登录" : "注册一个"}</button></p>`;
    const form = $("#accountAuthForm", body);
    if (form) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const usernameInput = $("#authUsername", form); const passwordInput = $("#authPassword", form);
        const status = $("#authStatus", form); const submit = $("#authSubmit", form);
        const username = usernameInput ? usernameInput.value.trim() : ""; const password = passwordInput ? passwordInput.value : "";
        if (username.length < 2) { if (status) { status.classList.add("is-error"); status.textContent = "用户名至少 2 个字符。"; } if (usernameInput) usernameInput.focus(); return; }
        if (password.length < 8) { if (status) { status.classList.add("is-error"); status.textContent = "密码至少 8 位。"; } if (passwordInput) passwordInput.focus(); return; }
        if (submit) submit.disabled = true;
        if (status) { status.classList.remove("is-error"); status.textContent = register ? "正在注册…" : "正在登录…"; }
        try {
          const res = await fetch(`api/auth/${register ? "register" : "login"}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", body: JSON.stringify({ username, password, favorites: saved.wishlist.map((id) => ({ kind: "dish", ref: String(id) })) }) });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            if (status) { status.classList.add("is-error"); status.textContent = (data && data.error && data.error.message) || "没有成功，请稍后再试。"; }
            if (submit) submit.disabled = false;
            return;
          }
          applyAuthPayload(data);
          renderAccountDialog("profile");
          toast(register ? `注册成功，欢迎你，${data.user.username}。已打开「我的开饭」。` : `欢迎回来，${data.user.username}。`);
        } catch (_) {
          if (status) { status.classList.add("is-error"); status.textContent = "网络开小差了，请稍后再试。"; }
          if (submit) submit.disabled = false;
        }
      });
      window.requestAnimationFrame(() => { const first = $("#authUsername", form); if (first) first.focus({ preventScroll: true }); });
    }
  }
  function openAccountDialog() {
    if (!CITY_STATE.api) { renderAccountDialog("unavailable"); openDialog(accountDialog); return; }
    if (authState.user) renderAccountDialog("profile"); else renderAccountDialog("login");
    openDialog(accountDialog);
  }
  async function logoutAccount() {
    try { const res = await fetch("api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: "{}" }); await res.text().catch(() => ""); } catch (_) { /* local state still clears */ }
    authState.user = null; authState.favorites = []; authState.history = []; authState.preferences = null; authState.loaded = true;
    renderAccountButton();
    renderAccountDialog("login", "已退出登录。本机想吃清单仍保留；云端饭历和口味档案下次登录还在。");
  }
  async function syncFavoriteToServer(kind, ref, adding) {
    if (!CITY_STATE.api || !authState.user) return;
    try {
      const res = await fetch("api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ kind, ref, action: adding ? "add" : "remove" }) });
      if (res.ok) { const data = await res.json().catch(() => null); if (data && Array.isArray(data.favorites)) authState.favorites = data.favorites; }
      if (res.status === 401) { authState.user = null; renderAccountButton(); }
    } catch (_) { /* offline is fine: local wishlist already changed */ }
  }
  async function recordHistory(dish, context) {
    if (!CITY_STATE.api || !authState.user) return;
    try {
      const res = await fetch("api/history", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ dish_id: dish.id, dish_name: dish.name, venue_slug: context && context.venueSlug || null, area_slug: context && context.areaSlug || null, source: context && context.source || "site" }) });
      const data = await res.json().catch(() => null);
      if (res.status === 401) { authState.user = null; renderAccountButton(); return; }
      if (res.ok && data && data.ok) {
        authState.history = authState.history || [];
        const record = data.record || { dish_id: dish.id, dish_name: dish.name, venue_slug: context && context.venueSlug || null, area_slug: context && context.areaSlug || null, source: context && context.source || "site", created_at: new Date().toISOString(), rating: null };
        authState.history.unshift(record);
        authState.history = authState.history.filter((item, index, list) => list.findIndex((x) => x.id !== undefined && x.id === item.id) === index).slice(0, 30);
      }
    } catch (_) { /* history is a nice-to-have */ }
  }
  async function rateHistory(historyId, value) {
    if (!CITY_STATE.api || !authState.user) return;
    const item = (authState.history || []).find((entry) => Number(entry.id) === Number(historyId));
    if (!item) return;
    const next = item.rating !== null && item.rating !== undefined && Number(item.rating) === Number(value) ? null : Number(value);
    try {
      const res = await fetch("api/history/rate", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", body: JSON.stringify({ id: Number(historyId), rating: next }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { toast((data && data.error && data.error.message) || "打分没有保存，请稍后再试。"); return; }
      item.rating = data.rating;
      const holder = document.querySelector(`#accountBody [data-history-id="${historyId}"]`);
      if (holder) holder.querySelectorAll("[data-rate]").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.rate) === Number(data.rating))));
      toast(data.rating === 1 ? "记下了：这顿好吃。" : data.rating === 0 ? "记下了：一般。" : data.rating === -1 ? "记下了：踩雷，下次避开。" : "已撤销评分。");
    } catch (_) { toast("网络开小差了，评分没有保存。"); }
  }

  /* ---------- Reports ---------- */
  const reportState = { type: "site", ref: "", label: "" };
  function openReportDialog(type, ref, label) {
    reportState.type = type || "site"; reportState.ref = ref || ""; reportState.label = label || "";
    const target = $("#reportTarget"); const message = $("#reportMessage"); const contact = $("#reportContact"); const status = $("#reportStatus"); const submit = $("#reportSubmit");
    if (target) target.textContent = label ? `关于「${label}」：写下你发现的问题。门店关门、价格变了、地址写错，都可以告诉我们。` : "写下你发现的问题。门店关门、价格变了、地址写错，都可以告诉我们。";
    if (message) message.value = ""; if (contact) contact.value = ""; if (status) { status.textContent = ""; status.classList.remove("is-error"); } if (submit) submit.disabled = false;
    openDialog(reportDialog);
    window.requestAnimationFrame(() => { if (message) message.focus({ preventScroll: true }); });
  }
  async function submitReport(event) {
    event.preventDefault();
    const message = $("#reportMessage"); const contact = $("#reportContact"); const status = $("#reportStatus"); const submit = $("#reportSubmit");
    const text = message ? message.value.trim() : "";
    if (text.length < 4) { if (status) { status.classList.add("is-error"); status.textContent = "请把情况写清楚一点（至少 4 个字）。"; } if (message) message.focus(); return; }
    if (!CITY_STATE.api) { if (status) { status.classList.add("is-error"); status.textContent = "当前是 GitHub Pages 静态镜像，不能提交。请到阿里云版反馈，或直接在 GitHub 仓库提 issue。"; } return; }
    if (submit) submit.disabled = true;
    if (status) { status.classList.remove("is-error"); status.textContent = "正在提交…"; }
    try {
      const res = await fetch("api/reports", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", body: JSON.stringify({ target_type: reportState.type, target_ref: reportState.ref, message: text, contact: contact ? contact.value.trim() : "" }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { if (status) { status.classList.add("is-error"); status.textContent = (data && data.error && data.error.message) || "提交失败，请稍后再试。"; } if (submit) submit.disabled = false; return; }
      if (status) status.textContent = data.message || "收到了，谢谢你。";
      if (message) message.value = ""; if (contact) contact.value = "";
      toast("收到，谢谢你的纠错。");
    } catch (_) { if (status) { status.classList.add("is-error"); status.textContent = "网络开小差了，请稍后再试。"; } }
    if (submit) submit.disabled = false;
  }

  /* ---------- Wiring for the Guangzhou UI ---------- */
  function bindCity() {
    const form = $("#cityForm"); const result = $("#cityResult");
    if (!form || !result) return;
    form.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-city-field], [data-city-diet]");
      if (!chip) return;
      if (chip.dataset.cityDiet) {
        const key = chip.dataset.cityDiet; if (cityState.diets.has(key)) cityState.diets.delete(key); else cityState.diets.add(key);
      } else {
        const field = chip.dataset.cityField; const value = chip.dataset.cityValue;
        if (field === "budget") cityState.budget = value; else cityState[field] = value;
      }
      syncCityControls(); resetCityResult();
    });
    const areaSelect = $("#cityArea");
    if (areaSelect) areaSelect.addEventListener("change", (event) => { cityState.area = event.target.value; resetCityResult(); });
    form.addEventListener("submit", (event) => { event.preventDefault(); cityState.exclude = []; runCityPick([]); });
    result.addEventListener("click", (event) => {
      const accept = event.target.closest("[data-city-accept]");
      if (accept) { const pk = cityState.pick; const item = pk && pk.items[pk.index]; if (!item) return; acceptDish(item.dish.id, { source: "city", venueSlug: item.venue && item.venue.slug || null, areaSlug: item.area && item.area.slug || null }); renderCityPick(); return; }
      const again = event.target.closest("[data-city-again]");
      if (again) { const pk = cityState.pick; if (!pk) return; const item = pk.items[pk.index]; const ids = [...new Set([...(cityState.exclude || []), item.dish.id])].slice(-12); runCityPick(ids); return; }
      const alt = event.target.closest("[data-city-alt]");
      if (alt) { const pk = cityState.pick; if (!pk) return; pk.index = Number(alt.dataset.cityAlt); cityState.exclude = []; renderCityPick(); }
    });
    const filters = $("#areaFilters");
    if (filters) filters.addEventListener("click", (event) => { const button = event.target.closest("[data-area-filter]"); if (!button) return; areaView.filter = button.dataset.areaFilter; areaView.showAll = false; renderAreaGuide(); });
    const more = $("#areaMore");
    if (more) more.addEventListener("click", () => { areaView.showAll = !areaView.showAll; renderAreaGuide(); if (areaView.showAll) { const top = $("#areaGrid"); if (top) top.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" }); } });
    const dataNoteLink = document.querySelector('a[href="#dataNote"]');
    if (dataNoteLink) dataNoteLink.addEventListener("click", (event) => {
      const note = $("#dataNote");
      if (!note) return;
      event.preventDefault();
      note.open = true;
      note.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    });
    if (location.hash === "#dataNote") { const note = $("#dataNote"); if (note) note.open = true; }
    const accountBtn = $("#accountBtn"); if (accountBtn) accountBtn.addEventListener("click", openAccountDialog);
    $$("[data-open-account]").forEach((button) => button.addEventListener("click", openAccountDialog));
    const accountClose = $("#accountClose"); if (accountClose) accountClose.addEventListener("click", () => closeDialog(accountDialog));
    const accountBody = $("#accountBody");
    if (accountBody) accountBody.addEventListener("click", (event) => {
      const rate = event.target.closest("[data-rate]");
      if (rate) {
        const holder = rate.closest("[data-history-id]");
        if (holder && holder.dataset.historyId) rateHistory(holder.dataset.historyId, Number(rate.dataset.rate));
        return;
      }
      const tab = event.target.closest("[data-auth-tab]"); if (tab) { renderAccountDialog(tab.dataset.authTab); return; }
      if (event.target.closest("#accountLogout")) { logoutAccount(); return; }
      if (event.target.closest("#accountOpenWishlist")) { closeDialog(accountDialog); openWishlist(); }
    });
    const reportClose = $("#reportClose"); if (reportClose) reportClose.addEventListener("click", () => closeDialog(reportDialog));
    const reportCancel = $("#reportCancel"); if (reportCancel) reportCancel.addEventListener("click", () => closeDialog(reportDialog));
    const reportForm = $("#reportForm"); if (reportForm) reportForm.addEventListener("submit", submitReport);
    document.addEventListener("click", (event) => {
      const jump = event.target.closest("[data-jump-area]");
      if (jump) {
        event.preventDefault();
        if (dishDialog.open) closeDialog(dishDialog);
        if (accountDialog.open) closeDialog(accountDialog);
        if (wishlistDialog.open) closeDialog(wishlistDialog);
        focusArea(jump.dataset.jumpArea);
        return;
      }
      const trigger = event.target.closest("[data-open-report]");
      if (trigger) { event.preventDefault(); openReportDialog(trigger.dataset.openReport, trigger.dataset.reportRef || "", trigger.dataset.reportLabel || ""); }
    });
  }

  /* ---------- Boot ---------- */
  async function init() {
    loadSaved();
    await loadCityData();
    heroDish = chooseInitialHeroDish();
    paintHero();
    $$("[data-menu-count]").forEach((element) => { element.textContent = String(MENU.length); });
    $$("[data-region-count]").forEach((element) => { element.textContent = String(catalog.length); });
    bindChrome();
    bindMenu();
    bindCity();
    syncFilterChips();
    renderCityForm();
    renderAreaGuide();
    renderWorldGuide();
    renderAccountButton();
    renderMenu();
    updateWishUI();
    decider.addEventListener("close", clearToolTimers);
    await loadAuthState();
  }
  init();
})();
