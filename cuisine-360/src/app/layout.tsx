import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = { title: { default: 'Cuisine 360', template: '%s · Cuisine 360' }, description: 'Recettes pour Thermomix TM5, Cookeo, air fryer, yaourtière et machine à pâtes, selon ce que contient ton frigo.', appleWebApp: { capable: true, title: 'Cuisine 360', statusBarStyle: 'default' }, icons: { icon: '/icones/icone-192.png', apple: '/icones/apple.png' }, formatDetection: { telephone: false }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#F5F7F2' }, { media: '(prefers-color-scheme: dark)', color: '#0F1512' }] };
const THEME = `try{var t=localStorage.getItem('c360-theme');if(t==='clair'||t==='sombre')document.documentElement.dataset.theme=t}catch(e){}`;
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="fr" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head><body>{children}</body></html>;
}
