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


def check(workflows):
    assert "deploy.yml" in workflows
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
            for step in job.get("steps", []):
                if "uses" not in step:
                    continue
                repo, sha = step["uses"].rsplit("@", 1)
                assert re.fullmatch(r"[a-f0-9]{40}", sha) and PINS.get(repo) == sha, (filename, name, repo)
                uses += 1
                if repo == "actions/checkout":
                    assert step.get("with", {}).get("persist-credentials") == "false", (filename, name)
                    checkouts += 1
    d = workflows["deploy.yml"]
    assert d["permissions"] == {"contents": "read"}
    assert d["jobs"]["base-grade"]["permissions"] == {"contents": "read", "pages": "read"}
    assert d["jobs"]["build"].get("permissions", d["permissions"]) == {"contents": "read"}
    assert d["jobs"]["deploy"]["permissions"] == {"contents": "read", "actions": "read", "pages": "write", "id-token": "write"}
    assert d["jobs"]["verify-public"]["permissions"] == {"contents": "read", "actions": "read"}
    return uses, checkouts


workflows = {p.name: yaml.load(p.read_text(), Loader=yaml.BaseLoader) for p in sorted((ROOT / ".github/workflows").glob("*.yml"))}
uses, checkouts = check(workflows)
assert uses > 0 and checkouts > 0

# A mutable action tag, a persisted checkout token, or a broader build token must fail.
for mutation in ("moving_tag", "checkout_token", "build_write"):
    tampered = deepcopy(workflows)
    steps = tampered["deploy.yml"]["jobs"]["base-grade"]["steps"]
    checkout = next(s for s in steps if s.get("uses", "").startswith("actions/checkout@"))
    if mutation == "moving_tag":
        checkout["uses"] = "actions/checkout@v4"
    elif mutation == "checkout_token":
        checkout["with"]["persist-credentials"] = "true"
    else:
        tampered["deploy.yml"]["jobs"]["build"]["permissions"] = {"contents": "read", "id-token": "write"}
    try:
        check(tampered)
    except AssertionError:
        pass
    else:
        raise AssertionError(f"Accepted unsafe mutation: {mutation}")
print(f"PASS {len(workflows)} workflows, {uses} approved commit pins, {checkouts} credential-disabled checkouts, scoped write tokens and 3 negative fixtures")
