import type { MetadataRoute } from 'next'

/** An iPhone only receives trip updates from a site on its Home Screen. Without a start address, it opens the page he added: his trip. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Safar',
    short_name: 'Safar',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
      { src: '/icon-safar.png', sizes: '256x256', type: 'image/png' },
    ],
  }
}
