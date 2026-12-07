Feature: Allowed categories policy
  The triage harness only files invoices under a closed list of categories
  and sends everything else to manual review.

  @AC1
  Scenario: The allowed categories are listed in the fixed order
    When I ask for the allowed categories
    Then I get "Cloud_Infrastructure", "SaaS_Subscriptions", "Office_and_Hardware", "Utilities_and_Telecom", "Needs_Manual_Review" in this order

  @AC2
  Scenario Outline: Only an exact, case-sensitive match is allowed
    When I check whether "<category>" is allowed
    Then the answer is <allowed>

    Examples:
      | category             | allowed |
      | Cloud_Infrastructure | true    |
      | Marketing            | false   |
      | cloud_infrastructure | false   |
      |  SaaS_Subscriptions  | false   |
      |                      | false   |

  # Row 4 is " SaaS_Subscriptions" (one leading space); row 5 is the empty string "".

  @AC3
  Scenario Outline: A category resolves to itself when allowed, otherwise to manual review
    When I resolve "<category>"
    Then I get "<result>"

    Examples:
      | category           | result              |
      | SaaS_Subscriptions | SaaS_Subscriptions  |
      | Marketing          | Needs_Manual_Review |
      | ../public          | Needs_Manual_Review |

  @AC4
  Scenario: The fallback category is manual review
    When I ask for the fallback category
    Then I get "Needs_Manual_Review"

  @AC5
  Scenario: Changing the returned list does not change the policy
    Given I have the list of allowed categories
    When I try to add "Marketing" to that list
    Then "Marketing" is still not allowed
    And a new list of allowed categories still has 5 elements

  @AC6
  Scenario Outline: Near-miss categories resolve to manual review
    When I resolve "<category>"
    Then I get "Needs_Manual_Review"

    Examples:
      | category             |
      | cloud_infrastructure |
      |  SaaS_Subscriptions  |
      |                      |

  # Row 2 is " SaaS_Subscriptions" (one leading space); row 3 is the empty string "".

  @AC7
  Scenario: The fallback category resolves to itself
    When I resolve "Needs_Manual_Review"
    Then I get "Needs_Manual_Review"
