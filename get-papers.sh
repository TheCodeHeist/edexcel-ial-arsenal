#!/usr/bin/env bash
# Look for new past papers, download them, check them, and say what's ready.
#
#   ./get-papers.sh                     a menu: pick what to do, which subjects and which series
#   ./get-papers.sh scan                the whole thing: look for new papers, download, check covers, report
#   ./get-papers.sh scrape              only look for new papers on paperlords.org (adds their links)
#   ./get-papers.sh fetch               only download the PDFs already listed, and check their covers
#   ./get-papers.sh status              only report where every paper stands
#
#   Add series to look only there, e.g.  ./get-papers.sh scan "January 2027" "June 2027"  (Jan 2027 works too),
#   and/or  --only physics|chemistry|biology|maths  for one subject, and/or  --headless  to keep the browser hidden.
#
# Looking for papers opens a browser that clicks through paperlords.org the way you would (slowly on purpose;
# leave it alone until it closes; with --headless it runs unseen). Downloading needs no browser. Papers we
# have both files of are skipped, so a rerun only opens what's new, including a mark scheme that has come out
# since last time. At the end you get what changed, what's ready to cut and what's still waiting; tell Claude
# "new papers are in" and it takes over from `intake.py prepare`.

cd "$(dirname "$0")" || exit 1
PY=pipeline/.venv/bin/python
[ -x "$PY" ] || { echo "No Python environment at $PY (see pipeline/README.md, Setup)."; exit 1; }

usage() { sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'; }

# ── Colours (off when the output isn't a terminal, or NO_COLOR is set) ────────────────────────────────────────
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  B=$'\e[1m' D=$'\e[2m' R=$'\e[31m' G=$'\e[32m' Y=$'\e[33m' C=$'\e[36m' M=$'\e[35m' X=$'\e[0m'
else
  B="" D="" R="" G="" Y="" C="" M="" X=""
fi
banner() {
  local shades=(51 45 39 33 99 135) i=0 line
  while IFS= read -r line; do
    if [ -n "$X" ]; then printf '\e[1;38;5;%sm%s\e[0m\n' "${shades[i]}" "$line"; else echo "$line"; fi
    i=$((i + 1))
  done <<'ART'
   █████╗ ██████╗ ███████╗███████╗███╗   ██╗ █████╗ ██╗
  ██╔══██╗██╔══██╗██╔════╝██╔════╝████╗  ██║██╔══██╗██║
  ███████║██████╔╝███████╗█████╗  ██╔██╗ ██║███████║██║
  ██╔══██║██╔══██╗╚════██║██╔══╝  ██║╚██╗██║██╔══██║██║
  ██║  ██║██║  ██║███████║███████╗██║ ╚████║██║  ██║███████╗
  ╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝╚══════╝╚═╝  ╚═══╝╚═╝  ╚═╝╚══════╝
ART
  echo "  ${M}${B}past-paper intake${X}  ${D}·  papers from PaperLords & PMT  ·  by students, for students${X}"
}
# ── What to do: from the command line, or from the menu ──────────────────────────────────────────────────────
action="" subjects=() series=() headless=()
while [ $# -gt 0 ]; do
  case "$1" in
    scan|scrape|fetch|status) action="$1"; shift ;;
    --only) case "$2" in physics|chemistry|biology|maths) subjects+=("$2") ;;
              *) echo "--only takes physics, chemistry, biology or maths"; exit 1 ;; esac; shift 2 ;;
    --headless) headless=(--headless); shift ;;
    -h|--help) banner; echo; usage; exit 0 ;;
    -*) echo "Unknown option $1"; echo; usage; exit 1 ;;
    *) series+=("$1"); shift ;;
  esac
done

# The menu is drawn here rather than by whiptail/dialog, so every key does what the hint line says.
key() {               # one keypress: up, down, enter, space, esc, back (Backspace), or the character typed
  local k rest
  IFS= read -rsn1 k || { echo esc; return; }
  case "$k" in
    $'\e') IFS= read -rsn2 -t 0.05 rest
           while IFS= read -rsn1 -t 0.01 _; do :; done          # drop the rest of longer key codes
           case "$rest" in '[A'|'OA') echo up ;; '[B'|'OB') echo down ;; '') echo esc ;; *) echo other ;; esac ;;
    "") echo enter ;;
    " ") echo space ;;
    $'\x7f'|$'\b') echo back ;;
    *) printf '%s\n' "$k" ;;
  esac
}
screen() { printf '\e[H\e[2J'; banner; echo; echo "  ${B}$1${X}"; echo; }
hint() { echo; echo "  ${D}$1${X}"; }

