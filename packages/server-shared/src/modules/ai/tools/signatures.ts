/**
 * SigKitt (email signatures) tools: people and their departments, designs,
 * campaigns, install steps and click numbers.
 *
 * Each entry colocates the tool's model-facing definition (`def`) with its
 * server-side implementation (`run`). Read tools return data; action tools only
 * record a PendingAction the user confirms client-side, where it runs through the
 * same `sigkitt.*` procedures as the SigKitt app, with the same checks.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { brands, signatureMembers, staff, users } from '../../../db/schema.js';
import { assertRateLimits, DAY, HOUR } from '../../../lib/rate-limit.js';
import { departmentFor, departmentsOf, type Department } from '../../../routers/sigkitt/access.js';
import { inDepartment } from '../../../routers/sigkitt/departments.js';
import { factsFor } from '../../../routers/sigkitt/strategist.js';
import { appRole } from '../../desk/roles.js';
import { campaignsWithBanners } from '../../signatures/banners.js';
import { campaignState, campaignToShow } from '../../signatures/campaign-state.js';
import { emailProblem } from '../../signatures/checks.js';
import { BLANK, departmentContent, SOCIAL_KEYS } from '../../signatures/content.js';
import { installStatus, type InstallStatus } from '../../signatures/install-status.js';
import { signatureEventTotals, signatureEventsByMember } from '../../signatures/queries.js';
import { seatTerms } from '../../signatures/seats.js';
import { getSigkittSettings } from '../../signatures/settings.js';
import { BRIEF_MAX, designOptions } from '../../signatures/strategist.js';
import { obj, CREATE_ANYWAY_PROP, findSimilarByName, similarExistsResult } from './helpers.js';
import type { ActionBilling, ToolEntry, ToolModuleCtx } from './types.js';

type Role = 'Admin' | 'Editor' | 'Own';

/** The words the model reads for where someone is with their signature. */
const STATUS_WORDS: Record<InstallStatus, string> = {
  waiting: 'waiting for a card (their seat starts once the owner adds one)',
  'not-installed': 'not installed yet, steps not emailed',
  invited: 'steps emailed, not installed yet',
  'old-design': 'installed, but the design changed since, so they need to copy it again',
  installed: 'installed',
};

/** What may be filled in for someone else, as `sigkitt.people.update` takes it. */
const PERSON_FIELDS = ['fullName', 'jobTitle', 'department', 'phone', 'mobile', 'linkedin'] as const;
const PERSON_LABELS: Record<(typeof PERSON_FIELDS)[number], string> = {
  fullName: 'Full name',
  jobTitle: 'Job title',
  department: 'Team on the signature',
  phone: 'Phone',
  mobile: 'Mobile',
  linkedin: 'LinkedIn',
};
const PERSON_PROPS = {
  fullName: { type: 'string', description: 'Full name, the first line of the signature.' },
  jobTitle: { type: 'string', description: 'Job title.' },
  department: { type: 'string', description: 'Team name printed on the signature (text only; to put someone in a SigKitt department use departmentId).' },
  phone: { type: 'string', description: 'Phone number.' },
  mobile: { type: 'string', description: 'Mobile number.' },
  linkedin: { type: 'string', description: 'LinkedIn profile URL.' },
};
/** What an imported row may carry, as `sigkitt.people.add` takes it. */
const IMPORT_FIELDS = ['fullName', 'jobTitle', 'department', 'phone', 'mobile', ...SOCIAL_KEYS] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const money = (amount: number, currency: string) => `$${amount % 1 ? amount.toFixed(2) : amount} ${currency}`;

