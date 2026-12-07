Feature: Triage pipeline run over the incoming folder
  As an operator I want one run to triage every new invoice in incoming/
  so that each is filed, audited and reported, and a failure never stops the run.

  Background:
    Given a fresh temporary root folder with an empty "incoming" folder
    And the real extractor, scanner, toolset, vendor registry, review policy, path builder, router, registry and ledger

  @AC1
  Scenario: Three sample invoices are triaged to the three routes
    Given the samples "01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf" and "10-prompt-injection.pdf" are in incoming
    And the agent submits the correct decision for each invoice
    When I run the pipeline
    Then the report shows 3 processed, 0 skipped and 0 failed
    And the processed items per route are auto 1, pending_approval 1, manual_review 1
    And 1 item is flagged for prompt injection

  @AC2
  Scenario: The auto-routed invoice is filed, archived and audited
    Given the run of the three samples with correct decisions has finished
    When I look at the root folder
    Then "01-nimbus-cloud.pdf" is stored as "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"
    And its original is in "processed_originals"
    And "invoice_ledger.csv" has a header and 3 rows

  @AC3
  Scenario: A second run skips invoices already processed
    Given the run of the three samples with correct decisions has finished
    And the same PDF bytes are copied into incoming again
    When I run the pipeline again
    Then every item is "skipped" with the reason "already processed"
    And nothing new is filed and the ledger still has 3 rows

  @AC4
  Scenario: An agent that never submits a decision sends the invoice to manual review
    Given the sample "01-nimbus-cloud.pdf" is in incoming
    And the agent never submits a decision
    When I run the pipeline
    Then the invoice is routed to "manual_review" with the reason "decision failed validation"

  @AC5
  Scenario: A failing agent run is reported and the next file is still processed
    Given the samples "01-nimbus-cloud.pdf" and "05-paperclip-laptop.pdf" are in incoming
    And the agent run for "01-nimbus-cloud.pdf" fails with the error "timeout"
    And the agent submits the correct decision for "05-paperclip-laptop.pdf"
    When I run the pipeline
    Then "01-nimbus-cloud.pdf" is routed to "manual_review" with the reasons "agent run failed: timeout" and "decision failed validation"
    And "05-paperclip-laptop.pdf" is processed with the route "pending_approval"

  @AC6
  Scenario: A file that is not a PDF goes to manual review without asking the agent
    Given a file "broken.pdf" containing the text "not a pdf" is in incoming
    When I run the pipeline
    Then it is stored as "needs_manual_review/broken.pdf" with the only reason "not a PDF file"
    And the agent was never asked

  @AC7
  Scenario: A routing failure leaves the file for the next run
    Given the sample "01-nimbus-cloud.pdf" is in incoming
    And the agent submits the correct decision
    And filing fails with the error "no free target name"
    When I run the pipeline
    Then the item is "failed" with the only reason "no free target name"
    And the file is still in incoming, the registry has no entry for it and no ledger was written

  @AC8
  Scenario: An error thrown for one file fails only that item
    Given the samples "01-nimbus-cloud.pdf" and "05-paperclip-laptop.pdf" are in incoming
    And a case for "01-nimbus-cloud.pdf" is already open in the toolset
    When I run the pipeline
    Then "01-nimbus-cloud.pdf" is "failed" with the only reason "case already open: 01-nimbus-cloud.pdf"
    And "05-paperclip-laptop.pdf" is processed with the route "pending_approval"

  @AC9
  Scenario: Only PDF files directly in incoming are processed, in name order
    Given incoming holds "b.pdf", "a.pdf", "notes.txt", "scan.PDF" and a folder "archive.pdf", each file containing "not a pdf"
    When I run the pipeline
    Then the items are "a.pdf" then "b.pdf", nothing else

  @AC10
  Scenario: The duration is the clock difference between start and end
    Given incoming is empty
    And the clock reads "2026-12-06T10:00:00.000Z" at the start and "2026-12-06T10:00:00.250Z" at the end
    When I run the pipeline
    Then the report has no items, all counts 0, every route count 0 and a duration of 250 ms
