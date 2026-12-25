import { CalculatorPage } from '@/features/marketplace-calculator/CalculatorPage'
import { publicConfig } from '@/lib/data.server'
import { TEXTS } from '@/lib/i18n/texts'
import { CALCULATOR_ROUTE, routeMetadata } from '@/lib/seo'

// Both marketplaces are for sellers in Brazil, who search in Portuguese: the title and the description of the HTML are
// the Portuguese ones here, unlike the other pages (site/marketplace-calculator.md R8).
export const metadata = routeMetadata(publicConfig().brand, CALCULATOR_ROUTE, TEXTS['calc.title'][0], TEXTS['calc.description'][0])

export default function Page() {
  return <CalculatorPage />
}
