import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { Providers } from '@/app/providers'
import { DemoBanner } from '@/demo/demo-login'
import { IS_DEMO } from '@/lib/supabase'
import { router } from '@/routes/router'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/newsreader'
import '@/styles/index.css'

if (IS_DEMO) {
  // The demo is for showing to people, not for search engines.
  const meta = document.createElement('meta')
  meta.name = 'robots'
  meta.content = 'noindex, nofollow'
  document.head.appendChild(meta)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
      {IS_DEMO && <DemoBanner />}
    </Providers>
  </StrictMode>,
)
