/* The scene lives inside the native global graph leaf. Canvas and labels share one camera. */
class GalaxyScene {
  constructor(host, data, openNote) {
    this.host=host; this.doc=host.ownerDocument; this.win=this.doc.defaultView;
    this.data=data; this.openNote=openNote; this.off=[]; this.pointers=new Map();
    this.selected=-1;this.hover=-1;this.hoverNote=null;this.groupPage=0;this.notePage=0;
    this.fanAimX=0;this.fanAimY=0;this.fanX=0;this.fanY=0;this.mix=0;this.yaw=0;this.pitch=0;this.aimYaw=0;this.aimPitch=0;this.zoom=1;this.aimZoom=1;
    this.time=0;this.last=0;this.frame=0;this.visible=true;this.killed=false;
    this.lines=[];this.retired=[];this.fanStarted=-Infinity;this.viewFlight=null;
    this.lowMotion=this.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seed=781482;const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    this.dust=Array.from({length:1250},(_,i)=>{const r=.06+Math.pow(rnd(),.77)*1.04;
      return [r, (i%3)*Math.PI*2/3+r*4.9+(rnd()-.5)*(.9+1.5*r),
        (rnd()+rnd()-1)*(.045+.065*r),.21+.83*rnd(),.48+rnd()*.95,i%11];});
    this.field=Array.from({length:245},()=>[rnd(),rnd(),rnd(),rnd()*6.28]);
    this.groups=data.topics.map((g,i)=>({...g,i,exp:0,spots:g.notes.map((n,j)=>{
      const a=j*2.4+i*1.7+(rnd()-.5)*.9, r=.35+.65*rnd();
      return {n, x:Math.cos(a)*r,y:Math.sin(a)*r,z:rnd(),p:null};
    })}));
    this.notes=new Map();this.groups.forEach(g=>g.notes.forEach(n=>this.notes.set(n.key,{n,g})));
    this.cross=(data.links||[]).map(([a,b])=>[this.notes.get(a),this.notes.get(b)]).filter(([a,b])=>a&&b&&a.g!==b.g);
    this.unit=this.notes.size && [...this.notes.values()].every(x=>x.n.media==="视频")?"条视频":"条收藏";
    this.mount();this.observe();this.resize();this.wake();
  }
  el(parent,tag,cls,txt){
    const e=this.doc.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;parent.appendChild(e);return e;
  }
  btn(parent,cls,label,action,title){
    const b=this.el(parent,"button",cls,label);b.type="button";b.title=title||label;
    b.setAttribute("aria-label",title||label);b.addEventListener("click",action);return b;
  }
  listen(o,k,h,opt){o.addEventListener(k,h,opt);this.off.push(()=>o.removeEventListener(k,h,opt));}
  mount(){
    const h=this.host;h.replaceChildren();h.tabIndex=-1;
    const c=this.canvas=this.el(h,"canvas","ctv-sky");c.setAttribute("aria-hidden","true");this.ctx=c.getContext("2d",{alpha:false});
    this.labels=this.el(h,"div","ctv-labels");
    this.groups.forEach(g=>{
      const b=g.b=this.btn(this.labels,"ctv-topic","",()=>this.select(g.i),g.name+"，"+g.notes.length+" "+this.unit);
      this.el(b,"span","ctv-topic-name",g.name);this.el(b,"small","",String(g.notes.length).padStart(2,"0"));
      b.addEventListener("pointerenter",()=>{this.hover=g.i;this.wake();});b.addEventListener("pointerleave",()=>{this.hover=-1;});
      b.addEventListener("focus",()=>{this.hover=g.i;});b.addEventListener("blur",()=>{this.hover=-1;});
    });
    this.items=this.el(this.labels,"div","ctv-items");
    const top=this.el(h,"header","ctv-head");const text=this.el(top,"div","ctv-heading");
    this.el(text,"div","ctv-edition","COLLECTION  /  ATLAS");this.el(text,"div","ctv-title",this.data.title);
    const counts=this.el(top,"div","ctv-count");this.el(counts,"b","",String(this.notes.size).padStart(2,"0"));this.el(counts,"span","",this.unit);this.el(counts,"i","","/");this.el(counts,"b","",String(this.groups.length).padStart(2,"0"));this.el(counts,"span","","个主题");
    const foot=this.el(h,"footer","ctv-foot");
    this.back=this.btn(foot,"ctv-back","←  星系总览",()=>{this.select(-1);this.groups[this.groupPage*6]?.b.focus({preventScroll:true});});
    this.hint=this.el(foot,"span","ctv-hint","");
    this.pager=this.el(foot,"div","ctv-pages");
    this.prev=this.btn(this.pager,"","‹",()=>this.page(-1),"上一页");this.counter=this.el(this.pager,"span","","");this.next=this.btn(this.pager,"","›",()=>this.page(1),"下一页");
    this.tools=this.el(foot,"div","ctv-tools");
    if(this.cross.length)this.linkBtn=this.btn(this.tools,"ctv-links","互链 "+this.cross.length,()=>this.toggleLinks(),"查看跨主题笔记互链");
    this.minus=this.btn(this.tools,"","−",()=>this.changeZoom(1/1.16),"缩小");
    this.plus=this.btn(this.tools,"","＋",()=>this.changeZoom(1.16),"放大");
    this.home=this.btn(this.tools,"","⌖",()=>this.reset(),"还原视角");
    this.pop=this.el(h,"div","ctv-pop");this.pop.hidden=true;
    this.el(this.pop,"div","ctv-pop-title","跨主题笔记互链");
    this.cross.forEach(([a,b])=>{const row=this.el(this.pop,"div","ctv-pair");[a,b].forEach((x,i)=>{if(i)this.el(row,"span","","↔");this.btn(row,"",x.n.label,e=>this.openNote(x.n,e));});});
    this.tip=this.el(h,"div","ctv-tip");this.tip.hidden=true;
    this.listen(h,"keydown",e=>{
      if(e.key==="Escape"){e.preventDefault();if(!this.pop.hidden){this.toggleLinks();this.linkBtn?.focus();}else if(this.selected>=0)this.back.click();else this.reset();}
      if(e.key==="Home"&&e.target===h){this.reset();e.preventDefault();}
    });
    const coord=e=>{const b=c.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};};
    this.listen(c,"pointerdown",e=>{if(e.button!==0)return;this.pop.hidden=true;const p=coord(e);
      this.pointers.set(e.pointerId,p);c.setPointerCapture(e.pointerId);this.drag={...p,moved:false};if(this.pointers.size>1){this.drag.moved=true;this.pinch=this.distance();}
      c.classList.add("dragging");});
    this.listen(c,"pointermove",e=>{
      const p=coord(e),prev=this.pointers.get(e.pointerId);
      if(prev&&this.drag){this.pointers.set(e.pointerId,p);const dx=p.x-prev.x,dy=p.y-prev.y;
        if(Math.hypot(p.x-this.drag.x,p.y-this.drag.y)>3)this.drag.moved=true;
        if(this.pointers.size===2){const d=this.distance();if(this.pinch>2)this.changeZoom(d/this.pinch);this.pinch=d;}
        else if(this.selected<0){this.aimYaw+=dx*.007;this.aimPitch=this.clamp(this.aimPitch+dy*.004,-.65,.65);}
        else {this.fanAimX=this.clamp(this.fanAimX+dx/(this.w*.29),-1,1);this.fanAimY=this.clamp(this.fanAimY+dy/(this.h*.28),-1,1);}
        this.hoverNote=null;this.tip.hidden=true;this.wake();
      }else{let hit=this.pick(p);this.hoverNote=hit?.n?.key||null;c.style.cursor=hit?"pointer":"grab";
        if(hit){this.tip.textContent=hit.n.label;this.tip.hidden=false;this.tip.style.left=this.clamp(p.x+12,6,Math.max(6,this.w-this.tip.offsetWidth-8))+"px";this.tip.style.top=Math.max(6,p.y-34)+"px";}else this.tip.hidden=true;}
    });
    this.listen(c,"pointerleave",()=>{this.tip.hidden=true;this.hoverNote=null;});
    const end=(e,cancel=false)=>{if(!this.pointers.has(e.pointerId))return;
      const p=coord(e);if(!cancel&&!this.drag?.moved){const hit=this.pick(p);if(hit)this.openNote(hit.n,e);}
      this.pointers.delete(e.pointerId);if(!this.pointers.size){this.drag=null;c.classList.remove("dragging");}else if(this.drag)this.drag.moved=true;
    };
    this.listen(c,"pointerup",e=>end(e));this.listen(c,"pointercancel",e=>end(e,true));
    this.listen(h,"wheel",e=>{if(!this.pop.hidden)return;e.preventDefault();if(this.selected<0)this.changeZoom(Math.exp(-this.clamp(e.deltaY,-180,180)*.0018));
      else if(this.groups[this.selected].notes.length>6 && this.win.performance.now()-(this.wheelAt||0)>330){this.wheelAt=this.win.performance.now();this.page(Math.sign(e.deltaY));}
    },{passive:false});
    this.syncUI();
  }
  distance(){const [a,b]=[...this.pointers.values()];return !b?0:Math.hypot(a.x-b.x,a.y-b.y);}
  clamp(x,a,b){return Math.max(a,Math.min(b,x));}
  s(x){x=this.clamp(x,0,1);return x*x*(3-2*x);}
  toggleLinks(){this.pop.hidden=!this.pop.hidden;this.linkBtn?.setAttribute("aria-expanded",String(!this.pop.hidden));}
  changeZoom(k){if(this.selected>=0)return;this.aimZoom=this.clamp(this.aimZoom*k,.65,1.56);this.wake();}
  reset(){this.aimYaw=0;this.aimPitch=0;this.aimZoom=1;this.groupPage=0;this.select(-1);}
  select(i){const now=this.win.performance.now();
    this.viewFlight={from:this.mix,to:i>=0?1:0,at:now};
    this.selected=i;this.notePage=0;this.tip.hidden=true;this.hoverNote=null;this.pop.hidden=true;
    this.hover=-1;if(i>=0)this.groupPage=Math.floor(i/6);
    this.fanAimX=0;this.fanAimY=0;this.refreshNotes();this.syncUI();this.wake();}
  page(delta){if(this.selected<0){this.groupPage=this.clamp(this.groupPage+delta,0,Math.ceil(this.groups.length/6)-1);}
    else{const pg=this.clamp(this.notePage+delta,0,Math.ceil(this.groups[this.selected].notes.length/6)-1);if(pg===this.notePage)return;this.notePage=pg;this.refreshNotes();}
    this.syncUI();this.wake();}
  refreshNotes(){
    for(const l of this.retired)l.b.remove();
    // Only fade the actual part of a row that reached the screen before the new click.
    this.retired=this.lines.filter(l=>{if(!l.curve){l.b.remove();return false;}
      l.b.disabled=true;l.b.inert=true;l.b.style.pointerEvents="none";
      l.b.setAttribute("aria-hidden","true");return true;});
    this.lines=[];this.fanStarted=this.win.performance.now();
    this.groups.forEach(g=>g.spots.forEach(s=>s.p=null));
    if(this.selected<0)return;
    const g=this.groups[this.selected];
    this.lines=g.notes.slice(this.notePage*6,this.notePage*6+6).map((n,j)=>{
      const credit=[n.media||"作品",n.author?"@"+n.author:""].filter(Boolean).join(" · ");
      const b=this.btn(this.items,"ctv-note","",e=>this.openNote(n,e),[n.original||n.title||n.label,credit].join("　"));
      b.hidden=true;b.disabled=true;
      this.el(b,"small","ctv-seq",String(this.notePage*6+j+1).padStart(2,"0"));
      const word=this.el(b,"span","ctv-work");
      this.el(word,"span","ctv-work-name",n.label);
      this.el(word,"small","ctv-byline",credit);
      b.addEventListener("focus",()=>{this.hoverNote=n.key;});b.addEventListener("blur",()=>{this.hoverNote=null;});
      b.addEventListener("pointerenter",()=>{this.hoverNote=n.key;});b.addEventListener("pointerleave",()=>{this.hoverNote=null;});
      return {b,n,j};
    });
  }
  syncUI(){const focus=this.selected>=0;this.host.dataset.mode=focus?"fan":"galaxy";
    this.back.hidden=!focus;this.hint.textContent=focus?"拖动收展扇面  ·  点标题打开笔记":"拖动旋转  ·  滚轮缩放";
    const pages=Math.ceil((focus?this.groups[this.selected].notes.length:this.groups.length)/6),num=focus?this.notePage:this.groupPage;
    this.pager.hidden=pages<2;this.counter.textContent=(num+1)+" / "+pages;this.prev.disabled=num<1;this.next.disabled=num>=pages-1;
    this.plus.hidden=this.minus.hidden=focus;this.groups.forEach(g=>{g.b.hidden=Math.floor(g.i/6)!==this.groupPage;
      g.b.setAttribute("aria-pressed",String(g.i===this.selected));});}
  pick(p){let best=13,hit=null;for(const g of this.groups){if(g.b.hidden || (this.selected>=0&&g.i!==this.selected))continue;
      for(const spot of g.spots){if(!spot.p)continue;const d=Math.hypot(spot.p.x-p.x,spot.p.y-p.y);if(d<best){best=d;hit=spot;}}}return hit;}
  observe(){const w=this.win;
    this.ro=new w.ResizeObserver(()=>this.resize());this.ro.observe(this.host);
    this.io=new w.IntersectionObserver(es=>{this.visible=es[0].isIntersecting;if(this.visible)this.wake();});this.io.observe(this.host);
    this.listen(this.doc,"visibilitychange",()=>this.wake());}
  resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
    this.w=w;this.h=h;this.dpr=Math.min(this.win.devicePixelRatio||1,1.65);
    this.canvas.width=Math.round(w*this.dpr);this.canvas.height=Math.round(h*this.dpr);
    this.groups.forEach(g=>g.bw=g.b.offsetWidth||94);this.wake();}
  wake(){if(this.killed||this.frame||!this.visible||this.doc.hidden||!this.w)return;
    this.frame=this.win.requestAnimationFrame(now=>{this.frame=0;if(this.killed||!this.visible||this.doc.hidden)return;
      const moving=(now-this.fanStarted<1250)||!!this.drag||Math.abs(this.aimZoom-this.zoom)>.002||
        Math.abs(this.aimYaw-this.yaw)>.003||Math.abs(this.aimPitch-this.pitch)>.003;
      if(moving||now-this.last>=27||!this.last){const dt=this.clamp((now-this.last)/1000,0,.055);this.last=now;this.render(dt,now);}
      this.wake();});}
  destroy(){this.killed=true;this.win.cancelAnimationFrame(this.frame);this.ro?.disconnect();this.io?.disconnect();this.off.forEach(f=>f());this.host.replaceChildren();}
  ln(x,y,X,Y,col,width=1){const c=this.ctx;c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();}
  dot(x,y,r,col){const c=this.ctx;c.fillStyle=col;c.beginPath();c.arc(x,y,Math.max(.1,r),0,6.284);c.fill();}
  glow(x,y,r,stops,flat=1,rot=0){const c=this.ctx;if(r<.1)return;c.save();c.translate(x,y);if(rot)c.rotate(rot);c.scale(1,flat);const grad=c.createRadialGradient(0,0,0,0,0,r);
    stops.forEach(([s,color])=>grad.addColorStop(s,color));c.fillStyle=grad;c.fillRect(-r,-r,r*2,r*2);c.restore();}
  glint(x,y,r,mode=0){const c=this.ctx, rgb=mode?"192,229,192":"253,219,147";
    this.glow(x,y,r*4.15,[[0,"rgba("+rgb+",.56)"],[.25,"rgba("+rgb+",.21)"],[1,"rgba("+rgb+",0)"]]);
    const spikes=r*(mode?2.9:3.25);this.ln(x-spikes,y,x+spikes,y,"rgba("+rgb+",.43)",.72);this.ln(x,y-spikes*.68,x,y+spikes*.68,"rgba("+rgb+",.4)",.6);
    this.dot(x,y,r,mode?"#e8ffdc":"#fff2cd");if(r>2)this.dot(x,y,r*.42,"#fffff4");}
  bez(A,B,C,D,t){const u=1-t;return {x:u*u*u*A.x+3*u*u*t*B.x+3*u*t*t*C.x+t*t*t*D.x,y:u*u*u*A.y+3*u*u*t*B.y+3*u*t*t*C.y+t*t*t*D.y};}
  path(A,B,C,D,col,w){const c=this.ctx;c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(A.x,A.y);c.bezierCurveTo(B.x,B.y,C.x,C.y,D.x,D.y);c.stroke();}
  prefix(A,B,C,D,t){
    if(t>=1)return [A,B,C,D];
    const lerp=(a,b)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    const ab=lerp(A,B),bc=lerp(B,C),cd=lerp(C,D),abc=lerp(ab,bc),bcd=lerp(bc,cd);
    return [A,ab,abc,lerp(abc,bcd)];
  }
  photon(A,B,C,D,t,power){const c=this.ctx;t=(t%1+1)%1;for(let k=0;k<6;k++){const q=t-.011*(5-k);if(q<0)continue;const a=this.bez(A,B,C,D,q),b=this.bez(A,B,C,D,Math.min(t,q+.011));
      this.ln(a.x,a.y,b.x,b.y,"rgba(255,226,159,"+((k+1)/7*.68*power)+")",1.12);}
    const p=this.bez(A,B,C,D,t);c.save();c.globalAlpha*=power;this.glint(p.x,p.y,1.25);c.restore();}
  projected(x,y,z){
    const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);
    let X=x*cy+z*sy,Z=z*cy-x*sy,Y=y*cp-Z*sp;Z=y*sp+Z*cp;
    const d=2.9/(2.9-Z*.38);return {x:X*d*this.zoom,y:Y*d*this.zoom,z:Z};
  }
  disk(cx,cy,r,alpha){
    if(alpha<.006)return;const c=this.ctx,t=this.time; c.save();c.globalAlpha=alpha;
    const tilt=-.19+.13*Math.sin(this.yaw), ca=Math.cos(tilt),sa=Math.sin(tilt),incl=.36+this.pitch*.23;
    this.glow(cx,cy,r*1.28,[[0,"#bc81274c"],[.22,"#90632527"],[.65,"#75552612"],[1,"#59402200"]],incl*1.55,tilt);
    this.glow(cx,cy,r*.92,[[0,"#efc98166"],[.28,"#ac823343"],[.69,"#98752d19"],[1,"#8c611d00"]],incl*.77,tilt);
    c.save();c.translate(cx,cy);c.rotate(tilt);
    for(let j=0;j<9;j++){const rad=r*(.27+j*.105),start=(j*.91+t*.031)%(Math.PI*2);
      c.strokeStyle="rgba(215,186,114,"+(j===7?.28:.085+j%3*.035)+")";c.lineWidth=j%3===0?.7:.43;
      c.beginPath();c.ellipse(0,0,rad,rad*incl,0,start,start+Math.PI*(1.08+(j%3)*.28));c.stroke();}
    c.restore();
    for(const [rad,base,s,lum,size,tone] of this.dust){
      const a=base+t*(.058+.07/(.38+rad))+this.yaw*.59;
      const dx=Math.cos(a)*r*rad,dy=(Math.sin(a)*rad*incl+s)*r;
      const px=cx+dx*ca-dy*sa, py=cy+dx*sa+dy*ca;
      const b=lum*(.48+.48*(.5+.5*Math.cos(a-1.0)))+.08;
      c.fillStyle=(tone===0?"rgba(255,245,208,":tone<4?"rgba(247,210,141,":"rgba(192,148,78,")+b+")";
      const d=size*Math.max(.78,Math.min(1.26,r/118));c.fillRect(px,py,d,d);
    }
    this.glow(cx,cy,r*.54,[[0,"rgba(255,251,219,1)"],[.045,"rgba(255,246,200,.99)"],[.14,"rgba(255,224,152,.94)"],[.31,"rgba(253,192,91,.53)"],[.62,"rgba(232,165,74,.15)"],[1,"rgba(208,140,55,0)"]]);
    this.glow(cx,cy,r*.85,[[0,"#ffedb8ed"],[.13,"#f5d18eaa"],[.48,"#d3a35636"],[1,"#cf9b4900"]],.08,tilt);
    this.glow(cx,cy,r*.32,[[0,"#fffff1"],[.105,"#fffbdc"],[.31,"#ffdd9399"],[1,"#deb77600"]],.75,tilt);
    const ray=(a,len)=>{const x=Math.cos(a)*len,y=Math.sin(a)*len;
      const g=c.createLinearGradient(cx-x,cy-y,cx+x,cy+y);g.addColorStop(0,"#ffe9b100");g.addColorStop(.48,"#ffeab5a0");g.addColorStop(.5,"#fffde2");g.addColorStop(.52,"#ffeab5a0");g.addColorStop(1,"#ffe9b100");this.ln(cx-x,cy-y,cx+x,cy+y,g,.8);};
    ray(tilt,r*.80);ray(tilt+1.57,r*.25);this.dot(cx,cy,Math.max(2,r*.030),"#ffffef");c.restore();
  }
  render(dt,now=this.win.performance.now()){
    const w=this.w,h=this.h,c=this.ctx;if(!w||!h)return;
    const snap=this.lowMotion;const k=snap?1:1-Math.exp(-dt*6.5);
    this.fanX+=(this.fanAimX-this.fanX)*k;this.fanY+=(this.fanAimY-this.fanY)*k;
    this.yaw+=(this.aimYaw-this.yaw)*k;this.pitch+=(this.aimPitch-this.pitch)*k;this.zoom+=(this.aimZoom-this.zoom)*k;
    this.time+=snap?0:dt;
    const age=now-this.fanStarted;
    if(this.viewFlight){const f=this.viewFlight, progress=snap?1:this.clamp((now-f.at)/370,0,1);
      this.mix=f.from+(f.to-f.from)*this.s(progress);if(progress===1)this.viewFlight=null;}
    const mix=this.mix;
    const t=this.time; c.setTransform(this.dpr,0,0,this.dpr,0,0);c.globalAlpha=1;c.fillStyle="#080807";c.fillRect(0,0,w,h);
    this.glow(w*.47,h*.47,Math.max(w,h)*.65,[[0,"#191710"],[.52,"#100f0b"],[1,"#080807"]],.90);
    for(const [xx,yy,p,phase] of this.field){const x=((xx*w+(p-.4)*this.yaw*15)%w+w)%w,y=((yy*h+p*this.pitch*15)%h+h)%h;
      const br=(.13+.50*p*p)*(.8+.2*Math.sin(t*.42+phase))*(1-.38*mix);
      c.fillStyle="rgba(231,221,185,"+br+")";const size=p>.96?1.4:p>.71?1:.64;c.fillRect(x,y,size,size);
      if(p>.985){this.ln(x-2.3,y+.5,x+3.2,y+.5,"rgba(232,218,174,"+br*.58+")",.55);}
    }
    const mobile=w<535,narrow=w<405;
    const cx=w*(mobile?.50:.49),cy=h*.505,baseR=Math.min(w*(mobile?.185:.153),h*.205)*this.zoom;
    const groups=this.groups.filter(g=>Math.floor(g.i/6)===this.groupPage), count=groups.length;
    const left=w*(mobile?.185:.15), rx=w*(narrow?.395:mobile?.435:.57);
    const gap=Math.min(mobile?48:54,(h-166)/Math.max(5,count)), start=h*.505-(count-1)*gap*.5;
    const center={x:cx+(left-cx)*mix,y:cy};
    const presets=[[-.67,-.42,.16],[.44,-.65,-.20],[.81,.005,.10],[.40,.61,.18],[-.66,.53,-.1],[-.85,-.02,-.20]];
    const availableY=Math.min(h*.39,Math.max(18,h/2-67));
    groups.forEach((g,j)=>{const xyz=(count>=4?presets[j]:[Math.cos(-1.9+j*6.28/count)*.72,Math.sin(-1.9+j*6.28/count)*.69,j%2*.25]);
      const v=this.projected(...xyz), x=this.clamp(cx+v.x*w*.483,40,w-42),y=this.clamp(cy+v.y*availableY*1.17,86,h-69);g.raw={x,y};
      g.stack={x:left,y:start+j*gap};g.p={x:x+(left-x)*mix,y:y+(g.stack.y-y)*mix};
      g.exp=this.selected===g.i?(snap?1:this.clamp(age/(115+Math.max(0,this.lines.length-1)*110+230+140),0,1)):0;
    });
    const ov=1-mix;
    if(ov>.005){
      c.save();c.globalAlpha=ov;
      for(const g of groups){
        const p=g.p,sgn=g.i%2?1:-1,hi=this.hover===g.i,dim=this.hover>=0&&!hi?.48:1;
        const A=center,D=p,B={x:A.x+(D.x-A.x)*.25,y:A.y+(D.y-A.y)*.07+sgn*12},
          C={x:A.x+(D.x-A.x)*.74,y:A.y+(D.y-A.y)*.94-sgn*14};
        this.path(A,B,C,D,"rgba(225,194,137,"+(hi?.82:.43*dim)+")",hi?1.2:.82);
        this.path(A,{x:B.x+sgn*9,y:B.y+9},{x:C.x-8,y:C.y+sgn*5},D,"rgba(180,148,86,"+(.11*dim)+")",.6);
        this.photon(A,B,C,D,t*.12+g.i*.218,dim);
        const spread=Math.min(35,w*.053)*this.zoom;
        for(const s of g.spots){const a=.043*Math.sin(t*.21+g.i)+this.yaw*.28,sa=Math.sin(a),ca=Math.cos(a);
          const x=D.x+(s.x*ca-s.y*sa)*spread,y=D.y+(s.y*ca+s.x*sa)*spread*.64;
          s.p=this.selected<0?{x,y}:null;const spotHi=s.n.key===this.hoverNote;this.ln(D.x,D.y,x,y,"rgba(224,203,155,"+((spotHi?.96:.45)*dim)+")",.8);
          this.glint(x,y,spotHi?3:1.05+s.z*.72);}
        this.glint(D.x,D.y,hi?3.4:2.35);
      }
      c.restore();
    } else groups.forEach(g=>g.spots.forEach(s=>s.p=null));
    this.disk(center.x,center.y,baseR*(1-.70*mix),(1-mix)*(1-mix));
    if(this.retired.length){const fade=snap?0:1-this.s(age/125);
      for(const l of this.retired){if(fade<=0){l.b.remove();continue;}
        this.path(...l.curve,"rgba(229,197,133,"+(.69*fade)+")",1);
        l.b.style.opacity=String((l.alpha||0)*fade);}
      if(fade<=0)this.retired=[];}
    if(mix>.01){
      c.save();c.globalAlpha=mix;
      const spine=left+Math.min(76,Math.max(53,w*.07))+5;
      const spineGrad=c.createLinearGradient(0,start-20,0,start+(count-1)*gap+20);
      spineGrad.addColorStop(0,"#c6b38800");spineGrad.addColorStop(.3,"#c6b38845");spineGrad.addColorStop(.7,"#c6b38845");spineGrad.addColorStop(1,"#c6b38800");
      this.ln(spine,start-20,spine,start+(count-1)*gap+20,spineGrad,.64);
      for(const g of groups){const anchor={x:spine,y:g.stack.y};this.dot(anchor.x,anchor.y,1.25,"#a49476");
        if(g.i!==this.selected)continue;
        const notes=this.lines;
        const band=Math.min(h*.73,Math.min(h*.63,Math.max(h*.29,(notes.length-1)*65))*(1+this.fanX*.30));
        notes.forEach((l,j)=>{const n=l.n;
          // The whole line gets its own start, travel and landing time, including the last row.
          const elapsed=snap?1500:age-115-110*j;
          if(elapsed<=0)return;
          const travel=this.clamp(elapsed/230,0,1), ink=travel*travel*(3-2*travel);
          const landed=elapsed-230;
          const org=g.p;const A={x:org.x+(anchor.x-org.x)*mix,y:org.y};
          const endY=h*.515+this.fanY*h*.048+(notes.length===1?0:(j/(notes.length-1)-.5)*band), D={x:rx,y:endY};
          const side=notes.length===1?0:(j/(notes.length-1)-.5),dx=D.x-A.x;
          const bob=Math.sin(t*.72+j*.45)*Math.min(10,Math.abs(dx)*.06)+this.fanY*Math.min(Math.abs(dx)*.27,75);
          const B={x:A.x+dx*(.34+.05*Math.sin(t*.38)),y:A.y+side*16+bob};
          const C={x:D.x-dx*(.32+.055*Math.sin(t*.46+.5)),y:D.y-side*17-bob};
          const hot=this.hoverNote===n.key;
          l.curve=this.prefix(A,B,C,D,ink);this.path(...l.curve,hot?"#ffdfa2":"rgba(231,194,125,.82)",hot?1.65:1.12);
          if(landed<0){const tip=l.curve[3];this.glint(tip.x,tip.y,1.6+Math.sin(travel*Math.PI)*.85);return;}
          const alpha=l.alpha=this.s(landed/140), bloom=snap?0:Math.exp(-landed/85);
          this.glint(D.x,D.y,(hot?3.7:2.75)+1.5*bloom,1);
          if(alpha>.02){c.save();c.globalAlpha*=alpha;
            this.photon(A,B,C,D,t*.155+j*.183+.17,hot?1:.78);
            const q=this.bez(A,B,C,D,.38+.065*Math.sin(t*.55+j));this.dot(q.x,q.y,1.3,"#f3d89d");c.restore();}
          if(alpha>0){
            l.b.hidden=false;l.b.style.opacity=String(alpha);
            if(alpha>=.5){l.b.disabled=false;l.b.style.pointerEvents="auto";g.spots[this.notePage*6+j].p=D;}
            this.place(l.b,D.x+8+8*(1-alpha),D.y,false);l.b.style.width=Math.max(48,w-D.x-(mobile?17:31))+"px";}
        });
        this.glint(g.p.x+(anchor.x-g.p.x)*mix,g.p.y,3.4);
      }
      c.restore();
    }
    groups.forEach(g=>{const l=g.b;const bw=g.bw||95;
      const y1=g.raw.y-(mobile?25:29),posX=this.clamp(g.raw.x,bw/2+5,w-bw/2-7)*(1-mix)+g.stack.x*mix;
      this.place(l,posX,y1*(1-mix)+g.stack.y*mix,true);l.style.opacity=String(this.selected>=0&&this.selected!==g.i?1-.34*mix:1);
    });
  }
  place(el,x,y,center){el.style.transform="translate3d("+x.toFixed(2)+"px,"+y.toFixed(2)+"px,0) translate("+(center?"-50%":"0")+",-50%)";}
}

