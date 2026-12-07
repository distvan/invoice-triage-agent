Feature: Audit ledger (CSV + JSONL)
  After each processed invoice the harness appends one row to invoice_ledger.csv and one JSON line to audit.jsonl,
  with CSV cells protected against spreadsheet formula injection.

  Background:
    Given a fresh empty ledger directory

  @AC1
  Scenario: First append writes the header and one row
    When I append the Nimbus Cloud entry processed at "2026-12-06T10:00:00.000Z" for "01-nimbus-cloud.pdf" with amount 145.5 "EUR", no reasons and reasoning "Invoice lists compute and storage usage"
    Then invoice_ledger.csv has exactly two lines
    And the first line is "processed_at,original_file,stored_as,route,vendor,invoice_number,date,amount,currency,category,reasons,llm_reasoning"
    And the second line is "2026-12-06T10:00:00.000Z,01-nimbus-cloud.pdf,sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf,auto,Nimbus Cloud Ltd.,NC-98421,2026-11-28,145.50,EUR,Cloud_Infrastructure,,Invoice lists compute and storage usage"

  @AC2
  Scenario: A second append adds a row but no second header
    Given the Nimbus Cloud entry has already been appended once
    When I append another entry
    Then invoice_ledger.csv has exactly three lines
    And only the first line is the header

  @AC3
  Scenario: A formula in the vendor is neutralised and quoted
    When I append an entry whose vendor is =HYPERLINK("http://x")
    Then the vendor cell in the row is written as "'=HYPERLINK(""http://x"")"

  @AC4
  Scenario: Reasons are joined and a null amount is empty
    When I append an entry with reasons "unknown vendor" and "amount above approval threshold (500 EUR)" and no amount
    Then the reasons cell is "unknown vendor; amount above approval threshold (500 EUR)"
    And the amount cell is empty

  @AC5
  Scenario: A reasoning with a comma and a line break is quoted
    When I append an entry whose reasoning is "Cloud usage, see line 2" followed by a line break and "Storage"
    Then the reasoning cell is wrapped in double quotes
    And parsing the CSV gives a data row of exactly 12 cells whose last cell equals the original reasoning

  @AC6
  Scenario: audit.jsonl gets one line per append with the exact entry
    When I append two entries
    Then audit.jsonl has exactly two lines
    And the first line parses back to the first appended entry

  @AC7
  Scenario Outline: Every formula trigger character is prefixed with an apostrophe
    When I append an entry whose vendor is "<vendor>"
    Then the vendor cell in the row is written as "<cell>"

    Examples:
      | vendor   | cell      |
      | =1+1     | '=1+1     |
      | +36 1    | '+36 1    |
      | -Acme    | '-Acme    |
      | @SUM(A1) | '@SUM(A1) |

  @AC8
  Scenario: A cell starting with a tab or a carriage return is prefixed with an apostrophe
    When I append an entry whose vendor is a tab followed by "Acme" and whose category is a carriage return followed by "Acme"
    Then the vendor cell is an apostrophe, a tab and "Acme"
    And the category cell is the apostrophe-prefixed value wrapped in double quotes

  @AC9
  Scenario: A negative amount is formatted and then protected
    When I append an entry with amount -12.5
    Then the amount cell is "'-12.50"

  @AC10
  Scenario: A missing ledger directory is created on the first append
    Given the ledger directory does not exist yet
    When I append the Nimbus Cloud entry
    Then the directory contains invoice_ledger.csv and audit.jsonl
