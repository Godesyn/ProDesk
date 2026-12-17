/** Sending Addey's emails to the people a brand has chosen. */
import { eq } from 'drizzle-orm';
import type { DB } from '../../db/index.js';
import { brands } from '../../db/schema.js';
import { DEFAULT_TIME_ZONE } from '../desk/time-zone.js';
import type { AppEmail, EmailBrand } from '../email/app-email.js';
import { sendEmail } from '../email/mailer.js';
import { alertRecipients, getLinkSettings, type LinkSettings } from './settings.js';

type EmailSwitch = { [K in keyof LinkSettings]: K extends `email${string}` ? K : never }[keyof LinkSettings];

/**
 * Email a brand about Addey, if they want this kind (`setting` null = always).
 * Never throws: whatever it is about has already happened.
 */
export async function sendAddeyEmail(
  db: DB,
  brandId: string,
  setting: Exclude<EmailSwitch, 'emailEditors'> | null,
  build: (brand: EmailBrand) => AppEmail,
): Promise<void> {
  try {
    const settings = await getLinkSettings(db, brandId);
    if (setting && !settings[setting]) return;
    const [[brand], to] = await Promise.all([
      db.select({ name: brands.businessName, timeZone: brands.timeZone }).from(brands).where(eq(brands.id, brandId)).limit(1),
      alertRecipients(db, brandId, settings),
    ]);
    if (!brand) return;
    const email = build({ name: brand.name, timeZone: brand.timeZone ?? DEFAULT_TIME_ZONE });
    await Promise.all(to.map((address) => sendEmail({ to: address, ...email })));
  } catch (err) {
    console.error('[addey] email not sent', brandId, err);
  }
}
