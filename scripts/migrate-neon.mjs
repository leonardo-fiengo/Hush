import { readFile } from 'node:fs/promises'
import { neon } from '@neondatabase/serverless'

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL to the Neon connection string before running this migration.')
  process.exitCode = 1
} else {
  try {
    const ddl = await readFile(new URL('../db/cloud-vaults.sql', import.meta.url), 'utf8')
    await neon(process.env.DATABASE_URL).query(ddl)
    console.log('Neon vault sync schema is ready.')
  } catch {
    console.error('Could not apply the Neon vault sync schema. Check the connection and permissions.')
    process.exitCode = 1
  }
}
