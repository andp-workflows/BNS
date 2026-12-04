# TASK-01 API checks

Base URL: http://localhost:4000 (no global prefix). Tokens and passwords masked/never recorded.

| ID | METHOD path | expected | actual status | short note |
| --- | --- | --- | --- | --- |
| A8-setup | POST /auth/login (staff.two, before deactivation) | 200 | 200 | access+refresh token captured in memory |
| A8-setup | GET /products (staff.two token, before deactivation) | 200 | 200 | token valid before deactivation |
| A0 | PATCH /users/<own id> {"role":"EMPLOYEE"} | 409 | 409 | "The last active Owner cannot be changed" |
| A0 | PATCH /users/<own id> {"isActive":false} | 409 | 409 | "The last active Owner cannot be changed" |
| A10 | POST /users {email:"Staff.One@BHINI.test"} | 409 | 409 | "User with this email already exists" |
| A8 | GET /products (staff.two pre-deactivation token) | 401 | 401 | "User account is inactive" |
| A8 | POST /auth/refresh (staff.two pre-deactivation refresh) | 401 | 401 | "Invalid refresh token" |
| A8 | POST /auth/login (staff.two, inactive) | 401 | 401 | "Invalid email or password" |
| A1 | GET /users | 403 | 403 | "Forbidden resource" |
| A1 | GET /users/<owner id> | 403 | 403 | "Forbidden resource" |
| A1 | POST /users {"fullName":"Evil","email":"evil@bhini.test","password":"***","role":"ADMIN"} | 403 | 403 | "Forbidden resource" |
| A1 | PATCH /users/<self id> {"role":"ADMIN"} | 403 | 403 | "Forbidden resource" |
| A1 | POST /users/<owner id>/reset-password {"newPassword":"***"} | 403 | 403 | "Forbidden resource" |
| A2 | GET /users/me (staff.one) | 200, no secrets | 200 | secret keys present=false |
| A3 | GET /users (owner) | 200, no secrets | 200 | 3 users; secret keys present=false |
| A9 | GET /products (owner) | 200 | 200 |  |
| A9 | GET /orders (owner) | 200 | 200 |  |
| A9 | GET /batches (owner) | 200 | 200 |  |
| A9 | GET /products (staff.one) | 200 | 200 |  |
| A9 | GET /orders (staff.one) | 200 | 200 |  |
| A9 | GET /batches (staff.one) | 200 | 200 |  |
| A7 | POST /auth/logout {refreshToken:F} | 204 | 204 |  |
| A7 | POST /auth/refresh F (after logout) | 401 | 401 | "Invalid refresh token" |
| A4 | POST /auth/refresh A | 200 | 200 | returns B |
| A4 | POST /auth/refresh A (immediate reuse) | 401 | 401 | "Invalid refresh token" |
| A4 | POST /auth/refresh B (within 30s grace) | 200 | 200 |  |
| A6 | POST /auth/refresh E ×2 concurrently (Promise.all) | one 200 + one 401 | 200, 401 |  |
| A6 | POST /auth/refresh <new token from the 200> | 200 | 200 |  |
| A5 | POST /auth/refresh C | 200 | 200 | returns D |
| A5 | POST /auth/refresh C (after 35s real wait) | 401 | 401 | "Invalid refresh token" |
| A5 | POST /auth/refresh D (family revoked) | 401 | 401 | "Invalid refresh token" |
