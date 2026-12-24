/* The Intelligent Dispatch Engine as a real instrument: three machined rings around a navy glass core, crimson light. ENG3D(canvas) -> draw(state) */
const ENG3D = cv => {
  const gl = cv.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    preserveDrawingBuffer: !!window.TZKEEP,
    powerPreference: 'low-power'
  });
  if (!gl) return null;
  const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 q; uniform mat3 M; uniform float Z, S; out vec3 P, N; out vec3 Q; void main(){ P = M * p; N = M * n; Q = q; float w = (Z - P.z) / Z; gl_Position = vec4(P.xy * S, -P.z * .2 * w, w); }`;
  const FS = `#version 300 es
precision highp float; in vec3 P, N; in vec3 Q; out vec4 o; uniform int K, Me; uniform float Z, T, G, A0, A1, B; uniform vec3 m[3]; uniform vec3 R[3]; uniform mat3 M; uniform sampler2D X;
float bx(float x, float c, float w, float f){ return smoothstep(w + f, w - f, abs(x - c)); }
vec3 env(vec3 d){ float a = atan(d.x, d.z), h = d.y; vec3 c = mix(vec3(.56, .58, .63), vec3(.93, .95, .99), smoothstep(-.7, .8, h)); c += 2.3 * bx(a, -.95, .30, .07) * bx(h, .42, .27, .06) * vec3(1.02, 1., .97); c += .9 * bx(a, 1.25, .16, .06) * bx(h, .25, .5, .1); c += 1.2 * smoothstep(.80, .95, h); return c; }
const vec3 L = vec3(-.42, .70, .578);
float shade(vec3 p, vec3 n){ float s = 1.; for (int i = 0; i < 3; i++){ if (i == Me) continue; float dn = dot(m[i], L); if (abs(dn) < .03) continue; float t = -dot(m[i], p) / dn; if (t < .03) continue; float r = length(p + t * L), h = R[i].z + R[i].y * .55, f = .012 + t * .10; s *= 1. - .46 * smoothstep(h + f, h - f, abs(r - R[i].x)) * smoothstep(1.4, .1, t); } if (Me < 3){ float b = dot(p, L); vec3 c = p - b * L; if (b < 0.) s *= 1. - .5 * smoothstep(.62, .42, length(c)); } return s; }
void main(){ vec3 n = normalize(N), v = normalize(vec3(0., 0., Z) - P); if (dot(n, v) < 0.) n = -n; float nv = max(dot(n, v), 0.); vec3 col, em = vec3(.548, .0009, .0125); float eg = 0.; float a = Q.x, sd = Q.y, fc = abs(Q.z); float occ = Me < 3 ? max(dot(n, -normalize(P)), 0.) * .27 / dot(P, P) : 0.; float sh = shade(P, n);
 if (K == 0){ /* ceramic, with fine engraved marks */ float px = fwidth(a) * R[Me].x; float fr = 0.; vec3 n2 = n; if (fc > .93 && B > 0.){ float c = B, u = a / 6.2831853 * c, f = abs(fract(u) - .5) / c * 6.2831853; float big = step(mod(floor(u) + .5, 5.), 1.); float rr = sd; float ln = big > .5 ? .9 : .45; fr = smoothstep(.0045 + fwidth(f), .0045 - fwidth(f) * .2, f) * step(-ln, rr) * step(rr, ln) ; fr *= smoothstep(1.2, .2, fwidth(u)) * smoothstep(.93, .99, fc); }
  float up = .5 + .5 * n.y, kd = max(dot(n, L), 0.) * sh; vec3 dif = mix(vec3(.47, .485, .54), vec3(.78, .795, .835), smoothstep(0., 1., up)) + vec3(.40, .39, .375) * pow(kd, 1.15); dif *= 1. - .30 * smoothstep(.1, -.95, n.y); dif *= 1. - .85 * occ; dif *= mix(.80, 1., sh); col = vec3(.945, .948, .958) * dif; vec3 r = reflect(-v, n); float F = .035 + .5 * pow(1. - nv, 5.); col += env(r) * F * .8 * mix(.5, 1., sh); col = mix(col, vec3(.10, .12, .20), fr * .72); }
 else if (K == 1){ /* navy metal with the light set into its face */ float br = .5 + .5 * sin(a * 220.) * .35 + .15 * sin(a * 611.); vec3 r = reflect(-v, n); r.y += (br - .5) * .16; float F = .040 + .5 * pow(1. - nv, 5.); col = vec3(.010, .016, .044) * (.7 + .5 * max(dot(n, L), 0.) * sh) + env(normalize(r)) * F * vec3(.55, .64, .92) * mix(.45, 1., sh) * (1. - .6 * occ);
  if (fc > .93){ float rr = sd; float d = mod(a - A0, 6.2831853), l = A1; float al = smoothstep(0., .05 + l * .55, d) * smoothstep(l, l - .012, d) * step(.001, l); if (l > 6.25) al = 1.; float g = smoothstep(.26, .16, abs(rr)); float gw = exp(-abs(rr) * 3.2); col = mix(col, vec3(.012, .014, .03), g * .85); eg = g * al * smoothstep(.93, .99, fc); em *= 1. + .25 * G; col += vec3(.35, .001, .008) * gw * al * (.05 + .12 * G); } }
 else { /* the glass core */ vec3 rf = refract(-v, n, .70); float k = (P.z - .16) / max(.05, -rf.z); vec3 h = P + rf * max(0., k * .55); mat3 I = transpose(M); vec3 l = I * h; vec2 uv = l.xy / vec2(.80, .40) + .5; vec3 ln = I * n; float front = smoothstep(.05, .35, ln.z); float tx = 0.; if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) tx = texture(X, vec2(uv.x, 1. - uv.y)).r * front; float rad = length(l.xy);
  vec3 vc = mix(vec3(.004, .006, .017), vec3(.018, .027, .066), smoothstep(-.35, .45, P.y)); vc += vec3(.03, .05, .13) * exp(-pow((rad - .36) * 16., 2.)) * .30 * front; eg = smoothstep(.011, .006, abs(rad - .392)) * front * (.35 + .65 * G) * (1. - tx); vc += vec3(.30, .001, .008) * exp(-pow((rad - .392) * 15., 2.)) * (.02 + .12 * G) * front; vc = mix(vc, vec3(.96, .97, 1.) * (.78 + .3 * G), tx); float F = .030 + .6 * pow(1. - nv, 4.); vec3 er = env(reflect(-v, n)); vc += er * F * mix(.35, 1., sh) * (1. - .5 * tx); float sw = smoothstep(.03, -.03, abs(P.x * .80 - P.y * .60 + .30) - .06) * smoothstep(.46, .30, rad); vc += vec3(.75, .85, 1.) * sw * .020; col = vc; }
 col = col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14) * 1.07; col = mix(col, em, eg); o = vec4(pow(clamp(col, 0., 1.), vec3(1. / 2.2)), 1.); }`;
  const sh = (t, s) => {
    const q = gl.createShader(t);
    gl.shaderSource(q, s);
    gl.compileShader(q);
    if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) {
      console.log('eng', gl.getShaderInfoLog(q));
      return null;
    }
    return q;
  };
  const v = sh(gl.VERTEX_SHADER, VS),
    f = sh(gl.FRAGMENT_SHADER, FS);
  if (!v || !f) return null;
  const pr = gl.createProgram();
  gl.attachShader(pr, v);
  gl.attachShader(pr, f);
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    console.log('eng', gl.getProgramInfoLog(pr));
    return null;
  }
  gl.useProgram(pr);
  const T = Math.PI * 2,
    mesh = (V, I) => {
      const a = gl.createVertexArray();
      gl.bindVertexArray(a);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 3, 24]].forEach(([l, n, o]) => {
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, o);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.STATIC_DRAW);
      return {
        a,
        n: I.length
      };
    };
  /* profile: rounded rectangle, th = half thickness along the radius, w = half depth, c = corner. q.y tells the shader the place on the face: 1 +- across the front, -1 on the back, 0 at the sides */
  const ring = (r, w, th, c) => {
    const p = [];
    const co = (x, y, a0) => {
      for (let i = 0; i <= 5; i++) {
        const a = a0 + i / 5 * Math.PI / 2;
        p.push([x + c * Math.cos(a), y + c * Math.sin(a), Math.cos(a), Math.sin(a)]);
      }
    };
    co(th - c, w - c, 0);
    co(-th + c, w - c, Math.PI / 2);
    co(-th + c, -w + c, Math.PI);
    co(th - c, -w + c, Math.PI * 1.5);
    const n = 200,
      m = p.length,
      V = [],
      I = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * T,
        ca = Math.cos(a),
        sa = Math.sin(a);
      p.forEach(([x, z, nx, nz]) => {
        V.push((r + x) * ca, (r + x) * sa, z, nx * ca, nx * sa, nz, a, x / th, nz);
      });
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = i * m + j,
        b = i * m + (j + 1) % m;
      I.push(a, a + m, b, b, a + m, b + m);
    }
    return mesh(V, I);
  };
  const ball = (r, z) => {
    const V = [],
      I = [],
      n = 72,
      m = 44;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
      const a = i / m * Math.PI,
        b = j / n * T,
        x = Math.sin(a) * Math.cos(b),
        y = Math.sin(a) * Math.sin(b),
        w = Math.cos(a);
      const nx = x / r,
        ny = y / r,
        nz = w / z,
        l = Math.hypot(nx, ny, nz);
      V.push(x * r, y * r, w * z, nx / l, ny / l, nz / l, 0, 0, 0);
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j;
      I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
    return mesh(V, I);
  };
  const RG = [[1.0, .105, .052], [.815, .085, .045], [.655, .070, .034]],
    MS = RG.map(g => ring(g[0], g[1], g[2], .018)),
    BZ = ring(.485, .085, .042, .03),
    CO = ball(.462, .30);
  const u = n => gl.getUniformLocation(pr, n),
    U = {};
  ['M', 'Z', 'S', 'K', 'Me', 'T', 'G', 'A0', 'A1', 'B', 'X'].forEach(k => U[k] = u(k));
  U.m = u('m[0]');
  U.R = u('R[0]');
  gl.uniform3fv(U.R, RG.flat());
  gl.enable(gl.DEPTH_TEST);
  const tex = gl.createTexture(),
    write = () => {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 512;
      const q = c.getContext('2d');
      q.fillStyle = '#000';
      q.fillRect(0, 0, 1024, 512);
      q.fillStyle = '#fff';
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.font = '600 330px Archivo,Arial,sans-serif';
      if ('fontStretch' in q) q.fontStretch = 'expanded';
      if ('letterSpacing' in q) q.letterSpacing = '-8px';
      const w = q.measureText('IDE').width;
      q.save();
      q.translate(512, 272);
      q.scale(Math.min(1.3, 760 / w), 1);
      q.fillText('IDE', 0, 0);
      q.restore();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    };
  write();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(write);
  /* matrices, by column */
  const mul = (a, b) => {
    const o = [];
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]);
    return o;
  };
  const ax = (x, y, z, t) => {
    const c = Math.cos(t),
      s = Math.sin(t),
      k = 1 - c,
      l = Math.hypot(x, y, z);
    x /= l;
    y /= l;
    z /= l;
    return [k * x * x + c, k * x * y + s * z, k * x * z - s * y, k * x * y - s * z, k * y * y + c, k * y * z + s * x, k * x * z + s * y, k * y * z - s * x, k * z * z + c];
  };
  const AX = [[1, .18, 0], [-.35, 1, 0], [1, 1, 0]];
  /* s: turn [three angles], spin [three], yaw, pitch, glow, arc start, arc length */
  const draw = s => {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const C = mul(ax(1, 0, 0, s.pitch || 0), ax(0, 1, 0, s.yaw || 0));
    const Ms = RG.map((_, i) => mul(mul(C, ax(...AX[i], s.turn[i])), ax(0, 0, 1, s.spin[i])));
    gl.uniform1f(U.Z, 6.4);
    gl.uniform1f(U.S, .80);
    gl.uniform1f(U.G, s.glow || 0);
    gl.uniform1f(U.A0, s.a0 || 0);
    gl.uniform1f(U.A1, s.a1 || 0);
    gl.uniform1i(U.X, 0);
    gl.uniform3fv(U.m, Ms.flatMap(q => [q[6], q[7], q[8]]));
    const go = (g, M, K, me, B) => {
      gl.uniformMatrix3fv(U.M, false, M);
      gl.uniform1i(U.K, K);
      gl.uniform1i(U.Me, me);
      gl.uniform1f(U.B, B);
      gl.bindVertexArray(g.a);
      gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
    };
    go(MS[0], Ms[0], 0, 0, 180);
    go(MS[1], Ms[1], 1, 1, 0);
    go(MS[2], Ms[2], 0, 2, 60);
    const Q = mul(C, ax(0, 1, 0, .2 + (s.core || 0)));
    go(BZ, Q, 0, 3, 0);
    go(CO, Q, 2, 3, 0);
  };
  return {
    draw,
    kill() {
      const e = gl.getExtension('WEBGL_lose_context');
      if (e) e.loseContext();
    }
  };
};

export { ENG3D };
