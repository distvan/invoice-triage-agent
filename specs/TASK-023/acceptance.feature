Feature: Longer request timeouts for the local Ollama model
  A local CPU model needs more time per request than the harness allows by default,
  so the Ollama provider registration raises the request and model-call limits.

  @AC1
  Scenario: The local model timeouts are 10 minutes per request and 15 minutes per model call
    When I ask for the local model timeouts
    Then the request timeout is "600000" milliseconds
    And the model call timeout is "900000" milliseconds

  @AC2
  Scenario: Only the Ollama provider registration uses the local model timeouts
    Given the CLI source
    When I look at how the model providers are registered
    Then the Ollama registration passes the local model timeouts as its inference timeouts
    And the Anthropic registration passes no inference options
