import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { getCurrentUser } from '@/shared/lib/current-user'

import ImportClient from './ImportClient'

async function ImportContent() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/sign-in')
  }

  return <ImportClient />
}

export default function ImportPage() {
  return (
    <Suspense>
      <ImportContent />
    </Suspense>
  )
}

export const metadata: Metadata = {
  title: 'My Car Tracker | Importar do Notes',
  description:
    'Importa abastecimentos e manutenções anotados no Notes do iPhone'
}
