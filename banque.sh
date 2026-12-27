#!/usr/bin/env bash
# Installe le serveur de liaison bancaire (lecture seule). À lancer dans Google Cloud Shell,
# après y avoir importé le fichier .pem d'Enable Banking :
#   bash banque.sh
# On peut le relancer sans risque. La clé va dans Secret Manager, jamais sur GitHub.
set -euo pipefail
cd "$(dirname "$0")"
# Sans cela, gcloud peut attendre une réponse à une question que le script masque
export CLOUDSDK_CORE_DISABLE_PROMPTS=1
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\n\033[1mArrêté.\033[0m %s\n' "$*"; exit 1; }
fb() { npx --yes firebase-tools@16.0.1 --config firebase.banque.json "$@" </dev/null; }

say "1/5 Compte et projet"
OWNER=$(gcloud config get-value account 2>/dev/null || true)
[[ "$OWNER" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || stop "Aucun compte Google détecté. Ouvre https://shell.cloud.google.com, puis relance."
PROJECT=${1:-}
[ -n "$PROJECT" ] || { [ -f .firebaserc ] && PROJECT=$(sed -n 's/.*"default": *"\(.*\)".*/\1/p' .firebaserc); } || true
if [ -z "$PROJECT" ]; then
  mapfile -t FOUND < <(gcloud projects list --filter='projectId:mes-comptes-* AND lifecycleState:ACTIVE' --format='value(projectId)')
  [ "${#FOUND[@]}" = 1 ] || stop "Projets trouvés : ${FOUND[*]:-aucun}. Relance avec le bon : bash banque.sh nom-du-projet"
  PROJECT=${FOUND[0]}
fi
SITE="https://$(cat .site 2>/dev/null || echo mooty-money).web.app/"
echo "Projet : $PROJECT"
echo "Appli  : $SITE"
read -rp "Seul $OWNER pourra lire les comptes. C'est le compte que tu utilises dans l'appli ? (o/n) " OK
[[ "$OK" =~ ^[oOyY] ]] || stop "Ouvre Cloud Shell avec le bon compte, puis relance."

say "2/5 Offre Blaze"
BILL=$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)') || stop "Impossible de lire la facturation (message ci-dessus)."
[ "$BILL" = True ] || stop "L'offre Blaze n'est pas active : https://console.firebase.google.com/project/$PROJECT/usage/details"
echo "OK : active."

say "3/5 Clé d'Enable Banking"
mapfile -t KEYS < <(find "$HOME" . -maxdepth 1 -name '*.pem' -exec realpath {} + | sort -u)
echo "Activation du coffre-fort (jusqu'à une minute)…"
gcloud services enable secretmanager.googleapis.com --project "$PROJECT" --quiet
SEEN=$(gcloud secrets describe BANQUE_CLE --project "$PROJECT" --format='value(name)' 2>/dev/null || true)
APP=""
if [ "${#KEYS[@]}" = 1 ]; then
  APP=$(basename "${KEYS[0]}" .pem | grep -oE '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}' || true)
  [ -n "$APP" ] || stop "Le fichier .pem doit garder son nom d'origine, avec l'identifiant de l'accès."
  chmod 600 "${KEYS[0]}"
  node functions/verif.js "${KEYS[0]}" "$APP" "$SITE" || exit 1
  # Juste après l'activation, le coffre-fort peut refuser pendant une ou deux minutes
  put() {
    if gcloud secrets describe BANQUE_CLE --project "$PROJECT" >/dev/null 2>&1; then gcloud secrets versions add BANQUE_CLE --data-file="${KEYS[0]}" --project "$PROJECT" --quiet
    else gcloud secrets create BANQUE_CLE --replication-policy=user-managed --locations=europe-west1 --data-file="${KEYS[0]}" --project "$PROJECT" --quiet; fi
  }
  for n in 1 2 3 4 5 6 7 8; do
    put && break
    [ "$n" = 8 ] && stop "Le coffre-fort refuse encore la clé (message ci-dessus). Ton fichier est toujours là : relance dans quelques minutes."
    echo "Le coffre-fort n'est pas encore prêt. Nouvel essai dans 20 secondes ($n/7)…"; sleep 20
  done
  printf 'BANQUE_APP=%s\nPROPRIETAIRE=%s\nSITE_URL=%s\n' "$APP" "$OWNER" "$SITE" > functions/.env
  shred -u "${KEYS[0]}"
  echo "Clé rangée dans le coffre-fort. La copie importée ici est effacée ; garde ton original."
elif [ "${#KEYS[@]}" = 0 ] && [ -n "$SEEN" ] && [ -f functions/.env ]; then echo "Déjà installée."
elif [ "${#KEYS[@]}" = 0 ]; then stop "Importe ton fichier .pem : menu ⋮ de Cloud Shell, puis Importer (Upload). Relance ensuite."
else stop "Plusieurs fichiers .pem trouvés. Garde seulement celui de Mooty Money : ${KEYS[*]}"; fi

say "4/5 Services Google (une à deux minutes)"
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com cloudscheduler.googleapis.com fcm.googleapis.com fcmregistrations.googleapis.com firebaseinstallations.googleapis.com --project "$PROJECT" --quiet

say "5/5 Mise en ligne du serveur (quelques minutes)"
(cd functions && npm ci --no-audit --no-fund --loglevel=error)
for n in 1 2 3 4; do
  # --force : règle aussi le nettoyage automatique des anciennes versions, pour ne rien payer en stockage
  fb deploy --only functions:banque --project "$PROJECT" --non-interactive --force && break
  [ "$n" = 4 ] && stop "La mise en ligne n'a pas abouti. Copie le dernier message dans la discussion."
  echo "Google n'est pas encore prêt. Nouvel essai dans une minute ($n/3)…"; sleep 60
done
say "Terminé. Le serveur est en place, en lecture seule. Les banques déjà reliées le restent."
