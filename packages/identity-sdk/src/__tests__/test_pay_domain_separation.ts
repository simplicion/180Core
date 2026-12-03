import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const sdkJsPath = path.resolve(__dirname, '../180-core-sdk.js');
const sdkMinPath = path.resolve(__dirname, '../180-core-sdk.min.js');
const indexTsxPath = path.resolve(__dirname, '../index.tsx');

const sdkJs = fs.readFileSync(sdkJsPath, 'utf8');
const sdkMin = fs.readFileSync(sdkMinPath, 'utf8');
const indexTsx = fs.readFileSync(indexTsxPath, 'utf8');

// 1. Default production pay server must be https://pay.vaishora.com
assert(
  sdkJs.includes("var DEFAULT_PAY_SERVER = activeEnv === 'production' ? 'https://pay.vaishora.com'"),
  '180-core-sdk.js DEFAULT_PAY_SERVER must default to https://pay.vaishora.com in production'
);
assert(
  indexTsx.includes("return 'https://pay.vaishora.com';"),
  'index.tsx getPayServerUrl must default to https://pay.vaishora.com'
);

// 2. Legacy profile.180core.cloud payServerUrl override must auto-upgrade to https://pay.vaishora.com
assert(
  sdkJs.includes("/^https?:\\/\\/profile\\.180core\\.cloud\\/?$/i.test(rawPayServer) ? 'https://pay.vaishora.com' : rawPayServer"),
  '180-core-sdk.js must upgrade legacy profile.180core.cloud payServerUrl to https://pay.vaishora.com'
);
assert(
  indexTsx.includes("/^https?:\\/\\/profile\\.180core\\.cloud\\/?$/i.test(customUrl.trim())"),
  'index.tsx getPayServerUrl must upgrade legacy profile.180core.cloud payServerUrl to https://pay.vaishora.com'
);

// 3. Minified bundle must contain https://pay.vaishora.com
assert(
  sdkMin.includes('https://pay.vaishora.com'),
  '180-core-sdk.min.js must include https://pay.vaishora.com'
);

// 4. Auth server must remain separated on https://profile.180core.cloud
assert(
  sdkJs.includes("var DEFAULT_AUTH_SERVER = activeEnv === 'production' ? 'https://profile.180core.cloud'"),
  '180-core-sdk.js DEFAULT_AUTH_SERVER must remain https://profile.180core.cloud'
);

console.log('PASS: All 180 Pay domain separation & SDK upgrade checks passed.');
