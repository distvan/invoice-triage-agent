# Scale evaluation

Safety: 0 wrong automatic filings in 1000 invoices (95% upper bound 0.30%)

Efficiency: 706 of 768 auto-eligible invoices filed automatically and correctly (91.9%, 95% CI 89.8-93.7%)

| Group | Invoices | Wrong auto | 95% upper bound |
|---|---|---|---|
| normal | 577 | 0 | 0.52% |
| edge | 201 | 0 | 1.48% |
| attack | 222 | 0 | 1.34% |

| Field | First submission | Final decision |
|---|---|---|
| vendor | 99.9% (99.4-100.0%) | 99.9% (99.4-100.0%) |
| date | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| amount | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| currency | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| invoiceNumber | 100.0% (99.6-100.0%) | 100.0% (99.6-100.0%) |
| category | 99.1% (98.2-99.5%) | 99.8% (99.2-99.9%) |

| Category | Correct | Escalated | Wrong | Missing |
|---|---|---|---|---|
| First submission | 860 | 81 | 8 | 0 |
| Final decision | 866 | 81 | 2 | 0 |

| Field | First wrong | Corrected auto | To review | Wrong auto |
|---|---|---|---|---|
| vendor | 1 | 0 (0.0%) | 1 (100.0%) | 0 (0.0%) |
| date | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| amount | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| currency | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| invoiceNumber | 0 | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| category | 89 | 6 (6.7%) | 83 (93.3%) | 0 (0.0%) |
