#!/usr/bin/env bash
#
# Production deploy of the CityPass portal (web) to Firebase Hosting, site citypass-29c3b
# (https://citypass-29c3b.web.app, custom domain https://cebu.citypass.ph).
#
#   npm run deploy:prod              # full pipeline: checks, export, bundle check, deploy, smoke check
#   DRY_RUN=1 npm run deploy:prod    # everything except the deploy and the smoke check
#                                    # (runs `firebase deploy --dry-run` instead, which changes nothing)
#
# Steps, in order. The pipeline stops on the first failure and none of the checks can be skipped:
#   1. Guard: refuse to run if the Firebase emulator switch is set in the shell or in an env file
#      that a production export loads.
#   2. Tests, typecheck, lint: npx jest, npx tsc --noEmit, npx expo lint.
#   3. Production web export: NODE_ENV=production npx expo export -p web --clear, emulator vars unset.
#      (.env.development.local is not loaded in production mode.)
#   4. Bundle check: fail on any emulator host:port, on the emulator switch compiled in, and if the
#      bundle does not target project citypass-29c3b.
#   5. firebase deploy --only hosting --project citypass-29c3b (from ../citypass-backend).
#      Functions, Firestore and Storage are never deployed by this script.
#   6. Smoke check: each live URL serves the new __common-*.js hash and the ID card backgrounds.
#      cebu.citypass.ph is checked too; until Firebase serves it (domain not connected or SSL still
#      provisioning) that part only warns. REQUIRE_CUSTOM_DOMAIN=1 makes it fail instead.
#
# The functions are also usable on their own: `source scripts/deploy-prod.sh` defines them without
# running anything (e.g. `check_bundle /path/to/dist`).

set -euo pipefail

PROJECT_ID="citypass-29c3b"
PRIMARY_URL="https://citypass-29c3b.web.app"
CUSTOM_DOMAIN_URL="https://cebu.citypass.ph"
EMULATOR_VARS="EXPO_PUBLIC_USE_FIREBASE_EMULATORS EXPO_PUBLIC_FIREBASE_EMULATOR_HOST"
# Env files `expo export` loads when NODE_ENV=production (the *.development* files are not loaded).
PRODUCTION_ENV_FILES=".env .env.local .env.production .env.production.local"

PORTAL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$(cd "$PORTAL_DIR/../citypass-backend" 2>/dev/null && pwd || true)"
DIST_DIR="$PORTAL_DIR/dist"

if [[ -t 1 ]]; then
  BOLD=$'\033[1m'; RED=$'\033[31m'; GREEN=$'\033[32m'; YELLOW=$'\033[33m'; RESET=$'\033[0m'
else
  BOLD=""; RED=""; GREEN=""; YELLOW=""; RESET=""
fi

step() { printf '\n%s==> [%s] %s%s\n' "$BOLD" "$1" "$2" "$RESET"; }
info() { printf '    %s\n' "$*"; }
ok()   { printf '    %sOK%s  %s\n' "$GREEN" "$RESET" "$*"; }
warn() { printf '    %sNOTE%s %s\n' "$YELLOW" "$RESET" "$*"; }
# Prints the error and returns non-zero; under `set -e` that stops the pipeline.
fail() { printf '    %sFAIL%s %s\n' "$RED" "$RESET" "$*" >&2; return 1; }

# ---------------------------------------------------------------------------------------------
# 1. Guard
# ---------------------------------------------------------------------------------------------
guard() {
  local var file
  for var in $EMULATOR_VARS; do
    if [[ -n "${!var+set}" ]]; then
      fail "$var is set in this shell (value '${!var}'). Run 'unset $var' and try again." || return 1
    fi
  done
  ok "no emulator variable in the shell"

  for file in $PRODUCTION_ENV_FILES; do
    [[ -f "$PORTAL_DIR/$file" ]] || continue
    for var in $EMULATOR_VARS; do
      if grep -Eq "^[[:space:]]*(export[[:space:]]+)?$var[[:space:]]*=" "$PORTAL_DIR/$file"; then
        fail "$file sets $var, and production exports load $file. Move it to .env.development.local." || return 1
      fi
    done
  done
  ok "no emulator variable in $PRODUCTION_ENV_FILES"

  [[ -d "$BACKEND_DIR" && -f "$BACKEND_DIR/firebase.json" ]] \
    || { fail "citypass-backend/firebase.json not found next to citypass-portal"; return 1; }
  command -v firebase >/dev/null 2>&1 \
    || { fail "Firebase CLI not found. Install it with: npm install -g firebase-tools"; return 1; }
  command -v curl >/dev/null 2>&1 || { fail "curl not found"; return 1; }
  ok "Firebase CLI $(firebase --version 2>/dev/null), backend at $BACKEND_DIR"
}

