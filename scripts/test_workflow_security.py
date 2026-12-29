"""Verify repository workflow security invariants (not a hosted permission attestation)."""
from copy import deepcopy
from pathlib import Path
import re
import yaml

ROOT = Path(__file__).resolve().parents[1]
PINS = {
    "actions/checkout": "11d5960a326750d5838078e36cf38b85af677262",
    "actions/setup-node": "49933ea5288caeca8642d1e84afbd3f7d6820020",
    "pnpm/action-setup": "b906affcce14559ad1aafd4ab0e942779e9f58b1",
    "astral-sh/setup-uv": "d0cc045d04ccac9d8b7881df0226f9e82c39688e",
    "actions/configure-pages": "983d7736d9b0ae728b81ab479565c72886d7745b",
    "actions/upload-pages-artifact": "56afc609e74202658d3ffba0e8f6dda462b719fa",
    "actions/upload-artifact": "ea165f8d65b6e75b540449e92b4886f43607fa02",
    "actions/download-artifact": "d3f86a106a0bac45b974a628896c90dbdf5c8093",
    "actions/deploy-pages": "d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e",
}


REUSABLE = "release-artifact-qualification.yml"
QUALIFIER = "phase3-sharded-qualification.yml"
LOCAL_REUSABLE = "./.github/workflows/" + REUSABLE
READ_ARTIFACT = {"contents": "read", "actions": "read"}
QUALIFY_BRANCH = "test/phase3-sharded-release-ed8fa344-20261228"
QUALIFY_GUARD = "github.repository == 'ashishbharani/devotional' && github.ref == 'refs/heads/" + QUALIFY_BRANCH + "'"


def check(workflows):
    assert "deploy.yml" in workflows and REUSABLE in workflows
    uses = checkouts = 0
    for filename, flow in workflows.items():
        global_perms = flow.get("permissions", {})
        assert isinstance(global_perms, dict) and all(v == "read" for v in global_perms.values()), filename
        for name, job in flow["jobs"].items():
            permissions = job.get("permissions", global_perms)
            expected_write = filename == "deploy.yml" and name == "deploy"
            assert isinstance(permissions, dict), (filename, name)
            actual_writes = {k: v for k, v in permissions.items() if v == "write"}
            assert actual_writes == ({"pages": "write", "id-token": "write"} if expected_write else {}), (filename, name)
            assert all(v in ("read", "none", "write") for v in permissions.values())
            if "uses" in job:
                assert (filename, name) in {("deploy.yml", "build"), (QUALIFIER, "qualify")}, (filename, name)
                assert job["uses"] == LOCAL_REUSABLE and "secrets" not in job and "with" not in job and "steps" not in job, (filename, name)
                assert permissions == READ_ARTIFACT, (filename, name)
            if filename in {REUSABLE, QUALIFIER}:
                assert permissions == READ_ARTIFACT and "environment" not in job, (filename, name)
            for step in job.get("steps", []):
                if "uses" not in step:
                    continue
                repo, sha = step["uses"].rsplit("@", 1)
                assert re.fullmatch(r"[a-f0-9]{40}", sha) and PINS.get(repo) == sha, (filename, name, repo)
                if filename in {REUSABLE, QUALIFIER}:
                    assert repo not in {"actions/deploy-pages", "actions/configure-pages"}, (filename, name, repo)
                    if repo == "actions/upload-pages-artifact":
                        assert filename == REUSABLE and name == "package", (filename, name, repo)
                uses += 1
                if repo == "actions/checkout":
                    assert step.get("with", {}).get("persist-credentials") == "false", (filename, name)
                    checkouts += 1
    d = workflows["deploy.yml"]
    assert d["permissions"] == {"contents": "read"}
    assert d["jobs"]["base-grade"]["permissions"] == {"contents": "read", "pages": "read"}
    assert d["jobs"]["build"] == {"permissions": READ_ARTIFACT, "uses": LOCAL_REUSABLE}
    assert d["jobs"]["deploy"]["permissions"] == {"contents": "read", "actions": "read", "pages": "write", "id-token": "write"}
    assert d["jobs"]["verify-public"]["permissions"] == {"contents": "read", "actions": "read"}
    shared = workflows[REUSABLE]
    assert shared["permissions"] == READ_ARTIFACT and set(shared["on"]) == {"workflow_call"}
    assert set(shared["jobs"]) == {"prepare", "shard-a", "shard-b", "shard-c", "package"}
    assert shared["jobs"]["package"]["needs"] == ["prepare", "shard-a", "shard-b", "shard-c"]
    assert all(shared["jobs"][name]["needs"] == "prepare" for name in ("shard-a", "shard-b", "shard-c"))
    assert shared["on"]["workflow_call"]["outputs"]["pages_artifact_name"]["value"] == "${{ jobs.package.outputs.pages_artifact_name }}"
    if QUALIFIER in workflows:
        q = workflows[QUALIFIER]
        assert q["permissions"] == READ_ARTIFACT
        assert q["on"] == {"push": {"branches": [QUALIFY_BRANCH], "paths": [".github/workflows/" + QUALIFIER]}}
        assert set(q["jobs"]) == {"qualify", "verify-no-publish"}
        assert q["jobs"]["qualify"] == {"if": QUALIFY_GUARD, "uses": LOCAL_REUSABLE}
        assert q["jobs"]["verify-no-publish"]["if"] == QUALIFY_GUARD
        assert q["jobs"]["verify-no-publish"]["needs"] == "qualify"
    return uses, checkouts


