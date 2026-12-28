import { noiseLayer, skyGLSL, sunGLSL, waterGLSL } from './shared'

const head = `
  precision highp float;
  precision highp sampler2D;
  precision highp sampler2DArray;
  in vec2 uv;
  out vec4 result;
`
export const fullscreenVertex = `
  out vec2 uv;
  void main() {
    uv = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`
const depthGLSL = `
  uniform sampler2D depthMap;
  uniform mat4 inverseProjection;
  uniform vec2 clip;
  float linearDepth(float d) { return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }
  vec3 viewAt(vec2 p, float d) {
    vec4 v = inverseProjection * vec4(vec3(p, d) * 2. - 1., 1.);
    return v.xyz / v.w;
  }
  vec3 viewAt(vec2 p) { return viewAt(p, textureLod(depthMap, p, 0.).r); }
`
const noiseGLSL = `
  uniform float frame;
  float dither(vec2 p) {
    return fract(52.9829189 * fract(dot(p + 5.588238 * mod(frame, 16.), vec2(.06711056, .00583715))));
  }
`

// Half resolution. Red: horizon-based ambient visibility. Green: a short
// ray march towards the sun for the contact shadows the shadow map can't resolve.
export const occlusionFragment = head + depthGLSL + noiseGLSL + `
  uniform mat4 projection;
  uniform vec3 sunView;
  uniform vec2 size;
  uniform float pixelScale;
  uniform int samples;
  uniform bool contact;
  vec3 faceNormal(vec3 p, vec2 at) {
    vec2 e = 1. / size;
    vec3 l = p - viewAt(at - vec2(e.x, 0.)), r = viewAt(at + vec2(e.x, 0.)) - p;
    vec3 b = p - viewAt(at - vec2(0., e.y)), t = viewAt(at + vec2(0., e.y)) - p;
    return normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  }
  void main() {
    float d = textureLod(depthMap, uv, 0.).r;
    vec3 p = viewAt(uv, d);
    float distance = -p.z;
    if (d >= 1. || distance > 170.) { result = vec4(1., 1., distance, 1.); return; }
    vec3 n = faceNormal(p, uv);
    float noise = dither(gl_FragCoord.xy);
    // Widen the search with distance so far buildings keep their form.
    float radius = clamp(distance * .045, .85, 3.2);
    float reach = min(radius * pixelScale / distance, .16);
    float hidden = 0.;
    for (int i = 0; i < 8; i++) {
      if (i >= samples) break;
      float t = (float(i) + noise) / float(samples);
      float a = float(i) * 2.3999632 + noise * 6.2831853;
      vec2 offset = vec2(cos(a), sin(a) * size.x / size.y) * reach * (t * t * .92 + .03);
      vec3 q = viewAt(uv + offset) - p;
      float l2 = dot(q, q);
      float rise = max(dot(q, n) - .012 * distance * .3 - .015, 0.) / sqrt(l2 + .0001);
      hidden += rise * max(0., 1. - l2 / (radius * radius));
    }
    float visibility = clamp(1. - 2.5 * hidden / float(samples), 0., 1.);

    float shadow = 1.;
    float facing = dot(n, sunView);
    if (contact && facing > .02 && distance < 90.) {
      float span = clamp(distance * .035, .45, 1.6);
      vec3 start = p + n * (.012 + distance * .0016);
      for (int i = 0; i < 10; i++) {
        float t = (float(i) + noise) / 10.;
        vec3 q = start + sunView * span * t * t;
        vec4 c = projection * vec4(q, 1.);
        vec2 at = c.xy / c.w * .5 + .5;
        if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) break;
        float gap = -q.z - linearDepth(textureLod(depthMap, at, 0.).r);
        if (gap > .006 + distance * .0006 && gap < .3 + distance * .012) { shadow = t * t * .55; break; }
      }
      shadow = mix(1., shadow, smoothstep(.02, .22, facing) * (1. - smoothstep(60., 90., distance)));
    }
    result = vec4(visibility, shadow, distance, 1.);
  }
`

