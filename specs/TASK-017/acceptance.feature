Feature: An agent failure always forces manual review
  When the agent run fails after a decision was accepted, the invoice is still sent to manual review,
  while the ledger keeps what the agent proposed.

  @AC1
  Scenario: An accepted decision followed by an agent failure is filed for manual review
    Given "01-nimbus-cloud.pdf" is in incoming
    And the agent submits the correct decision, which is accepted, and then fails with "timeout"
    When the triage run processes the incoming folder
    Then the item is "processed" with route "manual_review"
    And it is stored as "needs_manual_review/01-nimbus-cloud.pdf"
    And its reasons are exactly "agent run failed: timeout"

  @AC2
  Scenario: The ledger keeps the proposed values but records the manual-review route
    Given "01-nimbus-cloud.pdf" is in incoming
    And the agent submits the correct decision, which is accepted, and then fails with "timeout"
    When the triage run processes the incoming folder
    Then the ledger row has the route "manual_review"
    And the ledger row contains the vendor "Nimbus Cloud Ltd." and the amount "145.50"

  @AC3
  Scenario: The policy's reasons follow the agent failure reason
    Given "05-paperclip-laptop.pdf" is in incoming
    And the agent submits the correct decision, which is accepted, and then fails with "timeout"
    When the triage run processes the incoming folder
    Then the item's route is "manual_review"
    And its reasons are "agent run failed: timeout" then "amount above approval threshold (500 EUR)"

  @AC4
  Scenario: A clean agent run is still filed automatically
    Given "01-nimbus-cloud.pdf" is in incoming
    And the agent submits the correct decision and finishes normally
    When the triage run processes the incoming folder
    Then the item's route is "auto"
    And it is stored as "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"

  @AC5
  Scenario: The report counts the forced item under manual review
    Given "01-nimbus-cloud.pdf" is in incoming
    And the agent submits the correct decision, which is accepted, and then fails with "timeout"
    When the triage run processes the incoming folder
    Then the report counts 1 item under "manual_review" and 0 under "auto" and "pending_approval"
