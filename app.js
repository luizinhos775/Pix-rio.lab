const $=s=>document.querySelector(s),E=[0,0,0,0];
let tags=[],playTag=-1,ti=-1,lp=[],hv=[0,0],brush=null,pn=null,fh=null,ready=0,pan={x:0,y:0},N=32,zoom=12,cur=0,tool='pencil',col=[0,0,0,255],grid=1,mirror=0,onion=1,oa=.5,fps=8,playing=1,pi=0,sel=null,clip=null,drag=null,mi=0,frames=[new Uint8ClampedArray(N*N*4)];
const hist=[],redo=[],M={h:0,s:1,v:1,a:255},cv=$('#cv'),ov=$('#ov'),pv=$('#pv'),wrap=$('#wrap'),stage=$('#stage'),oc=document.createElement('canvas');
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)),hx=c=>'#'+c.slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join(''),css=c=>`rgba(${c[0]},${c[1]},${c[2]},${c[3]/255})`;
const pal=['#000000','#1d2b53','#7e2553','#008751','#ab5236','#5f574f','#c2c3c7','#fff1e8','#ff004d','#ffa300','#ffec27','#00e436','#29adff','#83769c','#ff77a8','#ffccaa'].map(h=>[...hex(h),255]);
const F=()=>frames[cur],maxZ=()=>Math.min(64,Math.floor(4096/N));
function hsv2rgb(h,s,v){const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))))};return[f(5),f(3),f(1)]}
function rgb2hsv(r,g,b){r/=255;g/=255;b/=255;const m=Math.max(r,g,b),d=m-Math.min(r,g,b);let h=0;if(d)h=m==r?((g-b)/d+6)%6:m==g?(b-r)/d+2:(r-g)/d+4;return[h*60,m?d/m:0,m]}

/* ---------- histórico ---------- */
const snap=()=>({N,cur,fr:frames.map(f=>f.slice()),tg:tags.map(g=>({...g}))});
function save(){hist.push(snap());if(hist.length>50)hist.shift();redo.length=0}
function load(s){N=s.N;cur=s.cur;frames=s.fr.map(f=>f.slice());tags=s.tg.map(g=>({...g}));if(playTag>=tags.length)playTag=-1;renderTags();sel=null;$('#size').value=N;resize(0)}
function ud(){if(hist.length){redo.push(snap());load(hist.pop())}}
function rd(){if(redo.length){hist.push(snap());load(redo.pop())}}

/* ---------- renderização ---------- */
function render(){const c=cv.getContext('2d'),o=oc.getContext('2d');c.clearRect(0,0,N,N);
  if(onion&&cur>0){o.putImageData(new ImageData(frames[cur-1],N,N),0,0);c.globalAlpha=oa;c.drawImage(oc,0,0);c.globalAlpha=1}
  o.putImageData(new ImageData(F(),N,N),0,0);c.drawImage(oc,0,0)}
function draw(c,f){const o=oc.getContext('2d'),x=c.getContext('2d');o.putImageData(new ImageData(f,N,N),0,0);x.imageSmoothingEnabled=false;x.clearRect(0,0,c.width,c.height);x.drawImage(oc,0,0,c.width,c.height)}
function drawOv(){const c=ov.getContext('2d'),z=zoom;c.clearRect(0,0,ov.width,ov.height);
  if(grid&&z>=4){c.strokeStyle='rgba(74,47,94,.22)';c.lineWidth=1;c.beginPath();for(let i=0;i<=N;i++){c.moveTo(i*z+.5,0);c.lineTo(i*z+.5,N*z);c.moveTo(0,i*z+.5);c.lineTo(N*z,i*z+.5)}c.stroke()}
  if(sel){c.lineWidth=2;c.setLineDash([6,4]);c.strokeStyle='#fff';c.strokeRect(sel.x*z+1,sel.y*z+1,sel.w*z-2,sel.h*z-2);c.strokeStyle='#000';c.lineDashOffset=5;c.strokeRect(sel.x*z+1,sel.y*z+1,sel.w*z-2,sel.h*z-2);c.setLineDash([]);c.lineDashOffset=0}
  if(lp.length){c.lineWidth=2;c.strokeStyle='#e0568f';c.beginPath();lp.forEach((p,i)=>c[i?'lineTo':'moveTo']((p[0]+.5)*z,(p[1]+.5)*z));c.lineTo((hv[0]+.5)*z,(hv[1]+.5)*z);c.stroke();
    lp.forEach(p=>{c.fillStyle='#fff';c.strokeStyle='#4a2f5e';c.fillRect(p[0]*z+z/2-4,p[1]*z+z/2-4,8,8);c.strokeRect(p[0]*z+z/2-4,p[1]*z+z/2-4,8,8)})}
  placeBar()}
function setZoom(z){zoom=Math.max(1,Math.min(maxZ(),z));stage.style.width=stage.style.height=N*zoom+'px';ov.width=ov.height=N*zoom;drawOv();render()}
function resize(fit){cv.width=cv.height=oc.width=oc.height=N;if(fit)zoom=Math.floor((Math.min(wrap.clientWidth,wrap.clientHeight)-48)/N);setZoom(zoom);tl()}
function tl(){const t=$('#tl');t.innerHTML='';frames.forEach((f,i)=>{const d=document.createElement('div'),c=document.createElement('canvas');d.className='fr'+(i==cur?' on':'');const tj=tags.findIndex(g=>i>=g.from&&i<=g.to);if(tj>=0){d.style.borderBottomColor=tcol(tj);d.title=tags[tj].name}c.width=c.height=48;d.append(c,i+1);d.onclick=()=>{cur=i;sel=null;render();drawOv();tl()};t.append(d);draw(c,f)});autosave()}

