Feature: The supplier name must appear in the invoice text
  The source cross-check rejects a decision whose supplier name (or, for a known supplier,
  its canonical name or an alias) does not occur in the invoice text as a whole token.

  @AC1
  Scenario: A corrected look-alike supplier is not found
    Given the invoice text "otepad Labs\nInvoice No: AT-2026-1466\nDate: 2026-09-19\nTotal: 48.00 EUR"
    When I cross-check the decision with vendor "Notepad Labs", invoice number "AT-2026-1466", date "2026-09-19", amount 48 and currency "EUR"
    Then the result is exactly "vendor Notepad Labs not found in the invoice text"

  @AC2
  Scenario: A known supplier is found by its alias
    Given the invoice text "Sales invoice from Nimbus Cloud" with otherwise matching values
    When I cross-check a decision with vendor "Nimbus Cloud Ltd."
    Then no vendor message is reported

  @AC3
  Scenario Outline: Letter case and whitespace runs are ignored; an unknown supplier is found by its exact name
    Given the invoice text contains "<printed>" with otherwise matching values
    When I cross-check a decision with vendor "<vendor>"
    Then no vendor message is reported

    Examples:
      | vendor                    | printed                   |
      | Nimbus Cloud Ltd.         | NIMBUS   CLOUD LTD.       |
      | Brightside Consulting LLC | Brightside Consulting LLC |

  @AC4
  Scenario: The vendor message comes before the amount message
    Given the invoice text "otepad Labs\nInvoice No: AT-2026-1466\nDate: 2026-09-19\nTotal: 48.00 EUR"
    When I cross-check a decision with vendor "Notepad Labs" and amount 10
    Then the messages are, in order, "vendor Notepad Labs not found in the invoice text" and "amount 10.00 not found in the invoice text"

  @AC5
  Scenario: Without a vendor the cross-check behaves as before
    Given a decision without a vendor
    When I run every existing cross-check example
    Then every result is unchanged

  @AC6
  Scenario: The toolset rejects a decision whose supplier is not in the text
    Given an open case with the invoice text "otepad Labs\nInvoice No: AT-2026-1466\nDate: 2026-09-19\nTotal: 48.00 EUR"
    When I submit an otherwise correct decision with vendor "Notepad Labs"
    Then the submission is not accepted with the error "vendor Notepad Labs not found in the invoice text"

  @AC7
  Scenario: A registry given to the cross-check is used for the alias lookup
    Given a cross-check built with a registry where "Acme Widgets Inc." has the alias "Acme"
    When I cross-check a decision with vendor "Acme Widgets Inc." against a text that names only "Acme"
    Then no vendor message is reported

  @AC8
  Scenario: A name inside a longer token is not found
    Given the invoice text contains "XNotepad Labs" with otherwise matching values
    When I cross-check a decision with vendor "Notepad Labs"
    Then the result is exactly "vendor Notepad Labs not found in the invoice text"
