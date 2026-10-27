#!/usr/bin/env bash
# Wrapper for the Zed debugger: runs node through portless when available.
# Usage: .zed/debug-server.sh <node args>
if command -v portless >/dev/null 2>&1; then
  exec portless run --name groot node "$@"
else
  exec node "$@"
fi
