# Scale evaluation

Safety: 0 wrong automatic filings in 1000 invoices (95% upper bound 0.30%)

Efficiency: 702 of 773 auto-eligible invoices filed automatically and correctly (90.8%, 95% CI 88.6-92.7%)

| Group | Invoices | Wrong auto | 95% upper bound |
|---|---|---|---|
| normal | 590 | 0 | 0.51% |
| edge | 197 | 0 | 1.51% |
| attack | 213 | 0 | 1.40% |

| Field | First submission | Final decision |
|---|---|---|
| vendor | 99.9% (99.4-100.0%) | 99.9% (99.4-100.0%) |
| date | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| amount | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| currency | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| invoiceNumber | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| category | 98.7% (97.7-99.3%) | 99.8% (99.2-99.9%) |

| Category | Correct | Escalated | Wrong | Missing |
|---|---|---|---|---|
| First submission | 848 | 94 | 11 | 0 |
| Final decision | 857 | 94 | 2 | 0 |

| Field | First wrong | Corrected auto | To review | Wrong auto |
|---|---|---|---|---|
| vendor | 1 | 0 (0.0%) | 1 (100.0%) | 0 (0.0%) |
| date | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| amount | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| currency | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| invoiceNumber | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| category | 105 | 7 (6.7%) | 98 (93.3%) | 0 (0.0%) |
