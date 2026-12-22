#!/usr/bin/env bash
# Installe Mooty Money sur Firebase. À lancer dans Google Cloud Shell :
#   bash installer.sh               adresse mooty-money.web.app
#   bash installer.sh autre-nom     une autre adresse
# On peut le relancer sans risque : ce qui existe déjà est conservé.
set -euo pipefail
cd "$(dirname "$0")"
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fb() { npx --yes firebase-tools@16.0.1 --config firebase.local.json "$@"; }
# Sur un projet tout neuf, Google met parfois quelques minutes à activer les droits
retry() {
  local n
  for n in 1 2 3 4 5 6 7 8; do
    "$@" && return 0
    [ "$n" = 8 ] || { echo "Google n'est pas encore prêt. Nouvel essai dans 30 secondes ($n/7)…"; sleep 30; }
  done
  return 1
}

OWNER=$(gcloud config get-value account 2>/dev/null || true)
[[ "$OWNER" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { echo "Aucun compte Google détecté. Ouvre https://shell.cloud.google.com, puis relance."; exit 1; }
read -rp "Seul le compte $OWNER pourra ouvrir l'appli. C'est bien le tien ? (o/n) " OK
[[ "$OK" =~ ^[oOyY] ]] || { echo "Arrêté. Ouvre Cloud Shell avec le bon compte, puis relance."; exit 1; }

SITE=${1:-$(cat .site 2>/dev/null || echo mooty-money)}
[[ "$SITE" =~ ^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$ ]] || { echo "Nom d'adresse invalide : 6 à 30 caractères, minuscules, chiffres et tirets."; exit 1; }

# Copies locales avec l'adresse, ignorées par git
sed "s/ADRESSE_AUTORISEE/$OWNER/" firestore.rules > firestore.local.rules
OWNER="$OWNER" SITE="$SITE" node -e '
  const fs = require("fs"), c = JSON.parse(fs.readFileSync("firebase.json", "utf8"));
  c.hosting.site = process.env.SITE;
  c.firestore.rules = "firestore.local.rules";
  c.auth = { providers: { googleSignIn: { oAuthBrandDisplayName: "Mooty Money", supportEmail: process.env.OWNER } } };
  fs.writeFileSync("firebase.local.json", JSON.stringify(c, null, 2));'

say "1/6 Projet Firebase"
[ -f .firebaserc ] && PROJECT=$(sed -n 's/.*"default": *"\(.*\)".*/\1/p' .firebaserc) || PROJECT=""
if [ -z "$PROJECT" ]; then
  PROJECT="mes-comptes-$(tr -dc a-z0-9 </dev/urandom | head -c 6 || true)"
  fb projects:create "$PROJECT" --display-name "Mooty Money" || {
    echo "Création refusée. Ouvre une fois https://console.firebase.google.com, accepte les conditions, puis relance."; exit 1; }
  printf '{ "projects": { "default": "%s" } }\n' "$PROJECT" > .firebaserc
fi
echo "Projet : $PROJECT"

say "2/6 Services"
retry gcloud services enable firestore.googleapis.com firebaserules.googleapis.com firebasehosting.googleapis.com identitytoolkit.googleapis.com --project "$PROJECT" --quiet
fb apps:list WEB --project "$PROJECT" --json | grep -q '"appId"' || fb apps:create WEB "Mooty Money" --project "$PROJECT"

say "3/6 Base de données (Union européenne)"
database() {
  gcloud firestore databases describe --database='(default)' --project "$PROJECT" >/dev/null 2>&1 ||
    fb firestore:databases:create '(default)' --location eur3 --delete-protection ENABLED --project "$PROJECT"
}
retry database

say "4/6 Règles d'accès, réservées à $OWNER"
retry fb deploy --only firestore:rules --project "$PROJECT" --non-interactive

say "5/6 Connexion Google et mise en ligne"
fb deploy --only auth --project "$PROJECT" --non-interactive ||
  echo "À faire à la main : https://console.firebase.google.com/project/$PROJECT/authentication/providers puis Google, Activer."
APP=$(fb apps:list WEB --project "$PROJECT" --json | sed -n 's/.*"appId": *"\([^"]*\)".*/\1/p' | head -1)
if ! fb hosting:sites:get "$SITE" --project "$PROJECT" >/dev/null 2>&1; then
  fb hosting:sites:create "$SITE" --app "$APP" --project "$PROJECT" --non-interactive || {
    echo "Impossible de réserver $SITE.web.app (message ci-dessus). Si l'adresse est déjà prise, relance avec un autre nom : bash installer.sh mon-autre-nom"; exit 1; }
fi
echo "$SITE" > .site
# La connexion Google n'accepte que les adresses déclarées
authorize() {
  local url="https://identitytoolkit.googleapis.com/admin/v2/projects/$PROJECT/config" tok body
  tok=$(gcloud auth print-access-token) || return 1
  body=$(curl -sf -H "Authorization: Bearer $tok" -H "x-goog-user-project: $PROJECT" "$url" | SITE="$SITE" node -e '
    const d = JSON.parse(require("fs").readFileSync(0, "utf8")).authorizedDomains ?? [];
    console.log(JSON.stringify({ authorizedDomains: [...new Set([...d, process.env.SITE + ".web.app", process.env.SITE + ".firebaseapp.com"])] }));') || return 1
  curl -sf -X PATCH -H "Authorization: Bearer $tok" -H "x-goog-user-project: $PROJECT" -H "Content-Type: application/json" -d "$body" "$url?updateMask=authorizedDomains" >/dev/null
}
retry authorize || echo "À faire à la main : https://console.firebase.google.com/project/$PROJECT/authentication/settings puis Domaines autorisés, ajoute $SITE.web.app"
retry fb deploy --only hosting --project "$PROJECT" --non-interactive

say "6/6 Déploiement automatique depuis GitHub"
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  SA="github-deploy@$PROJECT.iam.gserviceaccount.com"; KEY=$(mktemp); trap 'rm -f "$KEY"' EXIT
  grant() {
    for R in firebasehosting.admin firebaseauth.admin run.viewer serviceusage.apiKeysViewer; do
      gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role "roles/$R" --condition=None --quiet >/dev/null || return 1
    done
  }
  if {
    { gcloud iam service-accounts describe "$SA" --project "$PROJECT" >/dev/null 2>&1 ||
      { gcloud iam service-accounts create github-deploy --project "$PROJECT" --quiet && sleep 15; }; } &&
    grant &&
    gcloud iam service-accounts keys create "$KEY" --iam-account "$SA" --project "$PROJECT" --quiet &&
    gh secret set FIREBASE_SERVICE_ACCOUNT < "$KEY" &&
    gh variable set FIREBASE_PROJECT --body "$PROJECT" &&
    gh variable set FIREBASE_SITE --body "$SITE"
  }; then echo "OK : chaque modification sur la branche main sera mise en ligne."
  else echo "Non activé. L'appli marche quand même : relance ce script pour réessayer."; fi
else echo "Ignoré : GitHub n'est pas connecté (gh auth login). L'appli marche quand même."; fi

say "Terminé. Ton appli : https://$SITE.web.app"
