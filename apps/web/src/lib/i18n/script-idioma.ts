// Short script that runs before the first paint: if the page will open in English, hides the body
// until React swaps the texts (1.5 s at most), so the Portuguese does not flash.
import { CHAVE_ESTADO } from '../armazenamento'
import { FUSOS_BRASIL } from './detectar'

export function scriptIdioma(): string {
  return `(function(){try{var d=document.documentElement,n=function(v){v=String(v||"").trim().toLowerCase().slice(0,2);return v==="pt"||v==="en"?v:""};var l=n(new URLSearchParams(location.search).get("lang"));if(!l){try{l=n((JSON.parse(localStorage.getItem(${JSON.stringify(CHAVE_ESTADO)})||"{}")||{}).lang)}catch(e){}}if(!l){var ls=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""];var pt=false;for(var i=0;i<ls.length;i++)if(String(ls[i]||"").toLowerCase().slice(0,2)==="pt")pt=true;var tz="";try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}l=pt||${JSON.stringify(FUSOS_BRASIL)}.indexOf(tz)>=0?"pt":"en"}if(l==="en"){d.lang="en";d.classList.add("idioma-pendente")}}catch(e){}})();`
}
