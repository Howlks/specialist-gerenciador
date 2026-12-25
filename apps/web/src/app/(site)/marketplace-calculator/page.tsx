import { CalculatorPage } from '@/features/marketplace-calculator/CalculatorPage'
import { pageMetadata } from '@/features/site-routes/metadata'

export const metadata = pageMetadata('/marketplace-calculator', 'en')

export default function Page() {
  return <CalculatorPage />
}
