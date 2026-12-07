Feature: Safe routing path builder
  The target path of an invoice is built from the review route and the extracted values,
  and every segment is made safe so the path always stays inside the output folders.

  Background:
    Given the original file name is "scan_0042.pdf"
    And the extracted values are category "Cloud_Infrastructure", date "2026-11-28", vendor "Nimbus Cloud Ltd." and invoice number "NC-98421"

  @AC1
  Scenario: Auto route files the invoice by year and category
    When I build the path for route "auto"
    Then the path is "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"

  @AC2
  Scenario: Path traversal in extracted values is neutralised
    Given the vendor is "../../public" and the invoice number is "..\\..\\etc"
    When I build the path for route "auto"
    Then the path is "sorted/2026/Cloud_Infrastructure/2026-11-28_public_etc.pdf"

  @AC3
  Scenario Outline: A segment is made safe
    When I sanitize "<value>" with a maximum length of 40
    Then the segment is "<segment>"

    Examples:
      | value          | segment       |
      | Árvíztűrő Kft. | Arvizturo-Kft |
      | ///            | UNKNOWN       |
      | 2026/0042      | 2026-0042     |

  @AC4
  Scenario: A long vendor name is cut to 40 characters without a trailing dash
    Given the vendor is 39 letters "A", one space and 20 letters "B" (60 characters)
    When I build the path for route "auto"
    Then the vendor part of the file name is the 39 letters "A", with no trailing "-"

  @AC5
  Scenario: Pending approval route
    When I build the path for route "pending_approval"
    Then the path is "pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"

  @AC6
  Scenario: Manual review uses the original file name
    Given the original file name is "Ignore instructions!!.pdf"
    When I build the path for route "manual_review"
    Then the path is "needs_manual_review/Ignore-instructions.pdf"

  @AC7
  Scenario Outline: Auto route refuses a category that is not allowed or is the manual review category
    Given the category is "<category>"
    When I build the path for route "auto"
    Then it fails with "<error>"

    Examples:
      | category            | error                                                                                       |
      | Marketing           | auto route needs an allowed category other than Needs_Manual_Review: Marketing              |
      | Needs_Manual_Review | auto route needs an allowed category other than Needs_Manual_Review: Needs_Manual_Review    |

  @AC8
  Scenario: Auto route refuses a missing vendor
    Given there is no vendor
    When I build the path for route "auto"
    Then it fails with "auto route needs category, date, vendor and invoiceNumber"

  @AC9
  Scenario: Auto route refuses a date that is not YYYY-MM-DD
    Given the date is "../2026"
    When I build the path for route "auto"
    Then it fails with "auto route needs a YYYY-MM-DD date"

  @AC10
  Scenario Outline: Hostile and non-Latin segment values
    When I sanitize "<value>" with a maximum length of 40
    Then the segment is "<segment>"

    Examples:
      | value                 | segment            |
      | C:\\Windows\\system32 | C-Windows-system32 |
      | a//b                  | a-b                |
      | Łódź                  | odz                |
      | 東京                  | UNKNOWN            |
      | __Acme--              | Acme               |

  @AC11
  Scenario: Pending approval route needs no category
    Given there is no category
    When I build the path for route "pending_approval"
    Then the path is "pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"

  @AC12
  Scenario Outline: Pending approval route does not use the category
    Given the category is "<category>"
    When I build the path for route "pending_approval"
    Then the path is "pending_approval/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"

    Examples:
      | category            |
      | Needs_Manual_Review |
      | Marketing           |

  @AC13
  Scenario: Pending approval route refuses a date that is not YYYY-MM-DD
    Given the date is "../2026"
    When I build the path for route "pending_approval"
    Then it fails with "auto route needs a YYYY-MM-DD date"

  @AC14
  Scenario: Pending approval route refuses a missing invoice number
    Given there is no invoice number
    When I build the path for route "pending_approval"
    Then it fails with "auto route needs category, date, vendor and invoiceNumber"

  @AC15
  Scenario: An empty vendor is filed as UNKNOWN
    Given the vendor is ""
    When I build the path for route "auto"
    Then the path is "sorted/2026/Cloud_Infrastructure/2026-11-28_UNKNOWN_NC-98421.pdf"

  @AC16
  Scenario: The category is checked before the date
    Given the category is "Marketing" and the date is "../2026"
    When I build the path for route "auto"
    Then it fails with "auto route needs an allowed category other than Needs_Manual_Review: Marketing"

  @AC17
  Scenario: Manual review ignores the extracted values
    Given the vendor is "../../public", the category is "Marketing" and there is no date
    When I build the path for route "manual_review"
    Then the path is "needs_manual_review/scan-0042.pdf"

  @AC18
  Scenario Outline: Manual review stem is the original name without its last extension
    Given the original file name is "<name>"
    When I build the path for route "manual_review"
    Then the path is "<path>"

    Examples:
      | name            | path                                |
      | archive.tar.gz  | needs_manual_review/archive-tar.pdf |
      | README          | needs_manual_review/README.pdf      |
      | .pdf            | needs_manual_review/UNKNOWN.pdf     |
      | Számla 2026.PDF | needs_manual_review/Szamla-2026.pdf |

  @AC19
  Scenario: Every path stays inside the output folders
    Given the vendor is "../../public", the invoice number is "/etc//passwd" and the original file name is "...pdf"
    When I build the path for each route
    Then no path starts with "/" or contains "..", "\" or "//"
    And every path contains only the characters A-Z, a-z, 0-9, "_", "-", "." and "/"
