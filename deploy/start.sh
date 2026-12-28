#!/bin/sh
set -eu
usage() {
    echo 'Usage: sh deploy/start.sh [--watch | --sprite]' >&2
    exit 2
}

case "$#" in
    0) ;;
    1) case "$1" in
        --watch) ;;
        --sprite)
            if [ -z "${PARALLAX_REPO:-}" ] || [ -z "${PARALLAX_CONNECTION_ID:-}" ]; then
                echo 'Sprite mode requires PARALLAX_REPO and PARALLAX_CONNECTION_ID.' >&2
                exit 2
            fi ;;
        *) usage ;;
    esac ;;
    *) usage ;;
esac

CDPATH='' cd "$(dirname "$0")/.."
export PORT="${PORT:-8080}"
exec node server.mjs "$@"
