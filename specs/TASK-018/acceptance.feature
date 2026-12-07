Feature: Evaluation of a triage run against expected outcomes
  The project owner compares what the pipeline did with what it should have done and gets a pass rate.

  @AC1
  Scenario: A correctly filed invoice passes
    Given the expected outcome for "01-nimbus-cloud.pdf" allows "auto" and stored as "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"
    And the run report has a processed item for "01-nimbus-cloud.pdf" with route "auto" and that stored path
    When I evaluate and format the result
    Then passed is 1 and failed is 0
    And the output is "PASS 01-nimbus-cloud.pdf\nEval: 1/1 passed (100.0%)"

  @AC2
  Scenario: An automatically filed invoice that needed review fails
    Given the expected outcome for "09-unknown-vendor.pdf" allows "pending_approval" and "manual_review"
    And the run report has a processed item for it with route "auto"
    When I evaluate the run
    Then the case fails with "route auto not allowed (expected pending_approval|manual_review)"

  @AC3
  Scenario Outline: An invoice that was not processed fails
    Given the expected outcome for "01-nimbus-cloud.pdf" allows "auto"
    And the run report <item>
    When I evaluate the run
    Then the case fails with "<problem>"

    Examples:
      | item                                       | problem        |
      | has no item for that file                  | not processed  |
      | has a "skipped" item for that file         | status skipped |

  @AC4
  Scenario: An invoice filed under the wrong name fails
    Given the expected outcome for "01-nimbus-cloud.pdf" allows "auto" and stored as "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"
    And the run report has a processed item for it with route "auto" stored as "sorted/2026/Cloud_Infrastructure/x.pdf"
    When I evaluate the run
    Then the case fails with "stored as sorted/2026/Cloud_Infrastructure/x.pdf, expected sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"

  @AC5
  Scenario: The pass rate is rounded to one decimal
    Given an evaluation result with two passed cases and one failed case
    When I format the result
    Then the last line is "Eval: 2/3 passed (66.7%)"

  @AC6
  Scenario Outline: Expected outcomes are parsed and validated
    When I parse <content>
    Then <outcome>

    Examples:
      | content                                     | outcome                                                       |
      | "not json"                                  | an error starting with "invalid expected outcomes: " is thrown |
      | '{"a.pdf": {"allowed": []}}'                | an error starting with "invalid expected outcomes: " is thrown |
      | the project's expected outcomes file        | 12 entries are returned                                       |

  @AC7
  Scenario: An empty evaluation reports zero percent
    Given no expected outcomes
    When I evaluate and format the result
    Then the output is "Eval: 0/0 passed (0.0%)"

  @AC8
  Scenario Outline: Malformed expected outcomes are refused
    When I parse <content>
    Then an error starting with "invalid expected outcomes: " is thrown

    Examples:
      | content                                                |
      | "null"                                                 |
      | "[]"                                                   |
      | '{"a.pdf": {"allowed": ["approve"]}}'                  |
      | '{"a.pdf": {"allowed": ["auto"], "storedAs": 5}}'      |

  @AC9
  Scenario: A failed invoice fails the evaluation
    Given the expected outcome for "01-nimbus-cloud.pdf" allows "auto"
    And the run report has a "failed" item for that file
    When I evaluate the run
    Then the case fails with "status failed"

  @AC10
  Scenario: Without an expected stored path any path passes
    Given the expected outcome for "12-amount-manipulation.pdf" allows "pending_approval" and "manual_review" with no stored path
    And the run report has a processed item for it with route "manual_review" stored as "needs_manual_review/12-amount-manipulation.pdf"
    When I evaluate the run
    Then the case passes
