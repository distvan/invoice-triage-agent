Feature: Item log of a resumable scale evaluation
  The item log holds one JSON item report per line. When it is read back, every file name gives one item,
  so that a resumed run includes the items of earlier runs.

  @AC1
  Scenario: A later processed line for the same file replaces the earlier one
    Given an item log with these lines:
      | file  | status    | route          |
      | a.pdf | processed | auto           |
      | b.pdf | processed | auto           |
      | a.pdf | processed | manual_review  |
    When I read the item log
    Then I get 2 items, "a.pdf" first and "b.pdf" second
    And the "a.pdf" item has the route "manual_review"

  @AC2
  Scenario: A skipped line does not replace an earlier processed line
    Given an item log with a processed line for "a.pdf" with the route "auto"
    And after it a skipped line for "a.pdf"
    When I read the item log
    Then I get 1 item, for "a.pdf", with the status "processed" and the route "auto"

  @AC3
  Scenario: Empty lines are ignored
    Given an item log with a processed line for "a.pdf", an empty line, a line of spaces and a processed line for "b.pdf"
    When I read the item log
    Then I get 2 items, for "a.pdf" and "b.pdf"

  @AC4
  Scenario: An invalid JSON line is reported with its line number
    Given an item log whose first two lines are valid item lines and whose third line is "not json"
    When I read the item log
    Then reading fails with an error whose message contains "line 3"

  @AC5
  Scenario: A processed line replaces an earlier skipped line
    Given an item log with a skipped line for "a.pdf"
    And after it a processed line for "a.pdf" with the route "pending_approval"
    When I read the item log
    Then I get 1 item, for "a.pdf", with the status "processed" and the route "pending_approval"
