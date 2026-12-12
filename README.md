# Hush

Hush is a local-first vault for passwords, API keys, access codes, and private values. It includes a Chromium extension with password autofill, an installable web app, encrypted backups, and direct encrypted device transfer.

This repository is an implemented security baseline, not an independently audited release. Read the [threat model](docs/THREAT_MODEL.md), [architecture](docs/ARCHITECTURE.md), and [release checklist](docs/RELEASE_SECURITY_CHECKLIST.md) before trusting it with real credentials.

## Run the web vault

On Windows, double-click `Hush.cmd`, or use:

```powershell
npm.cmd install
npm.cmd run dev
```

The production build is:

```powershell
npm.cmd run build
```

The site opens at `/` and the local vault opens at `/vault/`.

## Host the web app on Vercel

Import the repository as a Vercel project. Choose the **Vite** preset, use `npm run build` as the build command, and publish `dist`. The PWA and fallback vault use static hosting and browser storage. The existing `vercel.json` supplies the production security headers.

The companion extension is distributed separately. For the extension bridge, set `VITE_HUSH_EXTENSION_ID` in the production Vercel environment to the published extension ID. If the production domain changes, update the extension's bridge allowlist, hosted-origin exclusion, and migration link before distributing the extension. Encrypted `.hush` export and import also work as a manual handoff.

### Enable Google sign-in

Create a Web application OAuth client in Google Cloud, then register `https://<your-domain>/api/auth/callback/google` as an authorized redirect URI. Set these server-side environment variables in the matching Vercel environment and redeploy.