choose() {            # choose <question> <option>…: sets PICK (0-based); fails on Esc/q
  local question=$1; shift
  local items=("$@") n=$# cur=0 i k
  while :; do
    screen "$question"
    for i in "${!items[@]}"; do
      if [ "$i" -eq "$cur" ]; then echo "  ${C}${B}❯ $((i + 1))  ${items[i]}${X}"
      else echo "    ${D}$((i + 1))${X}  ${items[i]}"; fi
    done
    hint "↑/↓ move · Enter choose · 1-$n pick straight away · Esc or q ${ESC_DOES:-quit}"
    k=$(key)
    case "$k" in
      up|k) cur=$(( (cur + n - 1) % n )) ;;
      down|j) cur=$(( (cur + 1) % n )) ;;
      enter) PICK=$cur; return 0 ;;
      [1-9]) if [ "$k" -le "$n" ]; then PICK=$((k - 1)); return 0; fi ;;
      esc|q) return 1 ;;
    esac
  done
}

tick() {              # tick <question> <name:label>…: sets TICKED (names); fails on Esc/q
  local question=$1; shift
  local names=() labels=() on=() cur=0 i k all a
  for a in "$@"; do names+=("${a%%:*}"); labels+=("${a#*:}"); on+=(1); done
  local n=${#names[@]}
  while :; do
    screen "$question"
    for i in "${!names[@]}"; do
      local box="[ ]"; [ "${on[i]}" = 1 ] && box="[${G}${B}✓${X}]"
      if [ "$i" -eq "$cur" ]; then echo "  ${C}${B}❯${X} $box ${C}${B}${labels[i]}${X}"
      else echo "    $box ${labels[i]}"; fi
    done
    hint "↑/↓ move · Space tick · a all/none · Enter go on · Esc or q back"
    k=$(key)
    case "$k" in
      up|k) cur=$(( (cur + n - 1) % n )) ;;
      down|j) cur=$(( (cur + 1) % n )) ;;
      space|x) on[cur]=$((1 - on[cur])) ;;
      a) all=1; for i in "${on[@]}"; do [ "$i" = 1 ] || all=0; done
         for i in "${!on[@]}"; do on[i]=$((1 - all)); done ;;
      enter) TICKED=(); for i in "${!names[@]}"; do [ "${on[i]}" = 1 ] && TICKED+=("${names[i]}"); done
             [ ${#TICKED[@]} -gt 0 ] && return 0 ;;
      esc|q) return 1 ;;
    esac
  done
}

ask() {               # ask <question> <example>: sets TYPED; fails on Esc
  local question=$1 example=$2 k
  TYPED=""
  while :; do
    screen "$question"
    echo "  ${D}$example${X}"; echo
    echo "  ${C}${B}❯${X} ${TYPED}${C}▏${X}"
    hint "type, then Enter (empty = every series) · Backspace delete · Esc back"
    k=$(key)
    case "$k" in
      enter) return 0 ;;
      esc) return 1 ;;
      back) TYPED=${TYPED%?} ;;
      space) TYPED+=" " ;;
      up|down|other) ;;
      *) TYPED+=$k ;;
    esac
  done
}

menu() {
  local actions=(scan scrape fetch status)
  tput civis 2>/dev/null; trap 'tput cnorm 2>/dev/null' EXIT
  while :; do
    choose "What would you like to do?" \
      "Full scan: look for new papers, download, check" \
      "Only look for new papers on PaperLords" \
      "Only download what's listed, and check covers" \
      "Only show where every paper stands" || { printf '\e[H\e[2J'; exit 0; }
    action=${actions[PICK]}
    [ "$action" = status ] && break
    tick "Which subjects?" physics:Physics chemistry:Chemistry biology:Biology maths:Maths || continue
    subjects=("${TICKED[@]}")
    if [ "$action" != fetch ]; then
      ask "Only these series?" "e.g. January 2027, June 2027  (commas between several; Jan 2027 works too).
  Leave empty to check every series; ones we have are skipped." || continue
      series=()
      IFS=, read -ra parts <<< "$TYPED"
      for part in "${parts[@]}"; do
        part=$(echo "$part" | xargs)            # trim spaces
        [ -n "$part" ] && series+=("$part")
      done
      ESC_DOES=back choose "Show the browser while it looks for papers?" \
        "Show it: watch it click through PaperLords (leave it alone until it closes)" \
        "Headless: run it hidden in the background" || continue
      [ "$PICK" = 1 ] && headless=(--headless)
    fi
    break
  done
  tput cnorm 2>/dev/null
  printf '\e[H\e[2J'
}
if [ -z "$action" ]; then
  if [ -t 0 ] && [ -t 1 ]; then menu
  else banner; echo; usage; exit 0; fi
