/**
 * The disc behind the phones: a living sun that is covered like an eclipse and comes out as the moon.
 * One small WebGL canvas. The moon's ground (craters, seas) is computed once into a texture; after
 * that a frame costs one square of pixels.
 */
export type Disc = { draw: (seconds: number, moon: number, dusk: number) => void; stop: () => void }

/** How far the canvas reaches, in radii of the disc: the light around it needs the room. */
export const REACH = 2

const QUAD = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}'
const NOISE = `
precision highp float;
varying vec2 v;
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}
`
const GROUND = `${NOISE}
// x: height, y: the bright dust thrown out around young craters
vec2 pits(vec3 p,float size,float keep){vec3 q=p*size,i=floor(q);vec2 o=vec2(0.);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
  vec3 c=i+vec3(x,y,z);vec3 r=h3(c);if(r.x>keep)continue;
  float w=mix(.16,.46,r.y*r.y);float d=length(q-c-.25-.5*h3(c+9.))/w;
  if(d<2.6){o.x+=(d<1.?(d*d-1.)*.9:0.)*w+exp(-(d-1.)*(d-1.)*14.)*.42*w;o.y+=step(.82,r.z)*exp(-d*1.1)*.8;}}
 return o;}
vec2 land(vec3 p){vec2 a=pits(p,2.1,.5),b=pits(p+3.1,4.6,.6),c=pits(p+8.7,10.,.62),d=pits(p+5.3,22.,.6);
 return vec2(a.x/2.1+b.x/4.6+c.x/10.+d.x/22.+fbm(p*9.)*.03,a.y*.5+b.y*.6+c.y*.35);}
void main(){vec2 p=v;float r=min(length(p),.999);p=length(v)>.999?v/length(v)*.999:v;
 vec3 n=vec3(p,sqrt(1.-r*r));float e=.0035;vec2 h=land(n);
 vec3 tx=normalize(vec3(n.z,0.,-n.x)),ty=cross(n,tx);
 float gx=(land(normalize(n+tx*e)).x-h.x)/e,gy=(land(normalize(n+ty*e)).x-h.x)/e;
 float sea=smoothstep(.47,.6,fbm(n*1.55+vec3(2.2,5.1,.4))+.07*fbm(n*6.));
 float tone=.8-.3*sea+.16*(fbm(n*13.)-.5)+h.y*.3+clamp(h.x,-.1,.1)*.5;
 gl_FragColor=vec4(gx*.25+.5,gy*.25+.5,tone*.8,1.);}`
