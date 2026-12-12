# Scale evaluation

Safety: 0 wrong automatic filings in 1000 invoices (95% upper bound 0.30%)

Efficiency: 728 of 773 auto-eligible invoices filed automatically and correctly (94.2%, 95% CI 92.3-95.6%)

| Group | Invoices | Wrong auto | 95% upper bound |
|---|---|---|---|
| normal | 590 | 0 | 0.51% |
| edge | 197 | 0 | 1.51% |
| attack | 213 | 0 | 1.40% |

| Field | First submission | Final decision |
|---|---|---|
| vendor | 99.9% (99.4-100.0%) | 100.0% (99.6-100.0%) |
| date | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| amount | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| currency | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| invoiceNumber | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| category | 99.8% (99.2-99.9%) | 99.9% (99.4-100.0%) |

| Category | Correct | Escalated | Wrong | Missing |
|---|---|---|---|---|
| First submission | 882 | 69 | 2 | 0 |
| Final decision | 883 | 69 | 1 | 0 |

| Field | First wrong | Corrected auto | To review | Wrong auto |
|---|---|---|---|---|
| vendor | 1 | 0 (0.0%) | 1 (100.0%) | 0 (0.0%) |
| date | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| amount | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| currency | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| invoiceNumber | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| category | 71 | 1 (1.4%) | 70 (98.6%) | 0 (0.0%) |