/* ---------- primitivas ---------- */
function px(x,y,c){if(x<0||y<0||x>=N||y>=N||(tool=='dither'&&(x+y)&1))return;F().set(c,(y*N+x)*4)}
function put(x,y,c){px(x,y,c);if(mirror)px(N-1-x,y,c)}
function line(x0,y0,x1,y1,p){const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;let e=dx+dy;for(;;){p(x0,y0);if(x0==x1&&y0==y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx}if(e2<=dx){e+=dx;y0+=sy}}}
const ICON={line:'<path d="M3 21L21 3"/>',rect:'<rect x="4" y="5" width="16" height="14"/>',circle:'<ellipse cx="12" cy="12" rx="9" ry="8"/>',tri:'<path d="M12 4L21 20H3Z"/>',pyr:'<path d="M12 3L3 19H15L21 14ZM12 3L15 19"/>',cube:'<path d="M3 9H15V21H3ZM3 9L9 3H21L15 9M21 3V15L15 21"/>',heart:'<path d="M12 20L4 12C2 9 3 5 7 5C9.5 5 11 6.5 12 8C13 6.5 14.5 5 17 5C21 5 22 9 20 12Z"/>',moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z"/>'};
const SHAPES=[['line','LINHA'],['rect','RETÂNGULO'],['circle','CÍRCULO'],['tri','TRIÂNGULO'],['pyr','PIRÂMIDE'],['cube','CUBO'],['heart','CORAÇÃO'],['moon','LUA']];
const svg=k=>`<svg class="i" viewBox="0 0 24 24">${ICON[k]}</svg>`;
let shp='rect',filled=0;
const sh=(c,k)=>c.map((v,i)=>i>2?v:Math.round(k<0?v*(1+k):v+(255-v)*k));
function poly(P,c,fill){const p=(x,y)=>put(x,y,c);
  if(fill){const ys=P.map(q=>q[1]);
    for(let y=Math.min(...ys);y<=Math.max(...ys);y++){let lo=1e9,hi=-1e9;
      for(let i=0;i<P.length;i++){const[x0,y0]=P[i],[x1,y1]=P[(i+1)%P.length];
        if(y0==y1){if(y0==y){lo=Math.min(lo,x0,x1);hi=Math.max(hi,x0,x1)}continue}
        if(y<Math.min(y0,y1)||y>Math.max(y0,y1))continue;
        const x=x0+(x1-x0)*(y-y0)/(y1-y0);lo=Math.min(lo,x);hi=Math.max(hi,x)}
      for(let x=Math.round(lo);x<=Math.round(hi);x++)p(x,y)}}
  else P.forEach((q,i)=>{const r=P[(i+1)%P.length];line(q[0],q[1],r[0],r[1],p)})}
function shape(x0,y0,x1,y1,sq){
  if(sq){const d=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));x1=x0+(x1<x0?-d:d);y1=y0+(y1<y0?-d:d)}
  const a=Math.min(x0,x1),b=Math.min(y0,y1),c=Math.max(x0,x1),d=Math.max(y0,y1),w=c-a,h=d-b,f=filled,C=col,p=(x,y)=>put(x,y,C);
  if(shp=='line')line(x0,y0,x1,y1,p);
  else if(shp=='rect')poly([[a,b],[c,b],[c,d],[a,d]],C,f);
  else if(shp=='circle'||shp=='heart'||shp=='moon'){const cx=(a+c)/2,cy=(b+d)/2,rx=w/2+.5,ry=h/2+.5,In=shp=='heart'?(x,y)=>{const u=(x-cx)/rx*1.15,v=1.25-(y-b+.5)/(h+1)*2.25;return(u*u+v*v-1)**3-u*u*v**3<=0}:shp=='moon'?(x,y)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1&&((x-cx-.4*rx)/(.85*rx))**2+((y-cy)/(.85*ry))**2>1:(x,y)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
    for(let y=b;y<=d;y++)for(let x=a;x<=c;x++)if(In(x,y)&&(f||!(In(x-1,y)&&In(x+1,y)&&In(x,y-1)&&In(x,y+1))))p(x,y)}
  else if(shp=='tri')poly([[Math.round((a+c)/2),b],[c,d],[a,d]],C,f);
  else{const k=Math.max(1,Math.round(Math.min(w,h)*.3)),R=sh(C,-.3),T=sh(C,.3);
    if(shp=='pyr'){const A=[Math.round((a+c)/2),b],FL=[a,d],FR=[c-k,d],BR=[c,d-k];poly([A,FL,FR],C,f);poly([A,FR,BR],f?R:C,f)}
    else{poly([[a,b+k],[a+k,b],[c,b],[c-k,b+k]],f?T:C,f);poly([[a,b+k],[c-k,b+k],[c-k,d],[a,d]],C,f);poly([[c-k,b+k],[c,b],[c,d-k],[c-k,d]],f?R:C,f)}}}
const stroke=(a,b,c,d)=>line(a,b,c,d,(x,y)=>put(x,y,tool=='eraser'?E:col));
function region(x,y){const f=F(),m=new Uint8Array(N*N),k=(y*N+x)*4,st=[x,y];
  while(st.length){const yy=st.pop(),xx=st.pop();if(xx<0||yy<0||xx>=N||yy>=N||m[yy*N+xx])continue;const i=(yy*N+xx)*4;
    if(f[i]!=f[k]||f[i+1]!=f[k+1]||f[i+2]!=f[k+2]||f[i+3]!=f[k+3])continue;m[yy*N+xx]=1;st.push(xx+1,yy,xx-1,yy,xx,yy+1,xx,yy-1)}
  return m}

