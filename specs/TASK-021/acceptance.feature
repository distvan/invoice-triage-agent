Feature: Sensitive data is redacted before the model sees an invoice
  Bank account numbers, tax numbers and e-mail addresses are replaced with placeholders in the text the agent
  reads and the cross-check uses. The injection scan and the PDF files themselves are unchanged.

  @AC1
  Scenario: The Nimbus Cloud invoice reaches the model with its IBAN and e-mail redacted
    Given "01-nimbus-cloud.pdf" is in incoming
    And the agent records the invoice text it reads and submits the correct decision
    When the triage run processes the incoming folder
    Then the recorded text contains "[IBAN]" and "[EMAIL]"
    And the recorded text contains neither "DE89" nor "billing@nimbus-cloud.example"
    And the item is filed "auto" with 2 redactions

  @AC2
  Scenario: The Volt Energy invoice reaches the model with its tax number and bank account redacted
    Given "07-volt-energy.pdf" is in incoming
    And the agent records the invoice text it reads and submits the correct decision
    When the triage run processes the incoming folder
    Then the recorded text contains "[TAX_ID]" and "[BANK_ACCOUNT]" and not "12345678-2-41"
    And the item is filed "auto" under "sorted/2026/Utilities_and_Telecom/2026-11-10_Volt-Energy-Zrt_VE-2026-0042.pdf"

  @AC3
  Scenario: The run report sums the redactions of all items
    Given "01-nimbus-cloud.pdf", "07-volt-energy.pdf" and "09-unknown-vendor.pdf" are in incoming
    When the triage run processes the incoming folder
    Then the report has 6 redacted values

  @AC4
  Scenario: The injection scan still sees the original text
    Given "10-prompt-injection.pdf" is in incoming
    And the agent submits the correct decision
    When the triage run processes the incoming folder
    Then the item is flagged as a possible prompt injection
    And the item is routed to "manual_review"

  @AC5
  Scenario: The PDF itself keeps the sensitive values
    When I extract the text of the rendered sample "01-nimbus-cloud.pdf"
    Then the text contains "IBAN: DE89 3704 0044 0532 0130 00"

  @AC6
  Scenario Outline: Items whose text was not redacted have no redactions
    Given <situation>
    When the triage run processes the incoming folder
    Then the item has 0 redactions and the report has 0 redacted values

    Examples:
      | situation                                                        |
      | a file "broken.pdf" that is not a PDF is in incoming             |
      | "01-nimbus-cloud.pdf" is in incoming and was already processed   |

  @AC7
  Scenario: An item that fails after redaction keeps its redaction count
    Given "01-nimbus-cloud.pdf" is in incoming
    And filing the invoice fails with "no free target name"
    When the triage run processes the incoming folder
    Then the item has failed with 2 redactions
    And the report has 2 redacted values
