// Flowing magma with a bright, winding vein. `stream` holds the signed
// position across the bed and the distance along it.
export const magmaGLSL = `
  vec3 magma(vec2 stream, float time) {
    float u = stream.x;
    float v = stream.y*.87-time*1.65;
    float vein = u + .20*sin(v*.65) + .09*sin(v*1.33+u*5.);
    float width = .20 + .095*cos(v*1.31);
    float hot = 1.-smoothstep(width-.035,width,abs(vein));
    float streak = 1.-smoothstep(.03,.07,abs(vein-.53-.1*cos(v*1.8)));
    vec3 melt = mix(vec3(1.,.22,.004),vec3(.82,.043,.005),smoothstep(.46,1.,abs(u)));
    return mix(melt * 1.5,vec3(4.2,1.9,.12),max(hot,.65*streak));
  }
`
