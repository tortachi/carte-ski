#!/usr/bin/env bash
# Sur GitHub seulement (.github/workflows/tests.yml) : installe le navigateur de test et ses paquets système.
# Usage : bash tools/navigateur-ci.sh webkit
#
# Le serveur Ubuntu de GitHub tombe parfois à 100 ko/s, pour 140 Mo à prendre avec WebKit : la publication échouait.
# - Les paquets sont gardés d'une exécution à l'autre dans $RESERVE (cache de tests.yml). apt les compare à la liste
#   signée d'Ubuntu et ne télécharge que ceux qui manquent ou ont changé.
# - Après un premier essai trop long, l'autre serveur d'Ubuntu prend le relais ; ce qui est déjà pris est gardé.
set -u
NAVIGATEUR=$1
RESERVE=${RESERVE:-$HOME/paquets-apt}
ARCHIVES=/var/cache/apt/archives
MIROIRS=/etc/apt/apt-mirrors.txt
shopt -s nullglob
mkdir -p "$RESERVE"

# apt abandonne un serveur muet après 20 s et réessaie
printf 'Acquire::Retries "3";\nAcquire::http::Timeout "20";\nAcquire::https::Timeout "20";\n' |
  sudo tee /etc/apt/apt.conf.d/99-delais > /dev/null
gardes=("$RESERVE"/*.deb)
if [ ${#gardes[@]} -gt 0 ]; then sudo mv "${gardes[@]}" "$ARCHIVES"/; fi
echo "Paquets en réserve : ${#gardes[@]}"

# « timeout » n'arrête pas apt-get, lancé par sudo : sans l'arrêter ici, il garde le verrou des paquets et les essais
# suivants échouent aussitôt
arreter_apt() {
  sudo pkill -TERM -x 'apt-get|dpkg'
  for _ in 1 2 3 4 5; do
    pgrep -x 'apt-get|dpkg' > /dev/null || break
    sleep 2
  done
  sudo pkill -KILL -x 'apt-get|dpkg'
  sudo dpkg --configure -a
}
# Le serveur « azure » est le premier de la liste : l'enlever, s'il en reste un autre
changer_serveur() {
  if grep -q azure "$MIROIRS" && grep -qv azure "$MIROIRS"; then
    sudo sed -i '/azure/d' "$MIROIRS"
    echo "Serveur de paquets : $(head -1 "$MIROIRS")"
  fi
}

# d'habitude moins d'une minute ; au pire 14 minutes, moins que les 20 minutes de la tâche
for duree in 4m 5m 5m; do
  if timeout "$duree" npx playwright install --with-deps "$NAVIGATEUR"; then
    sudo apt-get autoclean > /dev/null # les versions remplacées ne restent pas en réserve
    pris=("$ARCHIVES"/*.deb)
    if [ ${#pris[@]} -gt 0 ]; then cp "${pris[@]}" "$RESERVE"/; fi
    echo "Paquets gardés : ${#pris[@]}"
    exit 0
  fi
  echo "::warning::Installation du navigateur interrompue (après $duree)"
  arreter_apt
  changer_serveur
done
exit 1