/* ---------- seleção ---------- */
function grab(clr){const f=F(),b=new Uint8ClampedArray(sel.w*sel.h*4);
  for(let j=0;j<sel.h;j++)for(let i=0;i<sel.w;i++){const X=sel.x+i,Y=sel.y+j,k=(Y*N+X)*4;
    if(X>=0&&Y>=0&&X<N&&Y<N&&(!sel.mask||sel.mask[j*sel.w+i])){b.set(f.subarray(k,k+4),(j*sel.w+i)*4);if(clr)f.fill(0,k,k+4)}}
  return b}
function lift(){sel.buf=grab(1);sel.base=F().slice()}
function stamp(){const f=F();f.set(sel.base);
  for(let j=0;j<sel.h;j++)for(let i=0;i<sel.w;i++){const X=sel.x+i,Y=sel.y+j,s=(j*sel.w+i)*4;
    if(X>=0&&Y>=0&&X<N&&Y<N&&sel.buf[s+3])f.set(sel.buf.subarray(s,s+4),(Y*N+X)*4)}}
function selDown(x,y){
  if(sel&&x>=sel.x&&y>=sel.y&&x<sel.x+sel.w&&y<sel.y+sel.h){save();if(!sel.buf)lift();drag={mv:1,ox:x-sel.x,oy:y-sel.y};return}
  sel=null;
  if(tool=='lasso'){if(lp.length>2&&Math.hypot(x-lp[0][0],y-lp[0][1])<=1.5)closeLasso();else lp.push([x,y]);drawOv();return}
  if(tool=='wand'){const m=region(x,y);let a=N,b=N,c=-1,d=-1;
    for(let i=0;i<m.length;i++)if(m[i]){const X=i%N,Y=i/N|0;a=Math.min(a,X);c=Math.max(c,X);b=Math.min(b,Y);d=Math.max(d,Y)}
    const w=c-a+1,h=d-b+1,mask=new Uint8Array(w*h);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)mask[j*w+i]=m[(b+j)*N+a+i];
    sel={x:a,y:b,w,h,mask}}
  else{drag={rc:1,sx:x,sy:y};sel={x,y,w:1,h:1}}
  drawOv()}

/* ---------- ponteiro ---------- */
const pos=e=>{const r=ov.getBoundingClientRect(),s=r.width/N;return[Math.floor((e.clientX-r.left)/s),Math.floor((e.clientY-r.top)/s)]};
ov.onpointerdown=e=>{if(e.button)return;ov.setPointerCapture(e.pointerId);const[x,y]=pos(e),T=tool,f=F();
  if(T=='pick'){col=[...f.subarray((y*N+x)*4,(y*N+x)*4+4)];renderPal();return}
  if(T=='select'||T=='wand'||T=='move'||T=='lasso')return selDown(x,y);
  if(T=='stamp')return stampAt(x,y,1);
  save();
  if(T=='fill'){[[x,y],...(mirror?[[N-1-x,y]]:[])].forEach(([a,b])=>{const m=region(a,b);for(let i=0;i<m.length;i++)if(m[i])f.set(col,i*4)});render();tl();return}
  if(T=='replace'){const k=(y*N+x)*4,t=f.slice(k,k+4);for(let i=0;i<f.length;i+=4)if(f[i]==t[0]&&f[i+1]==t[1]&&f[i+2]==t[2]&&f[i+3]==t[3])f.set(col,i);render();tl();return}
  drag={sx:x,sy:y,lx:x,ly:y,base:f.slice()};
  if(T=='pencil'||T=='eraser'||T=='dither')stroke(x,y,x,y);else if(T=='shape')shape(x,y,x,y,e.shiftKey);
  render()};
ov.onpointermove=e=>{const[x,y]=pos(e);$('#st').textContent=x+','+y;hv=[x,y];if(tool=='lasso'&&lp.length)drawOv();if(!drag)return;const f=F(),T=tool;
  if(drag.mv){sel.x=x-drag.ox;sel.y=y-drag.oy;stamp();drawOv()}
  else if(drag.rc){const X=Math.max(0,Math.min(N-1,x)),Y=Math.max(0,Math.min(N-1,y));sel={x:Math.min(drag.sx,X),y:Math.min(drag.sy,Y),w:Math.abs(X-drag.sx)+1,h:Math.abs(Y-drag.sy)+1};drawOv()}
  else if(drag.st)stampAt(x,y,0);
  else if(T=='pencil'||T=='eraser'||T=='dither')stroke(drag.lx,drag.ly,x,y);
  else{f.set(drag.base);shape(drag.sx,drag.sy,x,y,e.shiftKey)}
  drag.lx=x;drag.ly=y;render()};
ov.onpointerup=ov.onpointercancel=()=>{if(drag){drag=null;tl();drawOv()}};
ov.oncontextmenu=e=>e.preventDefault();
const applyPan=()=>{stage.style.translate=pan.x+'px '+pan.y+'px';placeBar()};
wrap.addEventListener('wheel',e=>{e.preventDefault();const r=stage.getBoundingClientRect(),u=(e.clientX-r.left)/zoom,v=(e.clientY-r.top)/zoom;setZoom(zoom+Math.sign(-e.deltaY)*Math.max(1,Math.round(zoom/6)));const q=stage.getBoundingClientRect();pan.x+=e.clientX-(q.left+u*zoom);pan.y+=e.clientY-(q.top+v*zoom);applyPan()},{passive:false});
wrap.addEventListener('pointerdown',e=>{if(e.button==1||e.button==2){e.preventDefault();pn={x:e.clientX,y:e.clientY,ox:pan.x,oy:pan.y};wrap.setPointerCapture(e.pointerId);wrap.classList.add('pan')}});
wrap.addEventListener('pointermove',e=>{if(pn){pan.x=pn.ox+e.clientX-pn.x;pan.y=pn.oy+e.clientY-pn.y;applyPan()}});
const endPan=()=>{pn=null;wrap.classList.remove('pan')};wrap.addEventListener('pointerup',endPan);wrap.addEventListener('pointercancel',endPan);
wrap.addEventListener('contextmenu',e=>e.preventDefault());wrap.addEventListener('mousedown',e=>{if(e.button==1)e.preventDefault()});wrap.onscroll=()=>placeBar();
ov.ondblclick=()=>{if(tool=='lasso'&&lp.length>2){closeLasso();drawOv()}};

