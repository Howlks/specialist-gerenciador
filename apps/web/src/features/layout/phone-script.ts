// Short script that runs before the first paint: marks `html.phone` on a phone, so the CSS picks between the two versions
// of a block that the generated HTML has for the computer and for the phone (site/site-speed.md R3).
import { PHONE_UA } from '../my-pc/gpu'

export const phoneScript = (): string => `if(${PHONE_UA}.test(navigator.userAgent))document.documentElement.classList.add("phone");`
