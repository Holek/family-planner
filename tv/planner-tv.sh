#!/bin/bash
# Family Planner on an Android TV, from Linux or a Mac. Needs adb (Debian/Ubuntu: sudo apt install adb).
#   tv/planner-tv.sh install 192.168.1.50   install or update the app, then open it
#   tv/planner-tv.sh open                   open the planner on the TV
#   tv/planner-tv.sh remove                 remove the app
# The TV's address is kept in tv/tv-ip.txt. Options for install: --boot opens the planner when the TV starts, --no-boot stops that.
# If tv/planner-link.txt holds the family link (…/exec?k=KEY), install gives it to the TV. Git ignores both files.
set -euo pipefail
cd "$(dirname "$0")"
PKG=io.github.holek.familyplanner
fail() { echo "PROBLEM: $*" >&2; exit 1; }
cmd=${1:-}; [ $# -gt 0 ] && shift
ip=''; boot=''
for a in "$@"; do case $a in --boot) boot=true;; --no-boot) boot=false;; -*) fail "Unknown option $a.";; *) ip=${a%%:*};; esac; done
case $cmd in install|open|remove) ;; *) sed -n '2,7s/^# \{0,1\}//p' "$0"; exit 1;; esac
command -v adb >/dev/null || fail 'adb is not installed.'
[ -n "$ip" ] || { [ -f tv-ip.txt ] && ip=$(tr -d '[:space:]' < tv-ip.txt); } || true
[[ $ip =~ ^[0-9]+(\.[0-9]+){3}$ ]] || fail 'Give the IP address of the TV. On the TV, open Settings > Network & Internet > your network.'
S=$ip:5555
tv() { adb -s "$S" "$@" </dev/null; }

adb connect "$S" >/dev/null 2>&1 || true
for i in $(seq 30); do
  state=$(tv get-state 2>&1 || true)
  [ "$state" = device ] && break
  [ "$i" = 3 ] && echo 'Look at the TV. If it asks, select "Always allow from this computer", then OK.'
  sleep 1; adb connect "$S" >/dev/null 2>&1 || true
done
[ "$state" = device ] || fail "The TV at $ip did not answer. Turn on the TV, and turn on USB debugging in Developer options."
echo "$ip" > tv-ip.txt

if [ "$cmd" = remove ]; then tv uninstall "$PKG"; exit; fi
extra=()
if [ "$cmd" = install ]; then
  echo "Installing the app on $ip…"
  out=$(tv install -r FamilyPlannerTV.apk 2>&1) || true
  [[ $out != *VERIFICATION_FAILURE* ]] || fail 'Google Play Protect on the TV blocked the app. Read the message on the TV.'
  [[ $out == *Success* ]] || fail "The TV did not install the app. It said: $out"
  if [ "$boot" = true ]; then   # lets the app come to the front after the TV starts
    tv shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow
    tv shell dumpsys deviceidle whitelist "+$PKG" >/dev/null
  fi
  [ -z "$boot" ] || extra+=(--ez boot "$boot")
  if [ -f planner-link.txt ]; then
    link=$(tr -d '[:space:]' < planner-link.txt)
    [[ $link =~ ^https://script\.google\.com/[A-Za-z0-9/_.-]+\?k=[A-Za-z0-9_.~%-]+$ ]] || fail 'planner-link.txt does not hold a family link that ends in /exec?k=KEY.'
    extra+=(--es link "'$link'")
  fi
fi
tv shell input keyevent KEYCODE_WAKEUP
out=$(tv shell am start -n "$PKG/.MainActivity" ${extra[@]+"${extra[@]}"} 2>&1)
[[ $out != *Error* ]] || fail "The planner did not open. Run: tv/planner-tv.sh install $ip"
echo 'Family Planner is open on the TV.'