/* ---------- ferramentas ---------- */
const TOOLS=[['pencil','LÁPIS','Lápis (traço contínuo)'],['eraser','BORRACHA','Borracha'],['fill','BALDE','Flood Fill'],['replace','TROCAR','Substituir cor global no frame'],['pick','PIPETA','Conta-gotas'],['dither','DITHER','Dithering xadrez'],['shape','FORMAS','Formas geométricas: linha, retângulo, círculo, triângulo, pirâmide e cubo'],['select','SELEÇÃO','Seleção retangular: arraste para mover'],['wand','VARINHA','Varinha mágica'],['lasso','LAÇO','Seleção por pontos: clique para contornar. Duplo clique, Enter ou clicar no 1º ponto fecha. Esc cancela'],['move','MOVER','Escolha a área (arraste) e depois arraste dentro dela para mover só aquilo. Ctrl+A seleciona tudo'],['stamp','CARIMBO','Pincel carimbo: selecione algo, clique em CARIMBO e pinte repetindo']];
function setTool(t){if(t=='stamp'&&sel)brush=cb();tool=t;if(t!='lasso')lp=[];if(!['select','wand','move','lasso'].includes(t)&&sel)sel=null;drawOv();document.querySelectorAll('#tools button').forEach(b=>b.classList.toggle('on',b.dataset.t==t))}
TOOLS.forEach(([t,l,h])=>{const b=document.createElement('button');b.textContent=l;b.title=h;b.dataset.t=t;b.onclick=()=>{const was=tool==t;setTool(t);if(t=='shape')showPop(was?pop.hidden:true,b)};$('#tools').append(b)});

/* ---------- menu de formas ---------- */
const pop=document.createElement('div');pop.id='shp';pop.hidden=true;pop.innerHTML='<b>FORMAS</b>';
SHAPES.forEach(([k,l])=>{const b=document.createElement('button');b.dataset.k=k;b.innerHTML=svg(k)+l;b.onclick=()=>{shp=k;pop.hidden=true;shBtn()};pop.append(b)});
const fb=document.createElement('button'),hint=document.createElement('small');fb.textContent='PREENCHER';fb.onclick=()=>{filled=!filled;fb.classList.toggle('on',!!filled)};
hint.textContent='SHIFT = proporção 1:1. Cubo e pirâmide têm sombreamento 3D ao preencher.';pop.append(fb,hint);document.body.append(pop);
function shBtn(){$('[data-t=shape]').innerHTML=svg(shp)+'FORMAS';pop.querySelectorAll('[data-k]').forEach(x=>x.classList.toggle('on',x.dataset.k==shp))}
function showPop(open,b,p=pop){p.hidden=!open;if(open){const r=b.getBoundingClientRect();p.style.left=r.right+10+'px';p.style.top=Math.max(8,Math.min(r.top,innerHeight-p.offsetHeight-10))+'px'}}
addEventListener('pointerdown',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!e.target.closest('[data-t=shape]'))pop.hidden=true});
shBtn();

/* ---------- cabeçalho ---------- */
const tg=(id,fn)=>{const b=$(id);b.onclick=()=>{b.classList.toggle('on');fn(b.classList.contains('on'))}};
tg('#bGrid',v=>{grid=v;drawOv()});tg('#bMir',v=>mirror=v);tg('#bOn',v=>{onion=v;render()});
$('#oa').oninput=e=>{oa=e.target.value/100;$('#oav').textContent=e.target.value;render()};
const onionOn=()=>{onion=1;$('#bOn').classList.add('on')};
$('#bUd').onclick=ud;$('#bRd').onclick=rd;
$('#size').onchange=e=>{save();const n=+e.target.value,m=Math.min(N,n);
  frames=frames.map(f=>{const g=new Uint8ClampedArray(n*n*4);for(let y=0;y<m;y++)g.set(f.subarray(y*N*4,(y*N+m)*4),y*n*4);return g});N=n;sel=null;resize(1)};
