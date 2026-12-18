(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,46390,a=>{"use strict";let b=`
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec2 aUv;
attribute float aSide;
uniform mat4 uModel;
uniform mat4 uProj;
varying vec3 vN;
varying vec2 vUv;
varying float vSide;
void main() {
  vN = mat3(uModel) * aNormal;
  vUv = aUv;
  vSide = aSide;
  gl_Position = uProj * uModel * vec4(aPos, 1.0);
}`,c=`
precision mediump float;
varying vec3 vN;
varying vec2 vUv;
varying float vSide;
uniform vec3 uLight;
vec3 ramp(float d) {
  vec3 c0 = vec3(0.698, 0.298, 0.047);
  vec3 c1 = vec3(0.780, 0.341, 0.059);
  vec3 c2 = vec3(0.941, 0.482, 0.122);
  vec3 c3 = vec3(1.000, 0.698, 0.369);
  if (d < 0.02) return mix(c0, c1, d / 0.02);
  if (d < 0.34) return mix(c1, c2, (d - 0.02) / 0.32);
  return mix(c2, c3, smoothstep(0.34, 0.86, d));
}
float band(float v, float a, float b) {
  return smoothstep(a - 0.006, a + 0.006, v) * (1.0 - smoothstep(b - 0.006, b + 0.006, v));
}
void main() {
  float d = max(dot(normalize(vN), uLight), 0.0);
  vec3 col = ramp(d);
  float stripe = vSide * max(band(vUv.y, 0.574, 0.746), band(vUv.y, 0.270, 0.443));
  vec3 cream = mix(vec3(0.945, 0.831, 0.733), vec3(1.0, 0.957, 0.910), smoothstep(0.0, 0.34, d));
  col = mix(col, cream, stripe);
  vec2 e = min(vUv, 1.0 - vUv);
  col *= mix(0.9, 1.0, smoothstep(0.0, 0.03, min(e.x, e.y)));
  gl_FragColor = vec4(col, 1.0);
}`,d=(a,b)=>{let c=new Float32Array(16);for(let d=0;d<4;d++)for(let e=0;e<4;e++)c[4*d+e]=a[e]*b[4*d]+a[4+e]*b[4*d+1]+a[8+e]*b[4*d+2]+a[12+e]*b[4*d+3];return c};function e(a,b,c){let d=a.createShader(b);return a.shaderSource(d,c),a.compileShader(d),a.getShaderParameter(d,a.COMPILE_STATUS)?d:null}let f=Math.atan(1/Math.SQRT2);a.s(["startCube",0,function(a,g,h){let i,j,k=a.getContext("webgl",{alpha:!0,antialias:!0,premultipliedAlpha:!0,powerPreference:"low-power"});if(!k)return null;let l=e(k,k.VERTEX_SHADER,b),m=e(k,k.FRAGMENT_SHADER,c);if(!l||!m)return null;let n=k.createProgram();if(k.attachShader(n,l),k.attachShader(n,m),k.linkProgram(n),!k.getProgramParameter(n,k.LINK_STATUS))return null;k.useProgram(n);let{data:o,index:p}=(i=[],j=[],[[[0,0,1],[-1,-1,1],[2,0,0],[0,2,0],1],[[0,0,-1],[1,-1,-1],[-2,0,0],[0,2,0],1],[[1,0,0],[1,-1,1],[0,0,-2],[0,2,0],1],[[-1,0,0],[-1,-1,-1],[0,0,2],[0,2,0],1],[[0,1,0],[-1,1,1],[2,0,0],[0,0,-2],0],[[0,-1,0],[-1,-1,-1],[2,0,0],[0,0,2],0]].forEach(([a,b,c,d,e],f)=>{for(let[f,g]of[[0,0],[1,0],[1,1],[0,1]])i.push(b[0]+c[0]*f+d[0]*g,b[1]+c[1]*f+d[1]*g,b[2]+c[2]*f+d[2]*g,a[0],a[1],a[2],f,g,e);let g=4*f;j.push(g,g+1,g+2,g,g+2,g+3)}),{data:new Float32Array(i),index:new Uint16Array(j)});k.bindBuffer(k.ARRAY_BUFFER,k.createBuffer()),k.bufferData(k.ARRAY_BUFFER,o,k.STATIC_DRAW),k.bindBuffer(k.ELEMENT_ARRAY_BUFFER,k.createBuffer()),k.bufferData(k.ELEMENT_ARRAY_BUFFER,p,k.STATIC_DRAW);let q=(a,b,c)=>{let d=k.getAttribLocation(n,a);k.enableVertexAttribArray(d),k.vertexAttribPointer(d,b,k.FLOAT,!1,36,4*c)};q("aPos",3,0),q("aNormal",3,3),q("aUv",2,6),q("aSide",1,8);let r=k.getUniformLocation(n,"uModel"),s=k.getUniformLocation(n,"uProj"),t=[-.5,.8,.6],u=Math.hypot(...t);k.uniform3f(k.getUniformLocation(n,"uLight"),t[0]/u,t[1]/u,t[2]/u),k.enable(k.DEPTH_TEST),k.enable(k.CULL_FACE),k.clearColor(0,0,0,0);let v=0,w=0,x=()=>{let b=g.getBoundingClientRect(),c=Math.min(window.devicePixelRatio||1,2);v=Math.max(1,Math.round(b.width*c)),w=Math.max(1,Math.round(b.height*c)),a.width=v,a.height=w,k.viewport(0,0,v,w)};x();let y={x:0,y:0,tx:0,ty:0},z=a=>{let b=g.getBoundingClientRect();y.tx=Math.max(-1,Math.min(1,(a.clientX-b.left)/b.width*2-1)),y.ty=Math.max(-1,Math.min(1,(a.clientY-b.top)/b.height*2-1))},A=()=>{y.tx=0,y.ty=0};g.addEventListener("pointermove",z),g.addEventListener("pointerleave",A);let B=0,C=!0,D=!0,E=!1,F=!1,G=0,H=0,I=a=>{var b;let c,e,g;B=0;let h=H?Math.min(64,a-H):16;H=a,G+=h/16e3*Math.PI*2,y.x+=(y.tx-y.x)*.06,y.y+=(y.ty-y.y)*.06;let i=d(new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,.06*Math.sin(a/1400),-9.6,1]),d(new Float32Array([1,0,0,0,0,Math.cos(c=f+.12*y.y),Math.sin(c),0,0,-Math.sin(c),Math.cos(c),0,0,0,0,1]),new Float32Array([Math.cos(e=Math.PI/4+G+.2*y.x),0,-Math.sin(e),0,0,1,0,0,Math.sin(e),0,Math.cos(e),0,0,0,0,1])));k.uniformMatrix4fv(r,!1,i),k.uniformMatrix4fv(s,!1,(b=v/w,new Float32Array([(g=1/Math.tan(.21))/b,0,0,0,0,g,0,0,0,0,-31/29,-1,0,0,-60/29,0]))),k.clear(k.COLOR_BUFFER_BIT|k.DEPTH_BUFFER_BIT),k.drawElements(k.TRIANGLES,p.length,k.UNSIGNED_SHORT,0),J()},J=()=>{B||!C||!D||E||F||(B=requestAnimationFrame(I))},K="u"<typeof ResizeObserver?null:new ResizeObserver(x);K?.observe(g);let L=new IntersectionObserver(([a])=>{(C=!!a?.isIntersecting)&&(H=0,J())});L.observe(g);let M=()=>{(D=!document.hidden)&&(H=0,J())};document.addEventListener("visibilitychange",M);let N=()=>{F=!0,cancelAnimationFrame(B),B=0,K?.disconnect(),L.disconnect(),document.removeEventListener("visibilitychange",M),g.removeEventListener("pointermove",z),g.removeEventListener("pointerleave",A),a.removeEventListener("webglcontextlost",O)},O=()=>{F||(N(),h?.())};return a.addEventListener("webglcontextlost",O),J(),{stop(){F||(N(),k.getExtension("WEBGL_lose_context")?.loseContext())},pause(a){E=a,a?(cancelAnimationFrame(B),B=0):(H=0,J())}}}])}]);