# CaseDemo — CS2 кейсы (демо)

Сайт с открытием кейсов CS2, инвентарём и апгрейдом.  
Цены и наличие — с [market.csgo.com](https://market.csgo.com/ru/), картинки — Steam CDN.

**Авторизация общая для всех устройств:** данные логинов и инвентаря хранятся на сервере в файле `users.json`.

---

## Быстрый старт (локально)

Нужен [Node.js](https://nodejs.org/) 18+.

```bash
git clone https://github.com/ВАШ_ЛОГИН/cs2-cases-demo.git
cd cs2-cases-demo
npm start
```

Открой в браузере: **http://localhost:3000**

1. Нажми **Войти** → **Зарегистрироваться**
2. Открой кейс — предметы попадут в инвентарь
3. С другого устройства зайди на тот же адрес тем же логином — инвентарь тот же

Бейдж **«сервер»** в шапке = данные на сервере.  
Если открыть только `index.html` без `npm start` — режим **«локально»** (без общей авторизации).

---

## Загрузка на GitHub

### 1. Создай репозиторий

На [github.com/new](https://github.com/new):
- Repository name: `cs2-cases-demo`
- Public
- **Не** ставь галочки «Add README / .gitignore» (они уже в проекте)

### 2. Залей код

В папке проекта:

```bash
git init
git add .
git commit -m "CaseDemo: cases, inventory, upgrade, server auth"
git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/cs2-cases-demo.git
git push -u origin main
```

Подставь свой логин GitHub вместо `ВАШ_ЛОГИН`.

> `users.json` в `.gitignore` — аккаунты **не** попадут в репозиторий.

---

## Деплой в интернет (телефон + ПК)

GitHub сам Node-сервер не запускает. Нужен хостинг:

### Render (бесплатно)

1. [render.com](https://render.com) → New → Web Service
2. Подключи репозиторий `cs2-cases-demo`
3. **Start Command:** `node server.js`
4. Free plan → Deploy
5. URL вида `https://cs2-cases-demo.onrender.com`

С любого устройства открывай этот URL — один аккаунт, общий инвентарь.

> Free-тариф «засыпает» без трафика ~15 мин. Первый заход после сна — 30–60 сек.

### Railway

1. [railway.app](https://railway.app) → Deploy from GitHub
2. Start Command: `node server.js`
3. Deploy → открой домен

### Свой сервер / ПК

```bash
npm start
# или: npx pm2 start server.js --name casedemo
```

---

## API

| Метод | Путь | Описание |
|--------|------|----------|
| GET | `/api/status` | Сервер жив |
| POST | `/api/register` | `{ "login", "pass" }` |
| POST | `/api/login` | `{ "login", "pass" }` |
| GET | `/api/me` | Header `Authorization: Bearer <token>` |
| POST | `/api/sync` | Сохранить balance + inventory |

Пароли: **SHA-256(password + salt)**, не в открытом виде.

---

## Структура

```
cs2-cases-demo/
├── index.html
├── styles.css
├── app.js
├── data.js         # кейсы, цены market.csgo.com
├── server.js       # сервер + users.json
├── package.json
├── .gitignore
└── README.md
```

После первой регистрации появится `users.json` (не коммитится).

---

## Важно

- Демо, не настоящий маркет и не игра на деньги.
- Цены — снимок market.csgo.com, не live.
- Не используйте важные пароли в этом учебном проекте.