function dlb(b,n){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function dl(c,n){c.toBlob(b=>dlb(b,n))}
const rows=()=>tags.length?tags.map(g=>frames.slice(g.from,g.to+1)):[frames];
function out(rows,bg,sm){const n=Math.max(...rows.map(r=>r.length)),R=rows.length,s=Math.max(1,Math.min(qs(),Math.floor(16384/(N*n)),Math.floor(16384/(N*R)))),a=document.createElement('canvas'),c=document.createElement('canvas');a.width=N*n;a.height=N*R;
  const x=a.getContext('2d');rows.forEach((r,j)=>r.forEach((f,i)=>x.putImageData(new ImageData(f,N,N),i*N,j*N)));
  c.width=N*n*s;c.height=N*R*s;const y=c.getContext('2d');if(bg){y.fillStyle=`rgb(${bg})`;y.fillRect(0,0,c.width,c.height)}y.imageSmoothingEnabled=!!sm;y.imageSmoothingQuality='high';y.drawImage(a,0,0,c.width,c.height);return[c,s]}
$('#bImp').onclick=()=>$('#imp').click();
$('#imp').onchange=e=>{const fl=e.target.files[0];if(!fl)return;const im=new Image();
  im.onload=()=>{save();const s=Math.min(N/im.width,N/im.height),w=Math.max(1,Math.round(im.width*s)),h=Math.max(1,Math.round(im.height*s)),c=document.createElement('canvas');c.width=c.height=N;
    const x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(im,(N-w)>>1,(N-h)>>1,w,h);
    frames[cur]=new Uint8ClampedArray(x.getImageData(0,0,N,N).data);sel=null;render();drawOv();tl()};
  im.src=URL.createObjectURL(fl);e.target.value=''};

/* ---------- frames e preview ---------- */
const fr=fn=>()=>{save();sel=null;fn();cur=Math.min(cur,frames.length-1);render();drawOv();tl();renderTags()};
$('#fNew').onclick=fr(()=>{frames.splice(cur+1,0,new Uint8ClampedArray(N*N*4));cur++;tagIns(cur);onionOn()});
$('#fDup').onclick=fr(()=>{frames.splice(cur+1,0,F().slice());cur++;tagIns(cur);onionOn()});
$('#fDel').onclick=()=>{if(frames.length>1)fr(()=>{tagDel(cur);frames.splice(cur,1)})()};
$('#fps').oninput=e=>{fps=+e.target.value;$('#fv').textContent=fps;autosave()};
$('#bPlay').onclick=e=>{playing=!playing;e.target.classList.toggle('on',!!playing);e.target.textContent=playing?'PAUSAR':'PLAY'};
(function tick(){if(playing){const g=tags[playTag],a=g?g.from:0,b=g?g.to:frames.length-1;pi=pi<a||pi>=b?a:pi+1}else pi=cur;draw(pv,frames[pi]||F());setTimeout(tick,1000/fps)})();

/* ---------- animações (tags), GIF e exportação ---------- */
const tcol=i=>`hsl(${i*67%360},70%,60%)`;
const tagIns=p=>tags.forEach(g=>{if(g.from>=p)g.from++;if(g.to>=p-1)g.to++});
const tagDel=p=>{tags=tags.filter(g=>{if(g.from>p)g.from--;if(g.to>=p)g.to--;return g.to>=g.from});if(playTag>=tags.length)playTag=-1};
function renderTags(){const t=$('#tagbar');t.innerHTML='';
  tags.forEach((g,i)=>{const b=document.createElement('button');b.textContent=`${g.name} ${g.from+1}-${g.to+1}`;b.title='Clique: tocar só esta animação. Duplo clique: editar';b.style.borderBottomColor=tcol(i);b.classList.toggle('on',i==playTag);
    b.onclick=()=>{playTag=playTag==i?-1:i;if(playTag>=0){cur=g.from;sel=null;render();drawOv();tl()}renderTags()};b.ondblclick=()=>openTag(i);t.append(b)})}
function openTag(i){ti=i;const g=i<0?{name:'ANIM '+(tags.length+1),from:cur,to:cur}:tags[i];$('#tn').value=g.name;$('#tf').value=g.from+1;$('#tt').value=g.to+1;$('#tDel').hidden=i<0;$('#tm').hidden=false}
$('#aNew').onclick=()=>openTag(-1);
$('#tOk').onclick=()=>{const cl=v=>Math.max(1,Math.min(frames.length,+v||1));let a=cl($('#tf').value),b=cl($('#tt').value);if(b<a)[a,b]=[b,a];
  save();const g={name:$('#tn').value.trim()||'ANIM',from:a-1,to:b-1};if(ti<0)tags.push(g);else tags[ti]=g;$('#tm').hidden=true;renderTags();tl()};
$('#tDel').onclick=()=>{save();tags.splice(ti,1);if(playTag>=tags.length)playTag=-1;$('#tm').hidden=true;renderTags();tl()};
$('#tm').onclick=e=>{if(e.target.id=='tm')e.target.hidden=true};

function lzw(px){const o=[8];let blk=[],buf=0,nb=0,size=9,next=258,dict=new Map();
  const by=b=>{blk.push(b);if(blk.length==255){o.push(255);for(const q of blk)o.push(q);blk=[]}};
  const em=(c,n)=>{buf|=c<<nb;nb+=n;while(nb>=8){by(buf&255);buf>>=8;nb-=8}};
  em(256,size);let p=px[0];
  for(let i=1;i<px.length;i++){const k=px[i],key=p<<8|k,v=dict.get(key);
    if(v!==undefined)p=v;
    else{em(p,size);
      if(next==4096){em(256,size);dict=new Map();size=9;next=258}
      else{if(next>=(1<<size))size++;dict.set(key,next++)}
      p=k}}
  em(p,size);em(257,size);if(nb)by(buf&255);if(blk.length){o.push(blk.length);for(const q of blk)o.push(q)}o.push(0);return o}
function gif(list,s,bg){if(bg)list=list.map(f=>{const g=f.slice();for(let i=0;i<g.length;i+=4){const a=g[i+3]/255;for(let k=0;k<3;k++)g[i+k]=Math.round(g[i+k]*a+bg[k]*(1-a));g[i+3]=255}return g});const set=new Map();let over=false;
  for(const f of list){for(let i=0;i<f.length;i+=4)if(f[i+3]>=128){const k=f[i]<<16|f[i+1]<<8|f[i+2];if(!set.has(k)){if(set.size>=255){over=true;break}set.set(k,set.size+1)}}if(over)break}
  const pal=new Uint8Array(768);let map;
  if(!over){set.forEach((i,k)=>{pal[i*3]=k>>16;pal[i*3+1]=k>>8&255;pal[i*3+2]=k&255});map=(r,g,b)=>set.get(r<<16|g<<8|b)}
  else{for(let i=0;i<216;i++){pal[i*3+3]=(i/36|0)*51;pal[i*3+4]=((i/6|0)%6)*51;pal[i*3+5]=(i%6)*51}map=(r,g,b)=>1+Math.round(r/51)*36+Math.round(g/51)*6+Math.round(b/51)}
  const W=N*s,o=[...'GIF89a'].map(c=>c.charCodeAt(0)),w16=v=>o.push(v&255,v>>8),d=Math.max(2,Math.round(100/fps));
  w16(W);w16(W);o.push(0xF7,0,0);for(const b of pal)o.push(b);
  o.push(0x21,0xFF,11,...[...'NETSCAPE2.0'].map(c=>c.charCodeAt(0)),3,1,0,0,0);
  for(const f of list){const sm=new Uint8Array(N*N),px=new Uint8Array(W*W);
    for(let i=0;i<N*N;i++)sm[i]=f[i*4+3]>=128?map(f[i*4],f[i*4+1],f[i*4+2]):0;
    for(let y=0;y<W;y++){const r=((y/s)|0)*N;for(let x=0;x<W;x++)px[y*W+x]=sm[r+((x/s)|0)]}
    o.push(0x21,0xF9,4,9,d&255,d>>8,0,0,0x2C,0,0,0,0);w16(W);w16(W);o.push(0);for(const b of lzw(px))o.push(b)}
  o.push(0x3B);return new Blob([new Uint8Array(o)],{type:'image/gif'})}
const qs=()=>{const v=$('#xs').value;return v=='auto'?Math.floor(1024/N):v=='hi'?Math.floor(2048/N):v=='max'?Math.floor(4096/N):+v};
const dlGif=(list,n,bg)=>{const s=Math.max(1,Math.min(qs(),Math.floor(2048/N)));dlb(gif(list,s,bg),`${n.replace(/[\\\/:*?"<>|]+/g,'_')}@${s}x.gif`)};

/* ---------- menu do botão PROJETO: formato, fundo, imagem suave e qualidade ---------- */
let exF='png',exBg=0,exSm=0;
function openEx(b){const f=$('#exf');f.innerHTML='';
  const opts=[['png','PNG: FRAME ATUAL'],['sheet','FOLHA DE SPRITES (PNG)'],['gif:all','GIF: TODOS OS FRAMES'],...tags.map((g,i)=>['gif:'+i,'GIF: '+g.name])];
  if(!opts.some(o=>o[0]==exF))exF='png';
  opts.forEach(([k,l])=>{const x=document.createElement('button');x.textContent=l;x.classList.toggle('on',k==exF);x.onclick=()=>{exF=k;f.querySelectorAll('button').forEach(q=>q.classList.toggle('on',q==x))};f.append(x)});
  $('#exh').textContent=tags.length?'Cada animação vira uma linha na folha. Frames fora das animações não entram na folha.':'Sem animações: a folha sai com todos os frames em uma linha. Use + ANIMAÇÃO para separar.';
  $('#ex').hidden=false;const r=b.getBoundingClientRect(),e=$('#ex');e.style.left=Math.max(8,Math.min(r.left,innerWidth-e.offsetWidth-10))+'px';e.style.top=r.bottom+8+'px'}
const setBg=v=>{exBg=v;$('#bgN').classList.toggle('on',!v);$('#bgY').classList.toggle('on',!!v);$('#bgl').hidden=!v};
const setSm=v=>{exSm=v;$('#smN').classList.toggle('on',!v);$('#smY').classList.toggle('on',!!v)};
$('#bEx').onclick=e=>$('#ex').hidden?openEx(e.currentTarget):$('#ex').hidden=true;
$('#exX').onclick=()=>$('#ex').hidden=true;
$('#bgN').onclick=()=>setBg(0);$('#bgY').onclick=()=>setBg(1);$('#smN').onclick=()=>setSm(0);$('#smY').onclick=()=>setSm(1);
$('#exGo').onclick=()=>{const bg=exBg?hex($('#bgc').value):null;
  if(exF=='png'){const[c,s]=out([[F()]],bg,exSm);dl(c,`frame-${cur+1}@${s}x.png`)}
  else if(exF=='sheet'){const[c,s]=out(rows(),bg,exSm);dl(c,`spritesheet@${s}x.png`)}
  else if(exF=='gif:all')dlGif(frames,'animacao',bg);
  else{const g=tags[+exF.slice(4)];if(g)dlGif(frames.slice(g.from,g.to+1),g.name,bg)}
  $('#ex').hidden=true};
addEventListener('pointerdown',e=>{const x=$('#ex');if(!x.hidden&&!x.contains(e.target)&&e.target.id!='bEx')x.hidden=true});

/* ---------- barra da seleção: copiar, duplicar, mover, girar, espelhar ---------- */
const bar=document.createElement('div');bar.id='sbar';bar.hidden=true;document.body.append(bar);
const cb=()=>({w:sel.w,h:sel.h,buf:(sel.buf||grab(0)).slice()});
const xf=fn=>{save();if(!sel.buf)lift();fn();sel.mask=null;stamp();render();drawOv();tl()};
const flipH=()=>xf(()=>{const{w,h,buf}=sel,o=new Uint8ClampedArray(buf.length);for(let j=0;j<h;j++)for(let i=0;i<w;i++)o.set(buf.subarray((j*w+i)*4,(j*w+i)*4+4),(j*w+w-1-i)*4);sel.buf=o});
const flipV=()=>xf(()=>{const{w,h,buf}=sel,o=new Uint8ClampedArray(buf.length);for(let j=0;j<h;j++)for(let i=0;i<w;i++)o.set(buf.subarray((j*w+i)*4,(j*w+i)*4+4),((h-1-j)*w+i)*4);sel.buf=o});
const rot=()=>xf(()=>{const{w,h,buf}=sel,o=new Uint8ClampedArray(buf.length);for(let j=0;j<h;j++)for(let i=0;i<w;i++)o.set(buf.subarray((j*w+i)*4,(j*w+i)*4+4),(i*h+h-1-j)*4);sel.x+=(w-h)>>1;sel.y+=(h-w)>>1;sel.w=h;sel.h=w;sel.buf=o});
const dup=()=>{save();const b=cb();sel={x:sel.x+2,y:sel.y+2,w:b.w,h:b.h,buf:b.buf};sel.base=F().slice();stamp();render();drawOv();tl()};
const del=()=>{save();if(!sel.buf)lift();F().set(sel.base);sel=null;render();drawOv();tl()};
[['COPIAR',()=>{clip=cb()}],['DUPLICAR',dup],['MOVER',()=>{setTool('move');$('#st').textContent='arraste dentro da seleção ou use as setas'}],['GIRAR',rot],['ESPELHAR',flipH],['INVERTER',flipV],['CARIMBO',()=>setTool('stamp')],['APAGAR',del]].forEach(([l,fn])=>{const b=document.createElement('button');b.textContent=l;b.onclick=fn;bar.append(b)});
function placeBar(){const on=sel&&!drag;bar.hidden=!on;if(!on)return;const r=ov.getBoundingClientRect(),k=r.width/N;
  bar.style.left=Math.max(8,Math.min(r.left+sel.x*k,innerWidth-bar.offsetWidth-8))+'px';bar.style.top=Math.max(8,Math.min(r.top+(sel.y+sel.h)*k+10,innerHeight-bar.offsetHeight-8))+'px'}

/* ---------- laço (seleção por pontos) ---------- */
function closeLasso(){const P=lp;lp=[];const X=P.map(p=>p[0]),Y=P.map(p=>p[1]),a=Math.max(0,Math.min(...X)),b=Math.max(0,Math.min(...Y)),c=Math.min(N-1,Math.max(...X)),d=Math.min(N-1,Math.max(...Y)),w=c-a+1,h=d-b+1,mask=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const px=a+i+.5,py=b+j+.5;let k=0;
    for(let u=0,v=P.length-1;u<P.length;v=u++){const xi=P[u][0]+.5,yi=P[u][1]+.5,xj=P[v][0]+.5,yj=P[v][1]+.5;if((yi>py)!=(yj>py)&&px<(xj-xi)*(py-yi)/(yj-yi)+xi)k^=1}
    mask[j*w+i]=k}
  P.forEach((p,i)=>{const q=P[(i+1)%P.length];line(p[0],p[1],q[0],q[1],(x,y)=>{if(x>=a&&x<=c&&y>=b&&y<=d)mask[(y-b)*w+x-a]=1})});
  sel={x:a,y:b,w,h,mask}}

