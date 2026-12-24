/* ResQNow-Thozhan as a real object: white ceramic pebble, navy glass visor, crimson voice light.
   One small shader. mount(canvas) -> { set(pose), draw(), kill() }. */
const TZ_FS = `#version 300 es
precision highp float; uniform vec2 R; uniform vec4 E, G, H; uniform float T; uniform int AA; out vec4 o;
/* E: eyeOpen, eyeTall, arc(happy), scan  G: yaw, pitch, roll, light  H: lookx, looky, browL, bob */
const vec3 S = vec3(1.0, .90, .80);
float F(vec3 p, out vec3 g){ vec3 q = abs(p) / S; float a = pow(q.x, 2.5) + pow(q.y, 2.5); float k = pow(a, 1.6 / 2.5); float c = pow(q.z, 1.6 * 1.32); float s = 0.; s = pow(a, 2.1 / 2.5) + pow(q.z, 2.1); float f = pow(s, 1. / 2.1);
 vec3 d; float ai = pow(max(a, 1e-6), 2.1 / 2.5 - 1.); d.xy = ai * pow(q.xy, vec2(1.5)); d.z = pow(q.z, 1.1); g = pow(max(s, 1e-6), 1. / 2.1 - 1.) * d * sign(p) / S; return f - 1.; }
float bx(float x, float c, float w, float f){ return smoothstep(w + f, w - f, abs(x - c)); }
float rr(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r; }
float se(vec2 p, vec2 b){ vec2 q = abs(p) / b; float f = pow(pow(q.x, 2.9) + pow(q.y, 2.9), 1. / 2.9); return (f - 1.) * min(b.x, b.y); }
vec3 env(vec3 d){ float a = atan(d.x, d.z), h = d.y; vec3 c = mix(vec3(.60, .615, .66), vec3(.93, .95, .99), smoothstep(-.7, .8, h)); c += 2.3 * bx(a, -.95, .30, .07) * bx(h, .42, .27, .06) * vec3(1.02, 1., .97); c += .9 * bx(a, 1.25, .16, .06) * bx(h, .25, .5, .1); c += 1.2 * smoothstep(.80, .95, h); return c; }
mat3 rot(vec3 a){ float cy = cos(a.x), sy = sin(a.x), cp = cos(a.y), sp = sin(a.y), cr = cos(a.z), sr = sin(a.z); return mat3(cr, sr, 0., -sr, cr, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cp, sp, 0., -sp, cp) * mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy); }
vec4 shade(vec2 px){ vec3 ro = vec3(0., 0., 7.2), rd = normalize(vec3(px, -3.05)); mat3 M = rot(G.xyz); vec3 o_ = ro * M, d = rd * M; vec3 g;
 float b = dot(o_, d), c = dot(o_, o_) - 1.85, t = b * b - c; if (t < 0.) return vec4(0.); t = -b - sqrt(t); float f = 1.; float dd = 0.; for (int i = 0; i < 12; i++){ vec3 p = o_ + d * t; f = F(p, g); dd = dot(g, d); if (abs(f) < .0002) break; if (dd >= -.0004) return vec4(0.); t -= f / dd; } if (abs(f) > .004) return vec4(0.);
 vec3 p = o_ + d * t, n = normalize(g), V = -d; vec3 W = M * n; float nv = max(dot(n, V), 0.);
 vec2 vb = vec2(.735, .485); vec2 vp = p.xy - vec2(0., .10); float sd = p.z > 0. ? se(vp, vb) : 1.; float edge = fwidth(sd) + .002;
 /* groove round the visor */
 float gr = exp(-pow((sd - .012) / .016, 2.)); vec2 gd = normalize(vp / (vb * vb) + 1e-5); vec3 n2 = normalize(n + vec3(gd, 0.) * gr * .55 * sign(sd - .012));
 vec3 W2 = M * n2; float up = .5 + .5 * W2.y; vec3 key = normalize(vec3(-.45, .75, .62)); float kd = max(dot(W2, key), 0.);
 vec3 dif = mix(vec3(.50, .515, .565), vec3(.80, .815, .85), smoothstep(0., 1., up)) + vec3(.36, .35, .335) * pow(kd, 1.15); float under = smoothstep(.1, -.95, W2.y); dif *= 1. - .26 * under;
 vec3 col = vec3(.945, .948, .958) * dif; vec3 Rf = M * reflect(d, n2); float fr = .035 + .55 * pow(1. - nv, 5.); col += env(Rf) * fr * .85; col *= 1. - .55 * gr;
 /* voice light, set into the ceramic */
 vec2 lp = p.xy - vec2(0., -.60); float ls = p.z > 0. ? rr(lp, vec2(.155 + .05 * G.w, .026), .026) : 1.; float gl = G.w; vec3 cr = vec3(.52, .004, .022); col = mix(col, vec3(.30, .05, .09), smoothstep(.014, .002, ls)); col = mix(col, cr * (.85 + .75 * gl), smoothstep(edge, -edge, ls)); col += cr * vec3(1., .5, .6) * (.12 + .7 * gl) * exp(-max(ls, 0.) * 9.) * step(0., p.z) * smoothstep(-.02, .03, ls + .02);
 /* visor */
 float vm = smoothstep(edge, -edge, sd); if (vm > 0.){ vec3 rf = refract(d, n, .74); vec3 q = p + rf * .11; vec2 e = q.xy - vec2(H.x * .10, .10 + H.y * .07);
  vec3 vc = mix(vec3(.004, .006, .016), vec3(.014, .021, .050), smoothstep(-.5, .55, vp.y)); vc *= 1. - .5 * smoothstep(-.14, 0., sd);
  float sc = E.w * exp(-pow((q.y - .10 - .46 * sin(T * 2.6)) * 9., 2.)); vc += vec3(.08, .15, .36) * sc * .55;
  float ey = 0., eg = 0.; for (int i = 0; i < 2; i++){ float s = i == 0 ? -1. : 1.; vec2 z = e - vec2(s * .235, 0.); z.y -= (s < 0. ? H.z : 0.) * .06; float hh = .135 * E.y * E.x + .012; vec2 hb = vec2(.078, hh); float a1 = rr(z, hb, min(.078, hh)); vec2 az = z - vec2(0., -.055); float a2 = max(abs(length(az) - .105) - .030, -(az.y - .012)); a2 = min(a2, length(az - vec2(sign(az.x) * .105, .012)) - .030); float a = mix(a1, a2, step(.5, E.z)); float w = fwidth(a) + .0015; ey = max(ey, smoothstep(w, -w, a)); eg += exp(-max(a, 0.) * 13.); }
  vc += vec3(.20, .30, .62) * eg * .10; vc = mix(vc, vec3(.985, .99, 1.), ey); float ff = .020 + .55 * pow(1. - nv, 4.); vec3 er = env(M * reflect(d, n)); vc += er * ff * (1. - .6 * ey); float sw = smoothstep(.03, -.03, abs(vp.x * .80 - vp.y * .60 + .50) - .085) * smoothstep(0., -.10, sd); vc += vec3(.75, .85, 1.) * sw * .022; col = mix(col, vc, vm); }
 col = col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14) * 1.07; return vec4(pow(clamp(col, 0., 1.), vec3(1. / 2.2)), 1.); }
void main(){ vec4 a = vec4(0.); float n = float(AA); for (int y = 0; y < AA; y++) for (int x = 0; x < AA; x++){ vec2 q = (gl_FragCoord.xy + (vec2(x, y) + .5) / n - .5 - R * .5) / R.y * 1.04; q.y -= H.w * .012; vec4 c = shade(q); a += vec4(c.rgb * c.a, c.a); } o = a / (n * n); }`;
const tzMount = (cv, aa = 2) => {
  const gl = cv.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    preserveDrawingBuffer: !!window.TZKEEP,
    powerPreference: "low-power"
  });
  if (!gl) return null;
  const sh = (t, s) => {
    const x = gl.createShader(t);
    gl.shaderSource(x, s);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) {
      console.log("tz", gl.getShaderInfoLog(x));
      return null;
    }
    return x;
  };
  const v = sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }"),
    f = sh(gl.FRAGMENT_SHADER, TZ_FS);
  if (!v || !f) return null;
  const p = gl.createProgram();
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const l = gl.getAttribLocation(p, "p");
  gl.enableVertexAttribArray(l);
  gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  const u = n => gl.getUniformLocation(p, n),
    U = {
      R: u("R"),
      E: u("E"),
      G: u("G"),
      H: u("H"),
      T: u("T"),
      AA: u("AA")
    };
  return {
    draw(s) {
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.R, cv.width, cv.height);
      gl.uniform1i(U.AA, aa);
      gl.uniform1f(U.T, s.t || 0);
      gl.uniform4f(U.E, s.open ?? 1, s.tall ?? 1, s.happy || 0, s.scan || 0);
      gl.uniform4f(U.G, s.yaw || 0, s.pitch || 0, s.roll || 0, s.light ?? .35);
      gl.uniform4f(U.H, s.lx || 0, s.ly || 0, s.brow || 0, s.bob || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    kill() {
      const e = gl.getExtension("WEBGL_lose_context");
      if (e) e.loseContext();
    }
  };
};

export { tzMount };
