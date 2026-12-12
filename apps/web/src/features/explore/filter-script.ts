// Short script that runs before the first paint on Explore and Packs. The generated HTML has the list with no filter;
// the filter from the link (or the one saved in this browser: Explore's filter, the Packs theme) only applies after
// hydration. When one will apply, it marks `html.filter-wait` so the CSS hides the list until then, and the cards do
// not jump (CLS). The page takes the mark off as soon as the filter is on the screen (FilterShell on Explore, the
// official packs list on Packs); the CSS shows the list anyway after 2 s.
import { scriptValue } from '@/lib/inline-script'
import { STATE_KEY } from '@/lib/storage'

export function filterWaitScript(): string {
  return `(function(){try{var p=location.pathname.replace(/\\/+$/,"");var ex=/\\/explore$/.test(p);if(!ex&&!/\\/packs$/.test(p))return;var w=false;new URLSearchParams(location.search).forEach(function(v,k){if(k!=="lang"&&k!=="item"&&k!=="pack"&&!/^utm_|clid$/.test(k))w=true});if(!w){try{var s=JSON.parse(localStorage.getItem(${scriptValue(STATE_KEY)})||"{}")||{},f=s.f;w=ex?!!f&&(f.v===2?!!f.p:Object.keys(f).length>0):!!s.theme}catch(e){}}if(w)document.documentElement.classList.add("filter-wait")}catch(e){}})();`
}
