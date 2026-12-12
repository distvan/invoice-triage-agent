Feature: Record the first submission and the final decision per invoice

  @AC1
  Scenario: The first submission is kept even when it failed validation
    Given an open case for the Nimbus Cloud invoice
    And the agent first submits { vendor: "x" }, which fails validation
    And then submits the correct decision
    When the case is closed
    Then its first submission is { vendor: "x" }
    And its decision is the correct decision

  @AC2
  Scenario: A case without any submission
    Given an open case for which the agent submits nothing
    When the case is closed
    Then its first submission is null
    And its decision is null

  @AC3
  Scenario: A processed item carries the decision and the first submission
    Given the incoming invoice "01-nimbus-cloud.pdf"
    And an agent that submits the correct decision
    When the pipeline runs
    Then the item's decision has the invoice number "NC-98421"
    And the item's first submission equals the submitted arguments

  @AC4
  Scenario Outline: Items without a case result have no decision and no first submission
    Given <situation>
    When the pipeline runs
    Then the item has decision null and first submission null

    Examples:
      | situation                                                   |
      | the invoice "01-nimbus-cloud.pdf" was already processed      |
      | an incoming "broken.pdf" whose text cannot be extracted      |

  @AC5
  Scenario: The item callback sees every item in processing order
    Given the incoming invoices "01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf" and "10-prompt-injection.pdf"
    And an item callback that records file names
    When the pipeline runs
    Then the callback recorded "01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf", "10-prompt-injection.pdf" in that order

  @AC5
  Scenario: A throwing item callback fails only that item
    Given the incoming invoices "01-nimbus-cloud.pdf", "05-paperclip-laptop.pdf" and "10-prompt-injection.pdf"
    And an item callback that throws "save failed" for "01-nimbus-cloud.pdf"
    When the pipeline runs
    Then the item "01-nimbus-cloud.pdf" is "failed" with the reason "save failed"
    And the other two items are "processed"

  @AC6
  Scenario: An invalid-only submission is still reported as the first submission
    Given the incoming invoice "01-nimbus-cloud.pdf"
    And an agent that only submits { vendor: "x" }
    When the pipeline runs
    Then the item's decision is null
    And the item's first submission is { vendor: "x" }

  @AC7
  Scenario: A failed agent run without a submission has no decision and no first submission
    Given the incoming invoice "01-nimbus-cloud.pdf"
    And an agent run that fails before submitting
    When the pipeline runs
    Then the item has decision null and first submission null

  @AC8
  Scenario: An item that fails after the case was closed keeps its decision
    Given the incoming invoice "01-nimbus-cloud.pdf"
    And an agent that submits the correct decision
    And the file cannot be routed
    When the pipeline runs
    Then the item is "failed"
    And it keeps the decision with invoice number "NC-98421" and the submitted first submission

  @AC9
  Scenario: The item callback is called once, before the next file starts
    Given the incoming invoices "01-nimbus-cloud.pdf" and "05-paperclip-laptop.pdf"
    And an item callback that throws for "01-nimbus-cloud.pdf"
    When the pipeline runs
    Then the callback was called exactly once per file
    And the agent for "05-paperclip-laptop.pdf" was asked only after the callback for "01-nimbus-cloud.pdf" returned
