import type { MetadataRoute } from 'next';
export default (): MetadataRoute.Manifest => ({
  id: '/', name: 'Cuisine 360', short_name: 'Cuisine 360', description: 'Tes recettes, ton frigo, tes appareils.', lang: 'fr', start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait', background_color: '#F5F7F2', theme_color: '#1B6B45', categories: ['food', 'lifestyle'],
  icons: [{ src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icones/masque-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  shortcuts: [{ name: 'Mon frigo', url: '/#/frigo' }, { name: 'Liste de courses', url: '/#/courses' }],
});
