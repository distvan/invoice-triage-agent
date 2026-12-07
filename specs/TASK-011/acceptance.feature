Feature: Idempotency registry
  The harness remembers which invoice contents (by SHA-256 hash) it has processed,
  in a JSON state file, so that re-running never files an invoice twice.

  @AC1
  Scenario: The hash is the lower-case hex SHA-256 of the bytes
    When I hash the UTF-8 bytes of "abc"
    Then the hash is "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

  @AC2
  Scenario: A missing state file gives an empty registry
    Given no state file exists at the path
    When I open the registry at that path
    Then the registry does not know the hash "x"

  @AC3
  Scenario: A recorded entry is found by a newly opened registry
    Given an empty registry on a state file
    And I record a hash with file name "01-nimbus-cloud.pdf", route "auto", stored as "sorted/2026/Cloud_Infrastructure/2026-11-28_Nimbus-Cloud-Ltd_NC-98421.pdf" and processed at "2026-12-06T10:00:00.000Z"
    When I open a new registry on the same state file
    Then the registry knows that hash
    And the entry's file name is "01-nimbus-cloud.pdf"

  @AC4
  Scenario Outline: A corrupt state file stops the run
    Given the state file contains <content>
    When I open the registry at that path
    Then it fails with "processed registry is corrupt: " followed by the actual path

    Examples:
      | content    |
      | "not json" |
      | "[]"       |

  @AC5
  Scenario: Saving leaves no temporary file behind
    Given an empty registry on a state file
    When I record an entry
    Then the state file exists
    And no file named like the state file plus ".tmp" exists

  @AC6
  Scenario: Missing parent folders of the state file are created
    Given an empty registry on a state file inside folders that do not exist yet
    When I record an entry
    Then the state file exists and a newly opened registry knows the hash

  @AC7
  Scenario: Recording a known hash replaces its entry
    Given a registry where a hash was recorded with file name "01-nimbus-cloud.pdf"
    When I record the same hash with file name "renamed-copy.pdf"
    Then a newly opened registry returns file name "renamed-copy.pdf" for that hash

  @AC8
  Scenario: An entry without all four string fields is corrupt
    Given the state file maps a hash to an entry that has only the file name "a.pdf"
    When I open the registry at that path
    Then it fails with "processed registry is corrupt: " followed by the actual path

  @AC9
  Scenario: The state file is 2-space indented JSON with entries in insertion order
    Given an empty registry on a state file
    When I record a hash "bbbb" and then a hash "aaaa"
    Then the state file's text is the 2-space indented JSON of the two entries, "bbbb" first
