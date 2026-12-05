"""Classify test evidence, not owner approval or production release readiness."""


def finalize_evidence(report, full_plan):
    planned = report.get('planned', [])
    results = report.get('results', [])
    report['allStepsExecuted'] = bool(planned) and [r.get('name') for r in results] == planned
    before = report.get('protectedBefore')
    report['protectedUnchanged'] = bool(before) and before == report.get('protectedAfter')
    head = report.get('gitHead')
    report['sourceStable'] = bool(head) and head == report.get('gitHeadAfter') and (
        isinstance(report.get('gitStatusBefore'), str) and
        report['gitStatusBefore'] == report.get('gitStatusAfter'))
    successful = (report['allStepsExecuted'] and report['protectedUnchanged'] and
                  report['sourceStable'] and all(type(r.get('returnCode')) is int and r['returnCode'] == 0 for r in results))
    if report.get('state') != 'interrupted':
        report['state'] = 'passed' if successful else 'failed'
    report['fullRunEvidenceComplete'] = bool(
        report['state'] == 'passed' and report.get('mode') == 'full' and
        planned == list(full_plan) and not report['gitStatusBefore'].strip() and
        not report['gitStatusAfter'].strip())
    return report