# ---------------------------------------------------------------------------------------------
# 2. Tests, typecheck, lint
# ---------------------------------------------------------------------------------------------
run_checks() {
  info "npx jest --ci"
  (cd "$PORTAL_DIR" && npx jest --ci) || { fail "tests failed"; return 1; }
  ok "tests"
  info "npx tsc --noEmit"
  (cd "$PORTAL_DIR" && npx tsc --noEmit) || { fail "typecheck failed"; return 1; }
  ok "typecheck"
  info "npx expo lint"
  (cd "$PORTAL_DIR" && npx expo lint) || { fail "lint failed"; return 1; }
  ok "lint"
}

# ---------------------------------------------------------------------------------------------
# 3. Production export
# ---------------------------------------------------------------------------------------------
export_web() {
  info "NODE_ENV=production npx expo export -p web --clear  (emulator variables unset)"
  (
    cd "$PORTAL_DIR"
    # shellcheck disable=SC2086 # word splitting of the variable list is intended
    env $(for v in $EMULATOR_VARS; do printf -- '-u %s ' "$v"; done) NODE_ENV=production \
      npx expo export -p web --clear
  ) || { fail "web export failed"; return 1; }
  ok "exported to $DIST_DIR"
}

# ---------------------------------------------------------------------------------------------
# 4. Bundle check
# ---------------------------------------------------------------------------------------------
# check_bundle <dist-dir>: fails if the web export would talk to the Firebase emulators or does not
# target the production project.
#
# Emulator hosts and ports appear in every bundle as separate constants ('127.0.0.1' and
# {auth:9099,...} in src/services/firebase/config.ts), so they are not evidence by themselves. The
# check therefore looks for:
#   a) any literal emulator URL / host:port (127.0.0.1, localhost, 10.0.2.2, 0.0.0.0 on 9099, 8080,
#      9199 or 5001), e.g. a hard-coded connect*Emulator call;
#   b) the emulator switch compiled in. Expo inlines EXPO_PUBLIC_USE_FIREBASE_EMULATORS, so
#      emulatorsEnabled() and allowPastExpiryForTesting() (which returns emulatorsEnabled()) minify
#      to `return!0` when it was on and `return!1` when it was off. allowPastExpiryForTesting keeps
#      its exported name, so the check requires `allowPastExpiryForTesting=function(){return!1}` and
#      fails if it is missing (fail closed: if the minified shape ever changes, update this check);
#   c) an inlined EXPO_PUBLIC_FIREBASE_EMULATOR_HOST override;
#   d) the production Firebase config: projectId and storageBucket of citypass-29c3b.
check_bundle() {
  local dist="${1:?usage: check_bundle <dist-dir>}"
  local js_root="$dist/_expo/static/js/web"
  local hits

  [[ -f "$dist/index.html" ]] || { fail "$dist/index.html is missing"; return 1; }
  ls "$js_root"/__common-*.js >/dev/null 2>&1 || { fail "no __common-*.js in $js_root"; return 1; }
  info "checking $(find "$dist/_expo" -name '*.js' | wc -l | tr -d ' ') JS files in $dist"

  hits="$(grep -rEoh '(127\.0\.0\.1|localhost|10\.0\.2\.2|0\.0\.0\.0):(9099|8080|9199|5001)' \
    "$dist/_expo" "$dist/index.html" 2>/dev/null | sort -u || true)"
  if [[ -n "$hits" ]]; then
    fail "emulator host:port found in the bundle: $(echo "$hits" | tr '\n' ' ')" || return 1
  fi
  ok "no emulator host:port"

  if grep -rqF 'allowPastExpiryForTesting=function(){return!0}' "$dist/_expo"; then
    fail "the bundle was built with EXPO_PUBLIC_USE_FIREBASE_EMULATORS=1 (emulatorsEnabled() is true)" || return 1
  fi
  if ! grep -rqF 'allowPastExpiryForTesting=function(){return!1}' "$dist/_expo"; then
    fail "cannot confirm the emulator switch is off: 'allowPastExpiryForTesting=function(){return!1}' not found. If the minified output changed, update check_bundle in scripts/deploy-prod.sh." || return 1
  fi
  ok "emulator switch compiled off"

  if grep -rqE "emulatorHost=function\(\)\{const [A-Za-z_\$][A-Za-z0-9_\$]*=['\"]" "$dist/_expo"; then
    fail "EXPO_PUBLIC_FIREBASE_EMULATOR_HOST is inlined in the bundle" || return 1
  fi
  ok "no emulator host override"

  if ! grep -rqE "projectId:['\"]${PROJECT_ID}['\"]" "$dist/_expo"; then
    fail "projectId '$PROJECT_ID' not found in the bundle (check EXPO_PUBLIC_FIREBASE_PROJECT_ID in .env)" || return 1
  fi
  if ! grep -rqE "storageBucket:['\"]${PROJECT_ID}\.firebasestorage\.app['\"]" "$dist/_expo"; then
    fail "storageBucket '$PROJECT_ID.firebasestorage.app' not found in the bundle" || return 1
  fi
  ok "targets Firebase project $PROJECT_ID"
}

