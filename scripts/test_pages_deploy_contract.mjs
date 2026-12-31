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
const checkout = j => j.includes('ref: ${{ github.sha }}') && j.includes('persist-credentials: false') && !j.includes('continue-on-error:');
const networkPrefix = 'uv run --offline --no-project --python 3.14.11 python ';
const prepared = 'uv run --no-project --python 3.14.11 python --version';
const pinnedUV = 'astral-sh/setup-uv@d0cc045d04ccac9d8b7881df0226f9e82c39688e';
const beforeArtifact = [networkPrefix+'scripts/qualified_release.py metadata', 'artifact-ids: ${{ needs.prepare.outputs.artifact_id }}',
  'scripts/qualified_release.py restore --package'];
const boundary = ['scripts/test_protected_catalogue_links.py', 'scripts/check_public_boundary.py site'];
function shardContract(j, shard) {
  return j.includes('    needs: prepare\n') &&
    checkout(j) &&
    ordered(j, [pinnedUV, prepared, ...beforeArtifact, 'scripts/qualified_release.py test --shard '+shard,
      ...boundary, 'if: always()', 'scripts/qualified_release.py verify-site --package',
      'scripts/qualified_release.py record-shard --shard '+shard]) &&
    (j.match(/\bif:/g)||[]).length===1 &&
    j.includes('receipt: ${{ steps.receipt.outputs.receipt }}');
}
// The optional export is exclusively post-witness. Exact text is intentionally
// pinned here: an optional error must never weaken any required release step.
const nonaudioClock = [
  "      - name: Record optional non-audio export time budget",
  "        id: nonaudio_clock",
  "        if: github.ref == 'refs/heads/main'",
  "        run: echo \"started=$(date +%s)\" >> \"$GITHUB_OUTPUT\" || true"
].join('\n') + '\n';
const nonaudioTail = [
  "      - name: Prepare optional non-audio technical staging artifact",
  "        id: nonaudio_export",
  "        if: github.ref == 'refs/heads/main'",
  "        continue-on-error: true",
  "        timeout-minutes: 5",
  "        env:",
  "          EXPORT_STARTED: ${{ steps.nonaudio_clock.outputs.started }}",
  "        run: |",
  "          if [[ ! \"$EXPORT_STARTED\" =~ ^[0-9]+$ ]] || (( $(date +%s) - EXPORT_STARTED > 420 )); then",
  "            echo \"::warning::Non-audio staging export held: insufficient optional package time budget.\"",
  "            echo \"ready=false\" >> \"$GITHUB_OUTPUT\"",
  "            exit 0",
  "          fi",
  "          python -m unittest discover -s scripts -p test_nonaudio_export.py -v",
  "          python scripts/export_nonaudio.py --site site --manifest \"$RUNNER_TEMP/qualified-site/manifest.json\" --output \"$RUNNER_TEMP/nonaudio-export\"",
  "          echo \"ready=true\" >> \"$GITHUB_OUTPUT\"",
  "      - name: Retain optional verified non-audio technical staging artifact",
  "        id: nonaudio_upload",
  "        if: github.ref == 'refs/heads/main' && steps.nonaudio_export.outcome == 'success' && steps.nonaudio_export.outputs.ready == 'true'",
  "        continue-on-error: true",
  "        timeout-minutes: 5",
  "        uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4",
  "        with:",
  "          name: nonaudio-technical-staging-${{ github.sha }}-${{ github.run_attempt }}",
  "          path: ${{ runner.temp }}/nonaudio-export",
  "          compression-level: 0",
  "          if-no-files-found: error",
  "          retention-days: 1",
  "      - name: Report optional non-audio export hold",
  "        if: github.ref == 'refs/heads/main' && (steps.nonaudio_export.outcome != 'success' || steps.nonaudio_export.outputs.ready != 'true' || steps.nonaudio_upload.outcome != 'success')",
  "        run: echo \"::warning::Non-audio technical staging export held; no private preview is authorized by this result.\""
].join('\n') + '\n';
function requiredPackage(pack) {
  if (!pack.endsWith(nonaudioTail) ||
      !pack.includes('    steps:\n' + nonaudioClock + '      - uses: actions/checkout@') ||
      pack.indexOf(nonaudioClock) !== pack.lastIndexOf(nonaudioClock)) return '';
  return pack.slice(0, -nonaudioTail.length).replace(nonaudioClock, '');
}

