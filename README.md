# Állat Örökbefogadási Platform – MEAN Stack Projekt

Teljes körű webes alkalmazás állatok örökbefogadásának támogatására.
A rendszer **MEAN** (MongoDB · ExpressJS · Angular 2+ · NodeJS) stackre épül, **TypeScript** nyelven,
és **konténerizált**, reprodukálható környezetben futtatható.

---

## Architektúra

| Komponens | Technológia | Port | Megjegyzés |
|-----------|-------------|------|------------|
| Adatbázis | MongoDB (konténer) | 27017 | Tartós adattárolás named volume-on |
| API | Express + Node.js | 5000 | REST API, session-alapú autentikáció |
| Kliens | Angular 19 (nginx) | 4200 (dev) / 8080 (prod) | Statikus SPA, az `/api`-t és `/uploads`-ot az API-hoz proxyzza |
| E-mail | MailHog (fejlesztői SMTP) | 8025 (webes felület) | Kimenő e-mailek elkapása fejlesztéshez |

A kliens **relatív** URL-eket használ, amelyeket az nginx reverse proxy továbbít az API-nak,
így a rendszer bármely környezetben, portfüggetlenül működik (nincs beégetett hoszt).

---

## Funkciók és jogosultságok

- **Vendégek**: böngészhetik az állatokat és a híreket.
- **Örökbefogadók** (regisztráció után): kedvencek jelölése, örökbefogadási kérelem benyújtása és
  követése, időpont-egyeztetés ismerkedésre.
- **Admin**: állatok kezelése (képfeltöltéssel), hírek posztolása, kérelmek elbírálása.

### Kiemelt feldolgozás / integráció

- **Képfeldolgozás (sharp, szinkron)**: feltöltéskor a kép automatikus elforgatása, EXIF-adatok
  eltávolítása, **vízjel** ráhelyezése, tömörített **WebP** fő kép + **bélyegkép** előállítása.
  Egy állathoz **több kép** is feltölthető: az első kép a (vízjel nélküli) borító/bélyegkép,
  a többi vízjellel, lapozható galériában jelenik meg az állat oldalán.
- **Örökbefogadási munkafolyamat + e-mail**: egy kérelem jóváhagyásakor az állat **foglaltra**
  kerül, a többi függő kérelem **automatikusan elutasításra** kerül, és minden érintett örökbefogadó
  **e-mail értesítést** kap (MailHog-on keresztül). Az e-mailküldés hibatűrő: többszöri újrapróbálás
  után sem dob hibát, a kérelem állapota ettől függetlenül elmentésre kerül.

---

## Felhasználói folyamatok

A rendszer legalább három dokumentált folyamatot támogat, köztük egy hiba-/helyreállítási utat:

1. **Örökbefogadó – alapfolyamat:** regisztráció → bejelentkezés → állatok böngészése →
   örökbefogadási kérelem beküldése. (e2e teszt fedi: `e2e/tests/adoption.spec.ts`.)
2. **Admin – munkafolyamat:** állat feltöltése (a kép feldolgozva + vízjellel) → kérelmek
   áttekintése → egy kérelem **jóváhagyása**, amire a többi függő kérelem automatikusan
   elutasításra kerül, az állat foglaltra áll, és az érintett örökbefogadók e-mailt kapnak.
   (integrációs teszt fedi: `server/test/integration/adoption.test.ts`.)
3. **Hiba / helyreállítás:** státuszváltáskor az **e-mail küldése meghiúsul** → a kérelem
   állapota ettől függetlenül elmentésre kerül, a hiba naplózásra és háromszori
   újrapróbálásra kerül, majd feladja – a munkafolyamatot sosem töri meg.
   (teszt fedi: `server/test/unit/mailer.test.ts`; duplikált kérelem elutasítása:
   `server/test/integration/adoption.test.ts`.)

---

## Előfeltételek

- **Docker Desktop** (vagy Docker Engine + Compose plugin).
- *Opcionális* – csak konténer nélküli fejlesztéshez: **Node.js 22+**.

---

## Gyors indítás (Docker)

```bash
# 1. Környezeti változók (a gyökérben) — csak a session titok kell hozzá
cp .env.example .env            # szükség esetén állíts be erős SESSION_SECRET-et

# 2. A teljes stack indítása (MongoDB + API + kliens + MailHog + Prometheus + Grafana)
docker compose up -d --build

# 3. Adatbázis feltöltése minta-adatokkal (felhasználók + állatok + hír)
docker compose --profile seed run --build --rm seed

# 4. Megnyitás böngészőben
#    Alkalmazás:  http://localhost:4200
#    MailHog:     http://localhost:8025
#    Grafana:     http://localhost:3000
#    Prometheus:  http://localhost:9090
```

**Belépési adatok** (a seed hozza létre):

| Szerep | Email | Jelszó |
|--------|-------|--------|
| Admin | `admin@example.com` | `admin123` |
| Örökbefogadó | `user@example.com` | `user123` |