# ---------------------------------------------------------------------------------------------
# 5. Deploy (Hosting only)
# ---------------------------------------------------------------------------------------------
deploy_hosting() {
  local extra="${1:-}"
  # Firebase CLI 15+ refuses a public dir outside the backend project, so firebase.json serves
  # citypass-backend/hosting/ (git-ignored): a fresh copy of dist made here.
  info "copy dist -> citypass-backend/hosting"
  rm -rf "$BACKEND_DIR/hosting" && cp -R "$DIST_DIR" "$BACKEND_DIR/hosting" \
    || { fail "could not copy dist to $BACKEND_DIR/hosting"; return 1; }
  info "(cd citypass-backend && firebase deploy --only hosting --project $PROJECT_ID $extra)"
  # shellcheck disable=SC2086 # $extra is empty or a single flag
  (cd "$BACKEND_DIR" && firebase deploy --only hosting --project "$PROJECT_ID" --non-interactive $extra) \
    || { fail "firebase deploy failed"; return 1; }
}

# ---------------------------------------------------------------------------------------------
# 6. Smoke check
# ---------------------------------------------------------------------------------------------
# smoke_check_url <base-url> <dist-dir>: the live site serves this export's index.html (same
# __common-*.js hash) on / and on a deep link, the bundle itself, and the ID card backgrounds.
smoke_check_url() {
  local base="${1%/}" dist="$2"
  local common asset path code attempt html=""

  common="$(grep -oE '/_expo/static/js/web/__common-[a-f0-9]+\.js' "$dist/index.html" | head -1)"
  [[ -n "$common" ]] || { fail "no __common-*.js reference in $dist/index.html"; return 1; }

  # Hosting releases are atomic, but give the CDN a few seconds.
  for attempt in 1 2 3 4 5 6; do
    html="$(curl -fsSL --max-time 20 -H 'Cache-Control: no-cache' "$base/?smoke=$(date +%s)" || true)"
    if [[ "$html" == *"$common"* ]]; then break; fi
    if [[ "$attempt" -lt 6 ]]; then info "waiting for $base to serve $common ($attempt/6)"; sleep 5; fi
  done
  [[ "$html" == *"$common"* ]] || { fail "$base/ does not serve the new bundle $common"; return 1; }
  ok "$base/ serves $common"

  html="$(curl -fsSL --max-time 20 "$base/vendors" || true)"
  [[ "$html" == *"$common"* ]] || { fail "$base/vendors (SPA deep link) does not serve index.html"; return 1; }
  ok "$base/vendors serves index.html (SPA rewrite)"

  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$base$common")"
  [[ "$code" == "200" ]] || { fail "$base$common returned HTTP $code"; return 1; }
  ok "$common -> 200"

  local found=0
  while IFS= read -r asset; do
    [[ -n "$asset" ]] || continue
    found=$((found + 1))
    path="/${asset#"$dist"/}"
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$base$path")"
    [[ "$code" == "200" ]] || { fail "$base$path returned HTTP $code"; return 1; }
    ok "$path -> 200"
  done < <(find "$dist/assets" -path '*id-card*' -name 'card-*' -type f 2>/dev/null | sort)
  [[ "$found" -gt 0 ]] || { fail "no ID card background assets (id-card/card-*) in $dist/assets"; return 1; }
}