const velocityGLSL = `
  uniform sampler2D velocityMap;
  uniform mat4 reproject;
  uniform vec2 jitterOffset;
  // Objects write their own motion. Everything else follows from the camera.
  vec2 motionAt(vec2 at, float d) {
    vec2 v = textureLod(velocityMap, at, 0.).rg;
    if (v.x < .9) return v;
    vec4 before = reproject * vec4(vec3(at, d) * 2. - 1., 1.);
    return at - jitterOffset - (before.xy / before.w * .5 + .5);
  }
`

// Depth-aware 4x4 box, matching the noise footprint.
export const denoiseFragment = head + velocityGLSL + `
  uniform sampler2D source, history, depthMap;
  uniform float historyWeight;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy), limit = textureSize(source, 0) - 1;
    float depth = texelFetch(source, at, 0).b;
    vec3 sum = vec3(0.);
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
      vec3 s = texelFetch(source, clamp(at + ivec2(x, y), ivec2(0), limit), 0).rgb;
      float w = max(0., 1. - abs(s.b - depth) / (.06 + depth * .03)) + .0001;
      sum += vec3(s.rg, 1.) * w;
    }
    vec2 visible = sum.rg / sum.b;
    // A thin blade can fall between the rays for a whole frame. Filter its
    // shadow before the colour pass clamps away that history as an outlier.
    if (historyWeight > 0. && depth < 16.) {
      vec2 motion = motionAt(uv, textureLod(depthMap, uv, 0.).r);
      vec2 before = uv - motion;
      float speed = length(motion * vec2(limit + 1));
      if (speed < 3. && all(lessThan(abs(before - .5), vec2(.5)))) {
        vec3 past = textureLod(history, before, 0.).rgb;
        // Reject newly exposed surfaces and fade out on fast pans.
        float trust = 1. - smoothstep(.02, .08, abs(past.b - depth));
        trust *= 1. - smoothstep(.5, 3., speed);
        trust *= 1. - smoothstep(8., 16., depth);
        visible = mix(visible, past.rg, historyWeight * trust);
      }
    }
    result = vec4(visible, depth, 1.);
  }
`

