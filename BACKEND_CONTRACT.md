# Spot & Solve backend contract

This document describes the Google Apps Script web app contract. It does not
contain Apps Script code yet.

## Request and response format

`api.js` sends a POST request with:

```json
{
  "action": "register",
  "data": {}
}
```

The body is a JSON string and the request header is
`Content-Type: text/plain;charset=utf-8`.

Every response must have this shape:

```json
{
  "ok": true,
  "data": {},
  "error": null
}
```

For an error:

```json
{
  "ok": false,
  "data": null,
  "error": "ERROR_CODE"
}
```

The browser checks `ok`, not the HTTP status. It never generates or shows an
email verification code.

## Actions

### `register`

Sent:

```json
{
  "fullName": "Asha Rao",
  "email": "asha@example.com",
  "mobile": "9876543210",
  "password": "Example123",
  "termsAccepted": true
}
```

`confirmPassword` is not sent. The server creates a Civilian account and emails
a six-digit code.

Returned:

```json
{
  "message": "Verification code sent"
}
```

Errors: `INVALID_INPUT`, `EMAIL_ALREADY_EXISTS`, `TERMS_REQUIRED`,
`RATE_LIMITED`, `SERVER_ERROR`.

### `verifyEmail`

Sent:

```json
{
  "email": "asha@example.com",
  "code": "123456"
}
```

Returned:

```json
{
  "message": "Email verified"
}
```

Errors: `INVALID_CODE`, `CODE_EXPIRED`, `TOO_MANY_ATTEMPTS`,
`USER_NOT_FOUND`, `SERVER_ERROR`.

### `resendCode`

Sent:

```json
{
  "email": "asha@example.com"
}
```

Returned:

```json
{
  "message": "If an account needs a new code, one has been sent"
}
```

Errors: `RATE_LIMITED`, `SERVER_ERROR`.

### `login`

Sent:

```json
{
  "email": "asha@example.com",
  "password": "Example123"
}
```

Returned:

```json
{
  "token": "raw-session-token",
  "expiresAt": "2026-12-25T15:00:00Z"
}
```

The browser stores only `token` and `expiresAt`. The server returns the raw
session token once. It stores only a hash of that token.

Errors: `INVALID_CREDENTIALS`, `ACCOUNT_NOT_VERIFIED`, `LOGIN_LIMITED`,
`SERVER_ERROR`. Wrong email and wrong password must return the same
`INVALID_CREDENTIALS` error.

### `logout`

Sent:

```json
{
  "token": "raw-session-token"
}
```

Returned:

```json
{
  "message": "Signed out"
}
```

Errors: `INVALID_SESSION`, `SERVER_ERROR`.

### `me`

Sent:

```json
{
  "token": "raw-session-token"
}
```

Returned:

```json
{
  "fullName": "Asha Rao",
  "email": "asha@example.com",
  "phone": "9876543210",
  "age": "",
  "profession": "",
  "emailNotifications": true
}
```

Errors: `INVALID_SESSION`, `SESSION_EXPIRED`, `SERVER_ERROR`.

### `saveProfile`

Sent:

```json
{
  "token": "raw-session-token",
  "fullName": "Asha Rao",
  "phone": "9876543210",
  "age": "",
  "profession": "Student",
  "emailNotifications": true
}
```

The email is read-only and must not be accepted as a change.

Returned:

```json
{
  "fullName": "Asha Rao",
  "email": "asha@example.com",
  "phone": "9876543210",
  "age": "",
  "profession": "Student",
  "emailNotifications": true
}
```

Errors: `INVALID_SESSION`, `SESSION_EXPIRED`, `INVALID_INPUT`,
`SERVER_ERROR`.

## Google Sheet tabs

### Users

Suggested columns:

- `userId`
- `email`
- `fullName`
- `mobile`
- `passwordSalt`
- `passwordHash`
- `role`
- `emailVerified`
- `verificationCodeHash`
- `verificationCodeExpiresAt`
- `verificationAttempts`
- `verificationResendCount`
- `verificationResendAt`
- `phone`
- `age`
- `profession`
- `emailNotifications`
- `createdAt`
- `updatedAt`

The server must set `role` to `civilian`. The client must never send role.

### Sessions

Suggested columns:

- `sessionTokenHash`
- `userId`
- `expiresAt`
- `createdAt`
- `revokedAt`

The raw session token is never written to the sheet.

## Server rules

- Validate every field again on the server. Never trust browser validation.
- The server sets `role = civilian` for every self-registration.
- Use `LockService` around email lookup and account creation to prevent
  duplicate emails.
- Passwords must be salted and processed with repeated HMAC-SHA256. Keep the
  HMAC secret in Script Properties. Never store a plain-text password.
- Verification codes expire after 10 minutes. Limit verification attempts and
  resend requests.
- Store only a hash of each session token, together with an expiry.
- Limit failed login attempts.
- Reject or safely escape text that starts with `=`, `+`, `-`, or `@` before
  writing it to a Google Sheet so it cannot run as a formula.
- Never return password salts or password hashes.
- Identify the user from the session token only. Do not accept a user ID from
  the browser for `me`, `logout`, or `saveProfile`.
- Do not expose whether an email is registered during resend or login errors.