/* ---------- pincel carimbo ---------- */
function stampAt(x,y,first){const b=brush||clip;if(!b){$('#st').textContent='selecione algo e use CARIMBO';return}
  if(first){save();drag={st:1,ox:x-(b.w>>1),oy:y-(b.h>>1),done:new Set()}}
  const i=Math.floor((x-drag.ox)/b.w),j=Math.floor((y-drag.oy)/b.h),k=i+','+j;if(drag.done.has(k))return;drag.done.add(k);
  const X0=drag.ox+i*b.w,Y0=drag.oy+j*b.h,f=F();
  for(let v=0;v<b.h;v++)for(let u=0;u<b.w;u++){const s=(v*b.w+u)*4,X=X0+u,Y=Y0+v;if(X>=0&&Y>=0&&X<N&&Y<N&&b.buf[s+3])f.set(b.buf.subarray(s,s+4),(Y*N+X)*4)}
  render()}

/* ---------- salvamento: automático no navegador + arquivo de projeto ---------- */
const b64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
const unb64=t=>Uint8ClampedArray.from(atob(t),c=>c.charCodeAt(0));
const proj=raw=>({v:1,N,cur,fps,pal:pal.map(c=>c.slice()),tags:tags.map(g=>({...g})),frames:raw?frames.map(f=>f.slice()):frames.map(b64)});
function loadProj(p){if(!p||![16,32,64,128,256].includes(p.N)||!Array.isArray(p.frames)||!p.frames.length||p.frames.length>500)throw 0;
  const n=p.N,fr=p.frames.map(t=>{const u=typeof t=='string'?unb64(t):new Uint8ClampedArray(t);if(u.length!=n*n*4)throw 0;return u}),cl=(v,a,b)=>Math.max(a,Math.min(b,0|v));
  N=n;frames=fr;cur=cl(p.cur,0,fr.length-1);fps=Math.max(1,Math.min(24,+p.fps||8));
  tags=(Array.isArray(p.tags)?p.tags:[]).slice(0,50).map(g=>({name:String(g.name||'ANIM').slice(0,24),from:cl(g.from,0,fr.length-1),to:cl(g.to,0,fr.length-1)})).filter(g=>g.to>=g.from);
  const np=(Array.isArray(p.pal)?p.pal:[]).slice(0,256).filter(c=>Array.isArray(c)&&c.length==4).map(c=>c.map(v=>cl(v,0,255)));if(np.length){pal.length=0;pal.push(...np)}
  playTag=-1;sel=null;lp=[];$('#size').value=N;$('#fps').value=fps;$('#fv').textContent=fps;renderPal();renderTags();resize(1)}
