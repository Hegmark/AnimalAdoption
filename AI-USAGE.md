# AI-használat a projektben

## Hogyan használtam

AIt használtam a munka nagy részéhez: a konténerizációhoz, a CI/CD-hez, a tesztekhez és a megfigyelhetőséghez.
Tényleg írt kódot, nem csak tippeket adott, Dockerfile-okat, compose-fájlokat, workflow-kat és teszteket is.

A dokumentációt is nagyrészt az AI írta meg: a Markdown-fájlokat (README, ARCHITECTURE, DEPLOY, RECOVERY, SECURITY,
OBSERVABILITY és ez az írás is) ő fogalmazta meg először, én pedig átolvastam, pontosítottam és a projekthez igazítottam.

A lényeg, hogy nem kapkodva, hanem terv szerint: előbb összeraktam egy részletes,
fázisokra bontott tervet a követelmények és a kiinduló projekt alapján, és az adta a guideline-t az AI-nak. Így nem random
generált dolgokat, hanem azt, amit az adott fázis megkívánt. Minden fázist én indítottam és zártam le, és minden commit tőlem
van – az AI nem commitolt.

## Hogyan ellenőriztem

Amit az AI írt, azt nem fogadtam el vakon: utána mindent leteszteltem, és csak akkor
ment tovább, ha tényleg működött.

- a tesztek (Jest + Supertest memóriabeli MongoDB-vel, Karma headless, Playwright e2e) a CI-ban futnak ([TESTING.md](TESTING.md)), és az üzleti logikát is fedik
- a verzióváltást és visszaállítást végig is csináltam, nem csak leírtam (`/version` 1.0.0 → 1.1.0 → 1.0.0, [DEPLOY.md](DEPLOY.md)), és a mentés–visszaállítási drillt is ([RECOVERY.md](RECOVERY.md));
- a biztonsági ellenőrzések (`npm audit`, Trivy, SBOM) kimenetét átnéztem ([SECURITY.md](SECURITY.md)), nem csak bekapcsoltam.

## Ki miért felelt

A tervezési döntések az enyémek maradtak, az AI az alternatívákat és indoklásukat szedte össze, de a döntést én hoztam meg.
A scope, a titkok kezelése, minden commit nálam volt.

Összefoglalva: az AI-t érdemi kódíráshoz használtam, de egy részletes terv mentén és folyamatos teszteléssel kontroll alatt tartva.
A döntések, a verziótörténet és a bizonyítékok mögött én állok.
