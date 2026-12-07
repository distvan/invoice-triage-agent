Feature: Sensitive data redactor
  Bank account numbers, tax numbers and e-mail addresses in invoice text are replaced
  with placeholders and counted per kind; everything else stays as it was.

  @AC1
  Scenario: A spaced IBAN is redacted and counted
    When I redact "IBAN: DE89 3704 0044 0532 0130 00"
    Then the text is "IBAN: [IBAN]"
    And the counts are EMAIL 0, IBAN 1, BANK_ACCOUNT 0, TAX_ID 0

  @AC2
  Scenario Outline: IBANs in other layouts are redacted
    When I redact "<input>"
    Then the text is "[IBAN]"

    Examples:
      | input                                |
      | HU42 1177 3016 1111 1018 0000 0000   |
      | DE89370400440532013000               |

  @AC3
  Scenario Outline: Hungarian bank account numbers are redacted
    When I redact "<input>"
    Then the text is "<output>"
    And the BANK_ACCOUNT count is 1

    Examples:
      | input                           | output                       |
      | Bankszámla: 11773016-11111018   | Bankszámla: [BANK_ACCOUNT]   |
      | 11773016-11111018-00000000      | [BANK_ACCOUNT]               |

  @AC4
  Scenario Outline: Tax and VAT numbers are redacted
    When I redact "<input>"
    Then the text is "<output>"
    And the TAX_ID count is 1

    Examples:
      | input                    | output                 |
      | Adószám: 12345678-2-41   | Adószám: [TAX_ID]      |
      | VAT: HU12345678          | VAT: [TAX_ID]          |
      | USt-IdNr.: DE123456789   | USt-IdNr.: [TAX_ID]    |

  @AC5
  Scenario: An e-mail address is redacted
    When I redact "Contact: billing@nimbus-cloud.example"
    Then the text is "Contact: [EMAIL]"
    And the EMAIL count is 1

  @AC6
  Scenario Outline: Text without sensitive data is returned unchanged
    When I redact "<input>"
    Then the text is exactly the input
    And every count is 0

    Examples:
      | input                                                                        |
      | Nimbus Cloud Ltd.\nInvoice No: NC-98421\nDate: 2026-11-28\nTotal: 145.50 EUR |
      | Rechnung Nr.: SC-2026-1107                                                   |
      | Számlaszám: VE-2026-0042                                                     |
      | Kelt: 2026. 11. 10.                                                          |
      | Összesen: 84 500 Ft                                                          |

  @AC7
  Scenario: Multiple values on separate lines are all counted and lines are kept
    Given a text of three lines with two e-mail addresses and one IBAN on separate lines
    When I redact the text
    Then the EMAIL count is 2
    And the IBAN count is 1
    And the result has the same number of lines as the input
