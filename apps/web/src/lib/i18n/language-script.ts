// Short script that runs before the first paint: marks `html.js` (the CSS can hide what React
// changes right after hydration) and, if the page will open in Portuguese, hides the body
// until React swaps the texts (1.5 s at most), so the English of the generated HTML does not flash (site/language.md R4).
import { scriptValue } from '../inline-script'
import { STATE_KEY } from '../storage'
import { BRAZIL_TIME_ZONES } from './detect'

/** Under /pt the page is already in its language: only the `js` mark (R17). */
export const portugueseScript = (): string => 'document.documentElement.classList.add("js")'

export function languageScript(): string {
  return `(function(){try{var d=document.documentElement;d.classList.add("js");var n=function(v){v=String(v||"").trim().toLowerCase().slice(0,2);return v==="pt"||v==="en"?v:""};var l=n(new URLSearchParams(location.search).get("lang"));if(!l){try{l=n((JSON.parse(localStorage.getItem(${scriptValue(STATE_KEY)})||"{}")||{}).lang)}catch(e){}}if(!l){var ls=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""];var pt=false;for(var i=0;i<ls.length;i++)if(String(ls[i]||"").trim().toLowerCase().slice(0,2)==="pt")pt=true;var tz="";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}l=pt||${scriptValue(BRAZIL_TIME_ZONES)}.indexOf(tz)>=0?"pt":"en"}if(l==="pt"){d.lang="pt-BR";d.classList.add("lang-pending")}}catch(e){}})();`
}
