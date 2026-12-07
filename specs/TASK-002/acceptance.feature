Feature: Vendor registry
  The harness resolves an extracted vendor name to a known fictional vendor and its expected category.

  @AC1
  Scenario: A vendor is found by its canonical name
    Given the default vendor registry
    When I look up "Nimbus Cloud Ltd."
    Then the vendor found is "Nimbus Cloud Ltd."

  @AC2
  Scenario: A vendor is found by an alias regardless of case and whitespace
    Given the default vendor registry
    When I look up "  nimbus   CLOUD "
    Then the vendor found is "Nimbus Cloud Ltd."

  @AC3
  Scenario Outline: Partial and unknown names find nothing
    Given the default vendor registry
    When I look up "<input>"
    Then no vendor is found

    Examples:
      | input               |
      | Nimbus              |
      | Amazon Web Services |

  @AC4
  Scenario Outline: The expected category of a vendor
    Given the default vendor registry
    When I ask for the expected category of "<input>"
    Then the answer is <category>

    Examples:
      | input          | category                |
      | Signal Telecom | "Utilities_and_Telecom" |
      | Unknown Corp   | no category             |

  @AC5
  Scenario: Two entries sharing a name after normalisation are rejected
    Given an entry "Notepad Labs" with category "SaaS_Subscriptions"
    And an entry "notepad  labs" with category "SaaS_Subscriptions"
    When I create a registry from these entries
    Then it fails with the error "duplicate vendor name or alias: notepad  labs"

  @AC6
  Scenario Outline: The default registry holds exactly the seven vendors of the table
    Given the default vendor registry
    When I look up "<name>"
    Then the vendor found is "<name>" with aliases <aliases> and category "<category>"

    Examples:
      | name                     | aliases           | category              |
      | Nimbus Cloud Ltd.        | "Nimbus Cloud"    | Cloud_Infrastructure  |
      | Stratus Compute GmbH     | "Stratus Compute" | Cloud_Infrastructure  |
      | Chatterbox Software Inc. | "Chatterbox"      | SaaS_Subscriptions    |
      | Notepad Labs             | none              | SaaS_Subscriptions    |
      | Paperclip Office Supply  | "Paperclip"       | Office_and_Hardware   |
      | Volt Energy Zrt.         | "Volt Energy"     | Utilities_and_Telecom |
      | Signal Telecom Kft.      | "Signal Telecom"  | Utilities_and_Telecom |

  @AC7
  Scenario: Punctuation is not ignored
    Given the default vendor registry
    When I look up "Nimbus Cloud Ltd"
    Then no vendor is found

  @AC8
  Scenario: Tabs and line breaks count as whitespace
    Given the default vendor registry
    When I look up "\tVolt\n Energy "
    Then the vendor found is "Volt Energy Zrt."

  @AC9
  Scenario: An alias clashing with another entry's name is rejected
    Given an entry "Chatterbox Software Inc." with alias "Chatterbox"
    And an entry "CHATTERBOX" with no aliases
    When I create a registry from these entries
    Then it fails with the error "duplicate vendor name or alias: CHATTERBOX"

  @AC10
  Scenario: A repeat inside one entry is allowed
    Given an entry "Chatterbox" with alias "chatterbox"
    When I create a registry from this entry
    Then no error occurs and "chatterbox" finds the vendor "Chatterbox"

  @AC11
  Scenario: A found vendor cannot be changed
    Given the default vendor registry
    When I try to change the category of the vendor found for "Notepad Labs"
    Then it fails with a type error and "Notepad Labs" still has category "SaaS_Subscriptions"
