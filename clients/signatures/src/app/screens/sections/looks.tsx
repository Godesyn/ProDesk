/** How a signature looks: its layout, colours and type. */
import { Link } from 'wouter';
import { ChevronRight, Moon, Sun, SunMoon } from '@shared/components/icons';
import { contrastProblems } from '@server/modules/signatures/checks';
import { FONT_OPTIONS, FONT_SIZE_OPTIONS, TEMPLATES } from '@shared/signatures';
import { LINK, Note, Pick, Select } from '@shared/components/prodesk/page';
import { CARD, Switch } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { BrandKitList, KIT_FIELDS } from '../../parts/brand-kit';
import { isEverywhere } from '../../parts/drawn';
import { Line, SectionScreen, Slider } from '../../parts/pieces';
import { useStudio, valueOf } from '../../parts/studio';
import { TemplateGrid, withTemplate } from '../../parts/templates';
import { useSigkitt } from '../../sigkitt';

export function TemplateSection() {
  const { content, data, set } = useStudio();
  return (
    <SectionScreen title="Template" sub="Your details carry over when you switch.">
      <TemplateGrid data={data} value={valueOf(content, 'template')} onPick={(template) => set(withTemplate(template, content.photoUrl))} />
    </SectionScreen>
  );
}

/** What the colours are called when nobody changed them, and where they are kept. */
export function useBrandKit() {
  const { brand } = useSigkitt();
  const { kind, department, base } = useStudio();
  const ofDepartment = kind === 'signature' && KIT_FIELDS.some((field) => department.look.design?.[field]);
  return {
    name: ofDepartment ? `${department.name}’s colours` : `${brand.name} brand`,
    from: ofDepartment ? 'set for your department' : 'from your ProDesk brand profile',
    content: base,
  };
}

export function ColoursSection() {
  const { content, set, clear } = useStudio();
  const brand = useBrandKit();
  const [hard] = contrastProblems(content);
  return (
    <SectionScreen title="Brand colours" sub="They fill your name, links, buttons and lines.">
      <BrandKitList content={content} brand={brand} onBrand={() => clear([...KIT_FIELDS])} onSet={set} />
      {hard && (
        <Note tone="amber" title={`${hard.what} may be hard to read`}>
          {hard.ink.toUpperCase()} on {hard.paper.toUpperCase()} is {hard.ratio.toFixed(1)}:1. Aim for 4.5:1.
        </Note>
      )}
    </SectionScreen>
  );
}

const icon = 'mr-1.5 inline h-3.5 w-3.5 align-[-2px]';

export function AppearanceSection() {
  const { content, set, clear, path, base } = useStudio();
  const brand = useBrandKit();
  const fields = [...KIT_FIELDS, 'fontSize', 'theme', 'imageCardWidth'] as const;
  const isBrand = fields.every((field) => valueOf(content, field) === valueOf(base, field));
  const font = valueOf(content, 'fontFamily');
  const template = TEMPLATES.find((t) => t.id === valueOf(content, 'template'))!;
  const colours = ['primaryColor', 'secondaryColor', 'textColor', 'backgroundColor'] as const;
  return (
    <SectionScreen title="Appearance">
      <section className={cn(CARD, 'p-4')}>
        <Line title="Use brand defaults" sub={`${brand.name}: its colours, font and size`}>
          <Switch label="Use brand defaults" on={isBrand} disabled={isBrand} onChange={() => clear([...fields])} />
        </Line>
      </section>
      <section className={cn(CARD, 'space-y-5 p-4')}>
        <div className="flex items-center gap-2">
          {colours.map((field) => {
            const colour = content[field] ?? (field === 'textColor' ? '#111827' : '#ffffff');
            return <span key={field} title={colour.toUpperCase()} className="h-7 w-7 rounded-full border border-[#dcdfe0]" style={{ background: colour }} />;
          })}
          <Link href={`${path}/colours`} className={cn(LINK, 'ml-auto flex items-center text-[12.5px]')}>
            Change colours <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Font"
            value={font}
            onChange={(fontFamily) => set({ fontFamily })}
            options={[
              ...(FONT_OPTIONS.some((f) => f.value === font) ? [] : [{ id: font, name: font.split(',')[0]!.replace(/["']/g, '') }]),
              ...FONT_OPTIONS.map((f) => ({ id: f.value, name: f.label })),
            ]}
          />
          <Select
            label="Text size"
            value={valueOf(content, 'fontSize')}
            onChange={(fontSize) => set({ fontSize })}
            options={FONT_SIZE_OPTIONS.map((s) => ({ id: s.value, name: s.label }))}
          />
        </div>
        <Slider label="Signature width" value={valueOf(content, 'imageCardWidth')} min={400} max={700} step={20} onChange={(imageCardWidth) => set({ imageCardWidth })} />
        <Pick
          label="Light or dark"
          value={valueOf(content, 'theme')}
          onChange={(theme) => set({ theme })}
          options={[
            { id: 'light', name: <><Sun className={icon} aria-hidden />Light</> },
            { id: 'dark', name: <><Moon className={icon} aria-hidden />Dark</> },
            { id: 'auto', name: <><SunMoon className={icon} aria-hidden />Auto</> },
          ]}
        />
        {(!isEverywhere(font) || !template.outlook) && (
          <Note tone="amber">
            {[
              !isEverywhere(font) && 'Email apps don’t load fonts from the web, so people without this one see a similar font.',
              !template.outlook && 'Outlook for Windows shows square corners.',
            ]
              .filter(Boolean)
              .join(' ')}
          </Note>
        )}
      </section>
      <Link href={`${path}/template`} className={cn(CARD, 'flex min-h-12 items-center justify-between gap-3 px-4 text-[13.5px] font-medium outline-none hover:bg-[#fafafa] focus-visible:ring-2 focus-visible:ring-[#121414]')}>
        {template.name}
        <span className="flex items-center text-[12.5px] text-[var(--app-text)]">
          Change template <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </Link>
    </SectionScreen>
  );
}
