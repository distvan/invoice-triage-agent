# Decisions for TASK-022

D1: `MODEL_PROVIDER` is matched exactly, in lower case and without trimming: `Ollama`, `ANTHROPIC` or ` ollama` end with exit code 2 and the message `MODEL_PROVIDER must be anthropic or ollama`. This check comes before any other environment check, so an invalid provider gives this message even when the model or key variables are missing too. Why: the task names the two lower-case values, and an exact match keeps the rule simple.

D2: With `ollama`, `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` are ignored (they may be set or not). With `anthropic`, the `OLLAMA_*` variables are ignored. Why: each provider needs only its own variables.

D3: An `OLLAMA_BASE_URL` that is set but empty counts as unset, so the default `http://127.0.0.1:11434/v1` is used. Any other value is used exactly as given, without trimming, validation or slash normalisation. Why: this follows TASK-016 D3, where an empty variable counts as missing.

D4: The line `Model: <Anthropic|Ollama> / <model id>` goes to stdout once. It is printed after the environment checks and the `--eval` file have been read and parsed, and before the harness starts. So it appears before any item line. It is not printed with `--samples` or when the CLI exits with code 2. Why: it then describes a run that is really about to start, and it comes before any processing output.
