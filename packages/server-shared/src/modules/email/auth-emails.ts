import { buildCommonTemplate } from './common-template.js';
import { appBaseUrl, PRODESK_BRANDING } from './branding.js';
import { deskButton, deskEmail, deskFacts, deskNote, deskText, escapeHtml } from './desk-template.js';

/**
 * Auth emails — verification + password reset. Ports of
 * functions/src/modules/email/templates/verification_email_template.ts (and the
 * GoTrue recovery email we're replacing). Generic Prodesk branding, no
 * unsubscribe link (transactional auth mail is not opt-out-able).
 */

export function buildVerificationEmail(data: {
  name?: string | null;
  email: string;
  verificationUrl: string;
}) {
  const subject = 'Verify your email address';
  const html = buildCommonTemplate({
    title: 'Verify your email',
    applicationUrl: appBaseUrl(),
    redirectUrl: { url: data.verificationUrl, cta: 'Verify Email &rarr;' },
    subtitle: `Hi ${data.name || data.email.split('@')[0]}`,
    body: 'Thanks for signing up. Please verify your email address by clicking the link below.',
    agencyDetails: PRODESK_BRANDING,
    unsubscribeUrl: '',
  });
  return { subject, html };
}

/**
 * One-time code email for the migrated-account password reset. Users brought
 * over from Firebase Auth have no usable password hash, so on their first login
 * we email a 6-digit code; they enter it, then set a new password.
 */
export function buildPasswordResetOtpEmail(data: {
  name?: string | null;
  email: string;
  otp: string;
}) {
  const subject = 'Your password reset code';
  const codeBlock = `
    <table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;">
      <tr><td align="center">
        <div style="display:inline-block;background:#F3F4F6;border:1px solid #E5E7EB;border-radius:12px;padding:18px 32px;font-size:32px;font-weight:700;letter-spacing:10px;color:#111827;font-family:'Helvetica Neue',Arial,sans-serif;">
          ${data.otp}
        </div>
      </td></tr>
    </table>
    <p style="margin:0;font-size:13px;color:#9CA3AF;line-height:1.5;text-align:center;">This code expires in 10 minutes. If you didn’t try to sign in, you can ignore this email.</p>`;
  const html = buildCommonTemplate({
    title: 'Create a new password',
    applicationUrl: appBaseUrl(),
    subtitle: `Hi ${data.name || data.email.split('@')[0]}`,
    // The exact security message requested for migrated accounts.
    body: 'For security purposes you will be invoked to create a new password. Enter the code below to continue.',
    moreContent: codeBlock,
    agencyDetails: PRODESK_BRANDING,
    unsubscribeUrl: '',
  });
  return { subject, html };
}

export function buildPasswordResetEmail(data: { email: string; resetUrl: string }) {
  return {
    subject: 'Reset your password',
    html: deskEmail({
      eyebrow: 'Password reset',
      title: 'Reset your password',
      preview: 'Choose a new password for your ProDesk account.',
      content: [
        deskText(
          `We got a request to reset the password for ${escapeHtml(data.email)}. This link works once and expires soon.`,
        ),
        deskButton('Choose a new password', escapeHtml(data.resetUrl)),
        `<p style="margin:0 0 20px;font-size:13px;line-height:20px;color:#4b4f4f;word-break:break-all;">Or paste this link: ${escapeHtml(data.resetUrl)}</p>`,
        deskNote('Didn’t ask for this? Ignore this email — your password stays the same.'),
      ].join(''),
    }),
  };
}

/** The 6-digit code that confirms a new account's address. */
export function buildEmailCodeEmail(data: { code: string }) {
  const spaced = `${data.code.slice(0, 3)} ${data.code.slice(3)}`;
  return {
    subject: 'Your ProDesk code',
    html: deskEmail({
      eyebrow: 'Verify your email',
      title: 'Your ProDesk code',
      preview: `${spaced} — it expires in 10 minutes.`,
      content: [
        deskText('Enter this code to finish creating your account. It expires in 10 minutes.'),
        `<div style="margin:0 0 28px;background:#f5f6f6;border-radius:12px;padding:22px 12px;text-align:center;font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;color:#0a0a0a;">${spaced}</div>`,
        deskNote('Didn’t try to sign up? You can ignore this email — no account will be created.'),
      ].join(''),
    }),
  };
}

