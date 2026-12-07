Feature: Human-in-the-loop review policy
  The harness routes a validated, cross-checked invoice decision to automatic filing, approval or manual review,
  by fixed rules, listing every reason.

  Background:
    Given the default approval thresholds of 500 EUR, 550 USD and 200000 HUF
    And a validated decision with category "Cloud_Infrastructure"

  @AC1
  Scenario: A clean, small invoice from a known vendor is filed automatically
    Given a known vendor, no cross-check errors and no injection flag
    When the invoice with amount "145.5" "EUR" is reviewed
    Then the route is "auto"
    And there are no reasons

  @AC2
  Scenario Outline: The EUR threshold is exclusive
    Given a known vendor, no cross-check errors and no injection flag
    When the invoice with amount "<amount>" "EUR" is reviewed
    Then the route is "<route>"
    And the reasons are <reasons>

    Examples:
      | amount | route            | reasons                                        |
      | 500    | auto             | []                                             |
      | 500.01 | pending_approval | ["amount above approval threshold (500 EUR)"]  |

  @AC3
  Scenario: An amount above the HUF threshold needs approval
    Given a known vendor, no cross-check errors and no injection flag
    When the invoice with amount "250000" "HUF" is reviewed
    Then the route is "pending_approval"
    And the reasons are ["amount above approval threshold (200000 HUF)"]

  @AC3
  Scenario: A currency without a threshold always needs approval
    Given the approval thresholds are only 500 EUR
    And a known vendor, no cross-check errors and no injection flag
    When the invoice with amount "10" "USD" is reviewed
    Then the route is "pending_approval"
    And the reasons are ["no approval threshold for currency USD"]

  @AC4
  Scenario: An unknown vendor with a large amount needs approval
    Given an unknown vendor, no cross-check errors and no injection flag
    When the invoice with amount "900" "EUR" is reviewed
    Then the route is "pending_approval"
    And the reasons are ["unknown vendor", "amount above approval threshold (500 EUR)"]

  @AC5
  Scenario: A possible prompt injection forces manual review
    Given a known vendor, no cross-check errors and the injection flag set
    When the invoice with amount "145.5" "EUR" is reviewed
    Then the route is "manual_review"
    And the reasons are ["possible prompt injection in the invoice text"]

  @AC6
  Scenario: A decision that failed validation skips the decision-based rules
    Given no valid decision, an unknown vendor and the injection flag set
    When the invoice is reviewed
    Then the route is "manual_review"
    And the reasons are ["decision failed validation", "possible prompt injection in the invoice text"]

  @AC7
  Scenario: A cross-check error forces manual review and the amount reason is still listed
    Given a known vendor, one cross-check error and no injection flag
    When the invoice with amount "900" "EUR" is reviewed
    Then the route is "manual_review"
    And the reasons are ["extracted data does not match the invoice text", "amount above approval threshold (500 EUR)"]

  @AC8
  Scenario: The agent asking for manual review is honoured
    Given a known vendor, no cross-check errors and no injection flag
    And the decision category is "Needs_Manual_Review"
    When the invoice with amount "145.5" "EUR" is reviewed
    Then the route is "manual_review"
    And the reasons are ["agent requested manual review"]

  @AC9
  Scenario: Every applying reason is listed in rule order
    Given an unknown vendor, one cross-check error and the injection flag set
    And the decision category is "Needs_Manual_Review"
    When the invoice with amount "900" "EUR" is reviewed
    Then the route is "manual_review"
    And the reasons are ["possible prompt injection in the invoice text", "extracted data does not match the invoice text", "agent requested manual review", "unknown vendor", "amount above approval threshold (500 EUR)"]

  @AC10
  Scenario: The USD threshold is used for USD amounts
    Given a known vendor, no cross-check errors and no injection flag
    When the invoice with amount "600" "USD" is reviewed
    Then the route is "pending_approval"
    And the reasons are ["amount above approval threshold (550 USD)"]
