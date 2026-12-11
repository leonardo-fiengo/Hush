export const SECRET_TYPES = {
  password: { label: 'Password', plural: 'Passwords', owner: 'Username or email', placeholder: 'Add or generate a password' },
  'api-key': { label: 'API key', plural: 'API keys', owner: 'Project or environment', placeholder: 'Paste the API key or token' },
  passcode: { label: 'Code', plural: 'Codes', owner: 'Account or location', placeholder: 'Enter a PIN, access code, or backup code' },
  secret: { label: 'Private value', plural: 'Private values', owner: 'Used for', placeholder: 'Enter a sensitive number or value' },
}

export function isPasswordEntry(entry) {
  return entry?.type == null || entry.type === 'password'
}

export function secretType(entry) {
  return Object.hasOwn(SECRET_TYPES, entry?.type) ? entry.type : isPasswordEntry(entry) ? 'password' : 'secret'
}
