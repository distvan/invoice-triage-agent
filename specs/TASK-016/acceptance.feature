Feature: OpenWorker decision provider
  The real agent runs one harness session per invoice with only the two triage tools,
  and its tool calls are translated from the harness session id to the invoice case.

  @AC1
  Scenario: The agent definition is locked down
    When I build the agent definition for the model "claude-test"
    Then its name is "invoice-triage-v1"
    And its tools are "invoices.read_invoice" and "invoices.submit_decision"
    And its default model is provider "Anthropic" with name "claude-test"
    And its approvals mode is "never"
    And its model call limit is 8
    And planning, memory, scheduling, ask-user and read-history are all off

  @AC2
  Scenario: Starting registers the two tools and creates the agent
    When I start the provider on a fake harness
    Then the harness received one tool registration in the namespace "invoices"
    And the registration holds exactly the tools "read_invoice" and "submit_decision"
    And the harness received one agent creation with the agent definition

  @AC3
  Scenario: A decision submitted in the harness session lands in the invoice case
    Given a case is open for "01-nimbus-cloud.pdf"
    And the next harness session is "sess-1" and submits a correct decision in session "sess-1"
    When I decide "01-nimbus-cloud.pdf"
    Then closing the case "01-nimbus-cloud.pdf" returns that decision

  @AC4
  Scenario: A tool call from an unmapped harness session is refused
    Given the provider has finished deciding "01-nimbus-cloud.pdf" in session "sess-1"
    When the read tool is called in session "sess-1"
    Then the result is the error "unknown session"

  @AC5
  Scenario Outline: A run that does not complete makes the decision fail
    Given the next harness session ends with status "<status>" and failure "<failure>"
    When I decide "01-nimbus-cloud.pdf"
    Then the decision fails with "<message>"

    Examples:
      | status    | failure      | message                                 |
      | failed    | rate limited | agent run ended: failed (rate limited)  |
      | cancelled |              | agent run ended: cancelled              |

  @AC6
  Scenario: Deciding before starting fails
    Given the provider has not been started
    When I decide "01-nimbus-cloud.pdf"
    Then the decision fails with "provider not started"

  @AC7
  Scenario: The example environment file holds no secret
    When I read the example environment file
    Then it contains the line "ANTHROPIC_API_KEY=" with no value
    And it contains the line "ANTHROPIC_MODEL=" with no value

  @AC8
  Scenario: The session mapping is removed after a failed run
    Given the harness session "sess-1" ends with status "failed"
    And the provider has tried to decide "01-nimbus-cloud.pdf" in it
    When the read tool is called in session "sess-1"
    Then the result is the error "unknown session"

  @AC9
  Scenario: An error thrown by the run is passed on unchanged
    Given the next harness session throws "network down" when run
    When I decide "01-nimbus-cloud.pdf"
    Then the decision fails with "network down"
