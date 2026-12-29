/* CaseDemo — CS2 cases with real market.csgo.com prices & images */

(function () {
  'use strict';

  const state = {
    user: null,
    token: null,
    serverOnline: false,
    currentCase: null,
    filter: 'all',
    upgradeFrom: null,
    upgradeTo: null,
    isOpening: false,
    isUpgrading: false,
  };

  const STORAGE_USERS = 'casedemo_users';
  const STORAGE_SESSION = 'casedemo_session';
  const STORAGE_TOKEN = 'casedemo_token';

  async function checkServer() {
    try {
      const r = await fetch('/api/status', { signal: AbortSignal.timeout(1500) });
      state.serverOnline = r.ok;
    } catch {
      state.serverOnline = false;
    }
    updateServerBadge();
    return state.serverOnline;
  }

  function updateServerBadge() {
    let el = document.getElementById('serverBadge');
    if (!el) {
      const logo = document.querySelector('.logo');
      if (logo) {
        el = document.createElement('span');
        el.id = 'serverBadge';
        logo.after(el);
      }
    }
    if (!el) return;
    el.className = 'server-badge' + (state.serverOnline ? '' : ' offline');
    el.textContent = state.serverOnline ? 'сервер' : 'локально';
    el.title = state.serverOnline
      ? 'Аккаунты синхронизируются через сервер'
      : 'Режим localStorage — данные только в этом браузере';
  }

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    const r = await fetch(path, { ...opts, headers });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Ошибка сервера');
    return data;
  }

  async function syncToServer() {
    if (!state.serverOnline || !state.token || !state.user) return;
    try {
      await api('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ balance: state.user.balance, inventory: state.user.inventory }),
      });
    } catch (e) {
      console.warn('sync failed', e);
    }
  }

  function loadUsersLocal() {
    try { return JSON.parse(localStorage.getItem(STORAGE_USERS)) || {}; }
    catch { return {}; }
  }
  function saveUsersLocal(users) {
    localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
  }
  function persistUser() {
    if (!state.user) return;
    if (state.serverOnline && state.token) {
      syncToServer();
      return;
    }
    const users = loadUsersLocal();
    users[state.user.login] = {
      login: state.user.login,
      pass: users[state.user.login]?.pass || '',
      balance: state.user.balance,
      inventory: state.user.inventory,
    };
    saveUsersLocal(users);
  }

  let authMode = 'login';

  function showAuthModal() {
    document.getElementById('authModal').classList.add('show');
    document.getElementById('authTitle').textContent = authMode === 'login' ? 'Вход' : 'Регистрация';
    document.getElementById('authSubmit').textContent = authMode === 'login' ? 'Войти' : 'Зарегистрироваться';
    document.getElementById('toggleAuthMode').textContent =
      authMode === 'login' ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти';
  }
  function hideAuthModal() {
    document.getElementById('authModal').classList.remove('show');
    document.getElementById('authForm').reset();
  }

  async function doAuth(login, pass) {
    if (state.serverOnline) {
      try {
        const path = authMode === 'register' ? '/api/register' : '/api/login';
        const data = await api(path, { method: 'POST', body: JSON.stringify({ login, pass }) });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem(STORAGE_TOKEN, data.token);
        localStorage.setItem(STORAGE_SESSION, login);
        updateAuthUI();
        updateBalanceUI();
        hideAuthModal();
        toast(authMode === 'register' ? 'Аккаунт создан! +1000 ₽' : 'С возвращением, ' + login + '!', 'success');
        return true;
      } catch (e) {
        toast(e.message, 'error');
        return false;
      }
    }

    const users = loadUsersLocal();
    if (authMode === 'register') {
      if (users[login]) { toast('Такой логин уже занят', 'error'); return false; }
      users[login] = { login, pass, balance: 1000, inventory: [] };
      saveUsersLocal(users);
      toast('Аккаунт создан! +1000 ₽ (локально)', 'success');
    } else {
      if (!users[login] || users[login].pass !== pass) {
        toast('Неверный логин или пароль', 'error');
        return false;
      }
    }
    state.user = {
      login: users[login].login,
      balance: users[login].balance,
      inventory: users[login].inventory || [],
    };
    localStorage.setItem(STORAGE_SESSION, login);
    updateAuthUI();
    updateBalanceUI();
    hideAuthModal();
    toast('Добро пожаловать, ' + login + '!', 'success');
    return true;
  }

  function logout() {
    state.user = null;
    state.token = null;
    localStorage.removeItem(STORAGE_SESSION);
    localStorage.removeItem(STORAGE_TOKEN);
    updateAuthUI();
    updateBalanceUI();
    renderInventory();
    renderUpgradeLists();
    toast('Вы вышли', 'success');
  }

  async function tryRestoreSession() {
    const token = localStorage.getItem(STORAGE_TOKEN);
    if (state.serverOnline && token) {
      state.token = token;
      try {
        const data = await api('/api/me');
        state.user = data.user;
        return;
      } catch {
        localStorage.removeItem(STORAGE_TOKEN);
        state.token = null;
      }
    }
    const login = localStorage.getItem(STORAGE_SESSION);
    if (!login) return;
    const users = loadUsersLocal();
    if (users[login]) {
      state.user = {
        login: users[login].login,
        balance: users[login].balance,
        inventory: users[login].inventory || [],
      };
    }
  }

  function updateAuthUI() {
    const area = document.getElementById('authArea');
    if (state.user) {
      area.innerHTML = '<div class="user-menu"><span class="user-name">' + esc(state.user.login) + '</span><button class="btn btn-ghost btn-sm" id="logoutBtn">Выйти</button></div>';
      document.getElementById('logoutBtn').onclick = logout;
    } else {
      area.innerHTML = '<button class="btn btn-primary" id="loginBtn">Войти</button>';
      document.getElementById('loginBtn').onclick = function () { authMode = 'login'; showAuthModal(); };
    }
    const hint = document.getElementById('caseHint');
    if (hint) {
      hint.textContent = state.user
        ? (state.serverOnline ? 'Выигрыши сохраняются на сервере' : 'Выигрыши сохраняются в этом браузере')
        : 'Войдите, чтобы сохранять выигрыши';
    }
  }

  function updateBalanceUI() {
    document.getElementById('balanceValue').textContent = formatPrice(state.user ? state.user.balance : 0);
  }
  function addDemoBalance() {
    if (!state.user) { toast('Сначала войдите', 'error'); showAuthModal(); return; }
    state.user.balance += 500;
    persistUser();
    updateBalanceUI();
    toast('+500 ₽ демо-баланса', 'success');
  }

  function goPage(page) {
    document.querySelectorAll('.page').forEach(function (p) { p.classList.remove('active'); });
    document.querySelectorAll('.nav-link').forEach(function (l) { l.classList.remove('active'); });
    var pageEl = document.getElementById('page-' + page);
    if (pageEl) pageEl.classList.add('active');
    var nav = document.querySelector('.nav-link[data-page="' + page + '"]');
    if (nav) nav.classList.add('active');
    if (page === 'inventory') renderInventory();
    if (page === 'upgrade') { renderUpgradeLists(); resetUpgradeSlots(); }
    if (page === 'home') renderCases();
  }

  function renderCases() {
    var grid = document.getElementById('casesGrid');
    var list = CASES.filter(function (c) { return state.filter === 'all' || c.category === state.filter; });
    grid.innerHTML = list.map(function (c) {
      var top = c.items.slice().sort(function (a, b) { return b.price - a.price; })[0];
      var img = top && top.image
        ? '<img class="item-img" src="' + top.image + '" alt="" loading="lazy" onerror="this.style.display=\'none\'" />'
        : '<span style="font-size:3rem">' + c.emoji + '</span>';
      return '<div class="case-card" data-id="' + c.id + '"><div class="case-card-img">' + img + '</div><div class="case-card-body"><div class="case-card-name">' + esc(c.name) + '</div><div class="case-card-meta"><span>' + c.items.length + ' предметов</span><span class="case-card-price">' + formatPrice(c.price) + '</span></div></div></div>';
    }).join('');
    grid.querySelectorAll('.case-card').forEach(function (card) {
      card.onclick = function () { openCasePage(card.dataset.id); };
    });
  }

  function openCasePage(id) {
    var c = CASES.find(function (x) { return x.id === id; });
    if (!c) return;
    state.currentCase = c;
    var top = c.items.slice().sort(function (a, b) { return b.price - a.price; })[0];
    document.getElementById('casePreview').innerHTML = top && top.image
      ? '<img class="item-img" src="' + top.image + '" alt="" />'
      : c.emoji;
    document.getElementById('caseTitle').textContent = c.name;
    document.getElementById('casePrice').textContent = formatPrice(c.price);
    document.getElementById('contentsList').innerHTML = c.items
      .slice()
      .sort(function (a, b) { return b.price - a.price; })
      .map(itemCardHtml)
      .join('');
    goPage('case');
  }

  function volumeClass(v) {
    if (v >= 100) return 'in-stock';
    if (v >= 20) return '';
    return 'low-stock';
  }
  function volumeLabel(v) {
    if (v >= 100) return v + ' на market.csgo';
    if (v >= 20) return v + ' лотов';
    return 'мало (' + v + ')';
  }

  function itemCardHtml(it) {
    var img = it.image
      ? '<img class="item-img" src="' + it.image + '" alt="" loading="lazy" onerror="this.outerHTML=\'📦\'" />'
      : '<div class="item-icon">📦</div>';
    var marketUrl = 'https://market.csgo.com/ru/?search=' + encodeURIComponent(it.short || it.name);
    return '<div class="item-card rarity-' + it.rarity + '">' + img +
      '<div class="item-name">' + esc(it.short || it.name) + '</div>' +
      '<div class="item-price">' + formatPrice(it.price) + '</div>' +
      '<div class="item-chance">' + it.chance + '%</div>' +
      '<div class="item-volume ' + volumeClass(it.volume || 0) + '">' + volumeLabel(it.volume || 0) + '</div>' +
      '<a class="market-link" href="' + marketUrl + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">market.csgo.com</a></div>';
  }

  function itemWeight(it) {
    if (typeof it.weight === 'number') return it.weight;
    return (RARITY[it.rarity] && RARITY[it.rarity].weight) || 1;
  }
  function pickWeighted(items) {
    var total = items.reduce(function (s, it) { return s + itemWeight(it); }, 0);
    var r = Math.random() * total;
    for (var i = 0; i < items.length; i++) {
      r -= itemWeight(items[i]);
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function openCase(fast) {
    if (state.isOpening) return;
    if (!state.currentCase) return;
    if (!state.user) { toast('Войдите, чтобы открывать кейсы', 'error'); showAuthModal(); return; }
    if (state.user.balance < state.currentCase.price) {
      toast('Недостаточно баланса. Нажмите «+ Баланс»', 'error');
      return;
    }

    state.user.balance -= state.currentCase.price;
    persistUser();
    updateBalanceUI();

    var won = pickWeighted(state.currentCase.items);
    var invItem = {
      id: 'inv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name: won.name,
      short: won.short || won.name,
      rarity: won.rarity,
      price: won.price,
      volume: won.volume,
      image: won.image,
      fromCase: state.currentCase.name,
      openedAt: Date.now(),
    };

    if (fast) {
      state.user.inventory.push(invItem);
      persistUser();
      showResult(invItem);
      return;
    }

    state.isOpening = true;
    var overlay = document.getElementById('openingOverlay');
    var reel = document.getElementById('reel');
    var resultEl = document.getElementById('openingResult');
    resultEl.classList.remove('show');
    resultEl.innerHTML = '';

    var reelItems = [];
    for (var i = 0; i < 40; i++) reelItems.push(pickWeighted(state.currentCase.items));
    var winIndex = 32;
    reelItems[winIndex] = won;

    reel.innerHTML = reelItems.map(function (it) {
      return '<div class="reel-item rarity-' + it.rarity + '">' +
        (it.image ? '<img class="item-img" src="' + it.image + '" alt="" />' : '📦') +
        '<div class="item-name">' + esc(it.short || it.name) + '</div></div>';
    }).join('');

    overlay.classList.add('show');
    reel.style.transition = 'none';
    reel.style.transform = 'translateX(0)';

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        var itemWidth = 120;
        var containerWidth = reel.parentElement.offsetWidth;
        var offset = winIndex * itemWidth - containerWidth / 2 + itemWidth / 2;
        reel.style.transition = 'transform 4s cubic-bezier(0.15, 0.85, 0.25, 1)';
        reel.style.transform = 'translateX(-' + offset + 'px)';
      });
    });

    setTimeout(function () {
      state.user.inventory.push(invItem);
      persistUser();
      showResult(invItem);
      state.isOpening = false;
    }, 4200);
  }

  function showResult(item) {
    var resultEl = document.getElementById('openingResult');
    var img = item.image
      ? '<img class="item-img" src="' + item.image + '" alt="" />'
      : '<div class="won-icon">📦</div>';
    resultEl.innerHTML = '<div class="won-item">' + img +
      '<div class="won-name">' + esc(item.short || item.name) + '</div>' +
      '<div class="won-price">' + formatPrice(item.price) + '</div>' +
      '<div class="item-volume">' + volumeLabel(item.volume || 0) + ' · market.csgo.com</div></div>' +
      '<button class="btn btn-primary" id="closeOpening">Забрать</button>';
    resultEl.classList.add('show');
    document.getElementById('openingOverlay').classList.add('show');
    document.getElementById('closeOpening').onclick = function () {
      document.getElementById('openingOverlay').classList.remove('show');
      resultEl.classList.remove('show');
      toast('Получено: ' + (item.short || item.name), 'success');
    };
  }

  function renderInventory() {
    var grid = document.getElementById('inventoryGrid');
    var empty = document.getElementById('invEmpty');
    var inv = state.user && state.user.inventory || [];
    document.getElementById('invCount').textContent = inv.length + ' предметов';
    document.getElementById('invValue').textContent = '~ ' + formatPrice(inv.reduce(function (s, i) { return s + (i.price || 0); }, 0));

    if (!inv.length) {
      empty.style.display = 'block';
      grid.innerHTML = '';
      return;
    }
    empty.style.display = 'none';
    grid.innerHTML = inv.map(function (it) {
      return '<div class="inv-item rarity-' + it.rarity + '" data-id="' + it.id + '">' +
        (it.image ? '<img class="item-img" src="' + it.image + '" alt="" loading="lazy" />' : '<div class="item-icon">📦</div>') +
        '<div class="item-name">' + esc(it.short || it.name) + '</div>' +
        '<div class="item-price">' + formatPrice(it.price) + '</div>' +
        '<button class="btn btn-ghost sell-btn" data-sell="' + it.id + '">Продать</button></div>';
    }).join('');
    grid.querySelectorAll('[data-sell]').forEach(function (btn) {
      btn.onclick = function (e) { e.stopPropagation(); sellItem(btn.dataset.sell); };
    });
  }

  function sellItem(id) {
    if (!state.user) return;
    var idx = state.user.inventory.findIndex(function (i) { return i.id === id; });
    if (idx < 0) return;
    var item = state.user.inventory[idx];
    state.user.balance += item.price;
    state.user.inventory.splice(idx, 1);
    persistUser();
    updateBalanceUI();
    renderInventory();
    toast('Продано: ' + (item.short || item.name) + ' (+' + formatPrice(item.price) + ')', 'success');
  }

  function resetUpgradeSlots() {
    state.upgradeFrom = null;
    state.upgradeTo = null;
    document.getElementById('upgradeFromSlot').innerHTML = '<span class="slot-placeholder">Выберите из инвентаря</span>';
    document.getElementById('upgradeFromSlot').classList.remove('filled');
    document.getElementById('upgradeToSlot').innerHTML = '<span class="slot-placeholder">Выберите цель</span>';
    document.getElementById('upgradeToSlot').classList.remove('filled');
    updateChanceUI();
    document.getElementById('upgradeResult').innerHTML = '';
  }

  function slotHtml(item) {
    return '<div style="text-align:center">' +
      (item.image ? '<img class="item-img" src="' + item.image + '" alt="" style="height:70px" />' : '') +
      '<div class="item-name">' + esc(item.short || item.name) + '</div>' +
      '<div class="item-price">' + formatPrice(item.price) + '</div></div>';
  }

  function renderUpgradeLists() {
    var fromList = document.getElementById('upgradeFromList');
    var toList = document.getElementById('upgradeToList');
    var inv = state.user && state.user.inventory || [];

    if (!state.user) {
      fromList.innerHTML = '<p class="hint" style="grid-column:1/-1">Войдите, чтобы использовать апгрейд</p>';
      toList.innerHTML = '';
      return;
    }

    fromList.innerHTML = inv.length
      ? inv.map(function (it) {
          return '<div class="inv-item rarity-' + it.rarity + '" data-from="' + it.id + '" style="cursor:pointer">' +
            (it.image ? '<img class="item-img" src="' + it.image + '" alt="" loading="lazy" />' : '') +
            '<div class="item-name">' + esc(it.short || it.name) + '</div>' +
            '<div class="item-price">' + formatPrice(it.price) + '</div></div>';
        }).join('')
      : '<p class="hint" style="grid-column:1/-1">Инвентарь пуст</p>';

    toList.innerHTML = UPGRADE_TARGETS.map(function (t, i) {
      return '<div class="inv-item rarity-' + t.rarity + '" data-to="' + i + '" style="cursor:pointer">' +
        (t.image ? '<img class="item-img" src="' + t.image + '" alt="" loading="lazy" />' : '') +
        '<div class="item-name">' + esc(t.short || t.name) + '</div>' +
        '<div class="item-price">' + formatPrice(t.price) + '</div>' +
        '<div class="item-volume ' + volumeClass(t.volume || 0) + '">' + volumeLabel(t.volume || 0) + '</div></div>';
    }).join('');

    fromList.querySelectorAll('[data-from]').forEach(function (el) {
      el.onclick = function () { selectFrom(el.dataset.from); };
    });
    toList.querySelectorAll('[data-to]').forEach(function (el) {
      el.onclick = function () { selectTo(+el.dataset.to); };
    });
  }

  function selectFrom(id) {
    var item = state.user.inventory.find(function (i) { return i.id === id; });
    if (!item) return;
    state.upgradeFrom = item;
    document.getElementById('upgradeFromSlot').innerHTML = slotHtml(item);
    document.getElementById('upgradeFromSlot').classList.add('filled');
    updateChanceUI();
  }
  function selectTo(idx) {
    var item = UPGRADE_TARGETS[idx];
    if (!item) return;
    state.upgradeTo = Object.assign({}, item);
    document.getElementById('upgradeToSlot').innerHTML = slotHtml(item);
    document.getElementById('upgradeToSlot').classList.add('filled');
    updateChanceUI();
  }

  function calcChance(fromPrice, toPrice) {
    if (!fromPrice || !toPrice || toPrice <= fromPrice) return 0;
    var ch = (fromPrice / toPrice) * 85;
    return Math.max(1, Math.min(75, Math.round(ch * 10) / 10));
  }

  function updateChanceUI() {
    var circle = document.getElementById('chanceCircle');
    var val = document.getElementById('chanceValue');
    var btn = document.getElementById('doUpgradeBtn');
    var hint = document.getElementById('upgradeHint');

    if (!state.upgradeFrom || !state.upgradeTo) {
      val.textContent = '0%';
      circle.className = 'chance-circle';
      btn.disabled = true;
      hint.textContent = 'Выберите оба предмета';
      return;
    }
    if (state.upgradeTo.price <= state.upgradeFrom.price) {
      val.textContent = '—';
      circle.className = 'chance-circle';
      btn.disabled = true;
      hint.textContent = 'Цель должна быть дороже';
      return;
    }
    var ch = calcChance(state.upgradeFrom.price, state.upgradeTo.price);
    val.textContent = ch + '%';
    circle.className = 'chance-circle wheel-center ' + (ch >= 40 ? 'good' : ch >= 15 ? 'mid' : 'low');
    btn.disabled = false;
    hint.textContent = 'Шанс ' + ch + '% · при проигрыше предмет сгорает';
    drawUpgradeWheel(ch, 0);
  }

  function ensureUpgradeOverlay() {
    var el = document.getElementById('upgradeAnimOverlay');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'upgradeAnimOverlay';
    el.className = 'upgrade-anim-overlay';
    el.innerHTML = '<div class="upgrade-spinner" id="upgradeSpinner"><span class="upgrade-spinner-inner" id="upgradeSpinnerText">?</span></div><div class="upgrade-anim-result" id="upgradeAnimResult"></div>';
    document.body.appendChild(el);
    return el;
  }

  function doUpgrade() {
    if (!state.user || !state.upgradeFrom || !state.upgradeTo || state.isUpgrading) return;
    if (state.upgradeTo.price <= state.upgradeFrom.price) return;

    var ch = calcChance(state.upgradeFrom.price, state.upgradeTo.price);
    var roll = Math.random() * 100;
    var win = roll < ch;

    var fromCopy = Object.assign({}, state.upgradeFrom);
    var toCopy = Object.assign({}, state.upgradeTo);

    var idx = state.user.inventory.findIndex(function (i) { return i.id === state.upgradeFrom.id; });
    if (idx >= 0) state.user.inventory.splice(idx, 1);

    state.isUpgrading = true;
    document.getElementById('doUpgradeBtn').disabled = true;
    drawUpgradeWheel(ch, 0);

    spinUpgradeWheel(ch, win, function () {
      var resultEl = document.getElementById('upgradeResult');
      if (win) {
        var newItem = {
          id: 'inv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
          name: toCopy.name,
          short: toCopy.short || toCopy.name,
          rarity: toCopy.rarity,
          price: toCopy.price,
          volume: toCopy.volume,
          image: toCopy.image,
          fromCase: 'Апгрейд',
          openedAt: Date.now(),
        };
        state.user.inventory.push(newItem);
        resultEl.className = 'upgrade-result win';
        resultEl.textContent = '🎉 Успех! ' + (toCopy.short || toCopy.name) + ' · ' + formatPrice(toCopy.price);
        toast('Апгрейд успешен!', 'success');
        pushLiveDrop({
          user: state.user.login,
          name: newItem.name,
          short: newItem.short,
          price: newItem.price,
          rarity: newItem.rarity,
          caseName: 'Апгрейд'
        });
      } else {
        resultEl.className = 'upgrade-result lose';
        resultEl.textContent = '💔 Мимо (' + roll.toFixed(1) + '% / ' + ch + '%). Сгорел: ' + (fromCopy.short || fromCopy.name);
        toast('Апгрейд не удался', 'error');
      }
      persistUser();
      updateBalanceUI();
      resetUpgradeSlots();
      renderUpgradeLists();
      state.isUpgrading = false;
      drawUpgradeWheel(0, 0);
    });
  }

  function formatPrice(n) {
    return new Intl.NumberFormat('ru-RU').format(Math.round(n)) + ' ₽';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function toast(msg, type) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show ' + (type || '');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2800);
  }



  // ---------- Live feed ----------
  var botNames = ['s1mple','ZywOo','donk','m0NESY','NiKo','sh1ro','electroNic','B1T','Ax1Le','Jame','nafany','Hobbit','flamie','Magixx','Chopper'];

  function pushLiveDrop(entry) {
    var track = document.getElementById('liveFeedTrack');
    if (!track) return;
    var el = document.createElement('div');
    el.className = 'live-drop rarity-' + (entry.rarity || 'blue');
    el.innerHTML = '<span class="live-drop-user">' + esc(entry.user || 'player') + '</span>' +
      '<span class="live-drop-name" title="' + esc(entry.name || '') + '">' + esc(entry.short || entry.name || '') + '</span>' +
      '<span class="live-drop-price">' + formatPrice(entry.price || 0) + '</span>';
    track.insertBefore(el, track.firstChild);
    while (track.children.length > 25) track.removeChild(track.lastChild);

    if (state.serverOnline) {
      api('/api/feed', {
        method: 'POST',
        body: JSON.stringify(entry)
      }).catch(function () {});
    }
  }

  function loadFeed() {
    if (!state.serverOnline) return;
    api('/api/feed').then(function (data) {
      var track = document.getElementById('liveFeedTrack');
      if (!track || !data.items) return;
      track.innerHTML = '';
      data.items.slice().reverse().forEach(function (entry) {
        pushLiveDropLocal(entry);
      });
    }).catch(function () {});
  }

  function pushLiveDropLocal(entry) {
    var track = document.getElementById('liveFeedTrack');
    if (!track) return;
    var el = document.createElement('div');
    el.className = 'live-drop rarity-' + (entry.rarity || 'blue');
    el.innerHTML = '<span class="live-drop-user">' + esc(entry.user || 'player') + '</span>' +
      '<span class="live-drop-name">' + esc(entry.short || entry.name || '') + '</span>' +
      '<span class="live-drop-price">' + formatPrice(entry.price || 0) + '</span>';
    track.appendChild(el);
  }

  function botDropLoop() {
    try {
      if (!CASES || !CASES.length) return;
      var c = CASES[Math.floor(Math.random() * CASES.length)];
      var won = pickWeighted(c.items);
      pushLiveDrop({
        user: botNames[Math.floor(Math.random() * botNames.length)],
        name: won.name,
        short: won.short || won.name,
        price: won.price,
        rarity: won.rarity,
        caseName: c.name
      });
    } catch (e) {}
    setTimeout(botDropLoop, 4000 + Math.random() * 6000);
  }

  // ---------- Multi open ----------
  function openCaseN(count, fast) {
    if (state.isOpening) return;
    if (!state.currentCase) return;
    if (!state.user) { toast('Войдите, чтобы открывать кейсы', 'error'); showAuthModal(); return; }
    var totalCost = state.currentCase.price * count;
    if (state.user.balance < totalCost) {
      toast('Нужно ' + formatPrice(totalCost), 'error');
      return;
    }
    state.user.balance -= totalCost;
    persistUser();
    updateBalanceUI();

    var wins = [];
    for (var i = 0; i < count; i++) {
      var won = pickWeighted(state.currentCase.items);
      var invItem = {
        id: 'inv_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 7),
        name: won.name,
        short: won.short || won.name,
        rarity: won.rarity,
        price: won.price,
        volume: won.volume,
        image: won.image,
        fromCase: state.currentCase.name,
        openedAt: Date.now(),
      };
      wins.push(invItem);
      state.user.inventory.push(invItem);
      pushLiveDrop({
        user: state.user.login,
        name: invItem.name,
        short: invItem.short,
        price: invItem.price,
        rarity: invItem.rarity,
        caseName: state.currentCase.name
      });
    }
    persistUser();

    if (count === 1 && !fast) {
      // use classic reel for single
      showMultiResult(wins);
      return;
    }
    showMultiResult(wins);
  }

  function showMultiResult(wins) {
    var overlay = document.getElementById('openingOverlay');
    var resultEl = document.getElementById('openingResult');
    var reel = document.getElementById('reel');
    if (reel) reel.innerHTML = '';
    resultEl.innerHTML = '<div class="multi-results">' + wins.map(function (item) {
      return '<div class="won-item rarity-' + item.rarity + '" style="border-top:3px solid">' +
        '<div class="won-name">' + esc(item.short || item.name) + '</div>' +
        '<div class="won-price">' + formatPrice(item.price) + '</div></div>';
    }).join('') + '</div><button class="btn btn-primary" id="closeOpening" style="margin-top:16px">Забрать</button>';
    resultEl.classList.add('show');
    overlay.classList.add('show');
    document.getElementById('closeOpening').onclick = function () {
      overlay.classList.remove('show');
      resultEl.classList.remove('show');
      toast('Получено предметов: ' + wins.length, 'success');
    };
  }

  // ---------- Upgrade wheel (canvas) ----------
  function drawUpgradeWheel(chance, rotationDeg) {
    var canvas = document.getElementById('upgradeWheel');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var size = canvas.width;
    var cx = size / 2, cy = size / 2, r = size / 2 - 8;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotationDeg || 0) * Math.PI / 180);

    var winAngle = (Math.max(0.5, Math.min(chance, 99)) / 100) * Math.PI * 2;
    // Win arc (green) centered at top for visual, but pointer is at top
    // Draw lose (red) full circle first
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#3a1520';
    ctx.fill();

    // Win sector - starts from -90deg (top) going clockwise for 'roll under' style
    // Actually pointer at top: win zone from -winAngle/2 to +winAngle/2 relative to 0 at right...
    // Standard: 0 rad = right. Top = -PI/2.
    // Put win arc centered at top: from -PI/2 - win/2 to -PI/2 + win/2
    var start = -Math.PI / 2 - winAngle / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, start, start + winAngle);
    ctx.closePath();
    ctx.fillStyle = '#1a5c3a';
    ctx.fill();

    // ticks
    for (var i = 0; i < 40; i++) {
      var a = (i / 40) * Math.PI * 2;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1;
      ctx.moveTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12));
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }

    // outer ring
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#2a3040';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.restore();
  }

  function spinUpgradeWheel(chance, win, onDone) {
    var canvas = document.getElementById('upgradeWheel');
    if (!canvas) { onDone(); return; }
    var wrap = canvas.parentElement;
    // Pointer is at top. Win zone is centered at top of the *drawn* wheel when rotation=0.
    // When we rotate the wheel clockwise by R degrees, the win zone moves.
    // Final rotation: if win, land so win zone is under pointer; if lose, land outside.
    var winAngleDeg = (Math.max(0.5, Math.min(chance, 99)) / 100) * 360;
    var baseSpins = 4 + Math.floor(Math.random() * 3); // full rotations
    var finalOffset;
    if (win) {
      // random position within win arc (arc is centered at 0 relative offset)
      finalOffset = (Math.random() - 0.5) * winAngleDeg * 0.85;
    } else {
      // outside win arc
      var loseSpan = 360 - winAngleDeg;
      finalOffset = winAngleDeg / 2 + 5 + Math.random() * (loseSpan - 10);
      if (Math.random() < 0.5) finalOffset = -finalOffset;
    }
    var totalDeg = baseSpins * 360 + finalOffset;

    wrap.classList.add('spinning');
    canvas.style.transition = 'none';
    canvas.style.transform = 'rotate(0deg)';
    // force reflow
    void canvas.offsetWidth;
    canvas.style.transition = 'transform 4.5s cubic-bezier(0.12, 0.8, 0.2, 1)';
    canvas.style.transform = 'rotate(' + totalDeg + 'deg)';

    setTimeout(function () {
      wrap.classList.remove('spinning');
      onDone();
    }, 4700);
  }


  async function init() {
    await checkServer();
    await tryRestoreSession();
    updateAuthUI();
    updateBalanceUI();
    renderCases();

    var promo = document.querySelector('.promo-text p');
    if (promo && typeof MARKET_SOURCE !== 'undefined') {
      promo.innerHTML = 'Цены и наличие с <a href="' + MARKET_SOURCE + '" target="_blank" rel="noopener" style="color:var(--primary)">market.csgo.com</a> (на ' + MARKET_UPDATED + '). Открывай кейсы, апгрейди, сохраняй инвентарь.';
    }

    document.querySelectorAll('[data-page]').forEach(function (el) {
      el.addEventListener('click', function (e) { e.preventDefault(); goPage(el.dataset.page); });
    });
    document.querySelectorAll('.filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.filter-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        state.filter = btn.dataset.filter;
        renderCases();
      });
    });

    document.getElementById('openCaseBtn').onclick = function () { openCaseN(1, false); };
    var btn5 = document.getElementById('openCase5Btn');
    if (btn5) btn5.onclick = function () { openCaseN(5, true); };
    document.getElementById('openFastBtn').onclick = function () { openCaseN(1, true); };
    drawUpgradeWheel(0, 0);
    loadFeed();
    setTimeout(botDropLoop, 2000);
    document.getElementById('addBalanceBtn').onclick = addDemoBalance;
    document.getElementById('closeAuth').onclick = hideAuthModal;
    document.getElementById('toggleAuthMode').onclick = function (e) {
      e.preventDefault();
      authMode = authMode === 'login' ? 'register' : 'login';
      showAuthModal();
    };
    document.getElementById('authForm').onsubmit = function (e) {
      e.preventDefault();
      var login = document.getElementById('authLogin').value.trim();
      var pass = document.getElementById('authPass').value;
      if (login && pass) doAuth(login, pass);
    };
    document.getElementById('authModal').addEventListener('click', function (e) {
      if (e.target.id === 'authModal') hideAuthModal();
    });
    document.getElementById('doUpgradeBtn').onclick = doUpgrade;

    var loginBtn = document.getElementById('loginBtn');
    if (loginBtn) loginBtn.onclick = function () { authMode = 'login'; showAuthModal(); };
  }

  document.addEventListener('DOMContentLoaded', init);
})();