Leállítás:

```bash
docker compose down            # leállítás, az adatok megmaradnak
docker compose down -v         # leállítás + az adatbázis és feltöltések törlése
```

---

## Környezetek

A konfiguráció egy közös alapból és környezet-specifikus felülírásokból áll:

| Fájl | Szerep |
|------|--------|
| `docker-compose.yml` | Közös alap (minden szolgáltatás, a monitoringgal együtt) |
| `docker-compose.override.yml` | **Dev** – automatikusan érvényesül; közzéteszi a portokat |
| `docker-compose.staging.yml` | **Staging** – prod-tükör külön projektként (kliens: 8090) |
| `docker-compose.prod.yml` | **Prod** – kötelező `SESSION_SECRET` és `IMAGE_TAG` (verziózott image-ek), csak a kliens érhető el kívülről (8080) |

A környezetenkénti konfiguráció env-fájlokból jön (`.env.example`, `.env.staging.example`,
`.env.prod.example` – a példák verziókezeltek, a valódi `.env*` fájlok nem).

Prod indítása elkülönített projektként (a dev mellett is futhat):

```bash
# SESSION_SECRET és IMAGE_TAG kötelező – enélkül a prod stack nem indul el
IMAGE_TAG=$(cat VERSION) GIT_COMMIT=$(git rev-parse --short HEAD) \
SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))") \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml -p animaladoption_prod up -d --build

docker compose -f docker-compose.yml -f docker-compose.prod.yml -p animaladoption_prod \
  --profile seed run --build --rm seed
# Alkalmazás: http://localhost:8080
```

Staging (a dev és prod mellett is futhat, külön projektként):

```bash
cp .env.staging.example .env.staging   # állíts be erős SESSION_SECRET-et
IMAGE_TAG=$(cat VERSION) GIT_COMMIT=$(git rev-parse --short HEAD) \
docker compose --env-file .env.staging -f docker-compose.yml -f docker-compose.staging.yml \
  -p animaladoption_staging up -d --build
# Alkalmazás: http://localhost:8090
```

A verziózásról és a (kipróbált) visszaállításról: [DEPLOY.md](DEPLOY.md).

### Automatikus kiadás (CD)

Egy `vX.Y.Z` Git-tag kiadást indít: a `.github/workflows/release.yml` mindkét
image-et megépíti, Trivy-vel ellenőrzi, **cosign**-nal (kulcs nélküli, GitHub OIDC)
aláírja, a **GHCR**-be tölti (`ghcr.io/<owner>/animaladoption-{server,client}:<verzió>`,
`latest` nélkül), majd GitHub Release-t készít automatikus jegyzetekkel és a
mellékelt SBOM-okkal. A kész, aláírt image a `IMAGE_REGISTRY=ghcr.io/<owner>/`
beállításával húzható le build nélkül. Részletek és a promóciós folyamat
(dev → staging → prod): [DEPLOY.md](DEPLOY.md).

---

## Hasznos parancsok

```bash
docker compose logs -f server                      # szerver logok
docker compose --profile seed run --build --rm seed        # (újra)seedelés – idempotens
docker compose ps                                  # szolgáltatások állapota
docker compose --profile backup run --rm backup            # adatbázis mentése (backups volume)
docker compose --profile restore run --rm restore          # visszaállítás a legújabb mentésből
```

---

## Konténer nélküli fejlesztés (opcionális)

A MongoDB-t és a MailHog-ot érdemes konténerben hagyni, az alkalmazást pedig a hoszton futtatni:

```bash
# Szerver
cd server
cp .env.example .env            # MONGODB_URI, SESSION_SECRET, SMTP_* a hoszthoz
npm install
npm run build && npm start      # vagy: npm run seed

# Kliens (másik terminálban)
cd animal-adoption-client
npm install
npm start                       # ng serve; az /api és /uploads az 5000-re proxyzva (proxy.conf.json)
```

---

## Tesztelés

Három rétegű, automatizált tesztkészlet; részletek: [TESTING.md](TESTING.md).
A CI (`.github/workflows/ci.yml`) minden push/PR esetén mindhármat lefuttatja.

- **Szerver (Jest + Supertest)** – memóriabeli MongoDB-vel, külső szolgáltatás nélkül:
  ```bash
  cd server && npm ci && npm test
  ```
  Lefedi az autentikációt, az állatkezelést, a képfeldolgozást és az örökbefogadási
  munkafolyamatot (jóváhagyás → a többi kérelem automatikus elutasítása), a hibaágakkal együtt.

- **Kliens (Karma + Jasmine, headless Chrome):**
  ```bash
  cd animal-adoption-client && npm ci && npm run test:ci
  ```

- **End-to-end (Playwright)** – a futó stack ellen (regisztráció → belépés → örökbefogadási kérelem):
  ```bash
  docker compose up -d --build
  docker compose --profile seed run --build --rm seed
  cd e2e && npm ci && npx playwright install chromium && npx playwright test
  ```

