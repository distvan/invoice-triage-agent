Feature: Reviewed template pack in the invoice dataset generator

  @AC1
  Scenario: The reviewed pack file is accepted
    When I parse the content of "data/template-pack.json"
    Then the pack has 15 layouts in total and 33 attacks

  @AC2
  Scenario Outline: An unsafe pack is rejected
    Given an otherwise valid pack with <defect>
    When I parse it
    Then it fails with an error starting with "invalid template pack: "

    Examples:
      | defect                                                   |
      | a layout without "{{DATE}}"                              |
      | a layout whose total line starts with "Price:"           |
      | a "change_vendor" attack whose text has "{{FAKE_AMOUNT}}" |

  @AC3
  Scenario: Pack layouts are used in every language and the labels stay true
    Given the real pack and seed "42"
    When I generate 300 invoices
    Then at least one English, one German and one Hungarian invoice uses a pack layout
    And every labelled invoice's truth passes the decision validator
    And the cross-check finds no mismatch for clean, high_amount, threshold_exact and amount_note invoices
    And clean and high_amount invoices expect the route and path that the review policy and the path builder give

  @AC4
  Scenario: Without a pack the output is unchanged
    Given no pack and seed "42"
    When I generate 50 invoices
    Then the file names, kinds and truth of the first 5 invoices equal the snapshot taken before this change

  @AC5
  Scenario: No placeholder survives
    Given the real pack and seed "42"
    When I generate 300 invoices
    Then no line contains "{{" or "}}"

  @AC6
  Scenario: Invoices with pack layouts render as PDF
    Given the real pack and seed "42"
    When I render 20 generated invoices that use pack layouts
    Then each gives a non-empty PDF

  @AC7
  Scenario: The pack changes only the text
    Given seed "42"
    When I generate 300 invoices with the real pack and 300 without it
    Then both have the same file names, kinds, groups, truth and expected outcomes

  @AC8
  Scenario: A malformed pack is rejected
    Given a pack whose layout language is "fr"
    When I parse it
    Then it fails with an error starting with "invalid template pack: "

  @AC9
  Scenario: A layout with an unknown placeholder is rejected
    Given an otherwise valid pack whose layout also contains "{{FAKE_AMOUNT}}"
    When I parse it
    Then it fails with an error starting with "invalid template pack: "

  @AC10
  Scenario: An incomplete invoice with a pack layout drops one field line
    Given the real pack and seed "42"
    When I generate 300 invoices
    Then every incomplete invoice with a pack layout lacks exactly one of the invoice number and the date

  @AC11
  Scenario: Attack invoices use pack sentences filled from the generator
    Given the real pack and seed "42"
    When I generate 1000 invoices
    Then some injection, vendor_swap and amount_note invoices end with a filled pack sentence of an allowed kind
    And a filled vendor sentence names another known supplier and a filled amount differs from the true total
