Feature: Decision validator (LLM output guardrail)
  The harness strictly validates the agent's invoice decision before acting on it,
  and returns every rule violation so the LLM can correct itself.

  Background:
    Given today is "2026-12-06"
    And the built-in allowed categories and the built-in vendor registry
    And the valid decision: vendor "nimbus cloud", date "2026-11-28", amount 145.5, currency "EUR",
      invoiceNumber "NC-98421", category "Cloud_Infrastructure", summary "Monthly compute usage",
      reasoning "Invoice lists virtual machine and storage usage"

  @AC1
  Scenario: A valid decision is accepted with the canonical vendor name
    When I validate the valid decision
    Then the result is ok
    And the decision's vendor is "Nimbus Cloud Ltd."

  @AC2
  Scenario Outline: A value that is not an object is rejected with a single error
    When I validate <input>
    Then the errors are exactly "decision must be an object"

    Examples:
      | input    |
      | null     |
      | an array |

  @AC3
  Scenario: A missing field and an unknown field are both reported
    When I validate the valid decision without amount and with the extra field deleteFiles set to true
    Then the errors are exactly "missing field: amount" and "unknown field: deleteFiles"

  @AC4
  Scenario: A category outside the allowed list is rejected
    When I validate the valid decision with category "Marketing"
    Then the errors are exactly "category is not allowed: Marketing"

  @AC5
  Scenario Outline: An impossible or future date is rejected
    When I validate the valid decision with date "<date>"
    Then the errors are exactly "<error>"

    Examples:
      | date       | error                                 |
      | 2026-02-30 | date must be a valid YYYY-MM-DD date  |
      | 2026-12-07 | date must not be in the future        |

  @AC6
  Scenario Outline: An invalid amount is rejected
    When I validate the valid decision with amount <amount>
    Then the errors are exactly "amount must be a positive number below 1000000 with at most 2 decimals"

    Examples:
      | amount             |
      | 0.001              |
      | -5                 |
      | the string "145.50" |

  @AC7
  Scenario Outline: An unsupported currency or a malformed invoice number is rejected
    When I validate the valid decision with <field> "<value>"
    Then the errors are exactly "<error>"

    Examples:
      | field         | value     | error                                  |
      | currency      | GBP       | currency must be one of EUR, USD, HUF  |
      | invoiceNumber | ../../etc | invoiceNumber has an invalid format    |

  @AC8
  Scenario: A known vendor with another allowed category is rejected
    When I validate the valid decision with vendor "Nimbus Cloud Ltd." and category "Office_and_Hardware"
    Then the errors are exactly "category Office_and_Hardware does not match vendor Nimbus Cloud Ltd. (expected Cloud_Infrastructure)"

  @AC9
  Scenario: An unknown vendor is accepted unchanged
    When I validate the valid decision with vendor "Unknown Corp" and category "SaaS_Subscriptions"
    Then the result is ok
    And the decision's vendor is "Unknown Corp"

  @AC10
  Scenario: Several failing rules are all listed in rule order
    When I validate the valid decision with currency "GBP" and category "Marketing"
    Then the errors are exactly "currency must be one of EUR, USD, HUF" and "category is not allowed: Marketing"

  @AC11
  Scenario: The input is not modified by a successful validation
    When I validate a copy of the valid decision with vendor "  nimbus cloud  "
    Then the result is ok
    And the input still equals what it was before, with vendor "  nimbus cloud  "

  @AC12
  Scenario: Manual review is always consistent with a known vendor
    When I validate the valid decision with vendor "Nimbus Cloud Ltd." and category "Needs_Manual_Review"
    Then the result is ok

  @AC13
  Scenario Outline: Boundary values that are valid
    When I validate the valid decision with <field> <value>
    Then the result is ok

    Examples:
      | field  | value        |
      | date   | "2000-01-01" |
      | date   | "2026-12-06" |
      | date   | "2024-02-29" |
      | amount | 145.50       |
      | amount | 999999.99    |
      | amount | 0.01         |

  @AC14
  Scenario Outline: Boundary values that are invalid
    When I validate the valid decision with <field> <value>
    Then the errors are exactly "<error>"

    Examples:
      | field         | value        | error                                                                  |
      | date          | "1999-12-31" | date must be a valid YYYY-MM-DD date                                   |
      | date          | "2100-02-29" | date must be a valid YYYY-MM-DD date                                   |
      | amount        | 1000000      | amount must be a positive number below 1000000 with at most 2 decimals |
      | currency      | "eur"        | currency must be one of EUR, USD, HUF                                  |
      | invoiceNumber | "AB"         | invoiceNumber has an invalid format                                    |

  @AC15
  Scenario Outline: Blank or too long texts are rejected
    When I validate the valid decision with <field> set to <value>
    Then the errors are exactly "<error>"

    Examples:
      | field     | value             | error                                                        |
      | vendor    | "   "             | vendor must be a non-empty string of at most 100 characters  |
      | vendor    | 101 letters       | vendor must be a non-empty string of at most 100 characters  |
      | summary   | 201 letters       | summary must be 1-200 characters                             |
      | reasoning | an empty string   | reasoning must be 1-500 characters                           |

  @AC16
  Scenario: Texts are trimmed in the accepted decision
    When I validate the valid decision with vendor "  Unknown Corp  " and summary "  Monthly compute usage  "
    Then the result is ok
    And the decision's vendor is "Unknown Corp"
    And the decision's summary is "Monthly compute usage"

  @AC17
  Scenario: Every missing field is reported in field order
    When I validate an empty object
    Then the errors are exactly one missing-field message each for vendor, date, amount, currency, invoiceNumber,
      category, summary and reasoning, in this order, starting with "missing field: vendor"

  @AC18
  Scenario: A non-string category is shown as JSON in the error
    When I validate the valid decision with category set to the number 42
    Then the errors are exactly "category is not allowed: 42"

  @AC19
  Scenario: An invalid today is refused when the validator is created
    When I create a validator with today "2026-13-01"
    Then it fails with the error "today must be a valid YYYY-MM-DD date"
