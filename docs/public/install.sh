#!/bin/sh
# Installs the latest Harpeek release for this machine:
#
#   curl -fsSL https://harpeek.dev/install.sh | sh
#
# It picks the build for your system (Linux on x86-64, or macOS on Apple
# silicon), downloads it from the GitHub release with SHA256SUMS, checks
# the checksum, and installs `harpeek` into ~/.local/bin. With a GitHub CLI
# that has `gh attestation` (2.49.0 or newer) it also checks the build
# provenance attestation. Nothing runs as root.
#
# Settings, as environment variables:
#   HARPEEK_VERSION      a version such as 0.1.0 (default: the latest)
#   HARPEEK_INSTALL_DIR  where to put the binary (default: ~/.local/bin)
#
# Source: https://github.com/rvanhoepen/harpeek/blob/main/docs/public/install.sh

set -eu

repo="rvanhoepen/harpeek"
dir="${HARPEEK_INSTALL_DIR:-$HOME/.local/bin}"
version="${HARPEEK_VERSION:-}"

say() { printf 'harpeek-install: %s\n' "$*" >&2; }
fail() { say "$*"; exit 1; }

# Everything in a function, so a download cut short can't run half a script.
main() {
    case "$(uname -s)/$(uname -m)" in
        Linux/x86_64 | Linux/amd64)
            asset="harpeek-linux-x86_64"
            check_glibc
            ;;
        Darwin/arm64 | Darwin/aarch64)
            asset="harpeek-macos-arm64"
            check_macos
            ;;
        Darwin/x86_64)
            fail "there is no build for Intel Macs yet; see https://harpeek.dev/start/getting-started/#build-from-source"
            ;;
        *)
            fail "there is no build for $(uname -s) on $(uname -m) yet; see https://harpeek.dev/start/getting-started/#build-from-source"
            ;;
    esac

    if [ -n "$version" ]; then
        base="https://github.com/$repo/releases/download/v${version#v}"
    else
        base="https://github.com/$repo/releases/latest/download"
    fi

    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT INT TERM

    say "downloading $asset.tar.gz"
    fetch "$base/$asset.tar.gz" "$tmp/$asset.tar.gz"
    fetch "$base/SHA256SUMS" "$tmp/SHA256SUMS"

    expected=$(awk -v f="$asset.tar.gz" '$2 == f { print $1 }' "$tmp/SHA256SUMS")
    [ -n "$expected" ] || fail "SHA256SUMS has no line for $asset.tar.gz"
    actual=$(sha256 "$tmp/$asset.tar.gz")
    [ "$expected" = "$actual" ] || fail "checksum mismatch for $asset.tar.gz: expected $expected, got $actual"
    say "checksum OK"

    attest "$tmp/$asset.tar.gz"

    tar -xzf "$tmp/$asset.tar.gz" -C "$tmp"
    mkdir -p "$dir"
    # Replace, never write into, a binary that may be running.
    cp "$tmp/$asset/harpeek" "$dir/.harpeek.new"
    chmod 755 "$dir/.harpeek.new"
    mv -f "$dir/.harpeek.new" "$dir/harpeek"

    say "installed $("$dir/harpeek" --version) to $dir/harpeek"

    case ":$PATH:" in
        *":$dir:"*) ;;
        *) say "$dir is not on your PATH; add it, for example: export PATH=\"$dir:\$PATH\"" ;;
    esac
}

fetch() {
    if command -v curl > /dev/null 2>&1; then
        curl -fsSL --proto '=https' --tlsv1.2 -o "$2" "$1" || fail "could not download $1"
    elif command -v wget > /dev/null 2>&1; then
        wget -q --https-only -O "$2" "$1" || fail "could not download $1"
    else
        fail "needs curl or wget"
    fi
}

sha256() {
    if command -v sha256sum > /dev/null 2>&1; then
        sha256sum "$1" | awk '{ print $1 }'
    elif command -v shasum > /dev/null 2>&1; then
        shasum -a 256 "$1" | awk '{ print $1 }'
    else
        fail "needs sha256sum or shasum to check the download"
    fi
}

# The attestation proves where the file came from; the checksum only that
# it arrived intact. Checked when a GitHub CLI that can is installed.
attest() {
    if ! command -v gh > /dev/null 2>&1 || ! gh attestation --help > /dev/null 2>&1; then
        say "attestation not checked (needs GitHub CLI 2.49.0 or newer)"
    elif ! gh auth status > /dev/null 2>&1; then
        say "attestation not checked (the GitHub CLI is not logged in)"
    else
        gh attestation verify "$1" --repo "$repo" > /dev/null 2>&1 \
            || fail "the build provenance attestation did not verify; not installing"
        say "attestation OK"
    fi
}

check_glibc() {
    # musl systems (Alpine) have no glibc at all.
    if command -v getconf > /dev/null 2>&1; then
        v=$(getconf GNU_LIBC_VERSION 2> /dev/null | awk '{ print $2 }') || v=""
        if [ -z "$v" ]; then
            fail "needs glibc 2.34 or newer, and this system has none (musl?)"
        fi
        major=${v%%.*}
        minor=${v#*.}
        minor=${minor%%.*}
        if [ "$major" -lt 2 ] || { [ "$major" -eq 2 ] && [ "$minor" -lt 34 ]; }; then
            fail "needs glibc 2.34 or newer, and this system has $v"
        fi
    fi
}

check_macos() {
    v=$(sw_vers -productVersion 2> /dev/null) || return 0
    major=${v%%.*}
    minor=${v#*.}
    minor=${minor%%.*}
    [ "$minor" = "$v" ] && minor=0
    if [ "$major" -lt 14 ] || { [ "$major" -eq 14 ] && [ "$minor" -lt 4 ]; }; then
        fail "needs macOS 14.4 or newer, and this Mac has $v"
    fi
}

main "$@"