// Apply occlusion, then trace reflections for water and polished floors.
export const compositeFragment = head + noiseLayer + depthGLSL + noiseGLSL + `
  uniform sampler2D scene, occlusion;
  uniform sampler2DArray surfaces;
  uniform mat4 projection, cameraWorld;
  uniform float seconds, blood;
  uniform vec3 fogColor;
  uniform int steps;
  ${sunGLSL}
  ${skyGLSL}
  ${waterGLSL}
  vec2 occlude(float depth) {
    // Pick half-resolution texels on the same surface to keep edges crisp.
    vec2 size = vec2(textureSize(occlusion, 0));
    vec2 f = uv * size - .5, base = floor(f);
    f -= base;
    vec3 sum = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i & 1, i >> 1);
      vec3 s = texelFetch(occlusion, clamp(ivec2(base + o), ivec2(0), ivec2(size) - 1), 0).rgb;
      vec2 b = mix(1. - f, f, o);
      float w = b.x * b.y / (.02 + abs(s.b - depth) / depth) + .00001;
      sum += vec3(s.rg, 1.) * w;
    }
    return sum.rg / sum.b;
  }
  vec4 trace(vec3 origin, vec3 ray, float noise) {
    float reach = clamp(-origin.z * 1.6, 12., 90.);
    float last = 0.;
    for (int i = 1; i <= 16; i++) {
      if (i > steps) break;
      float t = (float(i) - noise * .7) / float(steps);
      t *= t * reach;
      vec3 q = origin + ray * t;
      vec4 c = projection * vec4(q, 1.);
      if (c.w <= .1) break;
      vec2 at = c.xy / c.w * .5 + .5;
      if (at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.) break;
      float gap = -q.z - linearDepth(textureLod(depthMap, at, 0.).r);
      if (gap > 0. && gap < (t - last) * 1.5 + .5) {
        float lo = last, hi = t;
        for (int j = 0; j < 5; j++) {
          float mid = (lo + hi) * .5;
          vec4 m = projection * vec4(origin + ray * mid, 1.);
          at = m.xy / m.w * .5 + .5;
          float g = -(origin + ray * mid).z - linearDepth(textureLod(depthMap, at, 0.).r);
          if (g > 0.) hi = mid; else lo = mid;
        }
        vec2 border = smoothstep(vec2(0.), vec2(.09), at) * smoothstep(vec2(0.), vec2(.09), 1. - at);
        return vec4(textureLod(scene, at, 0.).rgb, border.x * border.y);
      }
      last = t;
    }
    return vec4(0.);
  }
  void main() {
    vec4 color = texelFetch(scene, ivec2(gl_FragCoord.xy), 0);
    float d = texelFetch(depthMap, ivec2(gl_FragCoord.xy), 0).r;
    if (d >= 1.) { result = vec4(color.rgb, 1.); return; }
    vec3 p = viewAt(uv, d);
    float distance = -p.z;
    float haze = smoothstep(4., 236., distance);
    vec2 visible = occlude(distance);
    // Bright emitters keep their energy. Haze sits in front of the occlusion.
    float emitter = smoothstep(1.6, 3.2, max(color.r, max(color.g, color.b)));
    float strength = (1. - haze) * (1. - emitter);
    vec3 tint = clamp(color.rgb / (max(color.r, max(color.g, color.b)) + .001), 0., 1.);
    vec3 ambient = mix(vec3(visible.r), pow(vec3(visible.r), 1. - .45 * tint), .8);
    float mirror = clamp(1. - color.a, 0., 1.);
    color.rgb *= mix(vec3(1.), ambient * mix(1., visible.g, .58), strength * (1. - .7 * mirror));

    if (mirror > .02) {
      vec3 world = (cameraWorld * vec4(p, 1.)).xyz;
      vec3 view = normalize(world - cameraWorld[3].xyz);
      bool water = mirror > .92;
      vec3 n = water ? waterNormal(world.xz, seconds, .34 / (1. + distance * .012)) : vec3(0., 1., 0.);
      vec3 ray = reflect(view, n);
      ray.y = abs(ray.y);
      vec3 reflected = skyGradient(ray, blood);
      vec4 cloud = skyClouds(ray, blood, seconds, 0.);
      reflected = mix(reflected, cloud.rgb, cloud.a * .8);
      float noise = dither(gl_FragCoord.xy);
      vec3 rayView = (vec4(ray, 0.) * cameraWorld).xyz;
      vec4 hit = trace(p + vec3(0., .02, 0.), rayView, noise);
      reflected = mix(reflected, hit.rgb, hit.a);
      float facing = clamp(dot(-view, n), 0., 1.);
      float fresnel = water ? .03 + .97 * pow(1. - facing, 5.) : .06 + .94 * pow(1. - facing, 5.);
      if (water) {
        vec3 half_ = normalize(SUN - view);
        vec3 glint = normalize(vec3(n.x * 2.2, n.y, n.z * 2.2));
        float sparkle = pow(max(dot(glint, half_), 0.), 420.) * 16.;
        reflected += vec3(1., .88, .66) * sparkle * (1. - blood) * (1. - hit.a);
        fresnel = min(fresnel * 1.35 + .05, .92);
      } else fresnel *= mirror;
      color.rgb = mix(color.rgb, reflected, fresnel * (1. - haze * .85));
    }
    result = vec4(min(color.rgb, vec3(60.)), 1.);
  }
`

