// Directions are measured in the two panoramas. Light and passing weather
// move independently of the rocks, cabin, sail and mountain silhouettes.
export const terraceSky=/* glsl */`
varying vec3 ray;
uniform sampler2D viewMap;
uniform float seconds,loaded;
uniform bool sea;
uniform vec4 solar; // daylight, gold, altitude, azimuth progress

float hash(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p){
  vec2 a=floor(p),b=fract(p); b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float stars(vec2 uv){
  vec2 v=uv*vec2(167.,57.),p=floor(v);
  float id=hash(p);
  float r=length(fract(v)-.2-.6*vec2(hash(p+12.),hash(p-9.)));
  return step(.925,id)*(1.-smoothstep(.013,.055+.065*id,r))*(.53+.22*sin(id*515.+seconds*1.7));
}
vec3 swell(vec2 uv,vec3 ink,vec3 c,float sunX,float day,float warm,float moon){
  float u=uv.x,v=uv.y;
  // Perspective compresses distant wave fronts towards the waterline.
  float depth=clamp(.594-v,0.,.45);
  float surf=smoothstep(.19,.29,v)*(1.-smoothstep(.59,.594,v));
  if(surf<=0.)return c;
  float water=smoothstep(-.01,.065,ink.b-ink.r)+smoothstep(.37,.73,ink.b);
  float mask=surf*min(1.,water);
  float t=seconds;
  float line=log(1.+depth*32.)*18.-t*2.9;
  float spray=noise2(vec2(u*109.+t*.67,line*1.21));
  float wind=sin(47.*u+t*.62)+.6*sin(u*81.-t*1.2)+spray*1.42;
  float roll=sin(line+wind)+.44*sin(1.91*line-u*77.+t*.73);
  float textureWave=2.*noise2(vec2(319.*u+wind+t,469.*v+line*1.6))-1.;
  float foam=smoothstep(.68,1.57,roll+.26*textureWave);
  float trough=smoothstep(.6,1.3,-roll);
  c*=1.+mask*(.23*roll-.1*trough);
  c+=mask*foam*spray*(.13+.58*ink.b)*vec3(.54,.78,.84)*(.081+day*.91);
  float spread=.011+depth*.32;
  float path=exp(-abs(u-sunX+textureWave*spread*.43)/spread);
  float fleck=pow(max(0.,.62*roll+.54*textureWave),4.);
  vec3 glitter=mix(vec3(.26,.48,.81)*moon,vec3(1.,.82,.56),day);
  glitter=mix(glitter,vec3(1.,.48,.095),warm);
  c+=mask*glitter*(path*(.09+1.43*fleck)+.065*fleck);
  return c;
}
void main(){
  vec3 dir=normalize(ray);
  float yaw=atan(dir.x,-dir.z),pitch=asin(clamp(dir.y,-1.,1.));
  float u=1.-abs(mod((sea?.385:.48)+yaw/1.5707963,2.)-1.);
  float v=(sea?.387:.445)+pitch/(sea?.549:.498);
  vec2 uv=vec2(u,v);
  vec3 ink=texture2D(viewMap,vec2(u,clamp(v,.004,.996))).rgb;
  float day=solar.x,warm=solar.y,alt=solar.z,az=solar.w;
  float night=1.-smoothstep(.0,.32,day);
  float moon=1.-smoothstep(-.66,-.08,alt);
  float light=dot(ink,vec3(.26,.58,.16));
  float horizon=sea?.594:.77;
  float rise=v-horizon;
  // The mountains' lit faces and the snow under the larches have distinct
  // exposure. The edge of the sunlight descends from the summits at dawn.
  float ridge=.748+.075*smoothstep(.54,.688,u)-.055*smoothstep(.69,.82,u);
  float skyMask=sea?smoothstep(.594,.602,v):smoothstep(ridge-.002,ridge+.058,v)*smoothstep(.13,.38,light);
  vec3 noon=ink*(sea?vec3(.92,1.03,1.14):vec3(.95,1.06,1.09));
  vec3 dusk=vec3(.002,.007,.024)+ink*vec3(.028,.078,.19)+light*vec3(.02,.048,.073);
  vec3 c=mix(dusk,noon,day);
  float sunX=sea?mix(.235,.464,az):mix(.597,.428,az);
  float moonX=sea?.34:.6;
  float sunY=horizon+(sea?.61:.44)*alt;
  vec2 scale=vec2(sea?2.86:3.15,1.);
  float sunDist=length((uv-vec2(sunX,sunY))*scale);
  float moonDist=length((uv-vec2(moonX,horizon+.176))*scale);
  float halo=exp(-sunDist*5.2);
  float wisp=noise2(uv*vec2(16.,37.)+vec2(seconds*.053,0.))*.63+
             noise2(uv*vec2(36.,84.)+vec2(seconds*.085,-seconds*.017))*.37;
  if(!sea){
    float edge=.786-.125*clamp(alt*3.3,0.,1.)+.025*(u-.6);
    float peaks=smoothstep(edge-.015,edge+.04,v)*smoothstep(.31,.44,u)*(1.-smoothstep(.74,.8,u))*(1.-skyMask);
    float face=smoothstep(.145,.55,ink.r)*smoothstep(-.16,.056,ink.r-ink.b);
    vec3 gold=vec3(1.38,.47,.065)*light+vec3(.54,.135,.021);
    c=mix(c,gold,warm*peaks*face*.84);
    float valley=(1.-smoothstep(.01,.126,abs(v-.604)))*smoothstep(.4,.48,u)*(1.-smoothstep(.68,.8,u));
    c+=valley*smoothstep(.35,.8,wisp)*mix(vec3(.021,.036,.07),vec3(.146,.168,.21),day);
    // A single lamp in the existing chalet, shielded by the window frame.
    float cabin=length((uv-vec2(.363,.368))*scale);
    c+=vec3(1.,.35,.047)*(exp(-cabin*31.)*.24+smoothstep(.10,.35,ink.r-ink.b)*(1.-smoothstep(.019,.035,cabin)))*(1.-day*.68);
  }
  vec3 zenith=mix(vec3(.004,.011,.043),sea?vec3(.19,.47,.85):vec3(.25,.42,.77),day);
  vec3 haze=mix(vec3(.032,.067,.153),vec3(.67,.79,.87),day);
  vec3 sky=mix(haze,zenith,smoothstep(.0,.45,rise));
  vec3 clouds=mix(ink*vec3(.019,.038,.098),noon,day);
  // Fade texture contributions before the top row, including the dark
  // branches between sky samples. Only sky lighting survives above the image.
  float edgeFade=smoothstep(.884,.995,v);
  vec3 litSky=mix(sky,clouds,(.31+.58*day)*(1.-edgeFade));
  litSky+=vec3(.98,.31,.085)*warm*(.46*exp(-max(0.,rise)*6.)+halo*.69);
  litSky+=wisp*.065*mix(vec3(.16,.27,.45),vec3(1.),day);
  litSky+=moon*(vec3(.26,.43,.7)*exp(-moonDist*14.)+vec3(.8,.9,1.)*(1.-smoothstep(.019,.022,moonDist)));
  litSky+=night*stars(uv)*smoothstep(.015,.17,rise);
  c=mix(c,litSky,mix(skyMask,1.,edgeFade));
  c+=vec3(1.,.57,.18)*warm*halo*.27;
  c+=mix(skyMask,1.,edgeFade)*vec3(1.,.83,.5)*smoothstep(-.015,.035,alt)*
      (1.68*(1.-smoothstep(.022,.026,sunDist))+.92*exp(-sunDist*32.));
  if(sea)c=swell(uv,ink,c,mix(sunX,moonX,night),day,warm,moon);
  vec3 base=mix(vec3(.013,.025,.05),sea?vec3(.035,.14,.17):vec3(.47,.56,.74),day);
  c=mix(base,c,smoothstep(-.06,.07,v));
  gl_FragColor=vec4(mix(mix(base,sky,smoothstep(.4,.66,v)),c,loaded),1.);
  #include <colorspace_fragment>
}`;
