#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

python=.venv/bin/python
version=$("$python" -c 'import tomllib; print(tomllib.load(open("pyproject.toml", "rb"))["project"]["version"])')
[[ "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]
grep -Fxq "## $version" CHANGELOG.md
if [[ "${GITHUB_REF_TYPE:-}" == tag ]]; then
  [[ "$GITHUB_REF_NAME" == "v$version" ]]
fi
node - "$version" <<'JS'
const assert = require("node:assert/strict");
const lock = require("./package-lock.json");
for (const pkg of [require("./package.json"), lock, lock.packages[""]]) {
  assert.equal(pkg.version, process.argv[2], "Package versions disagree");
}
JS

.venv/bin/ruff check .
uvx --python 3.13 --from mypy==1.14.1 mypy --no-incremental --ignore-missing-imports --python-version 3.11 file_kinds
"$python" -m pytest -q
uv build --wheel --out-dir "$tmp"
uv pip install --no-deps --offline --target "$tmp/installed" "$tmp"/*.whl
root=$PWD
(
  cd "$tmp"
  PYTHONPATH="$tmp/installed" "$root/$python" - "$version" <<'PY'
from importlib.metadata import version
from pathlib import Path
import sys
import file_kinds

assert Path(file_kinds.__file__).resolve().is_relative_to(Path.cwd() / "installed")
assert version("file-kinds") == sys.argv[1]
PY
)

npm run lint
npm test
npm pack --ignore-scripts --offline --pack-destination "$tmp" --silent
(
  cd "$tmp"
  npm install --min-release-age=2 --offline --ignore-scripts --no-audit --no-fund ./*.tgz
  node --input-type=module -e "import 'file-kinds'"
  test -s node_modules/file-kinds/dist/index.d.ts
  test -s node_modules/file-kinds/LICENSE
)