export const temporalFragment = head + velocityGLSL + `
  uniform sampler2D scene, history, depthMap;
  uniform vec2 jitter;
  uniform float reset;
  vec3 encode(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); }
  vec3 decode(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .002); }
  vec3 toYCoCg(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
  vec3 toRGB(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
  // Five bilinear taps approximate a Catmull-Rom filter and keep history sharp.
  vec3 sampleHistory(vec2 at) {
    vec2 size = vec2(textureSize(history, 0)), p = at * size, c = floor(p - .5) + .5, f = p - c;
    vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
    vec2 a = (c - 1.) / size, b = (c + w2 / w12) / size, e = (c + 2.) / size;
    vec4 s = vec4(encode(texture(history, vec2(b.x, a.y)).rgb), 1.) * w12.x * w0.y
      + vec4(encode(texture(history, vec2(a.x, b.y)).rgb), 1.) * w0.x * w12.y
      + vec4(encode(texture(history, b).rgb), 1.) * w12.x * w12.y
      + vec4(encode(texture(history, vec2(e.x, b.y)).rgb), 1.) * w3.x * w12.y
      + vec4(encode(texture(history, vec2(b.x, e.y)).rgb), 1.) * w12.x * w3.y;
    return max(s.rgb / s.a, 0.);
  }
  // The history is larger than the scene. Each jittered frame lands between the
  // samples of the last, so detail accumulates at the full output size.
  void main() {
    ivec2 limit = textureSize(scene, 0) - 1;
    vec2 size = vec2(limit + 1), output_ = vec2(textureSize(history, 0)), ratio = output_ / size;
    vec2 p = uv * size;
    ivec2 at = ivec2(p);
    vec3 now = vec3(0.), wide = vec3(0.), mean = vec3(0.), square = vec3(0.);
    float nearest = 1., total = 0., spreadTotal = 0., closest = 0.;
    ivec2 front = at;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec2 q = clamp(at + ivec2(x, y), ivec2(0), limit);
      vec3 s = encode(texelFetch(scene, q, 0).rgb);
      // Distance from this output pixel to the jittered sample.
      vec2 o = vec2(at + ivec2(x, y)) + .5 - jitter - p;
      float soft = exp(-1.15 * dot(o, o));
      float sharp = exp(-2.3 * dot(o * ratio, o * ratio));
      now += s * sharp;
      total += sharp;
      closest = max(closest, sharp);
      wide += s * soft;
      spreadTotal += soft;
      vec3 c = toYCoCg(s);
      mean += c;
      square += c * c;
      // The four direct neighbours are enough to find the edge in front.
      if (x * y == 0) {
        float d = texelFetch(depthMap, q, 0).r;
        if (d < nearest) { nearest = d; front = q; }
      }
    }
    now /= total;
    wide /= spreadTotal;
    mean /= 9.;
    vec3 spread = sqrt(max(square / 9. - mean * mean, 0.));
    vec2 motion = motionAt((vec2(front) + .5) / size, nearest);
    vec2 before = uv - motion;
    if (reset > .5 || before.x < 0. || before.y < 0. || before.x > 1. || before.y > 1.) {
      result = vec4(decode(wide), 1.);
      return;
    }
    vec3 past = toYCoCg(sampleHistory(before));
    float moving = clamp(length(motion * output_) * .25, 0., 1.);
    vec3 extent = spread * mix(1.5 + .6 * (ratio.x - 1.), .9, moving) + .0005;
    vec3 offset = past - mean, unit = abs(offset / extent);
    float over = max(unit.x, max(unit.y, unit.z));
    if (over > 1.) past = mean + offset / over;
    // Trust a frame less where none of its samples fell close to this pixel.
    float weight = mix(.085 * mix(1., closest, .85), .24, moving);
    // Without usable history, a smooth sample beats a sharp but blocky one.
    float fresh = max(moving * .55, clamp((over - 1.) * .5, 0., 1.));
    result = vec4(decode(mix(toRGB(past), mix(now, wide, fresh), weight)), 1.);
  }
`

export const downsampleFragment = head + `
  uniform sampler2D source;
  uniform float first;
  vec3 tap(vec2 o) {
    vec3 c = texture(source, uv + o / vec2(textureSize(source, 0))).rgb;
    if (first > .5) {
      // Soft threshold, with a weight that stops single hot pixels flickering.
      float l = max(c.r, max(c.g, c.b));
      c *= smoothstep(1.05, 2.6, l) / (1. + l * .12);
    }
    return c;
  }
  void main() {
    vec3 c = tap(vec2(0.)) * .25;
    c += (tap(vec2(-1.)) + tap(vec2(1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., -1.))) * .125;
    c += (tap(vec2(-2., 0.)) + tap(vec2(2., 0.)) + tap(vec2(0., -2.)) + tap(vec2(0., 2.))) * .0625;
    result = vec4(c, 1.);
  }
`
export const upsampleFragment = head + `
  uniform sampler2D source;
  void main() {
    vec2 e = 1. / vec2(textureSize(source, 0));
    vec3 c = texture(source, uv).rgb * 4.;
    c += (texture(source, uv + vec2(e.x, 0.)).rgb + texture(source, uv - vec2(e.x, 0.)).rgb
      + texture(source, uv + vec2(0., e.y)).rgb + texture(source, uv - vec2(0., e.y)).rgb) * 2.;
    c += texture(source, uv + e).rgb + texture(source, uv - e).rgb
      + texture(source, uv + vec2(e.x, -e.y)).rgb + texture(source, uv + vec2(-e.x, e.y)).rgb;
    result = vec4(c / 16., 1.);
  }
`

