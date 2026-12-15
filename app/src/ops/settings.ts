import { db, SETTINGS_ID } from '../data/db'
import { touch } from './base'

export async function setMission(mission: string) {
  await db.settings.update(SETTINGS_ID, touch({ mission }))
}

export async function completeOnboarding() {
  await db.settings.update(SETTINGS_ID, touch({ onboarded: true }))
}
