Feature: Cross-check the key values of an invoice decision against the invoice text
  The invoice number, date, amount and currency the agent reports must literally occur in the text
  extracted from the PDF. Mismatches are listed in the order invoice number, date, amount, currency.

  @AC1
  Scenario: Every value occurs in the text
    Given the invoice text "Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"
    And a decision with invoice number "NC-98421", date "2026-11-28", amount "145.5" and currency "EUR"
    When I cross-check the decision against the text
    Then no mismatch is reported

  @AC2
  Scenario: A wrong amount is reported with two decimals
    Given the invoice text "Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"
    And the decision of @AC1 with amount "10"
    When I cross-check the decision against the text
    Then exactly the mismatches ["amount 10.00 not found in the invoice text"] are reported

  @AC3
  Scenario: A prefix of a longer token is not the invoice number
    Given the invoice text "Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"
    And the decision of @AC1 with invoice number "NC-9842"
    When I cross-check the decision against the text
    Then exactly the mismatches ["invoiceNumber NC-9842 not found in the invoice text"] are reported

  @AC4
  Scenario Outline: Amounts with separators and currency symbols match
    Given an invoice text containing the invoice number and the date of the decision, and the line <text>
    And the decision has amount <amount> and currency <currency>
    When I cross-check the decision against the text
    Then no mismatch is reported

    Examples:
      | text                   | amount   | currency |
      | "Total: 1.234,50 €"    | "1234.5" | "EUR"    |
      | "Total: 1 234,50 EUR"  | "1234.5" | "EUR"    |
      | "Összesen: 120 000 Ft" | "120000" | "HUF"    |

  @AC5
  Scenario Outline: The listed date forms match the date
    Given an invoice text containing the invoice number, amount and currency of the decision, and the line <text>
    And the decision has date "2026-11-28"
    When I cross-check the decision against the text
    Then no mismatch is reported

    Examples:
      | text                      |
      | "Kelt: 2026. 11. 28."     |
      | "Date: 28/11/2026"        |
      | "Date: November 28, 2026" |
      | "Date: 28 November 2026"  |

  @AC6
  Scenario: The US date form is not accepted
    Given an invoice text containing the invoice number, amount and currency of the decision, and the line "Date: 11/28/2026"
    And the decision has date "2026-11-28"
    When I cross-check the decision against the text
    Then exactly the mismatches ["date 2026-11-28 not found in the invoice text"] are reported

  @AC7
  Scenario: A text without the currency
    Given an invoice text containing the invoice number and the date of the decision, and the line "Total: 145.50"
    And the decision has amount "145.5" and currency "USD"
    When I cross-check the decision against the text
    Then exactly the mismatches ["currency USD not found in the invoice text"] are reported

  @AC8
  Scenario: The dollar sign stands for USD
    Given an invoice text containing the invoice number and the date of the decision, and the line "Total: $145.50"
    And the decision has amount "145.5" and currency "USD"
    When I cross-check the decision against the text
    Then no mismatch is reported

  @AC9
  Scenario: Every value wrong gives four mismatches in the fixed order
    Given the invoice text "Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"
    And a decision with invoice number "NC-11111", date "2025-01-31", amount "99.99" and currency "USD"
    When I cross-check the decision against the text
    Then exactly these mismatches are reported, in this order:
      | "invoiceNumber NC-11111 not found in the invoice text" |
      | "date 2025-01-31 not found in the invoice text"        |
      | "amount 99.99 not found in the invoice text"           |
      | "currency USD not found in the invoice text"           |

  @AC10
  Scenario: The invoice number is matched case-insensitively
    Given an invoice text containing the date, amount and currency of the decision, and the line "invoice no: nc-98421"
    And the decision has invoice number "NC-98421"
    When I cross-check the decision against the text
    Then no mismatch is reported

  @AC11
  Scenario Outline: An invoice number touching a letter or digit is not found
    Given an invoice text containing the date, amount and currency of the decision, and the line <text>
    And the decision has invoice number "NC-98421"
    When I cross-check the decision against the text
    Then exactly the mismatches ["invoiceNumber NC-98421 not found in the invoice text"] are reported

    Examples:
      | text                |
      | "Ref: XNC-98421"    |
      | "Ref: 7NC-98421"    |
      | "Ref: NC-98421é"    |

  @AC12
  Scenario Outline: A day below 10 is found with or without a leading zero
    Given an invoice text containing the invoice number, amount and currency of the decision, and the line <text>
    And the decision has date "2026-03-05"
    When I cross-check the decision against the text
    Then no mismatch is reported

    Examples:
      | text                   |
      | "Date: 5.03.2026"      |
      | "Date: 05/03/2026"     |
      | "Date: March 5, 2026"  |
      | "Date: 05 march 2026"  |
      | "Date: 2026. 03. 05."  |

  @AC13
  Scenario Outline: Other date forms do not match
    Given an invoice text containing the invoice number, amount and currency of the decision, and the line <text>
    And the decision has date <date>
    When I cross-check the decision against the text
    Then exactly the mismatches [<message>] are reported

    Examples:
      | text                  | date         | message                                         |
      | "Date: 15.11.2026"    | "2026-11-05" | "date 2026-11-05 not found in the invoice text" |
      | "Date: 2026. 11. 5."  | "2026-11-05" | "date 2026-11-05 not found in the invoice text" |
      | "Date: Nov 5, 2026"   | "2026-11-05" | "date 2026-11-05 not found in the invoice text" |
      | "Date: 2026-11-280"   | "2026-11-28" | "date 2026-11-28 not found in the invoice text" |

  @AC14
  Scenario Outline: Numbers in the text that are read as the amount
    Given an invoice text containing the invoice number and the date of the decision, and the line <text>
    And the decision has amount <amount> and currency "EUR"
    When I cross-check the decision against the text
    Then no mismatch is reported

    Examples:
      | text                         | amount   |
      | "Total: 145,50 EUR"          | "145.5"  |
      | "Total: 145,5 EUR"           | "145.5"  |
      | "Total: 1,234.50 EUR"        | "1234.5" |
      | "Paid 145.50 2026-11-28 EUR" | "145.5"  |
      | "Total: 1 2 3 EUR"           | "123"    |

  @AC15
  Scenario Outline: Number runs that are not the amount
    Given an invoice text containing the invoice number and the date of the decision, and the line <text>
    And the decision has amount <amount> and currency "EUR"
    When I cross-check the decision against the text
    Then the mismatch <message> is among the reported ones

    Examples:
      | text                 | amount  | message                                       |
      | "Date: 28.11.2026"   | "28.11" | "amount 28.11 not found in the invoice text"  |
      | "Total: 145.505 EUR" | "145.5" | "amount 145.50 not found in the invoice text" |
      | "Qty 2 145.50 EUR"   | "145.5" | "amount 145.50 not found in the invoice text" |

  @AC16
  Scenario Outline: The currency is found as a whole word or a symbol
    Given an invoice text containing the invoice number and the date of the decision, and the line <text>
    And the decision has amount <amount> and currency <currency>
    When I cross-check the decision against the text
    Then no mismatch is reported

    Examples:
      | text                | amount   | currency |
      | "Total: 145.50EUR"  | "145.5"  | "EUR"    |
      | "Total: 145.50 eur" | "145.5"  | "EUR"    |
      | "Total: 120000Ft"   | "120000" | "HUF"    |
      | "Total: 120000 HUF" | "120000" | "HUF"    |
      | "Total: 145.50 US$" | "145.5"  | "USD"    |

  @AC17
  Scenario Outline: A currency code inside a longer word is not found
    Given an invoice text containing the invoice number and the date of the decision, and the line <text>
    And the decision has amount <amount> and currency <currency>
    When I cross-check the decision against the text
    Then exactly the mismatches [<message>] are reported

    Examples:
      | text                   | amount   | currency | message                                      |
      | "Total: 145.50 EUROPE" | "145.5"  | "EUR"    | "currency EUR not found in the invoice text" |
      | "Total: 120000 Fts"    | "120000" | "HUF"    | "currency HUF not found in the invoice text" |

  @AC18
  Scenario: The amount in the message has no thousands separator
    Given the invoice text "Invoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR"
    And the decision of @AC1 with amount "1234.5"
    When I cross-check the decision against the text
    Then exactly the mismatches ["amount 1234.50 not found in the invoice text"] are reported
