import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Repository contract, not a replacement for hosted workflow validation.

function job(s, name) {
  const begin = s.indexOf('\n  ' + name + ':\n');
  if (begin < 0) return '';
  return s.slice(begin + name.length + 5).split(/\n {0,2}\S[^\n]*:\n/, 1)[0];
}
const ordered = (s, needles) => needles.reduce((last, needle) =>
  last < 0 ? -1 : s.indexOf(needle, last + 1), 0) >= 0;
function contract(s) {
  const deploy = job(s, 'deploy');
  const verify = job(s, 'verify-public');
  const base = job(s, 'base-grade');
  const final = job(s, 'build');
  return /(?:^|\n)concurrency:\n  group: pages\n(?:  #[^\n]*\n)*  cancel-in-progress: false\n/.test(s) &&
    deploy.includes("    if: github.ref == 'refs/heads/main'\n") &&
    deploy.includes("    needs: [base-grade, build]\n") &&
    verify.includes("    needs: deploy\n") &&
    deploy.includes('artifact_name: ${{ needs.build.outputs.pages_artifact_name }}') &&
    ordered(deploy, ['pages_catalogue_provenance.py preflight', 'actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e']) &&
    verify.includes("pages_release_smoke.py verify --commit") &&
    [base, final].every(j => j.includes('ref: ${{ github.sha }}') && !j.includes('continue-on-error:')) &&
    base.includes('node scripts/test_feedback_browser.mjs') &&
    !base.includes('upload-pages-artifact') && !base.includes('pages_release_smoke.py capture') &&
    ordered(final, ['scripts/test_protected_catalogue_links.py', 'scripts/check_public_boundary.py site',
      'pages_release_smoke.py capture', 'actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa', 'pages_catalogue_provenance.py record', 'name: pages-release-witnesses-']);
}
const mutations = [
  ['cancel-in-progress: false', 'cancel-in-progress: true'],
  ["if: github.ref == 'refs/heads/main'", "if: always()"],
  ['needs: [base-grade, build]', 'needs: build'],
  ['needs: [base-grade, build]', 'needs: base-grade'],
  ['needs: deploy', 'needs: build'],
  ['group: pages', 'group: changed'],
  ['ref: ${{ github.sha }}', 'ref: main'],
  ['scripts/check_public_boundary.py site', 'scripts/disabled.py site'],
  ['pages_release_smoke.py capture', 'pages_release_smoke.py disabled'],
  ['actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa', 'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02'],
  ['pages_catalogue_provenance.py record', 'pages_catalogue_provenance.py bypass'],
  ['pages_catalogue_provenance.py preflight', 'pages_catalogue_provenance.py bypass'],
  ['artifact_name: ${{ needs.build.outputs.pages_artifact_name }}', 'artifact_name: github-pages'],
];
const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
assert(contract(workflow), 'Pages must serialize releases, require both exact-commit lanes, and upload guarded, verifiable files.');
for (const [source, changed] of mutations) {
  assert(workflow.includes(source));
  assert(!contract(workflow.replace(source, changed)), 'Unsafe workflow mutation accepted: ' + source);
}
console.log('PASS Pages release sequencing, fail-closed parallel lanes, and guarded artifact contract');
