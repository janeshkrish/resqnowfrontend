export const VERTEX = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";

/**
 * ResQNow's red light around the edge of the screen. One pass, one triangle: the distance to the edge sets how strong
 * the light is, and slow noise gives it its uneven, living thickness. Everything past the light's reach returns early,
 * so on a phone most of the screen costs nothing.
 *
 * R the screen in CSS pixels · D drawing pixels per CSS pixel · rad corner radius · O where "Hey ResQNow" was heard ·
 * T the finger, tp its pull · K, tr, ta a tap's ring · en strength, w width, gat how gathered (thinking), low how much
 * it rests at the bottom · lvl the voice · ph, tt how far round and along it has moved · wv, wa the waking wave.
 */
export const FRAGMENT = `precision highp float;
uniform vec2 R, O, T, K;
uniform float tp, tr, ta, D, rad, ph, tt, en, w, lvl, gat, low, wv, wa;
float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  vec2 p = gl_FragCoord.xy / D; p.y = R.y - p.y;
  vec2 c = p - R * .5, q = abs(c) - (R * .5 - rad);
  float d = max(-(length(max(q, 0.)) + min(20. * log(exp(max(q.x, -600.) / 20.) + exp(max(q.y, -600.) / 20.)), 0.) - rad), 0.);
  /* square corners: the light pools softly into them instead of following a curve */
  if (rad < 1.) { vec2 edges = min(p, R - p); d = max(-9. * log(exp(-min(edges.x, 700.) / 9.) + exp(-min(edges.y, 700.) / 9.)), 0.); }
  vec2 tv = p - T; float lean = tp * exp(-dot(tv, tv) / 19000.);
  float bow = smoothstep(.35, 1., p.y / R.y) * (1. - .75 * pow(abs(c.x) / (R.x * .5), 2.));
  float most = w * 1.7 + low * bow * 3. + lvl * (6.5 + 15. * bow) + lean * 6.5;
  if (wa < .002 && ta < .002 && d > 5. * (most * 1.3 + 4.)) { gl_FragColor = vec4(0.); return; }
  float ang = atan(c.y / R.y, c.x / R.x);
  vec2 a1 = vec2(cos(ang - ph), sin(ang - ph)), a2 = vec2(cos(ang + ph * .62), sin(ang + ph * .62));
  float s1 = n3(vec3(a1 * 1.7 + 9., tt * .22));
  float s2 = n3(vec3(a2 * 2.9 + 31., tt * .3));
  float s3 = n3(vec3(c * .011 + 50., tt * .55));
  float lobe = smoothstep(.22, .82, s1 * .55 + s2 * .45);
  /* thinking: the light draws together into two soft comets that travel the edge */
  float h = fract((ph * 1.35 - ang) / 6.2831853), h2 = fract(h + .5);
  float comet = exp(-h * 5.) * smoothstep(0., .12, h) + exp(-h2 * 5.) * smoothstep(0., .12, h2);
  lobe = mix(lobe, clamp(comet * 1.9, 0., 1.15), gat);
  /* it leans toward a finger: the nearest part of the edge fills out and warms */
  lobe = mix(lobe, 1.12, lean * .8);
  float W = w * (.3 + 1.2 * lobe) + low * bow * 3. + lvl * (1.5 + 5. * s3 + 15. * bow * (.5 + .5 * s2)) + lean * 6.5;
  float body = exp(-pow(d / W, 1.55));
  float haze = exp(-d / (W * 1.3 + 4.));
  float rim = exp(-d / (1.3 + 1.5 * lobe + 1.6 * lvl));
  float a = 1. - (1. - body * (.6 + .36 * lobe)) * (1. - haze * (.16 + .1 * lobe)) * (1. - rim * .62);
  vec3 fringe = vec3(1., .13, .235), red = vec3(.85, .095, .185), deep = vec3(.64, .06, .125), blush = vec3(1., .6, .645);
  vec3 col = mix(fringe, red, smoothstep(.3, .9, a));
  col = mix(col, deep, smoothstep(.6, .98, a) * (1. - smoothstep(.15, .55, s2)) * .6);
  /* a lighter thread that runs inside the red, as light does in a glass tube */
  float run = smoothstep(.5, .95, n3(vec3(a1 * 2.6 + 70., tt * .45)) + .2 * lobe + .12 * lvl);
  float at = W * (.3 + .28 * s3), thick = 1.6 + W * .34;
  col = mix(col, blush, run * exp(-pow((d - at) / thick, 2.)) * .72);
  float dist = distance(p, O);
  a *= clamp(en + lean * .85, 0., 1.) * (1. - smoothstep(wv - 150., wv + 20., dist));
  /* the moment it wakes: one ring of light runs out from where it was heard */
  float ring = exp(-pow((dist - wv) / 54., 2.)), lip = exp(-pow((dist - wv - 20.) / 17., 2.));
  float wob = .72 + .28 * n3(vec3(c * .009, tt * .6));
  float aw = wa * (ring * .17 * wob + lip * .13);
  col = mix(col, mix(fringe, blush, lip * .6 + .1), aw / max(a + aw, 1e-4));
  a = 1. - (1. - a) * (1. - aw);
  /* a tap sends one thin ring out from what was tapped */
  float kd = distance(p, K), at2 = ta * (exp(-pow((kd - tr) / 13., 2.)) * .15 + exp(-pow((kd - tr - 5.) / 4., 2.)) * .13);
  col = mix(col, mix(fringe, blush, .35), at2 / max(a + at2, 1e-4));
  a = 1. - (1. - a) * (1. - at2);
  float dith = (h3(vec3(gl_FragCoord.xy, mod(tt * 60., 97.))) - .5) / 255.;
  a = clamp(a + dith * 1.6 * step(.002, a), 0., 1.);
  gl_FragColor = vec4(clamp(col * a + dith * step(.002, a), 0., a), a);
}`;
