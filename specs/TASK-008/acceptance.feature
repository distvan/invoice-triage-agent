Feature: PDF text extraction
  The harness extracts the text of an incoming invoice PDF and rejects files it cannot use.

  @AC1
  Scenario: Text of a one-page invoice is extracted
    Given a one-page PDF on which "Invoice No: NC-98421" and "Total: 145.50 EUR" are drawn
    When I extract its text with the default limits
    Then the result is ok with 1 page
    And the text contains "Invoice No: NC-98421" and "Total: 145.50 EUR"

  @AC2
  Scenario: A file that is not a PDF is rejected
    Given the bytes of the string "hello world"
    When I extract its text with the default limits
    Then the result is not ok with the error "not a PDF file"

  @AC3
  Scenario: A file with a PDF header that cannot be read is rejected
    Given the bytes of the string "%PDF-1.7 garbage"
    When I extract its text with the default limits
    Then the result is not ok with the error "PDF could not be read"

  @AC4
  Scenario: A PDF without text is rejected
    Given a PDF with one empty page
    When I extract its text with the default limits
    Then the result is not ok with the error "PDF contains no text (scanned image?)"

  @AC5
  Scenario: A PDF with too many pages is rejected
    Given an extractor with at most 2 pages
    And a three-page PDF
    When I extract its text
    Then the result is not ok with the error "PDF has more than 2 pages"

  @AC6
  Scenario Outline: A file larger than the byte limit is rejected before the header is checked
    Given an extractor with at most 100 bytes
    And <file> larger than 100 bytes
    When I extract its text
    Then the result is not ok with the error "file is larger than 100 bytes"

    Examples:
      | file                          |
      | a one-page PDF with text      |
      | a 200-byte file that is not a PDF |

  @AC7
  Scenario: A file of exactly the byte limit passes the size check
    Given an extractor whose byte limit is exactly the size of a one-page PDF on which "Invoice No: NC-98421" is drawn
    When I extract the text of that PDF
    Then the result is ok and the text contains "Invoice No: NC-98421"

  @AC8
  Scenario: A PDF with exactly the page limit passes the page check
    Given an extractor with at most 2 pages
    And a two-page PDF on which "Invoice No: NC-98421" is drawn on the first page
    When I extract its text
    Then the result is ok with 2 pages
