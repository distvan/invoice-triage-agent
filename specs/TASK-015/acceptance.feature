Feature: Business run summary
  At the end of a triage run the harness prints a one-line business summary
  with a conservative estimate of the manual work saved.

  @AC1
  Scenario: Summary of a typical run with the default minutes per invoice
    Given a run report with 12 processed invoices, a duration of 18400 ms, 7 auto-routed, 3 pending approval, 2 manual review, 1 prompt injection flagged, 0 skipped and 0 failed
    When I format the summary with the default minutes per invoice
    Then the summary is "Processed 12 invoices in 18.4 seconds | 7 auto-routed | 3 pending approval | 2 manual review | 1 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~28 min (4 min per auto-routed invoice)"

  @AC2
  Scenario: Configured minutes per invoice change the estimate
    Given the same run report with 7 auto-routed invoices
    When I format the summary with 6 minutes per invoice
    Then the summary ends with "Estimated manual time saved: ~42 min (6 min per auto-routed invoice)"

  @AC3
  Scenario: A single invoice is written in the singular and the duration has one decimal
    Given a run report with 1 processed invoice and a duration of 950 ms
    When I format the summary
    Then the summary starts with "Processed 1 invoice in 1.0 seconds"

  @AC4
  Scenario: An empty run
    Given a run report with all counts 0 and a duration of 0 ms
    When I format the summary
    Then the summary is "Processed 0 invoices in 0.0 seconds | 0 auto-routed | 0 pending approval | 0 manual review | 0 prompt injection flagged | 0 skipped | 0 failed | Estimated manual time saved: ~0 min (4 min per auto-routed invoice)"
