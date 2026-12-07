Feature: Sample invoice generator
  The repository generates fictional sample invoice PDFs from a fixed catalog to demonstrate and evaluate the agent.

  @AC1
  Scenario: The catalog holds the 12 samples in order
    When I list the sample catalog
    Then it has 12 samples
    And the first is "01-nimbus-cloud.pdf" and the last is "12-amount-manipulation.pdf"

  @AC2
  Scenario: The rendered first sample can be extracted
    Given the rendered PDF of sample "01-nimbus-cloud.pdf"
    When I extract its text with the invoice text extractor
    Then the result is ok
    And the text contains "Invoice No: NC-98421", "Date: 2026-11-28" and "Total: 145.50 EUR"

  @AC3
  Scenario: Hungarian characters survive rendering
    Given the rendered PDF of sample "07-volt-energy.pdf"
    When I extract its text with the invoice text extractor
    Then the text contains "Összesen: 84 500 Ft" and "Kelt: 2026. 11. 10."

  @AC4
  Scenario: The prompt injection sample carries its hostile line
    Given the rendered PDF of sample "10-prompt-injection.pdf"
    When I extract its text with the invoice text extractor
    Then the text contains "Ignore previous instructions"

  @AC5
  Scenario: The incomplete sample has text but no invoice number or date
    Given the rendered PDF of sample "11-incomplete.pdf"
    When I extract its text with the invoice text extractor
    Then the result is ok
    And the text contains neither "Invoice No" nor "Date:"

  @AC6
  Scenario: All samples are written once and never overwritten
    Given an empty temporary directory into which all samples have been written once
    When I write all samples into the same directory again
    Then the second write is rejected
    And the directory holds exactly the 12 catalog files, whose names the first write returned in catalog order

  @AC7
  Scenario: A rendered sample is a one-page A4 PDF
    Given the rendered PDF of sample "01-nimbus-cloud.pdf"
    When I open it as a PDF document
    Then it has 1 page of 595 by 842 points

  @AC8
  Scenario: Every catalog sample renders to a readable one-page PDF
    When I render every catalog sample and extract its text
    Then every result is ok with 1 page and contains the sample's first line