export function signatureTools(ctx: ToolModuleCtx): ToolEntry[] {
  const { db, brandId, userId, pendingActions } = ctx;

  let brandRow: Promise<typeof brands.$inferSelect | undefined> | undefined;
  const brand = () => (brandRow ??= db.select().from(brands).where(eq(brands.id, brandId)).limit(1).then((r) => r[0]));
  let departmentList: Promise<Department[]> | undefined;
  const departments = () =>
    (departmentList ??= brand().then((b) => {
      if (!b) throw new Error('Brand not found');
      return departmentsOf(db, b);
    }));

  /** What the person chatting may do in this brand's SigKitt, worked out like `openSigkitt` does. */
  async function roleOf(): Promise<Role | null> {
    const b = await brand();
    if (!b || !userId) return null;
    if (b.ownerId === userId) return 'Admin';
    const [[member], [user]] = await Promise.all([
      db
        .select({ permissions: staff.permissions })
        .from(staff)
        .where(and(eq(staff.brandId, brandId), eq(staff.userId, userId), eq(staff.status, 'active')))
        .limit(1),
      db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1),
    ]);
    const granted = member ? appRole('sigkitt', { isOwner: false, permissions: member.permissions ?? [] }) : null;
    if (granted === 'Admin' || granted === 'Editor') return granted;
    if (!user) return null;
    const [me] = await db
      .select({ id: signatureMembers.id })
      .from(signatureMembers)
      .where(and(eq(signatureMembers.brandId, brandId), eq(sql`lower(${signatureMembers.email})`, user.email.toLowerCase())))
      .limit(1);
    return me ? 'Own' : null;
  }

  /** Null when they may go ahead, otherwise the reason to give them. */
  async function refusal(need: 'Editor' | 'Admin', what: string): Promise<string | null> {
    const [role, settings] = await Promise.all([roleOf(), getSigkittSettings(db, brandId)]);
    if (settings.removedAt) return 'SigKitt has been removed from this brand. The owner can add it back from SigKitt.';
    if (!role) return 'This person has no access to SigKitt in this brand.';
    if (role === 'Own') return `Only owners and admins can ${what}. They can still change their own signature in SigKitt (My signature, or Generate with AI for just their own).`;
    if (need === 'Admin' && role !== 'Admin') return `Only the owner or an admin can ${what}, because each new person adds to the bill.`;
    if (!settings.strategistCanChange) return 'In this brand the Strategist may only suggest SigKitt changes. An admin can switch "Strategist can make changes" on in SigKitt settings.';
    return null;
  }

  async function pickDepartment(id: unknown): Promise<Department | { error: string }> {
    const list = await departments();
    if (id === undefined || id === null || String(id).trim() === '') return list[0]!;
    const found = list.find((d) => d.id === String(id).trim());
    return found ?? { error: `That department isn't in this brand. Departments: ${list.map((d) => `${d.name} (${d.id})`).join(', ')}.` };
  }

  return [
    {
      def: {
        name: 'list_signature_members',
        description: [
          "List the people in THIS brand's SigKitt (email signatures app) — one person is one paid seat, whichever department they're in. Not the same as list_staff (ProDesk access). Takes no arguments. Capped at 200, alphabetical.",
          'Returns { count, seatsInUse, waitingForCard, people } where people is an array of:',
          '- id: pass it as memberId to update_signature_member or in memberIds to send_signature_steps.',
          '- fullName, jobTitle, email.',
          '- department / departmentId: their SigKitt department (each department has its own signature design).',
          '- status: where they are with installing their signature (e.g. "steps emailed, not installed yet", "installed", "needs to copy it again").',
          '- installedIn: the email app they installed it in, when known.',
        ].join('\n'),
        input_schema: obj({}),
      },
      run: async () => {
        const [list, people] = await Promise.all([
          departments(),
          db.select().from(signatureMembers).where(eq(signatureMembers.brandId, brandId)).orderBy(asc(signatureMembers.fullName)).limit(200),
        ]);
        return {
          count: people.length,
          seatsInUse: people.filter((p) => p.isActive).length,
          waitingForCard: people.filter((p) => !p.isActive && !p.pausedAt).length,
          people: people.map((p) => {
            const department = departmentFor(list, p.departmentId);
            return {
              id: p.id,
              fullName: p.fullName,
              jobTitle: p.jobTitle,
              email: p.email,
              department: department.name,
              departmentId: department.id,
              status: STATUS_WORDS[installStatus(p, department.designChangedAt)],
              installedIn: p.installedApp,
            };
          }),
        };
      },
    },
    {
      def: {
        name: 'get_signature_settings',
        description: [
          "Get THIS brand's SigKitt departments (each has its own signature design) and its settings. Takes no arguments. Read it before proposing a design or adding people, to know the department ids.",
          'Returns { yourRole, departments, settings }:',
          '- yourRole: what the person chatting may do in SigKitt — "Admin" (everything, incl. adding paid seats), "Editor" (designs, campaigns, details, no new seats), "Own" (only their own signature, which they change in SigKitt itself), or null.',
          '- departments: [{ id, name, isMain, people, installed, template, primaryColor, fontFamily, hasLogo }].',
          '- settings: { disclaimerOn, installReminders, strategistCanChange, removed } — when strategistCanChange is false you may only suggest, not propose changes.',
        ].join('\n'),
        input_schema: obj({}),
      },
      run: async () => {
        const [role, settings, list, people] = await Promise.all([
          roleOf(),
          getSigkittSettings(db, brandId),
          departments(),
          db
            .select({ departmentId: signatureMembers.departmentId, installedAt: signatureMembers.installedAt, isActive: signatureMembers.isActive })
            .from(signatureMembers)
            .where(eq(signatureMembers.brandId, brandId)),
        ]);
        return {
          yourRole: role,
          departments: list.map((d) => {
            const own = people.filter((p) => departmentFor(list, p.departmentId).id === d.id);
            const look = departmentContent(d.look);
            return {
              id: d.id,
              name: d.name,
              isMain: d.isDefault,
              people: own.length,
              installed: own.filter((p) => p.isActive && p.installedAt).length,
              template: look.template ?? d.look.defaultTemplate,
              primaryColor: look.primaryColor,
              fontFamily: look.fontFamily,
              hasLogo: !!look.logoUrl,
            };
          }),
          settings: {
            disclaimerOn: settings.disclaimerOn,
            installReminders: settings.installReminders,
            strategistCanChange: settings.strategistCanChange,
            removed: !!settings.removedAt,
          },
        };
      },
    },
    {
      def: {
        name: 'get_signature_analytics',
        description: [
          "Get THIS brand's email-signature engagement analytics — clicks tracked on links inside people's signatures (social icons, banners, website, email, phone). Takes no arguments.",
          'Returns an object:',
          '- total: INTEGER total tracked events (all time).',
          '- byType: array of { eventType, count } — eventType is one of "banner_click", "cta_click", "social_click", "email_click", "phone_click", "website_click", "verdiict_review_click", "verdiict_reviews_click".',
          "- byMember: array (top 10, most-clicked first) of { memberId, memberName, total } — whose signatures drive the most engagement.",
        ].join('\n'),
        input_schema: obj({}),
      },
      run: async () => {
        const [totals, byMember] = await Promise.all([signatureEventTotals(db, { brandId }), signatureEventsByMember(db, { brandId, limit: 10 })]);
        return { total: totals.total, byType: totals.byType, byMember };
      },
    },
    {
      def: {
        name: 'list_signature_campaigns',
        description: [
          "List THIS brand's SIGNATURE campaigns — a banner under the team's emails that switches on and off by date. NOTE: different from LINK campaigns (list_link_campaigns), which are short links whose destination changes by date. If the user says \"campaign\" and it is unclear which they mean, ASK before acting. Takes no arguments. Capped at 50, newest first.",
          'Returns { count, campaigns } where each campaign has:',
          '- id, name, linkUrl (where the banner goes).',
          '- state: "draft", "off", "scheduled", "live", "needs-banner" (on, but no banner image yet) or "ended".',
          '- startsAt / endsAt: ISO timestamps (null = no bound).',
          '- shownTo: department names, or "everyone".',
          '- banners: how many banner images it has (they are uploaded in SigKitt; this chat cannot add images).',
        ].join('\n'),
        input_schema: obj({}),
      },
      run: async () => {
        const now = new Date();
        const [campaigns, list] = await Promise.all([campaignsWithBanners(db, brandId, { endedToo: true, now }), departments()]);
        return {
          count: Math.min(campaigns.length, 50),
          campaigns: campaigns.slice(0, 50).map((c) => ({
            id: c.id,
            name: c.name,
            linkUrl: c.linkUrl,
            state: campaignState(c, c.banners.length, now),
            startsAt: c.startsAt,
            endsAt: c.endsAt,
            shownTo: c.departmentIds ? list.filter((d) => c.departmentIds!.includes(d.id)).map((d) => d.name) : 'everyone',
            banners: c.banners.length,
          })),
        };
      },
    },
    {
      def: {
        name: 'add_signature_members',
        description: [
          "Propose adding people to SigKitt (one or MANY in one action — use it for CSV imports too: map the columns, then pass every row in ONE call). Each new person gets an email with the steps to install their signature. Someone already in SigKitt is moved to the department instead (no new seat). This surfaces a confirm card; nothing happens until the USER confirms.",
          'THIS IS A PAID ACTION: every NEW person is one seat, billed monthly to the brand owner. The tool returns the exact cost; state it plainly in your reply, using the pricing-disclosure pattern from your instructions. Never present adding people as free. Only the owner or an admin may add new people.',
          'Validation, or the call returns { error }: 1–200 people; each needs a valid email (their steps go there). Read get_signature_settings for department ids; omit departmentId for the main one.',
          'Returns { status: "awaiting_confirmation", billing }.',
        ].join('\n'),
        input_schema: obj(
          {
            departmentId: { type: 'string', description: 'The SigKitt department they join (from get_signature_settings). Omit for the main department.' },
            members: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  email: { type: 'string', description: 'Their work email. Required: the install steps go there.' },
                  ...PERSON_PROPS,
                },
                required: ['email'],
                additionalProperties: false,
              },
              description: 'The people to add (1–200). Give every field you know; omit unknown fields rather than inventing values.',
            },
          },
          ['members'],
        ),
      },
      run: async (input: Record<string, unknown>, toolUseId: string) => {
        const refused = await refusal('Editor', 'add people to SigKitt');
        if (refused) return { error: refused };
        const department = await pickDepartment(input.departmentId);
        if ('error' in department) return department;
        const raw = Array.isArray(input.members) ? input.members : [];
        if (!raw.length) return { error: 'Give at least one person to add.' };
        if (raw.length > 200) return { error: 'Add up to 200 people at a time.' };

        const emails: string[] = [];
        const details: Record<string, string>[] = [];
        for (const [i, row] of raw.entries()) {
          if (!row || typeof row !== 'object') return { error: `Person ${i + 1} must be an object.` };
          const r = row as Record<string, unknown>;
          const email = String(r.email ?? '').trim().toLowerCase();
          const problem = emailProblem(email);
          if (problem) return { error: `Person ${i + 1}: ${problem}` };
          if (emails.includes(email)) continue;
          emails.push(email);
          const own: Record<string, string> = { email };
          for (const key of IMPORT_FIELDS) {
            const v = r[key];
            if (typeof v === 'string' && v.trim()) own[key] = v.trim().slice(0, 300);
          }
          details.push(own);
        }

        const [known, list] = await Promise.all([
          db
            .select({ email: sql<string>`lower(${signatureMembers.email})`, departmentId: signatureMembers.departmentId })
            .from(signatureMembers)
            .where(and(eq(signatureMembers.brandId, brandId), inArray(sql`lower(${signatureMembers.email})`, emails))),
          departments(),
        ]);
        const here = known.filter((k) => departmentFor(list, k.departmentId).id === department.id).map((k) => k.email);
        const moving = known.filter((k) => !here.includes(k.email)).map((k) => k.email);
        const fresh = emails.filter((e) => !known.some((k) => k.email === e));
        if (!fresh.length && !moving.length) return { error: `${plural(here.length, 'person is', 'people are')} already in ${department.name}. Nothing to add.` };
        if (fresh.length) {
          const needsAdmin = await refusal('Admin', 'add new people');
          if (needsAdmin) return { error: needsAdmin };
        }

        const terms = await seatTerms(db, (await brand())!.ownerId);
        const monthlyDelta = terms.each === null ? null : terms.each * fresh.length;
        const parts: string[] = [];
        if (fresh.length) {
          parts.push(
            terms.each === 0
              ? `Adds ${plural(fresh.length, 'person', 'people')} to ${department.name} at no extra cost.`
              : `Adds ${plural(fresh.length, 'seat', 'seats')} to ${department.name}${
                  monthlyDelta === null ? '' : fresh.length === 1 ? ` (${money(monthlyDelta, terms.currency)} a month)` : ` (${money(monthlyDelta, terms.currency)} a month, ${money(terms.each!, terms.currency)} each)`
                }.`,
          );
          parts.push(terms.needsCard ? 'There is no card yet, so they wait until the owner adds one in SigKitt billing; then their steps are emailed.' : 'Each gets an email with their install steps.');
        }
        if (moving.length) parts.push(`${plural(moving.length, 'person moves', 'people move')} here from another department (no new seat).`);
        if (here.length) parts.push(`${plural(here.length, 'is', 'are')} already here and skipped.`);
        const billing: ActionBilling = {
          summary: parts.join(' '),
          monthlyDelta,
          currency: terms.currency,
          cardBrand: null,
          cardLast4: null,
          requiresCheckout: false,
        };
        const going = [...fresh, ...moving];
        pendingActions.push({
          kind: 'add_signature_members',
          toolUseId,
          payload: {
            departmentId: department.id,
            departmentName: department.name,
            emails: going,
            details: details.filter((d) => fresh.includes(d.email!)),
            agreedSeats: fresh.length,
            members: details.filter((d) => going.includes(d.email!)).map((d) => ({ fullName: d.fullName ?? d.email, jobTitle: d.jobTitle, email: d.email })),
            billing,
          },
        });
        return { status: 'awaiting_confirmation', billing, note: 'Confirm card shown. Nothing happens until the user confirms. State the cost plainly in your reply.' };
      },
    },
    {
      def: {
        name: 'update_signature_member',
        description: [
          "Propose filling in or correcting someone's details in SigKitt (name, job title, phone, mobile, LinkedIn, the team name printed on the signature). This surfaces a confirm card; nothing changes until the USER confirms. Use list_signature_members for the memberId and give ONLY the fields to change; an empty string clears an optional field. Free.",
          'Their email cannot be changed here (it is where their steps go). After a change, people who already installed their signature have to copy it again — offer send_signature_steps.',
          'Returns { status: "awaiting_confirmation" } or { error }.',
        ].join('\n'),
        input_schema: obj({ memberId: { type: 'string', description: "The person's id from list_signature_members." }, ...PERSON_PROPS }, ['memberId']),
      },
      run: async (input: Record<string, unknown>, toolUseId: string) => {
        const refused = await refusal('Editor', "change other people's details");
        if (refused) return { error: refused };
        const memberId = String(input.memberId ?? '');
        const [m] = await db
          .select({ id: signatureMembers.id, fullName: signatureMembers.fullName })
          .from(signatureMembers)
          .where(and(eq(signatureMembers.brandId, brandId), sql`${signatureMembers.id}::text = ${memberId}`))
          .limit(1);
        if (!m) return { error: "That person isn't in this brand's SigKitt." };
        const data: Record<string, string> = {};
        const changes: Record<string, string> = {};
        for (const f of PERSON_FIELDS) {
          const v = input[f];
          if (v === undefined || v === null) continue;
          if (typeof v !== 'string') return { error: `${f} must be text.` };
          const t = v.trim();
          if (f === 'fullName' && !t) return { error: 'They need a name, it is the first line.' };
          data[f] = t;
          changes[PERSON_LABELS[f]] = t || '— cleared —';
        }
        if (!Object.keys(data).length) return { error: 'Give at least one detail to change.' };
        pendingActions.push({ kind: 'update_signature_member', toolUseId, payload: { memberId, memberName: m.fullName, ...data, data, changes } });
        return { status: 'awaiting_confirmation', note: 'Confirm card shown. Nothing changes until the user confirms.' };
      },
    },
    {
      def: {
        name: 'design_signature_options',
        description: [
          "Design THREE signature options for a SigKitt department from a short brief (who it's for, an occasion, a look or a goal), using the brand's own colours, logo, people and live campaigns. Shows a card with the three designs; the user picks one and applies it to the department (with Undo). Use it whenever someone wants a new or different signature design, colours, template, festive look, a button, and so on. Free.",
          'If the brief is too vague it returns { status: "needs_more", question, answers } — ask the user that question (offer the answers) and call again with a fuller brief.',
          'Only owners, admins and editors may change a department\'s design. Returns { status: "awaiting_choice", options } or { error }.',
        ].join('\n'),
        input_schema: obj(
          {
            brief: { type: 'string', description: `The user's idea in their words, max ${BRIEF_MAX} characters, e.g. "Christmas bookings for the kitchen team, festive but simple".` },
            departmentId: { type: 'string', description: 'The department it is for (from get_signature_settings). Omit for the main department.' },
            withCampaign: { type: 'boolean', description: 'Let designs show the live campaign banner. Default true.' },
          },
          ['brief'],
        ),
      },
      run: async (input: Record<string, unknown>, toolUseId: string) => {
        const refused = await refusal('Editor', "change a department's signature design");
        if (refused) return { error: refused };
        const brief = String(input.brief ?? '').trim().slice(0, BRIEF_MAX);
        if (brief.length < 4) return { status: 'needs_more', question: 'Who is it for, and is it for an occasion?', answers: ['A hiring post for everyone', 'Simple, no photo', 'Gift cards for Christmas'] };
        const department = await pickDepartment(input.departmentId);
        if ('error' in department) return department;
        const b = (await brand())!;
        try {
          await assertRateLimits(
            [
              { key: `sigkitt:design:${userId}`, limit: 30, windowMs: HOUR },
              { key: `sigkitt:design:brand:${brandId}`, limit: 150, windowMs: DAY },
            ],
            'That is a lot of designs in a short time. Try again in a little while.',
          );
        } catch (e) {
          return { error: e instanceof Error ? e.message : 'Too many designs for now. Try again later.' };
        }

        const now = new Date();
        const [facts, people, campaigns] = await Promise.all([
          factsFor(db, b, department, null, input.withCampaign !== false),
          db
            .select()
            .from(signatureMembers)
            .where(and(inDepartment(brandId, department), eq(signatureMembers.isActive, true)))
            .orderBy(sql`${signatureMembers.photoUrl} is null`, asc(signatureMembers.createdAt)),
          campaignsWithBanners(db, brandId, { endedToo: false, now }),
        ]);
        let answer: Awaited<ReturnType<typeof designOptions>>;
        try {
          answer = await designOptions({ db, brandId, userId: userId ?? b.ownerId }, facts, brief);
        } catch (err) {
          console.error('[ai] signature designs failed', err);
          return { error: 'Could not design options just now. Nothing changed; try again in a moment.' };
        }
        if (answer.kind === 'question') return { status: 'needs_more', question: answer.question, answers: answer.answers };

        // Drawn on someone real from the department, as SigKitt's own screen does.
        const sample = people[0];
        const person = sample
          ? { fullName: sample.fullName, jobTitle: sample.jobTitle ?? '', email: sample.email ?? '', phone: sample.phone ?? '', photoUrl: sample.photoUrl ?? '', showPhoto: !!sample.photoUrl }
          : { fullName: 'Your name', jobTitle: 'Your job title', photoUrl: '', showPhoto: false };
        const live = campaignToShow(campaigns, department.id, null, now);
        const base = { ...BLANK, ...departmentContent(department.look), ...person };
        const options = answer.options.map((o) => {
          const drawn: Record<string, unknown> = { ...base, ...o.design, ...(!person.photoUrl && { showPhoto: false }) };
          const banner = live?.banners[0];
          if (drawn.campaignBanner && banner) Object.assign(drawn, { showBanner: true, bannerUrl: banner.imageUrl, bannerLinkUrl: banner.linkUrl ?? live!.linkUrl ?? '' });
          return { title: o.title, why: o.why, design: o.design, preview: drawn };
        });
        const installed = people.filter((p) => p.installedAt).length;
        pendingActions.push({
          kind: 'apply_signature_design',
          toolUseId,
          payload: { departmentId: department.id, departmentName: department.name, people: people.length, installed, brief, options },
        });
        return {
          status: 'awaiting_choice',
          department: department.name,
          people: people.length,
          options: options.map(({ title, why }) => ({ title, why })),
          note: `A card with the three designs is shown. Nothing changes until the user applies one.${installed ? ` ${plural(installed, 'person has', 'people have')} it installed and will need to copy it again; the card offers to email them the steps.` : ''}`,
        };
      },
    },
    {
      def: {
        name: 'create_signature_campaign',
        description: [
          "Propose creating a SIGNATURE campaign — a banner under the team's emails, with a link and optional dates. NOTE: different from a LINK campaign (create_link_campaign); if \"campaign\" is ambiguous, ASK first. This surfaces a confirm card; it is saved as a DRAFT when the user confirms, because a campaign needs its banner image, which is uploaded in SigKitt before it goes live. Free.",
          'DUPLICATE GUARD: if a SIMILAR signature campaign exists it returns { status: "similar_exists", similar } instead — tell the user and ask; only then re-call with createAnyway: true.',
          'Validation, or { error }: name 1–80 chars; linkUrl a valid http(s) URL; startsAt/endsAt ISO dates with endsAt after startsAt; departmentIds from get_signature_settings (omit for everyone).',
        ].join('\n'),
        input_schema: obj(
          {
            name: { type: 'string', description: 'Campaign name (1–80 characters), e.g. "Christmas bookings".' },
            linkUrl: { type: 'string', description: 'Where the banner goes when clicked (http or https URL).' },
            startsAt: { type: 'string', description: 'Optional ISO date it starts showing (e.g. "2026-12-05").' },
            endsAt: { type: 'string', description: 'Optional ISO date it stops showing.' },
            departmentIds: { type: 'array', items: { type: 'string' }, description: 'Only show it in these departments. Omit for everyone.' },
            rotationMode: { type: 'string', enum: ['sequential', 'random'], description: 'How several banners take turns, by the day. Default sequential.' },
            ...CREATE_ANYWAY_PROP,
          },
          ['name'],
        ),
      },
      run: async (input: Record<string, unknown>, toolUseId: string) => {
        const refused = await refusal('Editor', 'make SigKitt campaigns');
        if (refused) return { error: refused };
        const name = String(input.name ?? '').trim();
        if (!name) return { error: 'A campaign name is required.' };
        if (name.length > 80) return { error: 'The campaign name must be 80 characters or fewer.' };
        if (input.createAnyway !== true) {
          const campaigns = await campaignsWithBanners(db, brandId, { endedToo: true });
          const similar = findSimilarByName(name, campaigns.map((c) => ({ id: c.id, name: c.name })));
          if (similar.length) return similarExistsResult('signature campaign', similar, 'To reuse one instead, point the user to it in SigKitt → Campaigns.');
        }
        const payload: Record<string, unknown> = { name, rotationMode: input.rotationMode === 'random' ? 'random' : 'sequential' };
        const changes: Record<string, string> = { Name: name };
        const link = String(input.linkUrl ?? '').trim();
        if (link) {
          let url: URL;
          try {
            url = new URL(link);
          } catch {
            return { error: 'linkUrl is not a valid URL.' };
          }
          if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: 'linkUrl must start with http:// or https://.' };
          payload.linkUrl = url.toString();
          changes['Banner link'] = url.toString();
        }
        const parse = (v: unknown, label: string): Date | { error: string } | null => {
          if (v === undefined || v === null || String(v).trim() === '') return null;
          const d = new Date(String(v));
          return Number.isNaN(d.getTime()) ? { error: `${label} is not a valid date.` } : d;
        };
        const startsAt = parse(input.startsAt, 'startsAt');
        if (startsAt && 'error' in startsAt) return startsAt;
        const endsAt = parse(input.endsAt, 'endsAt');
        if (endsAt && 'error' in endsAt) return endsAt;
        if (startsAt && endsAt && endsAt <= startsAt) return { error: 'endsAt must be after startsAt.' };
        if (endsAt && endsAt <= new Date()) return { error: 'The end date has already passed.' };
        // Plain days: the card's date fields show and edit them as they are.
        if (startsAt) payload.startsAt = changes.Starts = startsAt.toISOString().slice(0, 10);
        if (endsAt) payload.endsAt = changes.Ends = endsAt.toISOString().slice(0, 10);
        if (Array.isArray(input.departmentIds) && input.departmentIds.length) {
          const list = await departments();
          const wanted = (input.departmentIds as unknown[]).map(String);
          const picked = list.filter((d) => wanted.includes(d.id));
          if (picked.length !== new Set(wanted).size) return { error: `Unknown department. Departments: ${list.map((d) => `${d.name} (${d.id})`).join(', ')}.` };
          payload.departmentIds = picked.map((d) => d.id);
          changes['Shown to'] = picked.map((d) => d.name).join(', ');
        } else {
          changes['Shown to'] = 'Everyone';
        }
        pendingActions.push({ kind: 'create_signature_campaign', toolUseId, payload: { ...payload, changes } });
        return { status: 'awaiting_confirmation', note: 'Confirm card shown. It is saved as a draft; remind the user to add the banner image in SigKitt → Campaigns, then switch it on.' };
      },
    },
    {
      def: {
        name: 'send_signature_steps',
        description: [
          "Propose emailing people their SigKitt install steps: the first steps for those who haven't installed, or \"copy it again\" for those whose design changed since they installed. Use it to nudge installs or after a design change. This surfaces a confirm card; nothing is sent until the USER confirms. Free.",
          'Omit memberIds to send to everyone who still needs to (not installed, or needs to copy again). Returns { status: "awaiting_confirmation", count } or { error }.',
        ].join('\n'),
        input_schema: obj({ memberIds: { type: 'array', items: { type: 'string' }, description: 'Only these people (ids from list_signature_members).' } }),
      },
      run: async (input: Record<string, unknown>, toolUseId: string) => {
        const refused = await refusal('Editor', 'email install steps to other people');
        if (refused) return { error: refused };
        const [list, everyone] = await Promise.all([departments(), db.select().from(signatureMembers).where(eq(signatureMembers.brandId, brandId))]);
        // Someone waiting for a card has no signature to install yet.
        const people = everyone.filter((p) => p.isActive);
        if (!people.length) {
          return { error: everyone.length ? 'Nobody’s seat has started yet: they are waiting for the owner to add a card in SigKitt billing. Their steps go out by themselves then.' : 'There is nobody in SigKitt yet.' };
        }
        const asked = Array.isArray(input.memberIds) ? (input.memberIds as unknown[]).map(String) : null;
        const chosen = people.filter((p) =>
          asked ? asked.includes(p.id) : installStatus(p, departmentFor(list, p.departmentId).designChangedAt) !== 'installed',
        );
        const withEmail = chosen.filter((p) => p.email);
        if (!withEmail.length) {
          return { error: asked ? 'None of those people are active in SigKitt with an email address.' : 'Everyone has installed the latest design. Nobody needs the steps.' };
        }
        const again = withEmail.filter((p) => p.installedAt).length;
        pendingActions.push({
          kind: 'send_signature_steps',
          toolUseId,
          payload: { ids: withEmail.map((p) => p.id), names: withEmail.map((p) => p.fullName), again, first: withEmail.length - again },
        });
        return { status: 'awaiting_confirmation', count: withEmail.length, note: 'Confirm card shown. Nothing is sent until the user confirms.' };
      },
    },
  ];
}