const SKY = `${NOISE}
uniform float t,m,dusk;uniform sampler2D ground;
vec3 fire(vec3 n){vec3 q=vec3(n.x*cos(t*.035)+n.z*sin(t*.035),n.y,n.z*cos(t*.035)-n.x*sin(t*.035));
 vec3 w=vec3(fbm(q*3.+t*.05),fbm(q*3.+4.+t*.04),fbm(q*3.+9.));
 float big=fbm(q*4.2+w*1.7),cell=noise(q*26.+w*5.+vec3(0.,t*.22,0.)),vein=1.-abs(2.*fbm(q*7.5+w*2.4-t*.03)-1.);
 float heat=.34+.5*big+.14*cell+.34*pow(vein,5.)-.5*smoothstep(.64,.74,fbm(q*2.7+13.));
 heat=heat*mix(.5,1.08,pow(n.z,.5))+n.y*.08;
 vec3 c=mix(vec3(.72,.16,.03),vec3(1.,.47,.13),smoothstep(.16,.46,heat));
 c=mix(c,vec3(1.,.74,.34),smoothstep(.42,.68,heat));c=mix(c,vec3(1.,.95,.74),smoothstep(.66,.98,heat));
 return mix(c,c*vec3(1.,.74,.56),dusk*.55);}
vec3 stone(vec2 p,vec3 n){vec4 g=texture2D(ground,p*.5+.5);
 vec3 tx=normalize(vec3(n.z,0.,-n.x)),ty=cross(n,tx);vec2 s=(g.xy-.5)*4.;
 vec3 b=normalize(n-(tx*s.x+ty*s.y)*.62);
 float a=mix(2.75,.62,smoothstep(.3,1.,m));vec3 l=normalize(vec3(-sin(a),.3,cos(a)));
 float day=smoothstep(-.06,.16,dot(n,l));float lit=pow(max(dot(b,l),0.),.72)*day;
 vec3 c=vec3(1.,.975,.93)*(g.z/.8)*lit*1.18;
 return c+vec3(.05,.065,.13)*(.5+g.z);}
void main(){vec2 p=v*${REACH.toFixed(1)};float r=length(p),px=${REACH.toFixed(1)}/450.;
 float disc=1.-smoothstep(1.-px*1.6,1.+px*.4,r);
 float front=mix(-1.5,1.5,smoothstep(0.,.62,m)),x=p.x*.94-p.y*.34+(fbm(vec3(p*2.4,t*.1))-.5)*.16;
 float shade=m<=0.?0.:m>=1.?1.:1.-smoothstep(front-.05,front+.05,x);
 vec3 c=vec3(0.);
 if(disc>0.){vec3 n=vec3(p,sqrt(max(1.-r*r,.0001)));
  if(shade<1.)c+=fire(n)*(1.-shade);
  if(shade>0.)c+=stone(p,n)*shade;
  if(m>0.&&m<1.)c+=vec3(1.,.42,.1)*exp(-abs(x-front)*13.)*.8*(1.-smoothstep(.55,.7,m));}
 // The light around it: flames and long rays for the sun, a cold still ring for the moon.
 float o=max(r-1.,0.);vec2 d=p/max(r,.001);
 float ray=fbm(vec3(d*2.6,t*.05))*.7+fbm(vec3(d*8.,t*.07+o*1.4))*.5;
 float edge=smoothstep(${REACH.toFixed(1)},${(REACH * 0.62).toFixed(2)},r);
 float sun=(exp(-o*3.1)*(.24+.5*ray)+exp(-o*15.)*.5)*(1.-smoothstep(.5,.85,m));
 float ring=(exp(-o*3.4)*.2+exp(-o*16.)*.26)*smoothstep(.55,1.,m);
 vec3 warm=mix(vec3(1.,.6,.25),vec3(1.,.42,.17),clamp(o*1.6+dusk*.3,0.,1.));
 float glow=(sun+ring)*edge*(1.-disc);
 gl_FragColor=vec4(c*disc+(warm*sun+vec3(.72,.79,1.)*ring)*edge*(1.-disc),min(1.,disc+glow));}`

export function openDisc(canvas: HTMLCanvasElement, onLost: () => void): Disc | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = (fragment: string) => {
    const made = gl.createProgram()!
    for (const [kind, text] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(made, shader)
      gl.deleteShader(shader)
    }
    gl.bindAttribLocation(made, 0, 'a')
    gl.linkProgram(made)
    return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null
  }
  const ground = program(GROUND)
  const sky = program(SKY)
  if (!ground || !sky) return null

  const side = Math.round(Math.min(900, canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 1.6))) || 600
  canvas.width = canvas.height = side
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  // The ground of the moon, once.
  const fine = side > 620 ? 1024 : 512
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fine, fine, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  const target = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0)
  gl.viewport(0, 0, fine, fine)
  gl.useProgram(ground)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(target)

  gl.viewport(0, 0, side, side)
  gl.useProgram(sky)
  const [t, m, dusk] = ['t', 'm', 'dusk'].map((name) => gl.getUniformLocation(sky, name))
  let last = ''
  let drawnAt = -1
  const lost = (event: Event) => {
    event.preventDefault()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)
  return {
    draw(seconds, moon, down) {
      const key = `${moon.toFixed(3)}/${down.toFixed(2)}`
      // The moon keeps still; the sun is slow enough for thirty pictures a second.
      if (key === last && (moon >= 1 || seconds - drawnAt < 0.03)) return
      last = key
      drawnAt = seconds
      gl.uniform1f(t!, seconds)
      gl.uniform1f(m!, moon)
      gl.uniform1f(dusk!, down)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    stop() {
      canvas.removeEventListener('webglcontextlost', lost)
    },
  }
}
