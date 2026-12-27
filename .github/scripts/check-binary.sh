#!/bin/sh
# Checks a built harpeek binary before it ships, from the repository root:
#
#   .github/scripts/check-binary.sh ./harpeek [VERSION]
#
# Runs the text commands on the synthetic examples, checks what the binary
# needs from the system it runs on, and opens both full-screen views in a
# private tmux server (tmux must be installed). Used by CI and the release
# workflow on every platform harpeek ships for.
set -eu

bin=$1
version=${2:-}
examples=docs/examples

echo "== $("$bin" --version)"

if [ -n "$version" ]; then
    test "$("$bin" --version)" = "harpeek $version"
fi

"$bin" analyze "$examples/before.har" > /dev/null
"$bin" analyze "$examples/before.har" --format json > /dev/null
"$bin" compare "$examples/before.har" "$examples/after.har" --format markdown > /dev/null
status=0
"$bin" scan "$examples/leaky.har" > /dev/null || status=$?
test "$status" = 3
echo "== text commands work"

case "$(uname -s)" in
Linux)
    # The release targets x86-64-v2: no AVX2 (ymm registers). The install
    # docs promise glibc 2.34.
    if objdump -d "$bin" | grep -q ymm; then
        echo "uses AVX2"
        exit 1
    fi
    newest=$(objdump -T "$bin" | grep -o 'GLIBC_[0-9.]*' | sort -V | tail -1)
    echo "== needs $newest"
    test "$(printf '%s\n' "$newest" GLIBC_2.34 | sort -V | tail -1)" = GLIBC_2.34
    ;;
Darwin)
    # Apple silicon runs only signed code; the linker's ad-hoc signature
    # is enough, without notarization.
    test "$(lipo -archs "$bin")" = arm64
    codesign --verify --strict "$bin"
    echo "== signed: $(codesign -dv "$bin" 2>&1 | grep '^Signature=' || true)"
    # The install docs promise macOS 14.4, the oldest Blood builds for.
    minos=$(vtool -show-build "$bin" | awk '/minos/ { print $2 }')
    echo "== needs macOS $minos"
    test "$(printf '%s\n' "$minos" 14.4 | sort -V | tail -1)" = 14.4
    ;;
esac

# Both full-screen views start, draw and quit, in a terminal of their own.
socket="harpeek-check-$$"
tmx() { env -u TMUX tmux -L "$socket" -f /dev/null "$@"; }
trap 'tmx kill-server 2> /dev/null || true' EXIT

screen_shows() {
    tries=0

    until tmx capture-pane -p -t s | grep -q "$1"; do
        tries=$((tries + 1))

        if [ "$tries" -gt 50 ]; then
            echo "the screen never showed \"$1\":"
            tmx capture-pane -p -t s
            exit 1
        fi

        sleep 0.2
    done
}

tmx new-session -d -s s -x 120 -y 34 "TERM=xterm-256color $bin inspect $examples/before.har; sleep 30"
screen_shows Overview
tmx send-keys -t s 2
screen_shows '#15'
tmx send-keys -t s q
tmx kill-server
echo "== inspect draws and quits"

tmx new-session -d -s s -x 120 -y 34 "TERM=xterm-256color $bin compare $examples/before.har $examples/after.har --interactive; sleep 30"
screen_shows COMPARE
tmx send-keys -t s q
tmx kill-server
echo "== compare --interactive draws and quits"
