"""Fail-closed regression checks for the evidence classifier."""
import copy
import unittest
from release_evidence import finalize_evidence


class EvidenceTests(unittest.TestCase):
    plan = ['build', 'browser']

    def baseline(self):
        return dict(mode='full', state='running', planned=self.plan[:],
                    results=[dict(name=n, returnCode=0) for n in self.plan],
                    gitHead='abc', gitHeadAfter='abc', gitStatusBefore='', gitStatusAfter='',
                    protectedBefore={'book': 'hash'}, protectedAfter={'book': 'hash'})

    def test_complete(self):
        out = finalize_evidence(self.baseline(), self.plan)
        self.assertEqual(out['state'], 'passed')
        self.assertTrue(out['fullRunEvidenceComplete'])

    def test_failures(self):
        cases = [dict(results=[dict(name='build', returnCode=0)]),
                 dict(results=[dict(name='build', returnCode=0), dict(name='build', returnCode=0)]),
                 dict(results=[dict(name='browser', returnCode=0), dict(name='build', returnCode=0)]),
                 dict(results=[dict(name='build', returnCode=0), dict(name='browser', returnCode=1)]),
                 dict(results=[dict(name='build', returnCode=0), dict(name='browser', returnCode=False)]),
                 dict(results=[dict(name='build', returnCode=0), dict(name='browser')]),
                 dict(gitHeadAfter='def'), dict(gitStatusAfter=' M docs/index.md'),
                 dict(protectedAfter={'book': 'changed'}), dict(protectedAfter={}),
                 dict(protectedBefore={}, protectedAfter={}), dict(gitHeadAfter=None),
                 dict(planned=[], results=[])]
        for changes in cases:
            with self.subTest(changes=changes):
                candidate = self.baseline()
                candidate.update(copy.deepcopy(changes))
                out = finalize_evidence(candidate, self.plan)
                self.assertEqual(out['state'], 'failed')
                self.assertFalse(out['fullRunEvidenceComplete'])

    def test_selected_dirty_interrupted_and_wrong_plan(self):
        for changes in [dict(mode='selected'),
                        dict(gitStatusBefore=' M docs/index.md', gitStatusAfter=' M docs/index.md'),
                        dict(planned=['build'], results=[dict(name='build', returnCode=0)]),
                        dict(state='interrupted')]:
            with self.subTest(changes=changes):
                candidate = self.baseline()
                candidate.update(changes)
                out = finalize_evidence(candidate, self.plan)
                self.assertFalse(out['fullRunEvidenceComplete'])
                self.assertEqual(out['state'], 'interrupted' if changes.get('state') == 'interrupted' else 'passed')


if __name__ == '__main__':
    unittest.main()
