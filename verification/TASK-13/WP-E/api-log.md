# TASK-13 WP-E API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| E4a | TRUST_PROXY=loopback: 10 × wrong login from 10.0.0.1, 11th, then 10.0.0.2 | 10 × 401, 429, 401 | — | 10 × 401, 429, 401 |
| E4b | TRUST_PROXY unset: 10 × wrong login "from" 10.0.0.1, then "from" 10.0.0.2 | 429 (header ignored, behaviour unchanged) | — | 429 |
| E4c | TRUST_PROXY="not a value!" | refuses to start | — | exit 1; message mentions TRUST_PROXY |