function contract(s, shared) {
  const deploy = job(s, 'deploy');
  const verify = job(s, 'verify-public');
  const base = job(s, 'base-grade');
  const final = job(s, 'build');
  const prepare = job(shared, 'prepare');
  const a = job(shared, 'shard-a');
  const b = job(shared, 'shard-b');
  const c = job(shared, 'shard-c');
  const pack = requiredPackage(job(shared, 'package'));
  return /(?:^|\n)concurrency:\n  group: pages\n(?:  #[^\n]*\n)*  cancel-in-progress: false\n/.test(s) &&
    deploy.includes("    if: github.ref == 'refs/heads/main'\n") &&
    deploy.includes("    needs: [base-grade, build]\n") &&
    verify.includes("    needs: deploy\n") &&
    deploy.includes('artifact_name: ${{ needs.build.outputs.pages_artifact_name }}') &&
    ordered(deploy, [pinnedUV, prepared, networkPrefix+'scripts/pages_catalogue_provenance.py preflight', 'actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e']) &&
    ordered(verify, [pinnedUV, prepared, networkPrefix+"scripts/pages_release_smoke.py verify --commit"]) &&
    [base, prepare, a, b, c, pack, deploy, verify].every(checkout) &&
    !final.includes('continue-on-error:') && final.includes('uses: ./.github/workflows/release-artifact-qualification.yml') &&
    shared.includes('value: ${{ jobs.package.outputs.pages_artifact_name }}') &&
    base.includes('node scripts/test_feedback_browser.mjs') &&
    !base.includes('upload-pages-artifact') && !base.includes('pages_release_smoke.py capture') &&
    ordered(prepare,['test_qualified_release.py', 'uv run --no-project --python 3.14.11 python scripts/test_http_runtime_guard.py', 'uv run mkdocs build --strict',
      'uv run python scripts/test_stylesheet_bundle.py','python scripts/install_living_light.py site',
      'scripts/check_public_boundary.py site','scripts/qualified_release.py pack --package',
      'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02']) &&
    prepare.includes('artifact_id: ${{ steps.artifact.outputs.artifact-id }}') &&
    prepare.includes('artifact_digest: ${{ steps.artifact.outputs.artifact-digest }}') &&
    prepare.includes('manifest_sha: ${{ steps.inventory.outputs.manifest_sha }}') &&
    prepare.includes('archive_sha: ${{ steps.inventory.outputs.archive_sha }}') &&
    shardContract(a,'a') && shardContract(b,'b') && shardContract(c,'c') &&
    pack.includes('    needs: [prepare, shard-a, shard-b, shard-c]\n') && !pack.includes('if: always()') &&
    pack.includes('SHARD_A_RECEIPT: ${{ needs.shard-a.outputs.receipt }}') &&
    pack.includes('SHARD_B_RECEIPT: ${{ needs.shard-b.outputs.receipt }}') &&
    pack.includes('SHARD_C_RECEIPT: ${{ needs.shard-c.outputs.receipt }}') &&
    ordered(pack,[pinnedUV, 'scripts/qualified_release.py verify-receipts',prepared,...beforeArtifact,...boundary,
      'scripts/qualified_release.py verify-site --package','pages_release_smoke.py capture',
      'actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa',
      'scripts/qualified_release.py verify-pages','pages_catalogue_provenance.py record','name: pages-release-witnesses-']) &&
    pack.includes('pages_artifact_name: ${{ steps.package-name.outputs.name }}') &&
    ![prepare,a,b,c].some(j=>j.includes('upload-pages-artifact')||j.includes('pages_release_smoke.py capture')) &&
    !shared.includes('actions/deploy-pages@');
}

function networkProbeContract(publicBoundary, festival) {
  const probe = job(publicBoundary, 'public-boundary');
  const optional = job(festival, 'report');
  const optIn = "        if: github.event_name == 'workflow_dispatch' && inputs.probe_references";
  return ordered(probe, [pinnedUV, 'uv run mkdocs build --strict', 'scripts/check_public_boundary.py site',
    'actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa', prepared,
    'GH_TOKEN: ${{ github.token }}', 'python scripts/pages_catalogue_provenance.py record',
    networkPrefix+'scripts/pages_catalogue_provenance.py preflight']) &&
    !probe.includes('continue-on-error:') && !probe.includes('actions/deploy-pages@') &&
    ordered(optional, ['node scripts/audit_living_festival_coverage.mjs', pinnedUV, optIn,
      'Prepare pinned HTTP runtime for the optional reference probe', optIn, prepared,
      'Fetch proposals only; never approve or publish dates', optIn,
      networkPrefix+'scripts/propose_festival_calendar_review.py']) &&
    (optional.split(optIn).length - 1) === 3 &&
    festival.includes('default: false') && !optional.includes('continue-on-error:');
}

const mutations = [
  ['shared','      - name: Prove packaging input identical to tested immutable build\n', '      - name: Prove packaging input identical to tested immutable build\n        continue-on-error: true\n'],
  ['shared','      - name: Upload same-run verification evidence\n', '      - name: Upload same-run verification evidence\n        continue-on-error: true\n'],
  ['shared', nonaudioTail, ''],
  ['shared', "        id: nonaudio_export\n        if: github.ref == 'refs/heads/main'", "        id: nonaudio_export\n        if: always()"],
  ['shared', "steps.nonaudio_export.outputs.ready == 'true'", "steps.nonaudio_export.outcome != 'cancelled'"],
  ['shared', 'name: nonaudio-technical-staging-${{ github.sha }}-${{ github.run_attempt }}', 'name: github-pages-${{ github.sha }}-${{ github.run_attempt }}'],
  ['shared', 'path: ${{ runner.temp }}/nonaudio-export', 'path: site'],
  ['shared', 'EXPORT_STARTED: ${{ steps.nonaudio_clock.outputs.started }}', 'GH_TOKEN: ${{ github.token }}'],
  ['shared', 'python scripts/export_nonaudio.py --site site', 'cat site/assets/reader-audio/gita-chapter-1-hebbar.mp3; python scripts/export_nonaudio.py --site site'],
  ['deploy','cancel-in-progress: false', 'cancel-in-progress: true'],
  ['deploy',"if: github.ref == 'refs/heads/main'", "if: always()"],
  ['deploy','needs: [base-grade, build]', 'needs: build'],
  ['deploy','needs: [base-grade, build]', 'needs: base-grade'],
  ['deploy','needs: deploy', 'needs: build'],
  ['deploy','group: pages', 'group: changed'],
  ['deploy','ref: ${{ github.sha }}', 'ref: main'],
  ['shared','scripts/check_public_boundary.py site', 'scripts/disabled.py site'],
  ['shared','pages_release_smoke.py capture', 'pages_release_smoke.py disabled'],
  ['shared','actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa', 'actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02'],
  ['shared','pages_catalogue_provenance.py record', 'pages_catalogue_provenance.py bypass'],
  ['deploy','pages_catalogue_provenance.py preflight', 'pages_catalogue_provenance.py bypass'],
  ['deploy','artifact_name: ${{ needs.build.outputs.pages_artifact_name }}', 'artifact_name: github-pages'],
  ['deploy','uses: ./.github/workflows/release-artifact-qualification.yml', 'uses: some/repo/.github/workflows/release.yml@main'],
  ['shared','needs: [prepare, shard-a, shard-b, shard-c]', 'needs: [prepare, shard-a]'],
  ['shared','needs: [prepare, shard-a, shard-b, shard-c]', 'needs: [prepare, shard-a, shard-b]'],
  ['shared','SHARD_C_RECEIPT: ${{ needs.shard-c.outputs.receipt }}', 'SHARD_C_RECEIPT: ${{ needs.shard-b.outputs.receipt }}'],
  ['shared','scripts/qualified_release.py test --shard c', 'scripts/qualified_release.py test --shard b'],
  ['shared','scripts/qualified_release.py record-shard --shard c', 'scripts/qualified_release.py bypass'],
  ['shared','  shard-c:\n', '  disabled-shard-c:\n'],
  ['shared','scripts/qualified_release.py test --shard a', 'scripts/qualified_release.py test --shard b'],
  ['shared','scripts/qualified_release.py record-shard --shard b', 'scripts/qualified_release.py bypass'],
  ['shared','scripts/qualified_release.py verify-receipts', 'scripts/qualified_release.py bypass'],
  ['shared','scripts/qualified_release.py metadata', 'scripts/qualified_release.py bypass'],
  ['shared','artifact-ids: ${{ needs.prepare.outputs.artifact_id }}', 'name: unverified'],
  ['shared','scripts/qualified_release.py restore --package', 'scripts/qualified_release.py bypass --package'],
  ['shared','scripts/qualified_release.py verify-site --package', 'scripts/qualified_release.py bypass --package'],
  ['shared','scripts/qualified_release.py verify-pages', 'scripts/qualified_release.py bypass'],
  ['shared','uv run mkdocs build --strict','uv run mkdocs build'],
  ['shared','python scripts/install_living_light.py site','python scripts/disabled.py site'],
  ['shared','ref: ${{ github.sha }}','ref: main'],
  ['deploy',networkPrefix+'scripts/pages_catalogue_provenance.py preflight','python scripts/pages_catalogue_provenance.py preflight'],
  ['deploy',networkPrefix+'scripts/pages_release_smoke.py verify','python scripts/pages_release_smoke.py verify'],
  ['shared',networkPrefix+'scripts/qualified_release.py metadata','python scripts/qualified_release.py metadata'],
  ['deploy',prepared,'python --version'],
  ['shared',prepared,'python --version'],
  ['shared','uv run --no-project --python 3.14.11 python scripts/test_http_runtime_guard.py','true'],
];
const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const shared = readFileSync(new URL('../.github/workflows/release-artifact-qualification.yml', import.meta.url), 'utf8');
assert(contract(workflow, shared), 'Pages must serialize releases, require both exact-commit lanes and all three immutable shards, and package guarded, verifiable files.');
for (const [scope, source, changed] of mutations) {
  const text = scope === 'deploy' ? workflow : shared;
  assert(text.includes(source));
  const altered = text.replace(source, changed);
  assert(!contract(scope === 'deploy' ? altered : workflow, scope === 'shared' ? altered : shared), 'Unsafe workflow mutation accepted: ' + source);
}
const movedExport = shared.slice(0, -nonaudioTail.length).replace(
  '      - name: Capture exact release witnesses\n',
  nonaudioTail + '      - name: Capture exact release witnesses\n');
assert(!contract(workflow, movedExport), 'Optional export before qualification was accepted');
console.log('PASS Pages release sequencing, fail-closed immutable sharding, guarded artifact contract and '+mutations.length+' negative fixtures');

const publicBoundary = readFileSync(new URL('../.github/workflows/public-boundary.yml', import.meta.url), 'utf8');
const festivalCoverage = readFileSync(new URL('../.github/workflows/festival-coverage.yml', import.meta.url), 'utf8');
assert(networkProbeContract(publicBoundary, festivalCoverage), 'Read-only live artifact and optional calendar reference probes must use the pinned HTTP runtime.');
const probeMutations = [
  ['boundary', prepared, 'python --version'],
  ['boundary', networkPrefix+'scripts/pages_catalogue_provenance.py preflight', 'python scripts/pages_catalogue_provenance.py preflight'],
  ['boundary', 'scripts/pages_catalogue_provenance.py preflight', 'scripts/pages_catalogue_provenance.py bypass'],
  ['festival', prepared, 'python --version'],
  ['festival', networkPrefix+'scripts/propose_festival_calendar_review.py', 'uv run python scripts/propose_festival_calendar_review.py'],
  ['festival', "if: github.event_name == 'workflow_dispatch' && inputs.probe_references", 'if: always()'],
  ['festival', 'default: false', 'default: true'],
];
for (const [scope, source, changed] of probeMutations) {
  const text = scope === 'boundary' ? publicBoundary : festivalCoverage;
  assert(text.includes(source));
  const altered = text.replace(source, changed);
  assert(!networkProbeContract(scope === 'boundary' ? altered : publicBoundary, scope === 'festival' ? altered : festivalCoverage),
    'Unsafe read-only network probe mutation accepted: ' + source);
}
console.log('PASS pinned HTTP runtime for native Pages and optional festival probes, '+probeMutations.length+' negative fixtures');