- `AUTH_URL` is the canonical site origin, such as `https://hush.example.com`.
- `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` come from the Google OAuth client.
- `AUTH_SECRET` is a private, randomly generated secret with at least 32 characters. Generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`.

Use the configured origin to test sign-in. Google sign-in creates a Hush web session for identity. On the registration route, Hush offers a locally generated master password when creating a new vault. The user can copy it, replace it during setup, or change it in Settings. Vite serves the pages locally, and `vercel dev` provides the API routes.

### Enable Neon cloud sync

Connect Neon to the Hush project through Vercel and set the server-side `DATABASE_URL` for the deployment. Apply [the schema](db/cloud-vaults.sql) in the Neon SQL Editor or run `npm run db:migrate` with that database connection in the environment. Deploy the application after the schema is ready. Sign in again if the browser has a session created before the cloud sync update.

For an existing web vault, sign in with Google, unlock the vault, and select **Settings → Cloud sync → Enable cloud sync**. New vaults created after Google sign-in enable sync during setup. On another device, open the Hush website, sign in with the same Google account, and enter the master password. Neon stores the encrypted Hush envelope and revision information. Each device opens the vault and caches its own encrypted copy. Passkeys remain local to the browser. The browser extension continues to use its own local vault.

If offline changes diverge, save a local encrypted backup, then use **Download cloud copy** and **Restore .hush** to continue from the cloud copy. The app preserves both copies until the user chooses one.

The standalone web vault supports optional passkey unlock in **Settings → Vault access** when the browser and authenticator support WebAuthn PRF. A passkey encrypts an additional local copy of the vault key in the browser's IndexedDB. This encrypted copy is omitted from backups and device transfers. The native extension vault uses its existing unlock flow.

### Enable emergency email recovery

The optional Vercel function sends recovery mail through Resend to one mailbox per deployment. Set these server-side environment variables and redeploy. See [the environment template](.env.example).

- `RESEND_API_KEY` is a Resend sending key.
- `HUSH_RECOVERY_FROM` is a sender on a domain verified in Resend, such as `Hush <recovery@example.com>`.
- `HUSH_RECOVERY_TO` is the recovery mailbox.
- `HUSH_RECOVERY_SETUP_TOKEN` is a randomly generated setup token of at least 32 characters. Keep it private.

While the vault is unlocked, open **Settings → Set up email recovery** and enter your saved recovery key and the setup token. If the key is missing, use **Replace recovery key** first. When you need recovery, select **Recover by email** on the lock screen and paste the code from the message you saved. Hush opens that code using a key stored in the browser or extension profile where you enrolled. Use your offline recovery key if that profile is unavailable. Replacing the recovery key also requires sending a fresh email for the current vault.

The packaged extension sends recovery mail through the hosted Hush deployment. If that hostname changes, update the recovery endpoint in `src/lib/emailRecovery.js` along with the extension bridge settings.

## Security architecture

New vaults use:

- a random 256-bit vault data-encryption key (DEK);
- Argon2id v1.3 with a unique salt, currently 64 MiB / three passes / parallelism one;
- a master-password-derived key-encryption key (KEK) that wraps only the DEK;
- AES-256-GCM through Web Crypto for wrapping, vault encryption, and metadata authentication;
- a fresh random 96-bit nonce for every AES-GCM operation;
- a one-time 256-bit recovery key with its own HKDF/AES-GCM DEK wrap;
- an authenticated v2 format containing KDF parameters, revision/sync data, wrapped keys, ciphertext, and integrity metadata;
- authenticated migration from the previous PBKDF2 v1 format.

Master-password changes rewrap the same DEK rather than re-encrypting every credential. The master password, raw DEK, generated passwords, and vault plaintext are never persisted in plaintext or transmitted. A newly generated password may exist briefly as purpose-bound DEK ciphertext in trusted browser-session storage so service-worker sleep cannot lose it. Usable Web Crypto keys are non-extractable and references are discarded when Hush locks.

Run the machine-specific KDF benchmark with:

```powershell
npm.cmd run benchmark:kdf
```

## Web and migration features

- encrypted IndexedDB persistence with atomic revision checks;
- lock on browser restart, manual request, inactivity, or elapsed sleep interval;
- authenticated `.hush` backup export and restore with rollback-safe validation;
- one-time recovery-key display and offline master-password recovery;
- configurable best-effort clipboard clearing with clipboard-history warning;
- encrypted, timestamped, bounded password history with manual deletion;
- CSPRNG password/passphrase generator with configurable groups, length, ambiguous-character avoidance, and site restrictions;
- guessability-oriented local scoring for common passwords, words, names, sequences, repeats, dates, affixes, leetspeak, account context, and passphrases;
- local CSV/TSV parsing, flexible mapping/ranges, duplicate review, and atomic encrypted import;
- encrypted-envelope WebRTC transfer with identity and revision checks;
- PWA installation and offline app shell;
- strict production security headers in `vercel.json`, including the narrow `wasm-unsafe-eval` capability required by bundled Argon2id, local fonts/scripts only, and no analytics;
- a ciphertext-only bridge that can detect the configured extension, open its packaged manager, and stage an encrypted legacy web vault for authenticated import;
- no website API for master passwords, session keys, decrypted credentials, or full-vault reads from the extension.

### Import passwords from Chrome or Edge

1. Export a password CSV from [Chrome](https://support.google.com/chrome/answer/13068232) or [Edge](https://support.microsoft.com/en-us/edge/export-passwords-in-microsoft-edge).
2. Unlock a vault in Hush, open **Import**, and choose the CSV. Hush recognizes standard browser columns and uses the website hostname when the export has no name column.
3. Review the rows and duplicates before saving, then delete the plaintext CSV after verifying the import.

## Build and load the Chromium extension

Build one Manifest V3 package for Chrome or Edge:

```powershell
npm.cmd run build:extension
```

Then open the browser's extension-management page, enable developer mode, and load `dist-extension` as an unpacked extension.

The extension:

- owns an authenticated encrypted local envelope in `chrome.storage.local`;
- provides the full Hush dashboard as the packaged `vault.html` extension page, backed by the same vault used for autofill;
- keeps only DEK session material and expiry metadata in in-memory `chrome.storage.session`, never the master password or plaintext vault;
- survives normal Manifest V3 service-worker suspension without prompting again;
- when locked, keeps focus UI quiet and lets an explicit inline click open trusted extension-owned unlock UI, then resumes only the same live field after a successful unlock;
- locks on manual request, configured Hush inactivity, device lock, extension reload/update, or browser-profile restart;
- receives persistent HTTPS host access at install, runs a static top-frame content script on normal HTTPS pages, excludes the hosted Hush origin, and requests no browsing-history permission;
- validates sender ID, sender URL/origin, top-frame ID, top-tab URL, a short-lived suggestion authorization, and the exact live tab URL immediately before fill;
- keeps exact hostname and port matches strongest and allows manual, labeled same-registrable-domain suggestions through `tldts` private-suffix/IDN-aware parsing;
- blocks HTTPS credentials on HTTP and refuses IDN filling by default;
- automatically presents matching accounts on focus, supports an opt-in single exact-match autofill setting, and never silently chooses among multiple or same-site accounts;
- detects normal, dynamic, React-style, login, registration, multi-step, and password-change fields, including open Shadow DOM, autocomplete token lists, form-associated controls, and passwords temporarily revealed as text;
- offers click-to-generate registration/change passwords, keeps generated, multi-step, pending-save, and Undo state DEK-encrypted with short TTLs in trusted browser-session storage, validates confirmation fields, and recognizes changed and password-only saved logins conservatively;
- optionally updates a uniquely identified exact-host login after strong success evidence, never auto-updates ambiguous or same-site matches, and shows a quiet short-lived Undo notice; otherwise the old password remains untouched until the user confirms Update;
- contains no remotely loaded code or custom updater.

The production web origin in `extension/manifest.json` must be verified before store publication. Configure the final browser-store ID as `VITE_HUSH_EXTENSION_ID` in the production web build. The extension can also bootstrap migration by opening the website with its own ID. Until the published ID is configured, use an authenticated `.hush` handoff.

## Verification

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run build:extension
npm.cmd audit
```

The automated suite covers vault creation/unlock/persistence, wrong passwords, ciphertext/nonce/metadata tampering, fresh salts/nonces, rewrap, recovery, backup restore, legacy migration, password patterns/guess estimates, secure generation, imports, transfers, strict domains/ports/IDN/HTTP, extension sender/action policy, form classification, permissions, and static remote-code/DOM-secret checks.

Hostile fixtures and the manual real-site matrix are documented in [the extension test plan](docs/EXTENSION_TEST_PLAN.md). GitHub CI builds both products, runs tests/audit, generates a CycloneDX SBOM, and uploads short-lived build artifacts. CodeQL and Dependabot configurations are included.

## Privacy and disclosure

Hush has no vault backend, analytics, advertising, tracking pixel, or remote runtime JavaScript. See [PRIVACY.md](PRIVACY.md) for data handling and [SECURITY.md](SECURITY.md) for private vulnerability reporting.

If the operating system or browser is fully compromised while Hush is unlocked, malware may read memory, keystrokes, clipboard content, or filled form values. Hush cannot defend against that environment.
