#!/usr/bin/env bash
# 이름만 바꾼 브라우저 확장을 빌드한다.
#
# 왜: 에이전트가 웹 페이지를 조작하는 동안 Chrome 이 "'Playwright Extension'에서 이 브라우저에 대한 디버깅을 시작함"
# 이라는 알림 줄을 띄운다. 따옴표 안은 확장의 이름(manifest 의 name)이고, 바꾸는 설정은 없다.
# 그래서 Playwright 확장의 소스를 받아 이름만 바꿔 빌드하고, Chrome 에 직접 올려 쓴다.
#
# 무엇을 바꾸나: manifest.json 의 name, 툴바 버튼의 제목, description 뿐이다. 코드는 그대로다.
# manifest 의 key 가 그대로라 확장 ID 도 스토어판과 같다 (Playwright 서버는 이 ID 로 확장을 찾는다).
#
# 쓰는 법은 docs/desktop-agent.md 의 "알림 줄의 이름" 절에 있다. 결과물은 .tools/phewgo-extension 에 생긴다 (git 에 올리지 않는다).
#   desktop/scripts/build-extension.sh
#   PHEWGO_EXTENSION_NAME="다른 이름" desktop/scripts/build-extension.sh
set -euo pipefail

# microsoft/playwright 의 이 커밋에서 확장을 받는다. 서버(playwright-core 1.66.0-alpha-2026-11-18)와 연결 규약 버전이 같다 (2).
# 서버를 올릴 때는 packages/extension/src/ui/connect.tsx 의 SUPPORTED_PROTOCOL_VERSION 이 서버의 것과 같은 커밋으로 바꾼다.
COMMIT="a804c193562095b0da20e5d4679fa87e4c8e5563"
EXPECTED_ID="mmlmfjhmonkocbjadbfplnigmagldckm"
NAME="${PHEWGO_EXTENSION_NAME:-Phew, Go!}"

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
out="${root}/.tools/phewgo-extension"
work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT

echo "확장 소스를 받는 중 (microsoft/playwright ${COMMIT:0:7})"
git init -q "${work}/src"
git -C "${work}/src" remote add origin https://github.com/microsoft/playwright.git
git -C "${work}/src" sparse-checkout set packages/extension
git -C "${work}/src" fetch -q --depth 1 --filter=blob:none origin "${COMMIT}"
git -C "${work}/src" checkout -q FETCH_HEAD

# 저장소 뿌리의 package.json 이 여러 패키지를 묶고 있어서, 그 안에서 npm 을 돌리면 저장소 전체의 도구를 받으려 한다.
# 확장 폴더만 밖으로 꺼내 따로 빌드한다.
cp -R "${work}/src/packages/extension" "${work}/ext"
cd "${work}/ext"
NAME="${NAME}" node -e '
const fs = require("node:fs");
const m = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
m.name = process.env.NAME;
m.action.default_title = process.env.NAME;
m.description = `${process.env.NAME} 에이전트가 이 브라우저의 웹 페이지를 조작할 때 쓰는 확장. Playwright Extension ${m.version} 을 이름만 바꿔 빌드한 것.`;
fs.writeFileSync("manifest.json", `${JSON.stringify(m, null, 2)}\n`);
'

echo "빌드 도구를 받는 중"
# 버전은 그 커밋의 package.json 에 적힌 것이다.
npm install --no-save --no-audit --no-fund --silent \
  vite@8.1.6 @vitejs/plugin-react@6.0.3 vite-plugin-static-copy@3.4.0 react@19.2.7 react-dom@19.2.7

echo "빌드하는 중"
node node_modules/vite/bin/vite.js build --clearScreen=false >/dev/null

id="$(node -e '
const m = require("./dist/manifest.json");
const h = require("node:crypto").createHash("sha256").update(Buffer.from(m.key, "base64")).digest("hex").slice(0, 32);
process.stdout.write([...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join(""));
')"
if [[ "${id}" != "${EXPECTED_ID}" ]]; then
  echo "확장 ID 가 다릅니다: ${id} (서버가 찾는 ID: ${EXPECTED_ID})" >&2
  exit 1
fi

rm -rf "${out}"
mkdir -p "${out}"
cp -R dist/. "${out}/"
cp "${work}/src/LICENSE" "${out}/LICENSE"
cat > "${out}/NOTICE.txt" <<EOF
This is the Playwright browser extension (packages/extension) from
https://github.com/microsoft/playwright at commit ${COMMIT},
Copyright (c) Microsoft Corporation, licensed under the Apache License 2.0 (see LICENSE).

Changed from the original: the "name", "action.default_title" and "description"
fields of manifest.json. The code is unchanged.
EOF

echo "만들었습니다: ${out}"
echo "  이름: ${NAME}"
echo "  ID:   ${id}"
echo "Chrome 에 올리는 법: chrome://extensions → 스토어의 Playwright Extension 을 지우고 → 개발자 모드 → '압축해제된 확장 프로그램을 로드합니다' → 위 폴더"