// Motion blur, bloom, sharpening, tone curve and grade in one full-size pass.
export const finishFragment = head + velocityGLSL + noiseGLSL + `
  uniform sampler2D scene, bloom, depthMap;
  uniform float shutter, blood, exposure;
  vec3 filmic(vec3 c) {
    // Curve each channel on its own as well. The ACES transforms alone bleach
    // skies and turn teal into blue, so blend the two for film-like highlights
    // without losing the painted hues.
    vec3 k = c * .74;
    vec3 vivid = clamp(k * (2.51 * k + .03) / (k * (2.43 * k + .59) + .14), 0., 1.);
    // Stephen Hill's fit of the ACES reference and output transforms.
    c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c;
    c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081);
    c = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c;
    return mix(clamp(c, 0., 1.), vivid, .7);
  }
  void main() {
    vec2 texel = 1. / vec2(textureSize(scene, 0));
    vec3 color = texture(scene, uv).rgb;
    vec2 motion = shutter > 0. ? motionAt(uv, textureLod(depthMap, uv, 0.).r) * shutter : vec2(0.);
    float amount = length(motion / texel);
    if (amount > 1.5) {
      motion *= min(1., .022 / length(motion));
      float start = dither(gl_FragCoord.xy) - .5;
      vec3 sum = color;
      for (int i = 0; i < 8; i++) sum += texture(scene, uv + motion * ((float(i) + .5 + start) / 8. - .5)).rgb;
      color = mix(color, sum / 9., smoothstep(1.5, 4., amount));
    } else {
      vec3 n = texture(scene, uv + vec2(0., texel.y)).rgb, s = texture(scene, uv - vec2(0., texel.y)).rgb;
      vec3 e = texture(scene, uv + vec2(texel.x, 0.)).rgb, w = texture(scene, uv - vec2(texel.x, 0.)).rgb;
      vec3 lo = min(color, min(min(n, s), min(e, w))), hi = max(color, max(max(n, s), max(e, w)));
      color = clamp(color + (color * 4. - n - s - e - w) * .14, lo * .92, hi * 1.06);
    }
    color += texture(bloom, uv).rgb * .11;
    vec2 q = uv - .5;
    color *= exposure * (1. - .42 * dot(q, q));
    color = filmic(color);
    // Cool the shadows, warm the highlights and restore the storybook palette.
    float l = dot(color, vec3(.2126, .7152, .0722));
    color = mix(vec3(l), color, 1.16);
    color *= mix(vec3(.965, .99, 1.05), vec3(1.025, 1.005, .965), smoothstep(.02, .6, l));
    color = clamp(color, 0., 1.);
    color = mix(color * 12.92, 1.055 * pow(color, vec3(1. / 2.4)) - .055, step(.0031308, color));
    color += (dither(gl_FragCoord.xy) - .5) / 255.;
    result = vec4(color, 1.);
  }
`

export const motionVertex = `
  in mat4 current;
  in mat4 previous;
  uniform mat4 currentView, previousView, jittered;
  out vec4 a;
  out vec4 b;
  out float depth;
  void main() {
    vec4 now = current * vec4(position, 1.), then = previous * vec4(position, 1.);
    // A recycled instance slot can jump to another character. Ignore the leap.
    if (distance(current[3].xyz, previous[3].xyz) > 1.4) then = now;
    a = currentView * now;
    b = previousView * then;
    gl_Position = jittered * now;
    depth = gl_Position.w;
  }
`
export const motionFragment = `
  precision highp float;
  uniform sampler2D depthMap;
  uniform vec2 clip, size;
  in vec4 a;
  in vec4 b;
  in float depth;
  out vec4 result;
  void main() {
    float d = textureLod(depthMap, gl_FragCoord.xy / size, 0.).r;
    float surface = clip.x * clip.y / (clip.y - d * (clip.y - clip.x));
    if (depth > surface + .04 + surface * .01) discard;
    result = vec4((a.xy / a.w - b.xy / b.w) * .5, 0., 1.);
  }
`

