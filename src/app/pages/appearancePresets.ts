import { DEFAULT_BUSINESS_THEMES, type BusinessTheme } from '../context/BusinessContext';

const base = DEFAULT_BUSINESS_THEMES.retail;
const palette = (primary: string, secondary: string, accent: string): BusinessTheme => ({
  ...base,
  primary,
  secondary,
  accent,
  customized: true,
});

/** Paletas listas de Configuración → Personalización. La primera es la de la aplicación. */
export const APPEARANCE_PRESETS: { label: string; theme: BusinessTheme }[] = [
  { label: 'Naranja', theme: base },
  { label: 'Azul petróleo', theme: palette('#0F6E7C', '#0B5560', '#5FB3BF') },
  { label: 'Terracota', theme: palette('#B9532C', '#963F20', '#E3A083') },
  { label: 'Grafito', theme: palette('#3F4A56', '#2B333C', '#8A97A6') },
  { label: 'Verde servicios', theme: palette('#2E7D4F', '#22663F', '#8CCFA8') },
  { label: 'Salvia hotel', theme: palette('#5E8266', '#4A6A51', '#B5CDB8') },
];
