"""Fail-closed inventory, receipt and required-lane controls for normal CI."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import pr_living_qualification as q

CTX = {"commit":"a"*40,"tree":"b"*40,"head":"c"*40,"base":"d"*40,
       "run":"1234","attempt":"1","event":"pull_request"}

def receipt(lane):
    return {"context":CTX,"lane":lane,"ids":list(q.RANGES[lane]),
            "inventory_sha":q.inventory_digest(),"flags":q.FLAGS,
            "pre":"e"*64,"post":"f"*64,"after":"f"*64}

class NormalContract(unittest.TestCase):
    def test_original_inventory(self):
        q.check_partition()
        self.assertEqual(len(q.COMMANDS), 91)
        self.assertEqual(q.inventory_digest(), "18802e858047dd1f23febfc45e7056dcf08ff83e0a7e2076c7e8abfc4e8fc398")
        self.assertEqual(q.RANGES["a"], tuple(range(1,33)))
        self.assertEqual(q.RANGES["b"], (1,5,*range(33,92)))
        self.assertEqual(q.COMMANDS[31], "node scripts/test_deity_browse_browser.mjs")
        self.assertEqual(q.COMMANDS[32], "uv run python scripts/test_campus_related.py site")
    def test_receipts_and_each_tamper(self):
        a,b = receipt("a"),receipt("b")
        q.validate_receipts(json.dumps(a),json.dumps(b),CTX)
        for i,r in enumerate((a,b)):
            for changed in (
                None, {"ids":r["ids"][:-1]}, {"ids":r["ids"]+[r["ids"][0]]},
                {"ids":list(reversed(r["ids"]))}, {"lane":"b" if i==0 else "a"},
                {"ids":list(range(1,92))}, {"inventory_sha":"0"*64},
                {"flags":{**q.FLAGS,"HDC_PRACTICE_PREVIEW":"0"}},
                {"context":{**CTX,"attempt":"2"}}, {"context":{**CTX,"run":"9999"}},
                {"context":{**CTX,"commit":"0"*40}}, {"context":{**CTX,"tree":"0"*40}},
                {"context":{**CTX,"base":"0"*40}}, {"context":{**CTX,"head":"0"*40}},
                {"pre":"0"*64}, {"post":"0"*64,"after":"0"*64}, {"after":"0"*64},
                {"extra":"unexpected"},
            ):
                pair=[a,b]
                pair[i]=None if changed is None else {**r,**changed}
                with self.subTest(i=i, changed=changed), self.assertRaises(ValueError):
                    q.validate_receipts(json.dumps(pair[0]),json.dumps(pair[1]),CTX)
        with self.assertRaises(ValueError):
            q.validate_receipts(json.dumps(a),json.dumps(a),CTX)
    def test_aggregate_all_lanes_and_special(self):
        for special in (False,True):
            success="success" if special else "skipped"
            q.check_aggregate(["success"]*5,success,special)
            for failure in ("failure","cancelled","skipped",""):
                for lane in range(5):
                    statuses=["success"]*5
                    statuses[lane]=failure
                    with self.assertRaises(ValueError):
                        q.check_aggregate(statuses,success,special)
            for wrong in ("failure","cancelled","skipped","success",""):
                if wrong != success:
                    with self.assertRaises(ValueError):
                        q.check_aggregate(["success"]*5,wrong,special)
    def test_lane_dispatch_and_failure_no_receipt(self):
        for lane in ("a","b"):
            with tempfile.TemporaryDirectory() as tmp:
                output=Path(tmp)/"receipt"
                with patch.dict(os.environ,{"GITHUB_OUTPUT":str(output)}), patch.object(q,"identity",return_value=CTX), \
                        patch.object(q,"require_flags"), patch.object(q,"verify_network"), patch.object(q,"clean_source"), \
                        patch.object(q,"site_digest",return_value="f"*64), patch.object(q,"run_command") as dispatched:
                    q.run_lane(lane)
                self.assertEqual([call.args[0] for call in dispatched.call_args_list],list(q.RANGES[lane]))
                self.assertEqual(json.loads(output.read_text().split("=",1)[1])["ids"],list(q.RANGES[lane]))
                output.unlink()
                def failing(number):
                    if number == (6 if lane=="a" else 33):
                        raise RuntimeError("synthetic command failure")
                with patch.dict(os.environ,{"GITHUB_OUTPUT":str(output)}), patch.object(q,"identity",return_value=CTX), \
                        patch.object(q,"require_flags"), patch.object(q,"verify_network"), patch.object(q,"clean_source"), \
                        patch.object(q,"site_digest",return_value="f"*64), patch.object(q,"run_command",side_effect=failing):
                    with self.assertRaises(RuntimeError):
                        q.run_lane(lane)
                self.assertFalse(output.exists())
    def test_exact_pr_merge_identity(self):
        with tempfile.TemporaryDirectory() as tmp:
            event=Path(tmp)/"event.json"
            event.write_text(json.dumps({"pull_request":{"head":{"sha":CTX["head"]},"base":{"sha":CTX["base"]}}}))
            env={"GITHUB_SHA":CTX["commit"],"GITHUB_RUN_ID":CTX["run"],"GITHUB_RUN_ATTEMPT":CTX["attempt"],
                 "GITHUB_EVENT_NAME":"pull_request","GITHUB_REPOSITORY":"ashishbharani/devotional","GITHUB_EVENT_PATH":str(event)}
            correct="tree "+CTX["tree"]+"\nparent "+CTX["base"]+"\nparent "+CTX["head"]+"\n\nmessage"
            wrong="tree "+CTX["tree"]+"\nparent "+CTX["head"]+"\nparent "+CTX["base"]+"\n\nmessage"
            with patch.dict(os.environ,env), patch.object(q,"git",side_effect=[CTX["commit"],CTX["tree"],correct]):
                self.assertEqual(q.identity(),CTX)
            with patch.dict(os.environ,env), patch.object(q,"git",side_effect=[CTX["commit"],CTX["tree"],wrong]):
                with self.assertRaises(ValueError):
                    q.identity()
    def test_workflow_exact_scope_and_historical_gate(self):
        import yaml
        flow=yaml.load((Path(__file__).resolve().parents[1]/".github/workflows/check.yml").read_text(), Loader=yaml.BaseLoader)
        jobs=flow["jobs"]
        self.assertEqual(set(jobs),{"base","base-continuity","living-light","living-light-continuation","living-light-audit","disabled-production","build"})
        self.assertEqual(jobs["build"]["name"],"Build the site (strict)")
        self.assertEqual(jobs["build"]["needs"],["base","base-continuity","living-light","living-light-continuation","living-light-audit","disabled-production"])
        self.assertEqual(jobs["build"]["if"],"${{ always() }}")
        for lane,name in (("a","living-light"),("b","living-light-continuation")):
            job=jobs[name]
            self.assertEqual(job["runs-on"],"ubuntu-24.04")
            self.assertEqual(job["outputs"],{"receipt":"${{ steps.living-light-standard.outputs.receipt }}"})
            step=next(s for s in job["steps"] if s.get("id")=="living-light-standard")
            self.assertEqual(step["env"],q.FLAGS)
            self.assertEqual(step["run"],"bash scripts/run_living_pr_network.sh "+lane)
        special=jobs["living-light-audit"]
        self.assertEqual(special["needs"],["living-light","living-light-continuation"])
        self.assertEqual(special["if"],"${{ github.event_name == 'pull_request' && github.head_ref == '"+q.SPECIAL_BRANCH+"' && needs.living-light.result == 'success' && needs.living-light-continuation.result == 'success' }}")
        byname={s.get("name"):s for s in special["steps"] if "name" in s}
        self.assertIn(q.SPECIAL_BASE,byname["Verify supplemental audit scope"]["run"])
        self.assertEqual([n for n in byname if n in {"Expanded header widths and ten languages","Targeted dark header geometry and language","Expanded responsive accessibility matrix","Disclosure semantics theme and forced colors","Bounded family geometry and landscape reflow","Preserve expanded qualification receipts and failure screenshots"}],
          ["Expanded header widths and ten languages","Targeted dark header geometry and language","Expanded responsive accessibility matrix","Disclosure semantics theme and forced colors","Bounded family geometry and landscape reflow","Preserve expanded qualification receipts and failure screenshots"])
        step=jobs["build"]["steps"][-1]
        self.assertEqual(step["run"],"python scripts/pr_living_qualification.py aggregate")
        self.assertEqual(set(step["env"]),{"BASE_RESULT","CONTINUITY_RESULT","LIVING_A_RESULT","LIVING_B_RESULT","SPECIAL_RESULT","DISABLED_RESULT","LIVING_A_RECEIPT","LIVING_B_RECEIPT"})
    def test_independent_current_kernel_and_fresh_sysfs_witnesses(self):
        q.verify_kernel_witnesses({"lo"},{"lo"},{"lo"},{"lo"})
        for lane in range(4):
            for invalid in ({"lo","eth0"}, set(), {"eth0"}):
                sets=[{"lo"} for _ in range(4)]
                sets[lane]=invalid
                with self.subTest(lane=lane, invalid=invalid), self.assertRaises(ValueError):
                    q.verify_kernel_witnesses(*sets)
    def test_all_route_tables_are_loopback_and_no_indirect_route(self):
        q.verify_routes([{"dev":"lo","dst":"127.0.0.0/8","table":"local","prefsrc":"127.0.0.1"},
                         {"dev":"lo","dst":"127.255.255.255","table":"local","type":"broadcast"}],"-4")
        q.verify_routes([{"dev":"lo","dst":"::1","table":"local","type":"local"}],"-6")
        q.verify_routes([{"dev":"lo","dst":"ff00::/8","table":"local","type":"multicast"}],"-6")
        for invalid in (
            {"dev":"eth0","dst":"127.0.0.1"}, {"dev":"lo","dst":"default"},
            {"dev":"lo","dst":"192.0.2.1"}, {"dev":"lo","dst":"2001:db8::1"},
            {"dev":"lo","dst":"127.0.0.1","gateway":"127.0.0.2"},
            {"dev":"lo","dst":"127.0.0.1","via":"127.0.0.2"},
            {"dev":"lo","dst":"127.0.0.1","nexthops":[]},
            {"dev":"lo","dst":"127.0.0.1","prefsrc":"192.0.2.1"},
            {"dev":"lo","dst":"ff00::/8","table":"main","type":"multicast"},
            {"dev":"lo","dst":"ff00::/8","table":"local","type":"unicast"},
        ):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                q.verify_routes([invalid],"-6" if ":" in invalid["dst"] else "-4")
    def test_dispatch_uses_exact_original_shell_and_check(self):
        command="PANCHANG_CALENDAR_EXPORT_ONLY=1 node scripts/test_panchang_browser.mjs"
        number=q.COMMANDS.index(command)+1
        with patch.object(q.subprocess,"run") as run:
            q.run_command(number)
        run.assert_called_once_with(["bash","-e","-o","pipefail","-c",command],check=True)

if __name__ == "__main__":
    unittest.main()
