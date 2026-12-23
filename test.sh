#!/bin/bash
set -eu
cd "$(dirname "$0")"
source flags.sh
for test in PublishTest CloudTest; do
 swiftc "${flags[@]}" -module-cache-path "${TMPDIR:-/tmp}/sona-cache" Store.swift History.swift Publish.swift Locket.swift "$test.swift" -o testbin
 ./testbin
done