workflows = {p.name: yaml.load(p.read_text(), Loader=yaml.BaseLoader) for p in sorted((ROOT / ".github/workflows").glob("*.yml"))}
uses, checkouts = check(workflows)
assert uses > 0 and checkouts > 0

# A mutable action tag, a persisted checkout token, or a broader build token must fail.
mutations = ["moving_tag", "checkout_token", "build_write", "build_pages_read", "remote_reusable",
             "reusable_token", "reusable_write", "reusable_environment", "reusable_dispatch", "reusable_secret",
             "reusable_deploy", "missing_shard_c", "missing_shard_c_need", "shard_c_token", "shard_c_write"]
if QUALIFIER in workflows:
    mutations.extend(["qualifier_guard", "qualifier_trigger"])
for mutation in mutations:
    tampered = deepcopy(workflows)
    steps = tampered["deploy.yml"]["jobs"]["base-grade"]["steps"]
    checkout = next(s for s in steps if s.get("uses", "").startswith("actions/checkout@"))
    if mutation == "moving_tag":
        checkout["uses"] = "actions/checkout@v4"
    elif mutation == "checkout_token":
        checkout["with"]["persist-credentials"] = "true"
    elif mutation == "build_write":
        tampered["deploy.yml"]["jobs"]["build"]["permissions"] = {"contents": "read", "id-token": "write"}
    elif mutation == "build_pages_read":
        tampered["deploy.yml"]["jobs"]["build"]["permissions"]["pages"] = "read"
    elif mutation == "remote_reusable":
        tampered["deploy.yml"]["jobs"]["build"]["uses"] = "some/repo/.github/workflows/build.yml@main"
    elif mutation == "reusable_token":
        reusable_checkout = next(s for s in tampered[REUSABLE]["jobs"]["shard-a"]["steps"] if s.get("uses", "").startswith("actions/checkout@"))
        reusable_checkout["with"]["persist-credentials"] = "true"
    elif mutation == "reusable_write":
        tampered[REUSABLE]["jobs"]["package"]["permissions"] = {"contents": "read", "actions": "read", "pages": "write"}
    elif mutation == "reusable_environment":
        tampered[REUSABLE]["jobs"]["package"]["environment"] = "github-pages"
    elif mutation == "reusable_dispatch":
        tampered[REUSABLE]["on"]["workflow_dispatch"] = {}
    elif mutation == "reusable_secret":
        tampered["deploy.yml"]["jobs"]["build"]["secrets"] = "inherit"
    elif mutation == "reusable_deploy":
        tampered[REUSABLE]["jobs"]["package"]["steps"].append({"uses": "actions/deploy-pages@" + PINS["actions/deploy-pages"]})
    elif mutation == "missing_shard_c":
        del tampered[REUSABLE]["jobs"]["shard-c"]
    elif mutation == "missing_shard_c_need":
        tampered[REUSABLE]["jobs"]["package"]["needs"].remove("shard-c")
    elif mutation == "shard_c_token":
        checkout_c = next(s for s in tampered[REUSABLE]["jobs"]["shard-c"]["steps"] if s.get("uses", "").startswith("actions/checkout@"))
        checkout_c["with"]["persist-credentials"] = "true"
    elif mutation == "shard_c_write":
        tampered[REUSABLE]["jobs"]["shard-c"]["permissions"] = {"contents": "read", "actions": "read", "pages": "write"}
    elif mutation == "qualifier_guard":
        tampered[QUALIFIER]["jobs"]["qualify"]["if"] = "always()"
    else:
        tampered[QUALIFIER]["on"]["push"]["branches"] = ["main"]
    try:
        check(tampered)
    except AssertionError:
        pass
    else:
        raise AssertionError(f"Accepted unsafe mutation: {mutation}")
print(f"PASS {len(workflows)} workflows, {uses} approved commit pins, {checkouts} credential-disabled checkouts, scoped write tokens and {len(mutations)} negative fixtures")