fi
banner
[ ${#subjects[@]} -eq 0 ] && subjects=(physics chemistry biology maths)
want() { [[ " ${subjects[*]} " == *" $1 "* ]]; }
series_args=()
[ ${#series[@]} -gt 0 ] && series_args=(--series "${series[@]}")

# ── Running the steps ────────────────────────────────────────────────────────────────────────────────────────
failed=()
step() {              # step <label> <command…>: run it, remember a failure, carry on with the rest
  local label=$1; shift
  echo; echo "${C}${B}━━ $label${X}"
  if "$@"; then echo "${G}✓ done${X}"; else echo "${R}${B}✗ $label stopped with an error${X}"; failed+=("$label"); fi
}
standing() { $PY pipeline/intake.py status | grep -E '^[A-Z0-9_]+ ' | sort; }

scrape() {
  want physics   && step "Physics: looking for new papers"   $PY pipeline/scrape_paperlords.py --subject Physics "${series_args[@]}" "${headless[@]}"
  want chemistry && step "Chemistry: looking for new papers" $PY pipeline/scrape_paperlords.py --subject Chemistry "${series_args[@]}" "${headless[@]}"
  want biology   && step "Biology: looking for new papers"   $PY pipeline/scrape_paperlords.py --subject Biology "${series_args[@]}" "${headless[@]}"
  want maths     && step "Maths: looking for new papers"     $PY pipeline/maths/scrape_links.py "${series_args[@]}" "${headless[@]}"
}
fetch() {
  if want physics || want chemistry || want biology; then
    step "Physics, Chemistry + Biology: downloading"      $PY pipeline/fetch.py
    step "Physics, Chemistry + Biology: checking covers"  $PY pipeline/verify.py
  fi
  if want maths; then
    step "Maths: downloading"      $PY pipeline/maths/fetch_pdfs.py
    step "Maths: checking covers"  $PY pipeline/maths/verify_covers.py
  fi
}
report() {            # report [<standing before>]: what changed, what's ready, what's waiting
  local after changed ready waiting
  echo; echo "${C}${B}━━ Where things stand${X}"
  after=$(standing)
  if [ $# -gt 0 ]; then
    changed=$(comm -13 <(echo "$1") <(echo "$after"))
    if [ -n "$changed" ]; then echo "${G}${B}Changed during this run:${X}"; echo "$changed" | sed "s/^/  ${G}/; s/\$/${X}/"
    else echo "${D}Nothing new.${X}"; fi
  fi
  # WPH16_2021_06 is a scanned paper with no text to cut by; it stays at "verified" on purpose.
  ready=$(echo "$after" | grep -E ' verified ' | grep -v '^WPH16_2021_06 ')
  waiting=$(echo "$after" | grep -E ' (listed|fetched|no-ms) ')
  [ -n "$ready" ] && { echo; echo "${Y}${B}Ready to cut${X} ${D}(tell Claude \"new papers are in\")${X}"; echo "$ready" | awk -v y="$Y$B" -v x="$X" '{print "  " y $1 x}'; }
  [ -n "$waiting" ] && { echo; echo "${B}Still waiting:${X}"; echo "$waiting" | sed "s/^/  ${D}/; s/\$/${X}/"; }
  echo; echo "${D}$($PY pipeline/intake.py status | tail -1)${X}"
}

case "$action" in
  status) report ;;
  *) before=$(standing)
     if [ "$action" = scan ] || [ "$action" = scrape ]; then scrape; fi
     if [ "$action" = scan ] || [ "$action" = fetch ]; then fetch; fi
     report "$before" ;;
esac

if [ ${#failed[@]} -gt 0 ]; then
  echo; echo "${R}${B}!! These steps stopped with an error (scroll up for why):${X}"; printf "   ${R}%s${X}\n" "${failed[@]}"
  exit 1
fi
echo; echo "${G}${B}All done.${X}"
