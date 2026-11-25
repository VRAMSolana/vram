// Landing: a dither field that renders at higher resolution where you look, and the live market under it.
import { $, $$, api, nav, money, esc, copy } from '/common.js';

// ---------- the field ----------
const cv = $('#field'), gl = cv.getContext('webgl', { antialias: false, alpha: false });
if (gl) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform vec2 r;uniform vec2 m;uniform float t;uniform vec4 q;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.02+vec2(7.1,3.3);a*=.5;}return s;}
    float bayer(vec2 c){vec2 q=mod(c,4.);float i=q.x+q.y*4.;
      if(i<1.)return 0.;if(i<2.)return 8.;if(i<3.)return 2.;if(i<4.)return 10.;if(i<5.)return 12.;if(i<6.)return 4.;if(i<7.)return 14.;if(i<8.)return 6.;
      if(i<9.)return 3.;if(i<10.)return 11.;if(i<11.)return 1.;if(i<12.)return 9.;if(i<13.)return 15.;if(i<14.)return 7.;if(i<15.)return 13.;return 5.;}
    // a lit, slowly turning torus: the thing every GPU demo renders first
    float sd(vec3 p){float a=t*.22;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;p.xy=mat2(cos(.9),-sin(.9),sin(.9),cos(.9))*p.xy;vec2 q=vec2(length(p.xz)-1.12,p.y);return length(q)-.44;}
    float scene(vec2 uv){vec3 ro=vec3(0.,0.,3.6),rd=normalize(vec3(uv,-1.75));float d=0.;float hit=0.;for(int i=0;i<42;i++){vec3 p=ro+rd*d;float s=sd(p);if(s<.004){hit=1.;break;}d+=s;if(d>8.)break;}
      float bg=.012+.07*fbm(uv*1.4+vec2(t*.03,0.));if(hit<.5)return bg;
      vec3 p=ro+rd*d;vec2 e=vec2(.004,0.);vec3 nn=normalize(vec3(sd(p+e.xyy)-sd(p-e.xyy),sd(p+e.yxy)-sd(p-e.yxy),sd(p+e.yyx)-sd(p-e.yyx)));
      vec3 l=normalize(vec3(.6,.75,.55));float df=max(dot(nn,l),0.),sp=pow(max(dot(reflect(-l,nn),-rd),0.),22.);return clamp(.07+df*.78+sp*.7,0.,1.);}
    void main(){vec2 f=gl_FragCoord.xy;float asp=r.x/r.y;
      float dist=distance(f/r.y,vec2(m.x*asp,m.y));
      float cell=mix(3.,max(10.,r.y/46.),smoothstep(.06,.62,dist));cell=floor(cell);             // fine pixels near the cursor, coarse far away
      vec2 c=floor(f/cell);vec2 uv=((c+.5)*cell-.5*r)/r.y*2.;
      float v=scene(uv);v=pow(v,.92);
      float th=(bayer(c)+.5)/16.;float on=step(th,v);
      float edge=smoothstep(0.,.14,min(fract(f.x/cell),fract(f.y/cell)));                          // the gap between cells shows when they are large
      float col=on*mix(1.,edge,smoothstep(5.,12.,cell))*.92;
      col*=smoothstep(1.25,.25,length((f-.5*r)/r.y))*0.85+0.15;
      col*=mix(.06,1.,smoothstep(.8,1.5,length((f/r-q.xy)/q.zw)));               // a quiet patch under the words and buttons
      gl_FragColor=vec4(vec3(col),1.);}`));
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, 'r'), uM = gl.getUniformLocation(pr, 'm'), uT = gl.getUniformLocation(pr, 't'), uQ = gl.getUniformLocation(pr, 'q');
  // the quiet patch sits exactly behind the paragraph and the buttons, wherever the layout puts them
  const quiet = () => { const b = cv.getBoundingClientRect(), a = $('.hero .sub').getBoundingClientRect(), c = $('.hero .cta').getBoundingClientRect(), x0 = Math.min(a.left, c.left), x1 = Math.max(a.right, c.right); return [((x0 + x1) / 2 - b.left) / b.width, 1 - ((a.top + c.bottom) / 2 - b.top) / b.height, Math.max(0.12, (x1 - x0) / 2 / b.width), Math.max(0.08, (c.bottom - a.top) / 2 / b.height)]; };
  let mx = 0.5, my = 0.52, tx = 0.5, ty = 0.52, seen = true, last = 0; const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); } };
  addEventListener('pointermove', (e) => { const b = cv.getBoundingClientRect(); tx = (e.clientX - b.left) / b.width; ty = 1 - (e.clientY - b.top) / b.height; }, { passive: true });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(cv);
  const draw = (now) => { requestAnimationFrame(draw); if (!seen || now - last < 30) return; last = now; size();
    if (!matchMedia('(pointer: fine)').matches) { tx = 0.5 + Math.cos(now / 2600) * 0.26; ty = 0.52 + Math.sin(now / 3400) * 0.2; }
    mx += (tx - mx) * 0.08; my += (ty - my) * 0.08; gl.uniform2f(uR, cv.width, cv.height); gl.uniform2f(uM, mx, my); gl.uniform1f(uT, still ? 4 : now / 1000); gl.uniform4f(uQ, ...quiet()); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  requestAnimationFrame(draw);
} else cv.style.background = 'radial-gradient(circle at 50% 50%,#3a3a3a,#050505 60%)';

// ---------- reveal on scroll ----------
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
$$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 3) * 70 + 'ms'; io.observe(el); });

// ---------- live data ----------
const OFF = (price, rate) => price * rate;
(async () => {
  const cfg = await nav(), rate = cfg.creditPrice || 0.7;
  $('#s-credit').textContent = money(rate) + ' USDC';
  $('#mcpcmd').textContent = $('#mcpcmd').textContent.replace('https://YOUR-HOST', location.origin);
  if (cfg.token) { $('#ca').textContent = cfg.token; $('#ca').style.color = '#fff'; const b = $('#cabtn'); b.hidden = false; b.onclick = () => copy(cfg.token, 'Contract address copied'); }

  try { const { models } = await api('/api/v1/models'); $('#s-models').textContent = models.length;
    $('#c-out').textContent = money(OFF(Math.min(...models.map((m) => m.listed)), rate), 4);
    $('#modeltable').innerHTML = models.map((m) => `<tr><td><b>${esc(m.name)}</b></td><td class="mono mute">${m.kind}</td><td class="mute">${esc(m.unit)}</td><td class="r"><span class="strike num">${money(m.listed, 3)}</span></td><td class="r num">${money(OFF(m.listed, rate), 4)}</td></tr>`).join('');
  } catch { $('#modeltable').innerHTML = '<tr><td colspan="5" class="mute">The catalog did not load. Refresh to try again.</td></tr>'; }

  try { const { gpus } = await api('/api/v1/gpus'), open = gpus.filter((g) => g.available);
    $('#s-open').textContent = open.length + ' of ' + gpus.length; const cheap = open[0] || gpus[0];
    $('#s-cheap').textContent = money(OFF(cheap.listed, rate)); $('#c-gpu').textContent = money(OFF(cheap.listed, rate)) + ' / hr';
    const slider = $('#vr'); slider.max = Math.max(...gpus.map((g) => g.vram));
    const paint = () => { const need = +slider.value, hit = open.find((g) => g.vram >= need); $('#need').textContent = need;
      $('#pick').textContent = hit ? hit.name : 'Nothing open'; $('#pickv').textContent = hit ? hit.vram + ' GB' : 'try less memory'; $('#pickl').textContent = hit ? money(hit.listed) : ''; $('#pickp').textContent = hit ? ' ' + money(OFF(hit.listed, rate)) + ' / hr' : '';
      $('#gputable').innerHTML = gpus.map((g) => `<tr class="${g === hit ? 'hit' : ''} ${g.available ? '' : 'busy'}"><td><b>${esc(g.name)}</b>${g.available ? '' : ' <span class="pill off">busy</span>'}</td><td class="num mute">${g.vram} GB</td><td class="r"><span class="strike num">${money(g.listed)}</span></td><td class="r num">${money(OFF(g.listed, rate))} / hr</td></tr>`).join('');
      const row = $('#gputable .hit'); if (row) row.parentElement.closest('.scroll').scrollTo({ top: Math.max(0, row.offsetTop - 120), behavior: 'smooth' }); };
    slider.addEventListener('input', paint); paint();
  } catch { $('#gputable').innerHTML = '<tr><td colspan="4" class="mute">The market did not load. Refresh to try again.</td></tr>'; }

  try { const s = await api('/api/stats'); $('#f-out').textContent = s.outputs.toLocaleString(); $('#f-sec').textContent = s.gpuSeconds.toLocaleString(); $('#f-rc').textContent = s.receipts.toLocaleString(); $('#f-hr').textContent = s.sealedHours.toLocaleString();
    const seals = await api('/api/seals'); if (seals.length) $('#seals').innerHTML = seals.slice(0, 6).map((x) => `<tr><td class="num">${x.at.slice(0, 13).replace('T', ' ')}:00</td><td class="num mute">${x.count}</td><td class="r num mute">${x.tx ? `<a href="https://solscan.io/tx/${esc(x.tx)}" target="_blank" rel="noopener noreferrer">${x.root.slice(0, 12)}… ↗</a>` : x.root.slice(0, 16) + '…'}</td></tr>`).join('');
  } catch { /* the numbers stay at zero */ }
})();

// ---------- the agent log, typed out when it scrolls into view ----------
const LINES = [['k', '→ POST /api/v1/outputs  model=flux-schnell'], ['o', '← 402  Payment required: 0.0029 USDC on Solana'], ['k', '→ POST /api/v1/outputs  + PAYMENT-SIGNATURE'], ['o', '← facilitator: verified, settled'], ['k', '← 200  Output ready, receipt written']];
const term = $('#term'); let typed = false;
new IntersectionObserver(async ([e]) => { if (!e.isIntersecting || typed) return; typed = true;
  for (const [cls, text] of LINES) { const row = document.createElement('div'); row.className = cls; term.append(row); for (const ch of text) { row.textContent += ch; await new Promise((r) => setTimeout(r, 14)); } await new Promise((r) => setTimeout(r, 380)); }
  term.insertAdjacentHTML('beforeend', '<i></i>'); }, { threshold: 0.5 }).observe(term);