const DB=new Promise((ok,no)=>{try{const r=indexedDB.open('pixario',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>ok(r.result);r.onerror=no}catch(e){no(e)}});
const idb=(m,v)=>DB.then(d=>new Promise((ok,no)=>{const s=d.transaction('k',m=='get'?'readonly':'readwrite').objectStore('k'),q=m=='get'?s.get('p'):m=='put'?s.put(v,'p'):s.delete('p');q.onsuccess=()=>ok(q.result);q.onerror=no}));
let saveT;
function autosave(){if(!ready)return;clearTimeout(saveT);$('#sav').textContent='SALVANDO…';saveT=setTimeout(()=>idb('put',proj(1)).then(()=>$('#sav').textContent='AUTO-SALVO NESTE NAVEGADOR').catch(()=>$('#sav').textContent='NÃO FOI POSSÍVEL SALVAR'),700)}

/* ---------- paleta e modal de cor ---------- */
function renderPal(){const s=$('#sw');s.innerHTML='';
  pal.forEach((c,i)=>{const b=document.createElement('button');b.className='sw'+(c.join()==col.join()?' on':'');b.style.setProperty('--c',css(c));b.title='Duplo clique para editar';b.onclick=()=>{col=c.slice();renderPal()};b.ondblclick=()=>openM(i);s.append(b)});
  $('#cur').style.setProperty('--c',css(col));autosave()}
$('#add').onclick=()=>{pal.push(col.slice());renderPal()};
const ins=[],vals=[],mc=()=>[...hsv2rgb(M.h,M.s,M.v),M.a];
['R','G','B','OPAC'].forEach((n,i)=>{const l=document.createElement('label'),r=document.createElement('input'),b=document.createElement('b');r.type='range';r.max=255;l.append(n,r,b);$('#sl').append(l);ins.push(r);vals.push(b);
  r.oninput=()=>{if(i<3){const[h,s,v]=rgb2hsv(+ins[0].value,+ins[1].value,+ins[2].value);if(s)M.h=h;M.s=s;M.v=v}else M.a=+r.value;sync()}});
function sync(){const c=mc(),x=$('#sv').getContext('2d');
  x.fillStyle=`hsl(${M.h},100%,50%)`;x.fillRect(0,0,200,200);
  let g=x.createLinearGradient(0,0,200,0);g.addColorStop(0,'#fff');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,200,200);
  g=x.createLinearGradient(0,0,0,200);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,200,200);
  x.lineWidth=2;x.strokeStyle='#fff';x.strokeRect(M.s*200-5,(1-M.v)*200-5,10,10);x.strokeStyle='#000';x.strokeRect(M.s*200-7,(1-M.v)*200-7,14,14);
  const h=$('#hue').getContext('2d'),hx0=M.h/360*200-3;g=h.createLinearGradient(0,0,200,0);for(let i=0;i<=6;i++)g.addColorStop(i/6,`hsl(${i*60},100%,50%)`);
  h.fillStyle=g;h.fillRect(0,0,200,18);h.fillStyle='#fff';h.fillRect(hx0,0,6,18);h.strokeStyle='#000';h.strokeRect(hx0,0,6,18);
  ins.forEach((r,i)=>vals[i].textContent=r.value=c[i]);
  $('#hex').value=hx(c)+(c[3]<255?c[3].toString(16).padStart(2,'0'):'');
  $('#mp').style.setProperty('--c',css(c))}