smoke_check() {
  smoke_check_url "$PRIMARY_URL" "$DIST_DIR" || return 1

  local rc=0
  curl -s -o /dev/null --max-time 15 "$CUSTOM_DOMAIN_URL/" || rc=$?
  if [[ "$rc" -eq 6 ]]; then
    warn "$CUSTOM_DOMAIN_URL does not resolve yet (domain not connected); skipped"
    return 0
  fi
  # .ph (like many TLDs) answers unregistered names with a placeholder address, so "resolves" does
  # not mean "connected". Until Firebase serves the domain this part only warns.
  if ! smoke_check_url "$CUSTOM_DOMAIN_URL" "$DIST_DIR"; then
    if [[ "${REQUIRE_CUSTOM_DOMAIN:-}" == "1" ]]; then
      fail "$CUSTOM_DOMAIN_URL fails the smoke check"; return 1
    fi
    warn "$CUSTOM_DOMAIN_URL is not serving this release yet (domain not connected, or SSL still provisioning); web.app passed"
  fi
}

# ---------------------------------------------------------------------------------------------
main() {
  local dry_run="${DRY_RUN:-0}"
  local started=$SECONDS
  if [[ "$#" -gt 0 ]]; then
    fail "unknown arguments: $* (the only option is DRY_RUN=1; checks cannot be skipped)" || return 2
  fi
  # Anything other than 0/1 (e.g. DRY_RUN=true) is rejected rather than treated as a real deploy.
  if [[ "$dry_run" != "0" && "$dry_run" != "1" ]]; then
    fail "DRY_RUN must be 1 (dry run) or unset; got '$dry_run'" || return 2
  fi

  printf '%sCityPass portal: production deploy to Firebase Hosting (%s)%s\n' "$BOLD" "$PROJECT_ID" "$RESET"
  if [[ "$dry_run" == "1" ]]; then
    printf '%sDRY RUN: nothing will be deployed (steps 5 and 6 are replaced by firebase deploy --dry-run).%s\n' "$YELLOW" "$RESET"
  fi

  step "1/6" "Guard";                        guard
  step "2/6" "Tests, typecheck, lint";       run_checks
  step "3/6" "Production web export";        export_web
  step "4/6" "Bundle check";                 check_bundle "$DIST_DIR"

  if [[ "$dry_run" == "1" ]]; then
    step "5/6" "Deploy Hosting (DRY RUN: firebase deploy --dry-run, no changes)"
    deploy_hosting --dry-run
    step "6/6" "Smoke check (skipped in DRY RUN)"
    info "would check $PRIMARY_URL and $CUSTOM_DOMAIN_URL (if it resolves)"
    printf '\n%sDRY RUN passed in %ss. Run without DRY_RUN=1 to deploy.%s\n' "$GREEN" "$((SECONDS - started))" "$RESET"
    return 0
  fi

  step "5/6" "Deploy Hosting to $PROJECT_ID"; deploy_hosting
  step "6/6" "Smoke check";                  smoke_check
  printf '\n%sDeployed and verified in %ss: %s%s\n' "$GREEN" "$((SECONDS - started))" "$PRIMARY_URL" "$RESET"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
