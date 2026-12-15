# Toasty Security Model

Toasty is zero-knowledge: the server (whether self-hosted or at toasty.stary.lol /
vault.stary.lol) only ever stores ciphertext and key-wrapping material. A compromised
server reveals nothing about passwords without the user's master password or recovery code.

## Key hierarchy

```
master password (user's head, never leaves the device)
   │
   ├─ PBKDF2-HMAC-SHA-512, 1,000,000 iterations, 16-byte random per-user salt
   │        (salt + iteration count stored server-side, not secret)
   ▼
64-byte master key
   │
   ├─ HKDF-SHA-256(info="toasty auth key v1")  → authKey (32B)  → sent to server on
   │                                                  register/login as proof of knowledge;
   │                                                  server stores scrypt(authKey) only
   ├─ HKDF-SHA-256(info="toasty wrap key v1")  → wrapKey (32B)  → AES-256-GCM unwraps
   │                                                  the vault key
   ▼
vault key (32B random, generated on the device at signup)
   │
   └─ per-item HKDF-SHA-256(salt=item id, info="toasty item key v2") → itemKey (32B)
             │
             └─ AES-256-GCM encrypts the item envelope (v2): per-item random 96-bit IV,
                AAD = "toasty:item:v2:<item id>", authenticated envelope binds type + data
```

Older v1 items (before 1.0.6) encrypted directly with the vault key and AAD = item id
are still decrypted automatically; new and updated items use v2. Backups v2 use the same
per-item HKDF + envelope scheme under a key derived from the export password.

Recovery code (shown once at signup): 32 random bytes encoded as Crockford base32
(52 chars, grouped). `HKDF-SHA-256(recoveryBytes, info="toasty recovery wrap v1")`
produces a second wrapping key that also wraps the vault key, so the recovery code can
unlock the vault but cannot authenticate to the server. Changing the master password
re-wraps the vault key, revokes every other server session, and leaves the recovery wrap
untouched.

## Guarantees

- Master password, vault key, and plaintext items never leave the client.
- Server-side `authKey` verification uses scrypt (N=16384, r=8, p=1) with per-user
  salt and constant-time comparison; the auth key is 32 bytes of high-entropy HKDF
  output, so offline brute force of the server database is infeasible.
- Item ciphertext is AES-256-GCM authenticated (tamper-evident), bound to its item id
  via AAD, and v2 items derive a unique HKDF subkey per item with authenticated type
  metadata, so ciphertext cannot be swapped between rows or re-typed.
- Session tokens are 32 random bytes; the server stores only their SHA-256 hash.
  Changing the master password deletes every other session for the account.
- All network traffic must be TLS (Caddy terminates TLS in the recommended setup).
- The web vault sends strict security headers: CSP (`default-src 'self'`, no inline
  scripts), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy:
  no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and HSTS when
  behind HTTPS; API responses are `Cache-Control: no-store`.
- The web vault auto-locks after configurable inactivity (default 15 minutes, and
  rechecks when the tab becomes visible again), wiping the decryption key from memory
  and clearing a tracked copied secret from the clipboard. The clipboard is also
  cleared automatically after 30 seconds by default. Clipboard value, auto-lock
  timeout, and auto-lock choices can be adjusted in Settings.
- New account and master-password changes require at least 12 characters.

## Non-guarantees / threat model notes

- A malicious server can deny service, roll back items to older versions, or correlate
  metadata (item count, sizes, timestamps, account email, item type).
- The web app runs its JS from the server origin: a malicious server operator could
  serve modified client code that exfiltrates the master password at login time.
  Security-critical users should verify the self-hosted build matches this source.
- XSS in the web vault would be catastrophic; all item data is rendered as text
  (React default escaping), never `dangerouslySetInnerHTML`. The CSP blocks inline and
  third-party scripts; `style-src` permits inline style attributes needed by React.
- No plaintext secrets in logs; the server logs method/path/status only.

## Client caching

The web vault caches ciphertext blobs locally (localStorage) so the vault works
offline. Cached data is exactly what the server holds (still encrypted); decrypted
material lives only in memory while unlocked and is wiped on lock/sign-out. The
extension keeps its session key in browser session storage and locks after an idle
timeout.

## Cryptographic implementation notes

All client crypto uses WebCrypto (native, constant-time implementations):

- PBKDF2-HMAC-SHA-512, 1,000,000 iterations for new accounts and password changes,
  16-byte salt (existing accounts keep their stored iteration count).
- HKDF-SHA-256 for domain separation between auth key / wrap key / recovery wrap key
  and per-item subkeys.
- AES-256-GCM, 128-bit tags, random 96-bit IVs. v2 items use a per-item HKDF subkey and
  AAD `toasty:item:v2:<item id>`; authenticated envelope `{ v: 2, type, data }` binds
  item type. v1 items remain readable with vault key + AAD = item id.
- Wrapped key string format: `v1.<base64url(iv)>.<base64url(ct)>`.
- Backups v2 are encrypted with PBKDF2-SHA-512 (1,000,000 iterations) + per-item HKDF
  subkeys; v1 backups remain importable.
- Password generator uses rejection sampling (no modulo bias) over the configured
  character classes.

Shared implementation: `packages/crypto` (`@toasty/crypto`) — used verbatim by the web
vault and browser extension.
