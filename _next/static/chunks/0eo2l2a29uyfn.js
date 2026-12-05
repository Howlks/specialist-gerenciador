(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,46390,e=>{"use strict";let t=`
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
}`,a=`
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
}`,r=(e,t)=>{let a=new Float32Array(16);for(let r=0;r<4;r++)for(let n=0;n<4;n++)a[4*r+n]=e[n]*t[4*r]+e[4+n]*t[4*r+1]+e[8+n]*t[4*r+2]+e[12+n]*t[4*r+3];return a};function n(e,t,a){let r=e.createShader(t);return e.shaderSource(r,a),e.compileShader(r),e.getShaderParameter(r,e.COMPILE_STATUS)?r:null}let o=Math.atan(1/Math.SQRT2);e.s(["startCube",0,function(e,i,l){let c,v,m=e.getContext("webgl",{alpha:!0,antialias:!0,premultipliedAlpha:!0,powerPreference:"low-power"});if(!m)return null;let s=n(m,m.VERTEX_SHADER,t),d=n(m,m.FRAGMENT_SHADER,a);if(!s||!d)return null;let u=m.createProgram();if(m.attachShader(u,s),m.attachShader(u,d),m.linkProgram(u),!m.getProgramParameter(u,m.LINK_STATUS))return null;m.useProgram(u);let{data:h,index:f}=(c=[],v=[],[[[0,0,1],[-1,-1,1],[2,0,0],[0,2,0],1],[[0,0,-1],[1,-1,-1],[-2,0,0],[0,2,0],1],[[1,0,0],[1,-1,1],[0,0,-2],[0,2,0],1],[[-1,0,0],[-1,-1,-1],[0,0,2],[0,2,0],1],[[0,1,0],[-1,1,1],[2,0,0],[0,0,-2],0],[[0,-1,0],[-1,-1,-1],[2,0,0],[0,0,2],0]].forEach(([e,t,a,r,n],o)=>{for(let[o,i]of[[0,0],[1,0],[1,1],[0,1]])c.push(t[0]+a[0]*o+r[0]*i,t[1]+a[1]*o+r[1]*i,t[2]+a[2]*o+r[2]*i,e[0],e[1],e[2],o,i,n);let i=4*o;v.push(i,i+1,i+2,i,i+2,i+3)}),{data:new Float32Array(c),index:new Uint16Array(v)});m.bindBuffer(m.ARRAY_BUFFER,m.createBuffer()),m.bufferData(m.ARRAY_BUFFER,h,m.STATIC_DRAW),m.bindBuffer(m.ELEMENT_ARRAY_BUFFER,m.createBuffer()),m.bufferData(m.ELEMENT_ARRAY_BUFFER,f,m.STATIC_DRAW);let g=(e,t,a)=>{let r=m.getAttribLocation(u,e);m.enableVertexAttribArray(r),m.vertexAttribPointer(r,t,m.FLOAT,!1,36,4*a)};g("aPos",3,0),g("aNormal",3,3),g("aUv",2,6),g("aSide",1,8);let A=m.getUniformLocation(u,"uModel"),E=m.getUniformLocation(u,"uProj"),M=[-.5,.8,.6],b=Math.hypot(...M);m.uniform3f(m.getUniformLocation(u,"uLight"),M[0]/b,M[1]/b,M[2]/b),m.enable(m.DEPTH_TEST),m.enable(m.CULL_FACE),m.clearColor(0,0,0,0);let p=0,x=0,R=()=>{let t=i.getBoundingClientRect(),a=Math.min(window.devicePixelRatio||1,2);p=Math.max(1,Math.round(t.width*a)),x=Math.max(1,Math.round(t.height*a)),e.width=p,e.height=x,m.viewport(0,0,p,x)};R();let y={x:0,y:0,tx:0,ty:0},S=e=>{let t=i.getBoundingClientRect();y.tx=Math.max(-1,Math.min(1,(e.clientX-t.left)/t.width*2-1)),y.ty=Math.max(-1,Math.min(1,(e.clientY-t.top)/t.height*2-1))},T=()=>{y.tx=0,y.ty=0};i.addEventListener("pointermove",S),i.addEventListener("pointerleave",T);let U=0,F=!0,L=!0,P=!1,_=!1,w=0,B=0,C=e=>{var t;let a,n,i;U=0;let l=B?Math.min(64,e-B):16;B=e,w+=l/16e3*Math.PI*2,y.x+=(y.tx-y.x)*.06,y.y+=(y.ty-y.y)*.06;let c=r(new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,.06*Math.sin(e/1400),-9.6,1]),r(new Float32Array([1,0,0,0,0,Math.cos(a=o+.12*y.y),Math.sin(a),0,0,-Math.sin(a),Math.cos(a),0,0,0,0,1]),new Float32Array([Math.cos(n=Math.PI/4+w+.2*y.x),0,-Math.sin(n),0,0,1,0,0,Math.sin(n),0,Math.cos(n),0,0,0,0,1])));m.uniformMatrix4fv(A,!1,c),m.uniformMatrix4fv(E,!1,(t=p/x,new Float32Array([(i=1/Math.tan(.21))/t,0,0,0,0,i,0,0,0,0,-31/29,-1,0,0,-60/29,0]))),m.clear(m.COLOR_BUFFER_BIT|m.DEPTH_BUFFER_BIT),m.drawElements(m.TRIANGLES,f.length,m.UNSIGNED_SHORT,0),N()},N=()=>{U||!F||!L||P||_||(U=requestAnimationFrame(C))},I="u"<typeof ResizeObserver?null:new ResizeObserver(R);I?.observe(i);let O=new IntersectionObserver(([e])=>{(F=!!e?.isIntersecting)&&(B=0,N())});O.observe(i);let D=()=>{(L=!document.hidden)&&(B=0,N())};document.addEventListener("visibilitychange",D);let H=()=>{_=!0,cancelAnimationFrame(U),U=0,I?.disconnect(),O.disconnect(),document.removeEventListener("visibilitychange",D),i.removeEventListener("pointermove",S),i.removeEventListener("pointerleave",T),e.removeEventListener("webglcontextlost",Y)},Y=()=>{_||(H(),l?.())};return e.addEventListener("webglcontextlost",Y),N(),{stop(){_||(H(),m.getExtension("WEBGL_lose_context")?.loseContext())},pause(e){P=e,e?(cancelAnimationFrame(U),U=0):(B=0,N())}}}])}]);