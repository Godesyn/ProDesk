/**
 * The signature itself is described once, next to the rules for putting one
 * together, in @server/modules/signatures/content. Here: the catalogues the
 * screens choose from. Used by SigKitt and by the dashboard's brand kit.
 */
import { BLANK, type SignatureFields, type TemplateId } from '@server/modules/signatures/content';

export type { TemplateId };
export type SignatureData = SignatureFields;

export interface Template {
  id: TemplateId;
  name: string;
  description: string;
  /** Made around a photo. The others are for words alone. */
  photo: boolean;
  /** Looks the same in Outlook for Windows, which draws no round corners. */
  outlook: boolean;
}

export const TEMPLATES: Template[] = [
  { id: 'classic', name: 'Classic', description: 'Timeless horizontal layout with a left-aligned photo', photo: true, outlook: true },
  { id: 'modern', name: 'Modern', description: 'Clean vertical divider with bold name treatment', photo: true, outlook: true },
  { id: 'brandedcard', name: 'Branded card', description: 'Your details above a card in your colour, with your logo', photo: false, outlook: false },
  { id: 'minimal', name: 'Minimal', description: 'Text-only, ultra-clean with a subtle accent line', photo: false, outlook: true },
  { id: 'bold', name: 'Bold', description: 'Strong colour block with high contrast', photo: true, outlook: false },
  { id: 'corporate', name: 'Corporate', description: 'Professional two-column layout with logo prominence', photo: true, outlook: true },
  { id: 'imagecard', name: 'Image card', description: 'Your photo standing on a bold colour bar', photo: true, outlook: false },
  { id: 'hub', name: 'Hub', description: 'A labelled grid for all your social channels and review sites', photo: true, outlook: true },
];

/**
 * Available signature fonts. Each `value` is an email-safe CSS font stack: the
 * brand-kit family first, then web-safe fallbacks so signatures still read well
 * in email clients that don't load the web font. The web-font families (Inter,
 * Fraunces, …) are the same ones the Brand Kit type editor offers, and they are
 * actually loaded (Google Fonts) in both the Signatures and dashboard shells so
 * the on-screen specimens/previews render in them — see each app's index.html /
 * index.css.
 */
export const FONT_OPTIONS = [
  // Web-safe classics
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: "'Trebuchet MS', sans-serif", label: 'Trebuchet MS' },
  { value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
  { value: "'Times New Roman', serif", label: 'Times New Roman' },
  { value: 'Tahoma, Geneva, sans-serif', label: 'Tahoma' },
  { value: "'Courier New', monospace", label: 'Courier New' },
  // Brand Kit web fonts (loaded via Google Fonts in both shells)
  { value: "'Inter', Helvetica, Arial, sans-serif", label: 'Inter' },
  { value: "'Inter Tight', Helvetica, Arial, sans-serif", label: 'Inter Tight' },
  { value: "'Archivo', Helvetica, Arial, sans-serif", label: 'Archivo' },
  { value: "'Fraunces', Georgia, 'Times New Roman', serif", label: 'Fraunces' },
  { value: "'Space Grotesk', Helvetica, Arial, sans-serif", label: 'Space Grotesk' },
  { value: "'Work Sans', Helvetica, Arial, sans-serif", label: 'Work Sans' },
  { value: "'DM Sans', Helvetica, Arial, sans-serif", label: 'DM Sans' },
  { value: "'Source Serif 4', Georgia, serif", label: 'Source Serif 4' },
  { value: "'IBM Plex Sans', Helvetica, Arial, sans-serif", label: 'IBM Plex Sans' },
];

export const FONT_SIZE_OPTIONS: { value: SignatureData['fontSize']; label: string }[] = [
  { value: '12px', label: 'Small (12px)' },
  { value: '13px', label: 'Medium (13px)' },
  { value: '14px', label: 'Large (14px)' },
];

/** A made-up person, to show what a signature looks like before anyone has one. */
export const DEFAULT_SIGNATURE: SignatureData = {
  ...BLANK,
  fullName: 'Alex Johnson',
  jobTitle: 'Senior Product Designer',
  department: 'Product & Design',
  company: 'Acme Corporation',
  email: 'alex@acmecorp.com',
  phone: '+1 (555) 234-5678',
  website: 'https://acmecorp.com',
  address: '123 Business Ave, San Francisco, CA 94105',
  linkedin: 'https://linkedin.com/in/alexjohnson',
  template: 'imagecard',
  primaryColor: '#0E0E0C',
  secondaryColor: '#333333',
  barColor: '#b6b6b6',
  barTextColor: '#0E0E0C',
  brandTagline: 'MAKING IT HAPPEN',
  poweredByLabel: 'POWERED BY',
  cardRadius: 0,
};
