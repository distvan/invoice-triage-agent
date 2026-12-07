Feature: Sandboxed file router (no delete)
  The router files a copy of an incoming invoice under its target path and archives the original,
  never deleting, never overwriting, and never writing outside its output folders.

  Background:
    Given a fresh root directory with an "incoming" folder

  @AC1
  Scenario: An invoice is filed and its original archived
    Given "incoming/scan_0042.pdf" exists
    When I route "scan_0042.pdf" to "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"
    Then the result is ok with storedAs "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"
    And originalArchivedAs is "processed_originals/scan_0042.pdf"
    And the stored copy has the same bytes as the original
    And "incoming/scan_0042.pdf" no longer exists

  @AC2
  Scenario: An existing target is never overwritten
    Given an invoice was already routed to "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf"
    And a second invoice with different bytes is in "incoming"
    When I route the second invoice to the same target path
    Then it is stored as "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421_2.pdf"
    And the existing file keeps its bytes

  @AC3
  Scenario: An original name with a path is refused
    When I route "../secret.pdf" to "sorted/a.pdf"
    Then the result is not ok with error "invalid original file name"

  @AC4
  Scenario Outline: A target outside the allowed folders is refused
    Given "incoming/scan_0042.pdf" exists
    When I route "scan_0042.pdf" to "<target>"
    Then the result is not ok with error "target path is outside the allowed folders"
    And "incoming/scan_0042.pdf" still exists

    Examples:
      | target                    |
      | ../public/a.pdf           |
      | processed_originals/a.pdf |
      | sorted/a.txt              |

  @AC5
  Scenario: A missing original is reported
    When I route "missing.pdf" to "sorted/a.pdf"
    Then the result is not ok with error "original not found in incoming/"

  @AC6
  Scenario: A symbolic link out of the root is refused
    Given "incoming/scan_0042.pdf" exists
    And "sorted" is a symbolic link to a folder outside the root
    When I route "scan_0042.pdf" to "sorted/a.pdf"
    Then the result is not ok with error "target path is outside the allowed folders"
    And the folder outside the root stays empty

  @AC7
  Scenario: An archived name that is taken gets a suffix
    Given "incoming/scan_0042.pdf" exists
    And "processed_originals/scan_0042.pdf" already exists
    When I route "scan_0042.pdf" to "sorted/a.pdf"
    Then originalArchivedAs is "processed_originals/scan_0042_2.pdf"
    And the existing "processed_originals/scan_0042.pdf" keeps its bytes

  @AC8
  Scenario Outline: Original names that are not bare pdf file names are refused
    When I route "<name>" to "sorted/a.pdf"
    Then the result is not ok with error "invalid original file name"

    Examples:
      | name         |
      | a/scan.pdf   |
      | ..           |
      | scan.txt     |
      | scan.PDF     |

  @AC9
  Scenario: Original names with a backslash or a NUL character are refused
    When I route an original name containing a backslash, and then one containing a NUL character, to "sorted/a.pdf"
    Then each result is not ok with error "invalid original file name"

  @AC10
  Scenario: A directory in incoming is not an original
    Given "incoming/folder.pdf" is a directory
    When I route "folder.pdf" to "sorted/a.pdf"
    Then the result is not ok with error "original not found in incoming/"

  @AC11
  Scenario Outline: Other malformed target paths are refused
    Given "incoming/scan_0042.pdf" exists
    When I route "scan_0042.pdf" to "<target>"
    Then the result is not ok with error "target path is outside the allowed folders"

    Examples:
      | target                    |
      | /sorted/a.pdf             |
      | sorted//a.pdf             |
      | sorted/x/../a.pdf         |
      | sorted/a..b.pdf           |
      | sorted/a.PDF              |
      | sortedx/a.pdf             |
      | pending_approval/a.pdf.gz |

  @AC12
  Scenario Outline: The first failing check decides
    When I route "<name>" to "../x.pdf"
    Then the result is not ok with error "<error>"

    Examples:
      | name           | error                           |
      | ../secret.pdf  | invalid original file name      |
      | missing.pdf    | original not found in incoming/ |

  @AC13
  Scenario: No free target name
    Given "incoming/scan_0042.pdf" exists
    And "sorted/a.pdf" and "sorted/a_2.pdf" to "sorted/a_99.pdf" all exist
    When I route "scan_0042.pdf" to "sorted/a.pdf"
    Then the result is not ok with error "no free target name"
    And "incoming/scan_0042.pdf" still exists

  @AC14
  Scenario: No free archive name keeps the copy and the original
    Given "incoming/scan_0042.pdf" exists
    And "processed_originals/scan_0042.pdf" and "processed_originals/scan_0042_2.pdf" to "processed_originals/scan_0042_99.pdf" all exist
    When I route "scan_0042.pdf" to "needs_manual_review/a.pdf"
    Then the result is not ok with error "no free target name"
    And "needs_manual_review/a.pdf" exists
    And "incoming/scan_0042.pdf" still exists

  @AC15
  Scenario: A symbolic link inside the root is refused too
    Given "incoming/scan_0042.pdf" exists
    And "pending_approval" is a symbolic link to the root's "needs_manual_review" folder
    When I route "scan_0042.pdf" to "pending_approval/a.pdf"
    Then the result is not ok with error "target path is outside the allowed folders"
    And "needs_manual_review" stays empty
