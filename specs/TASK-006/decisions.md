# Decisions for TASK-006

D1: In `"amount above approval threshold (<threshold> <currency>)"` the threshold is written as JavaScript writes the
number (`String(threshold)`): no thousands separator, no padded decimals, so `200000 HUF`, `500 EUR`, and a custom
threshold `12.5` shows as `12.5`. Why: the task's examples (`500`, `200000`) are exactly this form, and it names the
configured value unambiguously.