Biztonsági és ellátásilánc-ellenőrzések (függőség- és image-vizsgálat, SBOM) a
`.github/workflows/security.yml` munkafolyamatban futnak; részletek: [SECURITY.md](SECURITY.md).

---

## Megfigyelhetőség

A monitoring a teljes stack részeként, alapértelmezetten elindul (`docker compose up`).
Részletek és az SLI/SLO: [OBSERVABILITY.md](OBSERVABILITY.md).

- **A szerver** strukturált JSON naplót ír (pino), és méri magát: a `GET /metrics`
  végponton Prometheus-formátumban közzéteszi a kérések számát/késleltetését és az
  üzleti számlálókat (örökbefogadások, feldolgozott képek).
- **Prometheus** (http://localhost:9090) – idősoros adatbázis: 15 másodpercenként
  „lekaparja" (`scrape`) a szerver `/metrics` végpontját, és eltárolja a méréseket.
  Ez a *nyers* lekérdező-/adatgyűjtő felület (itt nincsenek kész grafikonok) – a
  `Status → Targets` alatt látszik, hogy a `server` célpont `UP`-e.
- **Grafana** (http://localhost:3000) – a *vizuális* dashboard: a Prometheusból
  olvasva grafikonokon mutatja a kérések ütemét, a p95 késleltetést, az 5xx hibaarányt
  és az üzleti számlálókat. Bejelentkezés nélkül nyílik, az **„Animal Adoption — overview"**
  dashboarddal.

> Ha a Prometheus/Grafana üresnek tűnik: adatok csak **forgalom után** és az első
> `scrape` (≈15 mp) elteltével jelennek meg. A kész grafikonok a **Grafanában** (3000)
> vannak, nem a Prometheus felületén (9090).

---

## Mentés és helyreállítás

A MongoDB `mongodump`-pal menthető egy elkülönített `backups` volume-ra (időbélyeges,
tömörített archívum), és `mongorestore --drop`-pal állítható vissza – mindkettő egyszeri
compose-szolgáltatás (`backup` / `restore` profil). A visszaállítást **ténylegesen
kipróbáltuk** (seed → mentés → adatbázis eldobása → visszaállítás → a rekordszámok
pontosan visszaálltak). A mentési ütemezés, a helyreállítási bizonyíték és a hibatűrési
viselkedés részletei: [RECOVERY.md](RECOVERY.md).

---

## Dokumentáció

| Dokumentum | Tartalom |
|------------|----------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Rendszerarchitektúra és a tervezési döntések (ADR-ek, indoklással) |
| [DEPLOY.md](DEPLOY.md) | Verziózás, visszaállítás, automatikus kiadás (CD), promóciós folyamat |
| [SECURITY.md](SECURITY.md) | Titkok, hardening, függőség- és image-vizsgálat, SBOM, image-aláírás |
| [OBSERVABILITY.md](OBSERVABILITY.md) | Naplózás, metrikák, dashboard, SLI/SLO |
| [TESTING.md](TESTING.md) | A háromrétegű tesztkészlet és a CI |
| [RECOVERY.md](RECOVERY.md) | Mentés, visszaállítás (kipróbálva), hibatűrés |
| [AI-USAGE.md](AI-USAGE.md) | Az AI-támogatott munkafolyamat szakmai áttekintése |

---

## Konfiguráció (környezeti változók)

| Változó | Alapértelmezés | Leírás |
|---------|----------------|--------|
| `MONGODB_URI` | – (kötelező) | MongoDB kapcsolati URI |
| `SESSION_SECRET` | dev: beégetett placeholder / prod: **kötelező** | Session cookie aláíró titka |
| `CORS_ORIGINS` | `http://localhost:4200,http://localhost:8080` | Engedélyezett böngésző-originek (vesszővel) |
| `SESSION_COOKIE_SECURE` | `false` | `true` HTTPS mögött (Secure cookie) |
| `SMTP_HOST` / `SMTP_PORT` | `localhost` / `1025` | SMTP szerver (konténerben: `mailhog`) |
| `MAIL_FROM` | `Örökbefogadás <no-reply@orokbefogadas.local>` | Kimenő e-mail feladó |

A titkok **soha nincsenek verziókezelve** – csak a `.env.example` fájlok. A szerver hiányzó
kötelező változó esetén egyértelmű hibaüzenettel leáll. Részletek: [SECURITY.md](SECURITY.md).

---

## Adatmodell

A MongoDB adatbázis **4 kollekciót** tartalmaz:

| Kollekció | Tartalom |
|-----------|----------|
| `users` | Felhasználói fiókok (admin, örökbefogadó) |
| `animals` | Örökbefogadásra elérhető állatok (képek, bélyegkép) |
| `adoptionRequests` | Örökbefogadási kérelmek és állapotuk |
| `news` | Hírek, frissítések |
