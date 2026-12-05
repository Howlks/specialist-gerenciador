// Short script that runs before the first paint: when the person already closed the top notice ("Entendi"), it marks
// `html.notice-ok` so the CSS hides the notice from the first frame. The notice is in the generated HTML, so it never
// pushes the page down after hydration (CLS); React removes it once mounted.
import { scriptValue } from '@/lib/inline-script'
import { STATE_KEY } from '@/lib/storage'

export function noticeScript(): string {
  return `(function(){try{var s=JSON.parse(localStorage.getItem(${scriptValue(STATE_KEY)})||"{}")||{};if(s.notice)document.documentElement.classList.add("notice-ok")}catch(e){}})();`
}
