import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Deliberate repository contract, not a replacement for GitHub workflow validation.
function contract(s){
const concurrency=s.match(/^concurrency:\n((?:[ \t]+[^\n]*\n)+)/m)?.[1]??"";
const deploy=s.match(/^  deploy:\n((?:    [^\n]*\n|\n)*)/m)?.[1]??"";
const verify=s.match(/^  verify-public:\n((?:    [^\n]*\n|\n)*)/m)?.[1]??"";
return /^  group: pages$/m.test(concurrency)&&/^  cancel-in-progress: false$/m.test(concurrency)&&/^    if: github.ref == 'refs\/heads\/main'$/m.test(deploy)&&/^    needs: build$/m.test(deploy)&&/^    needs: deploy$/m.test(verify)&&/pages_release_smoke\.py verify --commit/.test(verify);
}
const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
assert(contract(workflow), 'Pages must serialize deployments, restrict them to main, and verify each live commit.');
for (const setting of ['cancel-in-progress: false', "if: github.ref == 'refs/heads/main'", 'needs: deploy', 'group: pages']) {
  assert(!contract(workflow.replace(setting, 'invalid: setting')), `Regression should fail: ${setting}`);
}
console.log('PASS Pages release sequencing and main-only deployment contract');
