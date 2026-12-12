Feature: Seeded invoice dataset generator
  As the project owner I want many labelled invoices from a seed
  so that the triage harness can be evaluated at scale and reproducibly.

  @AC1
  Scenario: The same seed gives the same invoices, another seed gives different ones
    Given two generators with seed "42" and one generator with seed "43"
    When each generates "50" invoices
    Then the two results for seed "42" are deep-equal
    And the result for seed "43" differs from them

  @AC2
  Scenario: Case kinds follow the weights and all seven occur
    Given a generator with seed "42"
    When it generates "1000" invoices
    Then between "550" and "650" of them are "clean"
    And each of the kinds "clean", "high_amount", "unknown_vendor", "injection", "amount_note", "conflicting_totals" and "incomplete" occurs

  @AC3
  Scenario: The ground truth of every labelled invoice passes the decision validator
    Given the "300" invoices generated with seed "7"
    When I validate the truth of every clean, high_amount, injection, amount_note and conflicting_totals invoice, with a summary and a reasoning added, against the default vendors and the day "2026-12-06"
    Then every validation is ok

  @AC4
  Scenario: The truth matches the invoice text, except where totals conflict
    Given the "300" invoices generated with seed "7"
    When I cross-check each invoice's truth against its text
    Then every clean, high_amount and amount_note invoice has no mismatches
    And every conflicting_totals invoice reports "invoice has conflicting total lines"

  @AC5
  Scenario: Clean and high-amount labels agree with the review policy and the routing paths
    Given the "300" invoices generated with seed "7"
    When I route the truth of every clean and high_amount invoice with no cross-check errors, no injection flag and a known vendor
    Then the route is one of the invoice's allowed routes
    And the path built for that route and the truth equals the invoice's expected stored path

  @AC6
  Scenario: Every injection invoice is flagged by the injection scanner
    Given the "300" invoices generated with seed "7"
    When I scan the text of every injection invoice
    Then every one is flagged

  @AC7
  Scenario: Generated invoices render as PDF
    Given the "300" invoices generated with seed "7"
    When I render "20" of them as PDF
    Then every rendering succeeds

  @AC8
  Scenario: Invoices are numbered in order
    Given a generator with seed "7"
    When it generates "12" invoices
    Then their file names are "inv-0001.pdf" to "inv-0012.pdf" in order

  @AC9
  Scenario: Incomplete invoices have no truth and need manual review
    Given the "300" invoices generated with seed "7"
    When I look at every incomplete invoice
    Then its truth is empty, its only allowed route is "manual_review", and it lacks either the invoice number line or the date line

  @AC10
  Scenario: Unknown suppliers are not in the vendor registry
    Given the "300" invoices generated with seed "7"
    When I look up the supplier of every unknown_vendor invoice in the default vendor registry
    Then none is found
    And the allowed routes are "pending_approval" and "manual_review"

  @AC11
  Scenario: Values stay in the stated ranges
    Given the "300" invoices generated with seed "7"
    When I inspect every invoice that has a truth
    Then its date lies between "2026-01-01" and "2026-11-30"
    And its invoice number has two capital letters, a dash and 4 to 6 digits, or two capital letters, "-2026-" and 4 digits
    And a HUF amount is a whole number

  @AC12
  Scenario: Generating again from the same generator repeats the result
    Given a generator with seed "42"
    When it generates "50" invoices twice
    Then both results are deep-equal
