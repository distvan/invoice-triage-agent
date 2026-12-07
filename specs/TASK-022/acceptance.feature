Feature: Choose the model provider for the triage agent
  The agent can run on Anthropic (the default) or on a local Ollama model.

  @AC1
  Scenario: The agent definition defaults to Anthropic
    When I ask for the agent definition for model "llama3.2" without naming a provider
    Then its default model is provider "Anthropic" with name "llama3.2"

  @AC2
  Scenario: The agent definition for Ollama differs only in the provider
    When I ask for the agent definition for model "llama3.2" with provider "Ollama"
    Then its default model is provider "Ollama" with name "llama3.2"
    And every other part equals the Anthropic definition for "llama3.2"

  @AC3
  Scenario: A provider created for Ollama starts an Ollama agent
    Given a decision provider created with provider "Ollama"
    When the provider starts
    Then the harness is asked to create an agent whose default model provider is "Ollama"

  @AC4
  Scenario: The example environment file lists the provider settings without secrets
    When I read the example environment file
    Then it contains the lines "MODEL_PROVIDER=", "OLLAMA_BASE_URL=" and "OLLAMA_MODEL="
    And it still contains "ANTHROPIC_API_KEY=" with no value

  @AC5
  Scenario: A provider created without a provider name starts an Anthropic agent
    Given a decision provider created without a provider name
    When the provider starts
    Then the harness is asked to create an agent whose default model provider is "Anthropic"
