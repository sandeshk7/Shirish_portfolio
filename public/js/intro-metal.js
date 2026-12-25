/* Liquid metal for the SA monogram in the opening film.
   Adapted from "Liquid Metal Button" in ThreeUI Community
   (https://threeui.com, @designcodeio/threeui 1.2.0).
   MIT License, Copyright (c) 2026 Meng To. Full text: /vendor/THREEUI-LICENSE.txt

   Changed here: one small pass instead of six, no loop of its own (the film's
   timeline sets the time), and silver with a yellow edge instead of a rainbow. */
(function () {
  'use strict';

  var VERT = '#version 300 es\nin vec2 position; void main(){ gl_Position = vec4(position, 0., 1.); }';

  var FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uT;
uniform float uRing;   // radius of the pressure wave, in logo heights

float h21(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y) * 2. - 1.;
}
float fbm(vec2 p){
  float s = 0., a = 1., n = 0.;
  for(int i=0;i<3;i++){ s += a*vn(p); n += a; p = p*2.03 + 11.7; a *= .32; }
  return s / n;
}
// One valley curve repeated up the plate, crowded at one end and open at the other
float wig(float x, float t, float seed){
  return vn(vec2(x, t*.15 + seed))*.60 + vn(vec2(x*2.07 + 4., t*.105 + seed))*.27 + vn(vec2(x*4.3 - 7., t*.08 + seed))*.13;
}
float surface(vec2 p, float t){
  float valley = wig(p.x*.9, t, 0.) * .6;
  float dens = 1.55 * exp(1.3 * wig(p.x*.6 + 9., t, 2.7));
  return (p.y - valley) * dens + .16 * fbm(p*vec2(.8, 1.7)*1.6 + vec2(t*.05, -t*.03));
}
// Soft plateau: dark, blown white, dark
float tone(float v){
  float u = fract(v);
  return smoothstep(.02, .44, u) * (1. - smoothstep(.50, .98, u));
}
vec3 spec(float t){ return clamp(vec3(1.5) - abs(4.*t - vec3(3.,2.,1.)), 0., 1.); }

void main(){
  vec2 p = (gl_FragCoord.xy - uRes*.5) / uRes.y;
  p.y = -p.y;
  p.x += p.y * .35;                         // lean with the plate
  float h0 = surface(p, uT);
  vec2 g = vec2(dFdx(h0), -dFdy(h0)) * uRes.y;
  float V = surface(p - g * .07, uT);       // bends along its own slope, so it folds

  float x = (length(p) - uRing) / .16;
  float ring = exp(-pow(abs(x) + 1e-4, 1.15)) * exp(-uRing * .9) * smoothstep(0., .2, uRing);
  V += ring * .7;

  vec3 c = vec3(0.), sum = vec3(0.);
  for(int i=0;i<9;i++){                     // each wavelength at its own height
    float k = float(i)/8.;
    vec3 w = spec(k);
    c += w * tone(V + (.65 - pow(1.-k, 1.5)) * .2);
    sum += w;
  }
  c /= sum;

  float l = dot(c, vec3(.3, .5, .2));
  // The folds stay shallow behind the letters, so SA always reads
  float behind = 1. - smoothstep(.22, .5, length(p * vec2(.85, 1.)));
  l = mix(l, .42 + l*.58, behind);
  vec3 silver = mix(mix(vec3(.25,.27,.32), vec3(.62,.65,.70), smoothstep(0., .55, l)), vec3(.95,.96,.98), smoothstep(.5, 1., l));
  silver = mix(silver, vec3(.96,.77,.09), clamp((c.r - c.b) * .5, 0., .38));
  o = vec4(silver + ring * .14, 1.);
}`;

  /**
   * Starts compiling at once and returns { ready(), start(), draw(time, ring), destroy() },
   * or null without WebGL 2. The driver compiles in the background; asking for the
   * result before ready() says yes would freeze the page for half a second.
   */
  window.IntroMetal = function (canvas) {
    var gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) return null;
    var parallel = gl.getExtension('KHR_parallel_shader_compile');
    var program = gl.createProgram();
    var uT = null;
    var uRing = null;

    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (part) {
      var shader = gl.createShader(part[0]);
      gl.shaderSource(shader, part[1]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.bindAttribLocation(program, 0, 'position');
    gl.linkProgram(program);

    return {
      ready: function () {
        return !parallel || gl.isContextLost() || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
      },
      /** Sizes the canvas and draws the first frame; false if the shader failed. */
      start: function () {
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
        var ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(2, Math.round(canvas.clientWidth * ratio));
        canvas.height = Math.max(2, Math.round(canvas.clientHeight * ratio));
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(gl.getUniformLocation(program, 'uRes'), canvas.width, canvas.height);
        uT = gl.getUniformLocation(program, 'uT');
        uRing = gl.getUniformLocation(program, 'uRing');
        this.draw(0, 0);
        return true;
      },
      draw: function (time, ring) {
        gl.uniform1f(uT, time);
        gl.uniform1f(uRing, ring);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      destroy: function () {
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    };
  };
})();
