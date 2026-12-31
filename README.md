# Mooty Money

Suivi de comptes personnel : pointage des dépenses, découvert, projection de fin de mois, stats et historique.
Pages statiques sur Firebase Hosting, données dans Firestore, connexion Google réservée à un seul compte.

**Ce dépôt est public : aucun montant ni adresse e-mail ne doit y être ajouté.** Les données vivent uniquement dans Firestore. Les fichiers `mes-donnees*.json` et `mes-comptes-*.json` sont ignorés par git.

## Installer

1. Ouvre https://shell.cloud.google.com avec le compte Google qui aura accès à l'appli.
2. Connecte GitHub, pour le déploiement automatique : `gh auth login` (GitHub.com, HTTPS, puis le navigateur).
3. Récupère le projet : `git clone https://github.com/mootygraphie/pointage && cd pointage`
4. Lance : `bash installer.sh` (ou `bash installer.sh autre-nom` pour une autre adresse que mooty-money.web.app)

Le script crée le projet Firebase, la base, les règles et la connexion Google, met le site en ligne, puis branche le déploiement automatique : tout ce qui arrive sur `main` est publié.
Si tu modifies `firestore.rules`, relance `bash installer.sh` : GitHub ne publie que le site.

## Développer

- Calculs : `node --test tests/*.test.mjs`
- En local : `npx firebase-tools emulators:start --project demo-comptes`, puis http://localhost:5000

## Code d'accès

Le code à 6 chiffres et l'empreinte (WebAuthn) verrouillent l'écran de l'appli. Il est redemandé à chaque ouverture et après 4 minutes sans activité, mais pas quand on actualise la page. Le code n'est jamais enregistré en clair : seule une empreinte PBKDF2 salée va dans `config/main`. La protection des données elles-mêmes repose sur la connexion Google et `firestore.rules`.

## Scan de ticket et rappels

`ticket.js` lit la photo sur l'appareil avec Tesseract.js (Apache 2.0, fichiers dans `public/ocr/`) : aucune image n'est envoyée. `agenda.js` fabrique le fichier `.ics` et les liens Google Agenda.

`sw.js` affiche des notifications locales, sans serveur, sur les navigateurs qui savent réveiller une appli installée (Chrome sur Android). Ailleurs, l'agenda prend le relais.

## Supprimer et modifier

Toute suppression passe par `sure()` dans `app.js`, qui demande confirmation par-dessus le volet ouvert. Icônes communes dans `ACT` : crayon pour modifier, corbeille pour supprimer.

## Abonnements du compte conso

Un abonnement payé avec le compte conso est une ligne de `items` avec `acc: 'conso'`. Il ne compte pas dans le compte courant. Le pointer crée l'achat `conso/{mois}.e[id de la ligne]`, marqué `sub: true` ; le dépointer le supprime.

## Compte conso par catégorie

L'écran Conso range les dépenses du mois par catégorie, avec la part de chacune, abonnements compris. Une opération de la banque est comptée dès sa lecture. Si son nom n'a pas encore de catégorie retenue (`config/bank.rules`), elle attend dans « À catégoriser » (`conso.e.q`), avec une proposition à valider d'un appui. Une catégorie ajoutée existe tant qu'une dépense la porte. Le compte courant suit la même règle : « Loisirs » y est toujours proposée, et « Nouvelle » crée une catégorie partout où l'on en choisit une.

Le salaire fait passer au mois suivant, sur les deux comptes (`monthly` dans `rapproche.js`) : une dépense faite dès son arrivée compte dans ce mois. La date est celle de l'achat quand la banque la donne. Avant le premier mois de l'appli, Conso montre les opérations de la banque sans toucher à aucun budget (`oldMonth` dans `mouvements.js`). Elles se catégorisent à la main : seul un choix marqué `ok` dans `bankTx.k` compte, un choix plus ancien devient une proposition. `bankTx.pm` garde le mois d'avant l'appli choisi à la main.

Une dépense payée peut compter le mois d'avant ou d'après sa date (`spots` et `shift` dans `rattache.js`) : elle change de mois sans être copiée, sa date et les soldes restent les mêmes. Pas au-delà, car la fin de mois ne regarde que les mois voisins.

## Liaison bancaire (lecture seule)
`functions/` lit les comptes par Enable Banking, sans aucune fonction de paiement. `banque.sh`, lancé dans Google Cloud Shell, contrôle l'offre Blaze et la clé, range la clé dans Secret Manager puis met le serveur en ligne. GitHub ne déploie que le site, pas ce serveur. Tests : `tests/banque.test.mjs`, sans réseau.

`public/rapproche.js` propose de relier les opérations aux dépenses, au salaire, aux épargnes et aux achats. Rien n'est écrit sans validation. Une opération reliée est notée dans le pointage (`tx`), donc dépointer la libère. Tests : `tests/rapproche.test.mjs`.

`public/mouvements.js` réunit les mouvements des deux comptes, passés (`bankTx`, plus ce qui est noté à la main) et à venir (`bank/{banque}.next`, complété par les dépenses prévues). Un virement entre les deux comptes ne compte qu'une fois. Tests : `tests/mouvements.test.mjs`.

`public/rattache.js` rattache à la main une opération passée à une dépense prévue, une catégorie, un abonnement ou un achat, change ce choix ou le détache. Une catégorie seule crée une dépense isolée (`items.bk` = l'opération) ou un achat ; `bk` dit qu'ils n'existent que par elle, donc détacher les retire. Le choix est retenu par nom (`config/bank.rules`). Avant le premier mois de l'appli, seul le type est noté (`bankTx.k`), aucun mois ne change. Ignorer (`bankTx.l = 'no'`) défait aussi le lien : l'opération ne compte plus nulle part. Tests : `tests/rattache.test.mjs`.

Sur Courant, une catégorie dont toutes les dépenses du mois sont « pas prévues » n’est jamais finie (`progress().free`) : elle reste avec les sections en cours. Test : `tests/calc.test.mjs`.

Une dépense « pas prévue » peut devenir un abonnement (`subscribe` dans `rattache.js`), sur le compte courant ou conso : elle en est le premier paiement, sans être comptée deux fois ni rester en excès. Les mêmes paiements déjà notés les mois suivants sont repris. Avant le premier mois, l'abonnement commence au premier mois et n'est pas pointé. Supprimer une dépense qui revient lui donne une fin (`to`, voir `lastKept` dans `calc.js`) : ses paiements restent dans leurs mois.

Fin de mois : seul le salaire est compté d'avance (`awaited` dans `calc.js`). Toute autre rentrée attend d'être arrivée : pointée si aucune banque n'est reliée, visible dans le solde lu sinon. Banque reliée, le calcul part du solde affiché (`projection` dans `mouvements.js`) : un paiement en attente déjà déduit y est traité comme passé. `gap` donne ce qui sépare la fin de mois de « solde moins à passer », et l'écran le dit.

Une rentrée peut être liée à la dépense qu'elle rembourse (`rb`, dans `months.done` ; `conso.r` si elle arrive sur le compte conso ; `bankTx` avant le premier mois). `refunds` dans `calc.js` : la dépense compte pour son montant net, dans son mois, et la rentrée n'est plus un gain, sauf ce qui dépasse la dépense. Les soldes et le budget conso suivent l'argent là et quand il arrive.

Un libellé personnalisé (`lib`) remplace le nom d'une opération, pour cette fois seulement. Il est gardé avec l'opération (`bankTx`) et avec la ligne pointée (`months.done`) ou l'achat (`conso.e`) qu'elle est seule à pointer. Le nom d'origine n'est jamais modifié.
