import { useState } from 'react';
import { LINK, Note, Pick, Text } from '@shared/components/prodesk/page';
import { CARD, EYEBROW, Switch } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { ColourField, Line, PictureField, SectionScreen, Slider, useUpload } from '../../parts/pieces';
import { useStudio, valueOf } from '../../parts/studio';
import { UrlField } from './extras';

export function PicturesSection() {
  const { content, set, kind } = useStudio();
  const upload = useUpload();
  const [extras, setExtras] = useState(() => !!(content.poweredByLogoUrl || content.barLogoUrl || content.brandTagline));
  const template = valueOf(content, 'template');
  const card = template === 'imagecard' || template === 'brandedcard';
  const photo = valueOf(content, 'photoUrl');
  const logo = valueOf(content, 'logoUrl');
  return (
    <SectionScreen title="Photo & logo" sub="Pictures are kept by SigKitt so they load in every email app.">
      {kind === 'signature' && (
        <>
          <PictureField
            title="Profile photo"
            hint="Square · 400 × 400 px · under 200 KB"
            kind="photo"
            url={photo}
            upload={upload}
            onChange={(picture) => set({ photoUrl: picture?.url ?? '', showPhoto: !!picture })}
          />
          {photo && (
            <section className={cn(CARD, 'space-y-4 p-4')}>
              <Line title="Show the photo">
                <Switch label="Show the photo" on={valueOf(content, 'showPhoto')} onChange={(showPhoto) => set({ showPhoto })} />
              </Line>
              {!card && (
                <Line title="Shape">
                  <Pick
                    label="Shape"
                    value={valueOf(content, 'photoShape')}
                    onChange={(photoShape) => set({ photoShape })}
                    options={[
                      { id: 'circle', name: 'Round' },
                      { id: 'rounded', name: 'Soft' },
                      { id: 'square', name: 'Square' },
                    ]}
                  />
                </Line>
              )}
              <UrlField label="Photo link (optional)" value={valueOf(content, 'photoLinkUrl')} placeholder="harbourcafe.com.au/team" onChange={(photoLinkUrl) => set({ photoLinkUrl })} />
            </section>
          )}
        </>
      )}

      <PictureField
        title="Company logo"
        hint="PNG with a clear background · under 200 KB"
        kind="logo"
        url={logo}
        upload={upload}
        onChange={(picture) => set({ logoUrl: picture?.url ?? '', showLogo: !!picture })}
      />
      {logo && (
        <section className={cn(CARD, 'space-y-4 p-4')}>
          <Line title="Show the logo">
            <Switch label="Show the logo" on={valueOf(content, 'showLogo')} onChange={(showLogo) => set({ showLogo })} />
          </Line>
          {!card && <Slider label="Logo size" value={valueOf(content, 'logoWidth')} min={40} max={240} step={10} onChange={(logoWidth) => set({ logoWidth })} />}
          <UrlField label="Logo link (optional)" value={valueOf(content, 'logoLinkUrl')} placeholder="harbourcafe.com.au" onChange={(logoLinkUrl) => set({ logoLinkUrl })} />
        </section>
      )}

      {card && (
        <>
          <p className={cn(EYEBROW, 'pt-2')}>{template === 'imagecard' ? 'Image card settings' : 'Branded card settings'}</p>
          <section className={cn(CARD, 'space-y-5 p-4')}>
            {template === 'imagecard' && (
              <Line title="Photo overlaps the colour bar" sub="Your photo stands in front of the bar.">
                <Switch label="Photo overlaps the colour bar" on={valueOf(content, 'photoOverlap')} onChange={(photoOverlap) => set({ photoOverlap })} />
              </Line>
            )}
            <div className="flex flex-wrap gap-4">
              <ColourField label="Bar colour" value={valueOf(content, 'barColor')} onChange={(barColor) => set({ barColor })} />
              <ColourField label="Text on the bar" value={valueOf(content, 'barTextColor')} onChange={(barTextColor) => set({ barTextColor })} />
            </div>
            <Line title="Card width">
              <Pick
                label="Card width"
                value={String(valueOf(content, 'imageCardWidth'))}
                onChange={(width) => set({ imageCardWidth: Number(width) })}
                options={['400', '600', '700'].map((id) => ({ id, name: `${id} px` }))}
              />
            </Line>
            <Slider label="Corner radius" value={valueOf(content, 'cardRadius')} min={0} max={32} onChange={(cardRadius) => set({ cardRadius })} />
            <Note tone="amber">Outlook for Windows shows square corners.</Note>
          </section>
        </>
      )}

      {(card || template === 'hub') &&
        (extras ? (
          <section className={cn(CARD, 'space-y-4 p-4')}>
            {template === 'imagecard' && (
              <Text label="Tagline (optional)" maxLength={80} value={valueOf(content, 'brandTagline')} placeholder="Fresh off the boat" onChange={(e) => set({ brandTagline: e.target.value })} />
            )}
            {card && (
              <PictureField
                title="Logo on the bar"
                hint="A light version reads best on a dark bar"
                kind="logo"
                url={valueOf(content, 'barLogoUrl')}
                upload={upload}
                onChange={(picture) => set({ barLogoUrl: picture?.url ?? '' })}
              />
            )}
            {content.barLogoUrl && card && (
              <UrlField label="Where that logo goes (optional)" value={valueOf(content, 'barLogoLinkUrl')} placeholder="harbourcafe.com.au" onChange={(barLogoLinkUrl) => set({ barLogoLinkUrl })} />
            )}
            <PictureField
              title="Second logo"
              hint="For a partner or a parent company"
              kind="logo"
              url={valueOf(content, 'poweredByLogoUrl')}
              upload={upload}
              onChange={(picture) => set({ poweredByLogoUrl: picture?.url ?? '', ...(!picture && { poweredByLabel: '' }) })}
            />
            {content.poweredByLogoUrl && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Text label="Words above it" maxLength={40} value={valueOf(content, 'poweredByLabel')} placeholder="Powered by" onChange={(e) => set({ poweredByLabel: e.target.value })} />
                <UrlField label="Where it goes" value={valueOf(content, 'poweredByLinkUrl')} placeholder="partner.com" onChange={(poweredByLinkUrl) => set({ poweredByLinkUrl })} />
              </div>
            )}
          </section>
        ) : (
          <button type="button" className={cn(LINK, 'min-h-9 text-[12.5px]')} onClick={() => setExtras(true)}>
            {template === 'imagecard' ? 'Add a tagline or another logo' : 'Add another logo'}
          </button>
        ))}
    </SectionScreen>
  );
}