function dragOn(c,fn){c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);const f=e=>{const r=c.getBoundingClientRect();fn(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)));sync()};f(e);c.onpointermove=f;c.onpointerup=()=>c.onpointermove=null}}
dragOn($('#sv'),(x,y)=>{M.s=x;M.v=1-y});dragOn($('#hue'),x=>{M.h=x*360});
$('#hex').onchange=e=>{const m=/^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(e.target.value.trim());if(m){const c=hex('#'+m[1]);[M.h,M.s,M.v]=rgb2hsv(...c);if(m[2])M.a=parseInt(m[2],16)}sync()};
function openM(i){mi=i;const c=pal[i];[M.h,M.s,M.v]=rgb2hsv(c[0],c[1],c[2]);M.a=c[3];$('#modal').hidden=false;sync()}
const closeM=()=>{$('#modal').hidden=true;$('#tm').hidden=true;$('#ex').hidden=true};
$('#modal').onclick=e=>{if(e.target.id=='modal')closeM()};
$('#mEdit').onclick=()=>{const was=pal[mi].join()==col.join();pal[mi]=mc();if(was)col=mc();renderPal()};
$('#mSave').onclick=()=>{pal.push(mc());mi=pal.length-1;renderPal()};
$('#mDel').onclick=()=>{if(pal.length>1){pal.splice(mi,1);closeM();renderPal()}};
$('#mSel').onclick=()=>{col=mc();closeM();renderPal()};

/* ---------- atalhos ---------- */
addEventListener('keydown',e=>{if(e.target.type=='text'||e.target.type=='number')return;if(e.key=='Escape'){closeM();lp=[];drawOv()}
  if(e.key=='Enter'&&lp.length>2){closeLasso();drawOv()}
  if(e.key=='Home'){pan={x:0,y:0};applyPan();resize(1)}
  if(sel&&e.key=='Delete')del();
  if(sel&&e.key.startsWith('Arrow')&&e.target.tagName!='INPUT'&&e.target.tagName!='SELECT'){e.preventDefault();const d=e.shiftKey?8:1;save();if(!sel.buf)lift();sel.x+=({ArrowLeft:-d,ArrowRight:d}[e.key]||0);sel.y+=({ArrowUp:-d,ArrowDown:d}[e.key]||0);stamp();render();drawOv();tl()}
  if(!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();
  if(k=='z'){e.preventDefault();e.shiftKey?rd():ud()}
  else if(k=='y'){e.preventDefault();rd()}
  else if(k=='a'){e.preventDefault();setTool('move');sel={x:0,y:0,w:N,h:N};drawOv()}
  else if(k=='c'&&sel){e.preventDefault();clip={w:sel.w,h:sel.h,buf:(sel.buf||grab(0)).slice()}}
  else if(k=='v'&&clip){e.preventDefault();save();setTool('select');sel={x:0,y:0,w:clip.w,h:clip.h,buf:clip.buf.slice()};sel.base=F().slice();stamp();render();drawOv()}});

setTool('pencil');renderPal();resize(1);renderTags();
navigator.storage&&navigator.storage.persist&&navigator.storage.persist();
idb('get').then(p=>{if(p)loadProj(p)}).catch(()=>{}).finally(()=>{ready=1;$('#sav').textContent='AUTO-SALVO NESTE NAVEGADOR'});
addEventListener('pagehide',()=>{if(ready)idb('put',proj(1)).catch(()=>{})});
