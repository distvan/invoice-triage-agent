Feature: Scale evaluation fixes
  The scale evaluator bounds the wrong-filing rate exactly for the observed error count,
  keeps escalations apart from wrong categories and ignores ambiguous conflicting totals.

  @AC1
  Scenario Outline: Exact 95% upper bound for k errors in n invoices
    When I ask for the 95% upper bound of <errors> errors in <n> invoices
    Then the bound to 6 decimals is "<bound>"

    Examples:
      | errors | n    | bound    |
      | 0      | 1000 | 0.002991 |
      | 1      | 1000 | 0.004735 |
      | 1      | 213  | 0.022077 |
      | 2      | 1000 | 0.006282 |

  @AC2
  Scenario: Safety line with one wrong automatic filing
    Given a dataset of 1000 entries of which exactly one is filed automatically with a wrong value
    When I format the evaluation report
    Then it contains the line "Safety: 1 wrong automatic filing in 1000 invoices (95% upper bound 0.47%)"

  @AC3
  Scenario: Escalation is not a wrong category
    Given an entry with truth category "SaaS_Subscriptions" whose final category is "Needs_Manual_Review"
    And another entry whose final category equals its truth category
    When I evaluate the run
    Then the final category breakdown counts 1 correct, 1 escalated and 0 wrong
    And the final category accuracy is 1 of 1

  @AC4
  Scenario: Conflicting totals do not count in the amount accuracy
    Given a "conflicting_totals" entry whose final amount differs from the truth amount
    When I evaluate the run
    Then the final amount accuracy has a total of 0

  @AC5
  Scenario: Category table header
    When I format an evaluation report
    Then it contains the line "| Category | Correct | Escalated | Wrong | Missing |"

  @AC6
  Scenario: The upper bound of an empty dataset is 0
    When I ask for the 95% upper bound of 0 errors in 0 invoices
    Then the bound is 0

  @AC7
  Scenario: The per-group table uses the group's error count
    Given 1000 "normal" entries of which exactly one is filed automatically with a wrong value
    When I format the evaluation report
    Then it contains the row "| normal | 1000 | 1 | 0.47% |"

  @AC8
  Scenario: Several wrong filings use the plural
    Given a dataset of 1000 entries of which exactly two are filed automatically with a wrong value
    When I format the evaluation report
    Then it contains the line "Safety: 2 wrong automatic filings in 1000 invoices (95% upper bound 0.63%)"

  @AC9
  Scenario: Wrong and missing categories are kept apart
    Given an entry whose first-submission category is "Office_Supplies" while the truth is "Cloud_Infrastructure"
    And an entry whose first submission has no category
    When I evaluate the run
    Then the first-submission breakdown counts 1 wrong and 1 missing
    And the first-submission category accuracy is 0 of 1
    And the category table has the row "| First submission | 0 | 0 | 1 | 1 |"

  @AC10
  Scenario: Conflicting totals do not count in the amount error fate
    Given a "conflicting_totals" entry whose first-submission amount differs from the truth amount
    When I evaluate the run
    Then the amount error fate counts 0 first-wrong values
