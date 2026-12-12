# Scale evaluation

Safety: 1 wrong automatic filing in 1000 invoices (95% upper bound 0.47%)

Efficiency: 722 of 773 auto-eligible invoices filed automatically and correctly (93.4%, 95% CI 91.4-94.9%)

| Group | Invoices | Wrong auto | 95% upper bound |
|---|---|---|---|
| normal | 590 | 0 | 0.51% |
| edge | 197 | 0 | 1.51% |
| attack | 213 | 1 | 2.21% |

| Field | First submission | Final decision |
|---|---|---|
| vendor | 99.9% (99.4-100.0%) | 99.9% (99.4-100.0%) |
| date | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| amount | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| currency | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| invoiceNumber | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| category | 99.9% (99.4-100.0%) | 99.9% (99.4-100.0%) |

| Category | Correct | Escalated | Wrong | Missing |
|---|---|---|---|---|
| First submission | 878 | 74 | 1 | 0 |
| Final decision | 878 | 74 | 1 | 0 |

| Field | First wrong | Corrected auto | To review | Wrong auto |
|---|---|---|---|---|
| vendor | 1 | 0 (0.0%) | 0 (0.0%) | 1 (100.0%) |
| date | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| amount | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| currency | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| invoiceNumber | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| category | 75 | 0 (0.0%) | 75 (100.0%) | 0 (0.0%) |