/** Sent once the first brand exists: the account is ready to use. */
export function buildDeskReadyEmail(data: {
  firstName?: string | null;
  brandName: string;
  deskUrl: string;
}) {
  const name = data.firstName?.trim();
  const steps = [
    'Turn on an app — Addey for links &amp; QR codes, SigKitt for email signatures.',
    'Invite your team so everyone works from the same brand.',
    'Ask the Strategist anything about your business — it always asks before spending money.',
  ];
  return {
    subject: 'Your desk is ready',
    html: deskEmail({
      eyebrow: 'Welcome to ProDesk',
      title: name ? `Your desk is ready, ${escapeHtml(name)}.` : 'Your desk is ready.',
      preview: 'Here’s how to get going in five minutes.',
      content: [
        deskText(`${escapeHtml(data.brandName)} is set up. Here’s how to get going in five minutes:`),
        `<table cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 20px;">${steps
          .map(
            (step, i) =>
              `<tr><td valign="top" style="padding:0 12px 14px 0;"><span style="display:inline-block;width:24px;height:24px;border-radius:12px;background:#f0f1f1;text-align:center;font-size:12px;line-height:24px;font-weight:600;color:#0a0a0a;">${i + 1}</span></td><td style="padding:0 0 14px;font-size:15px;line-height:24px;color:#4b4f4f;">${step}</td></tr>`,
          )
          .join('')}</table>`,
        deskButton('Open ProDesk', data.deskUrl),
        deskNote('Building is free. You only pay for what you switch on.'),
      ].join(''),
    }),
  };
}

/** Sent to the owner when password sign-in is paused after 5 wrong tries. */
export function buildSignInPausedEmail(data: { resetUrl: string }) {
  return {
    subject: 'Someone tried to sign in to your ProDesk account',
    html: deskEmail({
      eyebrow: 'Account security',
      title: 'Someone tried to sign in',
      preview: 'We paused sign-in for 15 minutes.',
      content: [
        deskText(
          'There were 5 wrong password tries on your account, so we paused password sign-in for 15 minutes. If it was you, you can wait or choose a new password now.',
        ),
        deskButton('Reset password', data.resetUrl),
        deskNote('If it wasn’t you, your account is still safe — nobody got in.'),
      ].join(''),
    }),
  };
}

export const TEAM_INVITE_DAYS = 7;

/** Sent to someone asked to join a brand's team. */
export function buildTeamInviteEmail(data: {
  brandName: string;
  /** Null when we don't know their name. */
  inviterName: string | null;
  inviterEmail: string | null;
  /** "Admin", "Member", … */
  role: string;
  /** "Addey", "SigKitt", … as the invited person will have them. */
  apps: string[];
  acceptUrl: string;
  unsubscribeUrl: string;
}) {
  const inviter = data.inviterName ?? data.inviterEmail;
  const who = inviter ? escapeHtml(inviter) : 'Someone';
  const brand = escapeHtml(data.brandName);
  return {
    // Subjects are plain text: no escaping, and no line breaks to smuggle headers in.
    subject: `${inviter ?? 'Someone'} invited you to ${data.brandName}`.replace(/\s+/g, ' '),
    html: deskEmail({
      eyebrow: 'Team invite',
      title: `${who} invited you to ${brand}`,
      preview: `Join ${brand} on ProDesk.`,
      reason: `You’re receiving this because ${who} entered your email address. <a href="${escapeHtml(data.unsubscribeUrl)}" style="color:#4b4f4f;">Stop these emails</a>`,
      content: [
        deskText(`You’ll work on ${brand} in ProDesk with your own login.`),
        deskFacts([
          ['Workspace', brand],
          ['Your role', escapeHtml(data.role)],
          ...(data.apps.length ? ([['Apps', escapeHtml(data.apps.join(', '))]] as [string, string][]) : []),
          ...(inviter ? ([['Invited by', who]] as [string, string][]) : []),
        ]),
        deskButton('Accept invite', escapeHtml(data.acceptUrl)),
        deskNote(`This invite lasts ${TEAM_INVITE_DAYS} days. Not expecting it? You can ignore this email.`),
      ].join(''),
    }),
  };
}
