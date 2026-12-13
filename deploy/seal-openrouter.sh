#!/usr/bin/env bash
# Alleen de HKH-sleutel toevoegen of vervangen. Geen clusterverbinding nodig.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
cert=../../robberts-infrastructure/manifests/cluster-bootstrap/cluster-cert.pem
target=base/sealed-secret-runtime.yaml
[[ -s $cert && -s $target ]] || { echo "Certificaat of SealedSecret ontbreekt." >&2; exit 1; }
tmp=$(mktemp "${target}.XXXXXX")
trap 'rm -f "$tmp"' EXIT
cp "$target" "$tmp"
read -r -s -p "Plak de OpenRouter-sleutel van HKH en druk op Enter: " key
echo
[[ -n $key && $key != *[[:space:]]* ]] || { echo "Ongeldige invoer." >&2; exit 1; }
printf '%s' "$key" | kubectl create secret generic hkh-runtime --namespace hkh \
  --from-file=OPENROUTER_TOKEN=/dev/stdin --dry-run=client -o json |
  kubeseal --cert "$cert" --format yaml --merge-into "$tmp"
unset key
grep -q '^    OPENROUTER_TOKEN: .' "$tmp"
mv "$tmp" "$target"
echo "De sleutel is lokaal versleuteld. Controleer de wijziging in deploy/base/sealed-secret-runtime.yaml."
